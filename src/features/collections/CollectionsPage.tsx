import { ArrowDown, ArrowUp, Bookmark } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { run, useCollections, useLibrary, useSettings } from '../../app/hooks'
import { ask, Field, Modal } from '../../components/ui'
import { indexCached } from '../../domain/search/search'
import { db } from '../../storage/db'
import { createCollection, moveCollection, toggleInCollection } from '../../storage/library'
import { RecipeCard } from '../library/RecipeCard'

const count = (n: number) => `${n} recept`

export function CollectionsPage() {
  const collections = useCollections()
  const lib = useLibrary()
  const [name, setName] = useState('')
  if (!collections || !lib) return <div className="page narrow" aria-busy="true" />
  return (
    <div className="page narrow">
      <h1>Samlingar</h1>
      <form className="row nowrap" style={{ alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); if (name.trim()) void run(async () => { await createCollection(name); setName('') }) }}>
        <div className="grow"><Field label="Ny samling"><input className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field></div>
        <button className="btn primary" disabled={!name.trim()}>Skapa</button>
      </form>
      <ul className="list">
        <li className="row nowrap">
          <Link className="grow" to="/samlingar/favoriter"><strong><Bookmark size={18} aria-hidden style={{ verticalAlign: '-3px' }} /> Favoriter</strong></Link>
          <span className="muted">{count(lib.filter((r) => r.favorite).length)}</span>
        </li>
        {collections.map((c, i) => (
          <li className="row nowrap" key={c.id}>
            <Link className="grow wrap" to={`/samlingar/${c.id}`}><strong>{c.name}</strong></Link>
            <span className="muted small">{count(c.recipeIds.length)}</span>
            <span className="row nowrap" style={{ gap: 0 }}>
              <button className="icon-btn" aria-label={`Flytta upp ${c.name}`} disabled={i === 0} onClick={() => run(() => moveCollection(c.id, -1))}><ArrowUp size={20} /></button>
              <button className="icon-btn" aria-label={`Flytta ner ${c.name}`} disabled={i === collections.length - 1} onClick={() => run(() => moveCollection(c.id, 1))}><ArrowDown size={20} /></button>
            </span>
          </li>
        ))}
      </ul>
      {collections.length === 0 && <p className="muted">Skapa samlingar för till exempel vardag, bjudning eller en kokbok du använder ofta. Ett recept kan ligga i flera.</p>}
    </div>
  )
}

export function CollectionPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const lib = useLibrary()
  const collections = useCollections()
  const settings = useSettings()
  const [mode, setMode] = useState<'name' | 'recipes' | null>(null)
  const [name, setName] = useState('')
  if (!lib || !collections || !settings) return <div className="page" aria-busy="true" />
  const fav = id === 'favoriter'
  const c = collections.find((x) => x.id === id)
  if (!fav && !c) return <div className="page narrow"><h1>Samlingen finns inte</h1><p><Link to="/samlingar">Till samlingarna</Link></p></div>
  const rows = fav ? lib.filter((r) => r.favorite) : c!.recipeIds.flatMap((r) => lib.find((x) => x.id === r) ?? [])
  return (
    <div className="page">
      <header className="stack tight">
        <p><Link to="/samlingar">Samlingar</Link></p>
        <h1 className="wrap">{fav ? 'Favoriter' : c!.name}</h1>
      </header>
      {c && (
        <div className="row">
          <button className="btn" onClick={() => setMode('recipes')}>Välj recept</button>
          <button className="btn" onClick={() => { setName(c.name); setMode('name') }}>Byt namn</button>
          <button className="btn quiet danger" onClick={async () => {
            if (await ask({ title: `Ta bort samlingen ${c.name}?`, body: <p>Recepten finns kvar i biblioteket.</p>, confirm: 'Ta bort samlingen', danger: true }))
              if (await run(() => db.collections.delete(c.id), 'Samlingen är borttagen.')) nav('/samlingar', { replace: true })
          }}>Ta bort</button>
        </div>
      )}
      {rows.length ? (
        <ul className="cards">{rows.map((rec) => <RecipeCard key={rec.id} rec={rec} ix={indexCached(rec, settings.servings || null)} />)}</ul>
      ) : (
        <p className="muted">{fav ? 'Tryck på bokmärket på ett recept för att spara det här.' : 'Samlingen är tom. Välj vilka recept som ska ligga här.'}</p>
      )}
      {c && mode === 'name' && (
        <Modal title="Byt namn" onClose={() => setMode(null)}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void run(() => db.collections.update(c.id, { name: name.trim() })).then(() => setMode(null)) }}>
            <Field label="Namn"><input className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field>
            <button className="btn primary" disabled={!name.trim()}>Spara</button>
          </form>
        </Modal>
      )}
      {c && mode === 'recipes' && (
        <Modal title={`Recept i ${c.name}`} onClose={() => setMode(null)}>
          <div>
            {[...lib].sort((a, b) => a.recipe.titleSv.localeCompare(b.recipe.titleSv, 'sv')).map((r) => (
              <label className="check" key={r.id}><input type="checkbox" checked={c.recipeIds.includes(r.id)} onChange={() => run(() => toggleInCollection(c.id, r.id))} /><span>{r.recipe.titleSv}</span></label>
            ))}
          </div>
          <button className="btn primary" onClick={() => setMode(null)}>Klar</button>
        </Modal>
      )}
    </div>
  )
}
