import { act, renderHook } from '@testing-library/react'
import { useCardDraw } from '@/modules/control/hooks/useCardDraw'
import type { Pace } from '@/shared/theme/pace'

jest.mock('@/shared/services/audio.service', () => ({ playSound: jest.fn() }))

const cards = ['a', 'b', 'c', 'd']
const onLand = jest.fn()
const setup = (pace: Pace) => renderHook(() => useCardDraw(pace, onLand)).result

beforeEach(() => { jest.useFakeTimers(); onLand.mockClear() })
afterEach(() => jest.useRealTimers())

it('sem ritmo, abre na hora', () => {
  const draw = setup('off')
  act(() => draw.current.draw(cards))
  expect(onLand).toHaveBeenCalledTimes(1)
})

it.each(['soft', 'bold'] as const)('%s: acende cartas e abre a última acesa, uma vez só', (pace) => {
  const draw = setup(pace)
  act(() => draw.current.draw(cards))
  expect(onLand).not.toHaveBeenCalled()
  let lit = draw.current.litTileId
  for (let time = 0; time < 2500; time += 20) {
    act(() => { jest.advanceTimersByTime(20) })
    lit = draw.current.litTileId ?? lit
  }
  expect(onLand).toHaveBeenCalledTimes(1)
  expect(onLand).toHaveBeenCalledWith(lit)
  expect(draw.current.litTileId).toBeNull()
})

it('pedir de novo abre logo, e cancelar não abre nada', () => {
  const draw = setup('bold')
  act(() => draw.current.draw(cards))
  act(() => draw.current.draw(cards))
  expect(onLand).toHaveBeenCalledTimes(1)
  act(() => draw.current.draw(cards))
  act(() => draw.current.cancelDraw())
  act(() => { jest.advanceTimersByTime(5000) })
  expect(onLand).toHaveBeenCalledTimes(1)
})

it('relógios lentos, de janela em segundo plano, não prendem o sorteio', () => {
  const draw = setup('bold')
  const now = jest.spyOn(Date, 'now').mockReturnValue(0)
  act(() => draw.current.draw(cards))
  now.mockReturnValue(3000)
  act(() => { jest.advanceTimersByTime(100) })
  expect(onLand).toHaveBeenCalledTimes(1)
  now.mockRestore()
})
