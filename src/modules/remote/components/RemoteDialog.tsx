import { Smartphone, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { LocalQrCode } from '@/shared/components/LocalQrCode'
import { useTranslation } from '@/shared/i18n'
import { CopyLinkButton } from './CopyLinkButton'
import { remoteUrl } from '../infrastructure/remote-room'

type RemoteDialogProps = {
  room: string | null
  phones: number
  onStart: () => void
  onStop: () => void
  onClose: () => void
}

/** O QR que transforma o celular em controle da partida. */
export function RemoteDialog({ room, phones, onStart, onStop, onClose }: RemoteDialogProps) {
  const { t } = useTranslation('remote')
  // Com um celular já ligado, o código só volta à TV se alguém pedir.
  const [codeVisible, setCodeVisible] = useState(phones === 0)
  useEffect(onStart, [onStart])
  if (!room) return null
  const url = remoteUrl(room)

  return (
    <Modal
      isOpen
      title={t('host.title')}
      onClose={onClose}
      // Sempre à mão: um celular dormindo some da conta, mas ainda tem o código.
      footer={(
        <Button variant="outline" onClick={() => { onStop(); onClose() }}>
          <Unplug size={18} />{t('host.disconnect')}
        </Button>
      )}
    >
      <div className="grid justify-items-center gap-4 pb-2 text-center">
        {phones > 0 ? (
          <p role="status" className="flex items-center gap-2 text-lg font-semibold">
            <Smartphone size={22} className="text-good" />{t('host.connected', { count: phones })}
          </p>
        ) : null}
        {codeVisible ? (
          <>
            <LocalQrCode value={url} label={t('host.qrLabel')} size={280} />
            <p className="max-w-prose text-balance text-lg">{t('host.scan')}</p>
            <p className="max-w-prose text-balance text-sm text-soft">{t('host.warning')}</p>
            <CopyLinkButton url={url} />
          </>
        ) : (
          <Button variant="secondary" onClick={() => setCodeVisible(true)}>{t('host.another')}</Button>
        )}
      </div>
    </Modal>
  )
}
