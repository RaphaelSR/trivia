import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { readableOn } from '@/shared/theme/color'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import type { TurnBeat } from '../hooks/useTurnBeat'
import { PointFlight } from './PointFlight'

type GameHeaderProps = {
  activeParticipant: TriviaParticipant | null
  activeTeam: TriviaTeam | null
  nextParticipant: TriviaParticipant | null
  teams: TriviaTeam[]
  participantIdentities?: Record<string, ParticipantIdentity>
  /** Jogada sendo contada: o topo muda em ordem, não de uma vez. */
  beat?: TurnBeat | null
  scoresVisible: boolean
  onScoresVisibleChange: (visible: boolean) => void
  onOpenOrder: () => void
  onOpenScoreboard: () => void
}

/** Sempre à vista: quem joga, quem vem depois e quanto cada time tem. */
export function GameHeader({
  activeParticipant: currentParticipant,
  activeTeam: currentTeam,
  nextParticipant: currentNext,
  teams,
  participantIdentities = {},
  beat = null,
  scoresVisible,
  onScoresVisibleChange,
  onOpenOrder,
  onOpenScoreboard,
}: GameHeaderProps) {
  const { t } = useTranslation('play')
  const crowded = teams.length > 3
  const waiting = beat && !beat.turned ? beat.before : null
  const activeParticipant = waiting ? waiting.participant : currentParticipant
  const activeTeam = waiting ? waiting.team : currentTeam
  const nextParticipant = waiting ? waiting.next : currentNext
  const scoreOf = ({ id, score }: TriviaTeam) => (beat && !beat.landed ? beat.before.scores[id] : score) || 0
  const gainOf = (id: string) => (scoresVisible && beat?.landed ? beat.gains.find(({ teamId }) => teamId === id)?.points : 0) ?? 0
  const arriving = beat?.turned ? beat.pace : null

  return (
    <header className="bar-surface relative z-10 flex shrink-0 flex-col gap-2 border-b border-line px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:flex-row md:items-center md:gap-6 md:px-5 md:pb-3 md:pt-[max(0.75rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={onOpenOrder}
        title={t('turn.open')}
        className="pressable flex min-w-0 items-center gap-3 rounded-xl text-left hover:bg-raised md:-mx-2 md:min-w-[12rem] md:px-2 md:py-1"
      >
        {activeParticipant ? (
          <span className={`shrink-0 rounded-full p-0.5 ${arriving === 'bold' ? 'pace-hop' : arriving ? 'enter-rise' : ''}`} style={{ backgroundColor: activeTeam?.color }}>
            <ParticipantAvatar
              name={activeParticipant.name}
              src={participantIdentities[activeParticipant.id]?.avatarUrl}
              size={44}
              className="!bg-panel"
            />
          </span>
        ) : null}
        <span className="min-w-0">
          <span className="block truncate text-sm text-soft">
            {activeParticipant ? t('turn.now') : t('turn.none')}
            {activeTeam ? ` · ${activeTeam.name}` : ''}
          </span>
          {activeParticipant ? (
            <span data-testid="active-player" className={`display-font block truncate text-2xl font-bold leading-tight lg:text-3xl ${arriving ? 'enter-rise' : ''}`}>
              {activeParticipant.name}
            </span>
          ) : null}
        </span>
        {nextParticipant ? (
          <span className={`ml-auto max-w-[40%] shrink-0 text-right text-sm text-soft md:ml-4 md:max-w-40 md:text-left ${crowded ? 'md:max-lg:hidden' : ''}`}>
            {t('turn.then')}
            <span className="block truncate font-semibold text-ink">{nextParticipant.name}</span>
          </span>
        ) : null}
      </button>

      <div className="flex min-w-0 items-center gap-1 md:ml-auto">
        <button
          type="button"
          onClick={onOpenScoreboard}
          aria-label={[t('score.open'), ...(scoresVisible ? teams.map((team) => `${team.name} ${scoreOf(team)}`) : [])].join(', ')}
          className={`pressable flex min-w-0 flex-1 rounded-xl max-md:flex-wrap ${crowded ? 'gap-0.5 lg:gap-2' : 'gap-1.5 md:gap-2'}`}
        >
          {teams.map((team) => (
            <span
              key={team.id}
              data-testid="team-score"
              data-team={team.name}
              data-team-id={team.id}
              className={`relative flex flex-1 flex-col rounded-xl py-1.5 text-left md:max-w-[13rem] ${crowded ? 'min-w-[3.75rem] px-1.5 lg:min-w-[6rem] lg:px-3' : 'min-w-[4.75rem] px-3 md:min-w-[7rem]'} ${team.id === activeTeam?.id ? 'bg-raised' : ''}`}
            >
              <span className="flex items-center gap-1.5 text-sm text-soft">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                <span className="truncate">{team.name}</span>
              </span>
              <span data-testid="score-value" className={`display-font font-bold tabular-nums leading-none lg:text-3xl ${crowded ? 'text-xl' : 'text-2xl'} ${gainOf(team.id) ? `pace-gain-${beat?.pace}` : ''}`}>
                {scoresVisible ? scoreOf(team) : '••'}
              </span>
              {gainOf(team.id) ? (
                <span
                  key={beat?.id}
                  aria-hidden="true"
                  data-testid="score-gain"
                  className="enter-rise display-font absolute bottom-1 right-1.5 rounded-full px-2 text-base font-bold tabular-nums lg:text-xl"
                  style={{ backgroundColor: team.color, color: readableOn(team.color) }}
                >
                  {t('outcome.plus', { points: gainOf(team.id) })}
                </span>
              ) : null}
            </span>
          ))}
        </button>
        {teams.length ? (
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={!scoresVisible}
            aria-label={scoresVisible ? t('score.hide') : t('score.show')}
            onClick={() => onScoresVisibleChange(!scoresVisible)}
          >
            {scoresVisible ? <Eye size={20} /> : <EyeOff size={20} />}
          </Button>
        ) : null}
      </div>
      {beat?.pace === 'bold' && !beat.landed && scoresVisible ? <PointFlight key={beat.id} beat={beat} teams={teams} /> : null}
    </header>
  )
}
