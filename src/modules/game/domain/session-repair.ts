import type { TriviaSession } from '../../trivia/types'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function objects(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isObject) : []
}

/**
 * Completa listas ausentes de uma partida gravada pela metade, para que ela
 * abra em vez de derrubar o app. Devolve a MESMA referência quando está
 * íntegra e null quando não há o que aproveitar.
 */
export function repairSessionShape(value: unknown): TriviaSession | null {
  if (!isObject(value) || typeof value.id !== 'string') return null

  const boardOk = Array.isArray(value.board) &&
    value.board.every((column) => isObject(column) && Array.isArray(column.tiles) && column.tiles.every(isObject))
  const teamsOk = Array.isArray(value.teams) &&
    value.teams.every((team) => isObject(team) && Array.isArray(team.members))
  const participantsOk = Array.isArray(value.participants) && value.participants.every(isObject)
  const sequenceOk = Array.isArray(value.turnSequence)
  // Ausentes em partidas antigas; presentes, precisam ser listas de registros.
  const logOk = ['eventLog', 'mimicaScores', 'ratings'].every((key) => (
    value[key] === undefined || (Array.isArray(value[key]) && value[key].every(isObject))
  ))
  if (boardOk && teamsOk && participantsOk && sequenceOk && logOk) return value as unknown as TriviaSession

  return {
    ...value,
    title: typeof value.title === 'string' ? value.title : 'Trivia',
    board: objects(value.board).map((column) => ({ ...column, tiles: objects(column.tiles) })),
    teams: objects(value.teams).map((team) => ({ ...team, members: Array.isArray(team.members) ? team.members : [] })),
    participants: objects(value.participants),
    turnSequence: sequenceOk ? value.turnSequence : [],
    ...(logOk ? {} : { eventLog: objects(value.eventLog), mimicaScores: objects(value.mimicaScores), ratings: objects(value.ratings) }),
    activeTeamId: value.activeTeamId ?? '',
    activeParticipantId: value.activeParticipantId ?? null,
  } as unknown as TriviaSession
}
