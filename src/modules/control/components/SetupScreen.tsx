import { ArrowLeft, ArrowRight, CircleHelp, Play, ScrollText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { countTotalTiles } from '@/modules/game/domain/board.utils'
import { useTranslation } from '@/shared/i18n'
import type { useTeamManagement } from '../hooks/useTeamManagement'
import { DoubleCardsField, DrawBonusField } from './StepperField'
import { SetupFilms, type SetupFilmActions } from './SetupFilms'
import { SetupTeams } from './SetupTeams'

const STEPS = ['teams', 'films'] as const
type SetupStep = (typeof STEPS)[number]

type SetupScreenProps = {
  title: string
  onTitleChange: (title: string) => void
  /** Com os times já prontos, a preparação reabre nos filmes. */
  initialStep: SetupStep
  management: ReturnType<typeof useTeamManagement>
  films: SetupFilmActions
  drawBonus: number
  onDrawBonusChange: (points: number) => void
  doubleCards: number
  onDoubleCardsChange: (count: number) => void
  onRules: () => void
  onStart: (pin: string) => void
  onExit: () => void
  onHelp: () => void
}

/** Primeiro os times, depois os filmes. Perguntas podem ficar para durante a partida. */
export function SetupScreen({ title, onTitleChange, initialStep, management, films, drawBonus, onDrawBonusChange, doubleCards, onDoubleCardsChange, onRules, onStart, onExit, onHelp }: SetupScreenProps) {
  const { t } = useTranslation(['play', 'common'])
  const [pin, setPin] = useState('')
  const [step, setStep] = useState<SetupStep>(initialStep)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { teamDrafts } = management
  const questions = countTotalTiles(films.board)
  const players = teamDrafts.reduce((sum, team) => sum + team.members.length, 0)
  const empty = teamDrafts.find((team) => team.members.length === 0)

  const missing = teamDrafts.filter((team) => team.members.length > 0).length < 2
    ? t('setup.needTeams')
    : empty
      ? t('setup.needPlayers', { name: empty.name })
      : null
  const summary = [
    t('common:entities.player', { count: players }),
    ...(questions ? [t('common:entities.question', { count: questions })] : []),
  ].join(' · ')

  // Ao trocar de passo, a leitura recomeça do título e do alto da tela.
  const shownStep = useRef(step)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    headingRef.current?.focus()
  }, [step])

  return (
    <div className="relative z-10 flex h-full flex-col bg-ground/90">
      <header className="flex shrink-0 items-center gap-1 px-2 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[max(1rem,env(safe-area-inset-top))]">
        <Button variant="ghost" size="icon" aria-label={t('setup.exit')} onClick={onExit}><ArrowLeft size={22} /></Button>
        <h1 className="sr-only">{t('setup.title')}</h1>
        <input
          value={title}
          aria-label={t('setup.name')}
          onChange={(event) => onTitleChange(event.target.value)}
          className="display-font min-h-12 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-2xl font-bold hover:bg-raised focus:bg-raised sm:!text-4xl"
        />
        <Button variant="ghost" size="icon" aria-label={t('setup.help')} onClick={onHelp}><CircleHelp size={22} /></Button>
      </header>

      <div key={step} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-4 sm:px-8">
          <p className="text-sm font-semibold text-soft">{t('setup.step', { current: STEPS.indexOf(step) + 1, total: STEPS.length })}</p>
          <h2 ref={headingRef} tabIndex={-1} className="mb-4 text-2xl font-bold outline-none">{t(`setup.${step}`)}</h2>
          {step === 'teams' ? <SetupTeams management={management} /> : (
            <>
              <SetupFilms {...films} />
              <section aria-labelledby="setup-rules" className="mt-6">
                <h3 id="setup-rules" className="mb-2 font-semibold text-soft">{t('setup.rules')}</h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-panel px-4 py-3">
                  <div className="min-w-[13rem] flex-1">
                    <p className="font-semibold">{t('bonus.title')}</p>
                    <p className="text-sm text-soft">{t('bonus.hint')}</p>
                  </div>
                  <DrawBonusField value={drawBonus} onChange={onDrawBonusChange} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-panel px-4 py-3">
                  <div className="min-w-[13rem] flex-1">
                    <p className="font-semibold">{t('double.title')}</p>
                    <p className="text-sm text-soft">{t('double.hint')}</p>
                  </div>
                  <DoubleCardsField value={doubleCards} onChange={onDoubleCardsChange} />
                </div>
                <Button variant="outline" className="mt-2" onClick={onRules}><ScrollText size={18} />{t('setup.showRules')}</Button>
              </section>
              {/* Com PIN valendo, trocar por outro sem saber o atual abriria as respostas. */}
              {films.locked ? null : <details className="mt-6">
                <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-soft hover:text-ink">{t('setup.protect')}</summary>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  aria-label={t('setup.protect')}
                  onChange={(event) => setPin(event.target.value)}
                  className="field max-w-48"
                />
                <p className="mt-1.5 text-sm text-soft">{t('setup.pinHint')}</p>
              </details>}
            </>
          )}
        </div>
      </div>

      <footer className="bar-surface flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
        <p aria-live="polite" className="min-w-0 flex-1 text-soft max-sm:basis-full max-sm:text-sm">
          {missing ?? (step === 'films' && !questions ? t('setup.questionsLater') : summary)}
        </p>
        {step === 'teams' ? (
          <Button size="lg" className="max-sm:flex-1" disabled={missing !== null} onClick={() => setStep('films')}>
            {t('setup.next')}<ArrowRight size={20} />
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="lg" aria-label={t('setup.backToTeams')} onClick={() => setStep('teams')}><ArrowLeft size={20} />{t('setup.teams')}</Button>
            <Button size="lg" className="whitespace-nowrap max-sm:flex-1 max-sm:px-3" disabled={missing !== null} onClick={() => onStart(pin)}>
              <Play size={20} />{t('setup.start')}
            </Button>
          </>
        )}
      </footer>
    </div>
  )
}
