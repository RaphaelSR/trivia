import { useCallback, useEffect, useRef, useState } from 'react'
import { playSound } from '@/shared/services/audio.service'
import type { Pace } from '@/shared/theme/pace'

const HOPS = 11
const HOLD_MS = 420
/** Janela em segundo plano atrasa os relógios; o sorteio não espera por eles. */
const LIMIT_MS = 2500

/** Passa por algumas cartas, cada vez mais devagar, e para na sorteada. */
export function useCardDraw(pace: Pace, onLand: (tileId: string) => void) {
  const [litTileId, setLit] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const target = useRef<string | null>(null)
  const land = useRef(onLand)
  land.current = onLand

  const cancelDraw = useCallback(() => {
    window.clearTimeout(timer.current)
    target.current = null
    setLit(null)
  }, [])

  const finish = () => {
    const tileId = target.current
    cancelDraw()
    if (tileId) land.current(tileId)
  }

  /** `tileIds`: cartas disponíveis. Pedir de novo no meio do sorteio abre logo a sorteada. */
  const draw = (tileIds: string[]) => {
    if (target.current) {
      finish()
      return
    }
    const drawn = tileIds[Math.floor(Math.random() * tileIds.length)]
    if (!drawn) return
    target.current = drawn
    if (pace === 'off' || document.hidden) {
      finish()
      return
    }
    const hops = pace === 'bold' && tileIds.length > 2 ? HOPS : 0
    let previous: string | null = null
    const startedAt = Date.now()
    const step = (index: number) => {
      if (Date.now() - startedAt > LIMIT_MS) {
        finish()
        return
      }
      const others = tileIds.filter((id) => id !== previous && (index < hops - 1 || id !== drawn))
      const tileId = index === hops ? drawn : others[Math.floor(Math.random() * others.length)]
      previous = tileId
      setLit(tileId)
      playSound('rouletteTick')
      timer.current = index === hops
        ? window.setTimeout(finish, HOLD_MS)
        : window.setTimeout(() => step(index + 1), 55 + 150 * (index / hops) ** 2)
    }
    step(0)
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { litTileId, draw, cancelDraw }
}
