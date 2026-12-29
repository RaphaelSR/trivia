import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { useCooldown } from '../hooks/useCooldown'
import { PanelShell } from './PanelShell'

const RESEND_COOLDOWN_SECONDS = 30

type ConfirmationPendingProps = {
  email: string
  returnsToInvite: boolean
  onClose: () => void
  onResend: (email: string) => Promise<string | null>
}

export function ConfirmationPending({ email, returnsToInvite, onClose, onResend }: ConfirmationPendingProps) {
  const { t } = useTranslation('auth')
  const [cooldown, startCooldown] = useCooldown(RESEND_COOLDOWN_SECONDS)
  const [error, setError] = useState<string | null>(null)

  const resend = async () => {
    setError(null)
    const failure = await onResend(email)
    if (failure) setError(failure)
    else startCooldown()
  }

  return (
    <PanelShell title={t('confirmation.title')} onClose={onClose}>
      <div className="grid gap-4">
        <p className="[overflow-wrap:anywhere]">{t('confirmation.description', { email })}</p>
        {returnsToInvite ? <p className="text-soft">{t('confirmation.claimReturn')}</p> : null}
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
        <Button variant="outline" disabled={cooldown > 0} onClick={() => void resend()}>
          {cooldown > 0 ? t('confirmation.resentCooldown', { seconds: cooldown }) : t('confirmation.resend')}
        </Button>
      </div>
    </PanelShell>
  )
}
