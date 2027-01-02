import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from '@/shared/i18n'
import { isValidEmail } from '@/shared/utils/email'
import { isSupabaseConfigured } from '../../../shared/services/supabase.client'
import { isGameFinished } from '../../game/domain/board.utils'
import { isHistoryHeld, trackHistorySave } from '../../game/infrastructure/history-gate'
import { createSessionRepository } from '../../game/infrastructure/repository.factory'
import type { TriviaSession } from '../../trivia/types'
import { saveNormalizedGame } from '../services/normalized-history.service'
import { clearHistoryPending, isHistoryPending, listHistoryPending, markHistoryPending } from '../services/pending-history.service'

/** Tempo para desfazer a última jogada antes de a partida virar histórico. */
export const HISTORY_SAVE_DELAY_MS = 30_000

export interface UseGameHistorySyncOptions {
  session: TriviaSession
  gameMode: string
  user: User | null
}

function emailsOf(session: TriviaSession): Record<string, string> {
  return Object.fromEntries(session.participants.flatMap(({ id, email }) => (
    email && isValidEmail(email.trim()) ? [[id, email.trim().toLowerCase()]] : []
  )))
}

/**
 * Leva a partida encerrada ao histórico da conta. O histórico é imutável, então
 * o envio espera um pouco; desfazer nesse tempo cancela. Mímicas jogadas depois
 * do fim são enviadas de novo, e o servidor só acrescenta as que faltam.
 */
export function useGameHistorySync({ session, gameMode, user }: UseGameHistorySyncOptions): void {
  const { t } = useTranslation('auth')
  const waitingRef = useRef<{ session: TriviaSession; userId: string; timer: number } | null>(null)
  const previousRef = useRef<{ id: string; finished: boolean; mimicas: number } | null>(null)
  /** Um envio falhou nesta página: a próxima mudança da partida tenta de novo. */
  const failedRef = useRef(false)

  const send = useCallback((finished: TriviaSession) => {
    const fail = () => { failedRef.current = true }
    const emailsByClientId = emailsOf(finished)
    trackHistorySave(saveNormalizedGame(finished, {
      source: 'live',
      ...(Object.keys(emailsByClientId).length > 0 ? { emailsByClientId } : {}),
    })).then((gameId) => {
      if (gameId) {
        // Uma mímica nova pode já estar esperando o próximo envio.
        if (waitingRef.current?.session.id !== finished.id) clearHistoryPending(finished.id)
        return
      }
      fail()
      toast.error(t('services.historySync.failed'), {
        id: 'history-save-failed',
        description: t('services.historySync.description'),
        duration: 10000,
      })
    }).catch((error: unknown) => {
      console.warn('[useGameHistorySync] Falha ao salvar histórico:', error)
      fail()
    })
  }, [t])

  const flush = useCallback(() => {
    const waiting = waitingRef.current
    if (!waiting) return
    window.clearTimeout(waiting.timer)
    waitingRef.current = null
    send(waiting.session)
  }, [send])

  const flushWhenFree = useCallback(() => {
    const waiting = waitingRef.current
    if (waiting && isHistoryHeld()) waiting.timer = window.setTimeout(flushWhenFree, HISTORY_SAVE_DELAY_MS)
    else flush()
  }, [flush])

  const userId = user?.id ?? null

  // Ao entrar, tenta de novo as partidas que falharam e já não estão abertas.
  const openIdRef = useRef(session.id)
  openIdRef.current = session.id
  useEffect(() => {
    if (gameMode === 'demo' || !isSupabaseConfigured() || !userId) return
    const repository = createSessionRepository('offline')
    for (const sessionId of listHistoryPending(userId)) {
      if (sessionId === openIdRef.current) continue
      const saved = repository.loadSession(sessionId)
      if (saved && isGameFinished(saved.board)) send(saved)
    }
  }, [gameMode, send, userId])

  useEffect(() => {
    if (gameMode === 'demo' || !isSupabaseConfigured() || !userId) {
      // Trocar para a demo não perde a partida que esperava; sair da conta, sim,
      // e ela segue pendente para quando a mesma conta voltar.
      if (waitingRef.current && waitingRef.current.userId === userId) flush()
      window.clearTimeout(waitingRef.current?.timer)
      waitingRef.current = null
      previousRef.current = null
      return
    }

    if (waitingRef.current && waitingRef.current.session.id !== session.id) flush()

    const finished = isGameFinished(session.board)
    const mimicas = session.mimicaScores?.length ?? 0
    const previous = previousRef.current?.id === session.id ? previousRef.current : null
    previousRef.current = { id: session.id, finished, mimicas }

    if (!finished) {
      if (waitingRef.current) {
        window.clearTimeout(waitingRef.current.timer)
        waitingRef.current = null
        clearHistoryPending(session.id)
      }
      return
    }

    const retry = failedRef.current || (!previous && isHistoryPending(session.id, userId))
    // Reabrir uma partida que já estava encerrada não a envia de novo.
    const changed = previous !== null && (!previous.finished || mimicas > previous.mimicas)
    if (!retry && !changed && !waitingRef.current) return

    failedRef.current = false
    markHistoryPending(session.id, userId)
    window.clearTimeout(waitingRef.current?.timer)
    waitingRef.current = {
      session,
      userId,
      timer: window.setTimeout(flushWhenFree, retry ? 0 : HISTORY_SAVE_DELAY_MS),
    }
  }, [flush, flushWhenFree, gameMode, session, userId])

  // Fechar a página ou sair do jogo não espera o prazo.
  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])
}
