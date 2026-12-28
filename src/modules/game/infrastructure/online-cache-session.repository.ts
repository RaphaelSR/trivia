import { LocalSessionRepository, ONLINE_CACHE_SESSION_KEYS } from './local-session.repository'

/** Partidas gravadas neste navegador pelo antigo modo online. */
export class OnlineCacheSessionRepository extends LocalSessionRepository {
  constructor() {
    super(ONLINE_CACHE_SESSION_KEYS, 'online-cache')
  }
}
