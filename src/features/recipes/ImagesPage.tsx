import { ArrowDown, ArrowUp, Camera } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { deliver } from '../../app/download'
import { run, useRecipe } from '../../app/hooks'
import { RecipeImage } from '../../components/RecipeImage'
import { ask, Field, toast } from '../../components/ui'
import { proposalsFor } from '../../domain/images/annotations'
import { coverOf, setCover } from '../../domain/recipe/edit'
import { IMAGE_ROLE } from '../../domain/recipe/labels'
import { IMAGE_ROLES, type ImageAnnotations, type ImageRole, type Recipe, type RecipeImage as Img } from '../../domain/recipe/schema'
import { storageMessage } from '../../storage/db'
import { exportImageAnalysis } from '../../storage/exportPackage'
import { processPhoto, type ProcessedImage } from '../../storage/imageProcessing'
import { previewImport } from '../../storage/importPackage'
import { addImage, updateImages } from '../../storage/library'

const stepName = (r: Recipe, id: string) => {
  const i = r.steps.findIndex((s) => s.id === id)
  return `${i + 1}. ${r.steps[i]?.title ?? 'Steg'}`
}
/** Rollen och ordningen avgör huvudbilden, så den byts alltid genom setCover. */
const withRole = (images: Img[], id: string, role: ImageRole): Img[] =>
  role === 'cover' ? setCover({ images } as Recipe, id).images : images.map((i) => (i.id === id ? { ...i, role } : i))

export function ImagesPage() {
  const { id = '' } = useParams()
  const rec = useRecipe(id)
  const [pending, setPending] = useState<ProcessedImage[]>([])
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<string[] | null>(null)
  const [annotations, setAnnotations] = useState<ImageAnnotations | null>(null)
  if (rec === undefined) return <div className="page narrow" aria-busy="true" />
  if (!rec) return <div className="page narrow"><h1>Receptet finns inte</h1></div>
  const r = rec.recipe
  const cover = coverOf(r)
  const change = (f: (images: Img[]) => Img[], done?: string) => run(() => updateImages(r.id, f), done)
  const edit = (imageId: string, p: Partial<Img>) => change((xs) => xs.map((i) => (i.id === imageId ? { ...i, placement: 'certain', ...p } : i)))

  async function pick(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    for (const f of files) {
      try {
        const p = await processPhoto(f)
        setPending((x) => [...x, p])
      } catch (e) {
        toast(storageMessage(e))
      }
    }
    setBusy(false)
  }

  return (
    <div className="page narrow">
      <header className="stack tight">
        <p><Link to={`/recept/${r.id}`}>{r.titleSv}</Link></p>
        <h1>Bilder</h1>
      </header>
      <label className="btn primary" style={{ justifySelf: 'start' }}>
        <Camera size={20} aria-hidden />{busy ? 'Förbereder bilden…' : 'Ta eller välj foto'}
        <input className="sr" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { void pick(e.target.files); e.target.value = '' }} />
      </label>
      {pending.map((p, i) => (
        <NewImage key={i} recipe={r} image={p} hasCover={!!cover} onDone={() => setPending((x) => x.filter((y) => y !== p))} />
      ))}
      {r.images.length === 0 && !pending.length && <p className="muted">Receptet har inga bilder än.</p>}

      {annotations && <Proposals recipe={r} annotations={annotations} onClose={() => setAnnotations(null)} />}

      <ul className="stack">
        {r.images.map((img, i) => (
          <li key={img.id} className="panel prop">
            <div className="stack tight">
              <RecipeImage recipeId={r.id} image={img} thumb />
              {selected && (
                <label className="check"><input type="checkbox" checked={selected.includes(img.id)} onChange={() => setSelected((s) => (s!.includes(img.id) ? s!.filter((x) => x !== img.id) : [...s!, img.id]))} /><span>Ta med i underlaget</span></label>
              )}
            </div>
            <div className="stack">
              <p className="small muted">{img.origin === 'user' ? 'Egen bild' : 'Bild från källan'}{img.placement === 'needsReview' && '. Osäker placering, kontrollera den'}</p>
              <Field label="Visar">
                <select className="input" value={img.role} onChange={(e) => change((xs) => withRole(xs, img.id, e.target.value as ImageRole))}>
                  {IMAGE_ROLES.map((x) => <option key={x} value={x}>{IMAGE_ROLE[x]}</option>)}
                </select>
              </Field>
              <StepChoice recipe={r} value={img.stepIds} onChange={(stepIds) => edit(img.id, { stepIds })} />
              <TextField label="Beskrivning för skärmläsare" value={img.altSv} onSave={(altSv) => edit(img.id, { altSv })} />
              <TextField label="Bildtext" value={img.comment} onSave={(comment) => edit(img.id, { comment })} />
              <div className="row">
                {img.placement === 'needsReview' && <button className="btn" onClick={() => edit(img.id, {})}>Placeringen stämmer</button>}
                <button className="icon-btn" aria-label="Flytta bilden tidigare" disabled={i === 0} onClick={() => change((xs) => { const o = [...xs]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; return o })}><ArrowUp size={20} /></button>
                <button className="icon-btn" aria-label="Flytta bilden senare" disabled={i === r.images.length - 1} onClick={() => change((xs) => { const o = [...xs]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; return o })}><ArrowDown size={20} /></button>
                <button
                  className="btn quiet danger"
                  onClick={async () => {
                    if (await ask({ title: 'Ta bort bilden?', body: <p>{img.origin === 'user' ? 'Bilden raderas från den här enheten.' : 'Bilden kommer tillbaka om du återställer originalet.'}</p>, confirm: 'Ta bort bilden', danger: true }))
                      await change((xs) => xs.filter((x) => x.id !== img.id), 'Bilden är borttagen.')
                  }}
                >
                  Ta bort
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {r.images.length > 0 && (
        <section className="stack section">
          <h2>Låt en AI föreslå placering</h2>
          <p>Appen analyserar inte bilder själv. Exportera ett underlag, ge det till Claude eller en annan AI och importera svaret. Inget ändras förrän du godkänner.</p>
          <div className="row">
            {selected ? (
              <>
                <button className="btn primary" disabled={!selected.length} onClick={() => run(async () => { if (await deliver(await exportImageAnalysis(r.id, selected))) setSelected(null) })}>Exportera {selected.length} {selected.length === 1 ? 'bild' : 'bilder'}</button>
                <button className="btn quiet" onClick={() => setSelected(null)}>Avbryt</button>
              </>
            ) : (
              <button className="btn" onClick={() => setSelected(r.images.filter((i) => i.origin === 'user').map((i) => i.id))}>Välj bilder att exportera</button>
            )}
            <label className="btn">
              Importera AI-svar
              <input className="sr" type="file" accept=".json,application/json" onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void run(async () => {
                  const p = await previewImport(f)
                  if (p.type === 'image-annotations') setAnnotations(p.annotations)
                  else toast('Filen innehåller inte bildförslag. Recept importeras från startsidan.')
                })
              }} />
            </label>
          </div>
        </section>
      )}
    </div>
  )
}

function StepChoice({ recipe, value, onChange }: { recipe: Recipe; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <details>
      <summary>{value.length ? `Visas vid: ${value.map((s) => stepName(recipe, s)).join(', ')}` : 'Koppla till steg'}</summary>
      <div>
        {recipe.steps.map((s) => (
          <label className="check" key={s.id}>
            <input type="checkbox" checked={value.includes(s.id)} onChange={() => onChange(value.includes(s.id) ? value.filter((x) => x !== s.id) : [...value, s.id])} />
            <span>{stepName(recipe, s.id)}</span>
          </label>
        ))}
      </div>
    </details>
  )
}

function TextField({ label, value, onSave }: { label: string; value: string | null; onSave: (v: string | null) => void }) {
  const [t, setT] = useState(value ?? '')
  return <Field label={label}><input className="input" value={t} maxLength={500} onChange={(e) => setT(e.target.value)} onBlur={() => t !== (value ?? '') && onSave(t.trim() || null)} /></Field>
}

function NewImage({ recipe, image, hasCover, onDone }: { recipe: Recipe; image: ProcessedImage; hasCover: boolean; onDone: () => void }) {
  const [url, setUrl] = useState<string>()
  const [role, setRole] = useState<ImageRole>(hasCover ? 'result' : 'cover')
  const [stepIds, setStepIds] = useState<string[]>([])
  const [altSv, setAlt] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([image.thumb ?? image.data], { type: 'image/jpeg' }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [image])
  return (
    <section className="panel prop" aria-label="Ny bild">
      <div className="pic" style={{ alignSelf: 'start' }}>{url && <img src={url} alt="Förhandsvisning av den nya bilden" />}</div>
      <div className="stack">
        <Field label="Visar">
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as ImageRole)}>
            {IMAGE_ROLES.map((x) => <option key={x} value={x}>{IMAGE_ROLE[x]}</option>)}
          </select>
        </Field>
        <StepChoice recipe={recipe} value={stepIds} onChange={setStepIds} />
        <Field label="Beskrivning för skärmläsare"><input className="input" value={altSv} maxLength={500} onChange={(e) => setAlt(e.target.value)} /></Field>
        <div className="row">
          <button className="btn primary" onClick={async () => { if (await run(() => addImage(recipe.id, image, { role, stepIds, altSv: altSv.trim() || null }), 'Bilden är tillagd.')) onDone() }}>Lägg till bilden</button>
          <button className="btn quiet" onClick={onDone}>Släng</button>
        </div>
      </div>
    </section>
  )
}

const CONFIDENCE = { high: 'AI:n är säker', medium: 'AI:n är ganska säker', low: 'AI:n är osäker' }

export function Proposals({ recipe, annotations, onClose }: { recipe: Recipe; annotations: ImageAnnotations; onClose: () => void }) {
  const [initial] = useState(() => proposalsFor(recipe, annotations))
  const [open, setOpen] = useState(initial.proposals)
  return (
    <section className="stack" aria-label="AI:ns förslag">
      <div className="row between"><h2>AI:ns förslag</h2><button className="btn quiet" onClick={onClose}>Stäng</button></div>
      {initial.problems.map((p) => <p key={p} className="note warn">{p}</p>)}
      {open.length === 0 && <p className="muted">Inga fler förslag.</p>}
      {open.map((p) => {
        const set = (x: Partial<Img>) => setOpen((o) => o.map((y) => (y === p ? { ...p, proposed: { ...p.proposed, ...x } } : y)))
        const done = () => setOpen((o) => o.filter((y) => y !== p))
        return (
          <div className="panel prop" key={p.image.id}>
            <RecipeImage recipeId={recipe.id} image={p.image} thumb />
            <div className="stack">
              <p className="small">{CONFIDENCE[p.confidence]}. {p.explanation}</p>
              {p.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
              <p className="small muted">Nu: {IMAGE_ROLE[p.image.role]}{p.image.stepIds.length > 0 && `, ${p.image.stepIds.map((s) => stepName(recipe, s)).join(', ')}`}</p>
              <Field label="Visar">
                <select className="input" value={p.proposed.role} onChange={(e) => set({ role: e.target.value as ImageRole })}>
                  {IMAGE_ROLES.map((x) => <option key={x} value={x}>{IMAGE_ROLE[x]}</option>)}
                </select>
              </Field>
              <StepChoice recipe={recipe} value={p.proposed.stepIds} onChange={(stepIds) => set({ stepIds })} />
              <Field label="Beskrivning för skärmläsare"><input className="input" value={p.proposed.altSv ?? ''} onChange={(e) => set({ altSv: e.target.value || null })} /></Field>
              <div className="row">
                <button className="btn primary" onClick={async () => {
                  const { role, ...rest } = p.proposed
                  const ok = await run(() => updateImages(recipe.id, (xs) => withRole(xs.map((i) => (i.id === p.image.id ? { ...rest, role: i.role } : i)), p.image.id, role)))
                  if (ok) done()
                }}>Använd förslaget</button>
                <button className="btn quiet" onClick={done}>Avvisa</button>
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}
