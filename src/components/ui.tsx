import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

// Dialoger och korta meddelanden, åtkomliga från hela appen.

interface Ask {
  title: string
  body?: ReactNode
  confirm: string
  cancel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
interface Toast {
  text: string
  action?: { label: string; run: () => void }
  sticky?: boolean
}
let state: { ask: Ask | null; toast: Toast | null } = { ask: null, toast: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export function ask(q: Omit<Ask, 'resolve'>): Promise<boolean> {
  state.ask?.resolve(false)
  return new Promise((resolve) => set({ ask: { ...q, resolve } }))
}
let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(text: string, action?: Toast['action'], sticky = false) {
  clearTimeout(toastTimer)
  set({ toast: { text, action, sticky } })
  if (!sticky) toastTimer = setTimeout(() => set({ toast: null }), action ? 8000 : 4500)
}

export function Overlays() {
  const { ask: q, toast: t } = useSyncExternalStore(subscribe, () => state)
  const close = (ok: boolean) => {
    q?.resolve(ok)
    set({ ask: null })
  }
  return (
    <>
      {q && (
        <Modal title={q.title} onClose={() => close(false)}>
          {q.body && <div className="stack tight">{q.body}</div>}
          <div className="row">
            <button className={`btn ${q.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>{q.confirm}</button>
            <button className="btn quiet" onClick={() => close(false)}>{q.cancel ?? 'Avbryt'}</button>
          </div>
        </Modal>
      )}
      <div role="status" aria-live="polite">
        {t && (
          <div className="toast">
            <span>{t.text}</span>
            {t.action && (
              <button onClick={() => { t.action!.run(); set({ toast: null }) }}>{t.action.label}</button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="stack">
        <div className="row nowrap between dialog-head">
          <h2 id={id} className="wrap">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Stäng" onClick={onClose}><X size={24} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Stepper({ value, min = 1, max = 30, onChange, label }: { value: number; min?: number; max?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" aria-label="Färre" disabled={value <= min} onClick={() => onChange(Math.max(min, Math.ceil(value) - 1))}><Minus size={20} /></button>
      <output className="num">{value.toLocaleString('sv-SE')}</output>
      <button type="button" className="icon-btn" aria-label="Fler" disabled={value >= max} onClick={() => onChange(Math.min(max, Math.floor(value) + 1))}><Plus size={20} /></button>
    </div>
  )
}

export function ServingsPicker({ value, base, onChange }: { value: number; base: number; onChange: (n: number) => void }) {
  const presets = [...new Set([2, 4, 6, 8, 10, base])].sort((a, b) => a - b)
  return (
    <div className="stack tight">
      <div className="row between">
        <strong>Portioner</strong>
        <Stepper value={value} onChange={onChange} label="Antal portioner" max={Math.max(30, base)} />
      </div>
      <div className="seg" role="group" aria-label="Vanliga portionsantal">
        {presets.map((n) => (
          <button key={n} type="button" aria-pressed={n === value} onClick={() => onChange(n)}>{n.toLocaleString('sv-SE')}</button>
        ))}
      </div>
    </div>
  )
}

export const parseNumber = (s: string): number | null => {
  const t = s.replace(/\s/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

/** Talfält som accepterar decimalkomma. Ogiltig text rapporteras som NaN. */
export function NumberInput({ value, onChange, ...rest }: { value: number | null; onChange: (n: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value === null ? '' : String(Math.round(value * 1000) / 1000).replace('.', ','))
  const parsed = parseNumber(text)
  return (
    <input
      {...rest}
      className="input num"
      inputMode="decimal"
      aria-invalid={Number.isNaN(parsed) || rest['aria-invalid'] || undefined}
      value={text}
      onChange={(e) => { setText(e.target.value); onChange(parseNumber(e.target.value)) }}
    />
  )
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}</label>
)

/** Aktuell klocka. Läser om direkt när appen blir synlig igen. */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const t = setInterval(tick, everyMs)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [everyMs])
  return now
}
