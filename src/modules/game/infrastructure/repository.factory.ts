import type { GameMode } from '../../../shared/types/game'
import { LocalPinRepository } from './local-pin.repository'
import { LocalSessionRepository, ONLINE_CACHE_SESSION_KEYS } from './local-session.repository'
import type { PinRepository } from './pin.repository'
import type { SessionRepository } from './session.repository'

const localSessionRepository = new LocalSessionRepository()
/** Partidas gravadas neste navegador pelo antigo modo online. */
const onlineCacheSessionRepository = new LocalSessionRepository(ONLINE_CACHE_SESSION_KEYS, 'online-cache')
const pinRepository = new LocalPinRepository()

/** A partida é sempre local; com conta, `useCloudSync` mantém a cópia na nuvem. */
export function createSessionRepository(gameMode: GameMode): SessionRepository {
  return gameMode === 'online' ? onlineCacheSessionRepository : localSessionRepository
}

export function createPinRepository(): PinRepository {
  return pinRepository
}
