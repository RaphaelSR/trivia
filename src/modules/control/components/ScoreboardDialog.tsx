import { ChevronRight } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import type { ScoreEntry } from '@/modules/game/domain/score-entries'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import { buildParticipantScoreBreakdown, buildTeamScoreboard } from '../utils/scoreboardUtils'

type ScoreboardDialogProps = {
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  entries: ScoreEntry[]
  participantIdentities: Record<string, ParticipantIdentity>
  onOpenParticipant: (participantId: string) => void
}

export function ScoreboardDialog({ onClose, teams, participants, entries, participantIdentities, onOpenParticipant }: ScoreboardDialogProps) {
  const { t } = useTranslation(['play', 'common'])
  const ranking = buildTeamScoreboard(teams)
  const best = Math.max(1, ...ranking.map(({ points }) => points))

  return (
    <Modal isOpen title={t('scoreboard.title')} onClose={onClose} size="lg">
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-2">
        {ranking.map(({ team, points }) => (
          <li key={team.id}>
            <div className="flex items-end gap-3">
              <h3 className="min-w-0 flex-1 truncate text-lg font-bold">{team.name}</h3>
              <span className="display-font text-3xl font-bold tabular-nums leading-none">{points}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full origin-left rounded-full"
                style={{ backgroundColor: team.color, transform: `scaleX(${Math.max(0, points) / best})` }}
              />
            </div>
            <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-x-4 sm:grid-cols-2">
              {buildParticipantScoreBreakdown(team, participants, entries).map(({ participant, points: own, triviaPoints, mimicaPoints }) => (
                <li key={participant.id}>
                  <button
                    type="button"
                    onClick={() => onOpenParticipant(participant.id)}
                    aria-label={t('scoreboard.detail', { name: participant.name })}
                    className="pressable flex min-h-12 w-full items-center gap-2.5 rounded-xl px-1.5 text-left hover:bg-raised"
                  >
                    <ParticipantAvatar name={participant.name} src={participantIdentities[participant.id]?.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate font-medium">{participant.name}</span>
                      {mimicaPoints ? (
                        <span className="block text-sm text-soft">
                          {t('scoreboard.trivia', { count: triviaPoints })}, {t('scoreboard.mimica', { count: mimicaPoints })}
                        </span>
                      ) : null}
                    </span>
                    <span className="font-bold tabular-nums">{own}</span>
                    <ChevronRight size={16} className="text-soft" />
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Modal>
  )
}
