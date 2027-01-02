import { RATING_VALUES } from '@/modules/game/domain/question-ratings'
import type { RatingValue, TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { getDefaultThemeMode, THEME_MODES } from '@/shared/constants/theme'
import type { ThemeMode } from '@/shared/types/game'

/** O que a turma vê no celular: só o que já está na TV. A resposta nunca entra aqui. */
export type AudienceState = {
  theme: ThemeMode
  teams: Array<Pick<TriviaTeam, 'id' | 'name' | 'color'>>
  participants: Array<Pick<TriviaParticipant, 'id' | 'name' | 'teamId'>>
  activeParticipantId: string | null
  /** A pergunta aberta ou, entre uma e outra, a última jogada. */
  question: {
    tileId: string
    film: string
    color: string
    points: number
    text: string
    open: boolean
    /** Quem responde não avalia a própria pergunta. */
    answeringTeamId: string | null
  } | null
}

export type AudienceMessage =
  | { from: 'audience'; kind: 'hello'; phone: string }
  | { from: 'audience'; kind: 'rate'; phone: string; participantId: string | null; tileId: string; value: RatingValue }

export type AudienceHostMessage =
  | { from: 'host'; kind: 'state'; state: AudienceState }
  | { from: 'host'; kind: 'rated'; phone: string; tileId: string; value: RatingValue; accepted: boolean }
  | { from: 'host'; kind: 'bye' }

type Fields = Record<string, unknown>
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200
const isText = (value: unknown): value is string => typeof value === 'string'
const isIdOrNull = (value: unknown): value is string | null => value === null || isId(value)
const isRatingValue = (value: unknown): value is RatingValue => RATING_VALUES.includes(value as RatingValue)
const isList = (value: unknown, check: (item: Fields) => boolean) =>
  Array.isArray(value) && value.every((item) => isFields(item) && check(item))

/** Qualquer pessoa com o código escreve neste canal: nada entra sem conferência. */
export function readAudienceMessage(value: unknown): AudienceMessage | null {
  if (!isFields(value) || value.from !== 'audience' || !isId(value.phone)) return null
  if (value.kind === 'hello') return { from: 'audience', kind: 'hello', phone: value.phone }
  if (value.kind === 'rate' && isId(value.tileId) && isIdOrNull(value.participantId) && isRatingValue(value.value)) {
    return { from: 'audience', kind: 'rate', phone: value.phone, participantId: value.participantId, tileId: value.tileId, value: value.value }
  }
  return null
}

function isAudienceState(value: unknown): value is AudienceState {
  if (!isFields(value)) return false
  const { question } = value
  return isText(value.theme)
    && isList(value.teams, (team) => isText(team.id) && isText(team.name) && isText(team.color))
    && isList(value.participants, (person) => isText(person.id) && isText(person.name))
    && (value.activeParticipantId === null || isText(value.activeParticipantId))
    && (question === null || (isFields(question) && isText(question.tileId) && isText(question.film) && isText(question.color)
      && typeof question.points === 'number' && isText(question.text) && typeof question.open === 'boolean'
      && (question.answeringTeamId === null || isText(question.answeringTeamId))))
}

export function readAudienceHostMessage(value: unknown): AudienceHostMessage | null {
  if (!isFields(value) || value.from !== 'host') return null
  if (value.kind === 'bye') return { from: 'host', kind: 'bye' }
  if (value.kind === 'rated' && isId(value.phone) && isId(value.tileId) && isRatingValue(value.value)) {
    return { from: 'host', kind: 'rated', phone: value.phone, tileId: value.tileId, value: value.value, accepted: value.accepted === true }
  }
  if (value.kind === 'state' && isAudienceState(value.state)) {
    const { theme } = value.state
    return { from: 'host', kind: 'state', state: { ...value.state, theme: THEME_MODES.includes(theme) ? theme : getDefaultThemeMode() } }
  }
  return null
}
