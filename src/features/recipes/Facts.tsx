import { useMemo, useState } from 'react'
import { SafeLink } from '../../components/SafeLink'
import { formatQuantity, num } from '../../domain/ingredients/scaling'
import type { NutritionResult } from '../../domain/nutrition/nutrition'
import { calculatePrice, kr, SCENARIO_SERVINGS, type PriceLine, type PriceResult } from '../../domain/pricing/pricing'
import { NUTRIENT, STATUS } from '../../domain/recipe/labels'
import { allIngredients, type Nutrient, type Recipe } from '../../domain/recipe/schema'

const REASON: Record<PriceLine['status'], string> = {
  priced: '',
  missing: 'Prisuppgift saknas',
  stale: 'Behöver uppdateras',
  incompatible: 'Går inte att räkna om till förpackningens enhet',
  unquantified: 'Mängden saknas i receptet',
  excluded: 'Ingår inte (valfritt eller efter smak)',
}
const STATE: Record<PriceResult['status'], string> = { complete: '', partial: 'Delsumma', estimate: 'Importerat', missing: 'Uppgift saknas' }

export function PriceSection({ recipe, servings, price }: { recipe: Recipe; servings: number; price: PriceResult }) {
  const all = useMemo(() => {
    const n = [...new Set([...SCENARIO_SERVINGS, servings])].sort((a, b) => a - b)
    return n.map((s) => calculatePrice(recipe, s))
  }, [recipe, servings])
  const val = (n: number | null) => (n === null ? '–' : kr(n))
  return (
    <details>
      <summary>Pris</summary>
      <div className="stack">
        <table>
          <thead><tr><th>Portioner</th><th className="r">Ingredienser</th><th className="r">Per portion</th><th className="r">Inköp</th></tr></thead>
          <tbody className="num">
            {all.map((p) => (
              <tr key={p.servings} className={p.servings === servings ? 'current' : ''}>
                <td>{p.servings}{STATE[p.status] && <span className="small muted"><br />{STATE[p.status]}</span>}</td>
                <td className="r">{val(p.ingredientCost)}</td>
                <td className="r">{p.perServing === null ? '–' : kr(p.perServing, 1)}</td>
                <td className="r">{val(p.purchaseCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">Ingredienser är värdet av det som används. Inköp är hela förpackningar om inget finns hemma. Allt är uppskattningar{price.isExample ? ', här med påhittade exempelpriser' : ''}.</p>
        {price.estimateBasis && <p className="small">Importerad uppskattning: {price.estimateBasis}</p>}
        {price.missing.length > 0 && <p className="small">{price.status === 'missing' ? 'För lite underlag för att räkna ut ett pris.' : 'Delvis beräknat. Beloppen är delsummor, det verkliga priset är högre.'} Pris eller mängd saknas för: {price.missing.join(', ')}.</p>}
        {price.status !== 'missing' && <p className="small">Butik: {price.stores.join(', ')}. {price.oldestDate ? `Äldsta prisdatum: ${price.oldestDate.slice(0, 10)}.` : 'Prisdatum saknas.'}</p>}
        <details className="panel" style={{ paddingBlock: 2 }}>
          <summary>Underlag per vara</summary>
          <ul className="list small">
            {price.lines.map((l) => (
              <li key={l.ingredientId}>
                <strong>{l.name}</strong>{' '}
                {l.choice ? (
                  <>
                    {kr(l.choice.ingredientCost, 2)}
                    <br />
                    {l.choice.packages.map((p) => `${p.count} × ${formatQuantity(p.amount, null, p.unit)}${p.unit === 'st' ? ' st' : ''} à ${kr(p.priceSek, 2)}`).join(' + ')}
                    <br />
                    <span className="muted">
                      <SafeLink href={l.price!.url}>{l.price!.productName}</SafeLink>, {l.price!.store ?? 'butik ej angiven'}, {l.price!.date?.slice(0, 10) ?? 'datum saknas'}. {STATUS[l.price!.status]}.
                      {l.price!.sourceNote && ` ${l.price!.sourceNote}`}
                    </span>
                  </>
                ) : <span className="muted">{REASON[l.status]}</span>}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </details>
  )
}

export function NutritionSection({ recipe, nutrition }: { recipe: Recipe; nutrition: NutritionResult }) {
  const [whole, setWhole] = useState(false)
  const missing = [...new Set(Object.values(nutrition.values).filter((v) => v.status === 'partial').flatMap((v) => v.missing))]
  const sources = allIngredients(recipe).filter((i) => i.nutrition)
  return (
    <details>
      <summary>Näringsvärden</summary>
      <div className="stack">
        <div className="seg" role="group" aria-label="Visa näring för">
          <button aria-pressed={!whole} onClick={() => setWhole(false)}>Per portion</button>
          <button aria-pressed={whole} onClick={() => setWhole(true)}>Hela satsen</button>
        </div>
        <table>
          <tbody className="num">
            {(Object.keys(NUTRIENT) as Nutrient[]).map((n) => {
              const v = nutrition.values[n]
              const x = whole ? v.total : v.perServing
              return (
                <tr key={n}>
                  <td>{NUTRIENT[n].label}</td>
                  <td className="r">
                    {x === null ? <span className="muted">Uppgift saknas</span> : `${v.status === 'partial' ? 'minst ' : ''}${num(x, NUTRIENT[n].decimals)} ${NUTRIENT[n].unit}`}
                    {v.status === 'partial' && <span className="small muted"><br />Delvis beräknat</span>}
                    {v.status === 'estimate' && <span className="small muted"><br />Importerat</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="small muted">Uppskattade värden{nutrition.isExample ? ' från påhittade exempeldata' : ''}. Tillagning, spill och valt märke påverkar.</p>
        {nutrition.estimateSource && <p className="small">Importerat från: {nutrition.estimateSource}</p>}
        {missing.length > 0 && <p className="small">Ofullständigt underlag för: {missing.join(', ')}.</p>}
        {nutrition.excluded.length > 0 && <p className="small">Valfritt eller efter smak, räknas inte: {nutrition.excluded.join(', ')}.</p>}
        {nutrition.mixedForms && <p className="small">Underlaget blandar råa och tillagade råvaror. Summan är därför mer osäker.</p>}
        {sources.length > 0 && (
          <details className="panel" style={{ paddingBlock: 2 }}>
            <summary>Källor per råvara</summary>
            <ul className="list small">
              {sources.map((i) => (
                <li key={i.id}>
                  <strong>{i.name}</strong>, per {num(i.nutrition!.basis.amount)} {i.nutrition!.basis.unit}
                  {i.nutrition!.form !== 'unknown' && ` ${i.nutrition!.form === 'raw' ? 'rå' : 'tillagad'} vara`}
                  <br />
                  <span className="muted">
                    <SafeLink href={i.nutrition!.url}>{i.nutrition!.sourceName ?? 'Källa ej angiven'}</SafeLink>, {i.nutrition!.date?.slice(0, 10) ?? 'datum saknas'}. {i.nutrition!.stale ? 'Behöver uppdateras' : STATUS[i.nutrition!.status]}.
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </details>
  )
}
