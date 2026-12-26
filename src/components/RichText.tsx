import type { Recipe } from '../domain/recipe/schema'
import { renderText } from '../domain/recipe/text'

/** Instruktion med skalade mängder i texten. Allt visas som ren text, aldrig som HTML. */
export const RichText = ({ text, recipe, servings, className }: { text: string; recipe: Recipe; servings: number; className?: string }) => (
  <p className={`preline wrap ${className ?? ''}`}>
    {renderText(text, recipe, servings).map((p, i) => (p.type === 'text' ? p.text : <span key={i} className="amount">{p.text}</span>))}
  </p>
)
