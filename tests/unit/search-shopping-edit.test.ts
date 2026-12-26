import { describe, expect, it } from 'vitest'
import { proposalsFor } from '../../src/domain/images/annotations'
import { applyDataUpdate, reconcileEdit, restoreOriginal } from '../../src/domain/recipe/edit'
import { dataUpdateSchema, imageAnnotationsSchema, type Recipe } from '../../src/domain/recipe/schema'
import { validateRecipe } from '../../src/domain/recipe/validate'
import { compareRecipes, indexRecipe, matches, NO_FILTERS, pantrySearch, type Filters } from '../../src/domain/search/search'
import { adjustLine, buildLines, entriesFromRecipe, manualEntry, mergeKey } from '../../src/domain/shopping/shopping'
import { calculatePrice } from '../../src/domain/pricing/pricing'
import { chicken, find, porridge, recipeWith, soup } from '../helpers'

const lib = { favorite: false, collectionIds: [] }
const hit = (r: Recipe, f: Partial<Filters>) => matches(indexRecipe(r, f.servings ?? null), { ...NO_FILTERS, ...f }, lib)

describe('sök', () => {
  it('hittar svensk titel, japanskt namn, ingrediens och tagg', () => {
    for (const q of ['ingefärskyckling', '生姜', 'JASMINRIS', 'japanskt', 'shoga', 'vardag']) expect(hit(chicken(), { query: q }), q).toBe(true)
    expect(hit(soup(), { query: 'kyckling' })).toBe(false)
  })
  it('tål bindestreck, mellanslag och saknade diakritiska tecken', () => {
    const r = recipeWith([{ id: 'a', name: 'Crème fraiche', amount: 1, unit: 'dl' }], { titleSv: 'Wok-rätt' })
    for (const q of ['wok rätt', 'wokrätt', 'creme fraiche', 'crème-fraiche', '  WOK ']) expect(hit(r, { query: q }), q).toBe(true)
  })
  it('kombinerar filter och utesluter okända värden från gränser', () => {
    expect(hit(chicken(), { maxMinutes: 45, maxPrice: 60, minProtein: 20, cuisine: 'Japanskt' })).toBe(true)
    expect(hit(chicken(), { maxMinutes: 5 })).toBe(false)
    expect(hit(soup(), { maxPrice: 10_000 })).toBe(false)
    expect(hit(porridge(), { maxMinutes: 1000 })).toBe(false)
  })
  it('sorterar saknade värden sist', () => {
    const row = (r: Recipe) => ({ ix: indexRecipe(r, null), addedAt: '' })
    const sorted = [porridge(), soup(), chicken()].map(row).sort((a, b) => compareRecipes('price', a, b))
    expect(sorted[0].ix.recipe.titleSv).toBe('Ingefärskyckling med ris')
  })
  it('råvarusök visar vad som används och saknas, utan att anta liknande varor', () => {
    const [m] = pantrySearch([chicken()], ['vitlök', 'kyckling', 'ris'], ['honung'])
    expect(m.used).toEqual(expect.arrayContaining(['Vitlöksklyfta', 'Jasminris']))
    expect(m.missing).toContain('Kycklinglårfilé')
    expect(m.maybe).toContainEqual({ ingredient: 'Kycklinglårfilé', have: 'kyckling' })
    expect(m.missing).not.toContain('Flytande honung')
  })
})

describe('inköp', () => {
  const onion = (id: string, amount: number, spec?: string) => recipeWith([{ id: 'l', name: 'Gul lök', normalizedName: 'gul lök', amount, unit: 'g', specification: spec }], { id })
  const three = () => [onion('a', 100), onion('b', 200), onion('c', 150)].flatMap((r) => entriesFromRecipe(r, 4, 1))
  it('slår ihop 100 + 200 + 150 g till 450 g och minns källorna', () => {
    const lines = buildLines(three())
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ amount: 450, text: '450 g' })
    expect(lines[0].entries).toHaveLength(3)
    expect(buildLines(three().filter((e) => e.recipeId !== 'b'))[0].amount).toBe(250)
  })
  it('blandar inte färsk och torkad, och visar oförenliga mått på samma rad', () => {
    const e = [...entriesFromRecipe(onion('a', 100, 'färsk'), 4, 1), ...entriesFromRecipe(onion('b', 10, 'torkad'), 4, 1)]
    expect(buildLines(e)).toHaveLength(2)
    const milk = buildLines([manualEntry('Mjölk', 1, 'l', 'mejeri', 1), manualEntry('Mjölk', 200, 'g', 'mejeri', 1)])
    expect(milk).toHaveLength(1)
    expect(milk[0].text).toBe('1 l + 200 g')
    const { put, remove } = adjustLine(milk[0], 2, 'l', 2)
    expect(buildLines(put.filter((e) => !remove.includes(e.id)))[0].text).toBe('2 l')
  })
  it('känner igen samma råvara oavsett kvalitet, tillagning, böjning och märke', () => {
    const same = [
      ['Olivolja', null, 'Fin olivolja', null],
      ['Olivolja', null, 'Olivolja av hög kvalitet', null],
      ['Pecorino', 'finriven', 'Pecorino Romano', 'av hög kvalitet'],
      ['Vitlök', 'riven', 'Vitlöksklyftor', 'finhackade'],
      ['Gul lök', null, 'Stora gula lökar', 'skivade'],
      ['Morot', null, 'Morötter', 'skalade och tärnade'],
      ['Soja', null, 'Kikkoman sojasås', null],
      ['Svartpeppar', null, 'Nymalen svartpeppar', null],
      ['Ägg', null, 'Äggulor', null],
    ] as const
    for (const [a, sa, b, sb] of same) expect(mergeKey(b, sb), `${a} / ${b}`).toBe(mergeKey(a, sa))
    const apart = [
      ['Koriander', 'färsk', 'Koriander', 'torkad'],
      ['Ingefära', 'riven', 'Ingefära', 'malen'],
      ['Ärtor', null, 'Ärtor', 'frysta'],
      ['Lax', null, 'Rökt lax', null],
      ['Lök', null, 'Rostad lök', null],
      ['Tomater', null, 'Krossade tomater', null],
      ['Mjölk', null, 'Kokosmjölk', null],
      ['Vispgrädde', null, 'Matlagningsgrädde', null],
      ['Basmatiris', null, 'Jasminris', null],
      ['Vitlök', null, 'Vitlökspulver', null],
      ['Pasta', null, 'Pasta', 'färsk'],
    ] as const
    for (const [a, sa, b, sb] of apart) expect(mergeKey(b, sb), `${a} / ${b}`).not.toBe(mergeKey(a, sa))
  })
  it('lägger ihop samma råvara från flera recept, med enkelt namn och utan märke', () => {
    const a = recipeWith([{ id: 'v', name: 'Vitlök', specification: 'riven', amount: 1, unit: 'msk' }, { id: 'o', name: 'Fin olivolja', amount: 2, unit: 'msk' }], { id: 'a' })
    const b = recipeWith([{ id: 'v', name: 'Vitlöksklyfta', namePlural: 'Vitlöksklyftor', amount: 3, unit: 'st' }, { id: 'o', name: 'Zeta olivolja', amount: 1, unit: 'msk' }, { id: 's', name: 'Salt', scaling: { type: 'toTaste' } }], { id: 'b' })
    const lines = buildLines([a, b].flatMap((r) => entriesFromRecipe(r, r.servings.base, 1)))
    expect(lines.map((l) => [l.name, l.text]).sort()).toEqual([['Olivolja', '3 msk'], ['Salt', ''], ['Vitlök', '30 g']])
  })
  it('räknar äggulor som hela ägg', () => {
    const r = recipeWith([{ id: 'g', name: 'Äggula', namePlural: 'Äggulor', amount: 8, unit: 'st', gramsPerPiece: 20 }, { id: 'e', name: 'Ägg', amount: 4, unit: 'st' }])
    expect(buildLines(entriesFromRecipe(r, r.servings.base, 1))).toMatchObject([{ name: 'Ägg', text: '12 st' }])
  })
  it('slår ihop rader som sparades av 0.1.0', () => {
    const old = (key: string, amount: number) => ({ ...manualEntry('Vitlök', amount, 'g', 'frukt-gront', 1), key })
    expect(buildLines([old('vitlök|riven', 10), old('vitlök|finhackad', 5)])).toMatchObject([{ text: '15 g' }])
  })
  it('ändrar total mängd utan att röra receptens rader', () => {
    const entries = three()
    const { put } = adjustLine(buildLines(entries)[0], 500, 'g', 2)
    expect(put[0]).toMatchObject({ kind: 'adjustment', amount: 50 })
    expect(buildLines([...entries, ...put])[0].amount).toBe(500)
    expect(buildLines(put)).toEqual([])
  })
})

describe('redigering', () => {
  const edit = (r: Recipe, f: (r: Recipe) => void) => {
    const d = structuredClone(r)
    f(d)
    return reconcileEdit(r, d, '2027-01-01T00:00:00.000Z')
  }
  it('räknar om priset när mängden ändras', () => {
    const r = chicken()
    const { recipe } = edit(r, (d) => (find(d, 'broccoli').amount = 500))
    expect(calculatePrice(recipe, 4).ingredientCost!).toBeGreaterThan(calculatePrice(r, 4).ingredientCost!)
    expect(recipe.plan!.needsReview).toBe(false)
  })
  it('markerar pris och näring som inaktuella när råvaran byts', () => {
    const { recipe, effects } = edit(chicken(), (d) => (find(d, 'kyckling').name = 'Tofu'))
    expect(effects).toMatchObject({ priceStale: ['Tofu'], nutritionStale: ['Tofu'], planNeedsReview: true })
    expect(calculatePrice(recipe, 4)).toMatchObject({ status: 'partial', hasStale: true, missing: ['Tofu'] })
  })
  it('lämnar inga trasiga referenser när ingrediens och steg tas bort', () => {
    const { recipe, effects } = edit(chicken(), (d) => {
      d.ingredientGroups[1].ingredients = d.ingredientGroups[1].ingredients.filter((i) => i.id !== 'honung')
      d.steps = d.steps.filter((s) => s.id !== 'steg-sas')
    })
    expect(effects.planNeedsReview).toBe(true)
    expect(validateRecipe(recipe).errors).toEqual([])
    expect(recipe.plan!.tasks.find((t) => t.id === 'blanda-sas')!.instruction).toContain('flytande honung')
    expect(recipe.images.find((i) => i.id === 'bild-sas')!.stepIds).toEqual([])
  })
  it('återställer innehållet men behåller egna bilder', () => {
    const o = chicken()
    const cur = { ...chicken(), titleSv: 'Min', images: [...o.images, { ...o.images[0], id: 'foto-1', path: 'x.jpg', origin: 'user' as const, stepIds: ['borta'] }] }
    const r = restoreOriginal(cur, o, 'nu')
    expect(r.titleSv).toBe(o.titleSv)
    expect(r.images.find((i) => i.id === 'foto-1')).toMatchObject({ role: 'result', stepIds: [] })
  })
  it('prisuppdatering respekterar ingrediens-ID och version', () => {
    const r = soup()
    const u = dataUpdateSchema.parse({
      format: 'receptapp-data-update', schemaVersion: '1.0', recipeId: r.id, baseUpdatedAt: '2020-01-01',
      ingredients: [
        { ingredientId: 'buljong', price: { productName: 'Buljong', options: [{ amount: 1, unit: 'l', priceSek: 20 }] } },
        { ingredientId: 'okänd'.replace('ä', 'a'), price: null },
      ],
    })
    const p = applyDataUpdate(r, u, 'nu')
    expect(calculatePrice(p.recipe, 4).status).toBe('complete')
    expect(p.skipped).toHaveLength(1)
    expect(p.warnings).toHaveLength(1)
  })
  it('bildförslag med okänt imageId hoppas över och inget ändras i tysthet', () => {
    const r = soup()
    const a = imageAnnotationsSchema.parse({
      format: 'receptapp-image-annotations', schemaVersion: '1.0', recipeId: r.id,
      annotations: [{ imageId: 'finns-ej', role: 'cover' }, { imageId: 'bild-platt', role: 'prep', stepIds: ['rosta', 'borta'] }],
    })
    const { proposals, problems } = proposalsFor(r, a)
    expect(problems).toHaveLength(1)
    expect(proposals[0]).toMatchObject({ proposed: { role: 'prep', stepIds: ['rosta'] }, image: { role: 'step' } })
    expect(r).toEqual(soup())
  })
})
