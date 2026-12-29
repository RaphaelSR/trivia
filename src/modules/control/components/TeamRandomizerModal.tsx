import { ArrowLeft, Minus, Plus, Shuffle, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { buildTurnSequence, getRecommendedPreviewTurnCount } from '@/modules/game/domain/turn-order'
import type { ParticipantDraft, TeamDraft } from '../types/control.types'
import {
  buildRandomizedTeamDrafts,
  createParticipantId,
  secureBrowserRandom,
} from '../utils/teamUtils'
import { convertDraftsToParticipants, convertDraftsToTeams } from '../utils/sessionUtils'
import { isValidEmail } from '@/shared/utils/email'
import type { InvitedContact } from '@/modules/auth/services/normalized-history.service'
import { TurnOrderList } from './TurnOrderList'
import { useTranslation } from '@/shared/i18n'

type TeamRandomizerModalProps = {
  isOpen: boolean
  onClose: () => void
  onApply: (drafts: TeamDraft[]) => void
  teamDrafts: TeamDraft[]
  connectedFeaturesEnabled?: boolean
  inviteContacts: InvitedContact[]
  previewQuestionCount: number
}

function newCandidate(): ParticipantDraft {
  return { id: createParticipantId(), name: '', role: 'player' }
}

export function TeamRandomizerModal({
  isOpen,
  onClose,
  onApply,
  teamDrafts,
  connectedFeaturesEnabled = false,
  inviteContacts,
  previewQuestionCount,
}: TeamRandomizerModalProps) {
  const { t } = useTranslation(['control', 'play'])
  const [candidates, setCandidates] = useState<ParticipantDraft[]>([])
  const [wantedTeams, setWantedTeams] = useState(2)
  const [result, setResult] = useState<TeamDraft[] | null>(null)
  const [addedIndex, setAddedIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const current = teamDrafts.flatMap((team) => team.members.map((member) => ({ ...member })))
    const initialCandidates = current.length > 0 ? current : [newCandidate(), newCandidate()]
    setCandidates(initialCandidates)
    setWantedTeams(Math.max(teamDrafts.length, 2))
    setResult(null)
    setAddedIndex(null)
  }, [isOpen, teamDrafts])

  const namedCandidates = useMemo(
    () => candidates.filter((candidate) => candidate.name.trim().length > 0),
    [candidates],
  )
  const maxTeams = Math.max(namedCandidates.length, 2)
  const teamCount = Math.min(wantedTeams, maxTeams)

  const duplicateEmails = useMemo(() => {
    const counts = new Map<string, number>()
    candidates.forEach((candidate) => {
      const email = candidate.email?.trim().toLowerCase() ?? ''
      if (!isValidEmail(email)) return
      counts.set(email, (counts.get(email) ?? 0) + 1)
    })
    return [...counts.entries()].filter(([, count]) => count > 1).map(([email]) => email)
  }, [candidates])

  const preview = useMemo(() => {
    if (!result) return null
    const teams = convertDraftsToTeams(result, [])
    const participants = convertDraftsToParticipants(result)
    const turnCount = previewQuestionCount || getRecommendedPreviewTurnCount(teams, 1)
    return {
      teams,
      participants,
      sequence: buildTurnSequence(teams, turnCount),
    }
  }, [previewQuestionCount, result])

  const updateCandidate = (id: string, updates: Partial<ParticipantDraft>) => {
    setCandidates((current) => current.map((candidate) =>
      candidate.id === id ? { ...candidate, ...updates } : candidate,
    ))
    setResult(null)
  }

  const removeCandidate = (id: string) => {
    setCandidates((current) => current.filter((candidate) => candidate.id !== id))
    setResult(null)
  }

  const addCandidate = () => {
    setAddedIndex(candidates.length)
    setCandidates((current) => [...current, newCandidate()])
    setResult(null)
  }

  const draw = () => {
    const next = buildRandomizedTeamDrafts(
      teamDrafts,
      candidates,
      teamCount,
      secureBrowserRandom,
    )
    setResult(next.length > 0 ? next : null)
  }

  const canDraw = namedCandidates.length >= 2

  if (result && preview) {
    return (
      <Modal
        isOpen={isOpen}
        title={t('teamRandomizer.resultTitle')}
        onClose={onClose}
        footer={
          <>
            <Button
              variant="ghost"
              size="icon"
              className="mr-auto"
              aria-label={t('teamRandomizer.editPeople')}
              onClick={() => setResult(null)}
            >
              <ArrowLeft size={20} />
            </Button>
            <Button variant="outline" onClick={draw}><Shuffle size={18} />{t('teamRandomizer.drawAgain')}</Button>
            <Button
              onClick={() => {
                onApply(result)
                onClose()
              }}
            >
              {t('teamRandomizer.useFormation')}
            </Button>
          </>
        }
      >
        <ul aria-live="polite" className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {result.map((team) => (
            <li key={team.id} className="min-w-0">
              <h3 className="flex items-center gap-2.5 text-lg font-bold">
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                <span className="truncate">{team.name}</span>
              </h3>
              <ul className="mt-1 pl-6">
                {team.members.map((member) => <li key={member.id} className="truncate py-0.5">{member.name}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <h3 className="mb-1 mt-6 border-t border-line pt-4 text-lg font-bold">{t('teamRandomizer.firstTurns')}</h3>
        <TurnOrderList teams={preview.teams} participants={preview.participants} turnSequence={preview.sequence} limit={6} />
      </Modal>
    )
  }

  return (
    <Modal
      isOpen={isOpen}
      title={t('teamRandomizer.title')}
      onClose={onClose}
      footer={
        <>
          {!canDraw ? <p className="mr-auto text-sm text-soft">{t('teamRandomizer.invalidSetup')}</p> : null}
          <Button onClick={draw} disabled={!canDraw}><Shuffle size={18} />{t('teamRandomizer.draw')}</Button>
        </>
      }
    >
      <div role="group" aria-label={t('teamRandomizer.teamCount')} className="mb-4 flex items-center gap-1">
        <span className="mr-auto font-semibold">{t('teamRandomizer.teamCount')}</span>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('teamRandomizer.fewerTeams')}
          disabled={teamCount <= 2}
          onClick={() => setWantedTeams(teamCount - 1)}
        >
          <Minus size={18} />
        </Button>
        <output className="display-font w-12 text-center text-2xl font-bold tabular-nums">{teamCount}</output>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('teamRandomizer.moreTeams')}
          disabled={teamCount >= maxTeams}
          onClick={() => setWantedTeams(teamCount + 1)}
        >
          <Plus size={18} />
        </Button>
      </div>

      <ul className="grid gap-2">
        {candidates.map((candidate, index) => (
          <li key={candidate.id} className="flex items-start gap-1">
            <div className="grid min-w-0 flex-1 gap-1.5 sm:auto-cols-fr sm:grid-flow-col">
              <input
                value={candidate.name}
                autoFocus={index === addedIndex}
                enterKeyHint="next"
                onChange={(event) => updateCandidate(candidate.id, { name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && candidate.name.trim()) addCandidate()
                }}
                placeholder={t('teamRandomizer.personName')}
                aria-label={t('teams.playerName', { number: index + 1 })}
                className="field"
              />
              {connectedFeaturesEnabled ? (
                <div>
                  <input
                    type="email"
                    list="draw-invite-contacts"
                    value={candidate.email ?? ''}
                    onChange={(event) => updateCandidate(candidate.id, { email: event.target.value })}
                    placeholder={t('teams.emailPlaceholder')}
                    aria-label={t('teams.emailLabel', { name: candidate.name || `${t('teams.defaults.participant')} ${index + 1}` })}
                    className="field"
                  />
                  {candidate.email?.trim() && !isValidEmail(candidate.email.trim()) ? (
                    <p className="mt-1 text-sm text-warn">{t('teams.invalidEmail')}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('setup.removePlayer', { ns: 'play', name: candidate.name || `${t('teams.defaults.participant')} ${index + 1}` })}
              onClick={() => removeCandidate(candidate.id)}
            >
              <X size={18} />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" className="mt-2" onClick={addCandidate}>
        <UserPlus size={18} />{t('teams.addParticipant')}
      </Button>

      {connectedFeaturesEnabled ? (
        <datalist id="draw-invite-contacts">
          {inviteContacts.map(({ email, lastName }) => <option key={email} value={email} label={lastName} />)}
        </datalist>
      ) : null}
      {duplicateEmails.length ? (
        <p role="alert" className="mt-2 text-sm text-warn">{t('teamRandomizer.duplicateEmail')}</p>
      ) : null}
    </Modal>
  )
}
