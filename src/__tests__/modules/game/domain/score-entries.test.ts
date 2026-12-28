import { buildScoreEntries } from '@/modules/game/domain/score-entries'
import { resetSession, type SessionResetOptions } from '@/modules/game/domain/session-reset'
import { syncTurnSequenceWithBoard } from '@/modules/game/domain/session'
import { getNextTurnState } from '@/modules/game/domain/turn-order'
import type { GameEvent, TriviaSession } from '@/modules/trivia/types'
import { createEmptySession } from '@/modules/trivia/utils/createEmptySession'

const AT = '2026-05-07T20:00:00.000Z'
const tile = (id: string, answered = false) => ({
  id, film: 'Matrix', points: 10, question: 'Q', answer: 'A',
  state: answered ? 'answered' as const : 'available' as const,
})
const award = (overrides: Partial<GameEvent>): GameEvent => ({
  id: 'e', type: 'trivia-award', source: 'trivia', timestamp: AT, tileId: 'q1', pointsAwarded: 5, teamId: 'b', ...overrides,
})

function makeSession(overrides: Partial<TriviaSession> = {}): TriviaSession {
  return {
    ...createEmptySession(),
    id: 's1',
    teams: [
      { id: 'a', name: 'A', color: '#111', order: 0, members: ['ana', 'bia'], score: 0 },
      { id: 'b', name: 'B', color: '#222', order: 1, members: ['caio'], score: 5 },
      { id: 'c', name: 'C', color: '#333', order: 2, members: ['duda'], score: 5 },
    ],
    participants: [
      { id: 'ana', name: 'Ana', role: 'player', teamId: 'a' },
      { id: 'bia', name: 'Bia', role: 'player', teamId: 'a' },
      { id: 'caio', name: 'Caio', role: 'player', teamId: 'b' },
      { id: 'duda', name: 'Duda', role: 'player', teamId: 'c' },
    ],
    board: [{
      id: 'f1', filmId: 'f1', film: 'Matrix',
      tiles: [
        { ...tile('q1', true), answeredBy: { teamId: 'c', participantId: 'ana', pointsAwarded: 5, timestamp: AT } },
        tile('q2'), tile('q3'), tile('q4'),
      ],
    }],
    turnSequence: ['ana', 'caio', 'duda', 'bia'],
    activeTurnIndex: 1,
    activeParticipantId: 'caio',
    activeTeamId: 'b',
    eventLog: [award({ id: 'e1', teamId: 'b', participantId: 'ana' }), award({ id: 'e2', teamId: 'c', participantId: 'ana' })],
    ...overrides,
  }
}

describe('quem recebe os pontos', () => {
  it('erro pontua cada um dos outros times e nunca quem errou, mesmo em partida antiga', () => {
    const entries = buildScoreEntries(makeSession())
    expect(entries.map(({ teamId, participantId, actorId, points }) => [teamId, participantId, actorId, points]))
      .toEqual([['b', null, 'ana', 5], ['c', null, 'ana', 5]])
  })

  it('usa answeredBy quando a partida não tem registro de jogadas', () => {
    const session = makeSession({ eventLog: undefined })
    session.board[0].tiles[0].answeredBy = { teamId: 'a', participantId: 'ana', pointsAwarded: 10, timestamp: AT }
    expect(buildScoreEntries(session)).toMatchObject([{ teamId: 'a', participantId: 'ana', points: 10 }])
  })

  it('não mistura jogadas de cartas antigas que tinham o mesmo ID', () => {
    const session = makeSession()
    session.eventLog!.push(award({ id: 'outra', teamId: 'a', timestamp: '2026-05-07T20:09:00.000Z' }))
    expect(buildScoreEntries(session).map(({ id }) => id)).toEqual(['e1', 'e2'])
  })

  it('mímica para todos credita à pessoa só a parte do time dela', () => {
    const score = { participantId: 'ana', pointsAwarded: 4, timestamp: AT, turnNumber: 1, roundNumber: 1, mode: 'everyone' as const }
    const entries = buildScoreEntries(makeSession({
      board: [],
      mimicaScores: [{ ...score, id: 'm1', teamId: 'a' }, { ...score, id: 'm2', teamId: 'b' }],
    }))
    expect(entries.map(({ participantId }) => participantId)).toEqual(['ana', null])
  })
})

describe('editar cartas com o jogo em andamento', () => {
  const withTiles = (session: TriviaSession, ids: string[]) => [{
    ...session.board[0],
    tiles: [session.board[0].tiles[0], ...ids.map((id) => tile(id))],
  }]

  it.each([
    ['adicionar', ['q2', 'q3', 'q4', 'q5', 'q6']],
    ['remover', ['q2']],
  ])('%s mantém quem jogou e quem está jogando', (_label, ids) => {
    const session = makeSession()
    const next = syncTurnSequenceWithBoard(session, withTiles(session, ids))
    expect(next.turnSequence).toHaveLength(ids.length + 1)
    expect(next.turnSequence.slice(0, 2)).toEqual(['ana', 'caio'])
    expect(next).toMatchObject({ activeTurnIndex: 1, activeParticipantId: 'caio', activeTeamId: 'b' })
    expect(getNextTurnState(next).activeTeamId).not.toBe('b')
  })
})

describe('reset', () => {
  const none: SessionResetOptions = { cards: false, points: false, questions: false, films: false, teams: false, participants: false }

  it('zerar pontos limpa placar, mímica e registro de jogadas juntos', () => {
    const session = makeSession({
      mimicaScores: [{ id: 'm', participantId: 'ana', teamId: 'a', pointsAwarded: 9, timestamp: AT, turnNumber: 1, roundNumber: 1, mode: 'full-current' }],
    })
    const next = resetSession(session, { ...none, points: true })
    expect(next.teams.map(({ score }) => score)).toEqual([0, 0, 0])
    expect(buildScoreEntries(next)).toEqual([])
    expect(next.eventLog).toEqual([])
    expect(next.board[0].tiles.map(({ state }) => state)).toEqual(session.board[0].tiles.map(({ state }) => state))
    expect(next.activeParticipantId).toBe('caio')
  })

  it('jogar de novo reabre as cartas e recomeça a ordem com as mesmas perguntas', () => {
    const session = makeSession()
    const next = resetSession(session, { ...none, cards: true })
    const content = (item: typeof session) => item.board[0].tiles.map(({ id, question, answer }) => ({ id, question, answer }))
    expect(next.board[0].tiles.every(({ state, answeredBy }) => state === 'available' && !answeredBy)).toBe(true)
    expect(content(next)).toEqual(content(session))
    expect(next.teams.map(({ score }) => score)).toEqual([0, 0, 0])
    expect(next).toMatchObject({ eventLog: [], activeTurnIndex: 0 })
    expect(next.turnSequence).toHaveLength(4)
  })

  it('remover times não deixa participante nem turno sobrando', () => {
    const next = resetSession(makeSession(), { ...none, teams: true })
    expect(next).toMatchObject({ teams: [], participants: [], turnSequence: [], activeParticipantId: null })
    expect(next.board[0].tiles).toHaveLength(4)
  })

  it('remover perguntas mantém times, placar e colunas', () => {
    const next = resetSession(makeSession(), { ...none, questions: true })
    expect(next.board).toEqual([{ id: 'f1', filmId: 'f1', film: 'Matrix', tiles: [] }])
    expect(next.teams.map(({ score }) => score)).toEqual([0, 5, 5])
  })

  it('sem opções não altera nada', () => {
    const session = makeSession()
    expect(resetSession(session, none)).toBe(session)
  })
})
