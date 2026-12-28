import { ArrowLeft, Eye } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { useDialogBehavior } from '@/components/ui/useDialogBehavior'
import type { TriviaColumn, TriviaParticipant, TriviaQuestionTile, TriviaTeam } from '@/modules/trivia/types'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'
import type { PointDistribution } from '../types/control.types'
import { QuestionTimer } from './QuestionTimer'
import { ScoringControls } from './ScoringControls'

type QuestionDialogProps = {
  column: TriviaColumn
  columnIndex: number
  tile: TriviaQuestionTile
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  activeTeam: TriviaTeam | null
  activeParticipant: TriviaParticipant | null
  timerSeconds: number
  onTimeEdit: (seconds: number) => void
  onScore: (distributions: PointDistribution[]) => void
  onClose: () => void
}

/** Texto curto enche a tela; texto longo diminui até caber sem perder leitura. */
function textSize(text: string): string {
  if (text.length > 220) return 'max-w-[62ch] text-[clamp(1.1rem,1.7vw,1.9rem)] leading-snug'
  if (text.length > 90) return 'max-w-[44ch] text-[clamp(1.35rem,2.5vw,2.75rem)] leading-tight'
  return 'max-w-[26ch] text-[clamp(1.75rem,4.2vw,4.5rem)] leading-[1.12]'
}

/** A pergunta em tela cheia, grande o bastante para ler do sofá. */
export function QuestionDialog({
  column,
  columnIndex,
  tile,
  teams,
  participants,
  activeTeam,
  activeParticipant,
  timerSeconds,
  onTimeEdit,
  onScore,
  onClose,
}: QuestionDialogProps) {
  const { t } = useTranslation('play')
  const [answerVisible, setAnswerVisible] = useState(false)
  const ref = useDialogBehavior({ isOpen: true, onClose })
  const film = filmColor(column.theme?.primary, columnIndex)

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t('question.title', { film: column.film, points: tile.points })}
      tabIndex={-1}
      className="enter-rise fixed inset-0 z-50 flex flex-col bg-ground text-ink outline-none"
      style={{ '--film': film, '--film-ink': readableOn(film) } as CSSProperties}
    >
      <header className="flex shrink-0 items-center gap-2 bg-[var(--film)] px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-[var(--film-ink)] sm:gap-4 sm:px-5 sm:py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('question.back')}
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/15"
        >
          <ArrowLeft size={24} />
        </button>
        <p className="display-font min-w-0 flex-1 truncate text-lg font-bold sm:text-2xl">{column.film}</p>
        <p className="display-font shrink-0 pr-2 text-lg font-bold tabular-nums sm:text-3xl">{t('question.points', { count: tile.points })}</p>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-8 sm:pb-6">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2.5">
            {activeTeam ? <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: activeTeam.color }} /> : null}
            <span className="min-w-0 leading-tight">
              <span className="display-font block truncate text-xl font-bold lg:text-2xl">{activeParticipant?.name ?? t('turn.none')}</span>
              {activeTeam ? <span className="block truncate text-sm text-soft">{activeTeam.name}</span> : null}
            </span>
          </p>
          <QuestionTimer initialSeconds={timerSeconds} onTimeEdit={onTimeEdit} />
        </div>

        {/* Só o texto rola: os botões de pontuar ficam sempre à mão. */}
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto text-center">
          <div className="my-auto flex flex-col items-center gap-6 py-3">
          <p
            data-testid="question-text"
            className={`display-font whitespace-pre-line text-balance font-bold ${textSize(tile.question)}`}
          >
            {tile.question || t('question.noQuestion')}
          </p>
          {answerVisible ? (
            <button
              type="button"
              onClick={() => setAnswerVisible(false)}
              title={t('question.hideAnswer')}
              className="enter-rise rounded-2xl bg-accent/15 px-6 py-4"
            >
              <span className="block text-sm font-semibold text-soft">{t('question.answer')}</span>
              <span data-testid="answer-text" className={`display-font block whitespace-pre-line text-balance font-bold ${textSize(`${tile.question}${tile.answer}`)}`}>
                {tile.answer || t('question.noAnswer')}
              </span>
            </button>
          ) : (
            <Button variant="secondary" size="lg" onClick={() => setAnswerVisible(true)}>
              <Eye size={22} /> {t('question.showAnswer')}
            </Button>
          )}
          </div>
        </div>

        <ScoringControls
          teams={teams}
          participants={participants}
          activeTeamId={activeTeam?.id ?? null}
          activeParticipantId={activeParticipant?.id ?? null}
          basePoints={tile.points}
          onScore={onScore}
        />
      </div>
    </div>,
    document.body,
  )
}
