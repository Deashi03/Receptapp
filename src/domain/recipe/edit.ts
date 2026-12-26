import { allIngredients, type DataUpdate, type Ingredient, type Recipe, type RecipeImage } from './schema'
import { replaceToken, tokensIn } from './text'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Tar bort referenser till ingredienser och steg som inte längre finns. */
export function pruneReferences(r: Recipe, removedNames: Map<string, string>): Recipe {
  const ings = new Set(allIngredients(r).map((i) => i.id))
  const steps = new Set(r.steps.map((s) => s.id))
  const clean = (text: string) => {
    let out = text
    for (const t of tokensIn(text)) if (!ings.has(t.id)) out = replaceToken(out, t.id, removedNames.get(t.id)?.toLowerCase() ?? 'borttagen ingrediens')
    return out
  }
  return {
    ...r,
    steps: r.steps.map((s) => ({ ...s, text: clean(s.text) })),
    images: r.images.map((i) => ({ ...i, stepIds: i.stepIds.filter((s) => steps.has(s)) })),
    plan: r.plan && {
      ...r.plan,
      tasks: r.plan.tasks.map((t) => ({ ...t, instruction: clean(t.instruction), stepIds: t.stepIds.filter((s) => steps.has(s)) })),
    },
  }
}

export interface EditEffects {
  priceStale: string[]
  nutritionStale: string[]
  planNeedsReview: boolean
}

/**
 * Körs när en redigering sparas. Mängdändringar räknas om direkt. Byts själva råvaran
 * utan nytt underlag markeras dess pris och näring som inaktuella i stället för att gissas.
 */
export function reconcileEdit(before: Recipe, after: Recipe, now: string): { recipe: Recipe; effects: EditEffects } {
  const old = new Map(allIngredients(before).map((i) => [i.id, i]))
  const effects: EditEffects = { priceStale: [], nutritionStale: [], planNeedsReview: false }
  const fix = (i: Ingredient): Ingredient => {
    const o = old.get(i.id)
    if (!o || (o.name === i.name && o.specification === i.specification)) return i
    const price = i.price && same(o.price, i.price) ? { ...i.price, stale: true } : i.price
    const nutrition = i.nutrition && same(o.nutrition, i.nutrition) ? { ...i.nutrition, stale: true } : i.nutrition
    if (price?.stale) effects.priceStale.push(i.name)
    if (nutrition?.stale) effects.nutritionStale.push(i.name)
    const renamed = o.name !== i.name
    return {
      ...i,
      price,
      nutrition,
      // Grundformen, alias och omräkningstal hörde till den gamla råvaran.
      ...(renamed && o.normalizedName === i.normalizedName ? { namePlural: null, normalizedName: null, aliases: [], density: null, gramsPerPiece: null } : {}),
    }
  }
  let recipe: Recipe = { ...after, updatedAt: now, ingredientGroups: after.ingredientGroups.map((g) => ({ ...g, ingredients: g.ingredients.map(fix) })) }
  const basis = (r: Recipe) =>
    allIngredients(r).map((i) => [i.id, i.name, i.specification, i.amount, i.amountMax, i.unit, i.scaling, i.optional])
  if (!same(basis(before), basis(recipe)) || before.servings.base !== recipe.servings.base) {
    recipe = {
      ...recipe,
      priceScenarios: recipe.priceScenarios.map((s) => ({ ...s, stale: true })),
      nutritionEstimate: recipe.nutritionEstimate && { ...recipe.nutritionEstimate, stale: true },
    }
  }
  const structure = (r: Recipe) => [
    allIngredients(r).map((i) => [i.id, i.name]).sort(),
    r.steps.map((s) => [s.id, s.text]),
  ]
  if (recipe.plan && !same(structure(before), structure(recipe))) {
    effects.planNeedsReview = true
    recipe = { ...recipe, plan: { ...recipe.plan, needsReview: true } }
  }
  return { recipe: pruneReferences(recipe, new Map([...old].map(([id, i]) => [id, i.name]))), effects }
}

/** Originalets innehåll tillbaka. Egna bilder följer med, men originalets huvudbild gäller igen. */
export function restoreOriginal(current: Recipe, original: Recipe, now: string): Recipe {
  return { ...structuredClone(original), images: withUserImages(original, current.images), updatedAt: now }
}

export function withUserImages(target: Recipe, images: RecipeImage[]): RecipeImage[] {
  const steps = new Set(target.steps.map((s) => s.id))
  const ids = new Set(target.images.map((i) => i.id))
  const hasCover = target.images.some((i) => i.role === 'cover')
  const own = images
    .filter((i) => i.origin === 'user' && !ids.has(i.id))
    .map((i) => ({ ...i, stepIds: i.stepIds.filter((s) => steps.has(s)), role: i.role === 'cover' && hasCover ? ('result' as const) : i.role }))
  return [...structuredClone(target.images), ...own]
}

export const coverOf = (r: Pick<Recipe, 'images'>): RecipeImage | null => r.images.find((i) => i.role === 'cover') ?? null

export function setCover(r: Recipe, imageId: string): Recipe {
  return {
    ...r,
    images: r.images.map((i) => (i.id === imageId ? { ...i, role: 'cover', placement: 'certain' } : i.role === 'cover' ? { ...i, role: 'result' } : i)),
  }
}

export interface UpdatePreview {
  recipe: Recipe
  applied: string[]
  skipped: string[]
  warnings: string[]
}

/** Uppdatering av pris, näring och plan. Rör aldrig ingredienser, steg, bilder eller anteckningar. */
export function applyDataUpdate(r: Recipe, u: DataUpdate, now: string): UpdatePreview {
  const byId = new Map(u.ingredients.map((i) => [i.ingredientId, i]))
  const applied: string[] = []
  const known = new Set(allIngredients(r).map((i) => i.id))
  const skipped = u.ingredients.filter((i) => !known.has(i.ingredientId)).map((i) => `Ingrediensen ${i.ingredientId} finns inte längre i receptet.`)
  const warnings: string[] = []
  if (u.baseUpdatedAt === null) warnings.push('Uppdateringen anger inte vilken version av receptet den bygger på.')
  else if (r.updatedAt !== u.baseUpdatedAt) warnings.push('Receptet har ändrats sedan underlaget exporterades. Kontrollera att uppgifterna fortfarande stämmer.')
  const ingredientGroups = r.ingredientGroups.map((g) => ({
    ...g,
    ingredients: g.ingredients.map((i) => {
      const x = byId.get(i.id)
      if (!x) return i
      const what = [x.price !== undefined && 'pris', x.nutrition !== undefined && 'näring'].filter(Boolean)
      if (what.length) applied.push(`${i.name}: ${what.join(' och ')}`)
      return { ...i, price: x.price === undefined ? i.price : x.price, nutrition: x.nutrition === undefined ? i.nutrition : x.nutrition }
    }),
  }))
  if (u.priceScenarios) applied.push('Prisscenarier')
  if (u.nutritionEstimate !== undefined) applied.push('Näringsvärden per portion')
  if (u.plan) applied.push('Smart matlagningsplan')
  return {
    recipe: {
      ...r,
      ingredientGroups,
      priceScenarios: u.priceScenarios ?? r.priceScenarios,
      nutritionEstimate: u.nutritionEstimate === undefined ? r.nutritionEstimate : u.nutritionEstimate,
      plan: u.plan ?? r.plan,
      updatedAt: now,
    },
    applied,
    skipped,
    warnings,
  }
}

/** Fingeravtryck av innehållet, oberoende av ID och metadata. */
export function fingerprint(r: Recipe): string {
  const s = JSON.stringify([
    allIngredients(r).map((i) => [i.name.toLowerCase(), i.amount, i.unit]),
    r.steps.map((x) => x.text.replace(/\{\{[^}]*\}\}/g, '#').toLowerCase()),
  ])
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16)
}
