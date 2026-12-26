import { useEffect, useRef, useState } from 'react'
import type { RecipeImage as Meta } from '../domain/recipe/schema'
import { getImage } from '../storage/library'

/** Laddar en bild ur lokal lagring först när den närmar sig skärmen, och släpper den igen. */
export function RecipeImage({ recipeId, image, thumb = false, fit }: { recipeId: string; image: Meta; thumb?: boolean; fit?: 'contain' }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '400px' })
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    if (!near) return
    let made: string | null = null
    let gone = false
    getImage(recipeId, image.id)
      .then((s) => {
        if (gone) return
        if (!s) return setMissing(true)
        const useThumb = thumb && s.thumb
        made = URL.createObjectURL(new Blob([useThumb ? s.thumb! : s.data], { type: useThumb ? s.thumbMime! : s.mime }))
        setUrl(made)
      })
      .catch(() => !gone && setMissing(true))
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [near, recipeId, image.id, thumb])

  return (
    <div className={`pic ${missing ? 'none' : ''}`} ref={box}>
      {missing ? 'Bilden kunde inte läsas' : url && <img src={url} alt={image.altSv ?? ''} style={fit && { objectFit: fit }} onError={() => setMissing(true)} />}
    </div>
  )
}
