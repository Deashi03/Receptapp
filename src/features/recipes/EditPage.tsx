import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useParams } from 'react-router'
import { useGoBack } from '../../app/back'
import { useRecipe } from '../../app/hooks'
import { ask, Field, NumberInput, toast } from '../../components/ui'
import { DEPARTMENT, DIFFICULTY, NUTRIENT } from '../../domain/recipe/labels'
import {
  allIngredients, DEPARTMENTS, ingredientSchema, NUTRIENTS, stepSchema, UNITS, type Department, type Ingredient, type Nutrition, type Price, type Recipe, type Step, type Unit,
} from '../../domain/recipe/schema'
import { editorNames, fromEditorText, toEditorText } from '../../domain/recipe/text'
import { validateRecipe } from '../../domain/recipe/validate'
import { newId } from '../../domain/planning/timers'
import { storageMessage, type LibraryRecipe } from '../../storage/db'
import { saveEdit } from '../../storage/library'

export function EditPage() {
  const { id = '' } = useParams()
  const rec = useRecipe(id)
  const first = useRef<LibraryRecipe | null>(null)
  if (rec && !first.current) first.current = rec
  if (rec === undefined) return <div className="page narrow" aria-busy="true" />
  if (!first.current) return <div className="page narrow"><h1>Receptet finns inte</h1></div>
  return <Editor rec={first.current} />
}

const SCALING = { linear: 'Följer portionerna', fixed: 'Alltid samma', manual: 'Bedöm själv', toTaste: 'Efter smak', custom: 'Egen tabell' }
const TAGS = [
  ['cuisine', 'Kök'],
  ['mainIngredient', 'Huvudråvara'],
  ['dishType', 'Typ av rätt'],
  ['usage', 'Tillfälle'],
  ['method', 'Tillagning'],
  ['properties', 'Egenskaper'],
  ['keywords', 'Sökord'],
] as const
const shift = <T,>(xs: T[], i: number, d: -1 | 1): T[] => {
  const j = i + d
  if (j < 0 || j >= xs.length) return xs
  const out = [...xs]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
const orNull = (s: string) => (s.trim() ? s : null)

function MoveButtons({ index, count, onMove, onRemove, name }: { index: number; count: number; onMove: (d: -1 | 1) => void; onRemove: () => void; name: string }) {
  return (
    <div className="row nowrap" style={{ gap: 0 }}>
      <button type="button" className="icon-btn" aria-label={`Flytta upp ${name}`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={20} /></button>
      <button type="button" className="icon-btn" aria-label={`Flytta ner ${name}`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={20} /></button>
      <button type="button" className="icon-btn" aria-label={`Ta bort ${name}`} onClick={onRemove}><Trash2 size={20} /></button>
    </div>
  )
}

function Editor({ rec }: { rec: LibraryRecipe }) {
  const back = useGoBack()
  // Stegtexten redigeras med {Ingrediensnamn}. Kopplingen till ID görs mot namnen när texten skrevs.
  const start = useMemo(() => {
    const names = editorNames(allIngredients(rec.recipe))
    return { ...rec.recipe, steps: rec.recipe.steps.map((s) => ({ ...s, text: toEditorText(s.text, names) })) }
  }, [rec])
  const [d, setD] = useState<Recipe>(start)
  const [notes, setNotes] = useState(rec.notes)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const errorBox = useRef<HTMLDivElement>(null)
  const saved = useRef(false)
  const dirty = notes !== rec.notes || JSON.stringify(d) !== JSON.stringify(start)

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void ask({ title: 'Lämna utan att spara?', body: <p>Dina ändringar går förlorade.</p>, confirm: 'Lämna utan att spara', cancel: 'Fortsätt redigera', danger: true }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const patch = (p: Partial<Recipe>) => setD((x) => ({ ...x, ...p }))
  const names = editorNames(allIngredients(d))

  /** Byter namn på en ingrediens och uppdaterar {namnet} i alla steg samtidigt. */
  const changeIngredients = (groups: Recipe['ingredientGroups']) =>
    setD((x) => {
      const before = editorNames(allIngredients(x))
      const after = editorNames(groups.flatMap((g) => g.ingredients))
      const renamed = [...before].filter(([id, n]) => after.has(id) && after.get(id) !== n)
      const byName = new Map(renamed.map(([id, n]) => [n.toLowerCase(), after.get(id)!]))
      const steps = renamed.length
        ? x.steps.map((s) => ({
            ...s,
            text: s.text.replace(/\{([^{}|]+)(\|[^{}]*)?\}/g, (w, n: string, share = '') => {
              const to = byName.get(n.trim().toLowerCase())
              return to ? `{${to}${share && ` ${share}`}}` : w
            }),
          }))
        : x.steps
      return { ...x, ingredientGroups: groups, steps }
    })
  const setGroup = (gi: number, f: (g: Recipe['ingredientGroups'][number]) => Recipe['ingredientGroups'][number]) =>
    changeIngredients(d.ingredientGroups.map((g, i) => (i === gi ? f(g) : g)))
  const setIng = (gi: number, ii: number, p: Partial<Ingredient>) =>
    setGroup(gi, (g) => ({ ...g, ingredients: g.ingredients.map((x, i) => (i === ii ? { ...x, ...p } : x)) }))
  const setStep = (i: number, p: Partial<Step>) => patch({ steps: d.steps.map((s, n) => (n === i ? { ...s, ...p } : s)) })

  async function save() {
    const problems: string[] = []
    const bad = (n: number | null) => n !== null && (Number.isNaN(n) || n === 0)
    for (const i of allIngredients(d)) {
      if (!i.name.trim()) problems.push('En ingrediens saknar namn.')
      if (bad(i.amount) || bad(i.amountMax)) problems.push(`${i.name || 'En ingrediens'}: mängden är inte ett giltigt tal.`)
      for (const o of i.price?.options ?? []) if (!(o.amount > 0) || Number.isNaN(o.priceSek) || o.priceSek === null) problems.push(`${i.name}: fyll i förpackningens innehåll och pris.`)
      if (i.nutrition && !(i.nutrition.basis.amount > 0)) problems.push(`${i.name}: näringsvärdets basmängd saknas.`)
    }
    const steps = d.steps.map((s, n) => {
      if (!s.text.trim()) problems.push(`Steg ${n + 1} saknar text.`)
      const { text, unknown } = fromEditorText(s.text, names)
      for (const u of unknown) problems.push(`Steg ${n + 1}: {${u}} matchar ingen ingrediens i receptet. Välj ur listan "Infoga mängd" eller skriv utan klamrar.`)
      if (s.timers.some((t) => !(t.durationSec > 0))) problems.push(`Steg ${n + 1}: ange hur länge timern ska gå.`)
      return { ...s, text }
    })
    let recipe: Recipe | null = null
    if (!problems.length) {
      const v = validateRecipe({ ...d, steps, images: d.images.map((i) => ({ ...i, stepIds: i.stepIds.filter((s) => d.steps.some((x) => x.id === s)) })), plan: null })
      problems.push(...v.errors)
      recipe = v.value && { ...v.value, plan: d.plan }
    }
    setErrors([...new Set(problems)])
    if (!recipe) {
      requestAnimationFrame(() => errorBox.current?.focus())
      return
    }
    setSaving(true)
    try {
      const fx = await saveEdit(recipe, notes, rec.recipe.updatedAt)
      saved.current = true
      const stale = [...new Set([...fx.priceStale, ...fx.nutritionStale])]
      toast(stale.length ? `Sparat. Pris eller näring för ${stale.join(', ')} behöver uppdateras.` : fx.planNeedsReview ? 'Sparat. Matlagningsplanen behöver kontrolleras.' : 'Sparat.')
      back(`/recept/${rec.id}/redigera`)
    } catch (e) {
      setErrors([storageMessage(e)])
      setSaving(false)
      requestAnimationFrame(() => errorBox.current?.focus())
    }
  }

  return (
    <form className="page narrow" onSubmit={(e) => { e.preventDefault(); void save() }} noValidate>
      <h1>Redigera recept</h1>
      {errors.length > 0 && (
        <div className="note bad" role="alert" tabIndex={-1} ref={errorBox}>
          <strong>Receptet är inte sparat.</strong>
          <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      <section className="stack">
        <Field label="Namn"><input className="input" value={d.titleSv} maxLength={200} onChange={(e) => patch({ titleSv: e.target.value })} /></Field>
        <Field label="Originalnamn"><input className="input" value={d.originalTitle ?? ''} maxLength={200} onChange={(e) => patch({ originalTitle: orNull(e.target.value) })} /></Field>
        <Field label="Beskrivning"><textarea className="input" value={d.description ?? ''} maxLength={2000} onChange={(e) => patch({ description: orNull(e.target.value) })} /></Field>
        <Field label="Egna anteckningar"><textarea className="input" value={notes} maxLength={20000} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="form-grid">
          <Field label="Grundrecept, portioner"><NumberInput value={d.servings.base} onChange={(n) => patch({ servings: { ...d.servings, base: n ?? NaN } })} /></Field>
          <Field label="Svårighetsgrad">
            <select className="input" value={d.difficulty} onChange={(e) => patch({ difficulty: e.target.value as Recipe['difficulty'] })}>
              {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Total tid, minuter"><NumberInput value={d.time.totalMin} onChange={(n) => patch({ time: { ...d.time, totalMin: n } })} /></Field>
          <Field label="Aktiv tid, minuter"><NumberInput value={d.time.activeMin} onChange={(n) => patch({ time: { ...d.time, activeMin: n } })} /></Field>
        </div>
        {d.plan && !d.plan.needsReview && <p className="small muted">Så länge den smarta matlagningsplanen används visas i stället tider som är beräknade ur den.</p>}
      </section>

      <section className="stack section">
        <h2>Ingredienser</h2>
        {d.ingredientGroups.map((g, gi) => (
          <div key={g.id} className="stack">
            <div className="row nowrap" style={{ alignItems: 'end' }}>
              <div className="grow"><Field label="Gruppens namn"><input className="input" value={g.name ?? ''} onChange={(e) => setGroup(gi, (x) => ({ ...x, name: orNull(e.target.value) }))} /></Field></div>
              <MoveButtons name={`gruppen ${g.name ?? gi + 1}`} index={gi} count={d.ingredientGroups.length} onMove={(m) => changeIngredients(shift(d.ingredientGroups, gi, m))}
                onRemove={async () => {
                  if (d.ingredientGroups.length === 1) return toast('Receptet behöver minst en ingrediensgrupp.')
                  if (!g.ingredients.length || (await ask({ title: 'Ta bort gruppen?', body: <p>{g.ingredients.length} ingredienser tas bort med den.</p>, confirm: 'Ta bort gruppen', danger: true })))
                    changeIngredients(d.ingredientGroups.filter((_, i) => i !== gi))
                }} />
            </div>
            {g.ingredients.map((ing, ii) => (
              <IngredientEditor key={ing.id} ing={ing} onChange={(p) => setIng(gi, ii, p)}
                buttons={<MoveButtons name={ing.name || 'ingrediensen'} index={ii} count={g.ingredients.length} onMove={(m) => setGroup(gi, (x) => ({ ...x, ingredients: shift(x.ingredients, ii, m) }))} onRemove={() => setGroup(gi, (x) => ({ ...x, ingredients: x.ingredients.filter((_, i) => i !== ii) }))} />} />
            ))}
            <div><button type="button" className="btn" onClick={() => setGroup(gi, (x) => ({ ...x, ingredients: [...x.ingredients, { ...ingredientSchema.parse({ id: `i-${newId()}`, name: 'x', unit: 'g' }), name: '' }] }))}><Plus size={20} aria-hidden />Ingrediens</button></div>
          </div>
        ))}
        <div><button type="button" className="btn quiet" onClick={() => changeIngredients([...d.ingredientGroups, { id: `g-${newId()}`, name: null, ingredients: [] }])}><Plus size={20} aria-hidden />Ny grupp</button></div>
      </section>

      <section className="stack section">
        <h2>Gör så här</h2>
        <p className="small muted">Ett namn inom klamrar, som {`{${[...names.values()][0] ?? 'Gul lök'}}`}, visas med rätt mängd för valt portionsantal.</p>
        {d.steps.map((s, i) => (
          <StepEditor key={s.id} step={s} index={i} names={[...names.values()]} onChange={(p) => setStep(i, p)}
            buttons={<MoveButtons name={`steg ${i + 1}`} index={i} count={d.steps.length} onMove={(m) => patch({ steps: shift(d.steps, i, m) })}
              onRemove={() => (d.steps.length === 1 ? toast('Receptet behöver minst ett steg.') : patch({ steps: d.steps.filter((_, n) => n !== i) }))} />} />
        ))}
        <div><button type="button" className="btn" onClick={() => patch({ steps: [...d.steps, { ...stepSchema.parse({ id: `s-${newId()}`, text: 'x' }), text: '' }] })}><Plus size={20} aria-hidden />Steg</button></div>
      </section>

      <section className="stack section">
        <h2>Kategorier och utrustning</h2>
        <p className="small muted">Skriv flera med komma emellan.</p>
        <div className="form-grid">
          {TAGS.map(([k, label]) => <ListInput key={k} label={label} value={d.categories[k]} onChange={(v) => patch({ categories: { ...d.categories, [k]: v } })} />)}
          <ListInput label="Utrustning" value={d.equipment.map((e) => e.name)} onChange={(v) => patch({ equipment: v.map((name) => d.equipment.find((e) => e.name === name) ?? { name, count: 1 }) })} />
        </div>
      </section>

      <div className="savebar">
        <button className="btn primary" disabled={saving || !dirty}>Spara</button>
        <button type="button" className="btn" onClick={() => back(`/recept/${rec.id}/redigera`)}>Avbryt</button>
      </div>
    </form>
  )
}

function ListInput({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState(value.join(', '))
  return <Field label={label}><input className="input" value={t} onChange={(e) => { setT(e.target.value); onChange(list(e.target.value)) }} /></Field>
}

function IngredientEditor({ ing, onChange, buttons }: { ing: Ingredient; onChange: (p: Partial<Ingredient>) => void; buttons: React.ReactNode }) {
  const today = () => new Date().toISOString().slice(0, 10)
  const scale = (p: Partial<Ingredient['scaling']>) => onChange({ scaling: { ...ing.scaling, ...p } })
  const price = (p: Partial<Price>) => onChange({ price: { ...ing.price!, ...p, status: 'manual', stale: false } })
  const option = (i: number, p: Partial<Price['options'][number]>) => price({ options: ing.price!.options.map((o, n) => (n === i ? { ...o, ...p } : o)) })
  const nut = (p: Partial<Nutrition>) => onChange({ nutrition: { ...ing.nutrition!, ...p, status: 'manual', stale: false } })
  const unit = (v: string) => onChange({ unit: (v || null) as Unit | null })
  return (
    <div className="ed-item" role="group" aria-label={ing.name || 'Ny ingrediens'}>
      <div className="row nowrap" style={{ alignItems: 'end' }}>
        <div className="grow"><Field label="Ingrediens"><input className="input" value={ing.name} maxLength={200} onChange={(e) => onChange({ name: e.target.value })} /></Field></div>
        {buttons}
      </div>
      <div className="row nowrap" style={{ alignItems: 'end' }}>
        <div className="grow"><Field label="Mängd"><NumberInput value={ing.amount} onChange={(n) => onChange({ amount: n })} /></Field></div>
        <div className="grow"><Field label="Till (valfritt)"><NumberInput value={ing.amountMax} onChange={(n) => onChange({ amountMax: n })} /></Field></div>
        <div className="grow">
          <Field label="Enhet">
            <select className="input" value={ing.unit ?? ''} onChange={(e) => unit(e.target.value)}>
              <option value="">Ingen</option>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>
      </div>
      <details>
        <summary>Mer om ingrediensen{ing.price?.stale || ing.nutrition?.stale ? ' (underlag behöver uppdateras)' : ''}</summary>
        <div className="stack">
          <div className="form-grid">
            <Field label="När portionerna ändras">
              <select className="input" value={ing.scaling.type} onChange={(e) => scale({ type: e.target.value as Ingredient['scaling']['type'] })}>
                {Object.entries(SCALING).filter(([k]) => k !== 'custom' || ing.scaling.type === 'custom').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Avdelning i butiken">
              <select className="input" value={ing.department} onChange={(e) => onChange({ department: e.target.value as Department })}>
                {DEPARTMENTS.map((x) => <option key={x} value={x}>{DEPARTMENT[x]}</option>)}
              </select>
            </Field>
            {ing.unit === 'st' && <Field label="Namn i plural"><input className="input" value={ing.namePlural ?? ''} maxLength={200} onChange={(e) => onChange({ namePlural: orNull(e.target.value) })} /></Field>}
            <Field label="Specifikation, till exempel färsk"><input className="input" value={ing.specification ?? ''} maxLength={200} onChange={(e) => onChange({ specification: orNull(e.target.value) })} /></Field>
            {(ing.scaling.type === 'manual' || ing.scaling.type === 'toTaste') && <Field label="Text i stället för mängd"><input className="input" value={ing.scaling.instruction ?? ''} maxLength={300} onChange={(e) => scale({ instruction: orNull(e.target.value) })} /></Field>}
            <Field label="Kommentar"><input className="input" value={ing.note ?? ''} maxLength={500} onChange={(e) => onChange({ note: orNull(e.target.value) })} /></Field>
          </div>
          <label className="check"><input type="checkbox" checked={ing.optional} onChange={(e) => onChange({ optional: e.target.checked })} /><span>Valfri ingrediens</span></label>

          <h3>Pris</h3>
          {ing.price ? (
            <>
              {ing.price.stale && <p className="small">Priset gällde den tidigare varan. Ändra uppgifterna nedan om du har nya.</p>}
              {ing.price.options.map((o, i) => (
                <div className="row nowrap" key={i} style={{ alignItems: 'end' }}>
                  <div className="grow"><Field label="Innehåll"><NumberInput value={o.amount || null} onChange={(n) => option(i, { amount: n ?? NaN })} /></Field></div>
                  <div className="grow"><Field label="Enhet"><select className="input" value={o.unit} onChange={(e) => option(i, { unit: e.target.value as Unit })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field></div>
                  <div className="grow"><Field label="Pris, kr"><NumberInput value={Number.isNaN(o.priceSek) ? null : o.priceSek} onChange={(n) => option(i, { priceSek: n ?? NaN })} /></Field></div>
                </div>
              ))}
              <div className="form-grid">
                <Field label="Produkt"><input className="input" value={ing.price.productName} onChange={(e) => price({ productName: e.target.value })} /></Field>
                <Field label="Butik"><input className="input" value={ing.price.store ?? ''} onChange={(e) => price({ store: orNull(e.target.value) })} /></Field>
                <Field label="Prisdatum"><input className="input" type="date" value={ing.price.date?.slice(0, 10) ?? ''} onChange={(e) => price({ date: orNull(e.target.value) })} /></Field>
              </div>
              <div className="row">
                <button type="button" className="btn" onClick={() => price({ options: [...ing.price!.options, { amount: NaN, unit: ing.unit ?? 'g', priceSek: NaN, comparePriceText: null, offerText: null, offerValidUntil: null }] })}>Fler förpackningar</button>
                <button type="button" className="btn quiet danger" onClick={() => onChange({ price: null })}>Ta bort priset</button>
              </div>
            </>
          ) : (
            <div><button type="button" className="btn" onClick={() => onChange({ price: { productName: ing.name || 'Produkt', options: [{ amount: NaN, unit: ing.unit ?? 'g', priceSek: NaN, comparePriceText: null, offerText: null, offerValidUntil: null }], store: null, date: today(), url: null, sourceNote: null, status: 'manual', stale: false } })}>Lägg till pris</button></div>
          )}

          <h3>Näringsvärden</h3>
          {ing.nutrition ? (
            <>
              {ing.nutrition.stale && <p className="small">Värdena gällde den tidigare varan. Ändra dem om du har nya.</p>}
              <div className="form-grid">
                <Field label="Gäller per"><NumberInput value={ing.nutrition.basis.amount || null} onChange={(n) => nut({ basis: { ...ing.nutrition!.basis, amount: n ?? NaN } })} /></Field>
                <Field label="Enhet"><select className="input" value={ing.nutrition.basis.unit} onChange={(e) => nut({ basis: { ...ing.nutrition!.basis, unit: e.target.value as Unit } })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
                {NUTRIENTS.map((n) => <Field key={n} label={`${NUTRIENT[n].label}, ${NUTRIENT[n].unit}`}><NumberInput value={ing.nutrition!.values[n]} onChange={(v) => nut({ values: { ...ing.nutrition!.values, [n]: v } })} /></Field>)}
                <Field label="Källa"><input className="input" value={ing.nutrition.sourceName ?? ''} onChange={(e) => nut({ sourceName: orNull(e.target.value) })} /></Field>
              </div>
              <div><button type="button" className="btn quiet danger" onClick={() => onChange({ nutrition: null })}>Ta bort näringsvärdena</button></div>
            </>
          ) : (
            <div><button type="button" className="btn" onClick={() => onChange({ nutrition: { basis: { amount: 100, unit: 'g' }, values: Object.fromEntries(NUTRIENTS.map((n) => [n, null])) as Nutrition['values'], form: 'unknown', consumedShare: 1, sourceName: null, url: null, date: today(), status: 'manual', stale: false } })}>Lägg till näringsvärden</button></div>
          )}
        </div>
      </details>
    </div>
  )
}

function StepEditor({ step, index, names, onChange, buttons }: { step: Step; index: number; names: string[]; onChange: (p: Partial<Step>) => void; buttons: React.ReactNode }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const insert = (name: string) => {
    const at = area.current?.selectionStart ?? step.text.length
    onChange({ text: `${step.text.slice(0, at)}{${name}}${step.text.slice(at)}` })
  }
  return (
    <div className="ed-item" role="group" aria-label={`Steg ${index + 1}`}>
      <div className="row nowrap between"><h3>Steg {index + 1}</h3>{buttons}</div>
      <Field label="Rubrik"><input className="input" value={step.title ?? ''} maxLength={200} onChange={(e) => onChange({ title: orNull(e.target.value) })} /></Field>
      <Field label="Instruktion"><textarea ref={area} className="input" rows={4} value={step.text} maxLength={5000} onChange={(e) => onChange({ text: e.target.value })} /></Field>
      <Field label="Infoga mängd">
        <select className="input" value="" onChange={(e) => insert(e.target.value)}>
          <option value="" disabled>Välj ingrediens</option>
          {names.map((n) => <option key={n}>{n}</option>)}
        </select>
      </Field>
      <Field label="Eget tips"><input className="input" value={step.tip ?? ''} maxLength={1000} onChange={(e) => onChange({ tip: orNull(e.target.value) })} /></Field>
      {step.timers.map((t, i) => {
        const set = (p: Partial<typeof t>) => onChange({ timers: step.timers.map((x, n) => (n === i ? { ...x, ...p } : x)) })
        return (
          <div className="row nowrap" key={t.id} style={{ alignItems: 'end' }}>
            <div className="grow"><Field label="Timer"><input className="input" value={t.label} maxLength={200} onChange={(e) => set({ label: e.target.value })} /></Field></div>
            <div className="grow"><Field label="Minuter"><NumberInput value={t.durationSec ? t.durationSec / 60 : null} onChange={(n) => set({ durationSec: Math.round((n ?? 0) * 60) })} /></Field></div>
            <button type="button" className="icon-btn" aria-label={`Ta bort timern ${t.label}`} onClick={() => onChange({ timers: step.timers.filter((x) => x.id !== t.id) })}><Trash2 size={20} /></button>
          </div>
        )
      })}
      <div><button type="button" className="btn quiet" onClick={() => onChange({ timers: [...step.timers, { id: `t-${newId()}`, label: step.title ?? `Steg ${index + 1}`, durationSec: 600, durationMaxSec: null, readyCondition: null, remindEverySec: null }] })}><Plus size={20} aria-hidden />Timer</button></div>
    </div>
  )
}
