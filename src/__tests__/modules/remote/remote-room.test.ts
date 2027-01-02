import { forgetLastRoom, loadLastRoom, rememberLastRoom, roomFromText } from '@/modules/remote/infrastructure/remote-room'

const ROOM = 'a1b2c3d4e5'.repeat(4)

describe('código da partida', () => {
  beforeEach(() => localStorage.clear())

  it.each([
    [`https://trivia.exemplo/remote#${ROOM}`],
    [`  https://trivia.exemplo/remote#${ROOM}\n`],
    [ROOM],
  ])('aproveita só o código de %j', (text) => {
    expect(roomFromText(text)).toBe(ROOM)
  })

  it.each([
    [''],
    ['https://trivia.exemplo/remote'],
    [`https://trivia.exemplo/remote#${ROOM}00`],
    [`https://trivia.exemplo/remote#${ROOM.toUpperCase()}`],
    [`javascript:alert(1)#${ROOM.slice(1)}`],
    [`https://trivia.exemplo/remote?room=${ROOM}`],
  ])('recusa %j', (text) => {
    expect(roomFromText(text)).toBeNull()
  })

  it('guarda a última partida e só esquece a que terminou', () => {
    expect(loadLastRoom()).toBeNull()
    rememberLastRoom(ROOM)
    forgetLastRoom('f'.repeat(40))
    expect(loadLastRoom()).toBe(ROOM)
    forgetLastRoom(ROOM)
    expect(loadLastRoom()).toBeNull()
  })
})
