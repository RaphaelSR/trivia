import { useTranslation } from '@/shared/i18n'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'

type TurnOrderListProps = {
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  turnSequence: string[]
  /** Ausente: a ordem ainda é um rascunho. */
  activeTurnIndex?: number
  limit?: number
}

/** A sequência a partir de agora. O que já passou vira só uma contagem. */
export function TurnOrderList({ teams, participants, turnSequence, activeTurnIndex, limit }: TurnOrderListProps) {
  const { t } = useTranslation('play')
  const start = activeTurnIndex ?? 0
  const upcoming = turnSequence.slice(start, limit ? start + limit : undefined)

  if (!upcoming.length) return <p className="py-8 text-center text-soft">{t('order.empty')}</p>

  return (
    <>
      {start > 0 ? <p className="mb-2 text-sm text-soft">{t('order.past', { count: start })}</p> : null}
      <ol className="grid gap-0.5">
        {upcoming.map((participantId, offset) => {
          const participant = participants.find(({ id }) => id === participantId)
          const team = teams.find(({ id }) => id === participant?.teamId)
          const isNow = activeTurnIndex !== undefined && offset === 0
          return (
            <li
              key={`${start + offset}-${participantId}`}
              aria-current={isNow ? 'step' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 ${isNow ? 'bg-accent/15 font-bold' : ''}`}
            >
              <span className="w-7 text-right text-sm tabular-nums text-soft">{start + offset + 1}</span>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team?.color }} />
              <span className="min-w-0 truncate">{participant?.name}</span>
              <span className="min-w-0 truncate text-sm font-normal text-soft">{team?.name}</span>
              {isNow ? <span className="ml-auto text-sm text-accent-ink">{t('order.now')}</span> : null}
            </li>
          )
        })}
      </ol>
    </>
  )
}
