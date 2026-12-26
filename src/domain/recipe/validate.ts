import { z } from 'zod'
import { validatePlan } from '../planning/graph'
import { allIngredients, recipeSchema, SCHEMA_VERSION, type Recipe } from './schema'
import { tokensIn } from './text'

export interface Validation<T> {
  value: T | null
  errors: string[]
  warnings: string[]
}

/** Översätter Zod-fel till korta svenska meddelanden med fältets plats. */
export function swedishIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 12).map((i) => {
    const where = i.path.length ? i.path.map(String).join(' → ') : 'filen'
    let what: string
    switch (i.code) {
      case 'invalid_type':
        what = i.input === undefined || /received undefined/.test(i.message) ? 'uppgiften saknas' : `fel typ av värde, ska vara ${i.expected}`
        break
      case 'invalid_value':
        what = `ogiltigt värde, tillåtet är: ${i.values.map(String).join(', ')}`
        break
      case 'too_small':
        what = i.origin === 'number' ? 'talet är för litet' : 'får inte vara tomt'
        break
      case 'too_big':
        what = i.origin === 'number' ? 'talet är för stort' : 'innehållet är för långt'
        break
      default:
        what = i.message
    }
    return `${where}: ${what}`
  })
}

export function checkVersion(raw: unknown): string | null {
  const v = (raw as { schemaVersion?: unknown } | null)?.schemaVersion
  if (typeof v === 'string' && v !== SCHEMA_VERSION)
    return `Formatversion ${v.slice(0, 20)} stöds inte. Den här appen läser version ${SCHEMA_VERSION}. Uppdatera appen eller be AI:n skapa paketet i version ${SCHEMA_VERSION}.`
  return null
}

const duplicates = (ids: string[]) => [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))]

export function validateRecipe(raw: unknown): Validation<Recipe> {
  const version = checkVersion(raw)
  if (version) return { value: null, errors: [version], warnings: [] }
  const parsed = recipeSchema.safeParse(raw, { reportInput: true })
  if (!parsed.success) return { value: null, errors: swedishIssues(parsed.error), warnings: [] }
  const r = parsed.data
  const errors: string[] = []
  const warnings: string[] = []
  const ings = allIngredients(r)
  const ingIds = new Set(ings.map((i) => i.id))
  const stepIds = new Set(r.steps.map((s) => s.id))

  if (!ings.length) errors.push('Receptet saknar ingredienser.')
  for (const [what, ids] of [
    ['ingrediens', ings.map((i) => i.id)],
    ['ingrediensgrupp', r.ingredientGroups.map((g) => g.id)],
    ['steg', r.steps.map((s) => s.id)],
    ['bild', r.images.map((i) => i.id)],
    ['bildfil', r.images.map((i) => i.path)],
  ] as const)
    for (const d of duplicates(ids)) errors.push(`Samma ${what}-ID används flera gånger: ${d}`)

  const shares = new Map<string, number>()
  for (const s of r.steps) {
    for (const t of tokensIn(s.text)) {
      if (!ingIds.has(t.id)) errors.push(`Steget "${s.title ?? s.id}" hänvisar till en ingrediens som inte finns: ${t.id}`)
      if (!(t.share > 0 && t.share <= 1)) errors.push(`Steget "${s.title ?? s.id}" har en ogiltig andel för ${t.id}. Andelen ska vara mellan 0 och 1.`)
      shares.set(t.id, (shares.get(t.id) ?? 0) + t.share)
    }
    const rest = s.text.replace(/\{\{[^{}]*\}\}/g, (m) => (tokensIn(m).length ? '' : m))
    if (/\{\{|\}\}/.test(rest)) errors.push(`Steget "${s.title ?? s.id}" har en trasig ingrediensreferens.`)
  }
  for (const i of ings) {
    if ((shares.get(i.id) ?? 0) > 1.01) warnings.push(`${i.name}: stegen använder tillsammans mer än hela mängden.`)
    if (i.amount !== null && i.unit === null) errors.push(`${i.name}: mängd är angiven utan enhet. Använd "st" för antal.`)
    if (i.amountMax !== null && (i.amount === null || i.amountMax < i.amount)) errors.push(`${i.name}: intervallet är ogiltigt.`)
    if (i.amount === null && i.scaling.type === 'linear') warnings.push(`${i.name}: mängd saknas.`)
    if (i.scaling.type === 'custom' && !i.scaling.table.length) warnings.push(`${i.name}: skalningstabell saknas, mängden behöver bedömas själv.`)
    if (i.conversionUncertain) warnings.push(`${i.name}: osäker omräkning${i.originalText ? ` från "${i.originalText}"` : ''}.`)
  }
  for (const img of r.images) {
    for (const s of img.stepIds) if (!stepIds.has(s)) errors.push(`Bilden ${img.id} är kopplad till ett steg som inte finns: ${s}`)
    if (img.placement === 'needsReview') warnings.push(`Bilden ${img.altSv ?? img.id} har osäker placering.`)
  }
  if (r.plan) {
    const p = validatePlan(r)
    for (const e of p.errors) warnings.push(`Matlagningsplanen kan inte användas: ${e} Steg för steg fungerar ändå.`)
    warnings.push(...p.warnings)
  } else warnings.push('Smart matlagningsplan saknas. Receptet lagas steg för steg.')
  warnings.push(...r.quality.warnings, ...r.quality.needsReview.map((x) => `Behöver kontrolleras: ${x}`))
  return { value: errors.length ? null : r, errors, warnings: [...new Set(warnings)] }
}
