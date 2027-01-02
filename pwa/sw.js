/**
 * O Trivia instalado. Guarda o programa inteiro para abrir sem internet.
 * `pwa/plugin.ts` preenche as três constantes a cada build.
 *
 * Página e programa são sempre da mesma versão. A nova é baixada em segundo plano e
 * só assume ao abrir o jogo, se não houver outra janela dele: nunca no meio da partida.
 */
const VERSION = '__VERSION__'
/** O programa: tudo guardado de uma vez. */
const APP = __APP__
/** Cenários e sons: guardados conforme aparecem. */
const MEDIA = __MEDIA__

const APP_CACHE = `trivia-app-${VERSION}`
const MEDIA_CACHE = 'trivia-media'
/** Servidores mandam `Vary: Origin`, que faria o navegador recusar a própria cópia. */
const SAME = { ignoreVary: true, ignoreSearch: true }

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((cache) => cache.addAll(
    APP.map((path) => new Request(path, { cache: path.startsWith('/assets/') ? 'default' : 'reload' })),
  )))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name.startsWith('trivia-app-') && name !== APP_CACHE).map((name) => caches.delete(name)))
    const media = await caches.open(MEDIA_CACHE)
    const saved = await media.keys()
    await Promise.all(saved.filter(({ url }) => !MEDIA.includes(new URL(url).pathname)).map((request) => media.delete(request)))
    await self.clients.claim()
  })())
})

/** A página que acabou de abrir pede a troca; outra janela aberta pode ter uma partida. */
self.addEventListener('message', (event) => {
  if (event.data !== 'take-over') return
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((windows) => windows.length <= 1 ? self.skipWaiting() : undefined))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  // Vídeos pedem pedaços do arquivo e ficam com o navegador.
  if (request.method !== 'GET' || origin !== self.location.origin || request.headers.has('range')) return
  if (request.mode === 'navigate') {
    if (!/\.\w+$/.test(pathname)) event.respondWith(openPage())
  } else if (APP.includes(pathname)) {
    event.respondWith(fromApp(request))
  } else if (MEDIA.includes(pathname)) {
    event.respondWith(fromMedia(request))
  }
})

/** Toda rota é a mesma página, guardada junto com o programa que ela carrega. */
async function openPage() {
  const cache = await caches.open(APP_CACHE)
  return (await cache.match('/', SAME)) ?? fetch('/')
}

async function fromApp(request) {
  const cache = await caches.open(APP_CACHE)
  return (await cache.match(request, SAME)) ?? fetch(request)
}

async function fromMedia(request) {
  const cache = await caches.open(MEDIA_CACHE)
  const saved = await cache.match(request, SAME)
  if (saved) return saved
  const response = await fetch(request)
  if (response.status === 200) await cache.put(request, response.clone()).catch(() => undefined)
  return response
}
