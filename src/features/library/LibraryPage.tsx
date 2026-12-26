import { Plus, Settings as Cog } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useLibrary, useSettings } from '../../app/hooks'
import { compareRecipes, indexCached, type Sort } from '../../domain/search/search'
import { saveSettings } from '../../storage/library'
import { installExamples } from '../import-export/examples'
import { RecipeCard } from './RecipeCard'

export const SORTS: Record<Sort, string> = {
  title: 'A till Ö',
  added: 'Senast tillagda',
  time: 'Kortast tid',
  price: 'Lägst pris per portion',
  protein: 'Mest protein per portion',
}

export function LibraryPage() {
  const lib = useLibrary()
  const settings = useSettings()
  const [onlyFav, setOnlyFav] = useState(false)
  const servings = settings?.servings || null
  const rows = useMemo(
    () =>
      lib && settings
        ? lib
            .filter((r) => !onlyFav || r.favorite)
            .map((rec) => ({ rec, ix: indexCached(rec, servings), addedAt: rec.addedAt }))
            .sort((a, b) => compareRecipes(settings.sort, a, b))
        : null,
    [lib, settings, onlyFav, servings],
  )
  if (!rows || !settings || !lib) return <div className="page" aria-busy="true" />
  return (
    <div className="page">
      <header className="row between nowrap">
        <h1>Recept</h1>
        <div className="row nowrap">
          <Link className="btn primary" to="/importera"><Plus size={20} aria-hidden />Importera</Link>
          <Link className="icon-btn" to="/installningar" aria-label="Inställningar"><Cog size={24} /></Link>
        </div>
      </header>
      {lib.length === 0 ? (
        <Empty />
      ) : (
        <>
          <div className="row between nowrap">
            <div className="seg" role="group" aria-label="Visa">
              <button aria-pressed={!onlyFav} onClick={() => setOnlyFav(false)}>Alla</button>
              <button aria-pressed={onlyFav} onClick={() => setOnlyFav(true)}>Favoriter</button>
            </div>
            <label style={{ minWidth: 0 }}>
              <span className="sr">Sortera</span>
              <select className="input" value={settings.sort} onChange={(e) => void saveSettings({ sort: e.target.value as Sort })}>
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {rows.length ? (
            <ul className="cards">{rows.map(({ rec, ix }) => <RecipeCard key={rec.id} rec={rec} ix={ix} extra={settings.sort === 'protein' && ix.protein !== null ? `${Math.round(ix.protein)} g protein` : undefined} />)}</ul>
          ) : (
            <p className="muted">Du har inga favoriter än. Tryck på bokmärket på ett recept för att spara det här.</p>
          )}
        </>
      )}
    </div>
  )
}

function Empty() {
  const [busy, setBusy] = useState(false)
  return (
    <section className="stack" style={{ maxWidth: '60ch' }}>
      <h2>Din kokbok är tom</h2>
      <ol className="stack">
        <li><strong>1. Hämta AI-paketet.</strong> Det innehåller instruktionen som lär Claude eller en annan AI receptformatet.</li>
        <li><strong>2. Ge det till AI:n</strong> tillsammans med ett foto, en PDF, en länk eller en text. Du får tillbaka ett receptpaket.</li>
        <li><strong>3. Importera paketet här.</strong> Recepten sparas bara på den här enheten.</li>
      </ol>
      <div className="row">
        <Link className="btn primary" to="/importera">Kom igång med import</Link>
        <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await installExamples(); setBusy(false) }}>Prova med två exempelrecept</button>
      </div>
    </section>
  )
}
