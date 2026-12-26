import '@fontsource-variable/familjen-grotesk'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { toast } from './components/ui'
import './styles/app.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let wanted = false
  navigator.serviceWorker.addEventListener('controllerchange', () => wanted && location.reload())
  const offer = (w: ServiceWorker) =>
    toast('En ny version av appen finns.', { label: 'Uppdatera', run: () => { wanted = true; w.postMessage('activate') } }, true)
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting)
      reg.addEventListener('updatefound', () => {
        const w = reg.installing
        w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offer(w))
      })
    })
    .catch((e) => console.warn('Offlineläget kunde inte aktiveras', e))
}
