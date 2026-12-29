import { isGameFinished } from '../domain/board.utils'
import { hasMeaningfulSessionData, needsSetup } from '../domain/session-start'
import { createSessionRepository } from './repository.factory'
import type { SessionRecord } from './session.repository'

/**
 * Partidas que a tela inicial oferece para continuar: a ativa e, se ela ainda
 * nem começou, a última em andamento. Sem isso, tocar em "Nova partida" por
 * engano esconderia a partida da noite.
 */
export function findResumableSessions(): SessionRecord[] {
  const repository = createSessionRepository('offline')
  const active = repository.loadActiveSession()
  const current = active && hasMeaningfulSessionData(active.session) ? [active] : []
  if (current.length && !needsSetup(current[0].session)) return current

  for (const metadata of repository.loadSessionHistory()) {
    if (metadata.id === active?.metadata.id) continue
    const session = repository.loadSession(metadata.id)
    if (session && hasMeaningfulSessionData(session) && !needsSetup(session) && !isGameFinished(session.board)) {
      return [...current, { metadata, session }]
    }
  }
  return current
}
