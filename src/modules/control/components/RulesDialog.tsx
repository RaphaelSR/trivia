import { Ban, Check, Dices, Coins, Flag, ListChecks, Percent, Sparkles, Theater, UsersRound, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import { DoubleCardsField, DrawBonusField } from './StepperField'

type RulesDialogProps = {
  drawBonus: number
  onDrawBonusChange: (points: number) => void
  doubleCards: number
  onDoubleCardsChange: (count: number) => void
  onClose: () => void
}

/** Carta usada nos exemplos de pontos. */
const EXAMPLE = 20

/** As regras desta partida, para o grupo ler na TV antes de jogar ou tirar uma dúvida. */
export function RulesDialog({ drawBonus, onDrawBonusChange, doubleCards, onDoubleCardsChange, onClose }: RulesDialogProps) {
  const { t } = useTranslation('play')
  const outcomes: Array<{ icon: LucideIcon; label: string; points: string; tone: string }> = [
    { icon: Check, label: t('outcome.full'), points: t('outcome.plus', { points: EXAMPLE }), tone: 'bg-good text-on-good' },
    { icon: Percent, label: t('outcome.half'), points: t('outcome.plus', { points: EXAMPLE / 2 }), tone: 'bg-good/15' },
    { icon: X, label: t('outcome.missed'), points: t('rules.others', { points: EXAMPLE / 2 }), tone: 'bg-bad/15' },
    { icon: Ban, label: t('outcome.none'), points: t('outcome.noPoints'), tone: 'bg-raised' },
  ]

  return (
    <Modal isOpen title={t('rules.title')} onClose={onClose} size="xl">
      <ul className="grid gap-6 text-lg lg:text-xl">
        <Rule icon={UsersRound} title={t('rules.turn')}>{t('rules.turnText')}</Rule>
        <Rule icon={ListChecks} title={t('rules.points')}>
          {t('rules.pointsText', { points: EXAMPLE })}
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {outcomes.map(({ icon: Icon, label, points, tone }) => (
              <div key={label} className={`rounded-2xl px-4 py-3 ${tone}`}>
                <dt className="flex items-center gap-2 font-bold"><Icon size={20} className="shrink-0" aria-hidden="true" />{label}</dt>
                <dd className="text-base">{points}</dd>
              </div>
            ))}
          </dl>
        </Rule>
        <Rule icon={Dices} title={t('rules.draw')}>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="min-w-[16rem] flex-1">{drawBonus ? t('rules.drawBonus', { points: drawBonus }) : t('rules.drawText')}</p>
            <DrawBonusField value={drawBonus} onChange={onDrawBonusChange} />
          </div>
        </Rule>
        <Rule icon={Sparkles} title={t('double.title')}>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="min-w-[16rem] flex-1">{doubleCards ? t('double.rule', { count: doubleCards }) : t('double.ruleOff')}</p>
            <DoubleCardsField value={doubleCards} onChange={onDoubleCardsChange} />
          </div>
        </Rule>
        <Rule icon={Theater} title={t('rules.mimica')}>{t('rules.mimicaText')}</Rule>
        <Rule icon={Coins} title={t('bet.title')}>{t('bet.rule')}</Rule>
        <Rule icon={Flag} title={t('rules.end')}>{t('rules.endText')}</Rule>
      </ul>
    </Modal>
  )
}

function Rule({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-ink max-sm:hidden"><Icon size={24} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="display-font text-xl font-bold lg:text-2xl">{title}</h3>
        <div className="text-balance">{children}</div>
      </div>
    </li>
  )
}
