import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** Skriver sw.js med en lista över byggets egna filer, så att appen fungerar offline. */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'receptapp-service-worker',
    apply: 'build',
    configResolved: (c) => void (outDir = c.build.outDir),
    async closeBundle() {
      const { readdir, writeFile, readFile } = await import('node:fs/promises')
      const files = (await readdir(outDir, { recursive: true, withFileTypes: true }))
        .filter((f) => f.isFile())
        .map((f) => `${f.parentPath}/${f.name}`.slice(outDir.length + 1))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(await readFile(`${outDir}/${f}`))
      const template = await readFile(new URL('./src/app/sw.js', import.meta.url), 'utf8')
      await writeFile(
        `${outDir}/sw.js`,
        template.replace('__VERSION__', `${version}-${hash.digest('hex').slice(0, 10)}`).replace('__FILES__', JSON.stringify(files)),
      )
    },
  }
}

/** Bara i det färdiga bygget: utvecklingsserverns snabbladdning kräver inline-skript. */
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"
const contentSecurityPolicy: Plugin = {
  name: 'receptapp-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
}

export default defineConfig({
  // Relativa sökvägar: samma bygge fungerar på GitHub Pages (/Receptapp/) och på en egen domän.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), contentSecurityPolicy, serviceWorker()],
})
