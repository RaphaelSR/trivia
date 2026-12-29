import { useCallback, useEffect, useRef } from 'react'
import { countAnsweredTiles, releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { hasMeaningfulSessionData } from '@/modules/game/domain/session-start'
import { isEarlierState } from '@/modules/game/domain/undo'
import { describeMove, listCheckpoints, saveCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import type { SessionRecord } from '@/modules/game/infrastructure/session.repository'
import type { TriviaSession } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'

const COSMETIC_DEBOUNCE_MS = 1_000

type UseSessionAutosaveOptions = {
  session: TriviaSession
  /** Só depois de a pessoa escolher qual partida abrir, e nunca na demo. */
  enabled: boolean
  currentRecord: SessionRecord | null
  saveSession: (session: TriviaSession, name?: string) => SessionRecord | null
}

function progressOf(session: TriviaSession): string {
  return [
    session.id,
    countAnsweredTiles(session.board),
    session.teams.reduce((sum, team) => sum + team.score, 0),
    // Mímica anulada não muda pontos nem cartas, mas é uma jogada.
    session.eventLog?.length ?? 0,
  ].join(':')
}

/**
 * Salva a partida neste aparelho. Jogadas são gravadas na hora e criam um
 * ponto de retorno; as demais mudanças esperam um instante, mas também são
 * gravadas ao sair da página.
 */
export function useSessionAutosave({ session, enabled, currentRecord, saveSession }: UseSessionAutosaveOptions) {
  const { t } = useTranslation(['control', 'common'])
  const previousRef = useRef<TriviaSession | null>(null)
  const savedRef = useRef<TriviaSession | null>(null)

  // Uma partida esvaziada pelo reset também precisa ser gravada; uma que nunca
  // teve conteúdo não deve aparecer na lista de partidas.
  const canSave = enabled &&
    (hasMeaningfulSessionData(session) || currentRecord?.metadata.id === session.id)
  const latestRef = useRef({ session, canSave, saveSession })
  latestRef.current = { session, canSave, saveSession }

  const flush = useCallback(() => {
    const latest = latestRef.current
    if (!latest.canSave || savedRef.current === latest.session) return
    if (latest.saveSession(latest.session, latest.session.title)) savedRef.current = latest.session
  }, [])

  const labelFor = useCallback((previous: TriviaSession, next: TriviaSession): string => {
    const previousLength = previous.eventLog?.length ?? 0
    if ((next.eventLog?.length ?? 0) < previousLength) return t('dashboard.checkpoints.beforeRestore')

    const move = describeMove(next.eventLog?.[previousLength])
    const film = 'film' in move && move.film ? move.film : t('dashboard.checkpoints.questionFallback')
    switch (move.type) {
      case 'score-adjustment':
        return t('dashboard.checkpoints.scoreAdjustment')
      case 'mimica':
        return t('dashboard.checkpoints.mimica', {
          points: t('common:entities.pointsShort', { count: move.points }),
        })
      case 'trivia-void':
        return t('dashboard.checkpoints.voidQuestion', { film })
      case 'trivia-answer':
        return t('dashboard.checkpoints.answerQuestion', {
          film,
          points: t('common:entities.pointsShort', { count: move.points }),
        })
    }
  }, [t])

  useEffect(() => {
    if (!canSave) {
      previousRef.current = null
      return
    }
    const previous = previousRef.current
    previousRef.current = session
    if (savedRef.current === session) return

    const isMove = previous !== null &&
      previous.id === session.id &&
      progressOf(previous) !== progressOf(session)
    if (isMove) {
      // Desfazer várias vezes seguidas guarda só o ponto de partida: um retorno
      // por toque expulsaria os antigos e o Desfazer pararia no meio do caminho.
      const latest = listCheckpoints(session.id)[0]
      const undoingAgain = latest &&
        (session.eventLog?.length ?? 0) < (previous.eventLog?.length ?? 0) &&
        isEarlierState(previous, latest.session)
      if (!undoingAgain) saveCheckpoint(releaseActiveTiles(previous), labelFor(previous, session))
      flush()
      return
    }

    const timer = setTimeout(flush, COSMETIC_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [canSave, flush, labelFor, session])

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flushWhenHidden)
      flush()
    }
  }, [flush])
}
