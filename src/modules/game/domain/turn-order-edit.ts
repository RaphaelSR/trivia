import type { TriviaParticipant, TriviaSession, TriviaTeam } from '../../trivia/types'
import { buildFairFutureSequence } from './session'
import { resolveTurnIndex } from './turn-order'

/**
 * Ajuste manual das próximas jogadas. A lista começa em quem está jogando e
 * tem sempre o mesmo tamanho: o que já passou nunca muda.
 */
export type TurnOrderRoster = {
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  past: string[]
}

export function currentTurnIndex(session: TriviaSession): number {
  return Math.max(0, resolveTurnIndex(session.activeTurnIndex, session.activeParticipantId, session.turnSequence))
}

function fill(upcoming: string[], count: number, { teams, participants, past }: TurnOrderRoster, leaving?: string): string[] {
  return [...upcoming, ...buildFairFutureSequence(
    teams,
    participants.filter(({ id }) => id !== leaving),
    participants,
    [...past, ...upcoming],
    count,
  )]
}

export function moveTurn<T>(upcoming: T[], from: number, to: number): T[] {
  if (to < 0 || to >= upcoming.length) return upcoming
  const next = [...upcoming]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Quem estava na posição e os seguintes jogam uma vez depois; a última jogada sai. */
export function insertTurn(upcoming: string[], index: number, participantId: string): string[] {
  return [...upcoming.slice(0, index), participantId, ...upcoming.slice(index)].slice(0, upcoming.length)
}

/** Os seguintes jogam uma vez antes; a vaga do fim vai para quem jogou menos. */
export function removeTurn(upcoming: string[], index: number, roster: TurnOrderRoster): string[] {
  return fill(upcoming.filter((_, position) => position !== index), 1, roster)
}

/** Tira uma pessoa das próximas jogadas. O time dela continua jogando enquanto tiver alguém. */
export function removePlayer(upcoming: string[], participantId: string, roster: TurnOrderRoster): string[] {
  if (!roster.participants.some(({ id }) => id !== participantId)) return upcoming
  const teammates = roster.teams
    .find(({ members }) => members.includes(participantId))
    ?.members.filter((id) => id !== participantId) ?? []
  if (!teammates.length) {
    const kept = upcoming.filter((id) => id !== participantId)
    return fill(kept, upcoming.length - kept.length, roster, participantId)
  }

  const turns = new Map(teammates.map((mate) => [
    mate,
    [...roster.past, ...upcoming].filter((id) => id === mate).length,
  ]))
  return upcoming.map((id) => {
    if (id !== participantId) return id
    const substitute = teammates.reduce((best, mate) => (turns.get(mate)! < turns.get(best)! ? mate : best))
    turns.set(substitute, turns.get(substitute)! + 1)
    return substitute
  })
}

export function repeatsTeam(upcoming: string[], participants: TriviaParticipant[]): boolean {
  const teamOf = new Map(participants.map(({ id, teamId }) => [id, teamId]))
  return upcoming.some((id, index) => index > 0 && teamOf.get(id) === teamOf.get(upcoming[index - 1]))
}

/** Aplica a lista à partida. Uma lista que não serve mais para ela é ignorada. */
export function applyUpcomingTurns(session: TriviaSession, upcoming: string[]): TriviaSession {
  const start = currentTurnIndex(session)
  const active = session.participants.find(({ id }) => id === upcoming[0])
  const known = new Set(session.participants.map(({ id }) => id))
  if (!active || upcoming.length !== session.turnSequence.length - start || upcoming.some((id) => !known.has(id))) {
    return session
  }
  return {
    ...session,
    turnSequence: [...session.turnSequence.slice(0, start), ...upcoming],
    activeTurnIndex: start,
    activeParticipantId: active.id,
    activeTeamId: active.teamId ?? session.activeTeamId,
  }
}
