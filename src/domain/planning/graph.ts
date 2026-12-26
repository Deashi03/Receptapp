import { allIngredients, type Plan, type Recipe, type Task } from '../recipe/schema'
import { tokensIn } from '../recipe/text'

export interface PlanCheck {
  errors: string[]
  warnings: string[]
}

/** Topologisk ordning, eller null om grafen har en cykel. */
export function topologicalOrder(tasks: Task[]): Task[] | null {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const left = new Map(tasks.map((t) => [t.id, new Set(t.dependencies.filter((d) => byId.has(d)))]))
  const order: Task[] = []
  while (left.size) {
    const free = [...left].filter(([, deps]) => deps.size === 0).map(([id]) => id)
    if (!free.length) return null
    for (const id of free) {
      left.delete(id)
      order.push(byId.get(id)!)
    }
    for (const deps of left.values()) for (const id of free) deps.delete(id)
  }
  return order
}

export function validatePlan(recipe: Recipe): PlanCheck {
  const plan = recipe.plan
  const errors: string[] = []
  const warnings: string[] = []
  if (!plan) return { errors: ['Plan saknas.'], warnings }
  const ids = new Set(plan.tasks.map((t) => t.id))
  const steps = new Set(recipe.steps.map((s) => s.id))
  const ings = new Set(allIngredients(recipe).map((i) => i.id))
  const resources = new Map(plan.resources.map((r) => [r.id, r]))
  if (ids.size !== plan.tasks.length) errors.push('Två moment har samma ID.')
  if (resources.size !== plan.resources.length) errors.push('Två resurser har samma ID.')
  for (const t of plan.tasks) {
    for (const d of t.dependencies) if (!ids.has(d)) errors.push(`"${t.name}" väntar på ett moment som inte finns (${d}).`)
    if (t.dependencies.includes(t.id)) errors.push(`"${t.name}" väntar på sig självt.`)
    for (const s of t.stepIds) if (!steps.has(s)) errors.push(`"${t.name}" hänvisar till ett steg som inte finns (${s}).`)
    for (const x of tokensIn(t.instruction)) if (!ings.has(x.id)) errors.push(`"${t.name}" hänvisar till en ingrediens som inte finns (${x.id}).`)
    for (const r of t.resources) {
      const res = resources.get(r.resourceId)
      if (!res) errors.push(`"${t.name}" behöver en resurs som inte finns (${r.resourceId}).`)
      else if (r.count > res.count) errors.push(`"${t.name}" behöver ${r.count} ${res.name.toLowerCase()} men planen har ${res.count}.`)
    }
    if (new Set(t.resources.map((r) => r.resourceId)).size !== t.resources.length) errors.push(`"${t.name}" anger samma resurs flera gånger.`)
    if (t.durationMaxSec !== null && t.durationMaxSec < t.durationSec) errors.push(`"${t.name}" har ett ogiltigt tidsintervall.`)
    if (t.kind === 'passive' && t.attention === 'hands-on') errors.push(`"${t.name}" är passivt men kräver händerna hela tiden.`)
    if (t.kind === 'passive' && t.durationSec === 0) errors.push(`"${t.name}" är passivt men saknar tid.`)
    if (t.timeScaling === 'batch' && !t.batchServings) warnings.push(`"${t.name}" lagas i omgångar men antal portioner per omgång saknas.`)
    if (t.kind === 'passive' && !t.readyCondition) warnings.push(`"${t.name}" saknar beskrivning av när det är klart.`)
  }
  if (!topologicalOrder(plan.tasks)) errors.push('Momenten väntar på varandra i en cirkel.')
  const covered = new Set(plan.tasks.flatMap((t) => t.stepIds))
  const uncovered = recipe.steps.filter((s) => !covered.has(s.id))
  if (uncovered.length) warnings.push(`Matlagningsplanen täcker inte alla steg: ${uncovered.map((s) => s.title ?? s.id).join(', ')}.`)
  return { errors: [...new Set(errors)], warnings }
}

export const planUsable = (recipe: Recipe): boolean =>
  !!recipe.plan && !recipe.plan.needsReview && validatePlan(recipe).errors.length === 0

/** Längsta väg till slutet, inklusive momentets egen tid. */
export function criticalTails(tasks: Task[], duration: (t: Task) => number): Map<string, number> {
  const order = topologicalOrder(tasks) ?? tasks
  const tail = new Map<string, number>()
  for (const t of [...order].reverse()) {
    const next = tasks.filter((x) => x.dependencies.includes(t.id)).map((x) => tail.get(x.id) ?? 0)
    tail.set(t.id, duration(t) + Math.max(0, ...next))
  }
  return tail
}

export function dependents(plan: Plan, id: string): Task[] {
  const out = new Map<string, Task>()
  const visit = (x: string) => {
    for (const t of plan.tasks)
      if (t.dependencies.includes(x) && !out.has(t.id)) {
        out.set(t.id, t)
        visit(t.id)
      }
  }
  visit(id)
  return [...out.values()]
}
