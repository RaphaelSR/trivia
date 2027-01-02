import { countAnsweredTiles, countTotalTiles } from './board.utils'
import { compareEventLogs } from './session'
import type { GameEvent, TriviaSession } from '../../trivia/types'

export type SessionVersionRelation =
  | 'same'
  | 'local-ahead'
  | 'cloud-ahead'
  | 'conflict'
  | 'different-sessions'

export type SessionStartSummary = {
  answered: number
  totalQuestions: number
  teams: number
  participants: number
  score: number
  lastEvent: GameEvent | null
}

export function hasMeaningfulSessionData(session: TriviaSession | null | undefined): boolean {
  if (!session) return false
  return (
    session.teams.length > 0 ||
    session.participants.length > 0 ||
    session.board.length > 0 ||
    (session.mimicaScores?.length ?? 0) > 0 ||
    (session.eventLog?.length ?? 0) > 0
  )
}

export function summarizeSessionStart(session: TriviaSession): SessionStartSummary {
  const eventLog = session.eventLog ?? []
  return {
    answered: countAnsweredTiles(session.board),
    totalQuestions: countTotalTiles(session.board),
    teams: session.teams.length,
    participants: session.participants.length,
    score: session.teams.reduce((sum, team) => sum + (team.score || 0), 0),
    lastEvent: eventLog[eventLog.length - 1] ?? null,
  }
}

function timestampValue(value: string | null | undefined): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** O banco devolve o JSON com as chaves em outra ordem. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item
  ))
}

/**
 * Compara duas cópias que podem ter vindo do navegador e da nuvem.
 *
 * IDs diferentes são partidas diferentes, independentemente de data ou
 * progresso. Essa regra impede que uma partida antiga na nuvem seja usada
 * como se fosse uma versão mais avançada de uma partida recém-criada.
 */
export function compareSessionVersions(
  localSession: TriviaSession,
  cloudSession: TriviaSession,
  localUpdatedAt?: string | null,
  cloudUpdatedAt?: string | null,
): SessionVersionRelation {
  if (localSession.id !== cloudSession.id) return 'different-sessions'
  // A nuvem sempre grava um instante depois; a hora não faz dela outra versão.
  if (canonical(localSession) === canonical(cloudSession)) return 'same'

  const localLog = localSession.eventLog
  const cloudLog = cloudSession.eventLog
  if (localLog && cloudLog) {
    const relation = compareEventLogs(localLog, cloudLog)
    if (relation === 'diverged') return 'conflict'
    if (relation === 'first-ahead') return 'local-ahead'
    if (relation === 'second-ahead') return 'cloud-ahead'
  }

  const localProgress = countAnsweredTiles(localSession.board)
  const cloudProgress = countAnsweredTiles(cloudSession.board)
  if (localProgress > cloudProgress) return 'local-ahead'
  if (cloudProgress > localProgress) return 'cloud-ahead'

  const localTimestamp = timestampValue(localUpdatedAt)
  const cloudTimestamp = timestampValue(cloudUpdatedAt)
  if (localTimestamp !== null && cloudTimestamp !== null) {
    if (localTimestamp > cloudTimestamp) return 'local-ahead'
    if (cloudTimestamp > localTimestamp) return 'cloud-ahead'
  }

  return 'same'
}

/**
 * Falta preparar algo antes de jogar? Uma partida que já teve jogadas nunca
 * volta para a preparação, mesmo sem perguntas (pode ser só de mímica).
 */
export function needsSetup(session: TriviaSession): boolean {
  if (session.teams.length === 0) return true
  const played = (session.eventLog?.length ?? 0) > 0 ||
    (session.mimicaScores?.length ?? 0) > 0 ||
    countAnsweredTiles(session.board) > 0 ||
    session.teams.some((team) => (team.score || 0) !== 0)
  if (played) return false
  return countTotalTiles(session.board) === 0 || needsTeams(session)
}

/** Para jogar são dois times ou mais, todos com jogadores. */
export function needsTeams({ teams }: TriviaSession): boolean {
  return teams.length < 2 || teams.some((team) => team.members.length === 0)
}

type StartVersion = { session: TriviaSession; updatedAt?: string | null }

/**
 * A partida deste aparelho pode abrir sem perguntar nada? Só quando a conta
 * não tem outra partida ativa nem uma versão mais adiantada desta.
 */
export function canResumeWithoutAsking(device: StartVersion | null, cloud: StartVersion | null): boolean {
  if (!device) return false
  if (!cloud) return true
  const relation = compareSessionVersions(device.session, cloud.session, device.updatedAt, cloud.updatedAt)
  return relation === 'same' || relation === 'local-ahead'
}
