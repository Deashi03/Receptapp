import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ShoppingCart, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { run, useSettings } from '../../app/hooks'
import { ask, Field, Modal, NumberInput, toast } from '../../components/ui'
import { formatQuantity } from '../../domain/ingredients/scaling'
import { kr } from '../../domain/pricing/pricing'
import { DEPARTMENT } from '../../domain/recipe/labels'
import { DEPARTMENTS, UNITS, type Department, type Unit } from '../../domain/recipe/schema'
import { adjustLine, buildLines, manualEntry, type ShoppingEntry, type ShoppingLine } from '../../domain/shopping/shopping'
import { db } from '../../storage/db'
import { finishShopping, saveSettings, undoFinish } from '../../storage/library'
import { Reminders } from './Reminders'

export function ShoppingPage() {
  const entries = useLiveQuery(() => db.shopping.orderBy('id').toArray().then((x) => x.sort((a, b) => a.addedAt - b.addedAt)), [])
  const settings = useSettings()
  const lines = useMemo(() => (entries ? buildLines(entries) : null), [entries])
  if (!entries || !lines || !settings) return <div className="page narrow" aria-busy="true" />
  return settings.shoppingActive && lines.length > 0
    ? <Checklist lines={lines} />
    : <Planning entries={entries} lines={lines} reminders={settings.shoppingReminders} />
}

const Item = ({ line: l }: { line: ShoppingLine }) => (
  <span className="wrap">{l.name}{(l.text || l.note) && <span className="muted">, {l.text && <span className="num">{l.text}</span>}{l.text && l.note && ', '}{l.note}</span>}</span>
)

/** Hemma: fyll på, ändra och ta bort. */
function Planning({ entries, lines, reminders }: { entries: ShoppingEntry[]; lines: ShoppingLine[]; reminders: string[] }) {
  const [open, setOpen] = useState<ShoppingLine | null>(null)
  const [check, setCheck] = useState(false)
  const batches = [...new Map(entries.filter((e) => e.batchId).map((e) => [e.batchId!, e])).values()]
  const todo = lines.filter((l) => !l.checked)
  const done = lines.filter((l) => l.checked)
  const priced = todo.filter((l) => l.purchase)
  const cost = priced.reduce((s, l) => s + l.purchase!.purchaseCost, 0)
  const example = priced.some((l) => l.price?.status === 'example')
  const row = (l: ShoppingLine) => (
    <li key={l.id} className="row nowrap shop-row">
      <span className="grow"><Item line={l} /></span>
      <button className="btn quiet small" onClick={() => setOpen(l)} aria-label={`Ändra ${l.name}`}>Ändra</button>
      <button className="icon-btn" aria-label={`Ta bort ${l.name}`} onClick={async () => {
        if (await run(() => db.shopping.bulkDelete(l.entries.map((e) => e.id)))) toast(`${l.name} är borttaget.`, { label: 'Ångra', run: () => void run(() => db.shopping.bulkPut(l.entries)) })
      }}><X size={20} /></button>
    </li>
  )
  return (
    <div className="page narrow">
      <h1>Inköpslista</h1>
      <AddItem />
      {lines.length === 0 && <p className="muted">Listan är tom. Skriv in varor här, eller välj ”Lägg till i inköpslista” på ett recept.</p>}
      {DEPARTMENTS.map((d) => {
        const items = todo.filter((l) => l.department === d)
        return items.length > 0 && <section key={d}><h2>{DEPARTMENT[d]}</h2><ul className="ingredients">{items.map(row)}</ul></section>
      })}
      {done.length > 0 && (
        <section>
          <div className="row between"><h2>Avbockat</h2><button className="btn quiet" onClick={() => run(() => db.shopping.bulkDelete(done.flatMap((l) => l.entries.map((e) => e.id))), 'Avbockade varor är borttagna.')}>Ta bort avbockade</button></div>
          <ul className="ingredients">{done.map(row)}</ul>
        </section>
      )}
      {todo.length > 0 && (
        <p className="note small">
          {priced.length ? <><strong>Uppskattad inköpskostnad: {priced.length < todo.length && 'minst '}{kr(cost)}.</strong> Hela förpackningar, {priced.length} av {todo.length} varor har pris.{example && ' Exempelpriserna är påhittade.'} Butik: {[...new Set(priced.map((l) => l.price!.store ?? 'ej angiven'))].join(', ')}.</> : 'Inga varor på listan har prisuppgift.'}
        </p>
      )}
      {batches.length > 0 && (
        <section className="section">
          <h2>Recept på listan</h2>
          <ul className="list">
            {batches.map((b) => (
              <li key={b.batchId} className="row nowrap">
                <span className="grow"><Link to={`/recept/${b.recipeId}`}>{b.recipeTitle}</Link><span className="muted">, {b.servings} portioner</span></span>
                <button className="btn quiet danger" onClick={() => run(() => db.shopping.where('batchId').equals(b.batchId!).delete(), `${b.recipeTitle} är borttaget från listan.`)}>Ta bort</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lines.length > 0 && (
        <>
          <div>
            <button className="btn quiet danger" onClick={async () => { if (await ask({ title: 'Tömma inköpslistan?', body: <p>Alla varor tas bort, även egna.</p>, confirm: 'Töm listan', danger: true })) await run(() => db.shopping.clear()) }}>Töm listan</button>
          </div>
          <div className="savebar"><button className="btn primary big block" onClick={() => setCheck(true)}><ShoppingCart size={22} aria-hidden />Börja handla</button></div>
        </>
      )}
      {open && <EditLine line={open} onClose={() => setOpen(null)} />}
      {check && <Reminders items={reminders} onList={new Set(todo.map((l) => l.id.slice(2)))} onClose={() => setCheck(false)} />}
    </div>
  )
}

/** I butiken: stora rader att bocka av. */
function Checklist({ lines }: { lines: ShoppingLine[] }) {
  const todo = lines.filter((l) => !l.checked)
  const done = lines.filter((l) => l.checked)
  const toggle = (l: ShoppingLine) => run(() => db.shopping.bulkUpdate(l.entries.map((e) => ({ key: e.id, changes: { checked: !l.checked } }))))
  const row = (l: ShoppingLine) => (
    <li key={l.id}><label className="check"><input type="checkbox" checked={l.checked} onChange={() => toggle(l)} /><Item line={l} /></label></li>
  )
  async function finish() {
    let gone: ShoppingEntry[] = []
    if (await run(async () => { gone = await finishShopping() })) toast('Klart! Inköpslistan är tömd.', { label: 'Ångra', run: () => void run(() => undoFinish(gone)) })
  }
  return (
    <div className="page narrow shopping">
      <header className="stack tight">
        <div className="row between"><h1>Handla</h1><button className="btn" onClick={() => run(() => saveSettings({ shoppingActive: false }))}>Ändra listan</button></div>
        <p className="muted num" role="status">{done.length} av {lines.length} klara</p>
        <div className="bar" aria-hidden><i style={{ width: `${(done.length / lines.length) * 100}%` }} /></div>
      </header>
      {DEPARTMENTS.map((d) => {
        const items = todo.filter((l) => l.department === d)
        return items.length > 0 && <section key={d}><h2>{DEPARTMENT[d]}</h2><ul className="ingredients">{items.map(row)}</ul></section>
      })}
      {todo.length === 0 && (
        <div className="panel stack all-done">
          <h2>Allt är avbockat</h2>
          <p className="muted">När du trycker på Klar töms inköpslistan.</p>
          <button className="btn primary big block" onClick={finish}><Check size={22} aria-hidden />Klar</button>
        </div>
      )}
      {done.length > 0 && <section><h2>Avbockat</h2><ul className="ingredients">{done.map(row)}</ul></section>}
    </div>
  )
}

function UnitSelect({ value, onChange }: { value: Unit | ''; onChange: (u: Unit | '') => void }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value as Unit | '')}>
      <option value="">Ingen</option>
      {UNITS.map((u) => <option key={u}>{u}</option>)}
    </select>
  )
}

function AddItem() {
  const [name, setName] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [unit, setUnit] = useState<Unit | ''>('')
  const [dep, setDep] = useState<Department>('ovrigt')
  const [n, setN] = useState(0)
  const valid = name.trim() && !Number.isNaN(amount) && amount !== 0
  return (
    <form className="panel stack" onSubmit={(e) => {
      e.preventDefault()
      if (!valid) return
      void run(() => db.shopping.add(manualEntry(name.trim(), amount, amount === null ? null : unit || 'st', dep, Date.now()))).then((ok) => { if (ok) { setName(''); setAmount(null); setUnit(''); setN(n + 1) } })
    }}>
      <Field label="Lägg till en vara"><input className="input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></Field>
      {name && (
        <div className="form-grid">
          <Field label="Mängd (valfritt)"><NumberInput key={n} value={amount} onChange={setAmount} /></Field>
          <Field label="Enhet"><UnitSelect value={unit} onChange={setUnit} /></Field>
          <Field label="Avdelning"><select className="input" value={dep} onChange={(e) => setDep(e.target.value as Department)}>{DEPARTMENTS.map((d) => <option key={d} value={d}>{DEPARTMENT[d]}</option>)}</select></Field>
        </div>
      )}
      <div><button className="btn primary" disabled={!valid}>Lägg till</button></div>
    </form>
  )
}

function EditLine({ line, onClose }: { line: ShoppingLine; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(line.amount)
  const [unit, setUnit] = useState<Unit>(line.unit ?? 'st')
  const [error, setError] = useState('')
  const shown = (e: ShoppingLine['entries'][number]) => (e.amount !== null && e.unit ? `${e.amount < 0 ? '−' : ''}${formatQuantity(Math.abs(e.amount), null, e.unit)}${e.unit === 'st' ? ' st' : ''}` : (e.note ?? 'utan mängd'))
  return (
    <Modal title={line.name} onClose={onClose}>
      <ul className="list small">
        {line.entries.map((e) => (
          <li key={e.id}>{e.kind === 'recipe' ? `${e.recipeTitle}, ${e.servings} portioner` : e.kind === 'manual' ? 'Egen vara' : 'Egen justering'}{e.name !== line.name && ` (${e.name})`}: {shown(e)}</li>
        ))}
      </ul>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault()
        if (amount === null || !(amount > 0)) return setError('Ange en mängd större än noll, eller ta bort varan.')
        const { put, remove } = adjustLine(line, amount, unit, Date.now())
        void run(() => db.transaction('rw', db.shopping, async () => { await db.shopping.bulkDelete(remove); await db.shopping.bulkPut(put) })).then(onClose)
      }}>
        <div className="form-grid">
          <Field label="Total mängd"><NumberInput value={amount} onChange={setAmount} /></Field>
          <Field label="Enhet"><select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
        </div>
        {error && <p className="note bad" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary">Spara</button>
          <button type="button" className="btn quiet danger" onClick={() => run(() => db.shopping.bulkDelete(line.entries.map((x) => x.id))).then(onClose)}>Ta bort varan</button>
        </div>
      </form>
    </Modal>
  )
}
