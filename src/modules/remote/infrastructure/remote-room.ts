import { STORAGE_KEYS } from '@/shared/constants/storage'
import { StorageService, storageService } from '@/shared/services/storage.service'
import { readViteEnv } from '@/shared/services/vite-env'

const ROOM = /^[0-9a-f]{40}$/

/** A sala vale para uma partida só. */
export type RemoteRoom = { code: string; game: string }

const NOWHERE = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }

/** Só nesta aba: recarregar mantém o celular ligado, outra aba não o disputa. */
const tabStorage = () => {
  try {
    return new StorageService(window.sessionStorage)
  } catch {
    return new StorageService(NOWHERE)
  }
}

/** Quem tem o código controla a partida, então ele é longo e aleatório. */
export function createRoom(game: string): RemoteRoom {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const room = { code: [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(''), game }
  tabStorage().setJson(STORAGE_KEYS.remoteRoom, room)
  return room
}

export function loadRoom(): RemoteRoom | null {
  const room = tabStorage().getJson<Partial<RemoteRoom> | null>(STORAGE_KEYS.remoteRoom, null)
  return typeof room?.code === 'string' && ROOM.test(room.code) && typeof room.game === 'string'
    ? { code: room.code, game: room.game }
    : null
}

export const forgetRoom = () => tabStorage().remove(STORAGE_KEYS.remoteRoom)

/**
 * Uma aba por vez atende cada sala. Duplicar a aba copia o código, e sem isto as
 * duas pontuariam o mesmo toque. A segunda fica na fila até a primeira fechar.
 */
export function holdRoom(code: string, onHeld: () => void): () => void {
  if (!('locks' in navigator)) {
    onHeld()
    return () => undefined
  }
  const leaving = new AbortController()
  let release = () => {}
  navigator.locks.request(`trivia-remote-${code}`, { signal: leaving.signal }, () => {
    if (leaving.signal.aborted) return undefined
    onHeld()
    return new Promise<void>((resolve) => { release = resolve })
  }).catch(() => undefined)
  return () => {
    leaving.abort()
    release()
  }
}

/** No `#`, o código não vai para o servidor do site nem para registros de acesso. */
export function remoteUrl(room: string): string {
  const base = (readViteEnv('BASE_URL') ?? '/').replace(/\/?$/, '/')
  return `${window.location.origin}${base}remote#${room}`
}

/** Aceita o link inteiro, lido no QR ou colado, e devolve só o código. */
export function roomFromText(text: string): string | null {
  return roomFromHash(text.trim().replace(/^[^#]*(?=#)/, ''))
}

export function loadLastRoom(): string | null {
  const room = storageService.get(STORAGE_KEYS.lastRemoteRoom)
  return room && ROOM.test(room) ? room : null
}

export const rememberLastRoom = (room: string) => storageService.set(STORAGE_KEYS.lastRemoteRoom, room)

export const forgetLastRoom = (room: string) => {
  if (loadLastRoom() === room) storageService.remove(STORAGE_KEYS.lastRemoteRoom)
}

export function roomFromHash(hash: string): string | null {
  const room = hash.replace(/^#/, '')
  return ROOM.test(room) ? room : null
}
