import { LogOut, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Button } from '@/components/ui/Button'
import type { TriviaSession } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { listNormalizedGames, type NormalizedGameSummary } from '../services/normalized-history.service'
import type { ProfileIdentity } from '../services/profile-avatar.service'
import { formatGameDate } from '../utils/format-game-date'
import { DeleteGameDialog } from './DeleteGameDialog'
import { GameDetailView } from './GameDetailView'
import { ImportLocalSessions } from './ImportLocalSessions'
import { PanelShell } from './PanelShell'
import { ProfileAvatarEditor } from './ProfileAvatarEditor'

type AccountHomeProps = {
  user: User
  signingOut: boolean
  onLogout: () => Promise<void>
  onClose: () => void
  onOpenHistoricalCopy?: (session: TriviaSession) => boolean | Promise<boolean>
  onProfileIdentityChange?: (identity: ProfileIdentity) => void
}

export function AccountHome({ user, signingOut, onLogout, onClose, onOpenHistoricalCopy, onProfileIdentityChange }: AccountHomeProps) {
  const { t } = useTranslation('auth')
  const name = (user.user_metadata as Record<string, string> | undefined)?.display_name
    ?? user.email?.split('@')[0]
    ?? t('form.userFallback')
  const [games, setGames] = useState<NormalizedGameSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<NormalizedGameSummary | null>(null)

  useEffect(() => {
    let cancelled = false
    setGames(null)
    setFailed(false)
    listNormalizedGames()
      .then((entries) => {
        if (!cancelled) setGames(entries)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [user.id])

  if (selectedId !== null) {
    return (
      <GameDetailView
        gameId={selectedId}
        onBack={() => setSelectedId(null)}
        onClose={onClose}
        onOpenCopy={onOpenHistoricalCopy}
      />
    )
  }

  if (deleteTarget) {
    return (
      <DeleteGameDialog
        gameId={deleteTarget.id}
        gameTitle={deleteTarget.title}
        onClose={() => setDeleteTarget(null)}
        onSuccess={() => {
          setGames((current) => current?.filter(({ id }) => id !== deleteTarget.id) ?? null)
          setDeleteTarget(null)
        }}
      />
    )
  }

  return (
    <PanelShell
      title={name}
      description={user.email}
      onClose={onClose}
      footer={
        <Button variant="outline" disabled={signingOut} onClick={() => void onLogout()}>
          <LogOut size={18} />
          {signingOut ? t('panel.signingOut') : t('panel.signOut')}
        </Button>
      }
    >
      <ProfileAvatarEditor name={name} onChanged={onProfileIdentityChange} />

      <section aria-label={t('panel.myGames')} className="mt-6">
        <h3 className="mb-1 text-lg font-bold">{t('panel.myGames')}</h3>
        <GameHistory games={games} failed={failed} onOpen={setSelectedId} onDelete={setDeleteTarget} />
      </section>

      <ImportLocalSessions
        user={user}
        onHistoryRefresh={(entries) => {
          setGames(entries)
          setFailed(false)
        }}
      />
    </PanelShell>
  )
}

type GameHistoryProps = {
  games: NormalizedGameSummary[] | null
  failed: boolean
  onOpen: (gameId: string) => void
  onDelete: (game: NormalizedGameSummary) => void
}

function GameHistory({ games, failed, onOpen, onDelete }: GameHistoryProps) {
  const { t, i18n } = useTranslation('auth')

  if (failed) return <p role="alert" className="py-2 text-bad">{t('panel.historyError')}</p>
  if (!games) return <p role="status" className="py-2 text-soft">{t('panel.loadingHistory')}</p>
  if (!games.length) return <p className="py-2 text-soft">{t('panel.historyEmpty')}</p>

  return (
    <ul className="divide-y divide-line">
      {games.map((game) => (
        <li key={game.id} className="flex items-center gap-1 py-1">
          <button
            type="button"
            onClick={() => onOpen(game.id)}
            aria-label={t('panel.viewGame', { title: game.title })}
            className="pressable -mx-2 min-w-0 flex-1 rounded-xl px-2 py-2 text-left hover:bg-raised"
          >
            <span className="block truncate font-semibold">{game.title}</span>
            <span className="flex flex-wrap gap-x-3 text-sm text-soft">
              <span>{formatGameDate(game.playedAt ?? game.endedAt, i18n.resolvedLanguage ?? i18n.language)}</span>
              <span>{game.winner ? t('gameDetail.winner', { name: game.winner }) : t('panel.tie')}</span>
              {game.source === 'import' ? <span>{t('panel.imported')}</span> : null}
            </span>
            {game.teams.length ? (
              <span className="block truncate text-sm text-soft">
                {game.teams.map((team) => `${team.name} ${team.score}`).join(' × ')}
              </span>
            ) : null}
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2"
            aria-label={t('panel.deleteGame', { title: game.title })}
            onClick={() => onDelete(game)}
          >
            <Trash2 size={18} />
          </Button>
        </li>
      ))}
    </ul>
  )
}
