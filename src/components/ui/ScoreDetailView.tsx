import type { ScoreEntry } from '@/modules/game/domain/score-entries'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { Modal } from './Modal'

type ScoreDetailViewProps = {
  isOpen: boolean
  onClose: () => void
  participant: TriviaParticipant
  team: TriviaTeam
  entries: ScoreEntry[]
}

/** As jogadas de uma pessoa, na ordem em que aconteceram. */
export function ScoreDetailView({ isOpen, onClose, participant, team, entries }: ScoreDetailViewProps) {
  const { t } = useTranslation(['game', 'common'])
  const moves = entries
    .filter(({ kind, participantId, points }) => participantId === participant.id && (kind === 'mimica' || points > 0))
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
  const total = moves.reduce((sum, { points }) => sum + points, 0)

  return (
    <Modal
      isOpen={isOpen}
      title={participant.name}
      description={t('scoreDetail.summary', { team: team.name, points: t('common:entities.point', { count: total }) })}
      onClose={onClose}
    >
      {moves.length ? (
        <ol className="divide-y divide-line">
          {moves.map(({ id, kind, points, film, question, answer, mode = 'full-current' }) => (
            <li key={id} className="flex items-start gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{kind === 'mimica' ? t('scoreDetail.mimica') : question}</p>
                <p className="text-sm text-soft">
                  {kind === 'mimica' ? t(`scoreDetail.modes.${mode}`) : [film, answer].filter(Boolean).join(': ')}
                </p>
              </div>
              <span className="display-font text-xl font-bold tabular-nums">{t('scoreDetail.points', { points })}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-8 text-center text-soft">{t('scoreDetail.empty')}</p>
      )}
    </Modal>
  )
}
