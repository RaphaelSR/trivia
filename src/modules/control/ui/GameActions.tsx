import { Dices, Menu, Theater, Trophy, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'

type GameActionsProps = {
  answered: number
  total: number
  /** Aparece no botão de sortear, para o time saber o que ganha. */
  drawBonus?: number
  canUndo: boolean
  onDraw: () => void
  onMimica: () => void
  onUndo: () => void
  onMenu: () => void
  onResult: () => void
  /** Situação do salvamento, à esquerda do menu. */
  status?: ReactNode
}

/** As quatro ações da rodada, ao alcance do polegar. */
export function GameActions({ answered, total, drawBonus = 0, canUndo, onDraw, onMimica, onUndo, onMenu, onResult, status }: GameActionsProps) {
  const { t } = useTranslation('play')
  const finished = total > 0 && answered === total
  const compact = 'max-md:min-h-14 max-md:flex-1 max-md:flex-col max-md:gap-0.5 max-md:px-1 max-md:text-xs'

  return (
    <nav className="bar-surface relative z-10 shrink-0 border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div
        role="progressbar"
        aria-label={t('progressLabel', { answered, total })}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={answered}
        className="h-1 overflow-hidden"
      >
        <div
          className="h-full origin-left bg-accent transition-transform duration-300"
          style={{ transform: `scaleX(${total ? answered / total : 0})` }}
        />
      </div>
      <div className="flex items-center gap-1 px-2 py-1.5 md:gap-2 md:px-5 md:py-2.5">
        {finished ? (
          <Button data-focus-home onClick={onResult} className={compact}><Trophy size={20} />{t('actions.result')}</Button>
        ) : (
          <Button data-focus-home onClick={onDraw} disabled={total === 0} className={compact}><Dices size={20} /><span>{t('actions.drawShort')}<span className="max-md:sr-only"> {t('actions.drawRest')}</span>{drawBonus ? <span className="tabular-nums"> {t('outcome.plus', { points: drawBonus })}</span> : null}</span></Button>
        )}
        <Button variant="secondary" onClick={onMimica} className={compact}><Theater size={20} />{t('actions.mimica')}</Button>
        <span className="hidden min-w-0 flex-1 items-center justify-center overflow-hidden gap-4 whitespace-nowrap text-sm tabular-nums text-soft md:flex">
          <span className="max-[820px]:hidden">{finished ? t('progressDone') : t('progress', { answered, total })}</span>
          {status}
        </span>
        <Button variant="ghost" onClick={onUndo} disabled={!canUndo} className={compact}><Undo2 size={20} />{t('actions.undo')}</Button>
        <Button variant="ghost" onClick={onMenu} className={compact}><Menu size={20} />{t('actions.menu')}</Button>
      </div>
    </nav>
  )
}
