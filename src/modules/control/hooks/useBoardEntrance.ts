import { useCallback, useEffect, useState } from 'react'
import { playSound } from '@/shared/services/audio.service'
import type { Pace } from '@/shared/theme/pace'
import { skipPaceMotion } from '@/shared/theme/pace-motion'

/** Depois disso a entrada acabou, mesmo num quadro com muitos filmes. */
const ENTRANCE_MS = 1800

/**
 * A cortina do começo da partida. O quadro já está pronto e clicável atrás dela.
 * Aqui também mora o pulo: qualquer toque ou tecla encerra os movimentos do ritmo.
 */
export function useBoardEntrance(pace: Pace) {
  const [entering, setEntering] = useState<Exclude<Pace, 'off'> | null>(null)

  const startEntrance = useCallback(() => {
    if (pace === 'off') return
    setEntering(pace)
    playSound('curtain')
  }, [pace])

  useEffect(() => {
    if (!entering) return
    const timer = window.setTimeout(() => setEntering(null), ENTRANCE_MS)
    return () => window.clearTimeout(timer)
  }, [entering])

  useEffect(() => {
    window.addEventListener('pointerdown', skipPaceMotion, { capture: true })
    window.addEventListener('keydown', skipPaceMotion, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', skipPaceMotion, { capture: true })
      window.removeEventListener('keydown', skipPaceMotion, { capture: true })
    }
  }, [])

  return { entering, startEntrance }
}
