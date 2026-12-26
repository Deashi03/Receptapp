import { calculableAmount, formatQuantity, scaleIngredient } from '../ingredients/scaling'
import { baseUnit, convert, dimensionOf, toBase, type Dimension } from '../ingredients/units'
import { choosePackages, type PackageChoice } from '../pricing/pricing'
import { allIngredients, DEPARTMENTS, type Department, type Price, type Recipe, type Unit } from '../recipe/schema'
import { normalize } from '../search/normalize'
import { displayName } from '../recipe/text'
import { newId } from '../planning/timers'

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

/** Torkad och färsk vara får olika nyckel och slås därför aldrig ihop. */
export const mergeKey = (name: string, specification: string | null): string =>
  `${normalize(name)}|${normalize(specification ?? '')}`

export function entriesFromRecipe(recipe: Recipe, servings: number, now: number): ShoppingEntry[] {
  const batchId = newId()
  return allIngredients(recipe)
    .filter((i) => !i.optional && !/(^|\s)(kran)?vatten$/.test(normalize(i.normalizedName ?? i.name)))
    .map((ing) => {
      const need = calculableAmount(ing, servings, recipe.servings.base)
      const scaled = scaleIngredient(ing, servings, recipe.servings.base)
      // Köp så att det räcker: övre gränsen i ett intervall.
      const amount = need ? (scaled.amountMax ?? need.amount) : null
      const spec = ing.specification
      return {
        id: newId(),
        name: displayName(ing, servings, recipe.servings.base),
        key: mergeKey(ing.normalizedName ?? ing.name, spec),
        amount,
        unit: need?.unit ?? null,
        note: amount === null ? (scaled.instruction ?? 'mängd anges inte') : spec,
        department: ing.department,
        kind: 'recipe',
        batchId,
        recipeId: recipe.id,
        recipeTitle: recipe.titleSv,
        servings,
        density: ing.density,
        gramsPerPiece: ing.gramsPerPiece,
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
  /** I g, ml eller st. null = mängd anges inte. */
  amount: number | null
  unit: Unit | null
  text: string
  entries: ShoppingEntry[]
  purchase: PackageChoice | null
  price: Price | null
}

export function buildLines(entries: ShoppingEntry[]): ShoppingLine[] {
  const groups = new Map<string, ShoppingEntry[]>()
  for (const e of entries) {
    const k = `${e.checked ? 1 : 0}|${e.key}`
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  const lines: ShoppingLine[] = []
  for (const [k, group] of groups) {
    const via = {
      density: group.find((e) => e.density)?.density ?? null,
      gramsPerPiece: group.find((e) => e.gramsPerPiece)?.gramsPerPiece ?? null,
    }
    const dims = new Map<Dimension | 'none', ShoppingEntry[]>()
    for (const e of group) {
      const d = e.amount !== null && e.unit ? dimensionOf(e.unit) : 'none'
      dims.set(d, [...(dims.get(d) ?? []), e])
    }
    // Slå ihop olika sorters mått bara när en känd omräkning finns, och då till vikt.
    const mass = dims.get('mass')
    if (mass)
      for (const d of ['volume', 'count'] as const) {
        const other = dims.get(d)
        if (other?.every((e) => convert(e.amount!, e.unit!, 'g', via) !== null)) {
          mass.push(...other)
          dims.delete(d)
        }
      }
    for (const [d, es] of dims) {
      if (es.every((e) => e.kind === 'adjustment')) continue
      const unit = d === 'none' ? null : baseUnit(d)
      const amount = unit ? Math.max(0, es.reduce((s, e) => s + convert(e.amount!, e.unit!, unit, via)!, 0)) : null
      const price = es.find((e) => e.price)?.price ?? null
      const first = es[0]
      // Enheten som receptet använder ger en naturligare visning, t.ex. msk.
      const shownUnit = unit && es.every((e) => e.unit === first.unit) ? first.unit! : unit
      lines.push({
        id: `${k}|${d}`,
        name: first.name,
        note: d === 'none' ? first.note : (es.find((e) => e.kind === 'recipe')?.note ?? null),
        department: first.department,
        checked: first.checked,
        amount,
        unit,
        text: amount && unit && shownUnit ? `${formatQuantity(amount / toBase(1, shownUnit), null, shownUnit)}${unit === 'st' ? ' st' : ''}` : '',
        entries: es,
        price,
        purchase: price && amount && unit ? choosePackages({ amount, unit }, price, via) : null,
      })
    }
  }
  return lines.sort(
    (a, b) => DEPARTMENTS.indexOf(a.department) - DEPARTMENTS.indexOf(b.department) || a.name.localeCompare(b.name, 'sv'),
  )
}

/** Ändrar en rads totalmängd utan att röra receptens egna mängder. */
export function adjustLine(line: ShoppingLine, amount: number, unit: Unit, now: number): { put: ShoppingEntry[]; remove: string[] } {
  const target = line.unit ? convert(amount, unit, line.unit, line.entries.find((e) => e.density || e.gramsPerPiece) ?? { density: null, gramsPerPiece: null }) : null
  if (line.unit === null || target === null) {
    const e = line.entries[0]
    return { put: [{ ...e, amount, unit, note: null }], remove: [] }
  }
  const old = line.entries.filter((e) => e.kind === 'adjustment')
  const own = line.entries.filter((e) => e.kind !== 'adjustment')
  if (own.length === 1 && own[0].kind === 'manual') return { put: [{ ...own[0], amount, unit }], remove: old.map((e) => e.id) }
  const via = { density: own.find((e) => e.density)?.density ?? null, gramsPerPiece: own.find((e) => e.gramsPerPiece)?.gramsPerPiece ?? null }
  const sum = own.reduce((s, e) => s + (e.amount !== null && e.unit ? convert(e.amount, e.unit, line.unit!, via)! : 0), 0)
  const diff = target - sum
  const remove = old.map((e) => e.id)
  if (Math.abs(diff) < 1e-9) return { put: [], remove }
  return {
    put: [{ ...own[0], id: newId(), kind: 'adjustment', amount: diff, unit: line.unit, batchId: null, recipeId: null, recipeTitle: null, servings: null, price: null, addedAt: now }],
    remove,
  }
}
