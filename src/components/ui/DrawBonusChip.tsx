import { Dices, Sparkles } from 'lucide-react'
import { useTranslation } from '@/shared/i18n'

/** O que a carta vale a mais, por sorteio ou por ser em dobro. Um toque tira ou devolve, só nesta carta. Usa as cores do filme. */
export function DrawBonusChip({ points, active, double = false, onChange }: { points: number; active: boolean; double?: boolean; onChange: (active: boolean) => void }) {
  const { t } = useTranslation('play')
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={t(double ? 'double.chip' : 'bonus.chip', { points })}
      title={t(active ? 'bonus.remove' : 'bonus.restore')}
      onClick={() => onChange(!active)}
      className={`pressable ${double ? 'enter-rise ' : ''}flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-current px-2.5 font-bold tabular-nums sm:px-3.5 sm:text-xl ${active ? '' : 'border-dashed line-through'}`}
    >
      {double ? <><Sparkles size={20} aria-hidden="true" /><span className="max-sm:hidden">{t('double.short')}</span></> : <Dices size={20} aria-hidden="true" />}{t('outcome.plus', { points })}
    </button>
  )
}
