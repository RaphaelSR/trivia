import { Check, Eye, Megaphone, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal'
import { Modal } from '@/components/ui/Modal'
import { betResult, maxBet, pickBetCard, SMALL_BET, type FinalBet } from '@/modules/game/domain/final-bet'
import { holdHistory } from '@/modules/game/infrastructure/history-gate'
import type { TriviaColumn, TriviaQuestionTile, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'

type FinalBetDialogProps = {
  board: TriviaColumn[]
  teams: TriviaTeam[]
  /** A partida já entrou no histórico da conta, que não muda mais. */
  archived: boolean
  onApply: (bet: FinalBet) => void
  onClose: () => void
}

type Theme = { film: string; color: string; tile: TriviaQuestionTile | null }

/** Última rodada, todos juntos: escolhe o tema, aposta, responde. A resposta continua valendo de viva voz. */
export function FinalBetDialog({ board, teams, archived, onApply, onClose }: FinalBetDialogProps) {
  const { t } = useTranslation(['play', 'common'])
  const [theme, setTheme] = useState<Theme | null>(null)
  const [wagers, setWagers] = useState<Record<string, number>>({})
  const [asking, setAsking] = useState(false)
  const [answerVisible, setAnswerVisible] = useState(false)
  const [results, setResults] = useState<Record<string, boolean>>({})
  const [leaving, setLeaving] = useState(false)

  useEffect(() => holdHistory(), [])

  // O botão tocado some a cada passo; sem isto o foco do teclado se perderia.
  const stepRef = useRef<HTMLDivElement>(null)
  const step = `${theme !== null}-${asking}-${answerVisible}`
  const shownStep = useRef(step)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    stepRef.current?.focus({ preventScroll: true })
  }, [step])

  const themes = board.flatMap(({ film, tiles, theme: palette }, index) => {
    const tile = pickBetCard(tiles)
    return tile ? [{ film, color: filmColor(palette?.primary, index), tile }] : []
  })
  const betting = teams.filter(({ id }) => wagers[id] > 0)
  const close = () => { if (betting.length) setLeaving(true); else onClose() }
  const apply = () => {
    if (!theme) return
    onApply({
      card: theme.tile ? { tileId: theme.tile.id } : { film: theme.film, question: t('bet.spokenQuestion'), answer: t('bet.spokenAnswer') },
      bets: betting.map(({ id }) => ({ teamId: id, wager: wagers[id], correct: results[id] })),
    })
  }

  return (
    <>
      <Modal
        isOpen
        title={t('bet.title')}
        placement="full"
        onClose={close}
        footer={!theme ? undefined : asking ? (
          <>
            {theme.tile && !answerVisible ? <Button variant="secondary" size="lg" onClick={() => setAnswerVisible(true)}><Eye size={20} />{t('bet.answer')}</Button> : null}
            <Button size="lg" disabled={betting.some(({ id }) => results[id] === undefined)} onClick={apply}>{t('bet.apply')}</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="lg" onClick={() => setTheme(null)}>{t('bet.otherTheme')}</Button>
            <Button size="lg" disabled={!betting.length} onClick={() => setAsking(true)}>{t(theme.tile ? 'bet.show' : 'bet.ask')}</Button>
          </>
        )}
      >
        <div ref={stepRef} tabIndex={-1} className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-6 outline-none">
          {!theme ? (
            <>
              <div>
                <h3 className="display-font text-3xl font-bold sm:text-4xl">{t('bet.chooseTheme')}</h3>
                <p className="mt-2 max-w-prose text-lg text-soft">{t('bet.how', { points: SMALL_BET })}</p>
                {archived ? <p role="note" className="mt-2 max-w-prose font-semibold text-warn">{t('bet.archived')}</p> : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {themes.map((item) => (
                  <button key={item.tile.id} type="button" onClick={() => setTheme(item)} className="pressable display-font min-h-20 rounded-2xl px-5 py-4 text-left text-xl font-bold [overflow-wrap:anywhere]" style={{ backgroundColor: item.color, color: readableOn(item.color) }}>
                    {item.film}
                  </button>
                ))}
                <button type="button" onClick={() => setTheme({ film: t('bet.title'), color: 'var(--color-raised)', tile: null })} className="pressable flex min-h-20 items-center gap-3 rounded-2xl border-2 border-line px-5 py-4 text-left text-xl font-bold">
                  <Megaphone size={24} className="shrink-0 text-accent-ink" />{t('bet.spoken')}
                </button>
              </div>
            </>
          ) : asking ? (
            <>
              <div className="text-center">
                <p className="text-lg font-semibold text-soft">{theme.tile ? theme.film : t('bet.spoken')}</p>
                <p data-testid="bet-question" className="display-font whitespace-pre-line text-balance py-3 text-[clamp(1.75rem,4.5vw,4rem)] font-bold leading-tight [overflow-wrap:anywhere]">{theme.tile?.question ?? t('bet.spokenNow')}</p>
                {theme.tile && answerVisible ? <p role="status" className="enter-rise display-font text-balance text-2xl font-bold text-good sm:text-4xl">{theme.tile.answer}</p> : null}
              </div>
              <ul className="grid gap-2">
                {betting.map((team) => {
                  const correct = results[team.id]
                  const points = correct === undefined ? null : betResult(team.score, { wager: wagers[team.id], correct })
                  return (
                    <li key={team.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-raised px-4 py-3">
                      <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                      <span className="min-w-0 flex-1 truncate text-xl font-semibold">{team.name}</span>
                      <span className="display-font text-2xl font-bold tabular-nums">{points === null ? wagers[team.id] : points > 0 ? `+${points}` : points}</span>
                      <div role="group" aria-label={t('bet.resultOf', { team: team.name })} className="flex gap-2 max-sm:w-full">
                        <Result on={correct === true} tone="bg-good text-on-good" onClick={() => setResults((current) => ({ ...current, [team.id]: true }))}><Check size={20} />{t('outcome.full')}</Result>
                        <Result on={correct === false} tone="bg-bad text-on-bad" onClick={() => setResults((current) => ({ ...current, [team.id]: false }))}><X size={20} />{t('outcome.missed')}</Result>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <>
              <div>
                <p className="text-lg font-semibold text-soft">{t('bet.theme')}</p>
                <h3 className="display-font text-3xl font-bold [overflow-wrap:anywhere] sm:text-5xl">{theme.tile ? theme.film : t('bet.spoken')}</h3>
                <p className="mt-2 max-w-prose text-lg text-soft">{t('bet.paper')}</p>
              </div>
              <ul className="grid gap-2">
                {teams.map((team) => {
                  const max = maxBet(team.score)
                  const set = (value: number) => setWagers((current) => ({ ...current, [team.id]: Math.min(Math.max(Math.round(value) || 0, 0), max) }))
                  return (
                    <li key={team.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-raised px-4 py-3">
                      <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xl font-semibold">{team.name}</span>
                        <span className="text-soft">{t('bet.limit', { points: max })}</span>
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="0"
                          max={max}
                          inputMode="numeric"
                          placeholder="0"
                          aria-label={t('bet.of', { team: team.name })}
                          value={wagers[team.id] || ''}
                          onChange={(event) => set(Number(event.target.value))}
                          className="field display-font w-24 text-center text-2xl font-bold"
                        />
                        <Button variant="outline" aria-label={t('bet.allOf', { team: team.name })} onClick={() => set(max)}>{t('bet.all')}</Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      </Modal>
      <ConfirmActionModal
        isOpen={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={onClose}
        title={t('bet.leaveTitle')}
        description={t('bet.leaveHint')}
        confirmLabel={t('bet.leave')}
        cancelLabel={t('bet.stay')}
      />
    </>
  )
}

function Result({ on, tone, onClick, children }: { on: boolean; tone: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`pressable flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-bold ${on ? tone : 'bg-panel'}`}>{children}</button>
}
