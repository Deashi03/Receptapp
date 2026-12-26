import { ArrowLeft, Check, Lightbulb, LightbulbOff, Timer as TimerIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { run } from '../../app/hooks'
import { unlockSound, useSession } from '../../app/SessionContext'
import { RecipeImage } from '../../components/RecipeImage'
import { RichText } from '../../components/RichText'
import { ask, Field, Modal, NumberInput, toast, useNow } from '../../components/ui'
import {
  actOnTimer, addTaskTime, affectedBy, blockedReason, completeTask, cookingView, currentTask, durationOf, getTask, mainTimer, pauseTask, progress, reopenTask, setStepDone, setTaskDuration, skipTask, startCustomTimer, startDefinedTimer, startTask, taskStatus, toggleIngredient,
  type Session, type TaskStatus, type TimerAction,
} from '../../domain/planning/session'
import { timerView, type Timer } from '../../domain/planning/timers'
import { coverOf } from '../../domain/recipe/edit'
import type { Task, TimerDefinition } from '../../domain/recipe/schema'
import { formatClock, formatMinutes, timeOfDay } from '../../domain/recipe/time'
import { endSession } from '../../storage/session'
import { IngredientList, StepImages } from '../recipes/RecipePage'

type Act = (f: (s: Session, now: number) => Session) => void

export function CookingPage() {
  const { session, act } = useSession()
  if (session === undefined) return <div className="cook" aria-busy="true" />
  if (!session)
    return (
      <div className="page narrow">
        <h1>Ingen pågående matlagning</h1>
        <p>Välj ett recept och tryck på Börja laga.</p>
        <div><Link className="btn primary" to="/">Till recepten</Link></div>
      </div>
    )
  return <Cooking s={session} act={(f) => { unlockSound(); void act(f) }} />
}

/** Håller skärmen tänd när användaren bett om det. Webbläsaren släpper låset när appen göms. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const take = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((l) => { if (stopped) void l.release(); else lock = l }, () => {})
    }
    take()
    document.addEventListener('visibilitychange', take)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release()
    }
  }, [on])
}

function Cooking({ s, act }: { s: Session; act: Act }) {
  const now = useNow()
  const nav = useNavigate()
  const [tab, setTab] = useState<'cook' | 'ingredients'>('cook')
  const [timerOpen, setTimerOpen] = useState(false)
  useWakeLock(s.keepAwake)
  const smart = s.smart && s.mode === 'smart'
  const p = progress(s)
  const view = smart ? cookingView(s, now) : null

  async function finish(done: boolean) {
    if (!done && !(await ask({ title: 'Avsluta matlagningen?', body: <p>Avbockade moment och timers tas bort. Ingenting sparas om att du har lagat rätten.</p>, confirm: 'Avsluta', cancel: 'Fortsätt laga', danger: true }))) return
    if (await run(() => endSession(s.id))) nav(`/recept/${s.recipeId}`, { replace: true })
  }

  return (
    <div className="cook">
      <header className="stack tight">
        <div className="cook-head">
          <Link className="icon-btn" to={`/recept/${s.recipeId}`} aria-label="Lämna vyn, matlagningen fortsätter"><ArrowLeft size={24} /></Link>
          <h1 className="grow">{s.recipe.titleSv}</h1>
          <button className="icon-btn" onClick={() => setTimerOpen(true)} aria-label="Ny timer"><TimerIcon size={23} /></button>
          {'wakeLock' in navigator && (
            <button className="icon-btn" aria-pressed={s.keepAwake} aria-label="Håll skärmen tänd" onClick={() => { act((x) => ({ ...x, keepAwake: !x.keepAwake })); toast(s.keepAwake ? 'Skärmen får släckas igen.' : 'Skärmen hålls tänd när den här vyn är öppen.') }}>
              {s.keepAwake ? <Lightbulb size={23} /> : <LightbulbOff size={23} />}
            </button>
          )}
        </div>
        <div className="bar" role="progressbar" aria-label="Klara moment" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}><i style={{ width: `${(p.done / Math.max(1, p.total)) * 100}%` }} /></div>
        <p className="small muted num">
          {p.done} av {p.total} klara, {s.servings} portioner
          {view && !view.finished && `. Ungefär ${formatMinutes(view.remainingSec / 60)} kvar, klart cirka ${timeOfDay(now + view.remainingSec * 1000)}`}
        </p>
        <div className="seg" role="group" aria-label="Vy">
          {s.smart && <button aria-pressed={tab === 'cook' && smart} onClick={() => { setTab('cook'); act((x) => ({ ...x, mode: 'smart' })) }}>Smart</button>}
          <button aria-pressed={tab === 'cook' && !smart} onClick={() => { setTab('cook'); act((x) => ({ ...x, mode: 'steps' })) }}>Steg för steg</button>
          <button aria-pressed={tab === 'ingredients'} onClick={() => setTab('ingredients')}>Ingredienser</button>
        </div>
      </header>

      {tab === 'ingredients' ? (
        <div className="cook-grid">
          <IngredientList recipe={s.recipe} servings={s.servings} checked={s.ingredientChecks} onToggle={(id) => act((x, t) => toggleIngredient(x, id, t))} />
          <TimerList s={s} now={now} act={act} timers={s.timers} />
        </div>
      ) : view ? (
        <Smart s={s} now={now} act={act} view={view} onFinish={() => finish(true)} />
      ) : (
        <Steps s={s} now={now} act={act} onFinish={() => finish(true)} />
      )}
      <div><button className="btn quiet danger" onClick={() => finish(false)}>Avsluta matlagningen</button></div>
      {timerOpen && <NewTimer onClose={() => setTimerOpen(false)} onStart={(label, sec) => act((x, t) => startCustomTimer(x, label, sec, t))} />}
    </div>
  )
}

const canUseSelf = (t: Task) => t.attention !== 'hands-on'
const startLabel = (t: Task, st: TaskStatus) => (st === 'paused' ? 'Fortsätt' : canUseSelf(t) ? 'Starta timern' : 'Börja')

async function trySkip(s: Session, t: Task, act: Act) {
  const after = affectedBy(s, t.id)
  if (!t.optional) {
    const ok = await ask({
      title: `Hoppa över ”${t.name}”?`,
      body: <p>{after.length ? `Det här bygger på momentet: ${after.map((x) => x.name).join(', ')}. De räknas som möjliga att göra fastän det inte är utfört.` : 'Momentet räknas som överhoppat.'}</p>,
      confirm: 'Hoppa över', danger: true,
    })
    if (!ok) return
  }
  act((x, n) => skipTask(x, t.id, n))
}

async function undo(s: Session, t: Task, act: Act) {
  const later = affectedBy(s, t.id).filter((x) => ['completed', 'running', 'paused'].includes(s.tasks[x.id].status))
  if (later.length && !(await ask({ title: `Göra om ”${t.name}”?`, body: <p>{later.map((x) => x.name).join(', ')} är redan påbörjat eller klart och ligger kvar som det är. Moment du inte börjat med väntar igen.</p>, confirm: 'Gör om momentet' }))) return
  act((x, n) => reopenTask(x, t.id, n))
}

function Smart({ s, now, act, view, onFinish }: { s: Session; now: number; act: Act; view: ReturnType<typeof cookingView>; onFinish: () => void }) {
  const [edit, setEdit] = useState<Task | null>(null)
  const complete = (t: Task) => {
    act((x, n) => completeTask(x, t.id, n))
    toast(`${t.name}: klart.`, { label: 'Ångra', run: () => act((x, n) => reopenTask(x, t.id, n)) })
  }
  const start = (t: Task) => {
    const cur = currentTask(s)
    act((x, n) => startTask(x, t.id, n))
    if (cur && !canUseSelf(t)) toast(`”${cur.name}” är pausat och finns kvar i listan.`)
  }
  const t = view.now
  const st = t && taskStatus(s, t.id, now)
  const extra = s.timers.filter((x) => !x.main)
  const waiting = view.needsCheck.length > 0 || view.parallel.length > 0

  return (
    <div className="cook-grid">
      <div className="stack" style={{ gap: 22 }}>
        {view.needsCheck.map((x) => (
          <section key={x.id} className="tcard due" aria-label={`Kontrollera ${x.name}`}>
            <div className="row between"><h2>Kontrollera: {x.name}</h2><strong className="num">{over(mainTimer(s, x.id), now)}</strong></div>
            <p className="cook-text">{x.readyCondition ?? 'Se efter om momentet är klart.'}</p>
            <div className="row">
              <button className="btn primary" onClick={() => complete(x)}><Check size={20} aria-hidden />Ja, det är klart</button>
              <button className="btn" onClick={() => act((y, n) => addTaskTime(y, x.id, 120, n))}>2 min till</button>
              <button className="btn" onClick={() => act((y, n) => addTaskTime(y, x.id, 300, n))}>5 min till</button>
            </div>
          </section>
        ))}

        {view.finished ? (
          <section className="now">
            <h2>Allt är klart</h2>
            <p className="cook-text">Smaklig måltid!</p>
            <button className="btn primary big" onClick={onFinish}>Avsluta matlagningen</button>
          </section>
        ) : t && st ? (
          <section className="now" aria-label="Gör nu">
            <p className="muted"><strong>{st === 'running' ? 'Gör nu' : st === 'paused' ? 'Fortsätt med' : canUseSelf(t) ? 'Starta nu' : 'Gör nu'}</strong>, {formatMinutes(durationOf(s, t) / 60)}{t.durationEstimated && ' uppskattat'}{t.optional && ', valfritt'}</p>
            <h2>{t.name}</h2>
            <TaskImage s={s} t={t} />
            <RichText className="cook-text" text={t.instruction} recipe={s.recipe} servings={s.servings} />
            {t.resources.some((r) => r.temperatureC) && <p><strong>{t.resources.find((r) => r.temperatureC)!.temperatureC} °C</strong></p>}
            {t.readyCondition && <p className="done-when">Klart när: {t.readyCondition}</p>}
            {t.note && <p className="small muted">{t.note}</p>}
            <TimerButtons defs={t.timers} s={s} onStart={(d) => act((x, n) => startDefinedTimer(x, d, { taskId: t.id }, n))} />
            <div className="row">
              {st === 'running' ? (
                <button className="btn primary big grow" onClick={() => complete(t)}><Check size={22} aria-hidden />Klart</button>
              ) : (
                <>
                  <button className="btn primary big grow" onClick={() => start(t)}>{startLabel(t, st)}</button>
                  {!canUseSelf(t) && <button className="btn big" onClick={() => complete(t)}>Redan klart</button>}
                </>
              )}
            </div>
            <div className="row">
              {st === 'running' && <button className="btn quiet" onClick={() => act((x, n) => addTaskTime(x, t.id, 300, n))}>Jag behöver mer tid</button>}
              {st === 'running' && <button className="btn quiet" onClick={() => act((x, n) => pauseTask(x, t.id, n))}>Pausa</button>}
              <button className="btn quiet" onClick={() => setEdit(t)}>Ändra tid</button>
              <button className="btn quiet" onClick={() => trySkip(s, t, act)}>Hoppa över</button>
            </div>
          </section>
        ) : (
          <section className="now">
            <h2>{waiting ? 'Inget att göra just nu' : 'Vänta lite'}</h2>
            <p className="cook-text">{view.needsCheck.length ? 'Kontrollera det som ligger överst för att komma vidare.' : view.next[0]?.waitUntilSec ? `Nästa moment, ${view.next[0].task.name.toLowerCase()}, är bäst att börja med om ungefär ${formatMinutes(view.next[0].waitUntilSec / 60)}.` : 'Maten sköter sig själv en stund.'}</p>
          </section>
        )}

        {view.next.length > 0 && (
          <section>
            <h2>Förbered härnäst</h2>
            <ul className="list">
              {view.next.map(({ task: x, waitUntilSec }) => {
                const xs = taskStatus(s, x.id, now)
                return (
                  <li key={x.id} className="row nowrap">
                    <span className="grow"><strong>{x.name}</strong><br /><span className="small muted">{xs === 'paused' ? 'Pausat' : formatMinutes(durationOf(s, x) / 60)}{canUseSelf(x) && ', sköter sig självt'}{waitUntilSec !== null && `, helst om ${formatMinutes(waitUntilSec / 60)}`}</span></span>
                    <button className="btn" onClick={() => start(x)} aria-label={`${startLabel(x, xs)}: ${x.name}`}>{startLabel(x, xs)}</button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>

      <div className="stack" style={{ gap: 22 }}>
        {(view.parallel.length > 0 || extra.length > 0) && (
          <section className="stack tight">
            <h2>Pågår parallellt</h2>
            {view.parallel.map((x) => <TimerCard key={x.id} timer={mainTimer(s, x.id)!} now={now} act={act} task={x} onDone={() => complete(x)} />)}
            <TimerList s={s} now={now} act={act} timers={extra} bare />
          </section>
        )}
        {view.blocked.length > 0 && (
          <section>
            <h2>Senare</h2>
            <ul className="list">{view.blocked.slice(0, 4).map(({ task: x, reason }) => <li key={x.id}>{x.name}<br /><span className="small muted">{reason}</span></li>)}</ul>
          </section>
        )}
        <div className="folds">
          <Mise s={s} now={now} act={act} />
          <details>
            <summary>Hela arbetsplanen</summary>
            <div>
              <ol className="timeline">
                {s.recipe.plan!.tasks.filter((x) => ['completed', 'skipped'].includes(s.tasks[x.id].status)).map((x) => (
                  <li key={x.id} className="done"><span className="small">{s.tasks[x.id].status === 'skipped' ? 'Hoppat' : 'Klart'}</span><span className="row nowrap between"><span>{x.name}</span><button className="btn quiet small" onClick={() => undo(s, x, act)} aria-label={`Ångra ${x.name}`}>Ångra</button></span></li>
                ))}
                {view.schedule.entries.map((e) => {
                  const x = getTask(s, e.taskId)!
                  const xs = taskStatus(s, x.id, now)
                  return (
                    <li key={e.taskId}>
                      <span className="num muted">{xs === 'running' || xs === 'needsCheck' ? 'Nu' : timeOfDay(now + e.start * 1000)}</span>
                      <span className="row nowrap between"><span>{x.name}<br /><span className="small muted">{STATUS[xs]}, {formatMinutes(durationOf(s, x) / 60)}</span></span><button className="btn quiet small" onClick={() => setEdit(x)} aria-label={`Ändra tid för ${x.name}`}>Ändra</button></span>
                    </li>
                  )
                })}
              </ol>
              <p className="small muted">Klockslagen är uppskattade och flyttas när du blir klar tidigare eller senare. Timers som går ändras inte.</p>
            </div>
          </details>
        </div>
      </div>
      {edit && <EditDuration task={edit} minutes={durationOf(s, edit) / 60} onClose={() => setEdit(null)} onSave={(m) => act((x, n) => {
        const timer = mainTimer(x, edit.id)
        return timer ? addTaskTime(x, edit.id, m * 60 - durationOf(x, edit), n) : setTaskDuration(x, edit.id, m * 60, n)
      })} />}
    </div>
  )
}

const STATUS: Record<TaskStatus, string> = { blocked: 'Väntar', ready: 'Kan börja', running: 'Pågår', needsCheck: 'Kontrollera', paused: 'Pausat', completed: 'Klart', skipped: 'Överhoppat' }

function TaskImage({ s, t }: { s: Session; t: Task }) {
  const cover = coverOf(s.recipe)
  // Bara när momentet hör till ett enda steg vet vi att stegets bild passar.
  const img = t.stepIds.length === 1 ? s.recipe.images.find((i) => i.stepIds.includes(t.stepIds[0]) && i.id !== cover?.id) : undefined
  return img ? <RecipeImage recipeId={s.recipeId} image={img} /> : null
}

const over = (t: Timer | undefined, now: number) => (t ? `+${formatClock(timerView(t, now).overdueSec)}` : '')

function TimerCard({ timer: t, now, act, task, onDone }: { timer: Timer; now: number; act: Act; task?: Task; onDone?: () => void }) {
  const v = timerView(t, now)
  const due = v.phase === 'elapsed' || v.phase === 'acknowledged'
  const go = (a: TimerAction) => act((x, n) => (task && a.type === 'extend' ? addTaskTime(x, task.id, a.sec, n) : actOnTimer(x, t.id, a, n)))
  const every = task?.attention === 'monitor' && task.monitorIntervalSec
  return (
    <div className={`tcard ${due && v.phase !== 'acknowledged' ? 'due' : ''}`} role="group" aria-label={t.label}>
      <div className="row nowrap between">
        <strong className="wrap">{t.label}</strong>
        <span className="clock num" role="timer">{due ? `+${formatClock(v.overdueSec)}` : formatClock(v.remainingSec)}</span>
      </div>
      {v.phase === 'paused' && <p className="small">Pausad</p>}
      {due && <p>Timern har löpt ut. {t.readyCondition ? `Kontrollera: ${t.readyCondition}` : 'Kontrollera maten.'}</p>}
      {!due && every && <p className="small muted">Titta till det ungefär var {formatMinutes(every / 60)}.</p>}
      <div className="row">
        {onDone && <button className="btn" onClick={onDone}>Klart</button>}
        {v.phase === 'running' && <button className="btn" onClick={() => go({ type: 'pause' })}>Pausa</button>}
        {v.phase === 'paused' && <button className="btn" onClick={() => go({ type: 'resume' })}>Fortsätt</button>}
        <button className="btn" onClick={() => go({ type: 'extend', sec: 60 })} aria-label={`Lägg till 1 minut på ${t.label}`}>+1 min</button>
        {!due && <button className="btn" onClick={() => go({ type: 'extend', sec: -60 })} aria-label={`Ta bort 1 minut från ${t.label}`}>−1 min</button>}
        {v.phase === 'elapsed' && !t.main && <button className="btn" onClick={() => go({ type: 'acknowledge' })}>Jag har sett det</button>}
        {!t.main && <button className="btn quiet" onClick={() => go({ type: 'remove' })}>Ta bort</button>}
      </div>
    </div>
  )
}

function TimerList({ s, now, act, timers, bare }: { s: Session; now: number; act: Act; timers: Timer[]; bare?: boolean }) {
  if (!timers.length) return null
  const cards = timers.map((t) => {
    const task = t.main && t.taskId ? getTask(s, t.taskId) : undefined
    return <TimerCard key={t.id} timer={t} now={now} act={act} task={task} onDone={task && (() => act((x, n) => completeTask(x, task.id, n)))} />
  })
  return bare ? <>{cards}</> : <section className="stack tight"><h2>Timers</h2>{cards}</section>
}

function TimerButtons({ defs, s, onStart }: { defs: TimerDefinition[]; s: Session; onStart: (d: TimerDefinition) => void }) {
  const open = defs.filter((d) => !s.timers.some((t) => t.definitionId === d.id))
  return open.length ? <div className="row">{open.map((d) => <button key={d.id} className="btn" onClick={() => onStart(d)}><TimerIcon size={19} aria-hidden />{d.label}, {formatMinutes(d.durationSec / 60)}</button>)}</div> : null
}

const PREP = [
  ['before', 'Innan du börjar'],
  ['flexible', 'När som helst medan maten lagas'],
  ['timeCritical', 'Strax innan det ska användas'],
] as const

function Mise({ s, now, act }: { s: Session; now: number; act: Act }) {
  const tasks = s.recipe.plan!.tasks.filter((t) => t.prep)
  if (!tasks.length) return null
  const done = tasks.filter((t) => ['completed', 'skipped'].includes(s.tasks[t.id].status)).length
  return (
    <details>
      <summary>Förberedelser, {done} av {tasks.length} klara</summary>
      <div className="stack">
        {PREP.map(([k, label]) => {
          const xs = tasks.filter((t) => t.prep === k)
          return xs.length > 0 && (
            <div key={k}>
              <h3>{label}</h3>
              {xs.map((t) => {
                const st = taskStatus(s, t.id, now)
                const checked = st === 'completed' || st === 'skipped'
                return (
                  <label key={t.id} className="check">
                    <input type="checkbox" checked={checked} disabled={st === 'blocked'} onChange={() => (checked ? void undo(s, t, act) : act((x, n) => completeTask(x, t.id, n)))} />
                    <span>{t.name}{st === 'blocked' && <span className="small muted"><br />{blockedReason(s, t.id, now)}</span>}</span>
                  </label>
                )
              })}
            </div>
          )
        })}
      </div>
    </details>
  )
}

function Steps({ s, now, act, onFinish }: { s: Session; now: number; act: Act; onFinish: () => void }) {
  const steps = s.recipe.steps
  const i = Math.min(s.stepIndex, steps.length - 1)
  const step = steps[i]
  const go = (n: number) => act((x) => ({ ...x, stepIndex: Math.max(0, Math.min(steps.length - 1, n)) }))
  const done = !!s.stepsDone[step.id]
  const all = steps.every((x) => s.stepsDone[x.id])
  return (
    <div className="cook-grid">
      <section className="now" aria-label={`Steg ${i + 1}`}>
        <p className="muted"><strong>Steg {i + 1} av {steps.length}</strong>{done && ', klart'}</p>
        {step.title && <h2>{step.title}</h2>}
        <StepImages recipe={s.recipe} stepId={step.id} />
        <RichText className="cook-text" text={step.text} recipe={s.recipe} servings={s.servings} />
        {step.tip && <p className="muted preline">Tips: {step.tip}</p>}
        <TimerButtons defs={step.timers} s={s} onStart={(d) => act((x, n) => startDefinedTimer(x, d, { stepId: step.id }, n))} />
        {all ? (
          <button className="btn primary big" onClick={onFinish}>Allt är klart, avsluta</button>
        ) : (
          <button className="btn primary big" onClick={() => act((x, n) => ({ ...(done ? x : setStepDone(x, step.id, true, n)), stepIndex: Math.min(steps.length - 1, i + 1) }))}><Check size={22} aria-hidden />{done ? 'Nästa' : i === steps.length - 1 ? 'Klart' : 'Klart, nästa'}</button>
        )}
        <div className="row between">
          <button className="btn quiet" disabled={i === 0} onClick={() => go(i - 1)}>Föregående</button>
          <button className="btn quiet" disabled={i === steps.length - 1} onClick={() => go(i + 1)}>Titta på nästa</button>
        </div>
      </section>
      <div className="stack" style={{ gap: 22 }}>
        <TimerList s={s} now={now} act={act} timers={s.timers} />
        <section>
          <h2>Alla steg</h2>
          <ul className="list">
            {steps.map((x, n) => (
              <li key={x.id} className="row nowrap">
                <label className="check" style={{ padding: 0, minHeight: 0 }}><input type="checkbox" checked={!!s.stepsDone[x.id]} onChange={(e) => act((y, t) => setStepDone(y, x.id, e.target.checked, t))} /><span className="sr">Steg {n + 1} klart</span></label>
                <button className="btn quiet grow" style={{ justifyContent: 'start', textAlign: 'left' }} aria-current={n === i ? 'step' : undefined} onClick={() => go(n)}>{n + 1}. {x.title ?? 'Steg'}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function NewTimer({ onClose, onStart }: { onClose: () => void; onStart: (label: string, sec: number) => void }) {
  const [label, setLabel] = useState('')
  const [min, setMin] = useState<number | null>(10)
  const ok = min !== null && min > 0 && min <= 60 * 48
  return (
    <Modal title="Ny timer" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) { onStart(label.trim() || 'Timer', Math.round(min! * 60)); onClose() } }}>
        <Field label="Namn (valfritt)"><input className="input" value={label} maxLength={100} onChange={(e) => setLabel(e.target.value)} /></Field>
        <Field label="Minuter"><NumberInput value={min} onChange={setMin} /></Field>
        <button className="btn primary" disabled={!ok}>Starta</button>
      </form>
    </Modal>
  )
}

function EditDuration({ task, minutes, onSave, onClose }: { task: Task; minutes: number; onSave: (min: number) => void; onClose: () => void }) {
  const [min, setMin] = useState<number | null>(Math.round(minutes))
  const ok = min !== null && min > 0 && min <= 60 * 24 * 14
  return (
    <Modal title={`Tid för ”${task.name}”`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) { onSave(min!); onClose() } }}>
        <Field label="Minuter totalt"><NumberInput value={min} onChange={setMin} /></Field>
        {!task.durationEstimated && <p className="small muted">Tiden kommer från receptet{task.originalTimeText && ` (${task.originalTimeText})`}. Ändra den bara om du vet varför.</p>}
        <button className="btn primary" disabled={!ok}>Spara</button>
      </form>
    </Modal>
  )
}
