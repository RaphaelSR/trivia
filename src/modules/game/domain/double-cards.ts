import { isSpokenBet } from './final-bet'
import type { TriviaSession } from '../../trivia/types'

/** Cartas escondidas que valem o dobro. Zero é o jogo de sempre. */
export const DOUBLE_CARDS = { max: 5, step: 1 } as const

type DoubleSource = Pick<TriviaSession, 'id' | 'board' | 'doubleCards' | 'doubleSeed'>

export function getDoubleCards({ doubleCards }: Pick<TriviaSession, 'doubleCards'>): number {
  return Number.isInteger(doubleCards) ? Math.min(Math.max(doubleCards as number, 0), DOUBLE_CARDS.max) : 0
}

/** FNV-1a: sorteio que dá sempre o mesmo resultado para a mesma partida. */
function shuffleKey(text: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b)
  return (hash ^ (hash >>> 13)) >>> 0
}

/**
 * As cartas são calculadas, nunca gravadas: nem quem abre o arquivo da partida
 * as encontra marcadas, e recarregar não muda quais são.
 */
export function isDoubleCard(session: DoubleSource, tileId: string): boolean {
  const count = getDoubleCards(session)
  if (!count) return false
  const seed = session.doubleSeed ?? session.id
  return session.board
    .flatMap(({ tiles }) => tiles.filter(({ id }) => !isSpokenBet(id)).map(({ id }) => ({ id, key: shuffleKey(`${seed}:${id}`) })))
    .sort((a, b) => a.key - b.key || a.id.localeCompare(b.id))
    .slice(0, count)
    .some(({ id }) => id === tileId)
}
