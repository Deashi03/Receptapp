import { readdirSync, readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020'
import { beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { examples, minimal } from '../../scripts/example-recipes'
import { completeTask, createSession, startCustomTimer, startTask, taskStatus, toggleIngredient } from '../../src/domain/planning/session'
import { timerView } from '../../src/domain/planning/timers'
import { dataUpdateSchema, imageAnnotationsSchema, manifestSchema, planSchema, recipeSchema } from '../../src/domain/recipe/schema'
import { db, ReceptDb } from '../../src/storage/db'
import { activeSession, endSession, startSession, updateSession } from '../../src/storage/session'
import { chicken } from '../helpers'

const T0 = Date.UTC(2026, 11, 26, 17)
const min = (n: number) => T0 + n * 60_000

describe('session i lagringen', () => {
  beforeEach(() => db.sessions.clear())
  it('överlever stängning: en timer har tid kvar och en har gått över', async () => {
    const s0 = createSession(chicken(), 6, 'calm', T0)
    await startSession(s0)
    await updateSession(s0.id, (s) => startTask(s, 'ris-start', T0))
    await updateSession(s0.id, (s) => completeTask(s, 'ris-start', min(3)))
    await updateSession(s0.id, (s) => startTask(s, 'ris-kok', min(3)))
    await updateSession(s0.id, (s) => startCustomTimer(s, 'Bröd', 60 * 60, min(3)))
    await updateSession(s0.id, (s) => toggleIngredient(s, 'soja', min(4)))
    await updateSession(s0.id, (s) => startTask(s, 'skar-gront', min(4)))

    // En ny anslutning motsvarar att appen startas om.
    const again = new ReceptDb()
    const s = (await again.sessions.toArray())[0]
    again.close()
    const at = min(23)
    expect(timerView(s.timers[0], at)).toMatchObject({ phase: 'elapsed', overdueSec: 180 })
    expect(timerView(s.timers[1], at)).toMatchObject({ phase: 'running', remainingSec: 40 * 60 })
    expect(taskStatus(s, 'ris-kok', at)).toBe('needsCheck')
    expect(s).toMatchObject({ servings: 6, tempo: 'calm', ingredientChecks: ['soja'] })
    expect(s.tasks['ris-start'].status).toBe('completed')
    expect(s.tasks['skar-gront'].status).toBe('running')
  })
  it('snabba handlingar efter varandra går inte förlorade', async () => {
    const s0 = createSession(chicken(), 4, 'normal', T0)
    await startSession(s0)
    await Promise.all(['soja', 'honung', 'morot', 'kyckling'].map((i) => updateSession(s0.id, (s) => toggleIngredient(s, i, T0))))
    expect((await activeSession())!.ingredientChecks).toHaveLength(4)
  })
  it('avslut raderar allt och lämnar ingen historik', async () => {
    const s = createSession(chicken(), 4, 'normal', T0)
    await startSession(s)
    await endSession(s.id)
    expect(await db.sessions.count()).toBe(0)
    expect(db.tables.map((t) => t.name).sort()).toEqual(['collections', 'images', 'originals', 'recipes', 'sessions', 'settings', 'shopping'])
  })
})

describe('publicerade filer', () => {
  const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
  const ajv = new Ajv2020({ strict: false })
  const files = { 'recipe-package': recipeSchema, manifest: manifestSchema, 'image-annotations': imageAnnotationsSchema, 'data-update': dataUpdateSchema }
  it('JSON-schemana stämmer med appens egen validering', () => {
    for (const [name, schema] of Object.entries(files)) {
      const { title: _t, description: _d, ...onDisk } = read(`schemas/${name}.schema.json`)
      expect(onDisk, name).toEqual(JSON.parse(JSON.stringify(z.toJSONSchema(schema, { io: 'input', target: 'draft-2020-12' }))))
    }
  })
  it('exemplen är giltiga enligt schemana', () => {
    const ok = (schema: string, data: unknown) => {
      const v = ajv.compile(read(`schemas/${schema}.schema.json`))
      expect(v(data), JSON.stringify(v.errors)).toBe(true)
    }
    for (const e of [...examples, minimal]) ok('recipe-package', JSON.parse(JSON.stringify(e)))
    ok('manifest', read('examples/example-recipe-package/manifest.json'))
    ok('image-annotations', read('examples/image-annotations.example.json'))
    ok('data-update', read('examples/data-update.example.json'))
  })
  it('exempelfilerna på disk är aktuella', () => {
    for (const e of examples) expect(read(`examples/example-recipe-package/recipes/${e.id}.json`)).toEqual(JSON.parse(JSON.stringify(e)))
    expect(readdirSync('examples/example-recipe-package/recipes')).toHaveLength(examples.length)
  })
  it('kodexemplen i AI-instruktionen följer formatet', () => {
    const blocks = [...readFileSync('docs/AI_IMPORT_INSTRUCTIONS.md', 'utf8').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1])
    expect(blocks.length).toBeGreaterThan(6)
    const { ingredientGroups, steps } = recipeSchema.shape
    const ingredient = ingredientGroups.element.shape.ingredients.element
    for (const b of blocks) {
      const x = JSON.parse(b.trimStart().startsWith('"') ? `{${b}}` : b)
      if (x.format === 'receptapp-package') manifestSchema.parse(x)
      else if (x.format === 'receptapp-image-annotations') imageAnnotationsSchema.parse(JSON.parse(b.replace(/<[^>]+>/g, 'id')))
      else if (x.format === 'receptapp-data-update') dataUpdateSchema.omit({ plan: true }).parse(JSON.parse(b.replace(/<receptets updatedAt[^>]*>/, '2026-01-01').replace(/<[^>]+>/g, 'id')))
      else if (x.tasks) planSchema.parse(x)
      else if (x.price || x.nutrition) ingredient.parse({ id: 'a', name: 'A', ...x })
      else if (x.text) steps.element.parse(x)
      else ingredient.parse(x)
    }
  })
})
