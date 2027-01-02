import { readViteEnv } from './vite-env'

/** O convite do Chrome e do Edge, ausente nos tipos do DOM. */
type InstallPrompt = Event & {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Como este navegador instala o jogo: com um toque (`prompt`), pelo menu, que
 * muda de lugar em cada um, ou de jeito nenhum (`null`).
 */
export type InstallWay = 'prompt' | 'ios' | 'android' | 'mac' | null

let waiting: InstallPrompt | null = null
let installed = false
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

/** O convite chega cedo, antes de qualquer tela: por isso é guardado aqui. */
export function startInstallService(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    waiting = event as InstallPrompt
    changed()
  })
  window.addEventListener('appinstalled', () => {
    waiting = null
    installed = true
    changed()
  })
  if (readViteEnv('PROD') && 'serviceWorker' in navigator) {
    // Sem ele o jogo funciona igual; só não abre sem internet.
    window.addEventListener('load', () => {
      // `update` procura a versão nova já nesta visita; sozinho, o navegador demora.
      void navigator.serviceWorker.register('/sw.js').then((registration) => registration.update()).catch(() => undefined)
    })
    void takeNewVersion()
  }
}

/**
 * Uma versão nova já baixada assume agora, com a página ainda abrindo. Se outra
 * janela do jogo estiver aberta, o service worker recusa e fica para a próxima.
 */
async function takeNewVersion(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined)
  if (!registration?.waiting) return
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  registration.waiting.postMessage('take-over')
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const runsAsApp = () => Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
  || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function installWay(): InstallWay {
  if (installed || runsAsApp()) return null
  if (waiting) return 'prompt'
  const agent = navigator.userAgent
  // O iPad se apresenta como Mac, mas só ele tem tela de toque.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(agent)) return 'android'
  if (/Macintosh/.test(agent) && /Version\/[\d.]+ .*Safari/.test(agent)) return 'mac'
  return null
}

/** O convite vale uma vez só; recusado, o navegador decide quando oferecer outro. */
export async function askToInstall(): Promise<void> {
  const event = waiting
  if (!event) return
  waiting = null
  await event.prompt()
  await event.userChoice
  changed()
}
