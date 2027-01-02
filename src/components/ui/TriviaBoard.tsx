import { useEffect, useRef, type CSSProperties } from 'react'
import { Button } from './Button'
import type { TriviaColumn, TriviaQuestionTile, TriviaTeam } from '@/modules/trivia/types'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'
import type { Pace } from '@/shared/theme/pace'

type TriviaBoardProps = {
  columns: TriviaColumn[]
  teams?: TriviaTeam[]
  /** Carta em destaque durante o sorteio. */
  litTileId?: string | null
  /** Começo da partida: cada coluna abre como uma cortina da cor do filme. */
  entering?: Pace | null
  onSelectTile: (tile: TriviaQuestionTile, column: TriviaColumn) => void
  onAddQuestions?: (filmId?: string) => void
}

/** O quadro ocupa a tela: uma coluna por filme no computador, uma faixa no celular. */
export function TriviaBoard({ columns, teams = [], litTileId = null, entering = null, onSelectTile, onAddQuestions }: TriviaBoardProps) {
  const { t } = useTranslation('play')
  const rows = Math.max(1, ...columns.map((column) => column.tiles.length))

  if (!columns.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="text-lg text-soft">{t('board.noFilms')}</p>
        {onAddQuestions ? <Button onClick={() => onAddQuestions()}>{t('board.addQuestions')}</Button> : null}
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
            className={`board-column ${entering ? `pace-curtain pace-curtain-${entering}` : ''}`}
            style={{ '--film': film, '--film-ink': readableOn(film), '--pace-wait': `${index * Math.min(80, 480 / columns.length)}ms` } as CSSProperties}
          >
            <h2 className="board-film" title={column.film}><span>{column.film}</span></h2>
            <div className="board-cards">
              {[...column.tiles].sort((a, b) => a.points - b.points).map((tile) => (
                <BoardCard
                  key={tile.id}
                  tile={tile}
                  film={column.film}
                  lit={tile.id === litTileId}
                  winner={teams.find(({ id }) => tile.answeredBy?.pointsAwarded && id === tile.answeredBy.teamId)}
                  onSelect={() => onSelectTile(tile, column)}
                />
              ))}
              {column.tiles.length === 0 ? (
                <div className="col-span-full flex flex-col items-start gap-2 self-start p-2">
                  <p className="rounded-lg bg-ground/80 px-2 py-1 text-sm">{t('board.empty')}</p>
                  {onAddQuestions ? (
                    <Button variant="secondary" size="sm" aria-label={t('board.addQuestionsTo', { film: column.film })} onClick={() => onAddQuestions(column.id)}>
                      {t('board.addQuestions')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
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
  lit: boolean
  winner?: TriviaTeam
  onSelect: () => void
}

function BoardCard({ tile, film, lit, winner, onSelect }: BoardCardProps) {
  const { t } = useTranslation('play')
  const { points, state } = tile
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (lit) ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [lit])
  const label = state !== 'answered'
    ? t('board.card', { film, points })
    : winner
      ? t('board.answeredBy', { film, points, team: winner.name })
      : t('board.answered', { film, points })

  return (
    <button
      type="button"
      ref={ref}
      className="board-card"
      data-tile-id={tile.id}
      data-lit={lit || undefined}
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
