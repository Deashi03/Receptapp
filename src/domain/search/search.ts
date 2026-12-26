import { calculateNutrition, reliableProtein } from '../nutrition/nutrition'
import { planUsable } from '../planning/graph'
import { summarizePlan, type PlanSummary, type Tempo } from '../planning/schedule'
import { calculatePrice, reliablePerServing, type PriceResult } from '../pricing/pricing'
import { allIngredients, type Ingredient, type Recipe } from '../recipe/schema'
import { fold, normalize } from './normalize'
import { synonymsOf } from './synonyms'

export interface RecipeTime {
  totalMin: number | null
  activeMin: number | null
  advanceMin: number | null
  fromPlan: boolean
}

/** Uppskattad tid för valt portionsantal. Planen används när den går att lita på. */
export function recipeTime(r: Recipe, servings: number, tempo: Tempo = 'normal'): RecipeTime {
  if (planUsable(r)) {
    const s: PlanSummary = summarizePlan(r.plan!, { servings, base: r.servings.base, tempo })
    const total = s.withoutAdvanceMin ?? s.totalMin
    return { totalMin: total, activeMin: s.activeMin, advanceMin: s.withoutAdvanceMin === null ? r.time.advanceMin : s.totalMin - total, fromPlan: true }
  }
  return { totalMin: r.time.totalMin, activeMin: r.time.activeMin, advanceMin: r.time.advanceMin, fromPlan: false }
}

export interface Indexed {
  recipe: Recipe
  text: string
  folded: string
  time: RecipeTime
  price: PriceResult
  pricePerServing: number | null
  protein: number | null
}

const cache = new Map<string, { rev: string; day: string; byServings: Map<number, Indexed> }>()

/** Som indexRecipe men återanvänder resultatet tills receptets innehåll ändras eller dygnet skiftar. */
export function indexCached(rec: { id: string; rev: string; recipe: Recipe }, servings: number | null): Indexed {
  const day = new Date().toDateString()
  let c = cache.get(rec.id)
  if (!c || c.rev !== rec.rev || c.day !== day) cache.set(rec.id, (c = { rev: rec.rev, day, byServings: new Map() }))
  const n = servings ?? rec.recipe.servings.base
  let ix = c.byServings.get(n)
  if (!ix) c.byServings.set(n, (ix = indexRecipe(rec.recipe, n)))
  return ix
}

/** Indexerar ett recept. servings = null betyder receptets egna basportioner. */
export function indexRecipe(r: Recipe, servings: number | null): Indexed {
  const n = servings ?? r.servings.base
  const c = r.categories
  const ings = allIngredients(r)
  const fields = [
    r.titleSv,
    r.originalTitle,
    ...r.alternativeTitles,
    ...ings.flatMap((i) => [i.name, i.normalizedName, ...i.aliases, ...synonymsOf(i.normalizedName ?? i.name)]),
    ...c.cuisine,
    ...c.mainIngredient,
    ...c.dishType,
    ...c.usage,
    ...c.method,
    ...c.properties,
    ...c.keywords,
    ...r.equipment.map((e) => e.name),
    r.source.name,
  ].filter((x): x is string => !!x)
  const norm = fields.map(normalize)
  // Sammanskriven form gör att "wok-rätt", "wok rätt" och "wokrätt" hittar varandra.
  const text = ` ${norm.join(' | ')} | ${norm.map((f) => f.replace(/ /g, '')).join(' | ')} `
  const time = recipeTime(r, n)
  const price = calculatePrice(r, n)
  return {
    recipe: r,
    text,
    folded: fold(text.replace(/\|/g, ' ')),
    time,
    price,
    pricePerServing: reliablePerServing(price),
    protein: reliableProtein(calculateNutrition(r, n)),
  }
}

export interface Filters {
  query: string
  mainIngredient: string | null
  cuisine: string | null
  dishType: string | null
  method: string | null
  maxMinutes: number | null
  difficulty: Recipe['difficulty'] | null
  maxPrice: number | null
  minProtein: number | null
  favorite: boolean
  collectionId: string | null
  /** Portionsantal för pris och protein. null = varje recepts basportioner. */
  servings: number | null
}

export const NO_FILTERS: Filters = {
  query: '',
  mainIngredient: null,
  cuisine: null,
  dishType: null,
  method: null,
  maxMinutes: null,
  difficulty: null,
  maxPrice: null,
  minProtein: null,
  favorite: false,
  collectionId: null,
  servings: null,
}

export function matchesQuery(ix: Pick<Indexed, 'text' | 'folded'>, query: string): boolean {
  const q = normalize(query)
  if (!q) return true
  if (ix.text.includes(q) || ix.text.includes(q.replace(/ /g, ''))) return true
  return q.split(' ').every((w) => ix.text.includes(w) || (fold(w) === w && ix.folded.includes(w)))
}

const has = (tags: string[], v: string | null) => v === null || tags.some((t) => normalize(t) === normalize(v))

/** Okända eller ofullständiga värden kommer aldrig med i ett exakt tröskelfilter. */
export function matches(ix: Indexed, f: Filters, lib: { favorite: boolean; collectionIds: string[] }): boolean {
  const r = ix.recipe
  return (
    matchesQuery(ix, f.query) &&
    has(r.categories.mainIngredient, f.mainIngredient) &&
    has(r.categories.cuisine, f.cuisine) &&
    has(r.categories.dishType, f.dishType) &&
    has(r.categories.method, f.method) &&
    (f.maxMinutes === null || (ix.time.totalMin !== null && ix.time.totalMin <= f.maxMinutes)) &&
    (f.difficulty === null || r.difficulty === f.difficulty) &&
    (f.maxPrice === null || (ix.pricePerServing !== null && ix.pricePerServing <= f.maxPrice)) &&
    (f.minProtein === null || (ix.protein !== null && ix.protein >= f.minProtein)) &&
    (!f.favorite || lib.favorite) &&
    (f.collectionId === null || lib.collectionIds.includes(f.collectionId))
  )
}

export type Sort = 'title' | 'added' | 'time' | 'price' | 'protein'

export function compareRecipes(sort: Sort, a: { ix: Indexed; addedAt: string }, b: { ix: Indexed; addedAt: string }): number {
  const byTitle = a.ix.recipe.titleSv.localeCompare(b.ix.recipe.titleSv, 'sv')
  const last = (x: number | null, y: number | null, dir: 1 | -1) =>
    x === y ? byTitle : x === null ? 1 : y === null ? -1 : (x - y) * dir || byTitle
  if (sort === 'added') return b.addedAt.localeCompare(a.addedAt) || byTitle
  if (sort === 'time') return last(a.ix.time.totalMin, b.ix.time.totalMin, 1)
  if (sort === 'price') return last(a.ix.pricePerServing, b.ix.pricePerServing, 1)
  if (sort === 'protein') return last(a.ix.protein, b.ix.protein, -1)
  return byTitle
}

export interface PantryMatch {
  recipe: Recipe
  used: string[]
  /** Liknar något hemma men är inte säkert samma vara. Räknas som saknat. */
  maybe: { ingredient: string; have: string }[]
  missing: string[]
  missingMinor: string[]
}

type Hit = 'exact' | 'maybe' | null

export function ingredientHit(ing: Pick<Ingredient, 'name' | 'normalizedName' | 'aliases'>, have: string): Hit {
  const names = [ing.name, ing.normalizedName, ...ing.aliases].filter((x): x is string => !!x).map(normalize)
  const mine = synonymsOf(have)
  if (names.some((n) => mine.includes(n))) return 'exact'
  const h = normalize(have)
  if (h.length < 3) return null
  return names.some((n) => n.includes(h) || (n.length >= 4 && h.includes(n))) ? 'maybe' : null
}

export function pantrySearch(recipes: Recipe[], have: string[], staples: string[]): PantryMatch[] {
  const out: PantryMatch[] = []
  for (const recipe of recipes) {
    const m: PantryMatch = { recipe, used: [], maybe: [], missing: [], missingMinor: [] }
    for (const ing of allIngredients(recipe)) {
      if (ing.optional) continue
      const hits = have.map((h) => ({ h, hit: ingredientHit(ing, h) }))
      if (hits.some((x) => x.hit === 'exact')) {
        if (!m.used.includes(ing.name)) m.used.push(ing.name)
        continue
      }
      if (staples.some((x) => ingredientHit(ing, x) === 'exact')) continue
      const maybe = hits.find((x) => x.hit === 'maybe')
      if (maybe) m.maybe.push({ ingredient: ing.name, have: maybe.h })
      const target = ing.essential ? m.missing : m.missingMinor
      if (!target.includes(ing.name)) target.push(ing.name)
    }
    if (m.used.length || m.maybe.length) out.push(m)
  }
  return out.sort(
    (a, b) =>
      b.used.length - a.used.length ||
      a.missing.length - b.missing.length ||
      b.maybe.length - a.maybe.length ||
      a.missingMinor.length - b.missingMinor.length ||
      a.recipe.titleSv.localeCompare(b.recipe.titleSv, 'sv'),
  )
}
