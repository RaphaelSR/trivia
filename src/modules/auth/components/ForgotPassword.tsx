import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { isValidEmail } from '@/shared/utils/email'
import { useCooldown } from '../hooks/useCooldown'
import { AuthField } from './AuthField'
import { PanelShell } from './PanelShell'

/** O Supabase só aceita um pedido por endereço a cada 60 s. */
const RESET_COOLDOWN_SECONDS = 60

type ForgotPasswordProps = {
  initialEmail: string
  onBack: () => void
  onClose: () => void
  onRequestReset: (email: string) => Promise<string | null>
}

export function ForgotPassword({ initialEmail, onBack, onClose, onRequestReset }: ForgotPasswordProps) {
  const { t } = useTranslation('auth')
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [cooldown, startCooldown] = useCooldown(RESET_COOLDOWN_SECONDS)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!isValidEmail(email)) {
      setError(t('form.invalidEmail'))
      return
    }

    setSending(true)
    const failure = await onRequestReset(email)
    setSending(false)
    if (failure) {
      setError(failure)
      return
    }
    setSentTo(email)
    startCooldown()
  }

  const label = () => {
    if (sending) return t('passwordReset.sending')
    if (cooldown > 0) return t('passwordReset.sentCooldown', { seconds: cooldown })
    return sentTo ? t('passwordReset.resend') : t('passwordReset.send')
  }

  return (
    <PanelShell title={t('passwordReset.title')} onBack={onBack} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <AuthField
          label={t('form.email')}
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t('form.emailPlaceholder')}
          autoComplete="email"
        />
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
        {sentTo && !error ? (
          <p role="status" className="text-sm text-good [overflow-wrap:anywhere]">
            {t('passwordReset.sentMessage', { email: sentTo })}
          </p>
        ) : null}
        <Button type="submit" disabled={sending || cooldown > 0}>{label()}</Button>
      </form>
    </PanelShell>
  )
}
