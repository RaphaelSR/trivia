import { LocalSessionRepository } from '@/modules/game/infrastructure/local-session.repository'
import { storageService } from '@/shared/services/storage.service'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import type { TriviaSession } from '@/modules/trivia/types'
import { restorePersistedSession } from '@/modules/game/domain/session'

function makeSession(id: string): TriviaSession {
  return {
    id,
    title: `Sessão ${id}`,
    scheduledAt: new Date().toISOString(),
    theme: {
      id: 'default-dark',
      name: 'Tema Escuro',
      palette: { background: '#000', primary: '#111', secondary: '#222', accent: '#333', surface: '#444' },
    },
    teams: [],
    participants: [],
    board: [],
    activeTeamId: '',
    activeParticipantId: null,
    activeTurnIndex: 0,
    turnSequence: [],
    mimicaScores: [],
  }
}

describe('LocalSessionRepository', () => {
  const repository = new LocalSessionRepository()

  beforeEach(() => {
    localStorage.clear()
  })

  it('saves and restores active session', () => {
    const session: TriviaSession = {
      id: 'session-1',
      title: 'Sessao Teste',
      scheduledAt: new Date().toISOString(),
      theme: {
        id: 'default-dark',
        name: 'Tema Escuro',
        palette: {
          background: '#000',
          primary: '#111',
          secondary: '#222',
          accent: '#333',
          surface: '#444',
        },
      },
      teams: [],
      participants: [],
      board: [],
      activeTeamId: '',
      activeParticipantId: null,
      activeTurnIndex: 0,
      turnSequence: [],
      mimicaScores: [],
    }

    const saved = repository.saveSession(session, 'offline')
    expect(saved?.metadata.name).toBe('Sessao Teste')
    expect(repository.loadActiveSession()?.session.title).toBe('Sessao Teste')
    expect(repository.loadSessionHistory()).toHaveLength(1)
    expect(repository.loadSession('session-1')?.id).toBe('session-1')
  })

  it('mantem a partida original ao salvar uma copia como novo ciclo de vida', () => {
    const original = makeSession('session-original')
    original.title = 'Partida finalizada'
    repository.saveSession(original, 'offline', original.title)

    const copy = makeSession('session-copy')
    copy.title = 'Partida finalizada — cópia'
    repository.saveSession(copy, 'offline', copy.title, null)

    expect(repository.loadActiveSession()?.session.id).toBe('session-copy')
    expect(repository.loadSession('session-original')?.title).toBe('Partida finalizada')
    expect(repository.loadSessionHistory().map((entry) => entry.id)).toEqual([
      'session-copy',
      'session-original',
    ])
  })

  it('reativa uma partida anterior sem perder a atual nem alterar suas identidades', () => {
    const first = repository.saveSession(makeSession('session-first'), 'offline', 'Primeira')!
    repository.saveSession(makeSession('session-second'), 'offline', 'Segunda', null)

    expect(repository.saveCompleteSession(first)).toBe(true)

    expect(repository.loadActiveSession()?.session.id).toBe('session-first')
    expect(repository.loadSession('session-second')?.id).toBe('session-second')
    expect(repository.loadSessionHistory().map((entry) => entry.id)).toEqual([
      'session-first',
      'session-second',
    ])
  })

  it('substitui o registro ativo legado sem duplicar a partida no histórico', () => {
    const legacy = makeSession('empty-session')
    legacy.scheduledAt = '2026-07-16T10:00:00.000Z'
    const original = repository.saveSession(legacy, 'offline', legacy.title)
    const upgraded = restorePersistedSession(legacy, 'offline')

    const saved = repository.saveSession(upgraded, 'offline', upgraded.title, original)

    expect(saved?.session.id).toMatch(/^legacy-/)
    expect(saved?.metadata.createdAt).toBe(original?.metadata.createdAt)
    expect(repository.loadActiveSession()?.session.id).toBe(upgraded.id)
    expect(repository.loadSessionHistory().map((entry) => entry.id)).toEqual([upgraded.id])
    expect(repository.loadSession('empty-session')).toBeNull()
  })
})

describe('LocalSessionRepository — quota e órfãos', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('saveSession retorna null quando a escrita falha (quota cheia)', () => {
    const repo = new LocalSessionRepository()
    const spy = jest.spyOn(storageService, 'setJson').mockReturnValue(false)

    const result = repo.saveSession(makeSession('sess-quota'), 'offline', 'Nome')

    expect(result).toBeNull()
    spy.mockRestore()
  })

  it('não troca a sessão ativa quando a gravação do histórico falha', () => {
    const repo = new LocalSessionRepository()
    repo.saveSession(makeSession('sess-segura'), 'offline', 'Segura')
    const originalSetJson = storageService.setJson.bind(storageService)
    const spy = jest.spyOn(storageService, 'setJson').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.sessionHistory) return false
      return originalSetJson(key, value)
    })

    const result = repo.saveSession(makeSession('sess-incompleta'), 'offline', 'Incompleta', null)

    expect(result).toBeNull()
    expect(repo.loadActiveSession()?.session.id).toBe('sess-segura')
    spy.mockRestore()
  })

  it('sessões podadas do índice (MAX_SESSION_HISTORY) têm o arquivo removido', () => {
    const repo = new LocalSessionRepository()
    // enche o histórico até o limite
    for (let i = 0; i < 21; i++) {
      repo.saveSession(makeSession(`sess-${i}`), 'offline', `Sessão ${i}`)
    }

    const history = repo.loadSessionHistory()
    expect(history.length).toBeLessThanOrEqual(20)

    // a mais antiga (sess-0) saiu do índice E não deixou arquivo órfão
    const historyIds = history.map((h) => h.id)
    expect(historyIds).not.toContain('sess-0')
    expect(repo.loadSession('sess-0')).toBeNull()
  })
})

describe('LocalSessionRepository — preservação entre partidas', () => {
  const repository = new LocalSessionRepository()

  beforeEach(() => localStorage.clear())

  it('não passa a data de criação de uma partida para outra', () => {
    const first = { ...repository.saveSession(makeSession('a'), 'offline')! }
    first.metadata = { ...first.metadata, createdAt: '2025-01-01T00:00:00.000Z' }
    const second = repository.saveSession(makeSession('b'), 'offline', undefined, first)!
    expect(second.metadata.createdAt).not.toBe('2025-01-01T00:00:00.000Z')
    expect(repository.saveSession(first.session, 'offline', undefined, first)!.metadata.createdAt)
      .toBe('2025-01-01T00:00:00.000Z')
  })

  it('não apaga a partida de ID antigo ao salvar outra partida', () => {
    const legacy = repository.saveSession(makeSession('empty-session'), 'offline')!
    repository.saveSession(makeSession('nova'), 'offline', undefined, legacy)
    expect(repository.loadSession('empty-session')).not.toBeNull()
    expect(repository.loadSessionHistory().map(({ id }) => id)).toEqual(['nova', 'empty-session'])
  })

  it('guarda uma cópia do registro ilegível antes de seguir', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem(STORAGE_KEYS.activeSession, '{"metadata":')
    expect(repository.loadActiveSession()).toBeNull()
    repository.saveSession(makeSession('nova'), 'offline')
    expect(localStorage.getItem(STORAGE_KEYS.unreadableRecord(STORAGE_KEYS.activeSession))).toBe('{"metadata":')
    warn.mockRestore()
  })

  it('completa as listas que faltam numa partida gravada pela metade', () => {
    const session = { ...makeSession('meia'), board: undefined, turnSequence: undefined }
    const record = { metadata: { id: 'meia', name: 'Meia' }, session }
    localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(record))
    expect(repository.loadActiveSession()?.session).toMatchObject({ id: 'meia', board: [], turnSequence: [] })
  })
})
