import { countAnsweredTiles, countTotalTiles } from '@/modules/game/domain/board.utils'
import type { TriviaSession } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'

/** Como uma partida guardada aparece nas listas: progresso, placar e data. */
export function useGameSummary() {
  const { t, i18n } = useTranslation('game')
  const locale = i18n.resolvedLanguage ?? i18n.language

  return {
    progress: (session: TriviaSession) => {
      const total = countTotalTiles(session.board ?? [])
      return total
        ? t('summary.progress', { answered: countAnsweredTiles(session.board), total })
        : t('summary.noQuestions')
    },
    scores: (session: TriviaSession) => (session.teams ?? [])
      .map(({ name, score }) => `${name}: ${score || 0}`)
      .join(', '),
    stamp: (iso: string | null | undefined) => {
      const date = new Date(iso ?? '')
      return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    },
  }
}
