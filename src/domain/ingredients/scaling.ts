import type { Ingredient, Unit } from '../recipe/schema'
import { toBase } from './units'

export interface ScaledAmount {
  amount: number | null
  amountMax: number | null
  unit: Unit | null
  /** Text som ersätter eller kompletterar mängden, t.ex. "efter smak". */
  instruction: string | null
  /** true när mängden gäller basportionerna och användaren själv behöver anpassa. */
  needsJudgement: boolean
}

/** Skalar matematiskt, utan avrundning. Avrundning sker först i formatAmount. */
export function scaleIngredient(ing: Ingredient, servings: number, base: number): ScaledAmount {
  const { type, instruction, table } = ing.scaling
  const fixed = { amount: ing.amount, amountMax: ing.amountMax, unit: ing.unit, instruction, needsJudgement: false }
  if (ing.amount === null || type === 'toTaste') {
    return { ...fixed, instruction: instruction ?? (type === 'toTaste' || !ing.amount ? 'efter smak' : null) }
  }
  if (type === 'fixed') return fixed
  if (type === 'custom') {
    const row = table.find((r) => r.servings === servings)
    if (row) return { ...fixed, amount: row.amount, amountMax: null }
  }
  if (type === 'manual' || type === 'custom') {
    if (servings === base) return fixed
    return { ...fixed, instruction: instruction ?? `mängden gäller ${num(base)} portioner, anpassa själv`, needsJudgement: true }
  }
  const k = servings / base
  return { ...fixed, amount: ing.amount * k, amountMax: ing.amountMax === null ? null : ing.amountMax * k }
}

/** Den mängd som får användas i pris- och näringsberäkning, annars null. */
export function calculableAmount(ing: Ingredient, servings: number, base: number): { amount: number; unit: Unit } | null {
  const s = scaleIngredient(ing, servings, base)
  if (s.amount === null || s.unit === null || s.needsJudgement || ing.scaling.type === 'toTaste') return null
  return { amount: s.amountMax ? (s.amount + s.amountMax) / 2 : s.amount, unit: s.unit }
}

export const num = (n: number, decimals = 2): string =>
  new Intl.NumberFormat('sv-SE', { maximumFractionDigits: decimals }).format(n)

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' }

function fraction(n: number): string {
  const q = Math.max(0.25, Math.round(n * 4) / 4)
  const whole = Math.floor(q)
  const part = FRACTIONS[String(q - whole)] ?? ''
  return whole === 0 ? part : `${whole}${part ? ` ${part}` : ''}`
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step

/** Väljer en naturlig svensk köksenhet. Storleken på referensmängden styr enheten i intervall. */
function display(amount: number, unit: Unit, ref: number): { text: string; unit: string; shown: number } {
  if (unit === 'g' || unit === 'kg') {
    const g = toBase(amount, unit)
    if (toBase(ref, unit) >= 1000) {
      const kg = roundTo(g / 1000, 0.05)
      return { text: num(kg), unit: 'kg', shown: kg * 1000 }
    }
    const r = g < 10 ? roundTo(g, 0.5) : g < 100 ? Math.round(g) : roundTo(g, 5)
    const safe = r || g
    return { text: num(safe), unit: 'g', shown: safe }
  }
  if (unit === 'st') {
    const t = fraction(amount)
    return { text: t, unit: 'st', shown: Math.max(0.25, Math.round(amount * 4) / 4) }
  }
  const ml = toBase(amount, unit)
  const refMl = toBase(ref, unit)
  const spoon = unit === 'krm' || unit === 'tsk' || unit === 'msk'
  if (refMl >= 1000) return { text: num(roundTo(ml / 1000, 0.05)), unit: 'l', shown: roundTo(ml / 1000, 0.05) * 1000 }
  if (refMl >= (spoon ? 100 : 50)) {
    const dl = roundTo(ml / 100, refMl < 100 ? 0.1 : 0.25)
    return { text: num(dl), unit: 'dl', shown: dl * 100 }
  }
  if (refMl >= 15) return spoon || Math.abs(ml / 15 - roundTo(ml / 15, 0.5)) < 0.05
    ? { text: fraction(ml / 15), unit: 'msk', shown: Math.max(0.25, Math.round((ml / 15) * 4) / 4) * 15 }
    : { text: num(Math.round(ml)), unit: 'ml', shown: Math.round(ml) }
  if (!spoon) return { text: num(roundTo(ml, 0.5) || ml), unit: 'ml', shown: roundTo(ml, 0.5) || ml }
  if (refMl >= 2.5) return { text: fraction(ml / 5), unit: 'tsk', shown: Math.max(0.25, Math.round((ml / 5) * 4) / 4) * 5 }
  return { text: fraction(ml), unit: 'krm', shown: Math.max(0.25, Math.round(ml * 4) / 4) }
}

export function formatQuantity(amount: number, amountMax: number | null, unit: Unit | null): string {
  if (unit === null) return num(amount)
  const ref = amountMax ?? amount
  const a = display(amount, unit, ref)
  const suffix = unit === 'st' ? '' : ` ${a.unit}`
  if (amountMax !== null && amountMax !== amount) return `${a.text}–${display(amountMax, unit, ref).text}${suffix}`
  const exact = toBase(amount, unit)
  const approx = Math.abs(a.shown - exact) / exact > 0.03
  return `${approx ? 'ca ' : ''}${a.text}${suffix}`
}

/** Formaterad mängd, eventuellt för en andel. Tom sträng om mängd saknas. */
export function formatScaled(s: ScaledAmount, share = 1): string {
  if (s.amount === null) return ''
  return formatQuantity(s.amount * share, s.amountMax === null ? null : s.amountMax * share, s.unit)
}
