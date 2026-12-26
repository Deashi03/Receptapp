import { FileDown, FileUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { deliverOwn } from '../../app/download'
import { run, useRecipe } from '../../app/hooks'
import { applyDataUpdate } from '../../domain/recipe/edit'
import type { DataUpdate, ImageAnnotations } from '../../domain/recipe/schema'
import { validatePlan } from '../../domain/planning/graph'
import { storageMessage } from '../../storage/db'
import { previewImport, restoreExtras, runImport, type Candidate, type ConflictChoice, type ImportPreview, type ImportResult, type PackagePreview } from '../../storage/importPackage'
import { replaceContent } from '../../storage/library'
import { Proposals } from '../recipes/ImagesPage'

export function ImportPage() {
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function pick(f: File | undefined) {
    if (!f) return
    setBusy(true)
    setError('')
    setResult(null)
    setPreview(null)
    try {
      setPreview(await previewImport(f))
    } catch (e) {
      setError(storageMessage(e))
    }
    setBusy(false)
  }

  return (
    <div className="page narrow">
      <h1>Importera</h1>
      <div className="row">
        <label className="btn primary big">
          <FileUp size={22} aria-hidden />{busy ? 'Läser filen…' : 'Välj fil'}
          <input className="sr" type="file" accept=".zip,.json,application/zip,application/json" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
      <p className="muted">Receptpaket och säkerhetskopior är ZIP-filer. Recept utan bilder, prisuppdateringar och bildförslag kan vara JSON. Du får se innehållet innan något sparas.</p>
      {error && <div className="note bad" role="alert"><strong>Filen kunde inte läsas.</strong> <span className="wrap">{error}</span> Ditt bibliotek är oförändrat.</div>}
      {result && <Result r={result} />}
      {preview && (preview.type === 'package' || preview.type === 'backup') && <PackageView p={preview} onDone={(r) => { setResult(r); setPreview(null); window.scrollTo(0, 0) }} />}
      {preview?.type === 'data-update' && <UpdateView update={preview.update} onDone={() => setPreview(null)} />}
      {preview?.type === 'image-annotations' && <AnnotationView annotations={preview.annotations} onDone={() => setPreview(null)} />}
      <AiKit />
    </div>
  )
}

export function AiKit() {
  const file = (name: string, label: string) => (
    <li className="row nowrap between"><span>{label}</span><button className="btn quiet" onClick={() => run(() => deliverOwn(name))}>Hämta<span className="sr"> {label}</span></button></li>
  )
  return (
    <section className="stack section">
      <h2>Skapa recept med AI</h2>
      <p>Ge AI-paketet till Claude eller en annan AI tillsammans med ett foto, en PDF, en länk eller en text. Be om ett receptpaket och importera filen du får tillbaka.</p>
      <div><button className="btn" onClick={() => run(() => deliverOwn('receptapp-ai-paket.zip'))}><FileDown size={20} aria-hidden />Hämta AI-paketet</button></div>
      <details>
        <summary>Hämta filerna var för sig</summary>
        <ul className="list">
          {file('AI_IMPORT_INSTRUCTIONS.md', 'Instruktion till AI:n')}
          {file('recipe-package.schema.json', 'Schema för recept')}
          {file('manifest.schema.json', 'Schema för manifest')}
          {file('image-annotations.schema.json', 'Schema för bildförslag')}
          {file('data-update.schema.json', 'Schema för pris, näring och plan')}
          {file('exempelpaket.zip', 'Exempelpaket med två recept')}
        </ul>
      </details>
    </section>
  )
}

function Result({ r }: { r: ImportResult }) {
  const line = (label: string, xs: string[]) => xs.length > 0 && <li><strong>{label}:</strong> {xs.join(', ')}</li>
  return (
    <section className={`note stack tight ${r.failed.length ? 'warn' : ''}`} role="status">
      <h2>{r.added.length + r.updated.length ? 'Importen är klar' : 'Inget nytt importerades'}</h2>
      <ul>
        {line('Tillagda', r.added)}
        {line('Uppdaterade', r.updated)}
        {line('Behållna som de var', r.kept)}
        {r.failed.map((f) => <li key={f.title} className="wrap"><strong>Inte importerat, {f.title}:</strong> {f.reason}</li>)}
      </ul>
      <div><Link className="btn primary" to="/">Till recepten</Link></div>
    </section>
  )
}

const WHY = { id: 'Receptet finns redan', content: 'Samma innehåll finns redan', source: 'Ett recept från samma länk finns redan', title: 'Ett recept med samma namn finns redan' }

function PackageView({ p, onDone }: { p: PackagePreview; onDone: (r: ImportResult) => void }) {
  const ok = p.candidates.filter((c) => c.recipe)
  const bad = p.candidates.filter((c) => !c.recipe)
  // En nyare version av ett recept ersätter den gamla. Har du själv ändrat receptet får du välja.
  const [choices, setChoices] = useState(() => new Map<string, ConflictChoice | 'skip'>(ok.map((c) => [c.key, !c.duplicate ? 'copy' : p.type === 'package' && c.duplicate.newer && !c.duplicate.existing.edited ? 'update' : 'keep'])))
  const [opts, setOpts] = useState({ shopping: false, settings: false })
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: ConflictChoice | 'skip') => setChoices((m) => new Map(m).set(k, v))
  const picked = [...choices.values()]
  const replaced = picked.filter((v) => v === 'update' || v === 'updateOriginal').length
  const added = picked.filter((v) => v === 'copy').length
  const n = replaced + added
  const images = ok.reduce((s, c) => s + c.images.size, 0)
  const conflicts = ok.filter((c) => c.duplicate)
  const backup = p.type === 'backup'
  return (
    <section className="stack" aria-label="Förhandsgranskning">
      <h2>{backup ? 'Säkerhetskopia' : 'Receptpaket'}: {ok.length} recept, {images} bilder</h2>
      {p.warnings.map((w) => <p key={w} className="note warn wrap">{w}</p>)}
      {bad.map((c) => (
        <div key={c.key} className="note bad">
          <strong className="wrap">{c.title} kan inte importeras</strong>
          <ul>{c.errors.slice(0, 6).map((e) => <li key={e} className="wrap">{e}</li>)}</ul>
        </div>
      ))}
      {backup && conflicts.length > 1 && (
        <div className="row"><span>{conflicts.length} recept finns redan.</span>
          <button className="btn" onClick={() => setChoices(new Map(ok.map((c) => [c.key, c.duplicate ? 'keep' : 'copy'])))}>Behåll alla mina</button>
          <button className="btn" onClick={() => setChoices(new Map(ok.map((c) => [c.key, c.duplicate ? 'update' : 'copy'])))}>Ersätt alla med kopian</button>
        </div>
      )}
      <ul className="stack">
        {ok.map((c) => <CandidateView key={c.key} c={c} backup={backup} choice={choices.get(c.key)!} onChoice={(v) => set(c.key, v)} />)}
      </ul>
      {p.extras && (
        <div className="panel">
          <p>{p.extras.collections.length} samlingar följer med och slås ihop med dina.</p>
          <label className="check"><input type="checkbox" checked={opts.shopping} onChange={(e) => setOpts({ ...opts, shopping: e.target.checked })} /><span>Ersätt inköpslistan med kopians ({p.extras.shopping.length} rader)</span></label>
          <label className="check"><input type="checkbox" checked={opts.settings} onChange={(e) => setOpts({ ...opts, settings: e.target.checked })} /><span>Ersätt inställningarna med kopians</span></label>
        </div>
      )}
      {(ok.length > 0 || p.extras) && (
        <div>
          <button className="btn primary big" disabled={busy || (!n && !p.extras)} onClick={async () => {
            setBusy(true)
            await run(async () => {
              const r = await runImport(p, choices)
              await restoreExtras(p, r.ids, opts)
              onDone(r)
            })
            setBusy(false)
          }}>{busy ? 'Importerar…' : backup ? 'Återställ från kopian' : [added > 0 || !n ? `Importera ${added} recept` : '', replaced > 0 ? `${added ? 'ersätt' : 'Ersätt'} ${replaced} recept` : ''].filter(Boolean).join(' och ')}</button>
        </div>
      )}
    </section>
  )
}

function CandidateView({ c, backup, choice, onChoice }: { c: Candidate; backup: boolean; choice: ConflictChoice | 'skip'; onChoice: (v: ConflictChoice | 'skip') => void }) {
  const d = c.duplicate
  const options: [ConflictChoice | 'skip', string][] = !d
    ? []
    : d.kind !== 'id'
      ? [['keep', 'Behåll befintligt'], ['copy', 'Importera ändå, som eget recept']]
      : backup
        ? [['keep', 'Behåll mitt'], ['update', 'Ersätt med kopians version, med dess anteckningar och bilder'], ['copy', 'Importera som kopia']]
        : d.existing.edited
          ? [['keep', 'Behåll befintligt'], ['updateOriginal', 'Uppdatera bara originalet, behåll mina ändringar'], ['update', 'Uppdatera och ersätt mina ändringar i receptet'], ['copy', 'Importera som kopia']]
          : [['update', d.newer ? 'Ersätt med den nya versionen' : 'Ersätt med filens version'], ['keep', 'Behåll befintligt'], ['copy', 'Importera som kopia']]
  const r = c.recipe!
  return (
    <li className="panel stack tight">
      {d ? <h3 className="wrap">{c.title}</h3> : (
        <label className="check" style={{ padding: 0, minHeight: 0 }}><input type="checkbox" checked={choice !== 'skip'} onChange={(e) => onChoice(e.target.checked ? 'copy' : 'skip')} /><span><strong className="wrap">{c.title}</strong></span></label>
      )}
      <p className="small muted">{r.ingredientGroups.reduce((s, g) => s + g.ingredients.length, 0)} ingredienser, {r.steps.length} steg, {c.images.size} bilder</p>
      {d && (
        <fieldset>
          <legend className="small"><strong>{d.newer ? 'Ny version av ett recept du har' : WHY[d.kind]}{(d.kind !== 'id' || d.existing.recipe.titleSv !== c.title) && `: ${d.existing.recipe.titleSv}`}.</strong>{d.newer && d.existing.edited && ' Du har ändrat receptet själv. Välj vad som ska gälla.'}{d.kind === 'id' && !backup && ' Anteckningar, egna bilder, favorit och samlingar behålls vid uppdatering.'}</legend>
          {options.map(([v, label]) => <label key={v} className="check"><input type="radio" name={c.key} checked={choice === v} onChange={() => onChoice(v)} /><span>{label}</span></label>)}
        </fieldset>
      )}
      {c.warnings.length > 0 && (
        <details><summary className="small">{c.warnings.length} {c.warnings.length === 1 ? 'sak' : 'saker'} att känna till</summary><ul className="small" style={{ listStyle: 'disc', paddingLeft: 20 }}>{c.warnings.map((w) => <li key={w} className="wrap">{w}</li>)}</ul></details>
      )}
    </li>
  )
}

function UpdateView({ update, onDone }: { update: DataUpdate; onDone: () => void }) {
  const rec = useRecipe(update.recipeId)
  if (rec === undefined) return null
  if (!rec) return <p className="note bad" role="alert">Uppdateringen gäller ett recept som inte finns i biblioteket.</p>
  const p = applyDataUpdate(rec.recipe, update, new Date().toISOString())
  const planErrors = update.plan ? validatePlan(p.recipe).errors : []
  return (
    <section className="stack" aria-label="Förhandsgranskning">
      <h2>Uppdatering av {rec.recipe.titleSv}</h2>
      {p.warnings.map((w) => <p key={w} className="note warn">{w}</p>)}
      {planErrors.length > 0 && <div className="note bad"><strong>Den nya planen kan inte användas.</strong><ul>{planErrors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {p.applied.length > 0 ? <ul className="list">{p.applied.map((a) => <li key={a}>{a}</li>)}</ul> : <p>Filen innehåller inget som går att använda.</p>}
      {p.skipped.map((s) => <p key={s} className="small muted wrap">{s}</p>)}
      <p className="small muted">Ingredienser, steg, bilder och anteckningar ändras inte.</p>
      <div className="row">
        <button className="btn primary" disabled={!p.applied.length || planErrors.length > 0} onClick={async () => { if (await run(() => replaceContent(rec.id, p.recipe), 'Receptet är uppdaterat.')) onDone() }}>Uppdatera receptet</button>
        <button className="btn quiet" onClick={onDone}>Avbryt</button>
      </div>
    </section>
  )
}

function AnnotationView({ annotations, onDone }: { annotations: ImageAnnotations; onDone: () => void }) {
  const rec = useRecipe(annotations.recipeId)
  if (rec === undefined) return null
  if (!rec) return <p className="note bad" role="alert">Bildförslagen gäller ett recept som inte finns i biblioteket.</p>
  return <Proposals recipe={rec.recipe} annotations={annotations} onClose={onDone} />
}
