import { X } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCollections, useLibrary, useSettings } from '../../app/hooks'
import { Field } from '../../components/ui'
import { DIFFICULTY } from '../../domain/recipe/labels'
import { compareRecipes, indexCached, matches, NO_FILTERS, pantrySearch, type Filters, type Sort } from '../../domain/search/search'
import type { Recipe } from '../../domain/recipe/schema'
import { SORTS } from './LibraryPage'
import { RecipeCard } from './RecipeCard'

const TEXT = ['mainIngredient', 'cuisine', 'dishType', 'method', 'difficulty', 'collectionId'] as const
const NUMBERS = ['maxMinutes', 'maxPrice', 'minProtein', 'servings'] as const

// Filtren ligger i adressen, så att de finns kvar när man går till ett recept och tillbaka.
function read(p: URLSearchParams): Filters {
  const f = { ...NO_FILTERS, query: p.get('q') ?? '', favorite: p.has('favorite') } as Filters & Record<string, unknown>
  for (const k of TEXT) f[k] = p.get(k) as never
  for (const k of NUMBERS) f[k] = p.get(k) ? Number(p.get(k)) : null
  return f
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const lib = useLibrary()
  const collections = useCollections()
  const settings = useSettings()
  const pantry = params.get('lage') === 'hemma'
  const f = useMemo(() => read(params), [params])
  const deferred = useDeferredValue(f)
  const sort = (params.get('sort') as Sort) ?? 'title'
  const set = (k: string, v: string | null) =>
    setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p }, { replace: true })

  const servings = deferred.servings ?? (settings?.servings || null)
  const rows = useMemo(() => {
    if (!lib || !collections) return null
    return lib
      .map((rec) => ({ rec, ix: indexCached(rec, servings), addedAt: rec.addedAt }))
      .filter(({ rec, ix }) => matches(ix, deferred, { favorite: rec.favorite, collectionIds: collections.filter((c) => c.recipeIds.includes(rec.id)).map((c) => c.id) }))
      .sort((a, b) => compareRecipes(sort, a, b))
  }, [lib, collections, deferred, servings, sort])

  if (!lib || !collections || !settings || !rows) return <div className="page" aria-busy="true" />
  const tags = (get: (r: Recipe) => string[]) => [...new Set(lib.flatMap((r) => get(r.recipe)))].sort((a, b) => a.localeCompare(b, 'sv'))
  const active = [...TEXT, 'maxMinutes', 'maxPrice', 'minProtein', 'favorite'].filter((k) => params.get(k)).length
  const select = (k: string, label: string, options: [string, string][], any = 'Alla') =>
    (options.length > 0 || params.get(k)) && (
      <Field key={k} label={label}>
        <select className="input" value={params.get(k) ?? ''} onChange={(e) => set(k, e.target.value || null)}>
          <option value="">{any}</option>
          {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </Field>
    )
  const plain = (xs: string[]): [string, string][] => xs.map((x) => [x, x])
  const basis = servings ? `${servings} portioner` : 'receptens egna portionsantal'

  return (
    <div className="page">
      <h1>Sök</h1>
      <div className="seg" role="group" aria-label="Sökläge">
        <button aria-pressed={!pantry} onClick={() => set('lage', null)}>Recept</button>
        <button aria-pressed={pantry} onClick={() => set('lage', 'hemma')}>Vad har jag hemma?</button>
      </div>
      {pantry ? (
        <Pantry staples={settings.staples} />
      ) : (
        <>
          <Field label="Rätt, ingrediens eller kategori">
            <input className="input" type="search" enterKeyHint="search" value={f.query} onChange={(e) => set('q', e.target.value || null)} />
          </Field>
          <details className="panel" open={active > 0 || undefined} style={{ paddingBlock: 4 }}>
            <summary>Filter{active ? ` (${active} valda)` : ''}</summary>
            <div className="stack" style={{ paddingBlock: '6px 14px' }}>
              <div className="form-grid">
                {select('mainIngredient', 'Huvudråvara', plain(tags((r) => r.categories.mainIngredient)))}
                {select('cuisine', 'Kök', plain(tags((r) => r.categories.cuisine)))}
                {select('dishType', 'Typ av rätt', plain(tags((r) => r.categories.dishType)))}
                {select('method', 'Tillagning', plain(tags((r) => r.categories.method)))}
                {select('maxMinutes', 'Total tid', [15, 30, 45, 60, 90, 120].map((n) => [String(n), `Högst ${n} min`]), 'Alla tider')}
                {select('difficulty', 'Svårighetsgrad', Object.entries(DIFFICULTY).filter(([k]) => k !== 'unknown'))}
                {select('maxPrice', 'Pris per portion', [15, 25, 35, 50, 75, 100].map((n) => [String(n), `Högst ${n} kr`]), 'Alla priser')}
                {select('minProtein', 'Protein per portion', [15, 20, 30, 40, 50].map((n) => [String(n), `Minst ${n} g`]), 'Alla nivåer')}
                {select('servings', 'Räkna pris och protein för', [2, 4, 6, 8, 10].map((n) => [String(n), `${n} portioner`]), 'Standard')}
                {collections.length > 0 && select('collectionId', 'Samling', collections.map((c) => [c.id, c.name]))}
              </div>
              <label className="check"><input type="checkbox" checked={f.favorite} onChange={(e) => set('favorite', e.target.checked ? '1' : null)} /><span>Bara favoriter</span></label>
              {active > 0 && <div><button className="btn" onClick={() => setParams(f.query ? { q: f.query } : {}, { replace: true })}>Rensa filter</button></div>}
            </div>
          </details>
          <div className="row between">
            <p aria-live="polite">{rows.length} {rows.length === 1 ? 'recept' : 'recept'}</p>
            <label>
              <span className="sr">Sortera</span>
              <select className="input" value={sort} onChange={(e) => set('sort', e.target.value)}>
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {(f.maxPrice || f.minProtein || sort === 'price' || sort === 'protein') && (
            <p className="small muted">Pris och protein räknas för {basis}. Recept med ofullständiga uppgifter {f.maxPrice || f.minProtein ? 'visas inte' : 'ligger sist'}.</p>
          )}
          {rows.length ? (
            <ul className="cards">
              {rows.map(({ rec, ix }) => <RecipeCard key={rec.id} rec={rec} ix={ix} extra={(f.minProtein || sort === 'protein') && ix.protein !== null ? `${Math.round(ix.protein)} g protein` : undefined} />)}
            </ul>
          ) : (
            <p className="muted">{lib.length ? 'Inga recept matchar. Prova färre ord eller ta bort ett filter.' : 'Det finns inga recept att söka i än.'}</p>
          )}
        </>
      )}
    </div>
  )
}

function Pantry({ staples }: { staples: string[] }) {
  const lib = useLibrary()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState('')
  const have = useMemo(() => params.getAll('r'), [params])
  const update = (list: string[]) =>
    setParams((p) => { p.delete('r'); for (const x of list) p.append('r', x); return p }, { replace: true })
  const add = () => {
    const more = text.split(/[,\n]/).map((x) => x.trim()).filter(Boolean)
    update([...new Set([...have, ...more])])
    setText('')
  }
  const found = useMemo(() => (lib && have.length ? pantrySearch(lib.map((r) => r.recipe), have, staples) : []), [lib, have, staples])
  return (
    <div className="stack">
      <form className="row nowrap" style={{ alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); add() }}>
        <div className="grow"><Field label="Råvaror, gärna flera med komma emellan"><input className="input" value={text} onChange={(e) => setText(e.target.value)} /></Field></div>
        <button className="btn primary" disabled={!text.trim()}>Lägg till</button>
      </form>
      {have.length > 0 && (
        <ul className="row" aria-label="Valda råvaror">
          {have.map((h) => <li key={h}><button className="btn" onClick={() => update(have.filter((x) => x !== h))} aria-label={`Ta bort ${h}`}>{h}<X size={18} aria-hidden /></button></li>)}
        </ul>
      )}
      <p className="small muted">
        {staples.length ? `Räknas som hemma: ${staples.join(', ')}. ` : 'Inga basvaror räknas som hemma. '}
        <Link to="/installningar">Ändra basvaror</Link>
      </p>
      {have.length > 0 && found.length === 0 && <p className="muted">Inget recept använder de här råvarorna.</p>}
      <ul className="list">
        {found.map((m) => (
          <li key={m.recipe.id} className="stack tight">
            <h2 style={{ fontSize: '1.2rem' }}><Link to={`/recept/${m.recipe.id}`}>{m.recipe.titleSv}</Link></h2>
            {m.used.length > 0 && <p>Använder: {m.used.join(', ')}</p>}
            <p>{m.missing.length ? `Saknas: ${m.missing.join(', ')}` : 'Du har alla viktiga råvaror.'}</p>
            {m.missingMinor.length > 0 && <p className="small muted">Saknade småvaror: {m.missingMinor.join(', ')}</p>}
            {m.maybe.length > 0 && <p className="small muted">Kontrollera om det är samma sak: {m.maybe.map((x) => `${x.have} / ${x.ingredient.toLowerCase()}`).join(', ')}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
