import { useEffect } from 'react'
import { buildParticipantScoreBreakdown, buildTeamScoreboard } from '@/modules/control/utils/scoreboardUtils'
import type { ScoreEntry } from '@/modules/game/domain/score-entries'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import { emitThemeMoment } from '@/shared/theme/theme-moments'
import { Button } from './Button'
import { Modal } from './Modal'

type GameEndModalProps = {
  isOpen: boolean
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  entries: ScoreEntry[]
  onShowMimica?: () => void
}

export function GameEndModal({ isOpen, onClose, teams, participants, entries, onShowMimica }: GameEndModalProps) {
  const { t } = useTranslation(['game', 'common'])
  const ranking = buildTeamScoreboard(teams)

  useEffect(() => {
    if (isOpen) emitThemeMoment('game-end')
  }, [isOpen])
  const champions = ranking.filter(({ points }) => points === ranking[0].points)
  const others = ranking.slice(champions.length)
  const tied = champions.length > 1

  const players = teams.flatMap((team) => buildParticipantScoreBreakdown(team, participants, entries))
  const best = Math.max(0, ...players.map(({ points }) => points))
  const bestPlayers = best > 0 ? players.filter(({ points }) => points === best) : []
  const membersOf = (team: TriviaTeam) =>
    participants.filter(({ teamId }) => teamId === team.id).map(({ name }) => name).join(', ')

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('end.title')}
      placement="full"
      footer={(
        <>
          {onShowMimica ? <Button variant="outline" onClick={onShowMimica}>{t('end.playMimica')}</Button> : null}
          <Button onClick={onClose}>{t('end.close')}</Button>
        </>
      )}
    >
      <div className="mx-auto flex min-h-full max-w-7xl flex-col gap-6">
        <section
          aria-label={t(tied ? 'end.tie' : 'end.champion')}
          className={`grid flex-1 gap-2 ${tied ? 'sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]' : ''}`}
        >
          {champions.map(({ team, points }, index) => (
            <div
              key={team.id}
              className="enter-rise flex min-w-0 flex-col items-center justify-center rounded-3xl px-4 py-8 text-center"
              style={{ backgroundColor: team.color, color: readableOn(team.color), animationDelay: `${index * 120}ms`, animationDuration: '600ms' }}
            >
              <p className="text-xl font-semibold sm:text-3xl">{t(tied ? 'end.tie' : 'end.champion')}</p>
              <h3 className={`max-w-full py-2 font-bold leading-none [overflow-wrap:anywhere] ${tied ? 'text-[clamp(2.5rem,5vw,5.5rem)]' : 'text-[clamp(3.5rem,11vw,11rem)]'}`}>
                {team.name}
              </h3>
              <p className="display-font text-3xl font-bold tabular-nums sm:text-5xl">{t('common:entities.point', { count: points })}</p>
              <p className="mt-3 text-lg sm:text-xl">{membersOf(team)}</p>
            </div>
          ))}
        </section>

        <div className="grid gap-x-12 gap-y-4 lg:grid-cols-[1fr_auto]">
          {others.length ? (
            <ol className="divide-y divide-line">
              {others.map(({ team, points }, index) => (
                <li
                  key={team.id}
                  className="enter-rise flex min-h-14 items-center gap-3 text-xl sm:text-2xl"
                  style={{ animationDelay: `${500 + index * 120}ms` }}
                >
                  <span className="w-9 shrink-0 tabular-nums text-soft">
                    {t('end.position', { position: ranking.findIndex((entry) => entry.points === points) + 1 })}
                  </span>
                  <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{team.name}</span>
                  <span className="display-font font-bold tabular-nums">{points}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {bestPlayers.length ? (
            <div className="enter-rise lg:self-center lg:text-right" style={{ animationDelay: '900ms' }}>
              <p className="text-soft">{t('end.bestPlayer', { count: bestPlayers.length })}</p>
              <p className="display-font text-2xl font-bold sm:text-3xl">
                {bestPlayers.map(({ participant }) => participant.name).join(', ')}
              </p>
              <p className="tabular-nums">{t('common:entities.point', { count: best })}</p>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
