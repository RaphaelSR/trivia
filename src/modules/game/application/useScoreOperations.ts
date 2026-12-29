import { useCallback, type Dispatch, type SetStateAction } from 'react'
import { createMimicaScoreEntry } from '../domain/scoring'
import { getCompleteRoundNumber } from '../domain/turn-order'
import type { MimicaScoringMode } from '../../../shared/types/game'
import type { GameEvent, TriviaSession } from '../../trivia/types'

/**
 * ID único de evento. Inclui aleatoriedade (não só Date.now) para nunca colidir
 * quando vários eventos são gerados no mesmo milissegundo.
 */
function makeEventId(): string {
  return `evt-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** Append-only: nunca sobrescreve o histórico, só acrescenta. */
function appendEvent(session: TriviaSession, event: GameEvent): GameEvent[] {
  return [...(session.eventLog ?? []), event]
}

function findTile(session: TriviaSession, tileId: string) {
  return session.board.flatMap((column) => column.tiles).find((tile) => tile.id === tileId)
}

/**
 * Contexto de turno no momento da ação, derivado do estado da sessão — captura
 * turnNumber/roundNumber para eventos de trivia sem mudar a assinatura das
 * operações (simetria com os eventos de mímica, que já carregam esse contexto).
 */
function turnContext(session: TriviaSession): { turnNumber: number; roundNumber: number } {
  return {
    turnNumber: session.activeTurnIndex,
    roundNumber: getCompleteRoundNumber(
      session.activeParticipantId,
      session.turnSequence,
      session.teams,
      session.participants,
      session.activeTurnIndex,
    ),
  }
}

export type TileAward = {
  teamId: string
  points: number
  /** Ausente quando os pontos vão para o time inteiro. */
  participantId?: string
}

export function useScoreOperations(setSession: Dispatch<SetStateAction<TriviaSession>>) {
  /**
   * Pontua uma carta para um ou mais times numa única jogada. Cada crédito vira
   * um evento; `answeredBy` guarda o primeiro, por compatibilidade.
   */
  const awardTile = useCallback((tileId: string, awards: TileAward[], actorId: string | null) => {
    if (awards.length === 0) return
    setSession((prev) => {
      const timestamp = new Date().toISOString()
      const tile = findTile(prev, tileId)
      const context = turnContext(prev)
      const events = awards.map((award): GameEvent => ({
        id: makeEventId(),
        type: 'trivia-award',
        timestamp,
        source: 'trivia',
        tileId,
        film: tile?.film,
        basePoints: tile?.points,
        pointsAwarded: award.points,
        ...(award.participantId ? { participantId: award.participantId } : {}),
        ...(actorId ? { actorId } : {}),
        teamId: award.teamId,
        ...context,
      }))
      const pointsByTeam = new Map<string, number>()
      for (const { teamId, points } of awards) {
        pointsByTeam.set(teamId, (pointsByTeam.get(teamId) ?? 0) + points)
      }
      const [first] = awards

      return {
        ...prev,
        teams: prev.teams.map((team) => (
          pointsByTeam.has(team.id) ? { ...team, score: (team.score || 0) + pointsByTeam.get(team.id)! } : team
        )),
        board: prev.board.map((column) => ({
          ...column,
          tiles: column.tiles.map((item) => (
            item.id === tileId
              ? {
                  ...item,
                  state: 'answered',
                  answeredBy: {
                    ...(first.participantId ? { participantId: first.participantId } : {}),
                    teamId: first.teamId,
                    pointsAwarded: first.points,
                    timestamp,
                    source: 'trivia',
                    ...context,
                  },
                }
              : item
          )),
        })),
        eventLog: [...(prev.eventLog ?? []), ...events],
      }
    })
  }, [setSession])

  /**
   * Anula uma pergunta: marca o tile como respondido SEM pontos e registra um
   * evento 'trivia-void' no log (a vez é consumida). Substitui o antigo
   * `updateTileState(tileId, 'answered')` do fluxo de anulação, para que a ação
   * fique auditável.
   */
  const voidQuestion = useCallback((
    tileId: string,
    participantId: string,
    teamId: string,
  ) => {
    setSession((prev) => {
      const tile = findTile(prev, tileId)
      const { turnNumber, roundNumber } = turnContext(prev)
      const event: GameEvent = {
        id: makeEventId(),
        type: 'trivia-void',
        timestamp: new Date().toISOString(),
        source: 'trivia',
        tileId,
        film: tile?.film,
        basePoints: tile?.points,
        pointsAwarded: 0,
        participantId,
        teamId,
        turnNumber,
        roundNumber,
      }

      return {
        ...prev,
        board: prev.board.map((column) => ({
          ...column,
          tiles: column.tiles.map((tile) =>
            tile.id === tileId ? { ...tile, state: 'answered' } : tile,
          ),
        })),
        eventLog: appendEvent(prev, event),
      }
    })
  }, [setSession])

  const awardMimicaPoints = useCallback((
    participantId: string,
    teamId: string,
    pointsAwarded: number,
    turnNumber: number,
    roundNumber: number,
    mode: MimicaScoringMode,
    targetTeamId?: string,
  ) => {
    setSession((prev) => {
      const event: GameEvent = {
        id: makeEventId(),
        type: 'mimica-award',
        timestamp: new Date().toISOString(),
        source: 'mimica',
        pointsAwarded,
        participantId,
        teamId,
        turnNumber,
        roundNumber,
      }

      return {
        ...prev,
        teams: prev.teams.map((team) =>
          team.id === teamId ? { ...team, score: (team.score || 0) + pointsAwarded } : team,
        ),
        mimicaScores: [
          ...(prev.mimicaScores || []),
          createMimicaScoreEntry({
            participantId,
            teamId,
            pointsAwarded,
            turnNumber,
            roundNumber,
            mode,
            targetTeamId,
          }),
        ],
        eventLog: appendEvent(prev, event),
      }
    })
  }, [setSession])

  return {
    awardTile,
    voidQuestion,
    awardMimicaPoints,
  }
}
