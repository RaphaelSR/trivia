import { useCallback, useEffect, useRef, useState } from 'react'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import type { Pace } from '@/shared/theme/pace'

/** O topo da tela como estava antes da jogada. */
export type TurnView = {
  participant: TriviaParticipant | null
  team: TriviaTeam | null
  next: TriviaParticipant | null
  scores: Record<string, number>
}

export type TurnBeat = {
  id: number
  pace: Exclude<Pace, 'off'>
  tileId: string
  gains: Array<{ teamId: string; points: number }>
  before: TurnView
  /** Os pontos já chegaram aos times. */
  landed: boolean
  /** A próxima pessoa já entrou. */
  turned: boolean
}

const TIMES = {
  soft: { land: 0, turn: 450, end: 1100 },
  bold: { land: 650, turn: 1050, end: 1700 },
} as const

/**
 * Conta a jogada em ordem: pontos, depois a vez. É só apresentação: a partida já
 * mudou e foi salva. Qualquer toque ou tecla pula para o estado atual.
 */
export function useTurnBeat(pace: Pace) {
  const [beat, setBeat] = useState<TurnBeat | null>(null)
  const timers = useRef<number[]>([])
  const nextId = useRef(0)

  const finishBeat = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer))
    timers.current = []
    setBeat(null)
  }, [])

  const startBeat = (move: Pick<TurnBeat, 'tileId' | 'gains' | 'before'>) => {
    finishBeat()
    if (pace === 'off') return
    const times = TIMES[pace]
    nextId.current += 1
    const hasGains = move.gains.length > 0
    setBeat({ ...move, id: nextId.current, pace, landed: !hasGains || times.land === 0, turned: false })
    const after = (delay: number, run: () => void) => timers.current.push(window.setTimeout(run, delay))
    // Sem pontos não há o que esperar chegar.
    const saved = hasGains ? 0 : times.turn - 150
    if (hasGains && times.land) after(times.land, () => setBeat((current) => current && { ...current, landed: true }))
    after(times.turn - saved, () => setBeat((current) => current && { ...current, turned: true }))
    after(times.end - saved, finishBeat)
  }

  const playing = beat !== null
  useEffect(() => {
    if (!playing) return
    window.addEventListener('pointerdown', finishBeat, { capture: true })
    window.addEventListener('keydown', finishBeat, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', finishBeat, { capture: true })
      window.removeEventListener('keydown', finishBeat, { capture: true })
    }
  }, [finishBeat, playing])
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), [])

  return { beat, startBeat, finishBeat }
}
