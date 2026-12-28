import type { CSSProperties } from 'react'
import { Button } from './Button'
import type { TriviaColumn, TriviaQuestionTile, TriviaTeam } from '@/modules/trivia/types'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'

type TriviaBoardProps = {
  columns: TriviaColumn[]
  teams?: TriviaTeam[]
  onSelectTile: (tile: TriviaQuestionTile, column: TriviaColumn) => void
  onAddQuestions?: () => void
}

/** O quadro ocupa a tela: uma coluna por filme no computador, uma faixa no celular. */
export function TriviaBoard({ columns, teams = [], onSelectTile, onAddQuestions }: TriviaBoardProps) {
  const { t } = useTranslation('play')
  const rows = Math.max(1, ...columns.map((column) => column.tiles.length))

  if (!columns.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="text-lg text-soft">{t('board.noFilms')}</p>
        {onAddQuestions ? <Button onClick={onAddQuestions}>{t('board.addQuestions')}</Button> : null}
      </div>
    )
  }

  return (
    <div className="board" style={{ '--films': columns.length || 1, '--rows': rows } as CSSProperties}>
      {columns.map((column, index) => {
        const film = filmColor(column.theme?.primary, index)
        return (
          <section
            key={column.id}
            aria-label={column.film}
            className="board-column"
            style={{ '--film': film, '--film-ink': readableOn(film) } as CSSProperties}
          >
            <h2 className="board-film" title={column.film}><span>{column.film}</span></h2>
            <div className="board-cards">
              {[...column.tiles].sort((a, b) => a.points - b.points).map((tile) => (
                <BoardCard
                  key={tile.id}
                  tile={tile}
                  film={column.film}
                  winner={teams.find(({ id }) => tile.answeredBy?.pointsAwarded && id === tile.answeredBy.teamId)}
                  onSelect={() => onSelectTile(tile, column)}
                />
              ))}
              {column.tiles.length === 0 ? <p className="p-2 text-sm text-soft">{t('board.empty')}</p> : null}
            </div>
          </section>
        )
      })}
    </div>
  )
}

type BoardCardProps = {
  tile: TriviaQuestionTile
  film: string
  winner?: TriviaTeam
  onSelect: () => void
}

function BoardCard({ tile, film, winner, onSelect }: BoardCardProps) {
  const { t } = useTranslation('play')
  const { points, state } = tile
  const label = state !== 'answered'
    ? t('board.card', { film, points })
    : winner
      ? t('board.answeredBy', { film, points, team: winner.name })
      : t('board.answered', { film, points })

  return (
    <button
      type="button"
      className="board-card"
      data-state={state === 'available' ? 'default' : state}
      aria-label={label}
      title={winner?.name}
      disabled={state !== 'available'}
      onClick={onSelect}
    >
      {points}
      {winner ? <span className="board-card__winner" style={{ backgroundColor: winner.color }} /> : null}
    </button>
  )
}
