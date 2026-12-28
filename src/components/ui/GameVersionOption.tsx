import { describeMove } from '@/modules/game/infrastructure/session-checkpoint.service'
import type { TriviaSession } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { useGameSummary } from './useGameSummary'

type GameVersionOptionProps = {
  source: 'device' | 'cloud'
  session: TriviaSession
  updatedAt: string | null
  /** Só quando as partidas são diferentes: na mesma partida o nome se repete. */
  title?: string
  recommended?: boolean
  /** Única opção: o botão é o principal da janela. */
  only?: boolean
  busy?: boolean
  onChoose: () => void
}

/** Uma das versões entre as quais escolher: a deste aparelho ou a da conta. */
export function GameVersionOption({ source, session, updatedAt, title, recommended = false, only = false, busy, onChoose }: GameVersionOptionProps) {
  const { t } = useTranslation('control')
  const { progress, scores, stamp } = useGameSummary()
  const event = session.eventLog?.at(-1)
  const move = describeMove(event)
  const team = session.teams?.find(({ id }) => id === event?.teamId)?.name ?? t('sessionStart.teamFallback')
  let lastMove: string | null = null
  if (event && move.type === 'mimica') lastMove = t('sessionStart.lastAction.mimica', { team, points: move.points })
  if (event && move.type === 'trivia-void') {
    lastMove = t('sessionStart.lastAction.void', { film: move.film ?? t('sessionStart.filmFallback') })
  }
  if (event && move.type === 'trivia-answer') {
    lastMove = t('sessionStart.lastAction.answer', { team, film: move.film ?? t('sessionStart.filmFallback'), points: move.points })
  }

  return (
    <section className={`flex min-w-0 flex-col rounded-2xl p-4 ${recommended ? 'bg-accent/15' : 'bg-raised'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-lg font-bold">{source === 'cloud' ? t('sessionStart.cloud') : t('sessionStart.device')}</h3>
        {recommended ? <span className="text-sm font-semibold text-accent-ink">{t('sessionStart.recommended')}</span> : null}
      </div>
      {title ? <p className="truncate font-semibold">{title}</p> : null}
      <p className="mt-2 font-semibold tabular-nums">{progress(session)}</p>
      <p className="break-words">{scores(session)}</p>
      <p className="mb-4 mt-2 text-sm text-soft">
        {lastMove ? <span className="block">{lastMove}</span> : null}
        {t('sessionStart.updated', { date: stamp(updatedAt) })}
      </p>
      <Button variant={recommended || only ? 'primary' : 'outline'} disabled={busy} onClick={onChoose} className="mt-auto w-full">
        {source === 'cloud' ? t('sessionStart.openCloud') : t('sessionStart.openDevice')}
      </Button>
    </section>
  )
}
