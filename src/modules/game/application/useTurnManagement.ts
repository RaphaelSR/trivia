import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react'
import type { TriviaParticipant, TriviaSession, TriviaTeam } from '../../trivia/types'
import { getNextTurnState } from '../domain/turn-order'
import { hasSameLineup, rebuildSessionTurnState } from '../domain/session'

export function useTurnManagement(
  session: TriviaSession,
  setSession: Dispatch<SetStateAction<TriviaSession>>,
) {
  const participantsById = useMemo(() => {
    const map = new Map<string, TriviaParticipant>()
    session.participants.forEach((participant) => {
      map.set(participant.id, participant)
    })
    return map
  }, [session.participants])

  const teams = useMemo(() => [...session.teams].sort((a, b) => a.order - b.order), [session.teams])

  const activeParticipant = useMemo(() => {
    if (!session.activeParticipantId) return null
    return participantsById.get(session.activeParticipantId) ?? null
  }, [participantsById, session.activeParticipantId])

  const activeTeam = useMemo(() => {
    if (!session.activeTeamId) return teams[0] ?? null
    return teams.find((team) => team.id === session.activeTeamId) ?? teams[0] ?? null
  }, [session.activeTeamId, teams])

  const nextParticipant = useMemo(() => {
    if (!session.turnSequence.length) return null
    // Mesma regra do avanço real: a virada da sequência pode reordenar turnos.
    const { activeParticipantId } = getNextTurnState(session)
    return activeParticipantId ? participantsById.get(activeParticipantId) ?? null : null
  }, [participantsById, session])

  const nextTeam = useMemo(() => {
    if (!nextParticipant) return null
    return teams.find((team) => team.id === nextParticipant.teamId) ?? null
  }, [nextParticipant, teams])

  const advanceTurn = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      ...getNextTurnState(prev),
    }))
  }, [setSession])

  const setActiveTeam = useCallback((teamId: string) => {
    setSession((prev) => ({ ...prev, activeTeamId: teamId }))
  }, [setSession])

  const updateTeamsAndParticipants = useCallback((
    nextTeams: TriviaTeam[],
    nextParticipants: TriviaParticipant[],
    turnSequence?: string[],
  ) => {
    setSession((prev) => (
      // Trocar nomes, cores ou e-mails não refaz uma ordem que já vale.
      !turnSequence && prev.turnSequence.length > 0 && hasSameLineup(prev.teams, nextTeams)
        ? { ...prev, teams: nextTeams, participants: nextParticipants }
        : rebuildSessionTurnState(prev, nextTeams, nextParticipants, turnSequence)
    ))
  }, [setSession])

  return {
    teams,
    activeParticipant,
    activeTeam,
    nextParticipant,
    nextTeam,
    advanceTurn,
    setActiveTeam,
    updateTeamsAndParticipants,
  }
}
