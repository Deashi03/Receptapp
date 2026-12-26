import { Bookmark } from 'lucide-react'
import { memo } from 'react'
import { Link } from 'react-router'
import { RecipeImage } from '../../components/RecipeImage'
import { kr } from '../../domain/pricing/pricing'
import { coverOf } from '../../domain/recipe/edit'
import { formatMinutes } from '../../domain/recipe/time'
import type { Indexed } from '../../domain/search/search'
import type { LibraryRecipe } from '../../storage/db'
import { setFavorite } from '../../storage/library'
import { run } from '../../app/hooks'

export const FavoriteButton = ({ rec, className = '' }: { rec: LibraryRecipe; className?: string }) => (
  <button
    className={`icon-btn ${className}`}
    aria-pressed={rec.favorite}
    aria-label={rec.favorite ? `Ta bort ${rec.recipe.titleSv} från favoriter` : `Spara ${rec.recipe.titleSv} som favorit`}
    onClick={() => run(() => setFavorite(rec.id, !rec.favorite))}
  >
    <Bookmark size={22} />
  </button>
)

export const RecipeCard = memo(function RecipeCard({ rec, ix, extra }: { rec: LibraryRecipe; ix: Indexed; extra?: string }) {
  const r = rec.recipe
  const cover = coverOf(r)
  const facts = [
    ix.time.totalMin !== null && formatMinutes(ix.time.totalMin),
    ix.pricePerServing !== null && `${kr(ix.pricePerServing)}/port`,
    extra,
  ].filter(Boolean)
  return (
    <li className="card">
      <Link to={`/recept/${r.id}`}>
        {cover ? <RecipeImage recipeId={r.id} image={{ ...cover, altSv: '' }} thumb /> : <div className="pic none">{r.categories.dishType[0] ?? r.categories.mainIngredient[0] ?? 'Recept'}</div>}
        <div>
          <h3>{r.titleSv}</h3>
          {facts.length > 0 && <p className="small muted">{facts.join(', ')}</p>}
        </div>
      </Link>
      <FavoriteButton rec={rec} className="fav" />
    </li>
  )
})
