import { useCallback } from 'react'
import { useNavigate } from 'react-router'

/**
 * "Tillbaka" går till sidan man kom ifrån. Sidor som bara är ett arbetsläge för receptet
 * (redigera, bilder, starta, laga) leder alltid till receptet, och hoppas över när man
 * redan lämnat dem, så att tillbaka från receptet aldrig öppnar dem igen.
 */
const KEY = 'receptapp-historik'
const read = (): string[] => {
  try {
    const x: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(x) ? x.map(String) : []
  } catch {
    return []
  }
}
const position = (): number => (window.history.state as { idx?: number } | null)?.idx ?? 0

export function rememberPage(pathname: string) {
  const pages = read().slice(0, position())
  pages[position()] = pathname
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Array.from(pages, (p) => p ?? '')))
  } catch {
    // Utan sessionslagring går tillbaka till överordnad sida i stället.
  }
}

const isWorkMode = (p: string) => p === '/laga' || /^\/recept\/[^/]+\/(redigera|bilder|starta)$/.test(p)

export function parentOf(pathname: string): string {
  const recipe = /^(\/recept\/[^/]+)\/.+$/.exec(pathname)
  if (recipe) return recipe[1]
  if (/^\/samlingar\/.+/.test(pathname)) return '/samlingar'
  return '/'
}

/** Antal steg bakåt i historiken, eller null när det inte finns någon tidigare sida i appen. */
export function stepsBack(pages: string[], at: number, pathname: string): number | null {
  for (let i = at - 1; i >= 0; i--) if (pages[i] && pages[i] !== pathname && !isWorkMode(pages[i])) return i - at
  return null
}

export function useGoBack(): (pathname: string) => void {
  const nav = useNavigate()
  return useCallback(
    (pathname) => {
      // Från ett arbetsläge går man alltid till receptet. Då kan osparade ändringar också fångas säkert.
      const n = isWorkMode(pathname) ? null : stepsBack(read(), position(), pathname)
      if (n !== null) void nav(n)
      else void nav(parentOf(pathname), { replace: true })
    },
    [nav],
  )
}
