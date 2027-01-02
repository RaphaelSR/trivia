import { addRating, findLastQuestion, gradeHost } from '@/modules/game/domain/question-ratings'
import { resetSession } from '@/modules/game/domain/session-reset'
import { createLocalSession } from '@/modules/trivia/utils/createLocalSession'
import type { RatingValue, TriviaSession } from '@/modules/trivia/types'

const base = createLocalSession({ teamCount: 2, membersPerTeam: 2, questionCount: 6 })
const tiles = base.board.flatMap((column) => column.tiles)
const rate = (session: TriviaSession, votes: Array<[number, string, RatingValue]>) =>
  votes.reduce((current, [tile, voter, value]) => addRating(current, { tileId: tiles[tile].id, voter, value }), session)

it('mudar de ideia troca a avaliação em vez de somar outra', () => {
  const session = rate(base, [[0, 'a', 'good'], [0, 'b', 'good'], [0, 'a', 'unclear']])
  expect(session.ratings).toHaveLength(2)
  expect(session.ratings).toContainEqual({ tileId: tiles[0].id, voter: 'a', value: 'unclear' })
})

it('a nota só aparece com avaliações suficientes', () => {
  expect(gradeHost(rate(base, [[0, 'a', 'good'], [0, 'b', 'good']]))).toEqual({ votes: 2, grade: null, favorite: null })
  expect(gradeHost(rate(base, [[0, 'a', 'good'], [0, 'b', 'good'], [1, 'a', 'hard']]))).toMatchObject({
    votes: 3, grade: 8.3, favorite: { question: tiles[0].question },
  })
})

it('empate não elege pergunta favorita, e pergunta apagada não conta', () => {
  const session = rate(base, [[0, 'a', 'good'], [0, 'b', 'good'], [1, 'a', 'good'], [1, 'b', 'good'], [2, 'a', 'unclear']])
  expect(gradeHost(session)).toMatchObject({ votes: 5, grade: 8, favorite: null })
  expect(gradeHost({ ...session, board: [] })).toEqual({ votes: 0, grade: null, favorite: null })
})

it('registro torto não derruba a nota', () => {
  const ratings = [null, 'x', { tileId: tiles[0].id, voter: 'a', value: 'ótima' }] as unknown as TriviaSession['ratings']
  expect(gradeHost({ ...base, ratings })).toEqual({ votes: 0, grade: null, favorite: null })
  expect(gradeHost({ ...base, ratings: 'nada' as unknown as TriviaSession['ratings'] }).votes).toBe(0)
})

it('jogar de novo apaga as avaliações', () => {
  const session = rate(base, [[0, 'a', 'good']])
  const options = { cards: true, points: true, questions: false, films: false, teams: false, participants: false }
  expect(resetSession(session, options).ratings).toEqual([])
})

it('a última pergunta lembra o time que respondeu, não o que ganhou os pontos', () => {
  const event = { id: 'e', timestamp: '', source: 'trivia' as const, pointsAwarded: 5, teamId: base.teams[1].id }
  const actorId = base.teams[0].members[0]
  const eventLog: TriviaSession['eventLog'] = [
    { ...event, type: 'trivia-award', tileId: tiles[0].id, actorId },
    { ...event, id: 'm', type: 'mimica-award', source: 'mimica' },
  ]
  expect(findLastQuestion({ eventLog, participants: base.participants })).toEqual({ tileId: tiles[0].id, answeringTeamId: base.teams[0].id })
  expect(findLastQuestion({ participants: base.participants })).toBeNull()
})
