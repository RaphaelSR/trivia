import { Ban, Check, Minus, Percent, Plus, Users, type LucideIcon } from 'lucide-react'
import type { TriviaTeam } from '@/modules/trivia/types'
import { calculateMimicaPoints } from '@/modules/game/domain/scoring'
import { useTranslation } from '@/shared/i18n'
import type { MimicaScoringMode } from '@/shared/types/game'
import { Button } from './Button'

export const MIMICA_POINTS = { min: 10, max: 500, step: 10 } as const

type MimicaScoringProps = {
  points: number
  teams: Array<Pick<TriviaTeam, 'id' | 'name' | 'color'>>
  activeTeamId: string | null
  onPoints: (points: number) => void
  onScore: (mode: MimicaScoringMode, targetTeamId?: string) => void
}

/** Como foi a mímica: o mesmo painel na TV e no celular. */
export function MimicaScoring({ points, teams, activeTeamId, onPoints, onScore }: MimicaScoringProps) {
  const { t } = useTranslation(['game', 'play'])
  const others = teams.filter(({ id }) => id !== activeTeamId)
  const half = calculateMimicaPoints(points, 'half-current', teams.length)
  const each = calculateMimicaPoints(points, 'everyone', teams.length)
  const outcomes: Array<{ mode: MimicaScoringMode; icon: LucideIcon; label: string; hint: string; tone: string }> = [
    { mode: 'full-current', icon: Check, label: t('play:outcome.full'), hint: t('play:outcome.plus', { points }), tone: 'bg-good text-on-good hover:bg-good/90' },
    { mode: 'half-current', icon: Percent, label: t('play:outcome.half'), hint: t('play:outcome.plus', { points: half }), tone: 'bg-good/15 text-ink hover:bg-good/25' },
    { mode: 'everyone', icon: Users, label: t('mimica.everyone'), hint: t('mimica.each', { points: each }), tone: 'bg-raised text-ink hover:bg-line' },
    { mode: 'void', icon: Ban, label: t('play:outcome.none'), hint: t('play:outcome.noPoints'), tone: 'bg-raised text-ink hover:bg-line' },
  ]

  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] gap-2">
      <div role="group" aria-label={t('play:question.outcomeLabel')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {outcomes.map(({ mode, icon: Icon, label, hint, tone }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onScore(mode)}
            className={`pressable flex min-h-16 items-center justify-center gap-2.5 rounded-2xl px-3 py-2 lg:min-h-20 [@media(max-height:480px)]:min-h-11 [@media(max-height:480px)]:py-1 ${tone}`}
          >
            <Icon size={22} className="shrink-0" />
            <span className="text-left leading-tight">
              <span className="block font-bold lg:text-lg">{label}</span>
              <span className="block text-sm">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 [@media(max-height:480px)]:flex-nowrap">
        {others.length ? (
          <div role="group" aria-label={t('mimica.stolen')} className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:overflow-x-auto sm:flex-wrap [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:overflow-x-auto">
            <span className="shrink-0 text-soft">{t('mimica.stolen')}</span>
            {others.map((team) => (
              <Button key={team.id} variant="outline" onClick={() => onScore('steal', team.id)} className="max-w-[14rem] shrink-0">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                <span className="truncate">{team.name}</span>
              </Button>
            ))}
          </div>
        ) : null}
        <div className="flex shrink-0 items-center gap-1 sm:ml-auto">
          <Button variant="ghost" size="icon" aria-label={t('mimica.decreasePoints')} disabled={points <= MIMICA_POINTS.min} onClick={() => onPoints(points - MIMICA_POINTS.step)}>
            <Minus size={18} />
          </Button>
          <span className="min-w-28 text-center font-semibold tabular-nums">{t('mimica.worth', { points })}</span>
          <Button variant="ghost" size="icon" aria-label={t('mimica.increasePoints')} disabled={points >= MIMICA_POINTS.max} onClick={() => onPoints(points + MIMICA_POINTS.step)}>
            <Plus size={18} />
          </Button>
        </div>
      </div>
    </div>
  )
}
