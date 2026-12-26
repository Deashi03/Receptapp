import type { Department, ImageRole, Nutrient, Recipe } from './schema'

export const DIFFICULTY: Record<Recipe['difficulty'], string> = {
  easy: 'Enkel',
  medium: 'Medel',
  advanced: 'Avancerad',
  unknown: 'Okänd svårighetsgrad',
}
export const DEPARTMENT: Record<Department, string> = {
  'frukt-gront': 'Frukt och grönt',
  mejeri: 'Mejeri',
  'kott-fisk': 'Kött och fisk',
  torrvaror: 'Torrvaror',
  frys: 'Frys',
  ovrigt: 'Övrigt',
}
export const IMAGE_ROLE: Record<ImageRole, string> = {
  cover: 'Huvudbild',
  ingredient: 'Ingredienser',
  prep: 'Förberedelse',
  step: 'Steg',
  result: 'Färdig rätt',
  other: 'Annat',
}
export const NUTRIENT: Record<Nutrient, { label: string; unit: string; decimals: number }> = {
  energyKcal: { label: 'Energi', unit: 'kcal', decimals: 0 },
  proteinG: { label: 'Protein', unit: 'g', decimals: 0 },
  carbsG: { label: 'Kolhydrater', unit: 'g', decimals: 0 },
  sugarsG: { label: 'varav sockerarter', unit: 'g', decimals: 1 },
  fatG: { label: 'Fett', unit: 'g', decimals: 0 },
  saturatedFatG: { label: 'varav mättat fett', unit: 'g', decimals: 1 },
  fiberG: { label: 'Fiber', unit: 'g', decimals: 1 },
  saltG: { label: 'Salt', unit: 'g', decimals: 1 },
}
export const SOURCE_TYPE: Record<Recipe['source']['type'], string> = {
  book: 'Kokbok',
  web: 'Webbsida',
  pdf: 'PDF',
  photo: 'Fotografi',
  handwritten: 'Handskriven anteckning',
  ai: 'AI-konversation',
  own: 'Eget recept',
  other: 'Annan källa',
}
export const STATUS = { verified: 'Källverifierat', estimate: 'Uppskattning', example: 'Exempeldata', manual: 'Manuellt angivet' }
