import type { MimicaScoringMode } from '../../../shared/types/game'
import type { GameEvent, TriviaQuestionTile, TriviaSession } from '../../trivia/types'

/**
 * Um crédito de pontos. `participantId` nulo significa "o time inteiro":
 * os pontos entram no placar do time, mas não no de uma pessoa.
 */
export type ScoreEntry = {
  id: string
  kind: 'trivia' | 'mimica'
  teamId: string
  participantId: string | null
  /** Quem estava jogando, mesmo quando outro time recebeu os pontos. */
  actorId: string | null
  points: number
  timestamp: string
  turnNumber?: number
  roundNumber?: number
  tileId?: string
  film?: string
  question?: string
  answer?: string
  mode?: MimicaScoringMode
}

/** Os créditos de uma mesma jogada antiga eram gravados em sequência. */
const SAME_MOVE_WINDOW_MS = 2_000

type ScoreSource = Pick<TriviaSession, 'board' | 'participants' | 'mimicaScores' | 'eventLog'>

function isSameMove(event: GameEvent, timestamp: string): boolean {
  return Math.abs(Date.parse(event.timestamp) - Date.parse(timestamp)) <= SAME_MOVE_WINDOW_MS
}

/**
 * Todos os recebedores de uma carta. `answeredBy` guarda só um deles, então o
 * eventLog é a fonte principal; partidas sem log usam `answeredBy`.
 *
 * A data entra na comparação porque partidas antigas podem ter cartas com o
 * mesmo ID: os eventos de uma não podem ser atribuídos à outra.
 */
export function getTileAwards(tile: TriviaQuestionTile, eventLog: GameEvent[] = []): GameEvent[] {
  const answeredBy = tile.answeredBy
  if (tile.state !== 'answered' || !answeredBy) return []

  const events = eventLog.filter((event) => (
    event.type === 'trivia-award' &&
    event.tileId === tile.id &&
    isSameMove(event, answeredBy.timestamp)
  ))
  if (events.length > 0) return events

  return [{
    id: `${tile.id}-answered`,
    type: 'trivia-award',
    timestamp: answeredBy.timestamp,
    source: 'trivia',
    tileId: tile.id,
    film: tile.film,
    basePoints: tile.points,
    pointsAwarded: answeredBy.pointsAwarded,
    participantId: answeredBy.participantId,
    teamId: answeredBy.teamId,
    turnNumber: answeredBy.turnNumber,
    roundNumber: answeredBy.roundNumber,
  }]
}

/**
 * Versões antigas creditavam quem ERROU (ou fez a mímica) pelos pontos que foram
 * para outro time. O ponto só é da pessoa quando foi para o time dela.
 */
export function creditedParticipant(
  participants: TriviaSession['participants'],
  participantId: string | undefined,
  teamId: string,
): string | null {
  return participants.some((item) => item.id === participantId && item.teamId === teamId)
    ? participantId!
    : null
}

export function buildScoreEntries(session: ScoreSource): ScoreEntry[] {
  const ownPoints = (participantId: string | undefined, teamId: string) => (
    creditedParticipant(session.participants, participantId, teamId)
  )

  const trivia = session.board.flatMap((column) => column.tiles.flatMap((tile) => (
    getTileAwards(tile, session.eventLog).map((event): ScoreEntry => ({
      id: event.id,
      kind: 'trivia',
      teamId: event.teamId,
      participantId: ownPoints(event.participantId, event.teamId),
      actorId: event.actorId ?? event.participantId ?? null,
      points: event.pointsAwarded,
      timestamp: event.timestamp,
      turnNumber: event.turnNumber,
      roundNumber: event.roundNumber,
      tileId: tile.id,
      film: column.film,
      question: tile.question,
      answer: tile.answer,
    }))
  )))

  const mimica = (session.mimicaScores ?? []).map((score): ScoreEntry => ({
    id: score.id,
    kind: 'mimica',
    teamId: score.teamId,
    participantId: ownPoints(score.participantId, score.teamId),
    actorId: score.participantId,
    points: score.pointsAwarded,
    timestamp: score.timestamp,
    turnNumber: score.turnNumber,
    roundNumber: score.roundNumber,
    mode: score.mode,
  }))

  return [...trivia, ...mimica]
}
