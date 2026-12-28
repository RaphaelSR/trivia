import { canResumeWithoutAsking, needsSetup } from '@/modules/game/domain/session-start'
import type { GameEvent, TriviaSession } from '@/modules/trivia/types'

const event = (id: string): GameEvent => ({
  id, type: 'trivia-award', timestamp: '', source: 'trivia', pointsAwarded: 10, teamId: 'a',
})
const team = (id: string, members = ['x'], score = 0) => ({ id, name: id, color: '#000', order: 0, members, score })
const session = (overrides: Partial<TriviaSession> = {}): TriviaSession => ({
  id: 's', title: '', scheduledAt: '', theme: {} as TriviaSession['theme'],
  teams: [team('a'), team('b')], participants: [], turnSequence: [],
  board: [{ id: 'c', filmId: 'c', film: 'F', tiles: [{ id: 'q', film: 'F', points: 10, state: 'available', question: '', answer: '' }] }],
  activeTeamId: 'a', activeParticipantId: null, activeTurnIndex: 0, eventLog: [],
  ...overrides,
})

describe('needsSetup', () => {
  it('pede preparo só quando falta algo e ninguém jogou', () => {
    expect(needsSetup(session())).toBe(false)
    expect(needsSetup(session({ teams: [] }))).toBe(true)
    expect(needsSetup(session({ board: [] }))).toBe(true)
    expect(needsSetup(session({ teams: [team('a')] }))).toBe(true)
    expect(needsSetup(session({ teams: [team('a'), team('b', [])] }))).toBe(true)
  })

  it('não tira do quadro uma partida que já teve jogadas', () => {
    expect(needsSetup(session({ board: [], eventLog: [event('1')] }))).toBe(false)
    // Partidas antigas não têm registro de jogadas, só o placar.
    expect(needsSetup(session({ eventLog: undefined, teams: [team('a', ['x'], 10)] }))).toBe(false)
  })
})

describe('canResumeWithoutAsking', () => {
  const at = (events: string[], id = 's') => ({ session: session({ id, eventLog: events.map(event) }), updatedAt: '2026-01-01T00:00:00Z' })

  it('abre direto quando a conta não traz nada novo', () => {
    expect(canResumeWithoutAsking(at(['1']), null)).toBe(true)
    expect(canResumeWithoutAsking(at(['1']), at(['1']))).toBe(true)
    expect(canResumeWithoutAsking(at(['1', '2']), at(['1']))).toBe(true)
  })

  it('pergunta quando algo poderia ser perdido', () => {
    expect(canResumeWithoutAsking(null, at(['1']))).toBe(false)
    expect(canResumeWithoutAsking(at(['1']), at(['1', '2']))).toBe(false)
    expect(canResumeWithoutAsking(at(['1', '2']), at(['1', '3']))).toBe(false)
    expect(canResumeWithoutAsking(at(['1']), at(['1'], 'outra'))).toBe(false)
  })
})
