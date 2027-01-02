import { findUndoTarget, isEarlierState, undoLastMove } from '@/modules/game/domain/undo'
import type { GameEvent, TriviaSession } from '@/modules/trivia/types'

const event = (id: string): GameEvent => ({
  id, type: 'trivia-award', timestamp: '', source: 'trivia', pointsAwarded: 10, teamId: 't1',
})

const session = (overrides: Partial<TriviaSession> = {}): TriviaSession => ({
  id: 's',
  title: 'Noite',
  scheduledAt: '',
  theme: {} as TriviaSession['theme'],
  teams: [
    { id: 't1', name: 'A', color: '#000000', order: 0, members: ['p1'], score: 0 },
    { id: 't2', name: 'B', color: '#ffffff', order: 1, members: ['p2'], score: 0 },
  ],
  participants: [
    { id: 'p1', name: 'Ana', role: 'player', teamId: 't1' },
    { id: 'p2', name: 'Bia', role: 'player', teamId: 't2' },
  ],
  board: [{ id: 'c', filmId: 'c', film: 'Filme', tiles: [
    { id: 'q1', film: 'Filme', points: 10, state: 'available', question: 'Q1', answer: 'R1' },
  ] }],
  activeTeamId: 't1',
  activeParticipantId: 'p1',
  activeTurnIndex: 0,
  turnSequence: ['p1', 'p2'],
  eventLog: [],
  ...overrides,
})

const before = session()
const after = session({
  title: 'Noite de gala',
  teams: before.teams.map((team, index) => ({ ...team, name: `${team.name}!`, score: index === 0 ? 10 : 0 })),
  board: [{ ...before.board[0], tiles: [
    { ...before.board[0].tiles[0], question: 'Q1 corrigida', state: 'answered', answeredBy: { teamId: 't1', pointsAwarded: 10, timestamp: '' } },
    { id: 'q2', film: 'Filme', points: 20, state: 'available', question: 'Nova', answer: '' },
  ] }],
  activeTeamId: 't2',
  activeParticipantId: 'p2',
  activeTurnIndex: 1,
  turnSequence: ['p1', 'p2', 'p1'],
  eventLog: [event('e1')],
})

it('devolve pontos, carta e vez, e mantém o que foi editado depois', () => {
  const undone = undoLastMove(after, before)
  expect(undone.teams.map(({ name, score }) => [name, score])).toEqual([['A!', 0], ['B!', 0]])
  expect(undone.board[0].tiles[0]).toEqual({
    id: 'q1', film: 'Filme', points: 10, state: 'available', question: 'Q1 corrigida', answer: 'R1',
  })
  expect(undone.board[0].tiles).toHaveLength(2)
  expect(undone).toMatchObject({ title: 'Noite de gala', activeParticipantId: 'p1', activeTurnIndex: 0, eventLog: [] })
  expect(undone.turnSequence).toEqual(['p1', 'p2', 'p1'])
})

it('se o elenco mudou, a vez atual não é mexida', () => {
  const current = { ...after, participants: [...after.participants, { id: 'p3', name: 'Caio', role: 'player' as const, teamId: 't1' }] }
  expect(undoLastMove(current, before)).toMatchObject({ activeParticipantId: 'p2', activeTurnIndex: 1 })
})

it('escolhe o momento logo antes da última jogada e nunca refaz', () => {
  const second = session({ eventLog: [event('e1'), event('e2')] })
  const other = session({ eventLog: [event('x')] })
  expect(findUndoTarget(second, [before, other, second, after])).toBe(after)
  // Depois de desfazer, o estado desfeito guardado não pode voltar.
  expect(findUndoTarget(after, [second, before])).toBe(before)
  expect(findUndoTarget(before, [second, after, other])).toBeNull()
  expect(isEarlierState({ ...before, id: 'outra' }, after)).toBe(false)
})

it('com dois momentos de mesmo histórico, vale o mais recente', () => {
  const played = session({ eventLog: [event('e1')] })
  const old = session({ title: 'antes de zerar' })
  const recent = session({ title: 'depois de zerar' })
  expect(findUndoTarget(played, [recent, old])?.title).toBe('depois de zerar')
})
