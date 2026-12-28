import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { User } from '@supabase/supabase-js'
import type { GameMode } from '@/shared/types/game'
import type { TriviaSession } from '@/modules/trivia/types'
import type { useOfflineSession } from '@/hooks/useOfflineSession'
import { useSessionStartup } from '@/modules/game/application/useSessionStartup'
import {
  useCloudSync,
  type CloudSyncConflict,
  type CloudSyncStatus,
} from '@/modules/game/application/useCloudSync'
import { useTabGuard } from '@/modules/game/application/useTabGuard'
import { releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { saveCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import { isSupabaseConfigured } from '@/shared/services/supabase.client'
import { useTranslation } from '@/shared/i18n'
import { useSessionAutosave } from './useSessionAutosave'

type UseGameSyncOptions = {
  gameMode: GameMode
  user: User | null
  authLoading: boolean
  session: TriviaSession
  restoreSession: (session: TriviaSession) => void
  storage: ReturnType<typeof useOfflineSession>
  onNeedAccount: () => void
}

/** Salvamento neste aparelho, cópia na conta e conflito entre as duas. */
export function useGameSync({
  gameMode,
  user,
  authLoading,
  session,
  restoreSession,
  storage,
  onNeedAccount,
}: UseGameSyncOptions) {
  const { t } = useTranslation('control')
  const isDemo = gameMode === 'demo'
  const { currentSession, sessionHistory = [], storageReady = true, saveSession, loadSession } = storage

  const startup = useSessionStartup({
    gameMode,
    userId: user?.id ?? null,
    authLoading,
    storageReady,
    currentSession,
    sessionHistory,
    loadSession,
  })

  useSessionAutosave({
    session,
    enabled: !isDemo && startup.status === 'resolved',
    currentRecord: currentSession,
    saveSession,
  })

  // A conta só recebe a partida depois que a pessoa escolheu qual versão abrir.
  const enabled = !isDemo &&
    startup.status === 'resolved' &&
    startup.cloudSyncReady &&
    Boolean(user) &&
    isSupabaseConfigured()
  const [conflict, setConflict] = useState<CloudSyncConflict | null>(null)
  const { status, forceSync, snapshotFailing, lastSyncedAt } = useCloudSync({
    session,
    enabled,
    title: session.title,
    localUpdatedAtIso: currentSession?.metadata.lastModified ?? null,
    onRestore: (cloudSession) => {
      restoreSession(cloudSession)
      saveSession(cloudSession, cloudSession.title)
    },
    onConflict: setConflict,
    reconcileOnEnable: false,
  })

  // Duas abas com a mesma partida se sobrescrevem neste navegador.
  const otherTabOpen = useTabGuard(session.id, !isDemo)

  useEffect(() => {
    if (!snapshotFailing) return
    toast.warning(t('dashboard.notifications.snapshotFailure'), {
      id: 'snapshot-failing',
      description: t('dashboard.notifications.snapshotFailureDescription'),
      duration: 8000,
    })
  }, [snapshotFailing, t])

  // A versão que não foi escolhida vira ponto de retorno. Se nem isso couber
  // no navegador, a troca é cancelada.
  const keepOtherVersions = useCallback((versions: TriviaSession[]): boolean => {
    const kept = versions.every((version) => (
      saveCheckpoint(releaseActiveTiles(version), t('dashboard.checkpoints.otherVersion'))
    ))
    if (!kept) toast.error(t('dashboard.notifications.versionBackupError'), { duration: 10000 })
    return kept
  }, [t])

  const resolveConflict = (which: 'local' | 'cloud') => {
    if (!conflict || !keepOtherVersions([conflict.localSession, conflict.cloudSession])) return
    setConflict(null)
    if (which === 'cloud') {
      restoreSession(conflict.cloudSession)
      saveSession(conflict.cloudSession, conflict.cloudSession.title)
      toast.success(t('dashboard.notifications.usingCloud'))
    } else {
      void forceSync()
      toast.success(t('dashboard.notifications.usingDevice'))
    }
  }

  const syncNow = async () => {
    switch (await forceSync()) {
      case 'already-synced':
        toast.success(t('dashboard.notifications.alreadySynced'))
        break
      case 'synced':
        toast.success(t('dashboard.notifications.synced'))
        break
      case 'pending':
        toast.error(t('dashboard.notifications.syncPending'))
        break
      case 'disabled':
        toast(t('dashboard.notifications.signInToSync'))
        onNeedAccount()
        break
    }
  }

  const prepareInvite = useCallback(async () => {
    const result = await forceSync()
    return result === 'synced' || result === 'already-synced'
  }, [forceSync])

  const displayedStatus: CloudSyncStatus = user && !startup.cloudSyncReady ? 'review-needed' : status

  return {
    startup,
    enabled,
    status: isDemo ? undefined : displayedStatus,
    lastSyncedAt: isDemo ? undefined : lastSyncedAt,
    syncNow: startup.cloudSyncReady ? syncNow : startup.retry,
    prepareInvite,
    keepOtherVersions,
    conflict,
    resolveConflict,
    otherTabOpen,
  }
}
