import { useSyncExternalStore } from 'react'
import { getPace, subscribePace, type Pace } from '@/shared/theme/pace'
import { useSoundSettings } from './useSoundSettings'

const REDUCED = '(prefers-reduced-motion: reduce)'
const prefersReduced = () => window.matchMedia?.(REDUCED).matches ?? false
const subscribeReduced = (listener: () => void) => {
  const query = window.matchMedia?.(REDUCED)
  query?.addEventListener('change', listener)
  return () => query?.removeEventListener('change', listener)
}

/** O ritmo escolhido, ou nenhum para quem pediu menos movimento. */
export function usePace(): Pace {
  const pace = useSyncExternalStore(subscribePace, getPace)
  const reduced = useSyncExternalStore(subscribeReduced, prefersReduced)
  const { settings: { visualEffects } } = useSoundSettings()
  return reduced || visualEffects === 'still' ? 'off' : pace
}
