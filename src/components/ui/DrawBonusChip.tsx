import { Dices } from 'lucide-react'
import { useTranslation } from '@/shared/i18n'

/** O bônus de uma carta sorteada. Um toque tira ou devolve, só nesta carta. Usa as cores do filme. */
export function DrawBonusChip({ points, active, onChange }: { points: number; active: boolean; onChange: (active: boolean) => void }) {
  const { t } = useTranslation('play')
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={t('bonus.chip', { points })}
      title={t(active ? 'bonus.remove' : 'bonus.restore')}
      onClick={() => onChange(!active)}
      className={`pressable flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-current px-2.5 font-bold tabular-nums sm:px-3.5 sm:text-xl ${active ? '' : 'border-dashed line-through'}`}
    >
      <Dices size={20} aria-hidden="true" />{t('outcome.plus', { points })}
    </button>
  )
}
