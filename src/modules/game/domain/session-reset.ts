import type { TriviaSession } from '../../trivia/types'
import { createId } from '@/shared/utils/id'
import { dropSpokenBets } from './final-bet'
import { rebuildSessionTurnState } from './session'

export type SessionResetOptions = {
  /** Jogar de novo com as mesmas perguntas: reabre as cartas e zera os pontos. */
  cards: boolean
  points: boolean
  questions: boolean
  films: boolean
  teams: boolean
  participants: boolean
}

/** Aplica o reset de uma vez, sem deixar pontos ou turnos da rodada anterior. */
export function resetSession(session: TriviaSession, options: SessionResetOptions): TriviaSession {
  let next = session

  if (options.points || options.teams || options.cards) {
    next = {
      ...next,
      teams: next.teams.map((team) => ({ ...team, score: 0 })),
      board: (options.cards ? dropSpokenBets(next.board) : next.board).map((column) => ({
        ...column,
        tiles: column.tiles.map((tile) => ({
          ...tile,
          answeredBy: undefined,
          state: options.cards ? 'available' as const : tile.state,
        })),
      })),
      mimicaScores: [],
      eventLog: [],
      ratings: [],
      // Quem jogou a partida anterior já sabe quais cartas valiam o dobro.
      ...(next.doubleCards ? { doubleSeed: createId('seed') } : {}),
    }
  }

  if (options.films) {
    next = { ...next, board: [] }
  } else if (options.questions) {
    next = { ...next, board: next.board.map((column) => ({ ...column, tiles: [] })) }
  }

  if (options.teams) {
    next = { ...next, teams: [], participants: [] }
  } else if (options.participants) {
    next = { ...next, teams: next.teams.map((team) => ({ ...team, members: [] })), participants: [] }
  }

  if (next === session) return session
  return rebuildSessionTurnState(next, next.teams, next.participants, undefined)
}
