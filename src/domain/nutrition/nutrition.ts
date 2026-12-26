import { calculableAmount, scaleIngredient } from '../ingredients/scaling'
import { convert } from '../ingredients/units'
import { isWater } from '../shopping/identity'
import { allIngredients, NUTRIENTS, type Nutrient, type Recipe } from '../recipe/schema'

export interface NutrientResult {
  /** complete = alla råvaror, partial = delsumma, estimate = importerat värde, missing = okänt */
  status: 'complete' | 'partial' | 'estimate' | 'missing'
  total: number | null
  perServing: number | null
  missing: string[]
}

export interface NutritionResult {
  servings: number
  values: Record<Nutrient, NutrientResult>
  excluded: string[]
  hasStale: boolean
  isExample: boolean
  estimateSource: string | null
  mixedForms: boolean
}

export function calculateNutrition(recipe: Recipe, servings: number): NutritionResult {
  const sums = Object.fromEntries(
    NUTRIENTS.map((n) => [n, { sum: 0, any: false, missing: [] as string[] }]),
  ) as Record<Nutrient, { sum: number; any: boolean; missing: string[] }>
  const excluded: string[] = []
  const forms = new Set<string>()
  let hasStale = !!recipe.nutritionEstimate?.stale
  let isExample = false

  for (const ing of allIngredients(recipe)) {
    if (isWater(ing.normalizedName ?? ing.name)) continue
    if (ing.optional) {
      excluded.push(ing.name)
      continue
    }
    const nut = ing.nutrition
    const scaled = scaleIngredient(ing, servings, recipe.servings.base)
    if (ing.scaling.type === 'toTaste') {
      // En okänd mängd gör bara de ämnen ofullständiga som råvaran faktiskt bidrar med.
      excluded.push(ing.name)
      if (nut && !nut.stale) for (const n of NUTRIENTS) if ((nut.values[n] ?? 0) > 0) sums[n].missing.push(ing.name)
      continue
    }
    if (scaled.amount === null) {
      // Receptet behöver varan men säger inte hur mycket. Då är inget av värdena fullständigt.
      for (const n of NUTRIENTS) sums[n].missing.push(ing.name)
      continue
    }
    if (nut?.stale) hasStale = true
    const need = calculableAmount(ing, servings, recipe.servings.base)
    const inBasis = nut && !nut.stale && need ? convert(need.amount, need.unit, nut.basis.unit, ing) : null
    if (nut && inBasis !== null) {
      forms.add(nut.form)
      if (nut.status === 'example') isExample = true
    }
    for (const n of NUTRIENTS) {
      const v = nut?.values[n] ?? null
      if (inBasis === null || v === null) sums[n].missing.push(ing.name)
      else {
        sums[n].sum += (inBasis / nut!.basis.amount) * v * nut!.consumedShare
        sums[n].any = true
      }
    }
  }

  const est = recipe.nutritionEstimate && !recipe.nutritionEstimate.stale ? recipe.nutritionEstimate : null
  let usedEstimate = false
  const values = Object.fromEntries(
    NUTRIENTS.map((n): [Nutrient, NutrientResult] => {
      const s = sums[n]
      const e = est?.perServing[n] ?? null
      if (s.missing.length && e !== null && est!.servings === servings) {
        usedEstimate = true
        return [n, { status: 'estimate', perServing: e, total: e * servings, missing: s.missing }]
      }
      if (!s.any) return [n, { status: 'missing', perServing: null, total: null, missing: s.missing }]
      return [n, { status: s.missing.length ? 'partial' : 'complete', total: s.sum, perServing: s.sum / servings, missing: s.missing }]
    }),
  ) as Record<Nutrient, NutrientResult>
  return {
    servings,
    values,
    excluded,
    hasStale,
    isExample: isExample || (usedEstimate && recipe.isExample),
    estimateSource: usedEstimate ? est!.sourceName : null,
    mixedForms: forms.has('raw') && forms.has('cooked'),
  }
}

export const reliableProtein = (n: NutritionResult): number | null => {
  const p = n.values.proteinG
  return p.status === 'complete' || p.status === 'estimate' ? p.perServing : null
}
