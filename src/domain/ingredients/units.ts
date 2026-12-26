import type { Ingredient, Unit } from '../recipe/schema'

export type Dimension = 'mass' | 'volume' | 'count'

const TABLE: Record<Unit, { dim: Dimension; factor: number }> = {
  g: { dim: 'mass', factor: 1 },
  kg: { dim: 'mass', factor: 1000 },
  krm: { dim: 'volume', factor: 1 },
  ml: { dim: 'volume', factor: 1 },
  tsk: { dim: 'volume', factor: 5 },
  msk: { dim: 'volume', factor: 15 },
  dl: { dim: 'volume', factor: 100 },
  l: { dim: 'volume', factor: 1000 },
  st: { dim: 'count', factor: 1 },
}

export const dimensionOf = (unit: Unit): Dimension => TABLE[unit].dim
/** Till grundenhet: g, ml eller st. */
export const toBase = (amount: number, unit: Unit): number => amount * TABLE[unit].factor
export const baseUnit = (dim: Dimension): Unit => (dim === 'mass' ? 'g' : dim === 'volume' ? 'ml' : 'st')

export type Conversion = Pick<Ingredient, 'density' | 'gramsPerPiece'>

/**
 * Omvandlar mellan enheter. Returnerar null när underlag saknas
 * (volym/vikt kräver density, styck/vikt kräver gramsPerPiece). Gissar aldrig.
 */
export function convert(amount: number, from: Unit, to: Unit, via: Conversion): number | null {
  const a = dimensionOf(from)
  const b = dimensionOf(to)
  const base = toBase(amount, from)
  if (a === b) return base / TABLE[to].factor
  let grams: number | null = null
  if (a === 'mass') grams = base
  else if (a === 'volume') grams = via.density ? base * via.density : null
  else grams = via.gramsPerPiece ? base * via.gramsPerPiece : null
  if (grams === null) return null
  if (b === 'mass') return grams / TABLE[to].factor
  if (b === 'volume') return via.density ? grams / via.density / TABLE[to].factor : null
  return via.gramsPerPiece ? grams / via.gramsPerPiece : null
}
