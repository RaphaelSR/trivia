import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { isValidEmail } from '@/shared/utils/email'
import { AuthField, PasswordToggle } from './AuthField'
import { PanelShell } from './PanelShell'

export type AuthTab = 'signin' | 'signup'

type SignInFormProps = {
  tab: AuthTab
  onTabChange: (tab: AuthTab) => void
  email: string
  onEmailChange: (email: string) => void
  loading: boolean
  onLogin: (email: string, password: string) => Promise<string | null>
  onRegister: (email: string, password: string, displayName: string) => Promise<string | null>
  /** Conta criada: falta confirmar o e-mail. */
  onRegistered: (email: string) => void
  onForgot: () => void
  onClose: () => void
}

export function SignInForm({
  tab,
  onTabChange,
  email,
  onEmailChange,
  loading,
  onLogin,
  onRegister,
  onRegistered,
  onForgot,
  onClose,
}: SignInFormProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const signingIn = tab === 'signin'

  const validate = () => {
    if (!isValidEmail(email)) return t('form.invalidEmail')
    if (password.length < 8) return t('form.shortPassword')
    if (!signingIn && !displayName.trim()) return t('form.missingDisplayName')
    return null
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const problem = validate()
    setError(problem)
    if (problem) return

    const failure = signingIn
      ? await onLogin(email, password)
      : await onRegister(email, password, displayName.trim())
    if (failure) setError(failure)
    else if (!signingIn) onRegistered(email)
  }

  return (
    <PanelShell title={t('account.label', { ns: 'common' })} onClose={onClose}>
      <div role="group" className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-raised p-1">
        {(['signin', 'signup'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={tab === option}
            onClick={() => {
              onTabChange(option)
              setError(null)
            }}
            className={`pressable min-h-11 rounded-lg font-semibold ${tab === option ? 'bg-panel text-ink' : 'text-soft hover:text-ink'}`}
          >
            {option === 'signin' ? t('panel.signIn') : t('panel.signUp')}
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="grid gap-4">
        {signingIn ? null : (
          <AuthField
            label={t('form.displayName')}
            name="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder={t('form.displayNamePlaceholder')}
            maxLength={40}
            autoComplete="name"
          />
        )}
        <AuthField
          label={t('form.email')}
          name="email"
          type="email"
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          placeholder={t('form.emailPlaceholder')}
          autoComplete={signingIn ? 'username' : 'email'}
        />
        <AuthField
          label={t('form.password')}
          name="password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={signingIn ? '••••••••' : t('form.minimumPassword')}
          autoComplete={signingIn ? 'current-password' : 'new-password'}
          trailing={
            <PasswordToggle
              visible={showPassword}
              label={showPassword ? t('form.hidePassword') : t('form.showPassword')}
              onToggle={() => setShowPassword((visible) => !visible)}
            />
          }
        />
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
        <Button type="submit" disabled={loading}>
          {signingIn
            ? t(loading ? 'panel.signingIn' : 'panel.signIn')
            : t(loading ? 'panel.signingUp' : 'panel.signUp')}
        </Button>
        {signingIn ? <Button variant="ghost" onClick={onForgot}>{t('panel.forgotPassword')}</Button> : null}
      </form>
    </PanelShell>
  )
}
