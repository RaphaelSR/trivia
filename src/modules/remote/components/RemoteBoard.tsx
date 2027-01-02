import { Dices, Theater, Trophy, Undo2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import type { RemoteScreenProps } from './remote-screen'

type RemoteBoardProps = RemoteScreenProps & { onUndo: () => void; onFinal: () => void }

/** Os filmes em lista: cada carta ao alcance do polegar. */
export function RemoteBoard({ state, onSend, onUndo, onFinal }: RemoteBoardProps) {
  const { t } = useTranslation(['remote', 'play'])
  const cardsLeft = state.board.some(({ tiles }) => tiles.some((tile) => tile.state === 'available'))
  const anyCard = state.board.some(({ tiles }) => tiles.length > 0)
  const action = 'min-h-14 flex-1 flex-col gap-0.5 px-1 text-xs'

  return (
    <>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        {cardsLeft ? null : <p className="pb-3 text-center text-lg text-soft">{t(anyCard ? 'board.noCards' : 'board.noQuestions')}</p>}
        <ul className="grid gap-4">
          {state.board.filter(({ tiles }) => tiles.length > 0).map((column) => (
            <li key={column.id} style={{ '--film': column.color, '--film-ink': readableOn(column.color) } as CSSProperties}>
              <h2 className="mb-1.5 flex items-center gap-2 font-semibold">
                <span className="h-3 w-3 shrink-0 rounded-full bg-[var(--film)]" />
                <span className="truncate">{column.film}</span>
              </h2>
              <div className="grid grid-cols-6 gap-1.5">
                {[...column.tiles].sort((a, b) => a.points - b.points).map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    data-testid="remote-card"
                    disabled={tile.state !== 'available'}
                    aria-label={t('board.card', { film: column.film, points: tile.points })}
                    onClick={() => onSend({ type: 'open', tileId: tile.id })}
                    className="pressable display-font min-h-12 rounded-xl bg-[var(--film)] text-lg font-bold tabular-nums text-[var(--film-ink)] disabled:bg-raised disabled:text-soft disabled:line-through disabled:opacity-60"
                  >
                    {tile.points}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </main>
      <nav className="flex shrink-0 gap-1 border-t border-line bg-panel px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        {cardsLeft ? (
          <Button className={action} onClick={() => onSend({ type: 'draw' })}>
            <Dices size={20} />{t(state.drawing ? 'board.drawing' : 'board.draw')}
          </Button>
        ) : null}
        <Button variant={anyCard ? 'secondary' : 'primary'} className={action} onClick={() => onSend({ type: 'mimica' })}>
          <Theater size={20} />{t('play:actions.mimica')}
        </Button>
        <Button variant="ghost" className={action} disabled={state.moves === 0} onClick={onUndo}>
          <Undo2 size={20} />{t('play:actions.undo')}
        </Button>
        <Button variant={cardsLeft || !anyCard ? 'ghost' : 'primary'} className={action} onClick={onFinal}>
          <Trophy size={20} />{t('play:menu.final')}
        </Button>
      </nav>
    </>
  )
}
