import { findLastQuestion } from '@/modules/game/domain/question-ratings'
import type { TriviaColumn, TriviaParticipant, TriviaQuestionTile, TriviaSession, TriviaTeam } from '@/modules/trivia/types'
import { filmColor } from '@/shared/theme/interface-tokens'
import type { ThemeMode } from '@/shared/types/game'
import type { AudienceState } from './audience-protocol'

type AudienceSource = {
  theme: ThemeMode
  session: TriviaSession
  teams: TriviaTeam[]
  activeParticipant: TriviaParticipant | null
  open: { tile: TriviaQuestionTile; column: TriviaColumn } | null
}

/** Montado campo a campo: resposta, pontos dos times e e-mail não vão para a turma. */
export function buildAudienceState({ theme, session, teams, activeParticipant, open }: AudienceSource): AudienceState {
  const rated = open
    ? { tileId: open.tile.id, answeringTeamId: activeParticipant?.teamId ?? null }
    : findLastQuestion(session)
  const index = session.board.findIndex(({ tiles }) => tiles.some(({ id }) => id === rated?.tileId))
  const column = session.board[index]
  const tile = column?.tiles.find(({ id }) => id === rated?.tileId)
  return {
    theme,
    teams: teams.map(({ id, name, color }) => ({ id, name, color })),
    participants: session.participants.map(({ id, name, teamId }) => ({ id, name, teamId })),
    activeParticipantId: activeParticipant?.id ?? null,
    question: rated && column && tile ? {
      tileId: tile.id,
      film: column.film,
      color: filmColor(column.theme?.primary, index),
      points: tile.points,
      text: tile.question,
      open: open !== null,
      answeringTeamId: rated.answeringTeamId,
    } : null,
  }
}
