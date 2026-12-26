/** Kontrollerar receptpaket utan att öppna appen: npm run validate-package -- fil.zip */
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { previewImport } from '../src/storage/importPackage'

const files = process.argv.slice(2)
if (!files.length) {
  console.error('Användning: npm run validate-package -- <fil.zip | recept.json> …')
  process.exit(2)
}
let bad = false
for (const f of files) {
  try {
    const p = await previewImport(new Blob([readFileSync(f)]))
    if (p.type !== 'package' && p.type !== 'backup') {
      console.log(`${f}: giltig (${p.type})`)
      continue
    }
    for (const w of p.warnings) console.log(`${f}: ${w}`)
    for (const c of p.candidates) {
      if (c.errors.length) bad = true
      console.log(`${c.errors.length ? 'FEL' : 'OK '} ${c.title}, ${c.images.size} bilder`)
      for (const e of c.errors) console.log(`    fel: ${e}`)
      for (const w of c.warnings) console.log(`    varning: ${w}`)
    }
  } catch (e) {
    bad = true
    console.error(`${f}: ${(e as Error).message}`)
  }
}
process.exit(bad ? 1 : 0)
