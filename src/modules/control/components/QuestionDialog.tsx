import { ArrowLeft, Eye } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { DrawBonusChip } from '@/components/ui/DrawBonusChip'
import { useDialogBehavior } from '@/components/ui/useDialogBehavior'
import type { TriviaColumn, TriviaParticipant, TriviaQuestionTile, TriviaTeam } from '@/modules/trivia/types'
import { useStagePart } from '@/modules/remote/application/stage'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'
import type { CardBonus, PointDistribution } from '../types/control.types'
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
  /** Presente só em carta sorteada, quando a partida tem bônus. */
  bonus?: CardBonus | null
  onBonusChange?: (active: boolean) => void
  /** Lugar da carta no quadro, de onde a pergunta cresce. */
  openedFrom?: DOMRect | null
  onTimeEdit: (seconds: number) => void
  onScore: (distributions: PointDistribution[]) => void
  onClose: () => void
}

/** Texto curto enche a tela; texto longo diminui até caber sem perder leitura. */
function textSize(text: string): string {
  if (text.length > 220) return 'max-w-[62ch] text-[clamp(1.1rem,2vw,2.25rem)] leading-snug'
  if (text.length > 90) return 'max-w-[44ch] text-[clamp(1.35rem,2.8vw,3rem)] leading-tight'
  return 'max-w-[26ch] text-[clamp(1.75rem,4.2vw,4.5rem)] leading-[1.12]'
}

/** Em tela baixa ou com pergunta longa, a resposta pode nascer fora da vista. */
const showAnswer = (element: HTMLElement | null) => element?.scrollIntoView?.({ block: 'nearest' })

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
  bonus = null,
  onBonusChange = () => undefined,
  openedFrom = null,
  onTimeEdit,
  onScore,
  onClose,
}: QuestionDialogProps) {
  const { t } = useTranslation('play')
  const [answerVisible, setAnswerVisible] = useState(false)
  useStagePart('answer', { visible: answerVisible, show: setAnswerVisible })
  const ref = useDialogBehavior({ isOpen: true, onClose })
  const film = filmColor(column.theme?.primary, columnIndex)
  const growth: Record<string, string | number> = openedFrom ? {
    '--from-x': `${openedFrom.left}px`,
    '--from-y': `${openedFrom.top}px`,
    '--from-w': openedFrom.width / window.innerWidth,
    '--from-h': openedFrom.height / window.innerHeight,
  } : {}

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t('question.title', { film: column.film, points: tile.points })}
      tabIndex={-1}
      className={`${openedFrom ? 'pace-open' : 'enter-rise'} safe-x fixed inset-0 z-50 flex flex-col bg-ground text-ink outline-none`}
      style={{ '--film': film, '--film-ink': readableOn(film), ...growth } as CSSProperties}
    >
      {openedFrom ? <span aria-hidden="true" className="pace-veil pointer-events-none absolute inset-0 z-10" /> : null}
      <header className="flex shrink-0 items-center gap-2 bg-[var(--film)] px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-[var(--film-ink)] sm:gap-4 sm:px-5 sm:pb-3 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('question.back')}
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/15"
        >
          <ArrowLeft size={24} />
        </button>
        <p className="display-font min-w-0 flex-1 truncate text-lg font-bold sm:text-2xl">{column.film}</p>
        {bonus ? <DrawBonusChip {...bonus} onChange={onBonusChange} /> : null}
        <p className="display-font shrink-0 pr-2 text-lg font-bold tabular-nums sm:text-3xl">{t('question.points', { count: tile.points })}</p>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-8 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:pt-1">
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
          <div className="my-auto flex flex-col items-center gap-6 py-3 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:py-1">
          <p
            data-testid="question-text"
            className={`display-font whitespace-pre-line text-balance font-bold ${textSize(tile.question)}`}
          >
            {tile.question || t('question.noQuestion')}
          </p>
          {answerVisible ? (
            <button
              ref={showAnswer}
              type="button"
              onClick={() => setAnswerVisible(false)}
              title={t('question.hideAnswer')}
              className="enter-rise rounded-2xl bg-accent/15 px-6 py-4 [@media(max-height:480px)]:py-1.5"
            >
              <span className="block font-semibold">{t('question.answer')}</span>
              <span data-testid="answer-text" className={`display-font block whitespace-pre-line text-balance font-bold ${textSize(`${tile.question}${tile.answer}`)}`}>
                {tile.answer || t('question.noAnswer')}
              </span>
            </button>
          ) : (
            <span className="sticky bottom-0 w-full bg-ground py-1">
              <Button variant="secondary" size="lg" onClick={() => setAnswerVisible(true)}>
                <Eye size={22} /> {t('question.showAnswer')}
              </Button>
            </span>
          )}
          </div>
        </div>

        <ScoringControls
          teams={teams}
          participants={participants}
          activeTeamId={activeTeam?.id ?? null}
          activeParticipantId={activeParticipant?.id ?? null}
          basePoints={tile.points}
          bonus={bonus?.active ? bonus.points : 0}
          onScore={onScore}
        />
      </div>
    </div>,
    document.body,
  )
}
