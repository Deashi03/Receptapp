import { SESSION_VERSION, type Session } from '../domain/planning/session'
import { db } from './db'

/** Högst en matlagning åt gången. Okända framtida versioner lämnas orörda men visas inte. */
export async function activeSession(): Promise<Session | null> {
  const all = await db.sessions.toArray()
  return all.find((s) => s.schemaVersion === SESSION_VERSION) ?? null
}

export async function startSession(s: Session): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    await db.sessions.clear()
    await db.sessions.add(s)
  })
}

/** Läser senaste läget, ändrar och skriver i samma transaktion. Handlingar går därför inte förlorade. */
export async function updateSession(id: string, change: (s: Session) => Session): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const cur = await db.sessions.get(id)
    if (cur) await db.sessions.put(change(cur))
  })
}

/** Avslut raderar sessionen helt. Ingen tillagningshistorik sparas. */
export const endSession = (id: string) => db.sessions.delete(id)
