/** O que acontece no jogo e que o cenário pode comemorar. Nada volta do cenário para a partida. */
export type ThemeMoment = 'card-open' | 'correct' | 'wrong' | 'game-end'

type Listener = (moment: ThemeMoment) => void

const listeners = new Set<Listener>()

export const emitThemeMoment = (moment: ThemeMoment): void => {
  listeners.forEach((listener) => listener(moment))
}

export const onThemeMoment = (listener: Listener): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
