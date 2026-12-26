import { useLiveQuery } from 'dexie-react-hooks'
import { toast } from '../components/ui'
import { db, storageMessage } from '../storage/db'
import { getSettings } from '../storage/library'

export const useLibrary = () => useLiveQuery(() => db.recipes.toArray(), [])
export const useCollections = () => useLiveQuery(() => db.collections.orderBy('order').toArray(), [])
export const useSettings = () => useLiveQuery(getSettings, [])
/** undefined = laddar, null = finns inte */
export const useRecipe = (id: string) => useLiveQuery(async () => (await db.recipes.get(id)) ?? null, [id])

/** Kör en ändring och visar ett begripligt fel om den misslyckas. */
export async function run(action: () => Promise<unknown>, done?: string): Promise<boolean> {
  try {
    await action()
    if (done) toast(done)
    return true
  } catch (e) {
    console.error(e)
    toast(storageMessage(e))
    return false
  }
}
