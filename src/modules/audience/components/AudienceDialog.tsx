import { Unplug, UsersRound } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { CopyLinkButton } from '@/modules/remote/components/CopyLinkButton'
import { audienceUrl } from '@/modules/remote/infrastructure/remote-room'
import { LocalQrCode } from '@/shared/components/LocalQrCode'
import { useTranslation } from '@/shared/i18n'

type AudienceDialogProps = { room: string | null; phones: number; onStart: () => void; onStop: () => void; onClose: () => void }

/** O QR da turma. Diferente do controle: pode ficar na TV, porque só serve para avaliar. */
export function AudienceDialog({ room, phones, onStart, onStop, onClose }: AudienceDialogProps) {
  const { t } = useTranslation('audience')
  useEffect(onStart, [onStart])
  if (!room) return null
  const url = audienceUrl(room)

  return (
    <Modal
      isOpen
      title={t('host.title')}
      onClose={onClose}
      footer={<Button variant="outline" onClick={() => { onStop(); onClose() }}><Unplug size={18} />{t('host.stop')}</Button>}
    >
      <div className="grid justify-items-center gap-4 pb-2 text-center">
        <LocalQrCode value={url} label={t('host.qrLabel')} size={300} />
        <p className="max-w-prose text-balance text-lg">{t('host.scan')}</p>
        <p className="max-w-prose text-balance text-sm text-soft">{t('host.safe')}</p>
        {phones > 0 ? (
          <p role="status" className="flex items-center gap-2 text-lg font-semibold"><UsersRound size={22} className="text-good" />{t('host.connected', { count: phones })}</p>
        ) : null}
        <CopyLinkButton url={url} />
      </div>
    </Modal>
  )
}
