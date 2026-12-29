import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { verifyPassword } from '../services/auth.service'
import { deleteNormalizedGame } from '../services/normalized-history.service'
import { AuthField } from './AuthField'
import { PanelShell } from './PanelShell'

type DeleteGameDialogProps = {
  gameId: string
  gameTitle: string
  onClose: () => void
  onSuccess: () => void
}

/** Excluir do histórico não tem volta: só com a senha da conta. */
export function DeleteGameDialog({ gameId, gameTitle, onClose, onSuccess }: DeleteGameDialogProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const remove = async () => {
    if (!await verifyPassword(password)) return t('deleteGame.wrongPassword')
    return (await deleteNormalizedGame(gameId)).error
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading || !password.trim()) return
    setLoading(true)
    setError(null)
    const failure = await remove().catch(() => t('deleteGame.unexpectedError'))
    if (!failure) {
      onSuccess()
      return
    }
    setError(failure)
    setLoading(false)
  }

  return (
    <PanelShell
      title={t('deleteGame.title')}
      onBack={loading ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={loading} onClick={onClose}>{t('actions.cancel', { ns: 'common' })}</Button>
          <Button type="submit" form="delete-game" variant="danger" disabled={loading || !password.trim()}>
            {loading ? t('deleteGame.deleting') : t('actions.delete', { ns: 'common' })}
          </Button>
        </>
      }
    >
      <form id="delete-game" onSubmit={submit} className="grid gap-4">
        <div>
          <p className="font-bold [overflow-wrap:anywhere]">{gameTitle}</p>
          <p className="text-soft">{t('deleteGame.consequence')}</p>
        </div>
        <AuthField
          label={t('deleteGame.confirmPassword')}
          type="password"
          value={password}
          disabled={loading}
          onChange={(event) => {
            setPassword(event.target.value)
            setError(null)
          }}
          placeholder="••••••••"
          autoComplete="current-password"
          autoFocus
        />
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      </form>
    </PanelShell>
  )
}
