import { readFileSync } from 'node:fs'
import { strToU8, zipSync, type Zippable } from 'fflate'
import { beforeEach, describe, expect, it } from 'vitest'
import { examples, minimal } from '../../scripts/example-recipes'
import type { RecipeInput } from '../../src/domain/recipe/schema'
import { db } from '../../src/storage/db'
import { exportBackup, exportImageAnalysis, exportRecipes } from '../../src/storage/exportPackage'
import { previewImport, restoreExtras, runImport, type ConflictChoice, type PackagePreview } from '../../src/storage/importPackage'
import { addImage, addToShopping, createCollection, deleteRecipes, restore, saveEdit, saveSettings, setFavorite, toggleInCollection, updateImages } from '../../src/storage/library'
import { LIMITS, unsafePath } from '../../src/storage/zip'
import { entriesFromRecipe } from '../../src/domain/shopping/shopping'

const EX = 'examples/example-recipe-package'
const file = (p: string) => new Uint8Array(readFileSync(p))
const blob = (b: Uint8Array | string) => new Blob([b as BlobPart])
const manifest = (ids: string[], extra = {}) => strToU8(JSON.stringify({ format: 'receptapp-package', schemaVersion: '1.0', packageId: 'p', recipes: ids.map((i) => `recipes/${i}.json`), ...extra }))
const pack = (recipes: RecipeInput[], extra: Zippable = {}, images = true) => {
  const z: Zippable = { 'manifest.json': manifest(recipes.map((r) => r.id)) }
  for (const r of recipes) {
    z[`recipes/${r.id}.json`] = strToU8(JSON.stringify(r))
    if (images) for (const i of r.images ?? []) z[i.path] = file(`${EX}/${i.path}`)
  }
  return blob(zipSync({ ...z, ...extra }))
}
const preview = async (b: Blob) => (await previewImport(b)) as PackagePreview
const install = async (b: Blob, choice?: ConflictChoice) => {
  const p = await preview(b)
  return runImport(p, new Map(p.candidates.map((c) => [c.key, choice ?? (c.duplicate ? 'keep' : 'copy')])))
}
const photo = { mime: 'image/jpeg', data: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]).buffer, thumb: null, thumbMime: null }
const [CHICKEN, SOUP] = examples.map((e) => e.id)
const counts = async () => [await db.recipes.count(), await db.originals.count(), await db.images.count()]

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('import', () => {
  it('lägger två recept med rätt bild vid rätt recept och steg', async () => {
    const r = await install(blob(file('public/ai/exempelpaket.zip')))
    expect(r.added).toHaveLength(2)
    expect(await counts()).toEqual([2, 2, 4])
    for (const e of examples) {
      const rec = (await db.recipes.get(e.id))!
      for (const i of e.images!) {
        const stored = await db.images.get([e.id, i.id])
        expect(new Uint8Array(stored!.data)).toEqual(file(`${EX}/${i.path}`))
        expect(rec.recipe.images.find((x) => x.id === i.id)!.stepIds).toEqual(i.stepIds ?? [])
      }
    }
  })
  it('tar emot fristående JSON utan bild, pris och plan', async () => {
    expect((await install(blob(JSON.stringify(minimal)))).added).toEqual(['Havregrynsgröt'])
  })
  it('importerar giltiga recept även när ett annat i paketet är fel', async () => {
    const broken = { ...structuredClone(examples[1]), titleSv: '' }
    const r = await install(pack([examples[0], broken]))
    expect(r.added).toEqual(['Ingefärskyckling med ris'])
    expect(r.failed).toHaveLength(1)
    expect(await counts()).toEqual([1, 1, 2])
  })
  it('klarar paket där allt ligger i en mapp', async () => {
    const z = zipSync({ 'paket/manifest.json': manifest([minimal.id]), [`paket/recipes/${minimal.id}.json`]: strToU8(JSON.stringify(minimal)), '__MACOSX/paket/._x': strToU8('x') })
    expect((await preview(blob(z))).candidates[0].errors).toEqual([])
  })
})

describe('felaktiga filer lämnar biblioteket orört', () => {
  beforeEach(async () => {
    await install(pack([examples[0]]))
  })
  const rejects = async (b: Blob, text: string) => {
    const before = JSON.stringify(await db.recipes.toArray())
    await expect(previewImport(b)).rejects.toThrow(text)
    expect(JSON.stringify(await db.recipes.toArray())).toBe(before)
  }
  it('skadad ZIP, trasig JSON och saknat manifest', async () => {
    await rejects(blob(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9])), 'skadad')
    await rejects(blob('{ inte json'), 'inte giltig JSON')
    await rejects(blob(zipSync({ 'a.json': strToU8('{}') })), 'manifest.json')
  })
  it('okänd formatversion', async () => {
    await rejects(blob(zipSync({ 'manifest.json': manifest(['x'], { schemaVersion: '9.0' }) })), 'Formatversion 9.0 stöds inte')
    await rejects(blob(JSON.stringify({ ...minimal, schemaVersion: '2.0' })), 'Formatversion 2.0')
  })
  it('sökvägar utanför paketet', async () => {
    for (const p of ['../x.json', '/etc/x.json', 'a\\b.json', 'C:/x.json', 'images/../../x.png']) expect(unsafePath(p), p).toBe(true)
    await rejects(pack([minimal], { '../../ond.json': strToU8('{}') }), 'otillåten sökväg')
  })
  it('för stora och extremt packade filer', async () => {
    await rejects(blob(zipSync({ 'manifest.json': new Uint8Array(LIMITS.jsonBytes + 1) })), 'för stor')
    await rejects(blob(zipSync({ 'manifest.json': manifest(['x']), 'images/b.png': new Uint8Array(20 * 1024 * 1024) })), 'orimligt hårt packad')
  })
  it('saknad eller förfalskad bild stoppar det receptet', async () => {
    const p = await preview(pack([examples[1]], {}, false))
    expect(p.candidates[0].errors.join()).toContain('saknas i paketet')
    const fake = await preview(pack([examples[1]], { [examples[1].images![0].path]: strToU8('<svg onload=alert(1)>') }))
    expect(fake.candidates[0].errors.join()).toContain('skadad eller har fel format')
    expect((await runImport(p, new Map())).failed).toHaveLength(1)
    expect(await counts()).toEqual([1, 1, 2])
  })
  it('trasiga referenser och farliga länkar', async () => {
    const r = structuredClone(examples[0])
    r.steps[0].text = 'Ta {{finns-inte}}.'
    r.source = { url: 'javascript:alert(1)' }
    expect((await preview(pack([r]))).candidates[0].errors.join()).toContain('Länkar måste börja med')
    r.source = {}
    expect((await preview(pack([r]))).candidates[0].errors.join()).toContain('finns-inte')
  })
})

describe('dubbletter och uppdatering', () => {
  const changed = () => ({ ...structuredClone(examples[0]), titleSv: 'Ny titel från källan' })
  beforeEach(async () => {
    await install(pack([examples[0]]))
    const c = await createCollection('Vardag')
    await toggleInCollection(c, CHICKEN)
    await setFavorite(CHICKEN, true)
    const rec = (await db.recipes.get(CHICKEN))!
    await saveEdit({ ...rec.recipe, description: 'Min text' }, 'Min anteckning', rec.recipe.updatedAt)
    await addImage(CHICKEN, photo, { role: 'cover', stepIds: ['steg-stek'] })
  })
  it('känner igen ID, innehåll och namn', async () => {
    expect((await preview(pack([changed()]))).candidates[0].duplicate?.kind).toBe('id')
    const other = { ...structuredClone(examples[0]), id: 'annat-id', images: [] }
    expect((await preview(pack([other]))).candidates[0].duplicate?.kind).toBe('content')
    other.steps[0].text = 'Helt annat.'
    expect((await preview(pack([other]))).candidates[0].duplicate?.kind).toBe('title')
  })
  it('känner igen en nyare version av samma recept', async () => {
    const at = (updatedAt: string) => pack([{ ...changed(), updatedAt }])
    expect((await preview(at('2099-01-01T00:00:00Z'))).candidates[0].duplicate).toMatchObject({ kind: 'id', newer: true })
    expect((await preview(at('2001-01-01T00:00:00Z'))).candidates[0].duplicate).toMatchObject({ kind: 'id', newer: false })
    expect((await preview(pack([examples[0]]))).candidates[0].duplicate).toMatchObject({ kind: 'id', newer: false })
  })
  it('behåller befintligt som standard', async () => {
    const r = await install(pack([changed()]))
    expect(r.kept).toHaveLength(1)
    expect((await db.recipes.get(CHICKEN))!.recipe.description).toBe('Min text')
  })
  it('uppdatering behåller anteckning, favorit, samling och egna bilder', async () => {
    await install(pack([changed()]), 'update')
    const rec = (await db.recipes.get(CHICKEN))!
    expect(rec).toMatchObject({ notes: 'Min anteckning', favorite: true, edited: false, recipe: { titleSv: 'Ny titel från källan' } })
    expect(rec.recipe.images.filter((i) => i.origin === 'user')).toHaveLength(1)
    expect((await db.collections.toArray())[0].recipeIds).toEqual([CHICKEN])
  })
  it('kan uppdatera bara originalet', async () => {
    await install(pack([changed()]), 'updateOriginal')
    expect((await db.recipes.get(CHICKEN))!.recipe.description).toBe('Min text')
    expect((await db.originals.get(CHICKEN))!.recipe.titleSv).toBe('Ny titel från källan')
  })
  it('kopia får eget ID, egna bilder och ingen favoritmarkering', async () => {
    const r = await install(pack([changed()]), 'copy')
    const id = r.ids.get(CHICKEN)!
    expect(id).not.toBe(CHICKEN)
    expect((await db.recipes.get(id))!).toMatchObject({ favorite: false, notes: '', id, recipe: { id } })
    expect(await db.images.where('recipeId').equals(id).count()).toBe(2)
  })
  it('återställning behåller egna uppgifter och bilder', async () => {
    await restore(CHICKEN)
    const rec = (await db.recipes.get(CHICKEN))!
    expect(rec).toMatchObject({ notes: 'Min anteckning', favorite: true, edited: false })
    expect(rec.recipe.description).toBe(examples[0].description)
    expect(rec.recipe.images.at(-1)).toMatchObject({ origin: 'user', role: 'result', stepIds: ['steg-stek'] })
  })
  it('hindrar att en gammal flik skriver över nyare ändringar', async () => {
    const rec = (await db.recipes.get(CHICKEN))!
    await expect(saveEdit(rec.recipe, 'x', '1999-01-01')).rejects.toThrow('ändrats på ett annat ställe')
  })
  it('borttagning lämnar inga bilder eller samlingsreferenser', async () => {
    await deleteRecipes([CHICKEN])
    expect(await counts()).toEqual([0, 0, 0])
    expect((await db.collections.toArray())[0].recipeIds).toEqual([])
  })
  it('bild ur originalet sparas så att den kan återställas, egen bild raderas helt', async () => {
    await updateImages(CHICKEN, () => [])
    expect((await db.images.toArray()).map((i) => i.imageId).sort()).toEqual(['bild-sas', 'omslag'])
    await restore(CHICKEN)
    expect((await db.recipes.get(CHICKEN))!.recipe.images).toHaveLength(2)
  })
})

describe('säkerhetskopia', () => {
  it('återskapar hela biblioteket i en tom installation', async () => {
    await install(pack(examples))
    const rec = (await db.recipes.get(SOUP))!
    await saveEdit({ ...rec.recipe, titleSv: 'Min soppa' }, 'Mer salt', rec.recipe.updatedAt)
    const img = await addImage(SOUP, photo, { role: 'step', stepIds: ['mixa'], altSv: 'Min bild' })
    await setFavorite(SOUP, true)
    const c = await createCollection('Soppor')
    await toggleInCollection(c, SOUP)
    await addToShopping(entriesFromRecipe(rec.recipe, 6, 1))
    await saveSettings({ staples: ['salt'], tempo: 'calm', shoppingReminders: ['Toalettpapper'], shoppingActive: true })
    const strip = async () => ({
      recipes: (await db.recipes.toArray()).map(({ rev: _r, ...r }) => ({ ...r, recipe: { ...r.recipe, images: r.recipe.images.map((i) => ({ ...i, path: '' })) } })),
      originals: (await db.originals.toArray()).map((o) => o.recipe.titleSv),
      collections: await db.collections.toArray(),
      images: (await db.images.toArray()).map((i) => [i.recipeId, i.imageId, i.mime, i.data.byteLength]),
    })
    const before = await strip()
    const shopping = await db.shopping.count()
    const backup = await exportBackup()

    await Promise.all(db.tables.map((t) => t.clear()))
    const p = await preview(blob(backup.bytes))
    expect(p.type).toBe('backup')
    const r = await runImport(p, new Map())
    await restoreExtras(p, r.ids, { shopping: true, settings: true })

    expect(await strip()).toEqual(before)
    expect(await db.shopping.count()).toBe(shopping)
    expect(await db.settings.get('settings')).toMatchObject({ staples: ['salt'], tempo: 'calm', shoppingReminders: ['Toalettpapper'], shoppingActive: false })
    expect((await db.images.get([SOUP, img]))!.data.byteLength).toBe(6)
    await restore(SOUP)
    expect((await db.recipes.get(SOUP))!.recipe.titleSv).toBe(examples[1].titleSv)
  })
  it('ändrar inget befintligt utan aktivt val', async () => {
    await install(pack(examples))
    const backup = await exportBackup()
    await setFavorite(SOUP, true)
    const p = await preview(blob(backup.bytes))
    await runImport(p, new Map())
    expect((await db.recipes.get(SOUP))!.favorite).toBe(true)
  })
})

describe('export', () => {
  it('ett recept går att exportera och läsa in igen', async () => {
    await install(pack(examples))
    const f = await exportRecipes([SOUP])
    await deleteRecipes([SOUP])
    expect((await install(blob(f.bytes))).added).toHaveLength(1)
    expect(await db.images.where('recipeId').equals(SOUP).count()).toBe(2)
  })
  it('bildunderlaget innehåller bara de valda bilderna och importeras inte som recept', async () => {
    await install(pack(examples))
    const f = await exportImageAnalysis(SOUP, ['bild-platt'])
    await expect(previewImport(blob(f.bytes))).rejects.toThrow('underlag för bildtolkning')
  })
})
