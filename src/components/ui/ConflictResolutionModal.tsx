import type { CloudSyncConflict } from '@/modules/game/application/useCloudSync'
import { useTranslation } from '@/shared/i18n'
import { GameVersionOption } from './GameVersionOption'
import { Modal } from './Modal'

type ConflictResolutionModalProps = {
  isOpen: boolean
  conflict: CloudSyncConflict | null
  onChoose: (which: 'local' | 'cloud') => void
}

/** A mesma partida seguiu caminhos diferentes neste aparelho e na conta. */
export function ConflictResolutionModal({ isOpen, conflict, onChoose }: ConflictResolutionModalProps) {
  const { t } = useTranslation('control')
  if (!conflict) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => onChoose('local')}
      title={t('conflict.title')}
      description={t('conflict.description')}
      size="lg"
    >
      <div className="grid gap-3 md:grid-cols-2">
        <GameVersionOption
          source="device"
          session={conflict.localSession}
          updatedAt={conflict.localUpdatedAt}
          onChoose={() => onChoose('local')}
        />
        <GameVersionOption
          source="cloud"
          session={conflict.cloudSession}
          updatedAt={conflict.cloudUpdatedAt}
          onChoose={() => onChoose('cloud')}
        />
      </div>
    </Modal>
  )
}
