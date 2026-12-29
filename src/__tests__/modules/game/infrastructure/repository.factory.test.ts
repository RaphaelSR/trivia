import { STORAGE_KEYS } from '@/shared/constants/storage'
import { createSessionRepository } from '@/modules/game/infrastructure/repository.factory'
import { createEmptySession } from '@/modules/trivia/utils/createEmptySession'

describe('createSessionRepository', () => {
  beforeEach(() => localStorage.clear())

  it.each([
    ['offline', STORAGE_KEYS.activeSession],
    ['demo', STORAGE_KEYS.activeSession],
    ['online', STORAGE_KEYS.onlineActiveSession],
  ] as const)('%s lê e grava em %s', (mode, key) => {
    createSessionRepository(mode).saveSession({ ...createEmptySession(), id: 'x' }, mode)
    expect(localStorage.getItem(key)).toContain('"id":"x"')
    expect(createSessionRepository(mode).loadActiveSession()?.session.id).toBe('x')
  })
})
