import { MAX_SESSION_HISTORY } from '../../../shared/constants/game'
import { STORAGE_KEYS } from '../../../shared/constants/storage'
import { storageService } from '../../../shared/services/storage.service'
import type { GameMode } from '../../../shared/types/game'
import type { TriviaSession } from '../../trivia/types'
import type { SessionHistoryMetadata, SessionRecord, SessionRepository } from './session.repository'
import { i18n } from '@/shared/i18n'
import { isLegacyCompleteSessionId, upgradeLegacyCompleteSessionId } from '../domain/session-id'
import { repairSessionShape } from '../domain/session-repair'
import { hasMeaningfulSessionData } from '../domain/session-start'
import { releaseCheckpointSpace } from './session-checkpoint.service'

export type SessionStorageKeys = {
  active: string
  history: string
  byId: (sessionId: string) => string
}

/**
 * Os dois conjuntos de chaves existem em navegadores de jogadores e precisam
 * continuar legíveis, mesmo que as telas não distingam mais os modos.
 */
export const OFFLINE_SESSION_KEYS: SessionStorageKeys = {
  active: STORAGE_KEYS.activeSession,
  history: STORAGE_KEYS.sessionHistory,
  byId: STORAGE_KEYS.sessionById,
}

export const ONLINE_CACHE_SESSION_KEYS: SessionStorageKeys = {
  active: STORAGE_KEYS.onlineActiveSession,
  history: STORAGE_KEYS.onlineSessionHistory,
  byId: STORAGE_KEYS.onlineSessionById,
}

function calculateSessionDuration(createdAt: string): number {
  return Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60))
}

/** `next` é a mesma partida que estava gravada com o ID fixo antigo? */
function isLegacyUpgrade(current: SessionRecord | null | undefined, sessionId: string, mode: GameMode): boolean {
  if (!current || !isLegacyCompleteSessionId(current.metadata.id) || current.metadata.id === sessionId) return false
  const legacySession = { ...current.session, id: current.metadata.id }
  return upgradeLegacyCompleteSessionId(legacySession, mode).id === sessionId
}

export class LocalSessionRepository implements SessionRepository {
  private readonly keys: SessionStorageKeys
  private readonly label: string

  constructor(keys: SessionStorageKeys = OFFLINE_SESSION_KEYS, label = 'local') {
    this.keys = keys
    this.label = label
  }

  loadActiveSession(): SessionRecord | null {
    return this.readRecord(this.keys.active)
  }

  loadSessionHistory(): SessionHistoryMetadata[] {
    const history = storageService.getJson<unknown>(this.keys.history, [])
    return Array.isArray(history) ? history.filter((item) => typeof item?.id === 'string') : []
  }

  saveSession(
    session: TriviaSession,
    mode: GameMode,
    sessionName?: string,
    current?: SessionRecord | null,
  ): SessionRecord | null {
    const now = new Date().toISOString()
    const sessionId = session.id || `session-${Date.now()}`
    const name = sessionName || session.title || i18n.t('game:sessionCreation.repositoryFallback', {
      date: new Date().toLocaleDateString(i18n.resolvedLanguage ?? i18n.language),
    })
    const upgradesLegacy = isLegacyUpgrade(current, sessionId, mode)
    // Só herda a data de criação da MESMA partida, nunca da que estava aberta.
    const previous = current && (current.metadata.id === sessionId || upgradesLegacy)
      ? current
      : this.readRecord(this.keys.byId(sessionId))
    const createdAt = previous?.metadata.createdAt || now

    const sessionData: SessionRecord = {
      metadata: {
        id: sessionId,
        name,
        createdAt,
        lastModified: now,
        isActive: true,
        mode,
        duration: calculateSessionDuration(createdAt),
        isSaved: true,
      },
      session: { ...session, id: sessionId, title: name },
    }

    const replacedId = upgradesLegacy ? current!.metadata.id : null
    return this.commit(sessionData, replacedId) ? sessionData : null
  }

  loadSession(sessionId: string): TriviaSession | null {
    return this.readRecord(this.keys.byId(sessionId))?.session ?? null
  }

  deleteSession(sessionId: string): void {
    const nextHistory = this.loadSessionHistory().filter((item) => item.id !== sessionId)
    storageService.setJson(this.keys.history, nextHistory)
    storageService.remove(this.keys.byId(sessionId))

    if (this.loadActiveSession()?.metadata.id === sessionId) this.clearActiveSession()
  }

  clearActiveSession(): void {
    storageService.remove(this.keys.active)
  }

  saveCompleteSession(sessionData: SessionRecord): boolean {
    return this.commit({
      ...sessionData,
      metadata: { ...sessionData.metadata, isActive: true, isSaved: true },
    })
  }

  getBackendLabel(): string {
    return this.label
  }

  /**
   * Quota do localStorage é finita: falha de escrita não pode passar em
   * silêncio. O ponteiro ativo é gravado por último e a poda só acontece depois
   * das três chaves, então uma tentativa incompleta não perde partida alguma.
   */
  private commit(record: SessionRecord, replacedId: string | null = null): boolean {
    const { id } = record.metadata
    const history = this.loadSessionHistory().filter((item) => item.id !== id && item.id !== replacedId)
    history.unshift(record.metadata)

    const kept = this.withinLimit(history, record)
    const write = () => storageService.setJson(this.keys.byId(id), record) &&
      storageService.setJson(this.keys.history, kept) &&
      storageService.setJson(this.keys.active, record)
    if (!write() && !(releaseCheckpointSpace() && write())) return false

    for (const pruned of history.filter((item) => !kept.includes(item))) {
      storageService.remove(this.keys.byId(pruned.id))
    }
    if (replacedId) storageService.remove(this.keys.byId(replacedId))
    return true
  }

  /**
   * O limite conta partidas com conteúdo. Um rascunho vazio nunca empurra uma
   * partida de verdade para fora: ele é o primeiro a sair.
   */
  private withinLimit(history: SessionHistoryMetadata[], record: SessionRecord): SessionHistoryMetadata[] {
    if (history.length <= MAX_SESSION_HISTORY) return history
    const isDraft = ({ id }: SessionHistoryMetadata) => {
      if (id === record.metadata.id) return !hasMeaningfulSessionData(record.session)
      const stored = storageService.getJson<SessionRecord | null>(this.keys.byId(id), null)
      return Boolean(stored?.session) && !hasMeaningfulSessionData(repairSessionShape(stored?.session))
    }
    const games = history.filter((item) => !isDraft(item)).slice(0, MAX_SESSION_HISTORY)
    return history.filter((item) => item.id === record.metadata.id || games.includes(item))
  }

  /**
   * Um registro ilegível é copiado para outra chave antes de o app seguir:
   * abrir o jogo nunca pode apagar o que talvez dê para recuperar.
   */
  private readRecord(key: string): SessionRecord | null {
    const raw = storageService.get(key)
    if (!raw) return null

    const record = storageService.getJson<SessionRecord | null>(key, null)
    const session = repairSessionShape(record?.session)
    if (!record || !session) {
      if (raw !== 'null') storageService.set(STORAGE_KEYS.unreadableRecord(key), raw)
      return null
    }

    // O conserto descarta o que não entende: o original fica guardado.
    if (session !== record.session) storageService.set(STORAGE_KEYS.unreadableRecord(key), raw)

    const metadata = record.metadata ?? {
      id: session.id,
      name: session.title,
      createdAt: session.scheduledAt,
      lastModified: session.scheduledAt,
      isActive: true,
      mode: 'offline',
      duration: 0,
      isSaved: true,
    }
    return record.metadata && session === record.session ? record : { metadata, session }
  }
}
