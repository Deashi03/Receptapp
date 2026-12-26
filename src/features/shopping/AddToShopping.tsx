import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { run } from '../../app/hooks'
import { Modal, ServingsPicker, toast } from '../../components/ui'
import { DEPARTMENT } from '../../domain/recipe/labels'
import { allIngredients, DEPARTMENTS, type Recipe } from '../../domain/recipe/schema'
import { buildLines, entriesFromRecipe } from '../../domain/shopping/shopping'
import { db } from '../../storage/db'
import { addToShopping } from '../../storage/library'

/** Alla ingredienser är valda från början. Användaren tar bort det som redan finns hemma. */
export function AddToShopping({ recipe, servings: initial, onClose }: { recipe: Recipe; servings: number; onClose: () => void }) {
  const nav = useNavigate()
  const [servings, setServings] = useState(initial)
  const [home, setHome] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const lines = useMemo(() => buildLines(entriesFromRecipe(recipe, servings, Date.now())), [recipe, servings])
  const listed = useLiveQuery(() => db.shopping.toArray().then((x) => new Set(buildLines(x).filter((l) => !l.checked).map((l) => l.id))), [])
  const optional = new Set(allIngredients(recipe).filter((i) => i.optional).map((i) => i.name))
  const chosen = lines.filter((l) => !home.includes(l.id))

  async function add() {
    setBusy(true)
    const ok = await run(() => addToShopping(chosen.flatMap((l) => l.entries)))
    setBusy(false)
    if (!ok) return
    onClose()
    toast(`${chosen.length} ${chosen.length === 1 ? 'vara' : 'varor'} ligger i inköpslistan.`, { label: 'Visa listan', run: () => void nav('/inkop') })
  }

  return (
    <Modal title="Vad behöver du köpa?" onClose={onClose}>
      <p className="muted">Ta bort bocken för det du redan har hemma.</p>
      <ServingsPicker value={servings} base={recipe.servings.base} onChange={setServings} />
      <div>
        {DEPARTMENTS.filter((d) => lines.some((l) => l.department === d)).map((d) => (
          <section key={d} className="pick-group">
            <h3>{DEPARTMENT[d]}</h3>
            <ul className="picks">
              {lines.filter((l) => l.department === d).map((l) => (
                <li key={l.id}>
                  <label className="check">
                    <input type="checkbox" checked={!home.includes(l.id)} onChange={() => setHome((h) => (h.includes(l.id) ? h.filter((x) => x !== l.id) : [...h, l.id]))} />
                    <span className="wrap">
                      {l.name}
                      {(l.text || l.note) && <span className="muted num">, {[l.text, l.note].filter(Boolean).join(', ')}</span>}
                      {l.entries.every((e) => optional.has(e.name)) && <span className="muted">, valfritt</span>}
                      {listed?.has(l.id) && <span className="small muted"><br />Finns på listan. Mängden läggs ihop.</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="dialog-foot">
        <button className="btn primary big block" disabled={busy || !chosen.length} onClick={add}>
          {chosen.length ? `Lägg till ${chosen.length} ${chosen.length === 1 ? 'vara' : 'varor'} i listan` : 'Inget valt'}
        </button>
      </div>
    </Modal>
  )
}
