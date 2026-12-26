import { describe, expect, it } from 'vitest'
import type { Plan, RecipeInput, Task } from '../../src/domain/recipe/schema'
import { planUsable, validatePlan } from '../../src/domain/planning/graph'
import { schedule, summarizePlan, taskDuration, type Schedule } from '../../src/domain/planning/schedule'
import { validateRecipe } from '../../src/domain/recipe/validate'
import { examples } from '../../scripts/example-recipes'
import { chicken, recipeWith, soup } from '../helpers'

type TaskIn = NonNullable<RecipeInput['plan']>['tasks'][number]
const task = (id: string, min: number, o: Partial<TaskIn> = {}): TaskIn => ({
  id, name: id, instruction: id, durationSec: min * 60, kind: 'active', attention: 'hands-on', ...o,
})
const passive = { kind: 'passive' as const, attention: 'unattended' as const, readyCondition: 'klart' }

/** Specifikationens exempel: ris, kyckling och sås (avsnitt 11.6). */
export const specPlan = (plates = 2): NonNullable<RecipeInput['plan']> => ({
  resources: [{ id: 'platta', name: 'Spisplatta', count: plates }, { id: 'kastrull', name: 'Kastrull', count: 1 }, { id: 'panna', name: 'Stekpanna', count: 1 }],
  tasks: [
    task('A', 2),
    task('B', 23, { ...passive, dependencies: ['A'], resources: [{ resourceId: 'kastrull' }, { resourceId: 'platta' }] }),
    task('C', 5, { prep: 'before' }),
    task('D', 5, { prep: 'before' }),
    task('E', 3, { prep: 'flexible' }),
    task('F', 10, { dependencies: ['C', 'D', 'E'], resources: [{ resourceId: 'panna' }, { resourceId: 'platta' }] }),
    task('G', 5, { ...passive, attention: 'monitor', monitorIntervalSec: 120, dependencies: ['F'], resources: [{ resourceId: 'panna' }, { resourceId: 'platta' }] }),
    task('H', 1, { kind: 'check', dependencies: ['B'] }),
    task('I', 1, { dependencies: ['G', 'H'] }),
  ],
})
const plan = (p = specPlan()): Plan => recipeWith([{ id: 'x', name: 'X', amount: 1, unit: 'st' }], { plan: p }).plan!
const raw = (t: Task) => t.durationSec
const at = (s: Schedule, id: string) => s.entries.find((e) => e.taskId === id)!

function invariants(p: Plan, s: Schedule) {
  const byId = new Map(p.tasks.map((t) => [t.id, t]))
  expect(s.unscheduled).toEqual([])
  for (const e of s.entries) for (const d of byId.get(e.taskId)!.dependencies) expect(at(s, d).end).toBeLessThanOrEqual(e.start)
  const hands = s.entries.filter((e) => byId.get(e.taskId)!.attention === 'hands-on')
  for (const a of hands) for (const b of hands) if (a !== b) expect(a.end <= b.start || b.end <= a.start).toBe(true)
  for (const r of p.resources)
    for (const e of s.entries) {
      const used = s.entries
        .filter((x) => x.start <= e.start && x.end > e.start)
        .reduce((n, x) => n + (byId.get(x.taskId)!.resources.find((y) => y.resourceId === r.id)?.count ?? 0), 0)
      expect(used).toBeLessThanOrEqual(r.count)
    }
}

describe('planeringsmotorn', () => {
  it('startar riset först och skär under tiden (11.6)', () => {
    const p = plan()
    const s = schedule(p, raw)
    invariants(p, s)
    expect(at(s, 'A').start).toBe(0)
    expect(at(s, 'B').start).toBe(120)
    for (const id of ['C', 'D', 'E']) {
      expect(at(s, id).start).toBeGreaterThanOrEqual(120)
      expect(at(s, id).end).toBeLessThanOrEqual(at(s, 'B').end)
    }
    expect(at(s, 'I').start).toBeGreaterThanOrEqual(Math.max(at(s, 'G').end, at(s, 'H').end))
    expect(s.totalSec).toBeLessThan(p.tasks.reduce((n, t) => n + t.durationSec, 0))
  })
  it('väntar på spisplattan när det bara finns en', () => {
    const p = plan(specPlan(1))
    const s = schedule(p, raw)
    invariants(p, s)
    expect(at(s, 'F').start).toBeGreaterThanOrEqual(at(s, 'B').end)
  })
  it('håller alla regler för exempelrecepten i olika storlekar och tempo', () => {
    for (const r of [chicken(), soup()])
      for (const servings of [1, 2, 4, 6, 10])
        for (const tempo of ['fast', 'normal', 'calm'] as const)
          invariants(r.plan!, schedule(r.plan!, (t) => taskDuration(t, { servings, base: r.servings.base, tempo })))
  })
  it('är deterministisk', () => {
    expect(schedule(plan(), raw)).toEqual(schedule(plan(), raw))
  })
  it('blockerar tidskritisk wokning tills förberedelserna är klara', () => {
    const p = plan({
      resources: [{ id: 'wok', name: 'Wok', count: 1 }],
      tasks: [
        task('woka', 4, { dependencies: ['skär', 'blanda'].map((x) => x.replace('ä', 'a')), resources: [{ resourceId: 'wok' }], priority: 3 }),
        task('skar', 6, { prep: 'before' }),
        task('blanda', 2, { prep: 'before' }),
      ],
    })
    const s = schedule(p, raw)
    invariants(p, s)
    expect(s.entries[2].taskId).toBe('woka')
  })
  it('gör inte känsliga moment färdiga långt i förväg', () => {
    const r = soup()
    const s = schedule(r.plan!, raw)
    expect(at(s, 't-servera').start - at(s, 't-krutong').end).toBeLessThanOrEqual(900)
  })
  it('lägger till tid för att titta till övervakade moment', () => {
    const p = plan({ resources: [], tasks: [task('koka', 10, { ...passive, attention: 'monitor', monitorIntervalSec: 120 }), task('hacka', 6)] })
    const e = at(schedule(p, raw), 'hacka')
    expect(e.end - e.start).toBe(6 * 60 + 3 * 30)
  })
  it('räknar framförhållning separat', () => {
    const p = plan({ resources: [], tasks: [task('marinera', 480, { ...passive, advance: true }), task('stek', 10, { dependencies: ['marinera'] })] })
    expect(summarizePlan(p, { servings: 4, base: 4, tempo: 'normal' })).toMatchObject({ totalMin: 490, withoutAdvanceMin: 10 })
  })
})

describe('arbetstid', () => {
  const [prep, cook] = plan({ resources: [], tasks: [task('hacka', 10, { prep: 'flexible', timeScaling: 'portion' }), task('koka', 10, { ...passive })] }).tasks
  it('följer portioner och tempo bara för uppskattade förberedelser', () => {
    const d = (t: Task, servings: number, tempo: 'fast' | 'normal' | 'calm') => taskDuration(t, { servings, base: 4, tempo })
    expect(d(prep, 8, 'normal')).toBe(1200)
    expect(d(prep, 4, 'fast')).toBe(480)
    expect(d(prep, 4, 'calm')).toBe(810)
    expect(d(cook, 8, 'fast')).toBe(600)
    expect(d({ ...prep, durationEstimated: false }, 4, 'fast')).toBe(600)
  })
  it('räknar omgångar', () => {
    const t: Task = { ...prep, timeScaling: 'batch', batchServings: 4, prep: null }
    expect([2, 4, 6, 10].map((n) => taskDuration(t, { servings: n, base: 4, tempo: 'normal' }))).toEqual([600, 600, 1200, 1800])
  })
})

describe('trasiga planer', () => {
  const broken = (change: (t: TaskIn[]) => void) => {
    const p = specPlan()
    change(p.tasks)
    return recipeWith([{ id: 'x', name: 'X', amount: 1, unit: 'st' }], { plan: p })
  }
  it('hittar cykler och saknade referenser', () => {
    const cycle = broken((t) => (t[0].dependencies = ['I']))
    expect(validatePlan(cycle).errors.join()).toContain('cirkel')
    expect(planUsable(cycle)).toBe(false)
    expect(validatePlan(broken((t) => (t[1].dependencies = ['finns-inte']))).errors.join()).toContain('finns-inte')
    expect(validatePlan(broken((t) => (t[1].resources = [{ resourceId: 'grill' }]))).errors.join()).toContain('grill')
  })
  it('blockerar inte import av receptet, bara planen', () => {
    const r = structuredClone(examples[0])
    r.plan!.tasks[0].dependencies = ['servera']
    const v = validateRecipe(r)
    expect(v.errors).toEqual([])
    expect(v.warnings.join()).toContain('Steg för steg fungerar ändå')
  })
})
