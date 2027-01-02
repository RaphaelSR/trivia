import { useEffect, useState } from 'react'

const DURATION_MS = 900

/** Conta de zero até `value` enquanto `run` valer, depois de `delay` ms. Fora disso, é o próprio valor. */
export function useCountUp(value: number, run: boolean, delay = 0): number {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!run) return
    let frame = 0
    const startedAt = performance.now()
    const step = (now: number) => {
      const next = Math.min(1, Math.max(0, now - startedAt - delay) / DURATION_MS)
      setProgress(next)
      if (next < 1) frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(frame)
  }, [delay, run])

  return run ? Math.round(value * (1 - (1 - progress) ** 3)) : value
}
