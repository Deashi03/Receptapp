import { examples, minimal } from '../scripts/example-recipes'
import { recipeSchema, type Recipe, type RecipeInput } from '../src/domain/recipe/schema'

export const parse = (r: RecipeInput): Recipe => recipeSchema.parse(r)
export const chicken = () => parse(examples[0])
export const soup = () => parse(examples[1])
export const porridge = () => parse(minimal)

type Ing = RecipeInput['ingredientGroups'][number]['ingredients'][number]
export function recipeWith(ingredients: Ing[], extra: Partial<RecipeInput> = {}): Recipe {
  return parse({
    id: 'test',
    schemaVersion: '1.0',
    titleSv: 'Test',
    servings: { base: 4 },
    ingredientGroups: [{ id: 'g', ingredients }],
    steps: [{ id: 's1', text: 'Laga maten.' }],
    ...extra,
  })
}
export const find = (r: Recipe, id: string) => r.ingredientGroups.flatMap((g) => g.ingredients).find((i) => i.id === id)!
