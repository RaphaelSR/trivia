import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { DOUBLE_CARDS } from '@/modules/game/domain/double-cards'
import { DRAW_BONUS } from '@/modules/game/domain/draw-bonus'
import { useTranslation } from '@/shared/i18n'

type FieldProps = { value: number; onChange: (value: number) => void }
type StepperFieldProps = FieldProps & { label: string; less: string; more: string; text: string; step: number; max: number; testId: string }

function StepperField({ label, less, more, text, value, step, max, testId, onChange }: StepperFieldProps) {
  const change = (by: number) => onChange(Math.min(Math.max(value + by, 0), max))
  return (
    <div role="group" aria-label={label} className="flex shrink-0 items-center gap-1">
      <Button variant="outline" size="icon" aria-label={less} disabled={value <= 0} onClick={() => change(-step)}><Minus size={18} /></Button>
      <output aria-live="polite" data-testid={testId} className="min-w-28 text-center font-semibold tabular-nums">{text}</output>
      <Button variant="outline" size="icon" aria-label={more} disabled={value >= max} onClick={() => change(step)}><Plus size={18} /></Button>
    </div>
  )
}

/** Quanto a mais vale acertar uma carta sorteada: o mesmo ajuste na preparação e nas regras. */
export function DrawBonusField(props: FieldProps) {
  const { t } = useTranslation('play')
  return (
    <StepperField
      {...props} {...DRAW_BONUS}
      testId="draw-bonus"
      label={t('bonus.title')} less={t('bonus.less')} more={t('bonus.more')}
      text={props.value ? t('bonus.value', { points: props.value }) : t('bonus.none')}
    />
  )
}

/** Quantas cartas escondidas valem o dobro. */
export function DoubleCardsField(props: FieldProps) {
  const { t } = useTranslation('play')
  return (
    <StepperField
      {...props} {...DOUBLE_CARDS}
      testId="double-cards"
      label={t('double.title')} less={t('double.less')} more={t('double.more')}
      text={props.value ? t('double.value', { count: props.value }) : t('double.none')}
    />
  )
}
