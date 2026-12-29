import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { GameMode } from '@/shared/types/game'
import type { TriviaSession } from '@/modules/trivia/types'
import type { useOfflineSession } from '@/hooks/useOfflineSession'
import type { SessionStartCandidate, useSessionStartup } from '@/modules/game/application/useSessionStartup'
import { isGameFinished } from '@/modules/game/domain/board.utils'
import { createFinishedGameCopy, type FinishedGameCopyMode } from '@/modules/game/domain/historical-game-copy'
import { createSessionForMode } from '@/modules/game/domain/session'
import { hasMeaningfulSessionData } from '@/modules/game/domain/session-start'
import { createSessionRepository } from '@/modules/game/infrastructure/repository.factory'
import { listCheckpoints } from '@/modules/game/infrastructure/session-checkpoint.service'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { storageService } from '@/shared/services/storage.service'
import { useTranslation } from '@/shared/i18n'

type UseGameSwitchingOptions = {
  gameMode: GameMode
  session: TriviaSession
  restoreSession: (session: TriviaSession) => void
  storage: ReturnType<typeof useOfflineSession>
  startup: ReturnType<typeof useSessionStartup>
  keepOtherVersions: (versions: TriviaSession[]) => boolean
  clearPin: () => void
  loadSessionById: (sessionId: string) => boolean
  /** Volta a tela ao quadro. `finished`: a partida aberta já tinha terminado. */
  onSwitched: (options: { finished: boolean }) => void
}

/** Abrir, criar e copiar partidas. Nada é trocado antes de guardar a atual. */
export function useGameSwitching({
  gameMode,
  session,
  restoreSession,
  storage,
  startup,
  keepOtherVersions,
  clearPin,
  loadSessionById,
  onSwitched,
}: UseGameSwitchingOptions) {
  const { t, i18n } = useTranslation(['control', 'game'])
  const navigate = useNavigate()
  const { saveSession, saveNewSession, activateSessionRecord, loadSession, deleteSession } = storage
  const [busy, setBusy] = useState(false)
  const [copyTarget, setCopyTarget] = useState<TriviaSession | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)

  const askForCopy = (target: TriviaSession) => {
    setCopyError(null)
    setCopyTarget(target)
  }

  const guarded = (action: () => void) => {
    if (busy) return
    setBusy(true)
    try {
      action()
    } finally {
      setBusy(false)
    }
  }

  /** Falha ao guardar a partida atual interrompe a troca. */
  const keepCurrent = useCallback(
    () => gameMode === 'demo' || !hasMeaningfulSessionData(session) || Boolean(saveSession(session, session.title)),
    [gameMode, saveSession, session],
  )

  const openCopy = useCallback((copy: TriviaSession): boolean => {
    if (gameMode === 'demo') {
      if (!createSessionRepository('offline').saveSession(copy, 'offline', copy.title, null)) return false
      navigate('/control?mode=offline')
      return true
    }
    if (!keepCurrent()) return false
    const saved = saveNewSession(copy, copy.title)
    if (!saved) return false
    restoreSession(saved.session)
    onSwitched({ finished: isGameFinished(saved.session.board) })
    toast.success(t('dashboard.notifications.finishedCopyOpened', { title: saved.session.title }))
    return true
  }, [gameMode, keepCurrent, navigate, onSwitched, restoreSession, saveNewSession, t])

  const chooseCopy = (mode: FinishedGameCopyMode) => {
    if (!copyTarget) return
    guarded(() => {
      const copy = createFinishedGameCopy(copyTarget, mode, {
        title: t('game:finishedCopy.copySuffix', { title: copyTarget.title }),
      })
      if (openCopy(copy)) setCopyTarget(null)
      else setCopyError(t('game:finishedCopy.saveError'))
    })
  }

  /**
   * Zerar uma partida encerrada abre outra: com o mesmo ID, o histórico da
   * conta descartaria a nova rodada e poderia perder a que acabou de terminar.
   */
  const replay = (next: TriviaSession): boolean => {
    if (!keepCurrent()) return false
    const saved = saveNewSession(
      { ...next, id: createSessionForMode(gameMode).id, scheduledAt: new Date().toISOString() },
      next.title,
    )
    if (!saved) return false
    restoreSession(saved.session)
    onSwitched({ finished: isGameFinished(saved.session.board) })
    return true
  }

  const startFresh = () => guarded(() => {
    if (!keepCurrent()) return
    const title = t('game:sessionCreation.defaultTitle', {
      date: new Date().toLocaleDateString(i18n.resolvedLanguage ?? i18n.language),
    })
    const saved = saveNewSession(
      createSessionForMode(gameMode, undefined, { title, themeName: session.theme.name }),
      title,
    )
    if (!saved) return
    // Tocar em "Nova partida" várias vezes não acumula partidas vazias.
    if (!hasMeaningfulSessionData(session) && !listCheckpoints(session.id).length) deleteSession(session.id)
    restoreSession(saved.session)
    clearPin()
    storageService.remove(STORAGE_KEYS.customFilms)
    startup.resolve()
    onSwitched({ finished: false })
  })

  const choose = (candidate: SessionStartCandidate) => guarded(() => {
    const chosen = candidate.record.session
    // Uma partida encerrada que não é a ativa só é reaberta como cópia.
    if (!candidate.active && isGameFinished(chosen.board)) {
      startup.resolve()
      askForCopy(chosen)
      return
    }
    const otherVersions = startup.candidates
      .filter(({ key, record }) => key !== candidate.key && record.session.id === chosen.id)
      .map(({ record }) => record.session)
      .filter((version) => JSON.stringify(version) !== JSON.stringify(chosen))
    if (!keepOtherVersions(otherVersions)) return

    const activated = activateSessionRecord(candidate.record)
    if (!activated) return
    restoreSession(activated.session)
    startup.resolve()
    onSwitched({ finished: isGameFinished(activated.session.board) })
  })

  const load = (sessionId: string) => {
    const target = loadSession(sessionId)
    if (target && isGameFinished(target.board)) {
      askForCopy(target)
      return
    }
    if (keepCurrent() && loadSessionById(sessionId)) onSwitched({ finished: false })
  }

  return {
    busy,
    choose,
    startFresh,
    load,
    openCopy,
    replay,
    copyTarget,
    copyError,
    chooseCopy,
    cancelCopy: () => { if (!busy) setCopyTarget(null) },
  }
}
