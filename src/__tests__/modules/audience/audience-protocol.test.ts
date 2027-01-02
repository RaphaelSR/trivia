import { readAudienceHostMessage, readAudienceMessage } from '@/modules/audience/domain/audience-protocol'
import { buildAudienceState } from '@/modules/audience/domain/audience-state'
import { createLocalSession } from '@/modules/trivia/utils/createLocalSession'

const session = createLocalSession({ teamCount: 2, membersPerTeam: 1, questionCount: 4 })
const [column] = session.board
const [tile] = column.tiles
const state = buildAudienceState({ theme: 'light', session, teams: session.teams, activeParticipant: session.participants[0], open: { tile, column } })

it('a turma recebe a pergunta da TV, sem a resposta, o placar ou o e-mail de ninguém', () => {
  const withSecrets = {
    ...session,
    participants: session.participants.map((person) => ({ ...person, email: 'segredo@exemplo.com' })),
    teams: session.teams.map((team) => ({ ...team, score: 987654 })),
  }
  const sent = JSON.stringify(buildAudienceState({ theme: 'light', session: withSecrets, teams: withSecrets.teams, activeParticipant: withSecrets.participants[0], open: { tile: { ...tile, answer: 'RESPOSTA SECRETA' }, column } }))
  expect(sent).toContain(JSON.stringify(tile.question))
  expect(sent).not.toMatch(/RESPOSTA SECRETA|segredo@|987654/)
  for (const other of session.board.flatMap(({ tiles }) => tiles)) expect(sent).not.toContain(`"answer":"${other.answer}`)
})

it('aceita só olá e avaliação de quem tem o código', () => {
  const rate = { from: 'audience', kind: 'rate', phone: 'p', participantId: null, tileId: 't', value: 'good' }
  expect(readAudienceMessage(rate)).toEqual(rate)
  expect(readAudienceMessage({ ...rate, points: 50 })).toEqual(rate)
  for (const wrong of [{ value: 'ótima' }, { tileId: '' }, { participantId: 3 }, { kind: 'score' }, { kind: 'command' }, { from: 'phone' }, { phone: 'x'.repeat(201) }]) {
    expect(readAudienceMessage({ ...rate, ...wrong })).toBeNull()
  }
})

it('recusa um retrato torto e sobrevive a um tema desconhecido', () => {
  const message = (change: object) => readAudienceHostMessage({ from: 'host', kind: 'state', state: { ...state, ...change } })
  expect(message({})).toMatchObject({ state })
  expect(message({ theme: 'tema-do-futuro' })).not.toBeNull()
  expect(message({ teams: null })).toBeNull()
  expect(message({ question: { tileId: 't' } })).toBeNull()
})
