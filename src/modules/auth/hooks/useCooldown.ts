import { useCallback, useEffect, useRef, useState } from 'react'

/** Contagem regressiva em segundos. Zero: pode tentar de novo. */
export function useCooldown(seconds: number): [number, () => void] {
  const [remaining, setRemaining] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  useEffect(() => () => clearInterval(intervalRef.current), [])

  const start = useCallback(() => {
    clearInterval(intervalRef.current)
    setRemaining(seconds)
    intervalRef.current = setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) clearInterval(intervalRef.current)
        return Math.max(0, current - 1)
      })
    }, 1000)
  }, [seconds])

  return [remaining, start]
}
