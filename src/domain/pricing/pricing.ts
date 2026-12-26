import { calculableAmount, scaleIngredient } from '../ingredients/scaling'
import { baseUnit, convert, dimensionOf, toBase, type Conversion } from '../ingredients/units'
import { identify, isWater } from '../shopping/identity'
import { allIngredients, type Ingredient, type Price, type Recipe, type Unit } from '../recipe/schema'

export const SCENARIO_SERVINGS = [2, 4, 6, 8, 10] as const

export interface PackageChoice {
  /** Hela förpackningar som behöver köpas. */
  purchaseCost: number
  /** Värdet av den mängd som används: satsens andel av den valda kombinationen. */
  ingredientCost: number
  packages: { count: number; amount: number; unit: Unit; priceSek: number }[]
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * Väljer den billigaste kombinationen av hela förpackningar som täcker behovet.
 * Förbrukningskostnad = behov × (kombinationens pris / kombinationens innehåll).
 * Därför kan priset per portion skilja sig mellan portionsantal.
 */
export function choosePackages(
  need: { amount: number; unit: Unit },
  price: Pick<Price, 'options'>,
  via: Conversion,
  on = today(),
): PackageChoice | null {
  const unit = baseUnit(dimensionOf(need.unit))
  const needBase = toBase(need.amount, need.unit)
  if (!(needBase > 0)) return null
  const options = price.options
    .filter((o) => !o.offerValidUntil || o.offerValidUntil.slice(0, 10) >= on)
    .map((o) => ({ o, size: convert(o.amount, o.unit, unit, via) }))
    .filter((x): x is { o: Price['options'][number]; size: number } => x.size !== null && x.size > 0)
  if (!options.length) return null

  // Dynamisk programmering över ett rutnät på 2 000 steg. Toleransen är 0,15 % av behovet.
  const GRID = 2000
  const target = GRID - 3
  const steps = options.map((x) => Math.min(GRID, Math.floor((x.size / needBase) * GRID + 1e-9)))
  const usable = options.map((x, i) => ({ ...x, step: steps[i] })).filter((x) => x.step > 0)
  if (!usable.length) {
    const best = options.reduce((a, b) => (a.o.priceSek / a.size <= b.o.priceSek / b.size ? a : b))
    const count = Math.ceil(needBase / best.size)
    const cost = count * best.o.priceSek
    return { purchaseCost: cost, ingredientCost: (needBase / (count * best.size)) * cost, packages: [{ count, amount: best.o.amount, unit: best.o.unit, priceSek: best.o.priceSek }] }
  }
  const cost = new Float64Array(target + 1).fill(Infinity)
  const pick = new Int16Array(target + 1).fill(-1)
  cost[0] = 0
  for (let n = 1; n <= target; n++)
    usable.forEach((x, i) => {
      const c = cost[Math.max(0, n - x.step)] + x.o.priceSek
      if (c < cost[n] - 1e-9) {
        cost[n] = c
        pick[n] = i
      }
    })
  const counts = new Map<number, number>()
  for (let n = target; n > 0; n = Math.max(0, n - usable[pick[n]].step)) counts.set(pick[n], (counts.get(pick[n]) ?? 0) + 1)
  let size = 0
  let purchaseCost = 0
  const packages: PackageChoice['packages'] = []
  for (const [i, count] of counts) {
    const { o, size: s } = usable[i]
    size += s * count
    purchaseCost += o.priceSek * count
    packages.push({ count, amount: o.amount, unit: o.unit, priceSek: o.priceSek })
  }
  return { purchaseCost, ingredientCost: Math.min(1, needBase / size) * purchaseCost, packages }
}

export interface PriceLine {
  ingredientId: string
  name: string
  status: 'priced' | 'missing' | 'stale' | 'incompatible' | 'unquantified' | 'excluded'
  choice: PackageChoice | null
  price: Price | null
}

export interface PriceResult {
  servings: number
  /** complete = alla råvaror, partial = delsumma, estimate = importerat scenario, missing = inget underlag */
  status: 'complete' | 'partial' | 'estimate' | 'missing'
  ingredientCost: number | null
  perServing: number | null
  purchaseCost: number | null
  lines: PriceLine[]
  missing: string[]
  excluded: string[]
  hasStale: boolean
  isExample: boolean
  estimateBasis: string | null
  stores: string[]
  oldestDate: string | null
}

function purchaseOf(uses: { need: { amount: number; unit: Unit }; ing: Ingredient }[], on: string): number {
  const { need, ing } = uses[0]
  const amount = uses.reduce((s, u) => s + toBase(u.need.amount, u.need.unit), 0) / toBase(1, need.unit)
  return choosePackages({ amount, unit: need.unit }, ing.price!, ing, on)!.purchaseCost
}

export function calculatePrice(recipe: Recipe, servings: number, on = today()): PriceResult {
  const lines: PriceLine[] = []
  /** Samma råvara på flera rader delar förpackning, t.ex. soja i både sås och tillbehör. */
  const buy = new Map<string, { need: { amount: number; unit: Unit }; ing: Ingredient }[]>()
  for (const ing of allIngredients(recipe)) {
    const line = (status: PriceLine['status'], choice: PackageChoice | null = null) =>
      lines.push({ ingredientId: ing.id, name: ing.name, status, choice, price: ing.price })
    const scaled = scaleIngredient(ing, servings, recipe.servings.base)
    if (ing.optional || ing.scaling.type === 'toTaste' || isWater(ing.normalizedName ?? ing.name)) {
      line('excluded')
      continue
    }
    if (scaled.amount === null) {
      // Receptet behöver varan men säger inte hur mycket. Då är summan inte fullständig.
      line('unquantified')
      continue
    }
    if (!ing.price) line('missing')
    else if (ing.price.stale) line('stale')
    else {
      const need = calculableAmount(ing, servings, recipe.servings.base)
      const choice = need && choosePackages(need, ing.price, ing, on)
      line(choice ? 'priced' : 'incompatible', choice)
      if (choice) {
        const { base, state } = identify(ing.normalizedName ?? ing.name, ing.specification)
        const k = `${base}|${state}|${dimensionOf(need.unit)}`
        buy.set(k, [...(buy.get(k) ?? []), { need, ing }])
      }
    }
  }
  const priced = lines.filter((l) => l.status === 'priced')
  const lacking = lines.filter((l) => l.status !== 'priced' && l.status !== 'excluded')
  const used = priced.map((l) => l.price!)
  const result: PriceResult = {
    servings,
    status: priced.length === 0 ? 'missing' : lacking.length ? 'partial' : 'complete',
    ingredientCost: priced.length ? priced.reduce((s, l) => s + l.choice!.ingredientCost, 0) : null,
    purchaseCost: priced.length ? [...buy.values()].reduce((s, uses) => s + purchaseOf(uses, on), 0) : null,
    perServing: null,
    lines,
    missing: lacking.map((l) => l.name),
    excluded: lines.filter((l) => l.status === 'excluded').map((l) => l.name),
    hasStale: lines.some((l) => l.status === 'stale') || recipe.priceScenarios.some((s) => s.stale),
    isExample: used.some((p) => p.status === 'example'),
    estimateBasis: null,
    stores: [...new Set(used.map((p) => p.store ?? 'butik ej angiven'))],
    oldestDate: used.map((p) => p.date).filter((d): d is string => !!d).sort()[0] ?? null,
  }
  // När de flesta varorna saknar underlag säger delsumman inget om vad rätten kostar.
  if (result.status === 'partial' && priced.length < lacking.length) {
    result.status = 'missing'
    result.ingredientCost = null
    result.purchaseCost = null
  }
  if (result.status !== 'complete') {
    const s = recipe.priceScenarios.find((x) => x.servings === servings && !x.stale && x.ingredientCostSek !== null)
    if (s) {
      result.status = 'estimate'
      result.ingredientCost = s.ingredientCostSek
      result.purchaseCost = s.purchaseCostSek
      result.estimateBasis = s.basis
      result.stores = [s.store ?? 'butik ej angiven']
      result.oldestDate = s.date
      result.isExample = recipe.isExample
    }
  }
  if (result.ingredientCost !== null) result.perServing = result.ingredientCost / servings
  return result
}

/** Värde som är säkert nog för sortering och tröskelfilter. */
export const reliablePerServing = (p: PriceResult): number | null =>
  p.status === 'complete' || p.status === 'estimate' ? p.perServing : null

export const kr = (n: number, decimals = 0): string =>
  `${new Intl.NumberFormat('sv-SE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)} kr`
