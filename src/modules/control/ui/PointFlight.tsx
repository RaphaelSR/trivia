import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { TriviaTeam } from '@/modules/trivia/types'
import { readableOn } from '@/shared/theme/color'
import { useTranslation } from '@/shared/i18n'
import type { TurnBeat } from '../hooks/useTurnBeat'

const byData = (name: 'tile' | 'team', id: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-${name}-id]`)].find((element) => element.dataset[`${name}Id`] === id)

const center = (element: HTMLElement) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

/** Os pontos saem da carta jogada e vão até cada time que ganhou. */
export function PointFlight({ beat, teams }: { beat: TurnBeat; teams: TriviaTeam[] }) {
  const { t } = useTranslation('play')
  const chips = useRef<Record<string, HTMLSpanElement | null>>({})

  useLayoutEffect(() => {
    const card = byData('tile', beat.tileId)
    if (!card) return
    const start = center(card)
    const middle = '-50%, -50%'
    const flights = beat.gains.flatMap(({ teamId }, index) => {
      const team = byData('team', teamId)
      const chip = chips.current[teamId]
      if (!team || !chip?.animate) return []
      const to = center(team)
      // Lado a lado: com vários times, nenhuma ficha cobre a outra.
      const from = { x: start.x + (index - (beat.gains.length - 1) / 2) * chip.offsetWidth * 1.6, y: start.y }
      const lift = Math.min(from.y, to.y) + Math.abs(from.y - to.y) * 0.35
      return [chip.animate([
        { transform: `translate(${from.x}px, ${from.y}px) translate(${middle}) scale(0.5)`, opacity: 0 },
        { transform: `translate(${from.x}px, ${from.y - 18}px) translate(${middle}) scale(1.5)`, opacity: 1, offset: 0.28 },
        { transform: `translate(${(from.x + to.x) / 2}px, ${lift}px) translate(${middle}) scale(1.35)`, opacity: 1, offset: 0.64 },
        { transform: `translate(${to.x}px, ${to.y}px) translate(${middle}) scale(0.9)`, opacity: 1 },
      ], { duration: 650, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'both' })]
    })
    return () => flights.forEach((flight) => flight.cancel())
  }, [beat.gains, beat.tileId])

  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {beat.gains.map(({ teamId, points }) => {
        const color = teams.find(({ id }) => id === teamId)?.color ?? '#475569'
        return (
          <span
            key={teamId}
            ref={(element) => { chips.current[teamId] = element }}
            className="display-font absolute left-0 top-0 rounded-full px-4 py-1 text-2xl font-bold tabular-nums opacity-0 shadow-lg lg:text-3xl"
            style={{ backgroundColor: color, color: readableOn(color) }}
          >
            {t('outcome.plus', { points })}
          </span>
        )
      })}
    </div>,
    document.body,
  )
}
