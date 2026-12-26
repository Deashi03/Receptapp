import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { run } from '../../app/hooks'
import { Modal } from '../../components/ui'
import { manualEntry, mergeKey } from '../../domain/shopping/shopping'
import { db } from '../../storage/db'
import { saveSettings } from '../../storage/library'

/** Sista kollen före handlingen: varor som är lätta att glömma. Listan sparas till nästa gång. */
export function Reminders({ items, onList, onClose }: { items: string[]; onList: Set<string>; onClose: () => void }) {
  const [buy, setBuy] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const key = (x: string) => mergeKey(x, null)
  const has = (x: string) => onList.has(key(x))
  const save = (next: string[]) => run(() => saveSettings({ shoppingReminders: next }))

  async function add() {
    const x = name.trim()
    if (!x) return
    if (!items.some((i) => key(i) === key(x)) && !(await save([...items, x]))) return
    if (!has(x)) setBuy((b) => [...b.filter((i) => key(i) !== key(x)), items.find((i) => key(i) === key(x)) ?? x])
    setName('')
  }
  async function start() {
    const now = Date.now()
    const extra = items.filter((x) => buy.includes(x) && !has(x)).map((x) => manualEntry(x, null, null, 'ovrigt', now))
    const ok = await run(() => db.transaction('rw', db.shopping, db.settings, async () => {
      await db.shopping.bulkAdd(extra)
      await saveSettings({ shoppingActive: true })
    }))
    if (ok) onClose()
  }

  return (
    <Modal title="Har du det här?" onClose={onClose}>
      <div className="row nowrap between">
        <p className="muted grow">{editing ? 'Listan visas varje gång du ska handla.' : 'Tryck på det som saknas hemma, så följer det med på listan.'}</p>
        <button className="btn quiet" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Färdig' : 'Redigera'}</button>
      </div>
      {items.length === 0 && <p className="note">Lägg till sådant du brukar glömma, till exempel toalettpapper.</p>}
      {editing ? (
        <ul className="list">
          {items.map((x) => (
            <li key={x} className="row nowrap" style={{ paddingBlock: 2 }}>
              <span className="grow wrap">{x}</span>
              <button className="icon-btn" aria-label={`Ta bort ${x}`} onClick={() => save(items.filter((i) => i !== x))}><Trash2 size={20} /></button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="chips">
          {items.map((x) => (
            <li key={x}>
              <button className="chip" disabled={has(x)} aria-pressed={has(x) || buy.includes(x)} onClick={() => setBuy((b) => (b.includes(x) ? b.filter((i) => i !== x) : [...b, x]))}>
                {x}{has(x) && <span className="small"> på listan</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="row nowrap" style={{ alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); void add() }}>
        <label className="field grow"><span>Lägg till en vara att komma ihåg</span><input className="input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn" disabled={!name.trim()} aria-label="Lägg till varan"><Plus size={20} /></button>
      </form>
      <div className="dialog-foot">
        <button className="btn primary big block" onClick={start}>{buy.length ? `Lägg till ${buy.length} och börja handla` : 'Jag har allt, börja handla'}</button>
      </div>
    </Modal>
  )
}
