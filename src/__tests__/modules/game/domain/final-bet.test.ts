import { applyFinalBet, betResult, maxBet, pickBetCard } from '@/modules/game/domain/final-bet'
import { buildScoreEntries } from '@/modules/game/domain/score-entries'
import { resetSession } from '@/modules/game/domain/session-reset'
import { undoLastMove } from '@/modules/game/domain/undo'
import { createLocalSession } from '@/modules/trivia/utils/createLocalSession'

const created = createLocalSession({ teamCount: 3, membersPerTeam: 1, questionCount: 9 })
const scores = [30, 12, 0]
const base = { ...created, teams: created.teams.map((team, index) => ({ ...team, score: scores[index] })) }
const [a, b, c] = base.teams.map(({ id }) => id)
const [card] = base.board[0].tiles
const SPOKEN = { film: 'Aposta final', question: 'Pergunta feita em voz alta', answer: 'Respondida de viva voz' }

it('cada time aposta até o que tem, e quem tem pouco ainda arrisca', () => {
  expect([30, 12, 4, 0].map(maxBet)).toEqual([30, 12, 10, 10])
  expect(betResult(30, { wager: 500, correct: true })).toBe(30)
  expect(betResult(30, { wager: 20, correct: false })).toBe(-20)
  expect(betResult(4, { wager: 10, correct: true })).toBe(10)
  expect(betResult(4, { wager: 10, correct: false })).toBe(-4)
  expect(Object.is(betResult(0, { wager: 10, correct: false }), 0)).toBe(true)
  expect(betResult(30, { wager: -5, correct: false })).toBe(0)
  expect(betResult(30, { wager: Number.NaN, correct: true })).toBe(0)
})

it('fecha a aposta em uma jogada: soma, tira, guarda no histórico e não mexe na vez', () => {
  const after = applyFinalBet(base, { card: { tileId: card.id }, bets: [
    { teamId: a, wager: 20, correct: false }, { teamId: b, wager: 12, correct: true }, { teamId: c, wager: 10, correct: false },
  ] })
  expect(after.teams.map(({ score }) => score)).toEqual([10, 24, 0])
  expect(after.activeParticipantId).toBe(base.activeParticipantId)
  expect(after.activeTurnIndex).toBe(base.activeTurnIndex)
  const played = after.board[0].tiles[0]
  expect(played).toMatchObject({ state: 'answered', answeredBy: { teamId: b, pointsAwarded: 12 } })
  expect(buildScoreEntries(after).map(({ teamId, points, participantId }) => ({ teamId, points, participantId }))).toEqual([
    { teamId: b, points: 12, participantId: null }, { teamId: a, points: -20, participantId: null },
  ])
  // Fechar duas vezes não conta em dobro.
  expect(applyFinalBet(after, { card: { tileId: card.id }, bets: [{ teamId: a, wager: 5, correct: true }] })).toBe(after)
  expect(undoLastMove(after, base)).toMatchObject({ teams: base.teams, board: base.board, eventLog: base.eventLog })
})

it('quando todos erram, a carta não vira ponto de ninguém', () => {
  const after = applyFinalBet(base, { card: { tileId: card.id }, bets: [{ teamId: a, wager: 5, correct: false }] })
  expect(after.board[0].tiles[0].answeredBy?.pointsAwarded).toBe(0)
  expect(buildScoreEntries(after).map(({ points }) => points)).toEqual([-5])
})

it('sem ponto ganho nem perdido, ainda é uma jogada que dá para desfazer', () => {
  const after = applyFinalBet(base, { card: { tileId: card.id }, bets: [{ teamId: c, wager: 10, correct: false }] })
  expect(after.eventLog?.at(-1)).toMatchObject({ type: 'trivia-void', tileId: card.id, pointsAwarded: 0 })
  expect(after.teams).toEqual(base.teams)
  expect(buildScoreEntries(after)).toEqual([])
})

it('a pergunta em voz alta entra no histórico e some ao desfazer ou jogar de novo', () => {
  const bet = { card: SPOKEN, bets: [{ teamId: a, wager: 30, correct: true }] }
  const once = applyFinalBet(base, bet)
  const twice = applyFinalBet(once, bet)
  expect(once.board).toHaveLength(base.board.length + 1)
  expect(twice.board).toHaveLength(base.board.length + 1)
  expect(twice.board.at(-1)?.tiles).toHaveLength(2)
  expect(twice.teams[0].score).toBe(90)
  expect(undoLastMove(twice, once).board).toEqual(once.board)
  expect(undoLastMove(once, base).board).toEqual(base.board)
  const again = resetSession(twice, { cards: true, points: true, questions: false, films: false, teams: false, participants: false })
  expect(again.board.map(({ id }) => id)).toEqual(base.board.map(({ id }) => id))
})

it('escolhe a carta mais valiosa que sobrou, com pergunta escrita', () => {
  const tile = (id: string, points: number, state: 'available' | 'answered' = 'available', question = 'x') => ({ ...card, id, points, state, question })
  expect(pickBetCard([tile('a', 5), tile('b', 20), tile('c', 50, 'answered'), tile('d', 40, 'available', ' ')])?.id).toBe('b')
  expect(pickBetCard([tile('a', 5, 'answered')])).toBeNull()
})
