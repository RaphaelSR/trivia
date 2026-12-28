import { useState } from 'react'
import type { TriviaSession } from '@/modules/trivia/types'
import { useAuth } from '../hooks/useAuth'
import type { ProfileIdentity } from '../services/profile-avatar.service'
import { AccountHome } from './AccountHome'
import { ConfirmationPending } from './ConfirmationPending'
import { ForgotPassword } from './ForgotPassword'
import { SignInForm, type AuthTab } from './SignInForm'

type AuthPanelProps = {
  onClose: () => void
  initialTab?: AuthTab
  /** Mantém a orientação de retorno quando o painel foi aberto por um convite. */
  context?: 'default' | 'claim'
  /** Abre uma cópia independente de uma partida finalizada. */
  onOpenHistoricalCopy?: (session: TriviaSession) => boolean | Promise<boolean>
  /** Mantém avatares externos ao painel atualizados sem duplicar estado global. */
  onProfileIdentityChange?: (identity: ProfileIdentity) => void
}

export function AuthPanel({
  onClose,
  initialTab = 'signin',
  context = 'default',
  onOpenHistoricalCopy,
  onProfileIdentityChange,
}: AuthPanelProps) {
  const { user, loading, login, register, logout, resend, requestReset } = useAuth()
  const [tab, setTab] = useState(initialTab)
  const [email, setEmail] = useState('')
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [forgotOpen, setForgotOpen] = useState(false)

  // Vem primeiro: quem volta do link de confirmação já entra na conta.
  if (user) {
    return (
      <AccountHome
        user={user}
        signingOut={loading}
        onLogout={logout}
        onClose={onClose}
        onOpenHistoricalCopy={onOpenHistoricalCopy}
        onProfileIdentityChange={onProfileIdentityChange}
      />
    )
  }

  if (pendingEmail !== null) {
    return (
      <ConfirmationPending
        email={pendingEmail}
        returnsToInvite={context === 'claim'}
        onClose={onClose}
        onResend={resend}
      />
    )
  }

  if (forgotOpen) {
    return (
      <ForgotPassword
        initialEmail={email}
        onBack={() => setForgotOpen(false)}
        onClose={onClose}
        onRequestReset={requestReset}
      />
    )
  }

  return (
    <SignInForm
      tab={tab}
      onTabChange={setTab}
      email={email}
      onEmailChange={setEmail}
      loading={loading}
      onLogin={login}
      onRegister={register}
      onRegistered={(registeredEmail) => {
        setPendingEmail(registeredEmail)
        setEmail('')
      }}
      onForgot={() => setForgotOpen(true)}
      onClose={onClose}
    />
  )
}
