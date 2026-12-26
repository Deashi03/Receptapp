import { ChefHat, FolderPlus, ImagePlus, Pencil, ShoppingBasket } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { deliver } from '../../app/download'
import { run, useCollections, useRecipe, useSettings } from '../../app/hooks'
import { RecipeImage } from '../../components/RecipeImage'
import { RichText } from '../../components/RichText'
import { SafeLink } from '../../components/SafeLink'
import { ask, Modal, ServingsPicker, toast } from '../../components/ui'
import { formatScaled, scaleIngredient } from '../../domain/ingredients/scaling'
import { calculateNutrition } from '../../domain/nutrition/nutrition'
import { planUsable, validatePlan } from '../../domain/planning/graph'
import { calculatePrice, kr } from '../../domain/pricing/pricing'
import { coverOf } from '../../domain/recipe/edit'
import { DIFFICULTY, SOURCE_TYPE } from '../../domain/recipe/labels'
import type { Ingredient, Recipe } from '../../domain/recipe/schema'
import { displayName, plainText } from '../../domain/recipe/text'
import { formatMinutes } from '../../domain/recipe/time'
import { recipeTime } from '../../domain/search/search'
import { db, type LibraryRecipe, type Settings } from '../../storage/db'
import { exportRecipes } from '../../storage/exportPackage'
import { confirmPlan, createCollection, deleteRecipes, restore, toggleInCollection } from '../../storage/library'
import { AddToShopping } from '../shopping/AddToShopping'
import { FavoriteButton } from '../library/RecipeCard'
import { NutritionSection, PriceSection } from './Facts'

const servingsMemory = new Map<string, number>()

export function RecipePage() {
  const { id = '' } = useParams()
  const rec = useRecipe(id)
  const settings = useSettings()
  if (rec === undefined || !settings) return <div className="page" aria-busy="true" />
  if (rec === null)
    return (
      <div className="page narrow">
        <h1>Receptet finns inte</h1>
        <p>Det kan ha tagits bort, eller ligga på en annan enhet.</p>
        <div><Link className="btn" to="/">Till recepten</Link></div>
      </div>
    )
  return <Detail key={rec.id} rec={rec} settings={settings} />
}

export function IngredientText({ ing, servings, base }: { ing: Ingredient; servings: number; base: number }) {
  const s = scaleIngredient(ing, servings, base)
  const qty = ing.scaling.type === 'toTaste' ? '' : formatScaled(s)
  const extra = [ing.specification, s.instruction, ing.optional && 'valfritt'].filter(Boolean).join(', ')
  return (
    <span className="wrap">
      {qty && <span className="qty num">{qty} </span>}
      {displayName(ing, servings, base)}
      {extra && <span className="muted">, {extra}</span>}
      {ing.note && <span className="small muted"><br />{ing.note}</span>}
      {ing.conversionUncertain && <span className="small muted"><br />Osäker omräkning{ing.originalText && `, källan anger ${ing.originalText}`}</span>}
    </span>
  )
}

export function IngredientList({ recipe, servings, checked, onToggle }: { recipe: Recipe; servings: number; checked: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="stack">
      {recipe.ingredientGroups.filter((g) => g.ingredients.length).map((g) => (
        <section key={g.id}>
          {g.name && <h3>{g.name}</h3>}
          <ul className="ingredients">
            {g.ingredients.map((i) => (
              <li key={i.id}>
                <label className="check">
                  <input type="checkbox" checked={checked.includes(i.id)} onChange={() => onToggle(i.id)} />
                  <IngredientText ing={i} servings={servings} base={recipe.servings.base} />
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Detail({ rec, settings }: { rec: LibraryRecipe; settings: Settings }) {
  const r = rec.recipe
  const nav = useNavigate()
  const [servings, setServingsState] = useState(servingsMemory.get(r.id) ?? (settings.servings || r.servings.base))
  const setServings = (n: number) => { servingsMemory.set(r.id, n); setServingsState(n) }
  const [checked, setChecked] = useState<string[]>([])
  const [dialog, setDialog] = useState<'collections' | 'original' | 'shopping' | null>(null)
  const time = useMemo(() => recipeTime(r, servings, settings.tempo), [r, servings, settings.tempo])
  const price = useMemo(() => calculatePrice(r, servings), [r, servings])
  const nutrition = useMemo(() => calculateNutrition(r, servings), [r, servings])
  const cover = coverOf(r)
  const c = r.categories
  const tags = [...c.cuisine, ...c.dishType, ...c.properties].slice(0, 4)
  const energy = nutrition.values.energyKcal
  const protein = nutrition.values.proteinG
  const general = r.images.filter((i) => i.id !== cover?.id && !i.stepIds.length)
  const quality = [...r.quality.missing, ...r.quality.needsReview, ...r.quality.warnings, ...r.quality.aiEstimated]

  return (
    <article className="page">
      <header className={`hero ${cover ? 'with-pic' : ''}`}>
        {cover ? <RecipeImage recipeId={r.id} image={cover} /> : (
          <Link className="add-pic" to={`/recept/${r.id}/bilder`}><ImagePlus size={24} aria-hidden />Lägg till en bild</Link>
        )}
        <div className="stack">
          <div>
            <h1 className="wrap">{r.titleSv}</h1>
            {r.originalTitle && <p className="muted" lang={r.originalLanguage ?? undefined}>{r.originalTitle}</p>}
          </div>
          {r.isExample && <p className="small muted">Exempelrecept. Priser och näringsvärden är påhittade.</p>}
          {r.description && <p className="wrap">{r.description}</p>}
          <dl className="facts">
            <div><dt>Total tid{time.totalMin !== null ? ', uppskattad' : ''}</dt><dd>{formatMinutes(time.totalMin)}</dd></div>
            {time.activeMin !== null && <div><dt>Varav aktiv</dt><dd>{formatMinutes(time.activeMin)}</dd></div>}
            {!!time.advanceMin && <div><dt>Framförhållning</dt><dd>{formatMinutes(time.advanceMin)}</dd></div>}
            {r.difficulty !== 'unknown' && <div><dt>Svårighet</dt><dd>{DIFFICULTY[r.difficulty]}</dd></div>}
          </dl>
          {!!time.advanceMin && r.time.advanceNote && <p className="note">{r.time.advanceNote}</p>}
          {tags.length > 0 && <p className="small muted">{tags.join(', ')}</p>}
          <div className="row">
            <Link className="btn primary big" to={`/recept/${r.id}/starta`} state={{ servings }}><ChefHat size={22} aria-hidden />Börja laga</Link>
            <FavoriteButton rec={rec} />
          </div>
        </div>
      </header>

      {r.plan?.needsReview && (
        <div className="note warn stack tight">
          <p>{rec.edited ? 'Receptet har ändrats sedan matlagningsplanen gjordes.' : 'Matlagningsplanen är osäker och behöver kontrolleras.'} Tills planen är kontrollerad lagas det steg för steg.</p>
          <div className="row">
            <button className="btn" onClick={() => run(() => confirmPlan(r.id), 'Den smarta planen används igen.')} disabled={validatePlan(r).errors.length > 0}>Planen stämmer fortfarande</button>
          </div>
        </div>
      )}

      <div className="recipe-body">
        <div className="stack" style={{ alignContent: 'start', gap: 22 }}>
          <ServingsPicker value={servings} base={r.servings.base} onChange={setServings} />
          {r.servings.yieldText && <p className="small muted">Originalet: {r.servings.base} portioner, {r.servings.yieldText.replace(/[.\s]+$/, '')}.</p>}
          <dl className="facts">
            <div>
              <dt>Ingredienskostnad{price.status === 'partial' && ', minst'}</dt>
              <dd className="num">{price.ingredientCost === null ? 'Uppgift saknas' : kr(price.ingredientCost)}</dd>
              {price.perServing !== null && <span className="small muted num">{price.status === 'partial' ? 'minst ' : ''}{kr(price.perServing)} per portion</span>}
              {price.purchaseCost !== null && <span className="small muted num">{kr(price.purchaseCost)} om du köper hela förpackningar</span>}
            </div>
            <div>
              <dt>Per portion</dt>
              <dd className="num">{energy.perServing === null ? 'Energi saknas' : `${energy.status === 'partial' ? 'minst ' : ''}${Math.round(energy.perServing)} kcal`}</dd>
              <span className="small muted num">{protein.perServing === null ? 'Protein saknas' : `${protein.status === 'partial' ? 'minst ' : ''}${Math.round(protein.perServing)} g protein`}</span>
            </div>
          </dl>
          {(price.hasStale || nutrition.hasStale) && <p className="note warn small">{price.hasStale && nutrition.hasStale ? 'Pris och näring' : price.hasStale ? 'Priset' : 'Näringsvärdena'} behöver uppdateras efter en ändring i receptet.</p>}
          <section className="stack">
            <h2>Ingredienser</h2>
            <IngredientList recipe={r} servings={servings} checked={checked} onToggle={(x) => setChecked((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]))} />
          </section>
          <div className="row">
            <button className="btn" onClick={() => setDialog('shopping')}><ShoppingBasket size={20} aria-hidden />Lägg till i inköpslista</button>
            <button className="btn" onClick={() => setDialog('collections')}><FolderPlus size={20} aria-hidden />Samling</button>
            <Link className="btn" to={`/recept/${r.id}/redigera`}><Pencil size={20} aria-hidden />Redigera</Link>
            <Link className="btn" to={`/recept/${r.id}/bilder`}><ImagePlus size={20} aria-hidden />Bilder</Link>
          </div>
        </div>

        <div className="stack" style={{ alignContent: 'start', gap: 28 }}>
          <section className="stack">
            <h2>Gör så här</h2>
            <ol className="steps">
              {r.steps.map((s) => (
                <li key={s.id}>
                  <div className="stack tight">
                    {s.title && <h3>{s.title}</h3>}
                    <RichText text={s.text} recipe={r} servings={servings} />
                    {s.tip && <p className="small muted preline">Tips: {s.tip}</p>}
                    <StepImages recipe={r} stepId={s.id} />
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {general.length > 0 && (
            <section className="stack">
              <h2>Fler bilder</h2>
              <div className="step-pics">{general.map((i) => <figure key={i.id}><RecipeImage recipeId={r.id} image={i} thumb />{i.comment && <figcaption className="small muted">{i.comment}</figcaption>}</figure>)}</div>
            </section>
          )}
          {rec.notes && <section className="stack tight"><h2>Egna anteckningar</h2><p className="note preline wrap">{rec.notes}</p></section>}

          <div className="folds">
            <PriceSection recipe={r} servings={servings} price={price} />
            <NutritionSection recipe={r} nutrition={nutrition} />
            {r.equipment.length > 0 && <details><summary>Utrustning</summary><div>{r.equipment.map((e) => (e.count > 1 ? `${e.count} × ${e.name}` : e.name)).join(', ')}</div></details>}
            <details>
              <summary>Källa och uppgifternas kvalitet</summary>
              <div className="stack tight">
                <p>
                  {SOURCE_TYPE[r.source.type]}{r.source.name && ': '}
                  {r.source.name && <SafeLink href={r.source.url}>{r.source.name}</SafeLink>}
                  {!r.source.name && r.source.url && <>: <SafeLink href={r.source.url}>{r.source.url}</SafeLink></>}
                  {r.source.author && `, ${r.source.author}`}{r.source.page && `, sidan ${r.source.page}`}
                </p>
                {r.source.note && <p className="wrap">{r.source.note}</p>}
                {r.source.processedAt && <p className="small muted">Bearbetat {r.source.processedAt.slice(0, 10)}</p>}
                <p>Källans tidsuppgift: {r.time.originalText ?? 'saknas'}.</p>
                <p>{time.fromPlan ? 'Tiderna ovan är beräknade ur matlagningsplanen för valt portionsantal.' : r.time.basis ?? 'Tiderna ovan kommer från receptfilen.'}</p>
                {r.plan?.basis && planUsable(r) && <p>{r.plan.basis}</p>}
                {quality.length > 0 && <ul style={{ listStyle: 'disc', paddingLeft: 20 }}>{quality.map((q, i) => <li key={i} className="wrap">{q}</li>)}</ul>}
              </div>
            </details>
            <details>
              <summary>Hantera receptet</summary>
              <div className="stack">
                <p className="small muted">{rec.edited ? 'Du har ändrat receptet sedan det importerades.' : 'Receptet är som när det importerades.'}</p>
                <div className="row">
                  <button className="btn" onClick={() => setDialog('original')}>Visa originalet</button>
                  <button className="btn" onClick={() => run(async () => { if (await deliver(await exportRecipes([r.id]))) toast('Receptet är exporterat.') })}>Exportera, till exempel till AI</button>
                  <button
                    className="btn danger"
                    onClick={async () => {
                      if (await ask({ title: `Ta bort ${r.titleSv}?`, body: <p>Receptet, dina bilder och dina anteckningar tas bort från den här enheten. Det går inte att ångra utan en säkerhetskopia.</p>, confirm: 'Ta bort receptet', danger: true }))
                        if (await run(() => deleteRecipes([r.id]), 'Receptet är borttaget.')) nav('/', { replace: true })
                    }}
                  >
                    Ta bort receptet
                  </button>
                </div>
              </div>
            </details>
          </div>
        </div>
      </div>
      {dialog === 'shopping' && <AddToShopping recipe={r} servings={servings} onClose={() => setDialog(null)} />}
      {dialog === 'collections' && <CollectionDialog recipeId={r.id} onClose={() => setDialog(null)} />}
      {dialog === 'original' && <OriginalDialog rec={rec} onClose={() => setDialog(null)} />}
    </article>
  )
}

export function StepImages({ recipe, stepId }: { recipe: Recipe; stepId: string }) {
  const cover = coverOf(recipe)
  const pics = recipe.images.filter((i) => i.stepIds.includes(stepId) && i.id !== cover?.id)
  if (!pics.length) return null
  return (
    <div className="step-pics">
      {pics.map((i) => (
        <figure key={i.id}>
          <RecipeImage recipeId={recipe.id} image={i} />
          {(i.comment || i.placement === 'needsReview') && <figcaption className="small muted">{[i.comment, i.placement === 'needsReview' && 'Osäker placering'].filter(Boolean).join('. ')}</figcaption>}
        </figure>
      ))}
    </div>
  )
}

function CollectionDialog({ recipeId, onClose }: { recipeId: string; onClose: () => void }) {
  const collections = useCollections()
  const [name, setName] = useState('')
  return (
    <Modal title="Lägg i samling" onClose={onClose}>
      <div>
        {collections?.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" checked={c.recipeIds.includes(recipeId)} onChange={() => run(() => toggleInCollection(c.id, recipeId))} />
            <span>{c.name}</span>
          </label>
        ))}
        {collections?.length === 0 && <p className="muted">Du har inga samlingar än.</p>}
      </div>
      <form
        className="row nowrap"
        style={{ alignItems: 'end' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) void run(async () => { await toggleInCollection(await createCollection(name), recipeId); setName('') })
        }}
      >
        <label className="field grow"><span>Ny samling</span><input className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn" disabled={!name.trim()}>Skapa</button>
      </form>
      <button className="btn primary" onClick={onClose}>Klar</button>
    </Modal>
  )
}

function OriginalDialog({ rec, onClose }: { rec: LibraryRecipe; onClose: () => void }) {
  const [orig, setOrig] = useState<Recipe | null>(null)
  useEffect(() => void db.originals.get(rec.id).then((o) => o && setOrig(o.recipe)), [rec.id])
  return (
    <Modal title="Originalet" onClose={onClose}>
      {orig && (
        <>
          <p className="muted">Så här såg receptet ut när det importerades, för {orig.servings.base} portioner.</p>
          <h3>{orig.titleSv}</h3>
          {orig.ingredientGroups.map((g) => (
            <div key={g.id}>
              {g.name && <strong>{g.name}</strong>}
              <ul>{g.ingredients.map((i) => <li key={i.id}><IngredientText ing={i} servings={orig.servings.base} base={orig.servings.base} /></li>)}</ul>
            </div>
          ))}
          <ol className="stack tight">{orig.steps.map((s, n) => <li key={s.id} className="preline">{n + 1}. {plainText(s.text, orig, orig.servings.base)}</li>)}</ol>
          <div className="row">
            <button
              className="btn"
              disabled={!rec.edited && JSON.stringify(rec.recipe.images) === JSON.stringify(orig.images)}
              onClick={async () => {
                onClose()
                if (await ask({
                  title: 'Återställa originalet?',
                  body: <><p>Titel, ingredienser, steg, plan, priser och näring blir som vid importen. Dina ändringar i dem försvinner.</p><p>Egna bilder, anteckningar, favorit och samlingar behålls. Originalets huvudbild visas igen om det hade en.</p></>,
                  confirm: 'Återställ', danger: true,
                })) await run(() => restore(rec.id), 'Originalet är återställt.')
              }}
            >
              Återställ originalet
            </button>
            <button className="btn primary" onClick={onClose}>Stäng</button>
          </div>
        </>
      )}
    </Modal>
  )
}
