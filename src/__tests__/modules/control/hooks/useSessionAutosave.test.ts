import { act, renderHook } from '@testing-library/react'
import { useSessionAutosave } from '@/modules/control/hooks/useSessionAutosave'
import { listCheckpoints } from '@/modules/game/infrastructure/session-checkpoint.service'
import type { TriviaSession } from '@/modules/trivia/types'
import { createEmptySession } from '@/modules/trivia/utils/createEmptySession'

const empty: TriviaSession = { ...createEmptySession(), id: 's1' }
const withFilm: TriviaSession = {
  ...empty,
  board: [{ id: 'f1', filmId: 'f1', film: 'Matrix', tiles: [
    { id: 'q1', film: 'Matrix', points: 10, state: 'available', question: 'Q', answer: 'A' },
  ] }],
}
const played: TriviaSession = {
  ...withFilm,
  board: [{ ...withFilm.board[0], tiles: [{ ...withFilm.board[0].tiles[0], state: 'answered' }] }],
}

function setup(session: TriviaSession, enabled = true) {
  const saveSession = jest.fn((value: TriviaSession) => ({ metadata: { id: value.id }, session: value }) as never)
  const view = renderHook(
    (props: { session: TriviaSession; enabled: boolean }) => (
      useSessionAutosave({ ...props, currentRecord: null, saveSession })
    ),
    { initialProps: { session, enabled } },
  )
  return { ...view, saveSession }
}

describe('useSessionAutosave', () => {
  beforeEach(() => {
    localStorage.clear()
    jest.useFakeTimers()
  })
  afterEach(() => jest.useRealTimers())

  it('salva filmes adicionados antes de existirem times', () => {
    const { saveSession } = setup(withFilm)
    act(() => { jest.advanceTimersByTime(1_000) })
    expect(saveSession).toHaveBeenCalledTimes(1)
  })

  it('não cria partida vazia nem salva antes da escolha', () => {
    const blank = setup(empty)
    const waiting = setup(withFilm, false)
    act(() => { jest.advanceTimersByTime(5_000) })
    window.dispatchEvent(new Event('pagehide'))
    waiting.unmount()
    expect(blank.saveSession).not.toHaveBeenCalled()
    expect(waiting.saveSession).not.toHaveBeenCalled()
  })

  it('grava ao fechar a página, sem esperar o intervalo', () => {
    const { saveSession } = setup(withFilm)
    window.dispatchEvent(new Event('pagehide'))
    expect(saveSession).toHaveBeenCalledWith(withFilm, withFilm.title)
  })

  it('grava ao sair da tela', () => {
    const { saveSession, unmount } = setup(withFilm)
    unmount()
    expect(saveSession).toHaveBeenCalledTimes(1)
  })

  it('jogada grava na hora e guarda o estado anterior', () => {
    const { saveSession, rerender } = setup(withFilm)
    rerender({ session: played, enabled: true })
    expect(saveSession).toHaveBeenCalledWith(played, played.title)
    expect(listCheckpoints('s1').map(({ session }) => session.board[0].tiles[0].state)).toEqual(['available'])
  })
})
