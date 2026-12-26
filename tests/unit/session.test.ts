import { describe, expect, it } from 'vitest'
import {
  actOnTimer, addTaskTime, blockedReason, completeTask, cookingView, createSession, currentTask, mainTimer, progress, reopenTask, setStepDone, skipTask, startTask, taskStatus,
} from '../../src/domain/planning/session'
import { createTimer, extendTimer, pauseTimer, remindersPassed, resumeTimer, timerView } from '../../src/domain/planning/timers'
import { chicken, porridge } from '../helpers'

const T0 = Date.UTC(2026, 11, 26, 17, 0, 0)
const min = (n: number) => T0 + n * 60_000
const start = () => createSession(chicken(), 4, 'normal', T0)
/** Riset står på spisen från minut 3. */
const withRice = () => {
  let s = startTask(start(), 'ris-start', T0)
  s = completeTask(s, 'ris-start', min(3))
  return startTask(s, 'ris-kok', min(3))
}

describe('timers', () => {
  it('visar övertid efter frånvaro utan att räkna ticks', () => {
    const t = createTimer(T0, 20 * 60, 'Ris')
    expect(timerView(t, min(5))).toMatchObject({ phase: 'running', remainingSec: 900 })
    expect(timerView(t, min(23))).toEqual({ phase: 'elapsed', remainingSec: 0, overdueSec: 180 })
  })
  it('sparar återstående tid vid paus', () => {
    const p = pauseTimer(createTimer(T0, 600, 'x'), min(4))
    expect(timerView(p, min(60))).toMatchObject({ phase: 'paused', remainingSec: 360 })
    expect(timerView(resumeTimer(p, min(60)), min(61))).toMatchObject({ phase: 'running', remainingSec: 300 })
  })
  it('förlänger från nu när tiden redan gått ut', () => {
    expect(timerView(extendTimer(createTimer(T0, 60, 'x'), 120, min(5)), min(5)).remainingSec).toBe(120)
    expect(timerView(extendTimer(createTimer(T0, 600, 'x'), 120, min(5)), min(5)).remainingSec).toBe(420)
  })
  it('påminner bara medan timern går', () => {
    const t = createTimer(T0, 600, 'x', { remindEverySec: 120 })
    expect(remindersPassed(t, min(5))).toBe(2)
    expect(remindersPassed(t, min(30))).toBe(0)
  })
})

describe('session', () => {
  it('föreslår riset först', () => {
    expect(cookingView(start(), T0).now?.id).toBe('ris-start')
  })
  it('visar riset parallellt medan man skär', () => {
    const s = withRice()
    const v = cookingView(s, min(3))
    expect(v.parallel.map((t) => t.id)).toEqual(['ris-kok'])
    expect(v.now?.prep).toBe('flexible')
    expect(v.next.length).toBeGreaterThan(0)
  })
  it('gör inte ett utgånget moment färdigt av sig självt', () => {
    const s = withRice()
    expect(taskStatus(s, 'ris-kok', min(25))).toBe('needsCheck')
    expect(taskStatus(s, 'ris-kontroll', min(25))).toBe('blocked')
    expect(blockedReason(s, 'ris-kontroll', min(25))).toContain('kontrollerar')
    const done = completeTask(s, 'ris-kok', min(25))
    expect(taskStatus(done, 'ris-kontroll', min(25))).toBe('ready')
    expect(done.timers).toEqual([])
  })
  it('pausar det andra handmomentet i stället för att köra två', () => {
    let s = startTask(withRice(), 'skar-gront', min(3))
    s = startTask(s, 'skar-kyckling', min(5))
    expect(currentTask(s)?.id).toBe('skar-kyckling')
    expect(s.tasks['skar-gront']).toMatchObject({ status: 'paused', workedSec: 120 })
  })
  it('mer tid flyttar senare moment men aldrig risets timer', () => {
    const s = startTask(withRice(), 'skar-gront', min(3))
    const due = mainTimer(s, 'ris-kok')!.dueAt
    const before = cookingView(s, min(3))
    const after = addTaskTime(s, 'skar-gront', 20 * 60, min(3))
    expect(cookingView(after, min(3)).remainingSec).toBeGreaterThan(before.remainingSec)
    expect(mainTimer(after, 'ris-kok')!.dueAt).toBe(due)
    const pos = (v: ReturnType<typeof cookingView>, id: string) => v.schedule.entries.find((e) => e.taskId === id)!.start
    expect(pos(cookingView(after, min(3)), 'stek')).toBeGreaterThan(pos(before, 'stek'))
  })
  it('servering väntar på både ris och kyckling', () => {
    let s = withRice()
    for (const id of ['skar-gront', 'skar-kyckling', 'blanda-sas', 'stek']) s = completeTask(startTask(s, id, min(10)), id, min(12))
    s = startTask(s, 'sjud', min(12))
    s = completeTask(s, 'sjud', min(17))
    expect(taskStatus(s, 'servera', min(30))).toBe('blocked')
    s = completeTask(s, 'ris-kok', min(30))
    s = completeTask(s, 'ris-kontroll', min(31))
    expect(taskStatus(s, 'servera', min(31))).toBe('ready')
    s = completeTask(s, 'servera', min(32))
    expect(cookingView(s, min(32)).finished).toBe(true)
  })
  it('går inte att starta eller slutföra blockerade moment', () => {
    const s = start()
    expect(startTask(s, 'stek', T0)).toBe(s)
    expect(completeTask(s, 'stek', T0)).toBe(s)
  })
  it('hoppa över och ångra', () => {
    let s = skipTask(start(), 'blanda-sas', T0)
    expect(s.tasks['blanda-sas'].status).toBe('skipped')
    s = reopenTask(s, 'blanda-sas', T0)
    expect(taskStatus(s, 'blanda-sas', T0)).toBe('ready')
  })
  it('synkar smart läge och steg för steg', () => {
    let s = completeTask(start(), 'blanda-sas', T0)
    expect(s.stepsDone['steg-sas']).toBe(T0)
    s = setStepDone(s, 'steg-skar', true, T0)
    expect(s.tasks['skar-gront'].status).toBe('completed')
    s = setStepDone(s, 'steg-skar', false, T0)
    expect(s.tasks['skar-gront'].status).toBe('pending')
  })
  it('timers påverkar inte varandra', () => {
    let s = withRice()
    const rice = s.timers[0]
    s = { ...s, timers: [...s.timers, createTimer(min(3), 300, 'Egen')] }
    s = actOnTimer(s, s.timers[1].id, { type: 'pause' }, min(4))
    s = actOnTimer(s, s.timers[1].id, { type: 'extend', sec: 60 }, min(4))
    expect(s.timers[0]).toEqual(rice)
    expect(timerView(s.timers[1], min(9))).toMatchObject({ phase: 'paused', remainingSec: 300 })
  })
  it('recept utan plan lagas steg för steg', () => {
    const s = createSession(porridge(), 2, 'normal', T0)
    expect(s).toMatchObject({ smart: false, mode: 'steps' })
    expect(progress(setStepDone(s, 'koka', true, T0))).toEqual({ done: 1, total: 1 })
  })
  it('är en ögonblicksbild av receptet', () => {
    const r = chicken()
    const s = createSession(r, 4, 'normal', T0)
    r.titleSv = 'Ändrad'
    expect(s.recipe.titleSv).toBe('Ingefärskyckling med ris')
  })
})
