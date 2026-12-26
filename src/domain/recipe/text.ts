import { formatScaled, scaleIngredient } from '../ingredients/scaling'
import { allIngredients, type Ingredient, type Recipe } from './schema'

/** {{ingrediens-id}} eller {{ingrediens-id:0.5}} */
const TOKEN = /\{\{\s*([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?::\s*([0-9]*[.,]?[0-9]+)\s*)?\}\}/g

export type TextPart =
  | { type: 'text'; text: string }
  | { type: 'ingredient'; id: string; share: number; text: string; missing: boolean }

export interface TokenRef {
  id: string
  share: number
}

export function tokensIn(text: string): TokenRef[] {
  return [...text.matchAll(TOKEN)].map((m) => ({ id: m[1], share: m[2] ? Number(m[2].replace(',', '.')) : 1 }))
}

const lowerFirst = (s: string) => (/^[A-ZÅÄÖ][a-zåäö]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

/** Namnet i rätt numerus: "1 morot" men "2 morötter". */
export function displayName(ing: Ingredient, servings: number, base: number, share = 1): string {
  const s = scaleIngredient(ing, servings, base)
  return ing.namePlural && ing.unit === 'st' && s.amount !== null && (s.amountMax ?? s.amount) * share > 1 ? ing.namePlural : ing.name
}

export function ingredientPhrase(ing: Ingredient, servings: number, base: number, share = 1): string {
  const s = scaleIngredient(ing, servings, base)
  const qty = ing.scaling.type === 'toTaste' ? '' : formatScaled(s, share)
  const name = lowerFirst(displayName(ing, servings, base, share))
  if (!qty) return name
  return s.needsJudgement ? `${qty} ${name} (${s.instruction})` : `${qty} ${name}`
}

export function renderText(text: string, recipe: Pick<Recipe, 'ingredientGroups' | 'servings'>, servings: number): TextPart[] {
  const byId = new Map(allIngredients(recipe).map((i) => [i.id, i]))
  const parts: TextPart[] = []
  let last = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) parts.push({ type: 'text', text: text.slice(last, m.index) })
    const share = m[2] ? Number(m[2].replace(',', '.')) : 1
    const ing = byId.get(m[1])
    parts.push({
      type: 'ingredient',
      id: m[1],
      share,
      missing: !ing,
      text: ing ? ingredientPhrase(ing, servings, recipe.servings.base, share) : 'borttagen ingrediens',
    })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) })
  return parts
}

export const plainText = (text: string, recipe: Pick<Recipe, 'ingredientGroups' | 'servings'>, servings: number): string =>
  renderText(text, recipe, servings).map((p) => p.text).join('')

export function replaceToken(text: string, id: string, replacement: string): string {
  return text.replace(TOKEN, (whole, found) => (found === id ? replacement : whole))
}

/** Unika visningsnamn så att redigeraren kan visa {Gul lök} i stället för interna ID:n. */
export function editorNames(ings: Pick<Ingredient, 'id' | 'name'>[]): Map<string, string> {
  const used = new Map<string, number>()
  const out = new Map<string, string>()
  for (const i of ings) {
    const clean = i.name.replace(/[{}|]/g, '').trim() || 'Ingrediens'
    const n = (used.get(clean.toLowerCase()) ?? 0) + 1
    used.set(clean.toLowerCase(), n)
    out.set(i.id, n === 1 ? clean : `${clean} #${n}`)
  }
  return out
}

export function toEditorText(text: string, names: Map<string, string>): string {
  return text.replace(TOKEN, (_, id: string, share?: string) => {
    const name = names.get(id)
    if (!name) return `{okänd: ${id}}`
    const s = share ? Number(share.replace(',', '.')) : 1
    return s === 1 ? `{${name}}` : `{${name} | ${Math.round(s * 10000) / 100} %}`
  })
}

export function fromEditorText(text: string, names: Map<string, string>): { text: string; unknown: string[] } {
  const byName = new Map([...names].map(([id, n]) => [n.toLowerCase(), id]))
  const unknown: string[] = []
  const out = text.replace(/\{([^{}]+)\}/g, (whole, inner: string) => {
    const [name, share] = inner.split('|').map((s) => s.trim())
    const id = byName.get(name.toLowerCase())
    if (!id) {
      unknown.push(name)
      return whole
    }
    const pct = share ? Number(share.replace('%', '').replace(',', '.').trim()) : 100
    if (!(pct > 0 && pct <= 100)) {
      unknown.push(inner)
      return whole
    }
    return pct === 100 ? `{{${id}}}` : `{{${id}:${pct / 100}}}`
  })
  return { text: out, unknown }
}
