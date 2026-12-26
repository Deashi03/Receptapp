import { calculableAmount, formatQuantity, scaleIngredient } from '../ingredients/scaling'
import { baseUnit, convert, dimensionOf, toBase, type Conversion, type Dimension } from '../ingredients/units'
import { choosePackages, type PackageChoice } from '../pricing/pricing'
import { allIngredients, DEPARTMENTS, type Department, type Price, type Recipe, type Unit } from '../recipe/schema'
import { displayName } from '../recipe/text'
import { newId } from '../planning/timers'
import { identify, isWater, shopNote, withoutBrand } from './identity'

/** En rad per källa: en ingrediens i ett recept, en egen vara eller en egen justering. */
export interface ShoppingEntry {
  id: string
  name: string
  key: string
  amount: number | null
  unit: Unit | null
  note: string | null
  department: Department
  kind: 'recipe' | 'manual' | 'adjustment'
  /** Gemensamt för alla rader från ett och samma tillägg. */
  batchId: string | null
  recipeId: string | null
  recipeTitle: string | null
  servings: number | null
  density: number | null
  gramsPerPiece: number | null
  price: Price | null
  checked: boolean
  addedAt: number
}

/** Samma råvara får samma nyckel oavsett kvalitet, tillagning och märke. Torkad och färsk vara hålls isär. */
export const mergeKey = (name: string, specification: string | null): string => {
  const { base, state } = identify(name, specification)
  return `${base}|${state}`
}

/** Rader som sparades av 0.1.0 har en äldre nyckel. Den räknas om så att även de slås ihop. */
const currentKey = (key: string): string => {
  const [name, ...rest] = key.split('|')
  return mergeKey(name, rest.join(' ') || null)
}

/** Vanliga omräkningar för att kunna lägga ihop skedar, klyftor och gram. Bara för listans summa, aldrig för pris eller näring. */
const TYPICAL: Record<string, Conversion> = {
  vitlök: { density: 1, gramsPerPiece: 5 },
  ingefära: { density: 1, gramsPerPiece: null },
  honung: { density: 1.4, gramsPerPiece: null },
  soja: { density: 1.1, gramsPerPiece: null },
  smör: { density: 0.95, gramsPerPiece: null },
  vetemjöl: { density: 0.6, gramsPerPiece: null },
  strösocker: { density: 0.9, gramsPerPiece: null },
  'gul lök': { density: null, gramsPerPiece: 110 },
  morot: { density: null, gramsPerPiece: 80 },
}

export function entriesFromRecipe(recipe: Recipe, servings: number, now: number): ShoppingEntry[] {
  const batchId = newId()
  return allIngredients(recipe)
    .filter((i) => !isWater(i.normalizedName ?? i.name))
    .map((ing) => {
      const need = calculableAmount(ing, servings, recipe.servings.base)
      const scaled = scaleIngredient(ing, servings, recipe.servings.base)
      // Köp så att det räcker: övre gränsen i ett intervall.
      const amount = need ? (scaled.amountMax ?? need.amount) : null
      const key = mergeKey(ing.normalizedName ?? ing.name, [ing.specification, ing.name].filter(Boolean).join(' '))
      const wholeEggs = key === 'ägg|' && /ägg(ul|vit)/i.test(ing.name)
      return {
        id: newId(),
        name: wholeEggs ? 'Ägg' : withoutBrand(displayName(ing, servings, recipe.servings.base)),
        key,
        amount,
        unit: need?.unit ?? null,
        note: amount === null ? (scaled.instruction ?? 'mängd anges inte') : shopNote(ing.specification),
        department: ing.department,
        kind: 'recipe',
        batchId,
        recipeId: recipe.id,
        recipeTitle: recipe.titleSv,
        servings,
        density: ing.density,
        // Gulans vikt gäller inte det hela ägget.
        gramsPerPiece: wholeEggs ? null : ing.gramsPerPiece,
        price: ing.price && !ing.price.stale ? ing.price : null,
        checked: false,
        addedAt: now,
      }
    })
}

export const manualEntry = (name: string, amount: number | null, unit: Unit | null, department: Department, now: number): ShoppingEntry => ({
  id: newId(),
  name,
  key: mergeKey(name, null),
  amount,
  unit,
  note: null,
  department,
  kind: 'manual',
  batchId: null,
  recipeId: null,
  recipeTitle: null,
  servings: null,
  density: null,
  gramsPerPiece: null,
  price: null,
  checked: false,
  addedAt: now,
})

export interface ShoppingLine {
  id: string
  name: string
  note: string | null
  department: Department
  checked: boolean
  /** I g, ml eller st. null = mängd anges inte, eller flera mått som inte går att räkna ihop. */
  amount: number | null
  unit: Unit | null
  text: string
  entries: ShoppingEntry[]
  purchase: PackageChoice | null
  price: Price | null
}

/** En rad per råvara. Mått som inte går att räkna ihop visas på samma rad: "1 l + 200 g". */
export function buildLines(entries: ShoppingEntry[]): ShoppingLine[] {
  const groups = new Map<string, ShoppingEntry[]>()
  for (const e of entries) {
    const k = `${e.checked ? 1 : 0}|${currentKey(e.key)}`
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  const lines: ShoppingLine[] = []
  for (const [k, group] of groups) {
    if (group.every((e) => e.kind === 'adjustment')) continue
    const via = conversionFor(group)
    const dims = new Map<Dimension, ShoppingEntry[]>()
    for (const e of group) {
      if (e.amount === null || !e.unit) continue
      const d = dimensionOf(e.unit)
      dims.set(d, [...(dims.get(d) ?? []), e])
    }
    // Slå ihop olika sorters mått bara när en känd omräkning finns, och då till vikt.
    if (dims.size > 1) {
      const mass = dims.get('mass') ?? []
      for (const d of ['volume', 'count'] as const) {
        const other = dims.get(d)
        if (other?.every((e) => convert(e.amount!, e.unit!, 'g', via) !== null)) {
          mass.push(...other)
          dims.delete(d)
        }
      }
      if (mass.length) dims.set('mass', mass)
    }
    const parts = [...dims].flatMap(([d, es]) => {
      const unit = baseUnit(d)
      const amount = Math.max(0, es.reduce((s, e) => s + convert(e.amount!, e.unit!, unit, via)!, 0))
      if (!amount) return []
      // Enheten som receptet använder ger en naturligare visning, t.ex. msk.
      const shown = es.every((e) => e.unit === es[0].unit) ? es[0].unit! : unit
      return [{ amount, unit, text: `${formatQuantity(amount / toBase(1, shown), null, shown)}${unit === 'st' ? ' st' : ''}` }]
    })
    const only = parts.length === 1 ? parts[0] : null
    const price = group.find((e) => e.price)?.price ?? null
    const named = group.filter((e) => e.kind !== 'adjustment')
    lines.push({
      id: k,
      name: lineName(named, only?.unit === 'st'),
      note: lineNote(named, parts.length > 0),
      department: (named.find((e) => e.department !== 'ovrigt') ?? named[0]).department,
      checked: group[0].checked,
      amount: only?.amount ?? null,
      unit: only?.unit ?? null,
      text: parts.map((p) => p.text).join(' + '),
      entries: group,
      price,
      purchase: price && only ? choosePackages(only, price, via) : null,
    })
  }
  return lines.sort(
    (a, b) => DEPARTMENTS.indexOf(a.department) - DEPARTMENTS.indexOf(b.department) || a.name.localeCompare(b.name, 'sv'),
  )
}

function conversionFor(entries: ShoppingEntry[]): Conversion {
  const typical = TYPICAL[currentKey(entries[0].key).replace(/\|$/, '')]
  return {
    density: entries.find((e) => e.density)?.density ?? typical?.density ?? null,
    gramsPerPiece: entries.find((e) => e.gramsPerPiece)?.gramsPerPiece ?? typical?.gramsPerPiece ?? null,
  }
}

/** Det enklaste namnet vinner när flera recept benämner varan olika. För styckvaror avgör den största mängden numerus. */
function lineName(entries: ShoppingEntry[], pieces: boolean): string {
  if (pieces) return entries.reduce((a, b) => ((b.amount ?? 0) > (a.amount ?? 0) ? b : a)).name
  return entries.reduce((a, b) => (b.name.length < a.name.length ? b : a)).name
}

function lineNote(entries: ShoppingEntry[], hasAmount: boolean): string | null {
  // "efter smak" är onödigt när ett annat recept anger en mängd.
  const notes = entries.filter((e) => e.note && (!hasAmount || e.amount !== null)).map((e) => e.note!)
  return [...new Set(notes)].slice(0, 2).join(', ') || null
}

/** Ändrar en rads totalmängd utan att röra receptens egna mängder. */
export function adjustLine(line: ShoppingLine, amount: number, unit: Unit, now: number): { put: ShoppingEntry[]; remove: string[] } {
  const own = line.entries.filter((e) => e.kind !== 'adjustment')
  const remove = line.entries.filter((e) => e.kind === 'adjustment').map((e) => e.id)
  const via = conversionFor(line.entries)
  const target = line.unit ? convert(amount, unit, line.unit, via) : null
  if (line.unit === null || target === null) {
    // Ingen gemensam enhet att justera mot. Den nya mängden ersätter de gamla.
    const [e, ...rest] = own
    return { put: [{ ...e, amount, unit, note: null }, ...rest.map((x) => ({ ...x, amount: null, unit: null }))], remove }
  }
  if (own.length === 1 && own[0].kind === 'manual') return { put: [{ ...own[0], amount, unit }], remove }
  const sum = own.reduce((s, e) => s + (e.amount !== null && e.unit ? convert(e.amount, e.unit, line.unit!, via)! : 0), 0)
  const diff = target - sum
  if (Math.abs(diff) < 1e-9) return { put: [], remove }
  return {
    put: [{ ...own[0], id: newId(), kind: 'adjustment', amount: diff, unit: line.unit, batchId: null, recipeId: null, recipeTitle: null, servings: null, price: null, addedAt: now }],
    remove,
  }
}
