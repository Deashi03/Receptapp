import { fingerprint, reconcileEdit, restoreOriginal, type EditEffects } from '../domain/recipe/edit'
import type { Recipe, RecipeImage } from '../domain/recipe/schema'
import { newId } from '../domain/planning/timers'
import { type ShoppingEntry } from '../domain/shopping/shopping'
import { db, DEFAULT_SETTINGS, UserError, type LibraryRecipe, type Settings, type StoredImage } from './db'
import type { ProcessedImage } from './imageProcessing'

const nowIso = () => new Date().toISOString()

async function must(id: string): Promise<LibraryRecipe> {
  const r = await db.recipes.get(id)
  if (!r) throw new UserError('Receptet finns inte längre.')
  return r
}

export const putRecipe = (r: Omit<LibraryRecipe, 'rev'>) => db.recipes.put({ ...r, rev: newId() })

/** Tar bort bilddata som varken den personliga versionen eller originalet använder. */
export async function collectImages(recipeId: string): Promise<void> {
  const [mine, orig] = await Promise.all([db.recipes.get(recipeId), db.originals.get(recipeId)])
  const used = new Set([...(mine?.recipe.images ?? []), ...(orig?.recipe.images ?? [])].map((i) => i.id))
  const keys = (await db.images.where('recipeId').equals(recipeId).primaryKeys()) as [string, string][]
  await db.images.bulkDelete(keys.filter(([, imageId]) => !used.has(imageId)))
}

/** Sparar en redigering. baseUpdatedAt skyddar mot att skriva över en nyare version från en annan flik. */
export async function saveEdit(draft: Recipe, notes: string, baseUpdatedAt: string | null): Promise<EditEffects> {
  return db.transaction('rw', db.recipes, db.originals, db.images, async () => {
    const cur = await must(draft.id)
    if (cur.recipe.updatedAt !== baseUpdatedAt) throw new UserError('Receptet har ändrats på ett annat ställe sedan du öppnade det. Ladda om och gör om ändringen.')
    const { recipe, effects } = reconcileEdit(cur.recipe, draft, nowIso())
    const changed = JSON.stringify({ ...recipe, updatedAt: null }) !== JSON.stringify({ ...cur.recipe, updatedAt: null })
    await putRecipe({ ...cur, notes, ...(changed ? { recipe, edited: true, fingerprint: fingerprint(recipe) } : {}) })
    await collectImages(draft.id)
    return effects
  })
}

export async function restore(id: string): Promise<void> {
  await db.transaction('rw', db.recipes, db.originals, db.images, async () => {
    const cur = await must(id)
    const orig = await db.originals.get(id)
    if (!orig) throw new UserError('Originalversionen saknas.')
    const recipe = restoreOriginal(cur.recipe, orig.recipe, nowIso())
    await putRecipe({ ...cur, recipe, edited: false, fingerprint: fingerprint(recipe) })
    await collectImages(id)
  })
}

export async function deleteRecipes(ids: string[]): Promise<void> {
  await db.transaction('rw', db.recipes, db.originals, db.images, db.collections, async () => {
    await db.recipes.bulkDelete(ids)
    await db.originals.bulkDelete(ids)
    await db.images.where('recipeId').anyOf(ids).delete()
    await db.collections.toCollection().modify((c) => {
      c.recipeIds = c.recipeIds.filter((r) => !ids.includes(r))
    })
  })
}

export const setFavorite = (id: string, favorite: boolean) => db.recipes.update(id, { favorite })

export async function confirmPlan(id: string): Promise<void> {
  await db.transaction('rw', db.recipes, async () => {
    const cur = await must(id)
    if (cur.recipe.plan) await putRecipe({ ...cur, recipe: { ...cur.recipe, plan: { ...cur.recipe.plan, needsReview: false }, updatedAt: nowIso() } })
  })
}

/** Ersätter receptet efter en godkänd uppdatering av pris, näring eller plan. */
export async function replaceContent(id: string, recipe: Recipe): Promise<void> {
  await db.transaction('rw', db.recipes, async () => {
    const cur = await must(id)
    await putRecipe({ ...cur, recipe, fingerprint: fingerprint(recipe) })
  })
}

// Bilder

export async function addImage(recipeId: string, img: ProcessedImage, meta: Partial<RecipeImage>): Promise<string> {
  const id = `foto-${newId()}`
  await db.transaction('rw', db.recipes, db.images, async () => {
    const cur = await must(recipeId)
    const image: RecipeImage = {
      role: 'other',
      stepIds: [],
      altSv: null,
      comment: null,
      cropNote: null,
      ...meta,
      id,
      path: `images/${recipeId}/${id}.jpg`,
      origin: 'user',
      placement: 'certain',
    }
    const others = image.role === 'cover' ? cur.recipe.images.map((i) => (i.role === 'cover' ? { ...i, role: 'result' as const } : i)) : cur.recipe.images
    await db.images.put({ recipeId, imageId: id, ...img })
    await putRecipe({ ...cur, recipe: { ...cur.recipe, images: [...others, image], updatedAt: nowIso() } })
  })
  return id
}

/** Ändrar bildernas ordning, roll, steg eller text. Bilder som utelämnas tas bort. */
export async function updateImages(recipeId: string, change: (images: RecipeImage[]) => RecipeImage[]): Promise<void> {
  await db.transaction('rw', db.recipes, db.originals, db.images, async () => {
    const cur = await must(recipeId)
    await putRecipe({ ...cur, recipe: { ...cur.recipe, images: change(cur.recipe.images), updatedAt: nowIso() } })
    await collectImages(recipeId)
  })
}

export const getImage = (recipeId: string, imageId: string): Promise<StoredImage | undefined> => db.images.get([recipeId, imageId])

// Samlingar

export async function createCollection(name: string): Promise<string> {
  const id = newId()
  await db.transaction('rw', db.collections, async () => {
    const last = await db.collections.orderBy('order').last()
    await db.collections.add({ id, name: name.trim(), recipeIds: [], order: (last?.order ?? 0) + 1, createdAt: nowIso() })
  })
  return id
}
export async function toggleInCollection(collectionId: string, recipeId: string): Promise<void> {
  await db.collections.where('id').equals(collectionId).modify((c) => {
    c.recipeIds = c.recipeIds.includes(recipeId) ? c.recipeIds.filter((r) => r !== recipeId) : [...c.recipeIds, recipeId]
  })
}
export async function moveCollection(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.collections, async () => {
    const all = await db.collections.orderBy('order').toArray()
    const i = all.findIndex((c) => c.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= all.length) return
    ;[all[i], all[j]] = [all[j], all[i]]
    await db.collections.bulkPut(all.map((c, n) => ({ ...c, order: n + 1 })))
  })
}

// Inköp och inställningar

export const addToShopping = (entries: ShoppingEntry[]) => db.shopping.bulkAdd(entries)

/** Handlingen är klar: listan töms och nästa lista börjar i planeringsläget. Returnerar raderna så att det går att ångra. */
export async function finishShopping(): Promise<ShoppingEntry[]> {
  return db.transaction('rw', db.shopping, db.settings, async () => {
    const all = await db.shopping.toArray()
    await db.shopping.clear()
    await saveSettings({ shoppingActive: false })
    return all
  })
}
export async function undoFinish(entries: ShoppingEntry[]): Promise<void> {
  await db.transaction('rw', db.shopping, db.settings, async () => {
    await db.shopping.bulkPut(entries)
    await saveSettings({ shoppingActive: true })
  })
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get('settings')) }
}
export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...patch, id: 'settings' })
  })
}
