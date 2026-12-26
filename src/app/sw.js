/* Service worker. Listan över filer fylls i vid bygget (vite.config.ts). */
const CACHE = 'receptapp-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

// Rensar bara gamla programfiler. Recept ligger i IndexedDB och rörs aldrig här.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('receptapp-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// Ny version tas i bruk först när användaren väljer det.
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit || fetch(e.request)),
  )
})
