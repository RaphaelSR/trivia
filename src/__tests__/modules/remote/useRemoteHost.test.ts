import { act, renderHook } from '@testing-library/react'
import { PHONE_GONE_MS, useRemoteHost, type RemotePicture } from '@/modules/remote/hooks/useRemoteHost'
import { openRemoteLink } from '@/modules/remote/infrastructure/remote-link'

jest.mock('@/modules/remote/infrastructure/remote-link', () => ({ openRemoteLink: jest.fn() }))
jest.mock('@/modules/remote/infrastructure/remote-room', () => ({
  loadRoom: () => ({ code: 'sala', game: 'partida' }),
  createRoom: (game: string) => ({ code: 'nova', game }),
  holdRoom: (_code: string, onHeld: () => void) => { onHeld(); return () => undefined },
  forgetRoom: jest.fn(),
}))

const send = jest.fn(() => true)
const close = jest.fn()
let receive: (message: unknown) => void
let ready: () => void
let moves = 0
let timer: RemotePicture['timer'] = null
const execute = jest.fn((): boolean => { moves += 1; return true })
const onPhoneJoined = jest.fn()
const sent = (kind: string) => (send.mock.calls as unknown as Array<[{ kind: string; accepted?: boolean; state?: { version: string } }]>)
  .map(([message]) => message).filter((message) => message.kind === kind)
const version = () => sent('state').at(-1)!.state!.version
const command = (id: string, seen = version(), phone = 'p1') => ({ from: 'phone', kind: 'command', phone, id, seen, command: { type: 'draw' } })

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  moves = 0
  timer = null
  ;(openRemoteLink as jest.Mock).mockImplementation((_room, handlers) => {
    receive = handlers.onMessage
    ready = handlers.onReady
    return { send, close }
  })
})
afterEach(() => jest.useRealTimers())

const setup = () => {
  const view = renderHook(({ game }: { game: string | null }) => useRemoteHost({
    game,
    buildState: () => ({ moves, timer }) as RemotePicture,
    execute,
    onPhoneJoined,
  }), { initialProps: { game: 'partida' as string | null } })
  act(() => ready())
  return view
}

it('executa uma vez só o pedido repetido, e responde a cada repetição', () => {
  setup()
  const repeated = command('c1')
  act(() => { receive(repeated); receive(repeated) })
  expect(execute).toHaveBeenCalledTimes(1)
  expect(sent('ack')).toHaveLength(2)
})

it('ignora mensagens que não são de um celular', () => {
  const { result } = setup()
  act(() => { receive({ from: 'phone', kind: 'command', phone: 'p1', id: 'x', seen: 'v', command: { type: 'apagar' } }); receive('oi') })
  expect(execute).not.toHaveBeenCalled()
  expect(result.current.phones).toBe(0)
})

it('conta quem está ligado, avisa a entrada uma vez e percebe quem sumiu', () => {
  const { result } = setup()
  const ping = { from: 'phone', kind: 'ping', phone: 'p1' }
  act(() => { receive(ping); receive(ping) })
  expect(result.current.phones).toBe(1)
  expect(onPhoneJoined).toHaveBeenCalledTimes(1)
  act(() => { jest.advanceTimersByTime(PHONE_GONE_MS + 3000) })
  expect(result.current.phones).toBe(0)
})

it('só reenvia o retrato quando algo muda', () => {
  const { rerender } = setup()
  const before = sent('state').length
  rerender({ game: 'partida' })
  expect(sent('state')).toHaveLength(before)
  moves = 5
  rerender({ game: 'partida' })
  expect(sent('state')).toHaveLength(before + 1)
})

it('desligar avisa o celular e fecha o canal', () => {
  const { result } = setup()
  act(() => result.current.stop())
  expect(sent('bye')).toHaveLength(1)
  expect(close).toHaveBeenCalled()
  expect(result.current.room).toBeNull()
})

it('o pedido de quem via uma tela antiga é recusado, mesmo que o número de jogadas seja igual', () => {
  const { rerender } = setup()
  const old = command('velho')
  moves = 1
  rerender({ game: 'partida' })
  moves = 0
  rerender({ game: 'partida' })
  act(() => receive(old))
  expect(execute).not.toHaveBeenCalled()
  expect(sent('ack').at(-1)).toMatchObject({ accepted: false })
  act(() => receive(command('novo')))
  expect(sent('ack').at(-1)).toMatchObject({ accepted: true })
})

it('abrir outra partida desliga quem controlava a anterior', () => {
  const { result, rerender } = setup()
  rerender({ game: 'outra' })
  expect(sent('bye')).toHaveLength(1)
  expect(close).toHaveBeenCalled()
  expect(result.current.room).toBeNull()
})

it('enquanto não se sabe qual partida abrir, guarda a sala sem atender', () => {
  const { result, rerender } = setup()
  rerender({ game: null })
  expect(sent('bye')).toHaveLength(0)
  expect(result.current.room).toBeNull()
  rerender({ game: 'partida' })
  expect(result.current.room).toBe('sala')
})

it('o tempo acabar não recusa o toque dado no mesmo instante', () => {
  timer = { seconds: 1, running: true }
  const { rerender } = setup()
  const tap = command('no limite')
  timer = { seconds: 0, running: false }
  rerender({ game: 'partida' })
  act(() => receive(tap))
  expect(sent('ack').at(-1)).toMatchObject({ accepted: true })
})
