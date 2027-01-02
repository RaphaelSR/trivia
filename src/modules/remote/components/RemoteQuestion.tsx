import { ArrowLeft, Eye, EyeOff, Tv } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { DrawBonusChip } from '@/components/ui/DrawBonusChip'
import { ScoringControls } from '@/modules/control/components/ScoringControls'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import type { RemoteScreenProps } from './remote-screen'

const showPeek = (element: HTMLElement | null) => element?.scrollIntoView?.({ block: 'nearest' })

/** A pergunta na mão: ler, conferir a resposta sem mostrar e pontuar. */
export function RemoteQuestion({ state, onSend }: RemoteScreenProps) {
  const { t } = useTranslation(['remote', 'play'])
  // Quem segura o celular também pode estar jogando: a resposta espera um toque.
  const [peeking, setPeeking] = useState(false)
  const { question } = state
  const column = state.board.find(({ tiles }) => tiles.some(({ id }) => id === question?.tileId))
  const tile = column?.tiles.find(({ id }) => id === question?.tileId)
  if (!question || !column || !tile) return null
  const { tileId, answerVisible, bonus } = question

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 px-2 py-1.5" style={{ backgroundColor: column.color, color: readableOn(column.color) }}>
        <button
          type="button"
          aria-label={t('play:question.back')}
          onClick={() => onSend({ type: 'close', tileId })}
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        >
          <ArrowLeft size={22} />
        </button>
        <p className="display-font min-w-0 flex-1 truncate text-lg font-bold">{column.film}</p>
        {bonus ? <DrawBonusChip {...bonus} onChange={(active) => onSend({ type: 'bonus', tileId, active })} /> : null}
        <p className="display-font shrink-0 pr-2 text-lg font-bold tabular-nums">{t('play:question.points', { count: tile.points })}</p>
      </div>
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4">
        <p data-testid="remote-question" className="display-font whitespace-pre-line text-balance text-2xl font-bold leading-snug">
          {question.text || t('play:question.noQuestion')}
        </p>
        {peeking ? (
          <div ref={showPeek} className="enter-rise shrink-0 rounded-2xl bg-accent/15 px-4 py-3">
            <p className="text-sm font-semibold">{t('play:question.answer')}</p>
            <p data-testid="remote-answer" className="display-font whitespace-pre-line text-xl font-bold">
              {question.answer || t('play:question.noAnswer')}
            </p>
          </div>
        ) : null}
        {answerVisible ? <p role="status" className="flex items-center gap-2 text-soft"><Tv size={18} />{t('question.answerOnTv')}</p> : null}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-auto min-h-12 px-2 text-sm" onClick={() => setPeeking(!peeking)}>
            {peeking ? <EyeOff size={18} /> : <Eye size={18} />}{t(peeking ? 'question.unpeek' : 'question.peek')}
          </Button>
          <Button variant="secondary" className="h-auto min-h-12 px-2 text-sm" onClick={() => onSend({ type: 'answer', tileId, visible: !answerVisible })}>
            <Tv size={18} />{t(answerVisible ? 'question.offTv' : 'question.onTv')}
          </Button>
        </div>
      </main>
      <div className="grid shrink-0 gap-2 border-t border-line bg-panel px-3 [&>section]:p-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <ScoringControls
          teams={state.teams}
          participants={state.participants}
          activeTeamId={state.activeTeamId}
          activeParticipantId={state.activeParticipantId}
          basePoints={tile.points}
          bonus={bonus?.active ? bonus.points : 0}
          onScore={(distributions) => onSend({ type: 'score', tileId, distributions })}
        />
      </div>
    </>
  )
}
