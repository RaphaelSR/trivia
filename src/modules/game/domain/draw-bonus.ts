import type { TriviaSession } from '../../trivia/types'

/** Pontos a mais para quem acerta uma carta sorteada. Zero é o jogo de sempre. */
export const DRAW_BONUS = { max: 50, step: 5 } as const

/** Partidas antigas não têm o campo, e um arquivo editado à mão pode trazer qualquer coisa. */
export function getDrawBonus({ drawBonus }: Pick<TriviaSession, 'drawBonus'>): number {
  return Number.isInteger(drawBonus) ? Math.min(Math.max(drawBonus as number, 0), DRAW_BONUS.max) : 0
}
