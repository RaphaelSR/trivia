import { STORAGE_KEYS } from '@/shared/constants/storage'
import { storageService } from '@/shared/services/storage.service'

/** Quanto a rodada se demora em cada virada. `off` troca tudo de uma vez. */
export type Pace = 'off' | 'soft' | 'bold'

export const PACES: readonly Pace[] = ['off', 'soft', 'bold']
const DEFAULT_PACE: Pace = 'soft'
const listeners = new Set<() => void>()

/** Lida do armazenamento uma vez; depois vale a memória, mesmo se ele estiver bloqueado. */
let current: Pace | null = null

export const getPace = (): Pace => {
  if (!current) {
    const stored = storageService.get(STORAGE_KEYS.pace) as Pace | null
    current = stored && PACES.includes(stored) ? stored : DEFAULT_PACE
  }
  return current
}

export const setPace = (pace: Pace): void => {
  current = pace
  storageService.set(STORAGE_KEYS.pace, pace)
  listeners.forEach((listener) => listener())
}

export const subscribePace = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
