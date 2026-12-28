import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import { onAuthStateChange, updatePassword } from '../services/auth.service'
import { AuthField, PasswordToggle } from './AuthField'

const MIN_PASSWORD_LENGTH = 8

/**
 * Montado acima das rotas: o link "redefinir senha" do e-mail dispara
 * PASSWORD_RECOVERY em qualquer página, e só então isto aparece.
 */
export function PasswordRecoveryModal() {
  const { t } = useTranslation(['auth', 'common'])
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') setOpen(true)
  }), [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('recovery.tooShort', { count: MIN_PASSWORD_LENGTH }))
      return
    }
    if (password !== confirm) {
      setError(t('recovery.mismatch'))
      return
    }

    setError(null)
    setSaving(true)
    const { error: failure } = await updatePassword(password)
    setSaving(false)
    if (failure) {
      setError(failure)
      return
    }
    toast.success(t('recovery.success'))
    setOpen(false)
    setPassword('')
    setConfirm('')
  }

  const type = visible ? 'text' : 'password'

  return (
    <Modal
      isOpen={open}
      title={t('recovery.title')}
      onClose={() => setOpen(false)}
      size="sm"
      dismissible={false}
      footer={
        <>
          <Button variant="ghost" onClick={() => setOpen(false)}>{t('recovery.later')}</Button>
          <Button type="submit" form="password-recovery" disabled={saving}>
            {saving ? t('actions.saving', { ns: 'common' }) : t('recovery.save')}
          </Button>
        </>
      }
    >
      <form id="password-recovery" onSubmit={submit} noValidate className="grid gap-4">
        <AuthField
          label={t('recovery.newPassword')}
          name="new-password"
          type={type}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={t('recovery.minimum', { count: MIN_PASSWORD_LENGTH })}
          autoComplete="new-password"
          trailing={
            <PasswordToggle
              visible={visible}
              label={visible ? t('recovery.hidePasswords') : t('recovery.showPasswords')}
              onToggle={() => setVisible((current) => !current)}
            />
          }
        />
        <AuthField
          label={t('recovery.confirmPassword')}
          name="confirm-password"
          type={type}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          autoComplete="new-password"
        />
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      </form>
    </Modal>
  )
}
