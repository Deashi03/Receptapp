/**
 * Timers bygger på absolut sluttid (dueAt, Unix-tid i ms). Nedräkningen räknas alltid
 * fram ur klockan, aldrig ur antal intervall, så den stämmer även efter att appen varit stängd.
 */
export interface Timer {
  id: string
  label: string
  taskId: string | null
  stepId: string | null
  definitionId: string | null
  /** Momentets egen timer. Styr när momentet behöver kontrolleras. */
  main: boolean
  startedAt: number
  durationSec: number
  dueAt: number
  state: 'running' | 'paused' | 'acknowledged'
  /** Bara när timern är pausad. */
  remainingSec: number | null
  remindEverySec: number | null
  readyCondition: string | null
}

export interface TimerView {
  phase: 'running' | 'paused' | 'elapsed' | 'acknowledged'
  remainingSec: number
  overdueSec: number
}

let counter = 0
export const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function createTimer(
  now: number,
  durationSec: number,
  label: string,
  opts: Partial<Pick<Timer, 'taskId' | 'stepId' | 'definitionId' | 'main' | 'remindEverySec' | 'readyCondition'>> = {},
): Timer {
  return {
    id: newId(),
    label,
    taskId: null,
    stepId: null,
    definitionId: null,
    main: false,
    remindEverySec: null,
    readyCondition: null,
    ...opts,
    startedAt: now,
    durationSec,
    dueAt: now + durationSec * 1000,
    state: 'running',
    remainingSec: null,
  }
}

export function timerView(t: Timer, now: number): TimerView {
  if (t.state === 'paused') return { phase: 'paused', remainingSec: t.remainingSec ?? 0, overdueSec: 0 }
  const left = (t.dueAt - now) / 1000
  if (left > 0) return { phase: 'running', remainingSec: Math.ceil(left), overdueSec: 0 }
  return { phase: t.state === 'acknowledged' ? 'acknowledged' : 'elapsed', remainingSec: 0, overdueSec: Math.floor(-left) }
}

export function pauseTimer(t: Timer, now: number): Timer {
  const v = timerView(t, now)
  return v.phase === 'running' ? { ...t, state: 'paused', remainingSec: (t.dueAt - now) / 1000 } : t
}

export function resumeTimer(t: Timer, now: number): Timer {
  return t.state === 'paused' ? { ...t, state: 'running', dueAt: now + (t.remainingSec ?? 0) * 1000, remainingSec: null } : t
}

/** Förlänger eller kortar. En utgången timer räknar vidare från nu. */
export function extendTimer(t: Timer, sec: number, now: number): Timer {
  const durationSec = Math.max(0, t.durationSec + sec)
  if (t.state === 'paused') return { ...t, durationSec, remainingSec: Math.max(0, (t.remainingSec ?? 0) + sec) }
  const from = Math.max(now, t.dueAt)
  return { ...t, durationSec, state: 'running', dueAt: Math.max(now, from + sec * 1000) }
}

export const acknowledgeTimer = (t: Timer, now: number): Timer =>
  timerView(t, now).phase === 'elapsed' ? { ...t, state: 'acknowledged' } : t

/** Antal hela påminnelseintervall som passerat. Appen jämför med föregående avläsning. */
export const remindersPassed = (t: Timer, now: number): number =>
  t.remindEverySec && timerView(t, now).phase === 'running' ? Math.floor((now - t.startedAt) / 1000 / t.remindEverySec) : 0
