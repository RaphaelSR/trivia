import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'

type PinDialogProps = {
  onClose: () => void
  /** Devolve false quando o PIN não confere. */
  onUnlock: (pin: string) => boolean
}

export function PinDialog({ onClose, onUnlock }: PinDialogProps) {
  const { t } = useTranslation(['control', 'common'])
  const [pin, setPin] = useState('')
  const [invalid, setInvalid] = useState(false)

  return (
    <Modal isOpen title={t('dashboard.pin.title')} onClose={onClose} size="sm">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!onUnlock(pin.trim())) setInvalid(true)
        }}
      >
        <input
          autoFocus
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          aria-label={t('dashboard.pin.placeholder')}
          aria-invalid={invalid}
          placeholder={t('dashboard.pin.placeholder')}
          onChange={(event) => {
            setPin(event.target.value)
            setInvalid(false)
          }}
          className="field"
        />
        {invalid ? <p role="alert" className="text-sm text-bad">{t('dashboard.pin.invalid')}</p> : null}
        <Button type="submit">{t('common:actions.confirm')}</Button>
      </form>
    </Modal>
  )
}
