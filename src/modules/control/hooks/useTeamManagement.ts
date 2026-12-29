import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { toast } from 'sonner'
import type { TriviaTeam, TriviaParticipant, TriviaColumn } from '@/modules/trivia/types'
import type { TeamDraft } from '../types/control.types'
import { countTotalTiles } from '@/modules/game/domain/board.utils'
import { hasSameLineup } from '@/modules/game/domain/session'
import {
  addTeamDraft,
  removeTeamDraft,
  updateTeamDraft,
  moveTeamDraft,
  addParticipantDraft,
  addNamedParticipants,
  createNewTeamDraft,
  hasRosterChanges,
  removeParticipantDraft,
  updateParticipantDraft,
  moveParticipantDraft,
  canSaveTeams,
} from '../utils/teamUtils'
import {
  convertDraftsToTeams,
  convertDraftsToParticipants,
  generateTurnSequence,
} from '../utils/sessionUtils'
import { i18n, useTranslation } from '@/shared/i18n'

const REMOVED_TEAM_TOAST = 'team-removed'

function toDrafts(teams: TriviaTeam[], participants: TriviaParticipant[]): TeamDraft[] {
  return teams.map((team) => ({
    id: team.id,
    name: team.name,
    color: team.color,
    members: team.members.map((memberId) => {
      const participant = participants.find((p) => p.id === memberId)
      return {
        id: participant?.id ?? memberId,
        name: participant?.name ?? i18n.t('control:teams.defaults.participant'),
        role: participant?.role ?? 'player',
        ...(participant?.email ? { email: participant.email } : {}),
      }
    }),
  }))
}

/**
 * Hook para gerenciar times e participantes
 */
export function useTeamManagement(
  sessionId: string,
  teams: TriviaTeam[],
  participants: TriviaParticipant[],
  board: Array<{ tiles: Array<unknown> }>,
  updateTeamsAndParticipants: (
    teams: TriviaTeam[],
    participants: TriviaParticipant[],
    turnSequence?: string[]
  ) => void
) {
  const { t } = useTranslation(['control', 'play'])
  const [draftState, setDraftState] = useState(() => ({ sessionId, drafts: toDrafts(teams, participants) }))
  // Guardar o rascunho não pode refazê-lo: a pessoa ainda está digitando.
  const ownSaveRef = useRef<{ teams: TriviaTeam[]; participants: TriviaParticipant[] } | null>(null)

  // O rascunho é desta partida: ao trocar, o antigo nunca chega à tela.
  const current = draftState.sessionId === sessionId
    ? draftState
    : { sessionId, drafts: toDrafts(teams, participants) }
  if (current !== draftState) setDraftState(current)
  const teamDrafts = current.drafts

  const setTeamDrafts = useCallback((next: TeamDraft[] | ((drafts: TeamDraft[]) => TeamDraft[])) => {
    setDraftState((state) => ({
      ...state,
      drafts: typeof next === 'function' ? next(state.drafts) : next,
    }))
  }, [])

  useEffect(() => {
    const ownSave = ownSaveRef.current
    if (ownSave && !hasRosterChanges(ownSave.teams, ownSave.participants, teams, participants)) return
    if (teams.length > 0) setTeamDrafts(toDrafts(teams, participants))
  }, [participants, setTeamDrafts, teams])

  const canSave = useMemo(() => canSaveTeams(teamDrafts), [teamDrafts])
  const previewTeams = useMemo(() => convertDraftsToTeams(teamDrafts, teams), [teamDrafts, teams])
  const previewParticipants = useMemo(() => convertDraftsToParticipants(teamDrafts), [teamDrafts])
  const previewTurnSequence = useMemo(() => {
    const sortedTeams = [...previewTeams].sort((a, b) => a.order - b.order)
    return generateTurnSequence(sortedTeams, board as TriviaColumn[])
  }, [board, previewTeams])
  const previewQuestionCount = useMemo(() => countTotalTiles(board as TriviaColumn[]), [board])

  const addTeam = () => {
    setTeamDrafts((prev) => addTeamDraft(prev))
  }

  const removeTeam = (teamId: string) => {
    const previous = teamDrafts
    setTeamDrafts(removeTeamDraft(teamDrafts, teamId))
    if (previous.find(({ id }) => id === teamId)?.members.length) {
      toast(t('teams.notifications.removed'), {
        id: REMOVED_TEAM_TOAST,
        action: { label: t('play:actions.undo'), onClick: () => setTeamDrafts(previous) },
      })
    }
  }

  const updateTeam = (teamId: string, updates: Partial<Omit<TeamDraft, 'id' | 'members'>>) => {
    setTeamDrafts((prev) => updateTeamDraft(prev, teamId, updates))
  }

  const moveTeam = (teamId: string, direction: -1 | 1) => {
    setTeamDrafts((prev) => moveTeamDraft(prev, teamId, direction))
  }

  const addParticipant = (teamId: string) => {
    setTeamDrafts((prev) => addParticipantDraft(prev, teamId))
  }

  const addPlayers = (teamId: string, names: string[]) => {
    setTeamDrafts((prev) => addNamedParticipants(prev, teamId, names))
  }

  const removeParticipant = (teamId: string, participantId: string) => {
    setTeamDrafts((prev) => removeParticipantDraft(prev, teamId, participantId))
  }

  const updateParticipant = (
    teamId: string,
    participantId: string,
    updates: Partial<{ id: string; name: string; role: 'host' | 'assistant' | 'player'; email: string }>
  ) => {
    setTeamDrafts((prev) => updateParticipantDraft(prev, teamId, participantId, updates))
  }

  const moveParticipant = (teamId: string, participantId: string, direction: -1 | 1) => {
    setTeamDrafts((prev) => moveParticipantDraft(prev, teamId, participantId, direction))
  }

  /** Começa a preparação com dois times para preencher. */
  const startWithTwoTeams = useCallback(() => {
    setTeamDrafts((prev) => prev.length ? prev : [createNewTeamDraft(0), createNewTeamDraft(1)])
  }, [setTeamDrafts])

  /** Fechar sem salvar: o rascunho volta a ser o elenco da partida. */
  const discard = () => {
    toast.dismiss(REMOVED_TEAM_TOAST)
    setTeamDrafts(toDrafts(teams, participants))
  }

  /** Esvazia o rascunho para preparar outros times. */
  const reset = useCallback(() => {
    ownSaveRef.current = null
    setTeamDrafts([])
  }, [setTeamDrafts])

  const saveTeams = ({ silent = false } = {}) => {
    const newTeams = convertDraftsToTeams(teamDrafts, teams)
    const newParticipants = convertDraftsToParticipants(teamDrafts)
    const sortedTeams = [...newTeams].sort((a, b) => a.order - b.order)
    const newTurnSequence = generateTurnSequence(sortedTeams, board as TriviaColumn[])

    ownSaveRef.current = silent ? { teams: newTeams, participants: newParticipants } : null
    updateTeamsAndParticipants(newTeams, newParticipants, hasSameLineup(teams, newTeams) ? undefined : newTurnSequence)
    if (silent) return
    toast.dismiss(REMOVED_TEAM_TOAST)
    toast.success(t('teams.notifications.saved'))
  }

  const replaceTeamDrafts = (drafts: TeamDraft[]) => {
    setTeamDrafts(drafts)
  }

  return {
    teamDrafts,
    canSave,
    addTeam,
    removeTeam,
    updateTeam,
    moveTeam,
    addParticipant,
    addPlayers,
    removeParticipant,
    updateParticipant,
    moveParticipant,
    startWithTwoTeams,
    discard,
    reset,
    saveTeams,
    replaceTeamDrafts,
    previewTeams,
    previewParticipants,
    previewTurnSequence,
    previewQuestionCount,
  }
}
