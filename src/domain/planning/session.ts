/**
 * En pågående matlagning. Rena funktioner: varje handling tar en session och
 * returnerar en ny. Lagringen sköts av storage/session.ts.
 */
import type { Recipe, Task, TimerDefinition } from '../recipe/schema'
import { criticalTails, dependents, planUsable } from './graph'
import { compareReady, needsHands, schedule, suggestedNotBefore, taskDuration, type Schedule, type TaskState, type Tempo } from './schedule'
import { acknowledgeTimer, createTimer, extendTimer, newId, pauseTimer, resumeTimer, timerView, type Timer } from './timers'

export const SESSION_VERSION = 1

export interface TaskRun {
  status: 'pending' | 'running' | 'paused' | 'completed' | 'skipped'
  startedAt: number | null
  /** Senaste start eller återupptagning. */
  resumedAt: number | null
  workedSec: number
  endedAt: number | null
  overrideSec: number | null
}

export interface Session {
  id: string
  schemaVersion: number
  recipeId: string
  /** Egen kopia: ändringar i biblioteket påverkar inte en pågående matlagning. */
  recipe: Recipe
  smart: boolean
  mode: 'smart' | 'steps'
  servings: number
  tempo: Tempo
  startedAt: number
  updatedAt: number
  tasks: Record<string, TaskRun>
  stepsDone: Record<string, number>
  ingredientChecks: string[]
  stepIndex: number
  timers: Timer[]
  /** Moment som användaren själv valt att se i "Gör nu". */
  focusTaskId: string | null
  keepAwake: boolean
}

export type TaskStatus = 'blocked' | 'ready' | 'running' | 'needsCheck' | 'paused' | 'completed' | 'skipped'

const freshRun = (): TaskRun => ({ status: 'pending', startedAt: null, resumedAt: null, workedSec: 0, endedAt: null, overrideSec: null })

export function createSession(recipe: Recipe, servings: number, tempo: Tempo, now: number, mode?: Session['mode']): Session {
  const smart = planUsable(recipe)
  return {
    id: newId(),
    schemaVersion: SESSION_VERSION,
    recipeId: recipe.id,
    recipe: structuredClone(recipe),
    smart,
    mode: smart ? (mode ?? 'smart') : 'steps',
    servings,
    tempo,
    startedAt: now,
    updatedAt: now,
    tasks: smart ? Object.fromEntries(recipe.plan!.tasks.map((t) => [t.id, freshRun()])) : {},
    stepsDone: {},
    ingredientChecks: [],
    stepIndex: 0,
    timers: [],
    focusTaskId: null,
    keepAwake: false,
  }
}

const tasksOf = (s: Session): Task[] => (s.smart ? s.recipe.plan!.tasks : [])
export const getTask = (s: Session, id: string): Task | undefined => tasksOf(s).find((t) => t.id === id)
const isDone = (r: TaskRun) => r.status === 'completed' || r.status === 'skipped'
const occupies = (r: TaskRun) => r.status === 'running' || r.status === 'paused'
export const mainTimer = (s: Session, taskId: string): Timer | undefined => s.timers.find((t) => t.taskId === taskId && t.main)

export const durationOf = (s: Session, t: Task): number =>
  s.tasks[t.id]?.overrideSec ?? taskDuration(t, { servings: s.servings, base: s.recipe.servings.base, tempo: s.tempo })

function busyResource(s: Session, t: Task): { name: string; by: string } | null {
  for (const need of t.resources) {
    const res = s.recipe.plan!.resources.find((r) => r.id === need.resourceId)!
    const users = tasksOf(s).filter((x) => x.id !== t.id && occupies(s.tasks[x.id]) && x.resources.some((r) => r.resourceId === need.resourceId))
    const used = users.reduce((n, x) => n + x.resources.find((r) => r.resourceId === need.resourceId)!.count, 0)
    if (used + need.count > res.count) return { name: res.name, by: users.map((u) => u.name).join(' och ') }
  }
  return null
}

export function taskStatus(s: Session, id: string, now: number): TaskStatus {
  const run = s.tasks[id]
  const t = getTask(s, id)!
  if (run.status === 'running') {
    const timer = mainTimer(s, id)
    const phase = timer && timerView(timer, now).phase
    return phase === 'elapsed' || phase === 'acknowledged' ? 'needsCheck' : 'running'
  }
  if (run.status !== 'pending') return run.status
  return t.dependencies.every((d) => isDone(s.tasks[d])) && !busyResource(s, t) ? 'ready' : 'blocked'
}

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} och ${names[names.length - 1]}`)

export function blockedReason(s: Session, id: string, now: number): string | null {
  const t = getTask(s, id)!
  const open = t.dependencies.filter((d) => !isDone(s.tasks[d]))
  if (open.length) {
    const checks = open.filter((d) => taskStatus(s, d, now) === 'needsCheck')
    if (checks.length === open.length) return `Väntar på att du kontrollerar: ${list(checks.map((d) => getTask(s, d)!.name))}`
    return `Väntar på: ${list(open.map((d) => getTask(s, d)!.name))}`
  }
  const busy = busyResource(s, t)
  return busy ? `${busy.name} används av ${busy.by}` : null
}

const touch = (s: Session, now: number, patch: Partial<Session>): Session => ({ ...s, ...patch, updatedAt: now })
const setRun = (s: Session, id: string, patch: Partial<TaskRun>): Session['tasks'] => ({ ...s.tasks, [id]: { ...s.tasks[id], ...patch } })

const worked = (r: TaskRun, now: number) => r.workedSec + (r.status === 'running' && r.resumedAt ? Math.max(0, (now - r.resumedAt) / 1000) : 0)

export const currentTask = (s: Session): Task | null =>
  tasksOf(s).find((t) => needsHands(t) && s.tasks[t.id].status === 'running') ?? null

export function pauseTask(s: Session, id: string, now: number): Session {
  const r = s.tasks[id]
  if (r.status !== 'running') return s
  return touch(s, now, { tasks: setRun(s, id, { status: 'paused', workedSec: worked(r, now), resumedAt: null }) })
}

/** Startar ett moment. Ett annat handmoment som pågår pausas, eftersom man har två händer. */
export function startTask(s: Session, id: string, now: number): Session {
  const t = getTask(s, id)
  if (!t) return s
  const status = taskStatus(s, id, now)
  if (status !== 'ready' && status !== 'paused') return s
  let next = s
  if (needsHands(t)) {
    const cur = currentTask(s)
    if (cur) next = pauseTask(next, cur.id, now)
  }
  const run = next.tasks[id]
  next = touch(next, now, {
    tasks: setRun(next, id, { status: 'running', startedAt: run.startedAt ?? now, resumedAt: now }),
    focusTaskId: null,
  })
  if (!needsHands(t) && !mainTimer(next, id))
    next = {
      ...next,
      timers: [
        ...next.timers,
        createTimer(now, durationOf(s, t), t.name, {
          taskId: id,
          main: true,
          readyCondition: t.readyCondition,
          remindEverySec: t.attention === 'monitor' ? t.monitorIntervalSec : null,
        }),
      ],
    }
  return next
}

function syncSteps(s: Session, taskId: string, now: number): Session {
  const stepsDone = { ...s.stepsDone }
  for (const stepId of getTask(s, taskId)!.stepIds) {
    const linked = tasksOf(s).filter((t) => t.stepIds.includes(stepId))
    if (linked.every((t) => isDone(s.tasks[t.id]))) stepsDone[stepId] ??= now
    else delete stepsDone[stepId]
  }
  return { ...s, stepsDone }
}

function finish(s: Session, id: string, status: 'completed' | 'skipped', now: number): Session {
  const r = s.tasks[id]
  if (isDone(r)) return s
  return touch(s, now, {
    tasks: setRun(s, id, { status, workedSec: worked(r, now), resumedAt: null, startedAt: r.startedAt, endedAt: now }),
    timers: s.timers.filter((t) => t.taskId !== id),
    focusTaskId: s.focusTaskId === id ? null : s.focusTaskId,
  })
}

export function completeTask(s: Session, id: string, now: number): Session {
  if (taskStatus(s, id, now) === 'blocked') return s
  return syncSteps(finish(s, id, 'completed', now), id, now)
}

export const skipTask = (s: Session, id: string, now: number): Session => syncSteps(finish(s, id, 'skipped', now), id, now)

/** Moment som påverkas om det här hoppas över eller öppnas igen. */
export const affectedBy = (s: Session, id: string): Task[] => dependents(s.recipe.plan!, id)

/** Ångrar. Redan utförda senare moment ligger kvar, eftersom de faktiskt är gjorda. */
export function reopenTask(s: Session, id: string, now: number): Session {
  const r = s.tasks[id]
  if (r.status === 'pending') return s
  return syncSteps(
    touch(s, now, { tasks: setRun(s, id, { ...freshRun(), overrideSec: r.overrideSec }), timers: s.timers.filter((t) => t.taskId !== id) }),
    id,
    now,
  )
}

/** "Jag behöver mer tid": flyttar kommande moment, aldrig andra timers. */
export function addTaskTime(s: Session, id: string, sec: number, now: number): Session {
  const t = getTask(s, id)!
  const timer = mainTimer(s, id)
  const base = Math.max(durationOf(s, t), needsHands(t) ? worked(s.tasks[id], now) : 0)
  return touch(s, now, {
    tasks: setRun(s, id, { overrideSec: Math.max(0, Math.round(base + sec)) }),
    timers: timer ? s.timers.map((x) => (x.id === timer.id ? extendTimer(x, sec, now) : x)) : s.timers,
  })
}

export const setTaskDuration = (s: Session, id: string, sec: number, now: number): Session =>
  touch(s, now, { tasks: setRun(s, id, { overrideSec: Math.max(0, Math.round(sec)) }) })

export function setStepDone(s: Session, stepId: string, done: boolean, now: number): Session {
  const stepsDone = { ...s.stepsDone }
  if (done) stepsDone[stepId] = now
  else delete stepsDone[stepId]
  let next = touch(s, now, { stepsDone, timers: done ? s.timers.filter((t) => t.stepId !== stepId) : s.timers })
  for (const t of tasksOf(s).filter((x) => x.stepIds.includes(stepId))) {
    const run = next.tasks[t.id]
    if (done && t.stepIds.every((x) => stepsDone[x])) next = finish(next, t.id, 'completed', now)
    else if (!done && run.status === 'completed') next = touch(next, now, { tasks: setRun(next, t.id, freshRun()) })
  }
  return { ...next, stepsDone }
}

export function toggleIngredient(s: Session, id: string, now: number): Session {
  const has = s.ingredientChecks.includes(id)
  return touch(s, now, { ingredientChecks: has ? s.ingredientChecks.filter((x) => x !== id) : [...s.ingredientChecks, id] })
}

export function startDefinedTimer(s: Session, def: TimerDefinition, owner: { taskId?: string; stepId?: string }, now: number): Session {
  const running = s.timers.some((t) => t.definitionId === def.id && t.taskId === (owner.taskId ?? null) && t.stepId === (owner.stepId ?? null))
  if (running) return s
  return touch(s, now, {
    timers: [
      ...s.timers,
      createTimer(now, def.durationSec, def.label, {
        definitionId: def.id,
        taskId: owner.taskId ?? null,
        stepId: owner.stepId ?? null,
        readyCondition: def.readyCondition,
        remindEverySec: def.remindEverySec,
      }),
    ],
  })
}

export const startCustomTimer = (s: Session, label: string, sec: number, now: number): Session =>
  touch(s, now, { timers: [...s.timers, createTimer(now, sec, label)] })

export type TimerAction = { type: 'pause' | 'resume' | 'acknowledge' | 'remove' } | { type: 'extend'; sec: number }

export function actOnTimer(s: Session, timerId: string, action: TimerAction, now: number): Session {
  if (action.type === 'remove') return touch(s, now, { timers: s.timers.filter((t) => t.id !== timerId || t.main) })
  return touch(s, now, {
    timers: s.timers.map((t) => {
      if (t.id !== timerId) return t
      if (action.type === 'pause') return pauseTimer(t, now)
      if (action.type === 'resume') return resumeTimer(t, now)
      if (action.type === 'extend') return extendTimer(t, action.sec, now)
      return acknowledgeTimer(t, now)
    }),
  })
}

function scheduleStates(s: Session, now: number): Record<string, TaskState> {
  return Object.fromEntries(
    tasksOf(s).map((t): [string, TaskState] => {
      const r = s.tasks[t.id]
      if (isDone(r)) return [t.id, { status: 'done' }]
      if (r.status === 'pending') return [t.id, { status: 'pending' }]
      const timer = mainTimer(s, t.id)
      const left = timer ? timerView(timer, now).remainingSec : durationOf(s, t) - worked(r, now)
      return [t.id, { status: r.status as 'running' | 'paused', remainingSec: Math.max(30, Math.round(left)) }]
    }),
  )
}

export interface CookingView {
  schedule: Schedule
  remainingSec: number
  done: number
  total: number
  /** Handmomentet som pågår, annars det bästa förslaget. */
  now: Task | null
  needsCheck: Task[]
  parallel: Task[]
  next: { task: Task; waitUntilSec: number | null }[]
  blocked: { task: Task; reason: string }[]
  finished: boolean
}

/** Räknar om hela planen från verkligt läge. Timers och utförda moment ändras aldrig här. */
export function cookingView(s: Session, now: number): CookingView {
  const plan = s.recipe.plan!
  const tasks = tasksOf(s)
  const dur = (t: Task) => durationOf(s, t)
  const states = scheduleStates(s, now)
  const sched = schedule(plan, dur, states)
  const status = new Map(tasks.map((t) => [t.id, taskStatus(s, t.id, now)]))
  const tail = criticalTails(tasks, dur)
  const index = new Map(tasks.map((t, i) => [t.id, i]))
  const known = new Map<string, number>()
  for (const t of tasks) {
    const st = states[t.id]
    if (st.status === 'done') known.set(t.id, 0)
    else if (st.status === 'running') known.set(t.id, st.remainingSec)
  }
  const ready = tasks
    .filter((t) => status.get(t.id) === 'ready' || status.get(t.id) === 'paused')
    .map((task) => ({
      task,
      waitUntilSec: status.get(task.id) === 'paused' ? null : suggestedNotBefore(plan, task, dur, known, 0),
    }))
    .sort((a, b) => (a.waitUntilSec ?? 0) - (b.waitUntilSec ?? 0) || compareReady(a.task, b.task, tail, index))
  const current = currentTask(s)
  const focused = ready.find((r) => r.task.id === s.focusTaskId)
  const suggestion = focused ?? ready.find((r) => r.waitUntilSec === null)
  const nowTask = current ?? suggestion?.task ?? null
  const done = tasks.filter((t) => isDone(s.tasks[t.id])).length
  return {
    schedule: sched,
    remainingSec: sched.totalSec,
    done,
    total: tasks.length,
    now: nowTask,
    needsCheck: tasks.filter((t) => status.get(t.id) === 'needsCheck'),
    parallel: tasks.filter((t) => status.get(t.id) === 'running' && !needsHands(t)),
    next: ready.filter((r) => r.task.id !== nowTask?.id),
    blocked: sched.entries
      .map((e) => getTask(s, e.taskId)!)
      .filter((t) => status.get(t.id) === 'blocked')
      .map((task) => ({ task, reason: blockedReason(s, task.id, now) ?? '' })),
    finished: done === tasks.length,
  }
}

export function progress(s: Session): { done: number; total: number } {
  if (s.mode === 'smart') {
    const t = tasksOf(s)
    return { done: t.filter((x) => isDone(s.tasks[x.id])).length, total: t.length }
  }
  return { done: s.recipe.steps.filter((x) => s.stepsDone[x.id]).length, total: s.recipe.steps.length }
}
