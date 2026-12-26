import { describe, expect, it } from 'vitest'
import { parentOf, stepsBack } from '../../src/app/back'

describe('tillbaka', () => {
  it('går till förra sidan', () => {
    expect(stepsBack(['/', '/sok', '/recept/a'], 2, '/recept/a')).toBe(-1)
  })
  it('öppnar aldrig redigering eller matlagning igen, och fastnar inte på samma sida', () => {
    expect(stepsBack(['/', '/recept/a', '/recept/a/redigera', '/recept/a'], 3, '/recept/a')).toBe(-3)
    expect(stepsBack(['/sok', '/recept/a', '/laga', '/recept/a'], 3, '/recept/a')).toBe(-3)
  })
  it('går till överordnad sida när appen öppnades direkt på sidan', () => {
    expect(stepsBack(['/recept/a'], 0, '/recept/a')).toBeNull()
    expect(['/recept/a/bilder', '/recept/a', '/samlingar/x', '/samlingar', '/inkop'].map(parentOf)).toEqual(['/recept/a', '/', '/samlingar', '/', '/'])
  })
})
