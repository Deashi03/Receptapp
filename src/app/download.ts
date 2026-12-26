import type { ExportFile } from '../storage/exportPackage'

const isApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/**
 * Lämnar över en fil. På iPhone och iPad används delningsmenyn, där "Spara i Filer" finns.
 * Returnerar false om användaren avbröt.
 */
export async function deliver(f: ExportFile): Promise<boolean> {
  const file = new File([f.bytes as Uint8Array<ArrayBuffer>], f.name, { type: f.mime })
  if (isApple() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      // Delning kan nekas om förberedelsen tog lång tid. Då laddas filen ner i stället.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = f.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

/** En av appens egna filer, t.ex. AI-instruktionen. Finns även offline. */
export async function deliverOwn(name: string): Promise<boolean> {
  const res = await fetch(`./ai/${name}`)
  if (!res.ok) throw new Error('missing')
  const type = name.endsWith('.zip') ? 'application/zip' : name.endsWith('.json') ? 'application/json' : 'text/markdown'
  return deliver({ name, bytes: new Uint8Array(await res.arrayBuffer()), mime: type })
}
