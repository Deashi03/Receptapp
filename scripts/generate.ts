/** Skapar JSON-scheman, exempelpaket och de filer som appen låter användaren ladda ner. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { strToU8, zipSync, type Zippable } from 'fflate'
import { z } from 'zod'
import { dataUpdateSchema, imageAnnotationsSchema, manifestSchema, recipeSchema, SCHEMA_VERSION } from '../src/domain/recipe/schema'
import { examples, minimal } from './example-recipes'

const root = join(import.meta.dirname, '..')
const out = (p: string, data: string | Uint8Array) => {
  const f = join(root, p)
  mkdirSync(dirname(f), { recursive: true })
  if (existsSync(f) && Buffer.from(data).equals(readFileSync(f))) return
  writeFileSync(f, data)
}
const json = (x: unknown) => `${JSON.stringify(x, null, 2)}\n`

const schema = (s: z.ZodType, title: string, description: string) => {
  const { $schema, ...rest } = z.toJSONSchema(s, { io: 'input', target: 'draft-2020-12' })
  return json({ $schema, title, description, ...rest })
}
out('schemas/recipe-package.schema.json', schema(recipeSchema, `Receptapp recept ${SCHEMA_VERSION}`, 'En receptfil: recipes/<id>.json i ett paket, eller en fristående JSON-fil utan bilder.'))
out('schemas/manifest.schema.json', schema(manifestSchema, `Receptapp manifest ${SCHEMA_VERSION}`, 'manifest.json i ett receptpaket.'))
out('schemas/image-annotations.schema.json', schema(imageAnnotationsSchema, `Receptapp bildförslag ${SCHEMA_VERSION}`, 'AI:ns svar på ett bildunderlag.'))
out('schemas/data-update.schema.json', schema(dataUpdateSchema, `Receptapp uppdatering ${SCHEMA_VERSION}`, 'Nya priser, näringsvärden eller ny matlagningsplan för ett befintligt recept.'))

const dir = 'examples/example-recipe-package'
const manifest = {
  format: 'receptapp-package',
  schemaVersion: SCHEMA_VERSION,
  packageId: 'exempelpaket-1',
  createdAt: '2026-12-26T12:00:00.000Z',
  note: 'Egenproducerade exempelrecept. Priser och näringsvärden är påhittade.',
  recipes: examples.map((r) => `recipes/${r.id}.json`),
}
out(`${dir}/manifest.json`, json(manifest))
for (const r of examples) out(`${dir}/recipes/${r.id}.json`, json(r))
out('examples/minimal-recipe.json', json(minimal))
out(
  'examples/image-annotations.example.json',
  json({
    format: 'receptapp-image-annotations',
    schemaVersion: SCHEMA_VERSION,
    recipeId: 'exempel-tomatsoppa',
    annotations: [{ imageId: 'bild-platt', role: 'step', stepIds: ['rosta'], altSv: 'Halverade tomater och lök på en ugnsplåt', explanation: 'Plåten och de skurna grönsakerna stämmer med steget där de rostas.', confidence: 'high' }],
  }),
)
out(
  'examples/data-update.example.json',
  json({
    format: 'receptapp-data-update',
    schemaVersion: SCHEMA_VERSION,
    recipeId: 'exempel-tomatsoppa',
    baseUpdatedAt: '2026-12-26T12:00:00.000Z',
    ingredients: [{ ingredientId: 'buljong', price: { productName: 'Buljong (exempel)', options: [{ amount: 1, unit: 'l', priceSek: 22 }], store: 'Exempelbutiken (påhittad)', date: '2026-12-26', status: 'example' } }],
  }),
)

const fixed = { mtime: new Date(2026, 0, 1) }
const read = (p: string) => new Uint8Array(readFileSync(join(root, p)))
const example: Zippable = { 'manifest.json': [strToU8(json(manifest)), fixed] }
for (const r of examples) {
  example[`recipes/${r.id}.json`] = [strToU8(json(r)), fixed]
  for (const i of r.images ?? []) example[i.path] = [read(`${dir}/${i.path}`), { ...fixed, level: 0 }]
}
rmSync(join(root, 'public/ai'), { recursive: true, force: true })
const exampleZip = zipSync(example)
out('public/ai/exempelpaket.zip', exampleZip)
const kit: Zippable = { 'exempelpaket.zip': [exampleZip, { ...fixed, level: 0 }] }
for (const p of [
  'docs/AI_IMPORT_INSTRUCTIONS.md',
  'schemas/recipe-package.schema.json',
  'schemas/manifest.schema.json',
  'schemas/image-annotations.schema.json',
  'schemas/data-update.schema.json',
  'examples/minimal-recipe.json',
  'examples/image-annotations.example.json',
  'examples/data-update.example.json',
]) {
  const name = p.split('/').pop()!
  out(`public/ai/${name}`, read(p))
  kit[name] = [read(p), fixed]
}
for (const r of examples) kit[`exempel/${r.id}.json`] = [strToU8(json(r)), fixed]
out('public/ai/receptapp-ai-paket.zip', zipSync(kit))
