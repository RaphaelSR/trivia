/** O que acontece no jogo e que o cenário pode comemorar. Nada volta do cenário para a partida. */
export type ThemeMoment = 'card-open' | 'correct' | 'wrong' | 'game-end'

/** Centro do que causou o momento, em pixels da tela. */
export type MomentPlace = { x: number; y: number }

type Listener = (moment: ThemeMoment, place?: MomentPlace) => void

const listeners = new Set<Listener>()

export const emitThemeMoment = (moment: ThemeMoment, place?: MomentPlace): void => {
  listeners.forEach((listener) => listener(moment, place))
}

export const onThemeMoment = (listener: Listener): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
