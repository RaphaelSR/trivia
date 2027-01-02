import { dropSpokenBets } from './final-bet'
import type { GameEvent, TriviaSession } from '../../trivia/types'

const logOf = (session: TriviaSession): GameEvent[] => session.eventLog ?? []

/** `before` é um momento anterior de `current`, sem nenhuma jogada diferente. */
export function isEarlierState(before: TriviaSession, current: TriviaSession): boolean {
  const past = logOf(before)
  const now = logOf(current)
  return before.id === current.id &&
    past.length < now.length &&
    past.every((event, index) => event.id === now[index].id)
}

/** Dos momentos guardados, o que vem logo antes da última jogada. */
export function findUndoTarget(current: TriviaSession, states: TriviaSession[]): TriviaSession | null {
  return states
    .filter((state) => isEarlierState(state, current))
    .reduce<TriviaSession | null>((latest, state) => (
      !latest || logOf(state).length > logOf(latest).length ? state : latest
    ), null)
}

/** Até a jogada desfeita nada mudou: o que difere depois dela foi ajustado à mão. */
function sameTurnsUntil(before: TriviaSession, current: TriviaSession): boolean {
  const played = before.turnSequence.slice(0, (before.activeTurnIndex ?? 0) + 1)
  return played.every((id, index) => id === current.turnSequence[index])
}

/**
 * Desfaz a última jogada: pontos, carta e vez voltam ao que eram. Nomes, times,
 * perguntas e próximas jogadas editados depois dela continuam como estão.
 */
export function undoLastMove(current: TriviaSession, before: TriviaSession): TriviaSession {
  const tiles = new Map(before.board.flatMap((column) => column.tiles.map((tile) => [tile.id, tile])))
  const scores = new Map(before.teams.map((team) => [team.id, team.score]))
  const rosterOf = (session: TriviaSession) => session.participants.map(({ id }) => id).sort().join()
  const sameRoster = rosterOf(current) === rosterOf(before)

  return {
    ...current,
    board: dropSpokenBets(current.board, before.board).map((column) => ({
      ...column,
      tiles: column.tiles.map((tile) => {
        const past = tiles.get(tile.id)
        if (!past) return tile
        return {
          ...tile,
          state: past.state === 'answered' ? 'answered' as const : 'available' as const,
          answeredBy: past.answeredBy,
        }
      }),
    })),
    teams: current.teams.map((team) => ({ ...team, score: scores.get(team.id) ?? team.score })),
    mimicaScores: before.mimicaScores,
    eventLog: before.eventLog,
    ...(sameRoster ? {
      turnSequence: before.turnSequence.length === current.turnSequence.length && !sameTurnsUntil(before, current)
        ? before.turnSequence
        : current.turnSequence,
      activeTurnIndex: before.activeTurnIndex,
      activeTeamId: before.activeTeamId,
      activeParticipantId: before.activeParticipantId,
    } : {}),
  }
}
