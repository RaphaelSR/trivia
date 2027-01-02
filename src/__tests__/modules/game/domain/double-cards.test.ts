import { getDoubleCards, isDoubleCard } from '@/modules/game/domain/double-cards'
import { applyFinalBet } from '@/modules/game/domain/final-bet'
import { resetSession } from '@/modules/game/domain/session-reset'
import { createLocalSession } from '@/modules/trivia/utils/createLocalSession'
import type { TriviaSession } from '@/modules/trivia/types'

const base = createLocalSession({ teamCount: 2, membersPerTeam: 1, questionCount: 15 })
const ids = base.board.flatMap(({ tiles }) => tiles.map(({ id }) => id))
const doubles = (session: TriviaSession) => ids.filter((id) => isDoubleCard(session, id))

it('sem a regra nenhuma carta vale o dobro', () => {
  expect(doubles(base)).toEqual([])
  expect([undefined, -1, 1.5, '3', null, 99].map((doubleCards) => getDoubleCards({ doubleCards: doubleCards as number }))).toEqual([0, 0, 0, 0, 0, 5])
})

it('escolhe a quantidade pedida, e recarregar não muda quais são', () => {
  const session = { ...base, doubleCards: 3 }
  expect(doubles(session)).toHaveLength(3)
  expect(doubles(JSON.parse(JSON.stringify(session)) as TriviaSession)).toEqual(doubles(session))
})

it('partidas diferentes escondem em cartas diferentes, espalhadas pelo quadro', () => {
  const hits = new Map<string, number>()
  for (let index = 0; index < 600; index += 1) {
    for (const id of doubles({ ...base, id: `partida-${index}`, doubleCards: 1 })) hits.set(id, (hits.get(id) ?? 0) + 1)
  }
  expect(hits.size).toBe(ids.length)
  // 600 sorteios em 15 cartas: 40 em média para cada.
  expect(Math.min(...hits.values())).toBeGreaterThan(15)
  expect(Math.max(...hits.values())).toBeLessThan(75)
})

it('uma aposta em voz alta no meio da partida não toma o lugar de uma carta em dobro', () => {
  for (let index = 0; index < 100; index += 1) {
    const session = { ...base, id: `partida-${index}`, doubleCards: 3 }
    const after = applyFinalBet(session, { card: { film: 'Aposta final', question: 'x', answer: 'y' }, bets: [] })
    expect(doubles(after)).toEqual(doubles(session))
  }
})

it('jogar de novo troca as cartas', () => {
  const options = { cards: true, points: true, questions: false, films: false, teams: false, participants: false }
  const session = { ...base, doubleCards: 2 }
  const seeds = new Set(Array.from({ length: 5 }, () => resetSession(session, options).doubleSeed))
  expect(seeds.size).toBe(5)
  expect(resetSession(base, options).doubleSeed).toBeUndefined()
})
