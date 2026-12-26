/**
 * Receptformatet, version 1.0. Den här filen är enda källan till formatet:
 * JSON-schemana i /schemas genereras härifrån (npm run generate).
 */
import { z } from 'zod'

// Appens CSP tillåter inte kod som skapas under körning, så Zod får inte försöka.
z.config({ jitless: true })

export const SCHEMA_VERSION = '1.0'

export const UNITS = ['g', 'kg', 'ml', 'dl', 'l', 'krm', 'tsk', 'msk', 'st'] as const
export type Unit = (typeof UNITS)[number]

const text = (max: number) => z.string().trim().max(max)
const requiredText = (max: number) => text(max).min(1)
const optText = (max: number) => text(max).nullable().default(null)
const id = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/, 'ID får bara innehålla A–Z, a–z, 0–9, punkt, bindestreck och understreck')
const nonNeg = z.number().finite().min(0)
const positive = z.number().finite().positive()
const optNonNeg = nonNeg.nullable().default(null)
const optPositive = positive.nullable().default(null)
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}([T ].*)?$/, 'Datum anges som ÅÅÅÅ-MM-DD')
  .nullable()
  .default(null)
const url = z
  .string()
  .max(2000)
  .regex(/^https?:\/\//i, 'Länkar måste börja med http:// eller https://')
  .nullable()
  .default(null)

export const NUTRIENTS = [
  'energyKcal',
  'proteinG',
  'carbsG',
  'fatG',
  'fiberG',
  'sugarsG',
  'saturatedFatG',
  'saltG',
] as const
export type Nutrient = (typeof NUTRIENTS)[number]

export const nutrientValuesSchema = z
  .object({
    energyKcal: optNonNeg,
    proteinG: optNonNeg,
    carbsG: optNonNeg,
    fatG: optNonNeg,
    fiberG: optNonNeg,
    sugarsG: optNonNeg,
    saturatedFatG: optNonNeg,
    saltG: optNonNeg,
  })
  .describe('null = uppgift saknas. 0 används bara när källan faktiskt anger noll.')

export const priceSchema = z
  .object({
    productName: requiredText(200),
    options: z
      .array(
        z.object({
          amount: positive.describe('Förpackningens innehåll i angiven enhet'),
          unit: z.enum(UNITS),
          priceSek: nonNeg.describe('Pris för hela förpackningen i kronor'),
          comparePriceText: optText(100),
          offerText: optText(200),
          offerValidUntil: date,
        }),
      )
      .min(1)
      .max(12),
    store: optText(200).describe('Referensbutik. null om butik inte är känd.'),
    date,
    url,
    sourceNote: optText(500),
    status: z.enum(['verified', 'estimate', 'example', 'manual']).default('estimate'),
    stale: z.boolean().default(false),
  })
  .describe('Prisunderlag för en ingrediens')

export const nutritionSchema = z
  .object({
    basis: z.object({ amount: positive, unit: z.enum(UNITS) }).describe('Vanligen 100 g eller 100 ml'),
    values: nutrientValuesSchema,
    form: z.enum(['raw', 'cooked', 'unknown']).default('unknown'),
    consumedShare: z
      .number()
      .min(0)
      .max(1)
      .default(1)
      .describe('Andel som faktiskt äts, t.ex. 0.3 för marinad som hälls av'),
    sourceName: optText(200),
    url,
    date,
    status: z.enum(['verified', 'estimate', 'example', 'manual']).default('estimate'),
    stale: z.boolean().default(false),
  })
  .describe('Näringsunderlag för en ingrediens')

export const DEPARTMENTS = ['frukt-gront', 'mejeri', 'kott-fisk', 'torrvaror', 'frys', 'ovrigt'] as const
export type Department = (typeof DEPARTMENTS)[number]

export const ingredientSchema = z.object({
  id,
  name: requiredText(200).describe('Svenskt namn så som det ska visas'),
  namePlural: optText(200).describe('Pluralform för styckvaror, t.ex. "morötter". Används när mängden är större än 1 st.'),
  normalizedName: optText(200).describe('Grundform i gemener, t.ex. "gul lök". Används för sök och inköp.'),
  aliases: z.array(text(200)).max(20).default([]),
  amount: optPositive.describe('Mängd för basportionerna. null när mängden inte är numerisk.'),
  amountMax: optPositive.describe('Övre gräns om källan anger ett intervall'),
  unit: z.enum(UNITS).nullable().default(null).describe('null för "efter smak" och liknande'),
  scaling: z
    .object({
      type: z.enum(['linear', 'fixed', 'manual', 'toTaste', 'custom']).default('linear'),
      instruction: optText(300).describe('Visas för manual och toTaste, t.ex. "efter smak"'),
      table: z
        .array(z.object({ servings: positive, amount: positive }))
        .max(30)
        .default([])
        .describe('Bara för custom: mängd per portionsantal'),
    })
    .default({ type: 'linear', instruction: null, table: [] }),
  optional: z.boolean().default(false),
  specification: optText(200).describe('T.ex. färsk, fryst, torkad, finhackad'),
  note: optText(500),
  originalText: optText(300).describe('Källans egen måttangivelse'),
  conversionUncertain: z.boolean().default(false),
  density: optPositive.describe('g per ml. Bara med känt underlag.'),
  gramsPerPiece: optPositive.describe('g per styck. Bara med känt underlag.'),
  department: z.enum(DEPARTMENTS).default('ovrigt'),
  essential: z.boolean().default(true).describe('false för småvaror som inte avgör om rätten går att laga'),
  price: priceSchema.nullable().default(null),
  nutrition: nutritionSchema.nullable().default(null),
})

export const timerDefinitionSchema = z.object({
  id,
  label: requiredText(200),
  durationSec: positive.max(60 * 60 * 24 * 14),
  durationMaxSec: optPositive,
  readyCondition: optText(500),
  remindEverySec: optPositive,
})

export const stepSchema = z.object({
  id,
  title: optText(200),
  text: requiredText(5000).describe(
    'Instruktion. {{ingrediens-id}} ersätts med skalad mängd och namn, {{ingrediens-id:0.5}} med halva mängden.',
  ),
  tip: optText(1000),
  timers: z.array(timerDefinitionSchema).max(10).default([]),
})

export const taskSchema = z.object({
  id,
  name: requiredText(200),
  instruction: requiredText(3000).describe('Samma {{ingrediens-id}}-syntax som i steg'),
  stepIds: z.array(id).max(50).default([]),
  dependencies: z.array(id).max(100).default([]).describe('Task-ID:n som måste vara klara innan momentet kan börja'),
  kind: z.enum(['active', 'passive', 'check']),
  durationSec: nonNeg.max(60 * 60 * 24 * 14),
  durationMaxSec: optPositive,
  durationEstimated: z.boolean().default(true).describe('false om tiden står i källan'),
  originalTimeText: optText(200),
  timeScaling: z.enum(['fixed', 'portion', 'batch', 'manual']).default('fixed'),
  batchServings: optPositive.describe('Portioner per omgång när timeScaling är batch'),
  resources: z
    .array(z.object({ resourceId: id, count: z.number().int().min(1).max(20).default(1), temperatureC: optPositive }))
    .max(20)
    .default([]),
  attention: z.enum(['hands-on', 'monitor', 'unattended']),
  monitorIntervalSec: optPositive,
  optional: z.boolean().default(false),
  prep: z
    .enum(['before', 'flexible', 'timeCritical'])
    .nullable()
    .default(null)
    .describe('Bara för förberedelser: före start, när som helst under tillagningen, eller strax före användning'),
  readyCondition: optText(500).describe('Hur man ser att momentet är klart'),
  timers: z.array(timerDefinitionSchema).max(10).default([]),
  priority: z.number().int().min(0).max(3).default(0).describe('3 = måste ske direkt när det går'),
  maxWaitSec: optNonNeg.describe('Längsta tid resultatet bör vänta på nästa moment'),
  advance: z.boolean().default(false).describe('Lång framförhållning, t.ex. marinering över natten'),
  note: optText(500),
})

export const planSchema = z.object({
  resources: z
    .array(z.object({ id, name: requiredText(100), count: z.number().int().min(0).max(20).default(1) }))
    .max(40)
    .default([]),
  tasks: z.array(taskSchema).min(1).max(150),
  basis: optText(1000).describe('Vad planen och tiderna bygger på'),
  needsReview: z.boolean().default(false),
})

export const IMAGE_ROLES = ['cover', 'ingredient', 'prep', 'step', 'result', 'other'] as const
export type ImageRole = (typeof IMAGE_ROLES)[number]

export const imageSchema = z.object({
  id,
  path: requiredText(300).describe('Relativ sökväg i paketet, t.ex. images/<recept-id>/cover.webp'),
  role: z.enum(IMAGE_ROLES).default('other'),
  stepIds: z.array(id).max(50).default([]),
  altSv: optText(500),
  comment: optText(500),
  origin: z.enum(['source', 'user']).default('source'),
  placement: z.enum(['certain', 'needsReview']).default('certain'),
  cropNote: optText(300),
})

export const recipeSchema = z.object({
  id,
  schemaVersion: z.literal(SCHEMA_VERSION),
  titleSv: requiredText(200),
  originalTitle: optText(200),
  originalLanguage: optText(50),
  alternativeTitles: z.array(text(200)).max(20).default([]),
  createdAt: date,
  updatedAt: date,
  isExample: z.boolean().default(false),
  source: z
    .object({
      type: z.enum(['book', 'web', 'pdf', 'photo', 'handwritten', 'ai', 'own', 'other']).default('other'),
      name: optText(300),
      author: optText(200),
      url,
      page: optText(50),
      processedAt: date,
      note: optText(1000),
    })
    .prefault({}),
  description: optText(2000),
  servings: z.object({ base: positive.max(200), yieldText: optText(200) }),
  time: z
    .object({
      originalText: optText(300),
      activeMin: optNonNeg,
      totalMin: optNonNeg.describe('Total tid exklusive framförhållning'),
      advanceMin: optNonNeg.describe('Framförhållning, t.ex. marinering'),
      advanceNote: optText(300),
      estimated: z.boolean().default(true),
      basis: optText(500),
    })
    .prefault({}),
  difficulty: z.enum(['easy', 'medium', 'advanced', 'unknown']).default('unknown'),
  ingredientGroups: z
    .array(z.object({ id, name: optText(200), ingredients: z.array(ingredientSchema).max(100) }))
    .min(1)
    .max(30),
  steps: z.array(stepSchema).min(1).max(100),
  plan: planSchema.nullable().default(null),
  images: z.array(imageSchema).max(100).default([]),
  categories: z
    .object({
      cuisine: z.array(text(80)).max(10).default([]),
      mainIngredient: z.array(text(80)).max(10).default([]),
      dishType: z.array(text(80)).max(10).default([]),
      usage: z.array(text(80)).max(10).default([]),
      method: z.array(text(80)).max(10).default([]),
      properties: z.array(text(80)).max(20).default([]),
      keywords: z.array(text(80)).max(30).default([]),
    })
    .prefault({}),
  equipment: z
    .array(z.object({ name: requiredText(100), count: z.number().int().min(1).max(20).default(1) }))
    .max(40)
    .default([]),
  priceScenarios: z
    .array(
      z.object({
        servings: positive,
        ingredientCostSek: optNonNeg,
        purchaseCostSek: optNonNeg,
        store: optText(200),
        date,
        basis: requiredText(1000),
        stale: z.boolean().default(false),
      }),
    )
    .max(30)
    .default([])
    .describe('Hela satsens kostnad per portionsantal. Används bara när råvarupriserna inte räcker.'),
  nutritionEstimate: z
    .object({
      perServing: nutrientValuesSchema,
      servings: positive.describe('Antal portioner som uppgiften bygger på'),
      sourceName: requiredText(300),
      url,
      date,
      stale: z.boolean().default(false),
    })
    .nullable()
    .default(null),
  quality: z
    .object({
      warnings: z.array(text(500)).max(50).default([]),
      missing: z.array(text(500)).max(50).default([]),
      aiEstimated: z.array(text(500)).max(50).default([]),
      needsReview: z.array(text(500)).max(50).default([]),
    })
    .prefault({}),
})

export const manifestSchema = z.object({
  format: z.literal('receptapp-package'),
  schemaVersion: z.literal(SCHEMA_VERSION),
  packageId: id,
  createdAt: date,
  note: optText(1000),
  recipes: z.array(z.string().max(300)).min(1).max(1000).describe('Sökvägar till receptfilerna, t.ex. recipes/<id>.json'),
})

export const imageAnnotationsSchema = z.object({
  format: z.literal('receptapp-image-annotations'),
  schemaVersion: z.literal(SCHEMA_VERSION),
  recipeId: id,
  annotations: z
    .array(
      z.object({
        imageId: id,
        role: z.enum(IMAGE_ROLES),
        stepIds: z.array(id).max(50).default([]),
        altSv: optText(500),
        explanation: optText(1000),
        confidence: z.enum(['high', 'medium', 'low']).default('low'),
      }),
    )
    .min(1)
    .max(100),
})

export const dataUpdateSchema = z.object({
  format: z.literal('receptapp-data-update'),
  schemaVersion: z.literal(SCHEMA_VERSION),
  recipeId: id,
  baseUpdatedAt: date.describe('updatedAt i det recept som uppdateringen bygger på'),
  ingredients: z
    .array(
      z.object({
        ingredientId: id,
        price: priceSchema.nullable().optional(),
        nutrition: nutritionSchema.nullable().optional(),
      }),
    )
    .max(500)
    .default([]),
  priceScenarios: recipeSchema.shape.priceScenarios.unwrap().optional(),
  nutritionEstimate: recipeSchema.shape.nutritionEstimate.unwrap().optional(),
  plan: planSchema.optional(),
})

export type Recipe = z.output<typeof recipeSchema>
export type RecipeInput = z.input<typeof recipeSchema>
export type Ingredient = z.output<typeof ingredientSchema>
export type Step = z.output<typeof stepSchema>
export type Task = z.output<typeof taskSchema>
export type Plan = z.output<typeof planSchema>
export type RecipeImage = z.output<typeof imageSchema>
export type Price = z.output<typeof priceSchema>
export type Nutrition = z.output<typeof nutritionSchema>
export type NutrientValues = z.output<typeof nutrientValuesSchema>
export type TimerDefinition = z.output<typeof timerDefinitionSchema>
export type ImageAnnotations = z.output<typeof imageAnnotationsSchema>
export type DataUpdate = z.output<typeof dataUpdateSchema>

export const allIngredients = (r: Pick<Recipe, 'ingredientGroups'>): Ingredient[] =>
  r.ingredientGroups.flatMap((g) => g.ingredients)
