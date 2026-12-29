import { PencilLine, Shuffle, SkipForward } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { TurnOrderEditor } from './TurnOrderEditor'
import { TurnOrderList } from './TurnOrderList'

type TurnOrderDialogProps = {
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  turnSequence: string[]
  activeTurnIndex: number
  canEdit?: boolean
  onSkip: () => void
  onReshuffle: () => void
  /** Recebe a ordem a partir de quem joga agora. */
  onSave: (upcoming: string[]) => void
}

/** Quem joga e quando. Tudo o que muda a ordem fica aqui. */
export function TurnOrderDialog({ onClose, canEdit = true, onSkip, onReshuffle, onSave, ...order }: TurnOrderDialogProps) {
  const { t } = useTranslation('play')
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <TurnOrderEditor
        // Se a partida andar em outro aparelho, a edição recomeça da ordem nova.
        key={`${order.activeTurnIndex}:${order.turnSequence.join()}`}
        {...order}
        onCancel={() => setEditing(false)}
        onSave={onSave}
      />
    )
  }

  return (
    <Modal
      isOpen
      title={t('order.title')}
      onClose={onClose}
      footer={order.turnSequence.length ? (
        <>
          <Button variant="outline" onClick={onReshuffle}><Shuffle size={18} />{t('order.shuffle')}</Button>
          <Button variant="outline" onClick={onSkip}><SkipForward size={18} />{t('order.skip')}</Button>
          {canEdit ? <Button onClick={() => setEditing(true)}><PencilLine size={18} />{t('order.edit')}</Button> : null}
        </>
      ) : undefined}
    >
      <TurnOrderList {...order} />
    </Modal>
  )
}
