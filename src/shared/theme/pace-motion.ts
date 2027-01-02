import type { Pace } from './pace'

/** Identifica no navegador o movimento criado aqui; no CSS, o nome da animação já diz. */
const PREFIX = 'pace-'

/** Leva ao fim o que estiver em movimento. O estado final já é o da partida. */
export function skipPaceMotion(): void {
  document.getAnimations?.().forEach((animation) => {
    const name = 'animationName' in animation ? String(animation.animationName) : animation.id
    // O que repete para sempre não tem fim aonde chegar.
    if (/^(pace|enter)-/.test(name) && Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish()
  })
}

/** O elemento já está no lugar novo; aqui ele só percorre o caminho desde `from`. */
export function travelFrom(element: HTMLElement | null, from: DOMRect | null | undefined, pace: Pace, resize = false): boolean {
  if (!element?.animate || !from?.width || pace === 'off') return false
  const to = element.getBoundingClientRect()
  const scale = resize && to.height ? from.height / to.height : 1
  const [x, y] = [from.left - to.left, from.top - to.top]
  if (!to.width || (Math.abs(x) < 1 && Math.abs(y) < 1)) return false
  element.animate(
    [{ transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transformOrigin: '0 0', transform: 'none' }],
    {
      id: `${PREFIX}travel`,
      duration: pace === 'bold' ? 460 : 280,
      easing: pace === 'bold' ? 'cubic-bezier(0.3, 1.25, 0.45, 1)' : 'cubic-bezier(0.16, 1, 0.3, 1)',
    },
  )
  return true
}
