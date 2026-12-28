import firstOffline from './2025-11-first-offline.json'
import v1Offline from './2026-04-v1.0.0-offline.json'
import v1Online from './2026-04-v1.0.0-online-cache.json'
import boardWithoutTeams from './2026-05-board-without-teams.json'
import brokenTiles from './2026-07-v1.1-broken-tiles.json'
import finishedMimica from './2026-10-finished-mimica.json'

/**
 * Retratos CONGELADOS do localStorage de versões publicadas. Não atualize
 * estes arquivos para fazer um teste passar: se um deles quebrar, a mudança
 * quebraria a partida de alguém.
 */
export type LegacyFixture = {
  description: string
  mode: 'offline' | 'online'
  storage: Record<string, unknown>
  expected: {
    title: string
    scores: Record<string, number>
    answered: number
    total: number
    activePlayer: string | null
    turnIndex?: number
    mimica?: number
    events?: number
  }
}

export const LEGACY_FIXTURES = {
  firstOffline,
  v1Offline,
  v1Online,
  boardWithoutTeams,
  brokenTiles,
  finishedMimica,
} as unknown as Record<string, LegacyFixture>

export function seedStorage(fixture: LegacyFixture): void {
  for (const [key, value] of Object.entries(fixture.storage)) {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
}
