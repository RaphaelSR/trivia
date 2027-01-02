import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { TriviaQuestionTile } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'

export type TileUpdates = Partial<Pick<TriviaQuestionTile, 'question' | 'answer' | 'points'>>

type QuestionRowProps = {
  tile: TriviaQuestionTile
  onUpdate: (updates: TileUpdates) => void
  onRemove: () => void
}

/** Pontos, pergunta e resposta de uma carta. */
export function QuestionRow({ tile, onUpdate, onRemove }: QuestionRowProps) {
  const { t } = useTranslation('game')
  // Apagar o número para digitar outro não pode zerar a carta no caminho.
  const [points, setPoints] = useState<string | null>(null)
  const text = 'min-h-11 w-full resize-none [field-sizing:content]'

  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)_2.75rem] items-start gap-2 py-3 md:py-2.5">
      <input
        type="number"
        inputMode="numeric"
        min={1}
        step={5}
        value={points ?? tile.points}
        aria-label={t('library.points')}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setPoints(event.target.value)
          const value = Number(event.target.value)
          if (Number.isInteger(value) && value > 0) onUpdate({ points: value })
        }}
        onBlur={() => setPoints(null)}
        className="field px-2 text-center font-bold tabular-nums [appearance:textfield]"
      />
      <span className="self-center text-soft md:hidden" aria-hidden>{t('library.pointsUnit')}</span>
      <div className="col-span-3 grid gap-1.5 md:col-span-1">
        <textarea
          data-field="question"
          rows={1}
          value={tile.question}
          aria-label={t('library.question')}
          placeholder={t('library.question')}
          onChange={(event) => onUpdate({ question: event.target.value })}
          className={`field font-medium ${text}`}
        />
        <textarea
          rows={1}
          value={tile.answer}
          aria-label={t('library.answer')}
          placeholder={t('library.answer')}
          onChange={(event) => onUpdate({ answer: event.target.value })}
          className={`field ${text}`}
        />
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('library.removeQuestion')}
        onClick={onRemove}
        className="col-start-3 row-start-1"
      >
        <Trash2 size={18} />
      </Button>
    </li>
  )
}
