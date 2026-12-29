/**
 * session-checkpoint.service
 *
 * Checkpoints LOCAIS por jogada: antes de cada ação significativa (carta
 * respondida, mímica, anulação), o estado anterior da sessão é guardado num
 * ring buffer no localStorage. É o que permite "voltar para antes daquela
 * pergunta" com precisão de uma jogada — complementa os snapshots na nuvem
 * (T4), que são periódicos e exigem login.
 *
 * Local-first por design: funciona offline e deslogado. A sessão ATIVA guarda
 * até MAX_CHECKPOINTS estados e a aberta antes dela, só os últimos: a quota do
 * localStorage é pequena.
 */

import { storageService } from '../../../shared/services/storage.service'
import { createId } from '../../../shared/utils/id'
import type { GameEvent, TriviaSession } from '../../trivia/types'

const KEY_PREFIX = 'trivia-checkpoints-'
// 30 estados ≈ um jogo inteiro de 27 perguntas + ações estruturais.
const MAX_CHECKPOINTS = 30
/** O que fica da partida anterior, para voltar a ela e ainda poder desfazer. */
const MAX_PREVIOUS_SESSION = 5

export interface SessionCheckpoint {
  id: string
  createdAt: string
  /** A jogada que veio DEPOIS deste estado (ex.: "Antes de responder Matrix (10 pts)"). */
  label: string
  session: TriviaSession
}

function storageKey(sessionId: string): string {
  return `${KEY_PREFIX}${sessionId}`
}

/** Um registro estragado vale como nenhum: não pode impedir a partida de abrir. */
function readCheckpoints(key: string): SessionCheckpoint[] {
  const saved = storageService.getJson<unknown>(key, [])
  return Array.isArray(saved) ? saved.filter((entry) => Array.isArray(entry?.session?.board)) : []
}

/** Checkpoints da sessão, mais recente primeiro. */
export function listCheckpoints(sessionId: string): SessionCheckpoint[] {
  return readCheckpoints(storageKey(sessionId))
}

/**
 * Guarda `sessionBefore` (o estado ANTES da jogada descrita em `label`).
 * Mantém no máximo MAX_CHECKPOINTS, mais recente primeiro, e encolhe os de
 * outras sessões. Devolve false se o navegador não tiver espaço.
 */
export function saveCheckpoint(sessionBefore: TriviaSession, label: string): boolean {
  const existing = listCheckpoints(sessionBefore.id)

  // Dedup: ações destrutivas criam checkpoint explícito E podem disparar o
  // detector automático com o MESMO estado — guardar duas fotos idênticas só
  // gasta buffer e confunde a lista.
  if (existing[0] && JSON.stringify(existing[0].session) === JSON.stringify(sessionBefore)) {
    return true
  }

  const entry: SessionCheckpoint = {
    id: createId('ckpt'),
    createdAt: new Date().toISOString(),
    label,
    session: sessionBefore,
  }
  const next = [entry, ...existing].slice(0, MAX_CHECKPOINTS)
  pruneOtherSessions(sessionBefore.id, 1)
  if (storageService.setJson(storageKey(sessionBefore.id), next)) return true
  // Sem espaço, a partida aberta vale mais que o retorno da anterior.
  pruneOtherSessions(sessionBefore.id, 0)
  return storageService.setJson(storageKey(sessionBefore.id), next)
}

export function clearCheckpoints(sessionId: string): void {
  storageService.remove(storageKey(sessionId))
}

/**
 * Apaga os pontos de retorno para a partida caber. Perder o caminho de volta é
 * melhor que perder as jogadas. Devolve false se não havia nada a liberar.
 */
export function releaseCheckpointSpace(): boolean {
  const keys = storageService.keys(KEY_PREFIX)
  keys.forEach((key) => storageService.remove(key))
  return keys.length > 0
}

/** Dos retornos de outras sessões, ficam os últimos das `keepOthers` mais recentes. */
function pruneOtherSessions(keepSessionId: string, keepOthers: number): void {
  const others = storageService.keys(KEY_PREFIX).filter((key) => key !== storageKey(keepSessionId))
  others
    .map((key) => {
      return { key, saved: readCheckpoints(key) }
    })
    .sort((a, b) => String(b.saved[0]?.createdAt ?? '').localeCompare(String(a.saved[0]?.createdAt ?? '')))
    .forEach(({ key, saved }, position) => {
      if (position >= keepOthers) storageService.remove(key)
      else if (saved.length > MAX_PREVIOUS_SESSION) storageService.setJson(key, saved.slice(0, MAX_PREVIOUS_SESSION))
    })
}

/**
 * Descreve a jogada que um novo evento do log representa, para rotular o
 * checkpoint do estado anterior a ela.
 */
export type CheckpointMoveDescriptor =
  | { type: 'score-adjustment' }
  | { type: 'mimica'; points: number }
  | { type: 'trivia-void'; film: string | null }
  | { type: 'trivia-answer'; film: string | null; points: number }

export function describeMove(event: GameEvent | undefined): CheckpointMoveDescriptor {
  if (!event) return { type: 'score-adjustment' }
  if (event.source === 'mimica') {
    return { type: 'mimica', points: event.pointsAwarded }
  }
  if (event.type === 'trivia-void') {
    return { type: 'trivia-void', film: event.film ?? null }
  }
  return { type: 'trivia-answer', film: event.film ?? null, points: event.pointsAwarded }
}
