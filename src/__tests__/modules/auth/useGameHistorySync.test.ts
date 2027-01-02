/**
 * Testes para useGameHistorySync
 *
 * Cenários cobertos:
 *  1. Salva exatamente 1 vez na transição para terminado (modo online, logado, supabase configurado)
 *  2. No-op para modo demo (nunca salva)
 *  3. Salva no modo offline quando logado (novo comportamento)
 *  4. No-op no modo offline quando deslogado
 *  5. No-op quando usuário não está logado
 *  6. Não salva duas vezes para a mesma sessão (proteção de duplo-salvamento)
 *  7. NÃO salva ao montar com sessão já terminada (anti-restore-duplo)
 */

// Mocks devem vir ANTES dos imports
jest.mock('@/modules/auth/services/normalized-history.service', () => ({
  saveNormalizedGame: jest.fn(),
}))

jest.mock('@/shared/services/supabase.client', () => ({
  isSupabaseConfigured: jest.fn().mockReturnValue(true),
}))

import { act, renderHook } from '@testing-library/react'
import { HISTORY_SAVE_DELAY_MS, useGameHistorySync } from '@/modules/auth/hooks/useGameHistorySync'
import { saveNormalizedGame } from '@/modules/auth/services/normalized-history.service'
import { listHistoryPending, markHistoryPending } from '@/modules/auth/services/pending-history.service'
import { applyFinalBet } from '@/modules/game/domain/final-bet'
import { holdHistory } from '@/modules/game/infrastructure/history-gate'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { isSupabaseConfigured } from '@/shared/services/supabase.client'
import type { TriviaSession } from '@/modules/trivia/types'
import type { User } from '@supabase/supabase-js'

const mockSaveNormalizedGame = saveNormalizedGame as jest.Mock
const mockIsSupabaseConfigured = isSupabaseConfigured as jest.Mock

// Helpers ----------------------------------------------------------------

function makeTile(state: 'available' | 'active' | 'answered') {
  return {
    id: `tile-${Math.random()}`,
    film: 'Film',
    points: 10,
    state,
    question: 'Q',
    answer: 'A',
  }
}

function makeSession(overrides?: Partial<TriviaSession>): TriviaSession {
  return {
    id: 'sess-1',
    title: 'Partida Teste',
    scheduledAt: new Date().toISOString(),
    theme: {
      id: 'default',
      name: 'Default',
      palette: { background: '#000', primary: '#fff', secondary: '#aaa', accent: '#bbb', surface: '#ccc' },
    },
    teams: [
      { id: 'team-a', name: 'Time A', color: '#f00', order: 0, members: ['Alice'], score: 100 },
      { id: 'team-b', name: 'Time B', color: '#00f', order: 1, members: ['Bob'], score: 80 },
    ],
    participants: [],
    board: [
      { id: 'col-1', filmId: 'f1', film: 'Film 1', tiles: [makeTile('answered')] },
    ],
    activeTeamId: 'team-a',
    activeParticipantId: null,
    activeTurnIndex: 0,
    turnSequence: [],
    ...overrides,
  }
}

const fakeUser = { id: 'user-1', email: 'a@b.com', user_metadata: {} } as unknown as User

// ------------------------------------------------------------------------

const wait = (ms = HISTORY_SAVE_DELAY_MS) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })

afterEach(() => jest.useRealTimers())

beforeEach(() => {
  jest.useFakeTimers()
  localStorage.clear()
  jest.clearAllMocks()
  mockIsSupabaseConfigured.mockReturnValue(true)
  mockSaveNormalizedGame.mockResolvedValue(null)
})

describe('useGameHistorySync — salva no fim do jogo (modo online, logado)', () => {
  it('chama saveNormalizedGame exatamente 1 vez na transição para terminado', async () => {
    const inProgressSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })
    const finishedSession = makeSession() // board tem 1 tile answered = terminado

    const { rerender } = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'online', user: fakeUser }),
      { initialProps: { session: inProgressSession } },
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()

    rerender({ session: finishedSession })
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
    await wait()

    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
    expect(mockSaveNormalizedGame).toHaveBeenCalledWith(
      finishedSession,
      expect.objectContaining({ source: 'live' }),
    )
  })

  it('espera a aposta final aberta e envia uma vez só, já com os pontos dela', async () => {
    const playing = makeSession({ board: [{ id: 'col-1', filmId: 'f1', film: 'Film 1', tiles: [makeTile('available')] }] })
    const finished = makeSession()
    const { rerender } = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'online', user: fakeUser }),
      { initialProps: { session: playing } },
    )
    rerender({ session: finished })
    const release = holdHistory()
    await wait(HISTORY_SAVE_DELAY_MS * 4)
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()

    const afterBet = applyFinalBet(finished, {
      card: { film: 'Aposta final', question: 'Q', answer: 'A' },
      bets: [{ teamId: 'team-b', wager: 80, correct: true }],
    })
    rerender({ session: afterBet })
    release()
    await wait(HISTORY_SAVE_DELAY_MS * 2)
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
    expect(mockSaveNormalizedGame.mock.calls[0][0].teams.map(({ score }: { score: number }) => score)).toEqual([100, 160])
  })

  it('NÃO salva ao montar com sessão já terminada (restauração/reload não duplica histórico)', () => {
    const finishedSession = makeSession()

    renderHook(() =>
      useGameHistorySync({
        session: finishedSession,
        gameMode: 'online',
        user: fakeUser,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })

  it('NÃO chama saveNormalizedGame quando o board ainda tem tiles disponíveis', () => {
    const notFinishedSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })

    renderHook(() =>
      useGameHistorySync({
        session: notFinishedSession,
        gameMode: 'online',
        user: fakeUser,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })

  it('não salva novamente se re-renderizar com a mesma sessão terminada (anti-duplo-salvamento)', async () => {
    mockSaveNormalizedGame.mockResolvedValue('game-1')
    const inProgressSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })
    const finishedSession = makeSession()

    const { rerender } = renderHook(
      (props: { session: TriviaSession }) =>
        useGameHistorySync({ session: props.session, gameMode: 'online', user: fakeUser }),
      { initialProps: { session: inProgressSession } },
    )

    rerender({ session: finishedSession })
    // Re-renders subsequentes com a mesma sessão terminada
    rerender({ session: { ...finishedSession } })
    rerender({ session: { ...finishedSession } })
    await wait()
    rerender({ session: { ...finishedSession } })
    await wait()

    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
  })
})

describe('useGameHistorySync — no-op para modo demo (nunca salva)', () => {
  it('não salva no modo demo mesmo logado', () => {
    const finishedSession = makeSession()

    renderHook(() =>
      useGameHistorySync({
        session: finishedSession,
        gameMode: 'demo',
        user: fakeUser,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })

  it('não salva no modo demo mesmo com sessão em transição', () => {
    const inProgressSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })
    const finishedSession = makeSession()

    const { rerender } = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'demo', user: fakeUser }),
      { initialProps: { session: inProgressSession } },
    )

    rerender({ session: finishedSession })

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })
})

describe('useGameHistorySync — salva no modo offline quando logado', () => {
  it('salva na transição para terminado no modo offline+logado', async () => {
    const inProgressSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })
    const finishedSession = makeSession()

    const { rerender } = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'offline', user: fakeUser }),
      { initialProps: { session: inProgressSession } },
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()

    rerender({ session: finishedSession })
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
    await wait()

    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
    expect(mockSaveNormalizedGame).toHaveBeenCalledWith(
      finishedSession,
      expect.objectContaining({ source: 'live' }),
    )
  })

  it('NÃO salva no modo offline quando deslogado', () => {
    const inProgressSession = makeSession({
      board: [
        {
          id: 'col-1',
          filmId: 'f1',
          film: 'Film 1',
          tiles: [makeTile('answered'), makeTile('available')],
        },
      ],
    })
    const finishedSession = makeSession()

    const { rerender } = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'offline', user: null }),
      { initialProps: { session: inProgressSession } },
    )

    rerender({ session: finishedSession })

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })

  it('NÃO salva ao montar com sessão offline já terminada (anti-duplo-save)', () => {
    const finishedSession = makeSession()

    renderHook(() =>
      useGameHistorySync({
        session: finishedSession,
        gameMode: 'offline',
        user: fakeUser,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })
})

describe('useGameHistorySync — no-op quando usuário não está logado', () => {
  it('não salva quando user é null', () => {
    const finishedSession = makeSession()

    renderHook(() =>
      useGameHistorySync({
        session: finishedSession,
        gameMode: 'online',
        user: null,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })
})

describe('useGameHistorySync — no-op quando supabase não está configurado', () => {
  it('não salva se isSupabaseConfigured retornar false', () => {
    mockIsSupabaseConfigured.mockReturnValue(false)
    const finishedSession = makeSession()

    renderHook(() =>
      useGameHistorySync({
        session: finishedSession,
        gameMode: 'online',
        user: fakeUser,
      }),
    )

    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })
})

describe('useGameHistorySync — falha antes de um reload', () => {
  async function finishGame(savedId: string | null) {
    mockSaveNormalizedGame.mockResolvedValue(savedId)
    const playing = makeSession({
      board: [{ id: 'col-1', filmId: 'f1', film: 'Film 1', tiles: [makeTile('available')] }],
    })
    const view = renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'offline', user: fakeUser }),
      { initialProps: { session: playing } },
    )
    await act(async () => view.rerender({ session: makeSession() }))
    await wait()
    view.unmount()
    mockSaveNormalizedGame.mockClear()
  }

  const reopen = async (user: User) => {
    renderHook(() => useGameHistorySync({ session: makeSession(), gameMode: 'offline', user }))
    await wait(0)
  }

  it('tenta de novo ao reabrir a partida e para depois de conseguir', async () => {
    await finishGame(null)
    mockSaveNormalizedGame.mockResolvedValue('game-1')
    await reopen(fakeUser)
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
    await reopen(fakeUser)
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
  })

  it('não envia a partida para outra conta', async () => {
    await finishGame(null)
    await reopen({ ...fakeUser, id: 'user-2' })
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })

  it('não reenvia o que já foi salvo', async () => {
    await finishGame('game-1')
    await reopen(fakeUser)
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()
  })
})

describe('useGameHistorySync — depois da última carta', () => {
  const playing = makeSession({
    board: [{ id: 'col-1', filmId: 'f1', film: 'Film 1', tiles: [makeTile('available')] }],
  })
  const mimica = { participantId: 'Alice' } as unknown as NonNullable<TriviaSession['mimicaScores']>[number]

  function play() {
    mockSaveNormalizedGame.mockResolvedValue('game-1')
    return renderHook(
      ({ session }) => useGameHistorySync({ session, gameMode: 'offline', user: fakeUser }),
      { initialProps: { session: playing } },
    )
  }

  it('desfazer a tempo não grava o placar errado', async () => {
    const { rerender } = play()
    rerender({ session: makeSession() })
    await wait(HISTORY_SAVE_DELAY_MS - 1)
    rerender({ session: playing })
    await wait()
    expect(mockSaveNormalizedGame).not.toHaveBeenCalled()

    const corrected = makeSession({ title: 'Corrigida' })
    rerender({ session: corrected })
    await wait()
    expect(mockSaveNormalizedGame.mock.calls.map(([session]) => session)).toEqual([corrected])
  })

  it('envia de novo com a mímica jogada depois do fim', async () => {
    const { rerender } = play()
    rerender({ session: makeSession() })
    await wait()
    const withMimica = makeSession({ mimicaScores: [mimica] })
    rerender({ session: withMimica })
    await wait()
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(2)
    expect(mockSaveNormalizedGame).toHaveBeenLastCalledWith(withMimica, expect.anything())
  })

  it('começar outra partida envia a anterior na hora', () => {
    const { rerender } = play()
    const first = makeSession()
    rerender({ session: first })
    rerender({ session: { ...playing, id: 'sess-2' } })
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
    expect(mockSaveNormalizedGame).toHaveBeenCalledWith(first, expect.anything())
  })

  it('sair do jogo envia na hora', () => {
    const { rerender, unmount } = play()
    rerender({ session: makeSession() })
    unmount()
    expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
  })
})

it('ao entrar, reenvia uma partida que falhou e já não está aberta', async () => {
  const failed = makeSession({ id: 'sess-falhou' })
  localStorage.setItem(STORAGE_KEYS.sessionById(failed.id), JSON.stringify({ metadata: { id: failed.id }, session: failed }))
  markHistoryPending(failed.id, fakeUser.id)
  mockSaveNormalizedGame.mockResolvedValue('game-1')

  renderHook(() => useGameHistorySync({ session: makeSession({ id: 'sess-nova', board: [] }), gameMode: 'offline', user: fakeUser }))
  await act(async () => {})

  expect(mockSaveNormalizedGame).toHaveBeenCalledTimes(1)
  expect(mockSaveNormalizedGame.mock.calls[0][0].id).toBe('sess-falhou')
  expect(listHistoryPending(fakeUser.id)).toEqual([])
})
