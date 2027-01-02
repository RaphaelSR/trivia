import { useEffect, useRef } from 'react'
import type { MimicaScoringMode } from '@/shared/types/game'
import type { RemoteState, RemoteTimer } from '../domain/protocol'

/** O que as telas abertas deixam o celular ver e acionar. */
type StageParts = {
  answer: { visible: boolean; show: (visible: boolean) => void }
  timer: RemoteTimer & { run: (running: boolean) => void; reset: () => void }
  mimica: NonNullable<RemoteState['mimica']> & {
    setPoints: (points: number) => void
    /** Falso quando o toque não valeu. */
    score: (mode: MimicaScoringMode, targetTeamId?: string) => boolean
  }
  /** Alguém está mexendo em algo dentro da tela aberta: o celular espera. */
  editing: true
}

const parts: Partial<StageParts> = {}
const listeners = new Set<() => void>()

export const getStage = (): Readonly<Partial<StageParts>> => parts

export const subscribeStage = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Publica o estado de uma tela enquanto ela estiver aberta; `null` retira. */
export function useStagePart<Name extends keyof StageParts>(name: Name, part: StageParts[Name] | null) {
  const mine = useRef<StageParts[Name] | null>(null)
  useEffect(() => {
    if (part) parts[name] = part
    else if (mine.current && parts[name] === mine.current) delete parts[name]
    mine.current = part
    listeners.forEach((listener) => listener())
  })
  useEffect(() => () => {
    if (parts[name] === mine.current) delete parts[name]
    listeners.forEach((listener) => listener())
  }, [name])
}
