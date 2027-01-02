import { isRemoteCommand, readHostMessage, readPhoneMessage } from '@/modules/remote/domain/protocol'

describe('protocolo do controle pelo celular', () => {
  it.each([
    { type: 'draw' },
    { type: 'open', tileId: 'a' },
    { type: 'bonus', tileId: 'a', active: false },
    { type: 'score', tileId: 'a', distributions: [] },
    { type: 'score', tileId: 'a', distributions: [{ teamId: 't', points: 10 }] },
    { type: 'undo' },
    { type: 'mimica-score', mode: 'steal', targetTeamId: 't' },
    { type: 'mimica-score', mode: 'everyone', targetTeamId: undefined },
  ])('aceita $type', (command) => expect(isRemoteCommand(command)).toBe(true))

  it.each([
    null,
    'draw',
    { type: 'reset' },
    { type: 'open' },
    { type: 'bonus', tileId: 'a' },
    { type: 'score', tileId: 'a', distributions: [{ teamId: 't', points: -5 }] },
    { type: 'score', tileId: 'a', distributions: [{ teamId: 't', points: Infinity }] },
    { type: 'score', tileId: 'a', distributions: [{ teamId: 't', points: 1.5 }] },
    { type: 'score', tileId: 'a', distributions: 'tudo' },
    { type: 'timer', action: 'explode' },
    { type: 'mimica-points', points: 9999 },
    { type: 'mimica-score', mode: 'steal' },
    { type: 'mimica-score', mode: 'qualquer' },
  ])('recusa %j', (command) => expect(isRemoteCommand(command)).toBe(false))

  it('cada lado só lê o que vem do outro', () => {
    const ping = { from: 'phone', kind: 'ping', phone: 'p' }
    const ack = { from: 'host', kind: 'ack', id: 'c', accepted: true }
    expect(readPhoneMessage(ping)).toEqual(ping)
    expect(readHostMessage(ping)).toBeNull()
    expect(readHostMessage(ack)).toEqual(ack)
    expect(readPhoneMessage(ack)).toBeNull()
    expect(readPhoneMessage({ from: 'phone', kind: 'command', phone: 'p', id: 'c', seen: 'v', command: { type: 'reset' } })).toBeNull()
    expect(readPhoneMessage({ from: 'phone', kind: 'command', phone: 'p', id: 'c', command: { type: 'draw' } })).toBeNull()
    expect(readHostMessage({ from: 'host', kind: 'state', state: {} })).toBeNull()
  })

  const picture = {
    version: 'v1', screen: 'question', theme: 'light',
    teams: [{ id: 't', name: 'Time', color: '#123456' }],
    participants: [{ id: 'p', name: 'Ana', role: 'player', teamId: 't' }],
    activeParticipantId: 'p', activeTeamId: 't', nextParticipantId: null,
    board: [{ id: 'c', film: 'Duna', color: '#123456', tiles: [{ id: 'a', points: 10, state: 'active' }] }],
    drawing: false, moves: 1, plays: 0,
    question: { tileId: 'a', text: '', answer: '', answerVisible: false },
    timer: { seconds: 30, running: true },
    mimica: null,
  }
  const read = (state: unknown) => readHostMessage({ from: 'host', kind: 'state', state })

  it('aceita um retrato inteiro, mesmo com um tema que este celular não conhece', () => {
    expect(read(picture)).toMatchObject({ state: picture })
    expect(read({ ...picture, theme: 'tema-do-futuro' })).not.toBeNull()
    expect(read({ ...picture, question: { ...picture.question, bonus: { points: 5, active: true } } })).not.toBeNull()
  })

  it.each([
    ['sem versão', { version: undefined }],
    ['com tela inventada', { screen: 'outra' }],
    ['com filme sem cartas', { board: [{ id: 'c', film: 'Duna', color: '#123456' }] }],
    ['com carta sem situação', { board: [{ id: 'c', film: 'Duna', color: '#123456', tiles: [{ id: 'a', points: 10 }] }] }],
    ['com time que não é time', { teams: ['t'] }],
    ['com pessoa sem nome', { participants: [{ id: 'p' }] }],
    ['com relógio quebrado', { timer: { seconds: 'dez', running: true } }],
    ['com bônus torto', { question: { ...picture.question, bonus: { points: 'dez', active: true } } }],
    ['com pergunta pela metade', { question: { tileId: 'a' } }],
    ['com mímica pela metade', { mimica: { points: 10 } }],
  ])('recusa um retrato %s', (_, change) => {
    expect(read({ ...picture, ...change })).toBeNull()
  })
})
