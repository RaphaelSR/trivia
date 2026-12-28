import { ChevronRight, GitCompareArrows, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useOfflineSession } from '@/hooks/useOfflineSession'
import { SyncStatusIndicator } from '@/modules/control/ui/SyncStatusIndicator'
import type { CloudSyncStatus } from '@/modules/game/application/useCloudSync'
import { isGameFinished } from '@/modules/game/domain/board.utils'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { ConfirmActionModal } from './ConfirmActionModal'
import { Modal } from './Modal'
import { useGameSummary } from './useGameSummary'

type SessionManagerProps = {
  isOpen: boolean
  onClose: () => void
  onLoadSession?: (sessionId: string) => void
  onNewSession?: () => void
  /** Salvamento da partida aberta, o mesmo mostrado no jogo. */
  cloudStatus?: CloudSyncStatus
  cloudLastSyncedAt?: string | null
  /** Reabre a escolha entre a partida deste aparelho e a da conta. */
  onReviewSessionSources?: () => void
}

export function SessionManager({
  isOpen,
  onClose,
  onLoadSession,
  onNewSession,
  cloudStatus,
  cloudLastSyncedAt,
  onReviewSessionSources,
}: SessionManagerProps) {
  const { t, i18n } = useTranslation(['game', 'common'])
  const { progress, scores } = useGameSummary()
  const { currentSession, sessionHistory, deleteSession, loadSession } = useOfflineSession()
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null)
  const saved = sessionHistory.filter(({ id }) => id !== currentSession?.metadata.id)

  const lastPlayed = (iso: string): string => {
    const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
    if (minutes < 1) return t('sessions.relativeNow')
    if (minutes < 60) return t('sessions.relativeMinutes', { count: minutes })
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return t('sessions.relativeHours', { count: hours })
    const days = Math.floor(hours / 24)
    if (days === 1) return t('sessions.relativeYesterday')
    if (days < 60) return t('sessions.relativeDays', { count: days })
    return new Date(iso).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language)
  }

  const closeAnd = (action?: () => void) => () => {
    action?.()
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('sessions.title')}
      footer={
        <>
          {onReviewSessionSources ? (
            <Button variant="outline" onClick={closeAnd(onReviewSessionSources)}>
              <GitCompareArrows size={18} />{t('sessions.compareSources')}
            </Button>
          ) : null}
          <Button onClick={closeAnd(onNewSession)}><Plus size={18} />{t('sessions.newGame')}</Button>
        </>
      }
    >
      {currentSession ? (
        <section className="mb-5 rounded-2xl bg-raised px-4 py-3">
          <h3 className="text-sm font-semibold text-accent-ink">{t('sessions.playingNow')}</h3>
          <p className="truncate text-lg font-bold">{currentSession.metadata.name}</p>
          <p className="text-sm text-soft">{progress(currentSession.session)}</p>
          <p className="truncate text-sm text-soft">{scores(currentSession.session)}</p>
          <SyncStatusIndicator status={cloudStatus ?? 'local-only'} lastSyncedAt={cloudLastSyncedAt} />
        </section>
      ) : null}

      {saved.length ? (
        <ul className="divide-y divide-line">
          {saved.map(({ id, name, lastModified }) => {
            const session = loadSession(id)
            const state = session && (isGameFinished(session.board ?? []) ? t('sessions.finished') : progress(session))
            return (
              <li key={id} className="flex items-center gap-1 py-1">
                <button
                  type="button"
                  onClick={closeAnd(() => onLoadSession?.(id))}
                  className="pressable flex min-h-16 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-raised"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{name}</span>
                    <span className="block text-sm text-soft">{[state, lastPlayed(lastModified)].filter(Boolean).join(' · ')}</span>
                    {session ? <span className="block truncate text-sm text-soft">{scores(session)}</span> : null}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-soft" />
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('sessions.deleteAria', { name })}
                  onClick={() => setDeleting({ id, name })}
                >
                  <Trash2 size={18} />
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-soft">{t('sessions.noSaved')}</p>
      )}

      {deleting ? (
        <ConfirmActionModal
          isOpen
          variant="danger"
          title={t('sessions.deleteTitle')}
          description={t('sessions.deleteDescription', { name: deleting.name })}
          confirmLabel={t('sessions.deleteTitle')}
          onConfirm={() => deleteSession(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </Modal>
  )
}
