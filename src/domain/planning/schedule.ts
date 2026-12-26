/**
 * Resursbegränsad greedy-planerare (list scheduling). Deterministisk och ren:
 * samma indata ger alltid samma plan. Resultatet är rimligt, inte bevisat optimalt.
 * Alla tider är i sekunder från "nu".
 */
import type { Plan, Task } from '../recipe/schema'
import { criticalTails } from './graph'

export type Tempo = 'fast' | 'normal' | 'calm'
export const TEMPO_FACTOR: Record<Tempo, number> = { fast: 0.8, normal: 1, calm: 1.35 }
/** Handpåläggning per kontroll av ett övervakat moment. */
export const MONITOR_CHECK_SEC = 30
const TIME_CRITICAL_WAIT_SEC = 10 * 60

export interface DurationContext {
  servings: number
  base: number
  tempo: Tempo
  overrides?: Record<string, number>
}

export function taskDuration(t: Task, ctx: DurationContext): number {
  const own = ctx.overrides?.[t.id]
  if (own !== undefined) return own
  let sec = t.durationSec
  if (t.timeScaling === 'portion') sec *= ctx.servings / ctx.base
  if (t.timeScaling === 'batch' && t.batchServings)
    sec *= Math.ceil(ctx.servings / t.batchServings) / Math.ceil(ctx.base / t.batchServings)
  // Tempo gäller bara uppskattade aktiva förberedelser, aldrig källans tillagningstider.
  if (t.kind === 'active' && t.durationEstimated && t.prep !== null) sec *= TEMPO_FACTOR[ctx.tempo]
  return Math.round(sec)
}

export type TaskState =
  | { status: 'pending' }
  | { status: 'done' }
  /** Pågår nu, eller är pausat med resurserna fortfarande upptagna. */
  | { status: 'running' | 'paused'; remainingSec: number }

export interface ScheduledTask {
  taskId: string
  start: number
  end: number
}

export interface Schedule {
  entries: ScheduledTask[]
  totalSec: number
  activeSec: number
  /** Moment som inte gick att lägga in (ska inte hända i en giltig plan). */
  unscheduled: string[]
}

export const needsHands = (t: Task) => t.attention === 'hands-on'
const waitLimit = (t: Task) => t.maxWaitSec ?? (t.prep === 'timeCritical' ? TIME_CRITICAL_WAIT_SEC : null)

/** Tidigast möjliga slut utan hänsyn till händer och resurser. En nedre gräns. */
function earliestFinish(plan: Plan, dur: (t: Task) => number, finish: Map<string, number>, now: number): Map<string, number> {
  const out = new Map(finish)
  const byId = new Map(plan.tasks.map((t) => [t.id, t]))
  const visit = (id: string): number => {
    const known = out.get(id)
    if (known !== undefined) return known
    const t = byId.get(id)!
    const v = Math.max(now, ...t.dependencies.map(visit)) + dur(t)
    out.set(id, v)
    return v
  }
  for (const t of plan.tasks) visit(t.id)
  return out
}

/**
 * Tidigaste lämpliga start för känsliga moment, så att de inte blir färdiga
 * långt innan de används. Null när momentet kan göras när som helst.
 */
export function suggestedNotBefore(plan: Plan, t: Task, dur: (t: Task) => number, finish: Map<string, number>, now: number): number | null {
  const limit = waitLimit(t)
  if (limit === null) return null
  const users = plan.tasks.filter((x) => x.dependencies.includes(t.id) && !finish.has(x.id))
  if (!users.length) return null
  const ef = earliestFinish(plan, dur, finish, now)
  const needed = Math.min(...users.map((u) => Math.max(now, ...u.dependencies.filter((d) => d !== t.id).map((d) => ef.get(d)!))))
  const at = needed - dur(t) - limit
  return at > now ? at : null
}

export function schedule(plan: Plan, dur: (t: Task) => number, states: Record<string, TaskState> = {}): Schedule {
  const tasks = plan.tasks
  const index = new Map(tasks.map((t, i) => [t.id, i]))
  const tail = criticalTails(tasks, dur)
  const free = new Map(plan.resources.map((r) => [r.id, r.count]))
  const finish = new Map<string, number>()
  const entries: ScheduledTask[] = []
  const running: { task: Task; end: number }[] = []
  const waiting = new Set<Task>()
  let handsFreeAt = 0
  let activeSec = 0

  const take = (t: Task, sign: 1 | -1) => {
    for (const r of t.resources) free.set(r.resourceId, (free.get(r.resourceId) ?? 0) - sign * r.count)
  }
  const begin = (t: Task, now: number, seconds: number) => {
    let sec = seconds
    if (needsHands(t)) {
      // Lägg på tid för att titta till övervakade moment som pågår samtidigt.
      for (const r of running)
        if (r.task.attention === 'monitor' && r.task.monitorIntervalSec)
          sec += Math.floor(Math.max(0, Math.min(r.end, now + seconds) - now) / r.task.monitorIntervalSec) * MONITOR_CHECK_SEC
      handsFreeAt = now + sec
      activeSec += sec
    }
    running.push({ task: t, end: now + sec })
    entries.push({ taskId: t.id, start: now, end: now + sec })
  }

  const paused: Task[] = []
  for (const t of tasks) {
    const s = states[t.id] ?? { status: 'pending' }
    if (s.status === 'done') finish.set(t.id, 0)
    else if (s.status === 'pending') waiting.add(t)
    else {
      take(t, 1)
      if (s.status === 'paused') paused.push(t)
    }
  }
  // Övervakade och passiva moment först, så att det aktiva momentet räknar med dem.
  const ongoing = tasks.filter((t) => states[t.id]?.status === 'running').sort((a, b) => Number(needsHands(a)) - Number(needsHands(b)))
  for (const t of ongoing) begin(t, 0, (states[t.id] as { remainingSec: number }).remainingSec)
  for (const t of paused) waiting.add(t)

  let now = 0
  for (let guard = 0; guard < 20000 && (waiting.size || running.length); guard++) {
    for (let i = running.length - 1; i >= 0; i--)
      if (running[i].end <= now) {
        finish.set(running[i].task.id, running[i].end)
        take(running[i].task, -1)
        running.splice(i, 1)
      }
    let postponed = Infinity
    for (let started = true; started; ) {
      started = false
      const ready = [...waiting]
        .filter((t) => {
          const held = states[t.id]?.status === 'paused'
          if (!held && !t.dependencies.every((d) => finish.has(d))) return false
          if (!held && !t.resources.every((r) => (free.get(r.resourceId) ?? 0) >= r.count)) return false
          if (needsHands(t) && handsFreeAt > now) return false
          if (held) return true
          const known = new Map(finish)
          for (const r of running) known.set(r.task.id, r.end)
          const at = suggestedNotBefore(plan, t, dur, known, now)
          if (at !== null) {
            postponed = Math.min(postponed, at)
            return false
          }
          return true
        })
        .sort((a, b) => compareReady(a, b, tail, index))
      const t = ready[0]
      if (t) {
        const s = states[t.id]
        waiting.delete(t)
        if (s?.status !== 'paused') take(t, 1)
        begin(t, now, s?.status === 'paused' ? s.remainingSec : dur(t))
        started = true
        // Ett moment på noll sekunder ska bli klart direkt.
        const last = running[running.length - 1]
        if (last.end <= now) {
          finish.set(t.id, now)
          take(t, -1)
          running.pop()
        }
      }
    }
    if (!running.length && postponed === Infinity) break
    now = Math.min(postponed, ...running.map((r) => r.end))
  }
  return {
    entries: entries.sort((a, b) => a.start - b.start || index.get(a.taskId)! - index.get(b.taskId)!),
    totalSec: Math.max(0, ...entries.map((e) => e.end)),
    activeSec,
    unscheduled: [...waiting].map((t) => t.id),
  }
}

/**
 * Ordning mellan moment som kan starta nu: brådskande först, därefter det som
 * inte kräver händer, därefter längst kritisk gren. Planens ordning avgör vid lika.
 */
export function compareReady(a: Task, b: Task, tail: Map<string, number>, index: Map<string, number>): number {
  return (
    b.priority - a.priority ||
    Number(needsHands(a)) - Number(needsHands(b)) ||
    Number(a.optional) - Number(b.optional) ||
    tail.get(b.id)! - tail.get(a.id)! ||
    index.get(a.id)! - index.get(b.id)!
  )
}

export interface PlanSummary {
  totalMin: number
  activeMin: number
  /** Total tid när moment med lång framförhållning redan är gjorda. Null om planen saknar sådana. */
  withoutAdvanceMin: number | null
}

export function summarizePlan(plan: Plan, ctx: DurationContext): PlanSummary {
  const dur = (t: Task) => taskDuration(t, ctx)
  const s = schedule(plan, dur)
  const advance = plan.tasks.filter((t) => t.advance)
  const rest = advance.length ? schedule(plan, dur, Object.fromEntries(advance.map((t) => [t.id, { status: 'done' as const }]))) : null
  return { totalMin: s.totalSec / 60, activeMin: s.activeSec / 60, withoutAdvanceMin: rest ? rest.totalSec / 60 : null }
}
