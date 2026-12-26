import { z } from 'zod'
import { fingerprint, withUserImages } from '../domain/recipe/edit'
import { dataUpdateSchema, imageAnnotationsSchema, manifestSchema, UNITS, DEPARTMENTS, type DataUpdate, type ImageAnnotations, type Recipe } from '../domain/recipe/schema'
import { checkVersion, swedishIssues, validateRecipe } from '../domain/recipe/validate'
import { newId } from '../domain/planning/timers'
import { normalize } from '../domain/search/normalize'
import type { ShoppingEntry } from '../domain/shopping/shopping'
import { db, DEFAULT_SETTINGS, storageMessage, UserError, type Collection, type LibraryRecipe, type Settings, type StoredImage } from './db'
import { processImported, sniffImage, type ImageMime } from './imageProcessing'
import { collectImages, putRecipe } from './library'
import { parseJson, readZip } from './zip'

export type ConflictChoice = 'keep' | 'copy' | 'update' | 'updateOriginal'

export interface Duplicate {
  kind: 'id' | 'content' | 'source' | 'title'
  existing: LibraryRecipe
  /** Filen innehåller en senare version av samma recept och är tänkt att ersätta det. */
  newer: boolean
}
export interface Candidate {
  key: string
  title: string
  recipe: Recipe | null
  errors: string[]
  warnings: string[]
  images: Map<string, { bytes: Uint8Array; mime: ImageMime }>
  duplicate: Duplicate | null
  /** Bara i säkerhetskopior. */
  backup: { original: Recipe; notes: string; favorite: boolean; edited: boolean; addedAt: string } | null
}
export interface PackagePreview {
  type: 'package' | 'backup'
  candidates: Candidate[]
  warnings: string[]
  extras: { collections: Collection[]; shopping: ShoppingEntry[]; settings: Partial<Settings> | null } | null
}
export type ImportPreview =
  | PackagePreview
  | { type: 'data-update'; update: DataUpdate }
  | { type: 'image-annotations'; annotations: ImageAnnotations }

const str = (max: number) => z.string().max(max)
const num = z.number().finite().nullable()
/** Säkerhetskopians biblioteksdel. Behandlas som opålitlig, precis som andra importer. */
const librarySchema = z.object({
  entries: z.array(z.object({ id: str(100), notes: str(20000).default(''), favorite: z.boolean().default(false), edited: z.boolean().default(false), addedAt: str(40) })).max(20000),
  collections: z
    .array(z.object({ id: str(100), name: str(200).min(1), recipeIds: z.array(str(100)).max(20000), order: z.number(), createdAt: str(40) }))
    .max(1000)
    .default([]),
  shopping: z
    .array(
      z.object({
        id: str(100),
        name: str(200),
        key: str(500),
        amount: num,
        unit: z.enum(UNITS).nullable(),
        note: str(500).nullable(),
        department: z.enum(DEPARTMENTS),
        kind: z.enum(['recipe', 'manual', 'adjustment']),
        batchId: str(100).nullable(),
        recipeId: str(100).nullable(),
        recipeTitle: str(200).nullable(),
        servings: num,
        density: num,
        gramsPerPiece: num,
        price: z.custom<ShoppingEntry['price']>().transform(() => null),
        checked: z.boolean(),
        addedAt: z.number(),
      }),
    )
    .max(5000)
    .default([]),
  settings: z
    .object({
      servings: z.number().int().min(0).max(30),
      tempo: z.enum(['fast', 'normal', 'calm']),
      staples: z.array(str(100)).max(200),
      sound: z.boolean(),
      vibrate: z.boolean(),
      sort: z.enum(['title', 'added', 'time', 'price', 'protein']),
      shoppingReminders: z.array(str(200)).max(200),
    })
    .partial()
    .nullable()
    .default(null),
})
const backupManifest = z.object({ format: z.literal('receptapp-backup'), schemaVersion: z.string(), createdAt: str(40), recipes: z.array(str(120)).max(20000) })

function findDuplicate(r: Recipe, lib: LibraryRecipe[]): Omit<Duplicate, 'newer'> | null {
  const byId = lib.find((x) => x.id === r.id)
  if (byId) return { kind: 'id', existing: byId }
  const print = fingerprint(r)
  const byContent = lib.find((x) => x.fingerprint === print)
  if (byContent) return { kind: 'content', existing: byContent }
  const bySource = r.source.url && lib.find((x) => x.recipe.source.url === r.source.url)
  if (bySource) return { kind: 'source', existing: bySource }
  const t = normalize(r.titleSv)
  const byTitle = lib.find((x) => normalize(x.recipe.titleSv) === t)
  return byTitle ? { kind: 'title', existing: byTitle } : null
}

function buildCandidate(key: string, raw: unknown, files: Map<string, Uint8Array> | null, lib: LibraryRecipe[], importedAt?: Map<string, string | null>): Candidate {
  const v = validateRecipe(raw)
  const guess = (raw as { titleSv?: unknown } | null)?.titleSv
  const c: Candidate = {
    key,
    title: v.value?.titleSv ?? (typeof guess === 'string' ? guess.slice(0, 200) : key),
    recipe: v.value,
    errors: [...v.errors],
    warnings: [...v.warnings],
    images: new Map(),
    duplicate: null,
    backup: null,
  }
  for (const img of v.value?.images ?? []) {
    const bytes = files?.get(img.path)
    const mime = bytes && sniffImage(bytes)
    if (!files) c.errors.push(`Bilden ${img.path} följer inte med. Recept med bilder behöver importeras som ZIP.`)
    else if (!bytes) c.errors.push(`Bilden ${img.path} saknas i paketet.`)
    else if (!mime) c.errors.push(`Bilden ${img.path} är skadad eller har fel format. Tillåtna format är JPEG, PNG och WebP.`)
    else c.images.set(img.id, { bytes, mime })
  }
  if (c.errors.length) c.recipe = null
  else {
    const d = findDuplicate(v.value!, lib)
    // Jämför med det som importerades sist. Egna ändringar flyttar bibliotekets datum men gör inte filen äldre.
    const last = d && (importedAt?.get(d.existing.id) ?? d.existing.recipe.updatedAt)
    c.duplicate = d && { ...d, newer: d.kind === 'id' && !!v.value!.updatedAt && Date.parse(v.value!.updatedAt) > (last ? Date.parse(last) : 0) }
  }
  return c
}

/** Läser och kontrollerar en fil. Skriver ingenting till biblioteket. */
export async function previewImport(file: Blob): Promise<ImportPreview> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const lib = await db.recipes.toArray()
  const importedAt = new Map((await db.originals.toArray()).map((o) => [o.id, o.recipe.updatedAt] as const))
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
  if (!isZip) {
    const raw = parseJson(bytes, 'Filen')
    const wrong = checkVersion(raw)
    if (wrong) throw new UserError(wrong)
    const format = (raw as { format?: unknown } | null)?.format
    if (format === 'receptapp-data-update') {
      const p = dataUpdateSchema.safeParse(raw, { reportInput: true })
      if (!p.success) throw new UserError(`Uppdateringsfilen är inte giltig. ${swedishIssues(p.error).slice(0, 3).join('. ')}`)
      return { type: 'data-update', update: p.data }
    }
    if (format === 'receptapp-image-annotations') return { type: 'image-annotations', annotations: parseAnnotations(raw) }
    return { type: 'package', candidates: [buildCandidate('recept', raw, null, lib, importedAt)], warnings: [], extras: null }
  }
  const { files, ignored } = await readZip(bytes)
  const manifestBytes = files.get('manifest.json')
  if (!manifestBytes) throw new UserError('Paketet saknar manifest.json och kan inte läsas.')
  const manifest = parseJson(manifestBytes, 'manifest.json')
  const wrong = checkVersion(manifest)
  if (wrong) throw new UserError(wrong)
  const warnings = ignored.length ? [`Filer som inte hör till formatet ignorerades: ${ignored.slice(0, 5).join(', ')}`] : []
  const format = (manifest as { format?: unknown } | null)?.format
  if (format === 'receptapp-backup') return previewBackup(manifest, files, lib, warnings)
  if (format === 'receptapp-image-analysis') throw new UserError('Det här är ett underlag för bildtolkning. Ge det till din AI och importera JSON-filen du får tillbaka.')
  const m = manifestSchema.safeParse(manifest, { reportInput: true })
  if (!m.success) throw new UserError(`manifest.json är inte giltig. ${swedishIssues(m.error).slice(0, 3).join('. ')}`)
  const seen = new Set<string>()
  const candidates = m.data.recipes.map((path) => {
    const data = files.get(path)
    if (!data) return failed(path, `Receptfilen ${path} saknas i paketet.`)
    try {
      const c = buildCandidate(path, parseJson(data, path), files, lib, importedAt)
      if (c.recipe && seen.has(c.recipe.id)) return failed(path, 'Samma recept-ID finns redan i paketet.', c.title)
      if (c.recipe) seen.add(c.recipe.id)
      return c
    } catch (e) {
      return failed(path, (e as Error).message)
    }
  })
  const extra = [...files.keys()].filter((k) => k.startsWith('recipes/') && k.endsWith('.json') && !m.data.recipes.includes(k))
  if (extra.length) warnings.push(`Receptfiler som inte står i manifestet hoppas över: ${extra.slice(0, 5).join(', ')}`)
  return { type: 'package', candidates, warnings, extras: null }
}

const failed = (key: string, error: string, title = key): Candidate => ({
  key, title, recipe: null, errors: [error], warnings: [], images: new Map(), duplicate: null, backup: null,
})

export function parseAnnotations(raw: unknown): ImageAnnotations {
  const wrong = checkVersion(raw)
  if (wrong) throw new UserError(wrong)
  const p = imageAnnotationsSchema.safeParse(raw, { reportInput: true })
  if (!p.success) throw new UserError(`Filen med bildförslag är inte giltig. ${swedishIssues(p.error).slice(0, 3).join('. ')}`)
  return p.data
}

function previewBackup(manifest: unknown, files: Map<string, Uint8Array>, lib: LibraryRecipe[], warnings: string[]): PackagePreview {
  const m = backupManifest.safeParse(manifest)
  const libBytes = files.get('library.json')
  if (!m.success || !libBytes) throw new UserError('Säkerhetskopian är ofullständig och kan inte läsas.')
  const l = librarySchema.safeParse(parseJson(libBytes, 'library.json'), { reportInput: true })
  if (!l.success) throw new UserError(`Säkerhetskopian är skadad. ${swedishIssues(l.error).slice(0, 2).join('. ')}`)
  const entries = new Map(l.data.entries.map((e) => [e.id, e]))
  const candidates = m.data.recipes.map((id) => {
    const data = files.get(`recipes/${id}.json`)
    const orig = files.get(`originals/${id}.json`)
    if (!data || !orig) return failed(id, 'Receptet är ofullständigt i säkerhetskopian.')
    try {
      const c = buildCandidate(id, parseJson(data, `recipes/${id}.json`), files, lib)
      const o = buildCandidate(id, parseJson(orig, `originals/${id}.json`), files, [])
      if (o.errors.length) return failed(id, `Originalversionen är skadad: ${o.errors[0]}`, c.title)
      if (c.recipe?.id !== o.recipe?.id) return c.recipe ? failed(id, 'Originalet hör till ett annat recept.', c.title) : c
      for (const [k, v] of o.images) c.images.set(k, v)
      const e = entries.get(id)
      if (c.duplicate && c.duplicate.kind !== 'id') c.duplicate = null
      c.backup = { original: o.recipe!, notes: e?.notes ?? '', favorite: e?.favorite ?? false, edited: e?.edited ?? false, addedAt: e?.addedAt ?? new Date().toISOString() }
      c.warnings = []
      return c
    } catch (e) {
      return failed(id, (e as Error).message)
    }
  })
  return { type: 'backup', candidates, warnings, extras: { collections: l.data.collections, shopping: l.data.shopping, settings: l.data.settings } }
}

export interface ImportResult {
  added: string[]
  updated: string[]
  kept: string[]
  failed: { title: string; reason: string }[]
  /** Recept-ID i paketet → ID i biblioteket (olika när en kopia skapats). */
  ids: Map<string, string>
}

/** Recept och bilder skrivs i en transaktion per recept: antingen allt eller inget. */
export async function runImport(p: PackagePreview, choices: Map<string, ConflictChoice | 'skip'>): Promise<ImportResult> {
  const result: ImportResult = { added: [], updated: [], kept: [], failed: [], ids: new Map() }
  for (const c of p.candidates) {
    const choice = choices.get(c.key) ?? (c.duplicate ? 'keep' : 'copy')
    if (!c.recipe) {
      result.failed.push({ title: c.title, reason: c.errors[0] })
      continue
    }
    if (choice === 'skip') continue
    if (choice === 'keep' && c.duplicate) {
      result.kept.push(c.title)
      result.ids.set(c.recipe.id, c.duplicate.existing.id)
      continue
    }
    try {
      const id = await importOne(c, choice)
      result.ids.set(c.recipe.id, id)
      ;(choice === 'update' || choice === 'updateOriginal' ? result.updated : result.added).push(c.title)
    } catch (e) {
      result.failed.push({ title: c.title, reason: storageMessage(e) })
    }
  }
  return result
}

async function importOne(c: Candidate, choice: ConflictChoice): Promise<string> {
  const incoming = c.recipe!
  const now = new Date().toISOString()
  // Bilder avkodas före transaktionen: en IndexedDB-transaktion får inte vänta på annat arbete.
  const processed: Omit<StoredImage, 'recipeId'>[] = []
  for (const [imageId, { bytes, mime }] of c.images) processed.push({ imageId, ...(await processImported(bytes, mime)) })

  return db.transaction('rw', db.recipes, db.originals, db.images, async () => {
    const existing = await db.recipes.get(incoming.id)
    const updating = existing && (choice === 'update' || choice === 'updateOriginal')
    const id = existing && !updating ? newId() : incoming.id
    const own = (r: Recipe): Recipe => (id === r.id ? r : { ...r, id, images: r.images.map((i) => ({ ...i, path: i.path.replace(`images/${r.id}/`, `images/${id}/`) })) })
    const original = own(c.backup?.original ?? incoming)
    let recipe = own(incoming)
    if (updating && !c.backup) {
      if (choice === 'updateOriginal') recipe = existing.recipe
      else recipe = { ...recipe, images: withUserImages(recipe, existing.recipe.images) }
    }
    recipe = { ...recipe, createdAt: recipe.createdAt ?? now, updatedAt: recipe.updatedAt ?? now }
    await db.images.bulkPut(processed.map((i) => ({ ...i, recipeId: id })))
    await db.originals.put({ id, recipe: original })
    await putRecipe({
      id,
      recipe,
      fingerprint: fingerprint(recipe),
      notes: c.backup?.notes ?? existing?.notes ?? '',
      favorite: c.backup?.favorite ?? existing?.favorite ?? false,
      edited: c.backup?.edited ?? (choice === 'updateOriginal' ? (existing?.edited ?? false) : false),
      addedAt: c.backup?.addedAt ?? (updating ? existing.addedAt : now),
      ...(!updating && !c.backup ? { notes: '', favorite: false } : {}),
    })
    await collectImages(id)
    return id
  })
}

/** Samlingar slås ihop. Inköpslista och inställningar ersätts bara om användaren väljer det. */
export async function restoreExtras(p: PackagePreview, ids: Map<string, string>, opts: { shopping: boolean; settings: boolean }): Promise<void> {
  const x = p.extras
  if (!x) return
  await db.transaction('rw', db.collections, db.shopping, db.settings, db.recipes, async () => {
    const have = new Set(await db.recipes.toCollection().primaryKeys())
    for (const c of x.collections) {
      const mapped = c.recipeIds.map((r) => ids.get(r) ?? r).filter((r) => have.has(r))
      const cur = await db.collections.get(c.id)
      await db.collections.put(cur ? { ...cur, recipeIds: [...new Set([...cur.recipeIds, ...mapped])] } : { ...c, recipeIds: [...new Set(mapped)] })
    }
    if (opts.shopping) {
      await db.shopping.clear()
      await db.shopping.bulkPut(x.shopping)
    }
    if (opts.settings && x.settings) {
      const cur = await db.settings.get('settings')
      await db.settings.put({ ...DEFAULT_SETTINGS, ...cur, ...x.settings, id: 'settings' })
    }
  })
}
