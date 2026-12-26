import type { ImageAnnotations, Recipe, RecipeImage } from '../recipe/schema'

/**
 * Gränssnitt för bildtolkning. I 0.1 finns bara filflödet: exportera underlag, låt en AI
 * svara med JSON och importera svaret. En framtida integration kan leverera samma data.
 */
export interface ImageAnnotator {
  readonly name: string
  annotate(input: { recipe: Recipe; images: RecipeImage[] }): Promise<ImageAnnotations>
}

export interface AnnotationProposal {
  image: RecipeImage
  proposed: RecipeImage
  explanation: string | null
  confidence: 'high' | 'medium' | 'low'
  notes: string[]
}

/** Matchar förslag mot receptet. Ingenting ändras förrän användaren godkänner. */
export function proposalsFor(recipe: Recipe, a: ImageAnnotations): { proposals: AnnotationProposal[]; problems: string[] } {
  if (a.recipeId !== recipe.id) return { proposals: [], problems: ['Filen gäller ett annat recept.'] }
  const images = new Map(recipe.images.map((i) => [i.id, i]))
  const steps = new Set(recipe.steps.map((s) => s.id))
  const problems: string[] = []
  const proposals: AnnotationProposal[] = []
  for (const x of a.annotations) {
    const image = images.get(x.imageId)
    if (!image) {
      problems.push(`Bilden ${x.imageId} finns inte i receptet. Förslaget hoppas över.`)
      continue
    }
    const stepIds = x.stepIds.filter((s) => steps.has(s))
    const notes = stepIds.length < x.stepIds.length ? ['Ett föreslaget steg finns inte längre och har tagits bort.'] : []
    proposals.push({
      image,
      proposed: { ...image, role: x.role, stepIds, altSv: x.altSv ?? image.altSv, placement: 'certain' },
      explanation: x.explanation,
      confidence: x.confidence,
      notes,
    })
  }
  return { proposals, problems }
}
