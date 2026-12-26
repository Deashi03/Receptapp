export function formatMinutes(min: number | null): string {
  if (min === null) return 'Okänd tid'
  const m = Math.max(1, Math.round(min))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (h >= 24) {
    const d = Math.floor(h / 24)
    return h % 24 ? `${d} dygn ${h % 24} tim` : `${d} dygn`
  }
  return rest ? `${h} tim ${rest} min` : `${h} tim`
}

/** mm:ss, eller t:mm:ss över en timme. */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export const timeOfDay = (ms: number) => new Date(ms).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
