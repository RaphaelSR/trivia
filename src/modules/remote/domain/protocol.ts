import type { CardBonus, PointDistribution } from '@/modules/control/types/control.types'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { getDefaultThemeMode, THEME_MODES } from '@/shared/constants/theme'
import type { MimicaScoringMode, ThemeMode, TileState } from '@/shared/types/game'

/** `busy`: o notebook está em uma janela que só ele resolve. */
export type RemoteScreen = 'busy' | 'board' | 'question' | 'mimica' | 'end'

export type RemoteTimer = { seconds: number; running: boolean }

/** Retrato da partida para o celular. O notebook é sempre quem decide. */
export type RemoteState = {
  /** Muda a cada mudança na tela. O pedido leva a versão que a pessoa estava vendo. */
  version: string
  screen: RemoteScreen
  theme: ThemeMode
  /** Sem os pontos: quem conduz também joga, e o placar pode estar escondido. */
  teams: Array<Pick<TriviaTeam, 'id' | 'name' | 'color'>>
  /** Sem e-mail: só o que aparece na TV. */
  participants: Array<Pick<TriviaParticipant, 'id' | 'name' | 'role' | 'teamId'>>
  activeParticipantId: string | null
  activeTeamId: string | null
  nextParticipantId: string | null
  board: Array<{
    id: string
    film: string
    color: string
    tiles: Array<{ id: string; points: number; state: TileState }>
  }>
  drawing: boolean
  /** Quantas jogadas já houve. */
  moves: number
  /** Quantas mímicas já foram pontuadas: é o que faz a lista secreta andar. */
  plays: number
  question: {
    tileId: string
    text: string
    answer: string
    answerVisible: boolean
    /** Ausente em carta escolhida e em notebook com versão antiga. */
    bonus?: CardBonus
  } | null
  timer: RemoteTimer | null
  mimica: {
    participantId: string
    teamId: string | null
    nextParticipantId: string | null
    points: number
  } | null
}

export type RemoteCommand =
  | { type: 'draw' }
  | { type: 'open'; tileId: string }
  | { type: 'close'; tileId: string }
  | { type: 'answer'; tileId: string; visible: boolean }
  | { type: 'bonus'; tileId: string; active: boolean }
  | { type: 'score'; tileId: string; distributions: PointDistribution[] }
  | { type: 'timer'; action: 'start' | 'pause' | 'reset' }
  | { type: 'undo' }
  | { type: 'mimica' }
  | { type: 'mimica-points'; points: number }
  | { type: 'mimica-score'; mode: MimicaScoringMode; targetTeamId?: string }
  | { type: 'final' }
  | { type: 'board' }

export type PhoneMessage =
  | { from: 'phone'; kind: 'ping'; phone: string }
  | { from: 'phone'; kind: 'command'; phone: string; id: string; seen: string; command: RemoteCommand }

export type HostMessage =
  | { from: 'host'; kind: 'state'; state: RemoteState }
  | { from: 'host'; kind: 'ack'; id: string; accepted: boolean }
  | { from: 'host'; kind: 'bye' }

export type RemoteMessage = PhoneMessage | HostMessage

const MAX_POINTS = 100_000
const MODES: readonly MimicaScoringMode[] = ['full-current', 'half-current', 'steal', 'everyone', 'void']
type Fields = Record<string, unknown>
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200
const isPoints = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_POINTS

const isDistribution = (value: unknown): value is PointDistribution => isFields(value)
  && isText(value.teamId)
  && isPoints(value.points)
  && (value.participantId === undefined || isText(value.participantId))

export function isRemoteCommand(value: unknown): value is RemoteCommand {
  if (!isFields(value)) return false
  switch (value.type) {
    case 'draw':
    case 'undo':
    case 'mimica':
    case 'final':
    case 'board':
      return true
    case 'open':
    case 'close':
      return isText(value.tileId)
    case 'answer':
      return isText(value.tileId) && typeof value.visible === 'boolean'
    case 'bonus':
      return isText(value.tileId) && typeof value.active === 'boolean'
    case 'score':
      return isText(value.tileId)
        && Array.isArray(value.distributions)
        && value.distributions.length <= 50
        && value.distributions.every(isDistribution)
    case 'timer':
      return value.action === 'start' || value.action === 'pause' || value.action === 'reset'
    case 'mimica-points':
      return isPoints(value.points) && value.points >= 10 && value.points <= 500
    case 'mimica-score':
      return MODES.includes(value.mode as MimicaScoringMode)
        && (value.mode === 'steal' ? isText(value.targetTeamId) : value.targetTeamId === undefined)
    default:
      return false
  }
}

const SCREENS: readonly RemoteScreen[] = ['busy', 'board', 'question', 'mimica', 'end']
const TILE_STATES: readonly TileState[] = ['available', 'active', 'answered']
const isString = (value: unknown): value is string => typeof value === 'string'
const isIdOrNull = (value: unknown) => value === null || isString(value)
const isCount = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0
const isList = (value: unknown, check: (item: Fields) => boolean) =>
  Array.isArray(value) && value.every((item) => isFields(item) && check(item))

/** Confere tudo o que as telas do celular usam: um retrato torto derrubaria o controle. */
function isRemoteState(value: unknown): value is RemoteState {
  if (!isFields(value)) return false
  const { question, timer, mimica } = value
  return isText(value.version)
    && SCREENS.includes(value.screen as RemoteScreen)
    && isString(value.theme)
    && isList(value.teams, (team) => isString(team.id) && isString(team.name) && isString(team.color))
    && isList(value.participants, (person) => isString(person.id) && isString(person.name))
    && isIdOrNull(value.activeParticipantId)
    && isIdOrNull(value.activeTeamId)
    && isIdOrNull(value.nextParticipantId)
    && isList(value.board, (column) => isString(column.id) && isString(column.film) && isString(column.color)
      && isList(column.tiles, (tile) => isString(tile.id) && typeof tile.points === 'number' && TILE_STATES.includes(tile.state as TileState)))
    && typeof value.drawing === 'boolean'
    && isCount(value.moves)
    && isCount(value.plays)
    && (question === null || (isFields(question) && isString(question.tileId) && isString(question.text)
      && isString(question.answer) && typeof question.answerVisible === 'boolean'
      && (question.bonus === undefined || (isFields(question.bonus) && isPoints(question.bonus.points) && typeof question.bonus.active === 'boolean'
        && (question.bonus.double === undefined || typeof question.bonus.double === 'boolean')))))
    && (timer === null || (isFields(timer) && isCount(timer.seconds) && typeof timer.running === 'boolean'))
    && (mimica === null || (isFields(mimica) && isString(mimica.participantId) && isIdOrNull(mimica.teamId)
      && isIdOrNull(mimica.nextParticipantId) && isCount(mimica.points)))
}

/** O canal é público para quem tem o código: nada entra sem conferência. */
export function readPhoneMessage(value: unknown): PhoneMessage | null {
  if (!isFields(value) || value.from !== 'phone' || !isText(value.phone)) return null
  if (value.kind === 'ping') return { from: 'phone', kind: 'ping', phone: value.phone }
  if (value.kind === 'command' && isText(value.id) && isText(value.seen) && isRemoteCommand(value.command)) {
    return { from: 'phone', kind: 'command', phone: value.phone, id: value.id, seen: value.seen, command: value.command }
  }
  return null
}

export function readHostMessage(value: unknown): HostMessage | null {
  if (!isFields(value) || value.from !== 'host') return null
  if (value.kind === 'bye') return { from: 'host', kind: 'bye' }
  if (value.kind === 'ack' && isText(value.id)) {
    return { from: 'host', kind: 'ack', id: value.id, accepted: value.accepted === true }
  }
  if (value.kind === 'state' && isRemoteState(value.state)) {
    const { theme } = value.state
    // Um tema que este celular ainda não conhece não pode tirar o controle do ar.
    return { from: 'host', kind: 'state', state: { ...value.state, theme: THEME_MODES.includes(theme) ? theme : getDefaultThemeMode() } }
  }
  return null
}
