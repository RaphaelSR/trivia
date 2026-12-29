import { STORAGE_KEYS } from '@/shared/constants/storage'
import { storageService } from '@/shared/services/storage.service'

/** ID da partida → conta em que ela terminou. */
type PendingHistory = Record<string, string>

function read(): PendingHistory {
  const value = storageService.getJson<unknown>(STORAGE_KEYS.pendingHistory, {})
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as PendingHistory : {}
}

/** A partida terminou nesta conta e ainda não chegou ao histórico? */
export function isHistoryPending(sessionId: string, userId: string): boolean {
  return read()[sessionId] === userId
}

/** Partidas que terminaram nesta conta e ainda não chegaram ao histórico. */
export function listHistoryPending(userId: string): string[] {
  return Object.entries(read()).flatMap(([sessionId, owner]) => owner === userId ? [sessionId] : [])
}

export function markHistoryPending(sessionId: string, userId: string): void {
  storageService.setJson(STORAGE_KEYS.pendingHistory, { ...read(), [sessionId]: userId })
}

export function clearHistoryPending(sessionId: string): void {
  const pending = read()
  if (!(sessionId in pending)) return
  delete pending[sessionId]
  storageService.setJson(STORAGE_KEYS.pendingHistory, pending)
}
