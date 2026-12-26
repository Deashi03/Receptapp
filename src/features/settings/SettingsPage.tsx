import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { deliver } from '../../app/download'
import { run, useLibrary, useSettings } from '../../app/hooks'
import { ask, Field, toast } from '../../components/ui'
import type { Tempo } from '../../domain/planning/schedule'
import { exportBackup, markBackupDone } from '../../storage/exportPackage'
import { deleteRecipes, saveSettings } from '../../storage/library'
import { AiKit } from '../import-export/ImportPage'

export const TEMPO: Record<Tempo, string> = { fast: 'Snabb', normal: 'Normal', calm: 'Lugn' }

export function SettingsPage() {
  const s = useSettings()
  const lib = useLibrary()
  const [storage, setStorage] = useState<{ usage: number; persisted: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, p]) => setStorage({ usage: e?.usage ?? 0, persisted: !!p }), () => {})
  }, [])
  if (!s || !lib) return <div className="page narrow" aria-busy="true" />
  const examples = lib.filter((r) => r.recipe.isExample)
  return (
    <div className="page narrow">
      <h1>Inställningar</h1>

      <section className="stack">
        <h2>Säkerhetskopia</h2>
        <p>Recepten finns bara i den här webbläsaren på den här enheten. De kan försvinna om du rensar webbdata eller tar bort appen, och de synkas inte till andra enheter. Spara en kopia ibland, och alltid innan du byter enhet.</p>
        <p className="small muted">{s.lastBackupAt ? `Senaste kopian: ${new Date(s.lastBackupAt).toLocaleDateString('sv-SE', { dateStyle: 'long' })}.` : 'Du har inte sparat någon kopia än.'}</p>
        <div className="row">
          <button className="btn primary" disabled={busy || !lib.length} onClick={async () => {
            setBusy(true)
            await run(async () => { if (await deliver(await exportBackup())) { await markBackupDone(); toast('Säkerhetskopian är skapad.') } })
            setBusy(false)
          }}>{busy ? 'Skapar kopian…' : 'Spara säkerhetskopia'}</button>
          <Link className="btn" to="/importera">Återställ från kopia</Link>
        </div>
        <details>
          <summary>Vad ingår i kopian?</summary>
          <div className="stack tight"><p>Alla recept med dina ändringar, originalversionerna, alla bilder, anteckningar, favoriter, samlingar, inköpslistan och inställningarna.</p><p>En pågående matlagning och dess timers ingår inte. Priser på inköpslistans rader ingår inte heller, men priserna i recepten gör det.</p></div>
        </details>
        {storage && (
          <div className="row">
            <p className="small muted grow">Använder ungefär {Math.max(1, Math.round(storage.usage / 1e6))} MB. {storage.persisted ? 'Webbläsaren har lovat att inte rensa lagringen automatiskt.' : 'Webbläsaren kan rensa lagringen om enheten får ont om plats.'}</p>
            {!storage.persisted && !!navigator.storage?.persist && (
              <button className="btn" onClick={async () => { const ok = await navigator.storage.persist(); setStorage({ ...storage, persisted: ok }); toast(ok ? 'Lagringen är nu skyddad mot automatisk rensning.' : 'Webbläsaren sa nej. Det går ofta bättre när appen ligger på hemskärmen.') }}>Skydda lagringen</button>
            )}
          </div>
        )}
      </section>

      <section className="stack section">
        <h2>Matlagning</h2>
        <div className="form-grid">
          <Field label="Portioner som standard">
            <select className="input" value={s.servings} onChange={(e) => saveSettings({ servings: Number(e.target.value) })}>
              <option value={0}>Som i receptet</option>
              {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n} portioner</option>)}
            </select>
          </Field>
          <Field label="Arbetstempo">
            <select className="input" value={s.tempo} onChange={(e) => saveSettings({ tempo: e.target.value as Tempo })}>
              {Object.entries(TEMPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        <p className="small muted">Tempot ändrar bara uppskattad tid för att skära, blanda och förbereda. Kok- och ugnstider ändras aldrig.</p>
        <div>
          <label className="check"><input type="checkbox" checked={s.sound} onChange={(e) => saveSettings({ sound: e.target.checked })} /><span>Ljud när en timer går ut</span></label>
          <label className="check"><input type="checkbox" checked={s.vibrate} onChange={(e) => saveSettings({ vibrate: e.target.checked })} /><span>Vibration, där enheten stöder det</span></label>
        </div>
        <p className="small muted">Ljud och vibration fungerar bara medan appen är öppen. Tiden räknas ändå rätt när den varit stängd. Den bygger på enhetens klocka.</p>
      </section>

      <Staples value={s.staples} />

      <AiKit />

      <section className="stack section">
        <h2>Om appen</h2>
        <p>Receptapp {__APP_VERSION__}. Inga konton, ingen statistik och inga recept skickas någonstans.</p>
        {examples.length > 0 && (
          <div><button className="btn danger" onClick={async () => {
            if (await ask({ title: 'Ta bort exempelrecepten?', body: <p>{examples.map((e) => e.recipe.titleSv).join(', ')}</p>, confirm: 'Ta bort', danger: true })) await run(() => deleteRecipes(examples.map((e) => e.id)), 'Exempelrecepten är borttagna.')
          }}>Ta bort exempelrecepten</button></div>
        )}
      </section>
    </div>
  )
}

function Staples({ value }: { value: string[] }) {
  const [t, setT] = useState(value.join(', '))
  return (
    <section className="stack section">
      <h2>Basvaror hemma</h2>
      <Field label="Räknas alltid som hemma i råvarusökningen, med komma emellan">
        <textarea className="input" value={t} onChange={(e) => setT(e.target.value)} onBlur={() => void saveSettings({ staples: t.split(',').map((x) => x.trim()).filter(Boolean) })} />
      </Field>
    </section>
  )
}
