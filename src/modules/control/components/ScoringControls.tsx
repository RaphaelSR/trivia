import { Ban, Check, Percent, Split, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { useStagePart } from '@/modules/remote/application/stage'
import { useTranslation } from '@/shared/i18n'
import type { PointDistribution } from '../types/control.types'

type ScoringControlsProps = {
  teams: Array<Pick<TriviaTeam, 'id' | 'name' | 'color'>>
  participants: TriviaParticipant[]
  activeTeamId: string | null
  activeParticipantId: string | null
  basePoints: number
  /** Só para quem acerta: parcial, erro e divisão seguem o valor da carta. */
  bonus?: number
  /** Lista vazia anula a pergunta. */
  onScore: (distributions: PointDistribution[]) => void
}

/** Um toque decide a rodada; "Dividir pontos" abre a divisão livre. */
export function ScoringControls({
  teams,
  participants,
  activeTeamId,
  activeParticipantId,
  basePoints,
  bonus = 0,
  onScore,
}: ScoringControlsProps) {
  const { t } = useTranslation('play')
  const [dividing, setDividing] = useState(false)
  const full = basePoints + bonus
  const half = Math.round(basePoints / 2)
  const others = teams.filter((team) => team.id !== activeTeamId)
  const toActive = (points: number): PointDistribution[] => activeTeamId
    ? [{ teamId: activeTeamId, points, participantId: activeParticipantId ?? undefined }]
    : []

  if (dividing) {
    return (
      <DividePoints
        teams={teams}
        participants={participants}
        activeTeamId={activeTeamId}
        half={half}
        onCancel={() => setDividing(false)}
        onScore={onScore}
      />
    )
  }

  const outcomes: Array<{ id: string; icon: LucideIcon; hint: string; tone: string; onClick: () => void }> = [
    { id: 'full', icon: Check, hint: t('outcome.plus', { points: full }), tone: 'bg-good text-on-good hover:bg-good/90', onClick: () => onScore(toActive(full)) },
    { id: 'half', icon: Percent, hint: t('outcome.plus', { points: half }), tone: 'bg-good/15 text-ink hover:bg-good/25', onClick: () => onScore(toActive(half)) },
    // Sem outro time não há quem receba: resta anular.
    ...(others.length ? [{ id: 'missed', icon: X, hint: t('outcome.others', { points: half }), tone: 'bg-bad/15 text-ink hover:bg-bad/25', onClick: () => onScore(others.map(({ id }) => ({ teamId: id, points: half }))) }] : []),
    { id: 'none', icon: Ban, hint: t('outcome.noPoints'), tone: 'bg-raised text-ink hover:bg-line', onClick: () => onScore([]) },
    { id: 'custom', icon: Split, hint: t('outcome.choose'), tone: 'bg-raised text-ink hover:bg-line max-sm:col-span-2 [@media(max-height:480px)]:col-span-1', onClick: () => setDividing(true) },
  ]

  return (
    <div role="group" aria-label={t('question.outcomeLabel')} className="grid grid-cols-2 gap-2 sm:grid-cols-5 [@media(max-height:480px)]:grid-cols-5 [@media(max-height:480px)]:gap-1">
      {outcomes.map(({ id, icon: Icon, hint, tone, onClick }) => (
        <button
          key={id}
          type="button"
          onClick={onClick}
          className={`pressable flex min-h-16 items-center justify-center gap-2.5 rounded-2xl px-3 py-2 lg:min-h-20 [@media(max-height:480px)]:min-h-11 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-sm ${tone}`}
        >
          <Icon size={22} className="shrink-0" />
          <span className="text-left leading-tight">
            <span className="block font-bold lg:text-lg">{t(`outcome.${id as 'full'}`)}</span>
            <span className="block text-sm">{hint}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

type DividePointsProps = {
  teams: Array<Pick<TriviaTeam, 'id' | 'name' | 'color'>>
  participants: TriviaParticipant[]
  activeTeamId: string | null
  half: number
  onCancel: () => void
  onScore: (distributions: PointDistribution[]) => void
}

function DividePoints({ teams, participants, activeTeamId, half, onCancel, onScore }: DividePointsProps) {
  const { t } = useTranslation(['play', 'common'])
  const [shares, setShares] = useState<Record<string, { points: number; participantId?: string }>>({})
  useStagePart('editing', true)
  // O botão que abriu esta divisão saiu da tela; sem isto o foco se perderia.
  const sectionRef = useRef<HTMLElement>(null)
  useEffect(() => sectionRef.current?.focus({ preventScroll: true }), [])
  const update = (teamId: string, change: Partial<{ points: number; participantId?: string }>) =>
    setShares((current) => ({ ...current, [teamId]: { ...(current[teamId] ?? { points: 0 }), ...change } }))
  const distributions = teams.flatMap(({ id }) => {
    const share = shares[id]
    return share?.points > 0 ? [{ teamId: id, points: share.points, participantId: share.participantId }] : []
  })

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={t('custom.title')}
      className="flex max-h-[68dvh] min-h-0 flex-col rounded-2xl bg-panel p-4 outline-none [@media(max-height:480px)]:p-2"
    >
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2 [@media(max-height:480px)]:mb-1">
        <h3 className="mr-auto text-lg font-bold">{t('custom.title')}</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShares(Object.fromEntries(
            teams.filter(({ id }) => id !== activeTeamId).map(({ id }) => [id, { points: half }]),
          ))}
        >
          {t('custom.othersHalf')}
        </Button>
      </div>
      <ul className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 overflow-y-auto p-1 md:landscape:grid-cols-2 lg:grid-cols-2">
        {teams.map((team) => (
          <li key={team.id} className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
            <span className="min-w-0 flex-1 truncate font-medium max-sm:basis-[calc(100%-2rem)]">{team.name}</span>
            <select
              aria-label={t('custom.credit', { team: team.name })}
              value={shares[team.id]?.participantId ?? ''}
              onChange={(event) => update(team.id, { participantId: event.target.value || undefined })}
              className="field min-w-0 max-sm:basis-[calc(100%-5.5rem)] sm:w-36"
            >
              <option value="">{t('custom.wholeTeam')}</option>
              {participants.filter(({ teamId }) => teamId === team.id).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              aria-label={t('custom.points', { team: team.name })}
              value={shares[team.id]?.points || ''}
              placeholder="0"
              onChange={(event) => update(team.id, { points: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
              className="field w-20 shrink-0 text-center font-bold"
            />
          </li>
        ))}
      </ul>
      <div className="mt-3 flex shrink-0 justify-end gap-2 [@media(max-height:480px)]:mt-1">
        <Button variant="ghost" onClick={onCancel}>{t('common:actions.back')}</Button>
        <Button disabled={!distributions.length} onClick={() => onScore(distributions)}>{t('custom.apply')}</Button>
      </div>
    </section>
  )
}
