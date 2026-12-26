import { strFromU8, strToU8, unzip, zip, type AsyncZippable } from 'fflate'
import { UserError } from './db'

const MB = 1024 * 1024
export const LIMITS = {
  zipBytes: 400 * MB,
  totalBytes: 800 * MB,
  jsonBytes: 5 * MB,
  imageBytes: 25 * MB,
  entries: 20000,
  /** Högsta tillåtna packningsgrad för filer över 1 MB. */
  ratio: 200,
}

const IGNORED = /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|\._)/
const ALLOWED = /\.(json|txt|md|jpe?g|png|webp)$/i

export function unsafePath(p: string): boolean {
  return p.length > 300 || p.startsWith('/') || /^[a-z]:/i.test(p) || /[\\\0]/.test(p) || p.split('/').some((s) => s === '..' || s === '.')
}

export interface Unzipped {
  files: Map<string, Uint8Array>
  ignored: string[]
}

export async function readZip(bytes: Uint8Array): Promise<Unzipped> {
  if (bytes.length > LIMITS.zipBytes) throw new UserError(`Filen är större än ${LIMITS.zipBytes / MB} MB.`)
  let total = 0
  let count = 0
  let problem: string | null = null
  const ignored: string[] = []
  const seen = new Set<string>()
  const raw = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      bytes,
      {
        // Allt kontrolleras innan något packas upp.
        filter: (f) => {
          if (problem) return false
          if (++count > LIMITS.entries) problem = 'Paketet innehåller för många filer.'
          else if (unsafePath(f.name)) problem = `Paketet innehåller en otillåten sökväg och har avvisats: ${f.name.slice(0, 80)}`
          else if (seen.has(f.name)) problem = `Paketet innehåller samma fil två gånger: ${f.name.slice(0, 80)}`
          if (problem || f.name.endsWith('/') || IGNORED.test(f.name)) return false
          seen.add(f.name)
          if (!ALLOWED.test(f.name)) {
            ignored.push(f.name)
            return false
          }
          const max = /\.(json|txt|md)$/i.test(f.name) ? LIMITS.jsonBytes : LIMITS.imageBytes
          total += f.originalSize
          if (f.originalSize > max) problem = `Filen ${f.name.slice(0, 80)} är för stor (högst ${max / MB} MB).`
          else if (f.originalSize > MB && f.originalSize / Math.max(1, f.size) > LIMITS.ratio) problem = `Filen ${f.name.slice(0, 80)} är orimligt hårt packad och har avvisats.`
          else if (total > LIMITS.totalBytes) problem = `Paketet är för stort uppackat (högst ${LIMITS.totalBytes / MB} MB).`
          return !problem
        },
      },
      (err, data) => (err ? reject(err) : resolve(data)),
    )
  }).catch(() => {
    throw new UserError(problem ?? 'Filen är skadad eller är inte en giltig ZIP-fil.')
  })
  if (problem) throw new UserError(problem)
  let files = new Map(Object.entries(raw))
  // Vanligt när man packar en mapp: allt ligger i en gemensam rotmapp.
  if (!files.has('manifest.json')) {
    const roots = new Set([...files.keys()].map((k) => k.split('/')[0]))
    const root = [...roots][0]
    if (roots.size === 1 && files.has(`${root}/manifest.json`)) files = new Map([...files].map(([k, v]) => [k.slice(root.length + 1), v]))
  }
  return { files, ignored }
}

export function parseJson(bytes: Uint8Array, name: string): unknown {
  if (bytes.length > LIMITS.jsonBytes) throw new UserError(`${name} är för stor.`)
  try {
    return JSON.parse(strFromU8(bytes).replace(/^\uFEFF/, ''))
  } catch {
    throw new UserError(`${name} är inte giltig JSON.`)
  }
}

export function writeZip(files: Map<string, Uint8Array | string>): Promise<Uint8Array> {
  const input: AsyncZippable = {}
  for (const [k, v] of files) input[k] = typeof v === 'string' ? strToU8(v) : [v, { level: 0 }]
  return new Promise((resolve, reject) => zip(input, { level: 6 }, (e, d) => (e ? reject(e) : resolve(d))))
}
