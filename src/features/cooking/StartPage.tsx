import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { run, useRecipe, useSettings } from '../../app/hooks'
import { unlockSound, useSession } from '../../app/SessionContext'
import { ask, Field, ServingsPicker, useNow } from '../../components/ui'
import { planUsable, validatePlan } from '../../domain/planning/graph'
import { schedule, taskDuration, type Tempo } from '../../domain/planning/schedule'
import { createSession } from '../../domain/planning/session'
import { formatMinutes, timeOfDay } from '../../domain/recipe/time'
import { recipeTime } from '../../domain/search/search'
import type { LibraryRecipe, Settings } from '../../storage/db'
import { startSession } from '../../storage/session'
import { TEMPO } from '../settings/SettingsPage'

export function StartPage() {
  const { id = '' } = useParams()
  const rec = useRecipe(id)
  const settings = useSettings()
  if (rec === undefined || !settings) return <div className="page narrow" aria-busy="true" />
  if (!rec) return <div className="page narrow"><h1>Receptet finns inte</h1></div>
  return <Start rec={rec} settings={settings} />
}

function Start({ rec, settings }: { rec: LibraryRecipe; settings: Settings }) {
  const r = rec.recipe
  const nav = useNavigate()
  const from = (useLocation().state as { servings?: number } | null)?.servings
  const { session } = useSession()
  const now = useNow(20_000)
  const [servings, setServings] = useState(from ?? (settings.servings || r.servings.base))
  const [tempo, setTempo] = useState<Tempo>(settings.tempo)
  const [serveAt, setServeAt] = useState('')
  const smart = planUsable(r)
  const time = recipeTime(r, servings, tempo)
  const first = useMemo(() => {
    if (!smart) return []
    const s = schedule(r.plan!, (t) => taskDuration(t, { servings, base: r.servings.base, tempo }))
    return s.entries.map((e) => ({ ...e, task: r.plan!.tasks.find((t) => t.id === e.taskId)! }))
  }, [r, servings, tempo, smart])
  const needMs = ((time.totalMin ?? 0) + (time.fromPlan ? (time.advanceMin ?? 0) : 0)) * 60_000

  let serve: { start: number; late: boolean } | null = null
  if (serveAt && needMs) {
    const [h, m] = serveAt.split(':').map(Number)
    const d = new Date(now)
    d.setHours(h, m, 0, 0)
    serve = { start: d.getTime() - needMs, late: d.getTime() - needMs < now - 60_000 }
  }

  async function begin(mode: 'smart' | 'steps') {
    unlockSound()
    if (session && !(await ask({
      title: 'Avsluta den pågående matlagningen?',
      body: <p>Du lagar {session.recipe.titleSv}. Dess timers och avbockade moment tas bort om du börjar på något nytt.</p>,
      confirm: 'Avsluta och börja på nytt', danger: true,
    }))) return
    if (await run(() => startSession(createSession(r, servings, tempo, Date.now(), mode)))) nav('/laga', { replace: true })
  }

  return (
    <div className="page narrow">
      <header className="stack tight">
        <p><Link to={`/recept/${r.id}`}>Till receptet</Link></p>
        <h1 className="wrap">Laga {r.titleSv.charAt(0).toLowerCase() + r.titleSv.slice(1)}</h1>
      </header>
      <ServingsPicker value={servings} base={r.servings.base} onChange={setServings} />
      {smart && (
        <div className="stack tight">
          <strong>Arbetstempo</strong>
          <div className="seg" role="group" aria-label="Arbetstempo">
            {(Object.keys(TEMPO) as Tempo[]).map((t) => <button key={t} aria-pressed={t === tempo} onClick={() => setTempo(t)}>{TEMPO[t]}</button>)}
          </div>
        </div>
      )}
      <dl className="facts">
        <div><dt>Total tid, uppskattad</dt><dd>{formatMinutes(time.totalMin)}</dd></div>
        {time.activeMin !== null && <div><dt>Varav aktiv</dt><dd>{formatMinutes(time.activeMin)}</dd></div>}
        {!!time.advanceMin && <div><dt>Framförhållning</dt><dd>{formatMinutes(time.advanceMin)}</dd></div>}
        {time.totalMin !== null && <div><dt>Klart om du börjar nu</dt><dd>cirka {timeOfDay(now + needMs)}</dd></div>}
      </dl>
      {time.totalMin !== null && (
        <div className="stack tight">
          <Field label="Vill du äta en viss tid? (valfritt)"><input className="input" type="time" value={serveAt} onChange={(e) => setServeAt(e.target.value)} style={{ maxWidth: 180 }} /></Field>
          {serve && <p className={`note ${serve.late ? 'warn' : ''}`} role="status">{serve.late ? `Det hinner du troligen inte. Börjar du nu är maten klar cirka ${timeOfDay(now + needMs)}.` : `Börja senast cirka ${timeOfDay(serve.start)}.`}</p>}
        </div>
      )}
      {!smart && (
        <p className="note">
          {!r.plan ? 'Receptet har ingen smart matlagningsplan. Det lagas steg för steg i receptets ordning.'
            : r.plan.needsReview ? 'Receptet har ändrats sedan planen gjordes. Det lagas steg för steg tills planen är kontrollerad.'
              : `Matlagningsplanen går inte att använda: ${validatePlan(r).errors[0]} Receptet lagas steg för steg.`}
        </p>
      )}
      <div className="stack tight">
        <button className="btn primary big block" onClick={() => begin(smart ? 'smart' : 'steps')}>{smart ? 'Börja med smart matlagning' : 'Börja laga'}</button>
        {smart && <button className="btn block" onClick={() => begin('steps')}>Börja steg för steg</button>}
      </div>
      {smart && (
        <details className="section">
          <summary>Så är arbetet planerat</summary>
          <ol className="timeline">
            {first.map((e) => <li key={e.taskId}><span className="num muted">{Math.round(e.start / 60)} min</span><span>{e.task.name}<span className="muted">, {formatMinutes((e.end - e.start) / 60)}{e.task.attention !== 'hands-on' && ', sköter sig självt'}</span></span></li>)}
          </ol>
          <p className="small muted">En rimlig arbetsordning, uppskattad av appen. Den räknas om efter hur du faktiskt lagar.</p>
        </details>
      )}
    </div>
  )
}
