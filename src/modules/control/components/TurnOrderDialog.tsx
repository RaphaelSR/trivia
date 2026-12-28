import { Shuffle, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { TurnOrderList } from './TurnOrderList'

type TurnOrderDialogProps = {
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  turnSequence: string[]
  activeTurnIndex: number
  onSkip: () => void
  onReshuffle: () => void
}

/** Quem joga e quando, com as duas únicas coisas que se faz com a ordem. */
export function TurnOrderDialog({ onClose, onSkip, onReshuffle, ...order }: TurnOrderDialogProps) {
  const { t } = useTranslation('play')
  return (
    <Modal
      isOpen
      title={t('order.title')}
      onClose={onClose}
      footer={order.turnSequence.length ? (
        <>
          <Button variant="outline" onClick={onReshuffle}><Shuffle size={18} />{t('order.shuffle')}</Button>
          <Button onClick={onSkip}><SkipForward size={18} />{t('order.skip')}</Button>
        </>
      ) : undefined}
    >
      <TurnOrderList {...order} />
    </Modal>
  )
}
