import { describe, expect, it } from 'vitest'
import { formatQuantity, formatScaled, scaleIngredient } from '../../src/domain/ingredients/scaling'
import { convert } from '../../src/domain/ingredients/units'
import { calculateNutrition, reliableProtein } from '../../src/domain/nutrition/nutrition'
import { calculatePrice, choosePackages } from '../../src/domain/pricing/pricing'
import { fromEditorText, editorNames, plainText, toEditorText } from '../../src/domain/recipe/text'
import { allIngredients } from '../../src/domain/recipe/schema'
import { chicken, find, recipeWith, soup } from '../helpers'

const none = { density: null, gramsPerPiece: null }

describe('portionsskalning', () => {
  it('skalar linjära mängder för 2, 4, 6, 8 och 10 portioner', () => {
    const i = find(chicken(), 'kyckling')
    expect([2, 4, 6, 8, 10].map((n) => scaleIngredient(i, n, 4).amount)).toEqual([300, 600, 900, 1200, 1500])
  })
  it('låter fasta mängder vara, använder tabell för custom och hittar inte på mängd för efter smak', () => {
    const r = chicken()
    expect(scaleIngredient(find(r, 'olja'), 10, 4).amount).toBe(2)
    expect(scaleIngredient(find(r, 'vatten'), 6, 4).amount).toBe(8.5)
    expect(scaleIngredient(find(r, 'vatten'), 5, 4)).toMatchObject({ amount: 6, needsJudgement: true })
    expect(scaleIngredient(find(r, 'sesam'), 6, 4)).toMatchObject({ amount: null, instruction: 'efter smak' })
  })
  it('skalar båda gränserna i ett intervall', () => {
    const r = recipeWith([{ id: 'a', name: 'Potatis', amount: 600, amountMax: 800, unit: 'g' }])
    expect(formatScaled(scaleIngredient(find(r, 'a'), 2, 4))).toBe('300–400 g')
  })
  it('visar naturliga svenska mått', () => {
    expect(formatQuantity(150, null, 'ml')).toBe('1,5 dl')
    expect(formatQuantity(1200, null, 'g')).toBe('1,2 kg')
    expect(formatQuantity(0.5, null, 'st')).toBe('½')
    expect(formatQuantity(3, null, 'tsk')).toBe('1 msk')
    expect(formatQuantity(1.33, null, 'st')).toBe('ca 1 ¼')
    expect(formatQuantity(5, null, 'ml')).toBe('5 ml')
    expect(formatQuantity(1, null, 'krm')).toBe('1 krm')
  })
  it('uppdaterar mängder i stegen, även andelar', () => {
    const r = chicken()
    expect(plainText(r.steps[1].text, r, 8)).toContain('1,2 kg kycklinglårfilé')
    expect(plainText(r.steps[3].text, r, 8)).toContain('1 msk rapsolja')
  })
  it('samma ingrediens i flera steg räknas bara en gång i totalen', () => {
    const r = soup()
    expect(allIngredients(r).filter((i) => i.id === 'olivolja')).toHaveLength(1)
    const alone = calculatePrice(r, 4).lines.filter((l) => l.ingredientId === 'olivolja')
    expect(alone).toHaveLength(1)
  })
  it('redigerarens text går fram och tillbaka utan förlust', () => {
    const r = soup()
    const names = editorNames(allIngredients(r))
    for (const s of r.steps) {
      const shown = toEditorText(s.text, names)
      expect(shown).not.toContain('{{')
      expect(fromEditorText(shown, names)).toEqual({ text: s.text, unknown: [] })
    }
    expect(fromEditorText('Ta {Grädde}', names).unknown).toEqual(['Grädde'])
  })
})

describe('enheter', () => {
  it('omvandlar aldrig mellan volym och vikt utan underlag', () => {
    expect(convert(1, 'dl', 'g', none)).toBeNull()
    expect(convert(1, 'dl', 'g', { density: 0.6, gramsPerPiece: null })).toBeCloseTo(60)
    expect(convert(2, 'st', 'g', none)).toBeNull()
    expect(convert(1, 'msk', 'tsk', none)).toBe(3)
  })
})

describe('pris', () => {
  const rice = { options: [{ amount: 500, unit: 'g' as const, priceSek: 20 }, { amount: 1000, unit: 'g' as const, priceSek: 30 }] }
  const opts = { options: rice.options.map((o) => ({ ...o, comparePriceText: null, offerText: null, offerValidUntil: null })) }
  it('väljer billigaste förpackningar och skiljer inköp från förbrukning', () => {
    expect(choosePackages({ amount: 400, unit: 'g' }, opts, none)).toMatchObject({ purchaseCost: 20, ingredientCost: 16 })
    expect(choosePackages({ amount: 800, unit: 'g' }, opts, none)).toMatchObject({ purchaseCost: 30, ingredientCost: 24 })
    expect(choosePackages({ amount: 1.5, unit: 'kg' }, opts, none)).toMatchObject({ purchaseCost: 50, ingredientCost: 50 })
  })
  it('ger olika pris per portion när förpackningen ändras', () => {
    const r = recipeWith([{ id: 'ris', name: 'Ris', amount: 400, unit: 'g', price: { productName: 'Ris', options: rice.options } }])
    const [a, b] = [calculatePrice(r, 4), calculatePrice(r, 8)]
    expect(a.perServing).toBeCloseTo(4)
    expect(b.perServing).toBeCloseTo(3)
    expect(b.ingredientCost).not.toBeCloseTo(2 * a.ingredientCost!)
  })
  it('hanterar mycket små förpackningar', () => {
    expect(choosePackages({ amount: 5000, unit: 'g' }, { options: [{ ...opts.options[0], amount: 1, priceSek: 1 }] }, none)!.purchaseCost).toBeCloseTo(5000)
  })
  it('räknar aldrig saknat pris som noll', () => {
    const p = calculatePrice(soup(), 4)
    expect(p.status).toBe('partial')
    expect(p.missing).toEqual(['Grönsaksbuljong'])
    expect(p.excluded).toEqual(['Salt'])
    const empty = calculatePrice(recipeWith([{ id: 'a', name: 'A', amount: 1, unit: 'g' }]), 4)
    expect(empty).toMatchObject({ status: 'missing', ingredientCost: null, perServing: null })
  })
  it('visar aldrig en delsumma som hela priset när mängder saknas', () => {
    const price = { productName: 'X', options: [{ amount: 100, unit: 'g' as const, priceSek: 40 }] }
    const ing = (id: string, amount: number | null) => ({ id, name: id, amount, unit: amount ? ('g' as const) : null, price })
    const some = calculatePrice(recipeWith([ing('a', 100), ing('b', 100), ing('c', null)]), 4)
    expect(some).toMatchObject({ status: 'partial', ingredientCost: 80, missing: ['c'] })
    // En carbonara där bara äggen har en mängd ska inte se billig ut.
    const mostly = calculatePrice(recipeWith([ing('a', 100), ing('b', null), ing('c', null)]), 4)
    expect(mostly).toMatchObject({ status: 'missing', ingredientCost: null, purchaseCost: null, perServing: null })
  })
  it('köper en förpackning när samma vara står på flera rader', () => {
    const price = { productName: 'Ägg', options: [{ amount: 12, unit: 'st' as const, priceSek: 36 }] }
    const r = recipeWith([{ id: 'a', name: 'Ägg', amount: 4, unit: 'st', price }, { id: 'b', name: 'Äggula', amount: 8, unit: 'st', price }])
    const p = calculatePrice(r, 4)
    expect(p.ingredientCost).toBeCloseTo(36)
    expect(p.purchaseCost).toBe(36)
  })
  it('räknar inte vatten som en vara utan pris', () => {
    const price = { productName: 'X', options: [{ amount: 100, unit: 'g' as const, priceSek: 40 }] }
    const r = recipeWith([{ id: 'a', name: 'Ris', amount: 100, unit: 'g', price }, { id: 'v', name: 'Vatten', amount: 6, unit: 'dl' }])
    expect(calculatePrice(r, 4)).toMatchObject({ status: 'complete', excluded: ['Vatten'] })
  })
  it('ignorerar utgångna erbjudanden och inkompatibla enheter', () => {
    const o = { ...opts.options[0], offerValidUntil: '2020-01-01' }
    expect(choosePackages({ amount: 1, unit: 'g' }, { options: [o] }, none)).toBeNull()
    const r = recipeWith([{ id: 'a', name: 'Mjöl', amount: 1, unit: 'dl', price: { productName: 'Mjöl', options: rice.options } }])
    expect(calculatePrice(r, 4)).toMatchObject({ status: 'missing', missing: ['Mjöl'] })
  })
  it('använder importerat scenario bara för exakt portionsantal och bara om det är aktuellt', () => {
    const s = { servings: 4, ingredientCostSek: 100, purchaseCostSek: 200, basis: 'test' }
    const r = recipeWith([{ id: 'a', name: 'A', amount: 1, unit: 'st' }], { priceScenarios: [s] })
    expect(calculatePrice(r, 4)).toMatchObject({ status: 'estimate', perServing: 25 })
    expect(calculatePrice(r, 6).status).toBe('missing')
    r.priceScenarios[0].stale = true
    expect(calculatePrice(r, 4)).toMatchObject({ status: 'missing', hasStale: true })
  })
})

describe('näring', () => {
  const values = { energyKcal: 200, proteinG: 10, saltG: 1 }
  it('summerar kompatibla enheter och delar med portioner', () => {
    const r = recipeWith([{ id: 'a', name: 'A', amount: 400, unit: 'g', nutrition: { basis: { amount: 100, unit: 'g' }, values } }])
    const n = calculateNutrition(r, 8)
    expect(n.values.energyKcal).toMatchObject({ status: 'complete', total: 1600, perServing: 200 })
    expect(n.values.fiberG).toMatchObject({ status: 'missing', perServing: null })
  })
  it('märker saknad densitet som okänt', () => {
    const r = recipeWith([{ id: 'a', name: 'A', amount: 1, unit: 'dl', nutrition: { basis: { amount: 100, unit: 'g' }, values } }])
    expect(calculateNutrition(r, 4).values.proteinG).toMatchObject({ status: 'missing', missing: ['A'] })
  })
  it('räknar ofullständigt per näringsämne', () => {
    const n = calculateNutrition(soup(), 4)
    expect(n.values.proteinG.status).toBe('partial')
    expect(n.values.saltG.missing).toContain('Salt')
    expect(n.values.energyKcal.missing).not.toContain('Salt')
    expect(reliableProtein(n)).toBeNull()
    expect(reliableProtein(calculateNutrition(chicken(), 4))).toBeGreaterThan(25)
  })
  it('tar hänsyn till hur stor andel som äts', () => {
    const r = recipeWith([{ id: 'a', name: 'Marinad', amount: 100, unit: 'g', nutrition: { basis: { amount: 100, unit: 'g' }, values, consumedShare: 0.25 } }])
    expect(calculateNutrition(r, 4).values.energyKcal.total).toBe(50)
  })
})
