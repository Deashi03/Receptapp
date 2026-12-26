import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useNow } from '../components/ui'
import type { Session } from '../domain/planning/session'
import { remindersPassed, timerView } from '../domain/planning/timers'
import { activeSession, updateSession } from '../storage/session'
import { run, useSettings } from './hooks'

interface Value {
  /** undefined = laddar, null = ingen pågående matlagning */
  session: Session | null | undefined
  act: (change: (s: Session, now: number) => Session) => Promise<boolean>
}
const Ctx = createContext<Value>({ session: undefined, act: async () => false })
export const useSession = () => useContext(Ctx)

export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useLiveQuery(activeSession, [])
  const value = useMemo<Value>(
    () => ({
      session,
      act: (change) => (session ? run(() => updateSession(session.id, (s) => change(s, Date.now()))) : Promise.resolve(false)),
    }),
    [session],
  )
  return (
    <Ctx.Provider value={value}>
      {session && <Signals session={session} />}
      {children}
    </Ctx.Provider>
  )
}

let audio: AudioContext | null = null
/** Måste anropas vid en tryckning: webbläsare tillåter inte ljud annars. */
export function unlockSound() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}
function beep(times: number) {
  if (!audio || audio.state !== 'running') return
  for (let i = 0; i < times; i++) {
    const at = audio.currentTime + i * 0.35
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = 880
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.4, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28)
    o.connect(g).connect(audio.destination)
    o.start(at)
    o.stop(at + 0.3)
  }
}

/**
 * Ljud och vibration medan appen är öppen. Det som hände medan appen var borta
 * spelas inte upp i efterhand: bara händelser mellan två täta avläsningar räknas.
 */
function Signals({ session }: { session: Session }) {
  const now = useNow()
  const settings = useSettings()
  const last = useRef(now)
  useEffect(() => {
    const before = last.current
    last.current = now
    if (now - before > 5000 || now <= before || !settings) return
    const due = session.timers.some((t) => timerView(t, before).phase === 'running' && timerView(t, now).phase === 'elapsed')
    const reminder = session.timers.some((t) => remindersPassed(t, now) > remindersPassed(t, before))
    if (!due && !reminder) return
    if (settings.sound) beep(due ? 3 : 1)
    if (settings.vibrate) navigator.vibrate?.(due ? [250, 120, 250] : 120)
  }, [now, session, settings])
  return null
}
