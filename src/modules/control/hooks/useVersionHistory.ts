import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { TriviaSession } from '@/modules/trivia/types'
import { releaseActiveTiles } from '@/modules/game/domain/board.utils'
import {
  listCheckpoints,
  saveCheckpoint,
  type SessionCheckpoint,
} from '@/modules/game/infrastructure/session-checkpoint.service'
import { listSessionSnapshots, type SessionSnapshot } from '@/modules/game/infrastructure/session-snapshot.service'
import { useTranslation } from '@/shared/i18n'

type UseVersionHistoryOptions = {
  isOpen: boolean
  onClose: () => void
  session: TriviaSession
  openSession: (session: TriviaSession) => void
  keepOtherVersions: (versions: TriviaSession[]) => boolean
}

/** Pontos de retorno deste aparelho e versões guardadas na conta. */
export function useVersionHistory({ isOpen, onClose, session, openSession, keepOtherVersions }: UseVersionHistoryOptions) {
  const { t, i18n } = useTranslation('control')
  const [snapshots, setSnapshots] = useState<SessionSnapshot[]>([])
  const [loading, setLoading] = useState(false)
  const [checkpoints, setCheckpoints] = useState<SessionCheckpoint[]>([])

  useEffect(() => {
    if (!isOpen) return
    setCheckpoints(listCheckpoints(session.id))
    let cancelled = false
    setLoading(true)
    listSessionSnapshots(session.id)
      .then((list) => { if (!cancelled) setSnapshots(list) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [isOpen, session.id])

  const restoreSnapshot = (snapshot: SessionSnapshot) => {
    if (!keepOtherVersions([session])) return
    openSession(snapshot.session)
    onClose()
    toast.success(t('dashboard.notifications.versionRestored'))
  }

  const restoreCheckpoint = (checkpoint: SessionCheckpoint) => {
    // Voltar precisa funcionar mesmo sem espaço para mais um ponto de retorno.
    saveCheckpoint(releaseActiveTiles(session), t('dashboard.checkpoints.beforeRestore'))
    openSession(checkpoint.session)
    onClose()
    toast.success(t('dashboard.notifications.checkpointRestored', {
      label: checkpoint.label.toLocaleLowerCase(i18n.resolvedLanguage),
    }))
  }

  return { snapshots, loading, checkpoints, restoreSnapshot, restoreCheckpoint }
}
