import { toast } from 'sonner'
import type { GameMode } from '@/shared/types/game'
import type { TriviaQuestionTile } from '@/modules/trivia/types'
import { useTriviaSession } from '@/modules/trivia/hooks/useTriviaSession'
import { questionKey, releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { saveCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import { useTranslation } from '@/shared/i18n'
import { planImport } from '../utils/filmExportUtils'

export type ImportedFilm = {
  column: { film: string }
  tiles: Array<Omit<TriviaQuestionTile, 'id'>>
}

export type AskConfirmation = (config: {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  variant?: 'danger' | 'warning' | 'info'
}) => void

/** Filmes e perguntas da partida. O que apaga conteúdo guarda antes um ponto de retorno. */
export function useQuestionLibrary(gameMode: GameMode, confirm: AskConfirmation) {
  const { t } = useTranslation('control')
  const {
    session,
    addFilmColumn,
    removeFilmColumn,
    addQuestionTile,
    updateTileContent,
    replaceColumnTiles,
    removeQuestionTile,
  } = useTriviaSession()

  const remember = (label: string) => {
    if (gameMode !== 'demo') saveCheckpoint(releaseActiveTiles(session), label)
  }

  const addFilm = (name?: string) => addFilmColumn(name ?? t('dashboard.question.newFilm'))

  const removeFilm = (columnId: string, film: string) => {
    const remove = () => {
      remember(t('dashboard.checkpoints.beforeRemoveFilm', { film }))
      removeFilmColumn(columnId)
    }
    const column = session.board.find(({ id }) => id === columnId)
    if (!column?.tiles.length) {
      remove()
      return
    }
    confirm({
      title: t('dashboard.dialogs.removeFilmTitle'),
      description: t('dashboard.dialogs.removeFilmDescription', { film }),
      variant: 'danger',
      onConfirm: remove,
    })
  }

  /** A pergunta nova vale dez pontos a mais que a maior do filme. */
  const addQuestion = (columnId: string) => {
    const tiles = session.board.find(({ id }) => id === columnId)?.tiles ?? []
    addQuestionTile(columnId, {
      points: Math.max(0, ...tiles.map(({ points }) => points)) + 10,
      question: t('dashboard.question.newQuestion'),
      answer: '',
    })
  }

  const removeQuestion = (columnId: string, tileId: string) => {
    const film = session.board.find(({ id }) => id === columnId)?.film ?? ''
    confirm({
      title: t('dashboard.dialogs.removeQuestionTitle'),
      description: t('dashboard.dialogs.removeQuestionDescription', { film }),
      variant: 'danger',
      onConfirm: () => {
        remember(t('dashboard.checkpoints.beforeRemoveQuestion', { film }))
        removeQuestionTile(columnId, tileId)
      },
    })
  }

  /** Texto colado soma ao filme que já existe: nada some. Pergunta repetida só tem resposta e pontos corrigidos. */
  const appendQuestions = (columnId: string, tiles: ImportedFilm['tiles']) => {
    const current = new Map(session.board.find(({ id }) => id === columnId)?.tiles.map((tile) => [questionKey(tile.question), tile]))
    tiles.forEach(({ points, question, answer }) => {
      const same = current.get(questionKey(question))
      if (!same) addQuestionTile(columnId, { points, question, answer })
      else if (same.state !== 'answered') updateTileContent(same.id, { points, answer })
    })
  }

  /** Filme com o mesmo nome é atualizado; só nomes novos viram colunas novas. */
  const importFilms = (films: ImportedFilm[], { append = false } = {}) => {
    if (session.board.length > 0) remember(t('dashboard.checkpoints.beforeImport'))
    const plan = planImport(session.board, films)
    plan.updates.forEach(({ columnId, tiles }) => (append ? appendQuestions : replaceColumnTiles)(columnId, tiles))
    plan.additions.forEach(({ film, tiles }) => {
      const columnId = addFilmColumn(film)
      tiles.forEach(({ points, question, answer }) => addQuestionTile(columnId, { points, question, answer }))
    })
    const parts = [
      ...(plan.additions.length ? [t('dashboard.import.added', { count: plan.additions.length })] : []),
      ...(plan.updates.length ? [t('dashboard.import.updated', { count: plan.updates.length })] : []),
    ]
    if (!parts.length) {
      toast.info(t('dashboard.notifications.importNoChanges'))
      return
    }
    const summary = parts.length === 2
      ? t('dashboard.import.join', { first: parts[0], second: parts[1] })
      : parts[0]
    toast.success(t('dashboard.notifications.importComplete', { summary }))
  }

  return { addFilm, removeFilm, addQuestion, removeQuestion, importFilms }
}
