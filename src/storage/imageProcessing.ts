import { UserError } from './db'

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

/** Avgör filtyp från innehållet, aldrig från filnamnet. */
export function sniffImage(b: Uint8Array): ImageMime | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  const ascii = (from: number) => String.fromCharCode(...b.slice(from, from + 4))
  if (b.length > 12 && ascii(0) === 'RIFF' && ascii(8) === 'WEBP') return 'image/webp'
  return null
}

export const extensionFor = (mime: string): string => (mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg')

const canDecode = () => typeof createImageBitmap === 'function' && typeof document !== 'undefined'

async function encode(source: ImageBitmap, maxSide: number, quality: number): Promise<ArrayBuffer> {
  const k = Math.min(1, maxSide / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * k))
  canvas.height = Math.max(1, Math.round(source.height * k))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new UserError('Webbläsaren kunde inte bearbeta bilden.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality))
  if (!blob) throw new UserError('Webbläsaren kunde inte bearbeta bilden.')
  return blob.arrayBuffer()
}

async function decode(data: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(data, { imageOrientation: 'from-image' })
  } catch {
    throw new UserError('Bilden kunde inte läsas. Använd JPEG, PNG eller WebP.')
  }
}

export interface ProcessedImage {
  mime: string
  data: ArrayBuffer
  thumb: ArrayBuffer | null
  thumbMime: string | null
}

/** Egna foton: rätt orientering, högst 1 800 px, och utan metadata som GPS-position. */
export async function processPhoto(file: Blob): Promise<ProcessedImage> {
  if (file.size > 60 * 1024 * 1024) throw new UserError('Bilden är större än 60 MB.')
  const bmp = await decode(file)
  try {
    return { mime: 'image/jpeg', data: await encode(bmp, 1800, 0.86), thumb: await encode(bmp, 640, 0.8), thumbMime: 'image/jpeg' }
  } finally {
    bmp.close()
  }
}

/** Bilder ur ett paket behålls som de är. En skadad bild ger fel, en miniatyr skapas när det går. */
export async function processImported(bytes: Uint8Array, mime: ImageMime): Promise<ProcessedImage> {
  const data = bytes.slice().buffer as ArrayBuffer
  if (!canDecode()) return { mime, data, thumb: null, thumbMime: null }
  const bmp = await decode(new Blob([data], { type: mime }))
  try {
    return { mime, data, thumb: await encode(bmp, 640, 0.8), thumbMime: 'image/jpeg' }
  } finally {
    bmp.close()
  }
}
