import { useState } from 'react'
import type { ResetGameOptions } from '@/modules/control/types/control.types'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { Modal } from './Modal'

type ResetGameModalProps = {
  isOpen: boolean
  onClose: () => void
  onConfirmReset: (options: ResetGameOptions) => void
}

const OPTIONS = ['cards', 'points', 'questions', 'films', 'teams', 'participants', 'themes'] as const

const initialOptions: ResetGameOptions = {
  teams: false,
  participants: false,
  cards: true,
  questions: false,
  themes: false,
  points: false,
  films: false,
}

export function ResetGameModal({ isOpen, onClose, onConfirmReset }: ResetGameModalProps) {
  const { t } = useTranslation(['game', 'common'])
  const [options, setOptions] = useState(initialOptions)
  const [acknowledged, setAcknowledged] = useState(false)
  const [error, setError] = useState('')

  const close = () => {
    setOptions(initialOptions)
    setAcknowledged(false)
    setError('')
    onClose()
  }

  const confirm = () => {
    if (!Object.values(options).some(Boolean)) {
      setError(t('reset.errorNone'))
      return
    }
    if (!acknowledged) {
      setError(t('reset.errorConfirmation'))
      return
    }
    onConfirmReset(options)
    close()
  }

  const checkbox = 'h-5 w-5 shrink-0 accent-[var(--color-accent-ink)]'

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={t('reset.title')}
      description={t('reset.description')}
      footer={
        <>
          {error ? <p role="alert" className="mr-auto basis-full text-sm text-bad sm:basis-auto">{error}</p> : null}
          <Button variant="ghost" onClick={close}>{t('common:actions.cancel')}</Button>
          <Button variant="danger" onClick={confirm}>{t('reset.confirm')}</Button>
        </>
      }
    >
      <div className="divide-y divide-line">
        {OPTIONS.map((option) => (
          <label key={option} className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
            <input
              type="checkbox"
              checked={options[option]}
              onChange={(event) => {
                setError('')
                setOptions((current) => ({ ...current, [option]: event.target.checked }))
              }}
              className={checkbox}
            />
            <span>
              <span className="block font-semibold">{t(`reset.options.${option}.title`)}</span>
              <span className="block text-sm text-soft">{t(`reset.options.${option}.description`)}</span>
            </span>
          </label>
        ))}
      </div>
      <label className="mt-3 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl bg-raised px-3 py-2">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => {
            setError('')
            setAcknowledged(event.target.checked)
          }}
          className={checkbox}
        />
        {t('reset.acknowledge')}
      </label>
    </Modal>
  )
}
