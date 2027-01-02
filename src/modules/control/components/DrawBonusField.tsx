import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { DRAW_BONUS } from '@/modules/game/domain/draw-bonus'
import { useTranslation } from '@/shared/i18n'

type DrawBonusFieldProps = { value: number; onChange: (points: number) => void }

/** Quanto a mais vale acertar uma carta sorteada: o mesmo ajuste na preparação e nas regras. */
export function DrawBonusField({ value, onChange }: DrawBonusFieldProps) {
  const { t } = useTranslation('play')
  const change = (step: number) => onChange(Math.min(Math.max(value + step, 0), DRAW_BONUS.max))
  return (
    <div role="group" aria-label={t('bonus.title')} className="flex shrink-0 items-center gap-1">
      <Button variant="outline" size="icon" aria-label={t('bonus.less')} disabled={value <= 0} onClick={() => change(-DRAW_BONUS.step)}><Minus size={18} /></Button>
      <output aria-live="polite" data-testid="draw-bonus" className="min-w-28 text-center font-semibold tabular-nums">
        {value ? t('bonus.value', { points: value }) : t('bonus.none')}
      </output>
      <Button variant="outline" size="icon" aria-label={t('bonus.more')} disabled={value >= DRAW_BONUS.max} onClick={() => change(DRAW_BONUS.step)}><Plus size={18} /></Button>
    </div>
  )
}
