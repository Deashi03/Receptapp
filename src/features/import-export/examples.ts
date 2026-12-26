import { run } from '../../app/hooks'
import { previewImport, runImport } from '../../storage/importPackage'

export const installExamples = () =>
  run(async () => {
    const res = await fetch('./ai/exempelpaket.zip')
    const p = await previewImport(await res.blob())
    if (p.type === 'package') await runImport(p, new Map())
  }, 'Exempelrecepten är tillagda. Du tar bort dem i Inställningar.')
