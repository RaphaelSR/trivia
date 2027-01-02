import { act, renderHook } from '@testing-library/react'
import { useBoardEntrance } from '@/modules/control/hooks/useBoardEntrance'
import { skipPaceMotion, travelFrom } from '@/shared/theme/pace-motion'

describe('useBoardEntrance', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it('abre a cortina uma vez e termina sozinha', () => {
    const { result } = renderHook(() => useBoardEntrance('bold'))
    expect(result.current.entering).toBeNull()
    act(() => result.current.startEntrance())
    expect(result.current.entering).toBe('bold')
    act(() => jest.advanceTimersByTime(2000))
    expect(result.current.entering).toBeNull()
  })

  it('não faz nada no ritmo de antes', () => {
    const { result } = renderHook(() => useBoardEntrance('off'))
    act(() => result.current.startEntrance())
    expect(result.current.entering).toBeNull()
  })
})

describe('movimento do ritmo', () => {
  const animation = (name: string, endTime: number) => ({
    animationName: name,
    effect: { getComputedTiming: () => ({ endTime }) },
    finish: jest.fn(),
  })

  it('o pulo termina só o que é do ritmo e tem fim', () => {
    const [curtain, suspense, other] = [animation('pace-curtain', 500), animation('pace-suspense', Infinity), animation('theme-drift', 240)]
    document.getAnimations = () => [curtain, suspense, other] as unknown as Animation[]
    skipPaceMotion()
    expect(curtain.finish).toHaveBeenCalledTimes(1)
    expect(suspense.finish).not.toHaveBeenCalled()
    expect(other.finish).not.toHaveBeenCalled()
  })

  it('só viaja quando há de onde sair e o ritmo permite', () => {
    const element = document.createElement('p')
    element.animate = jest.fn()
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 50, height: 20 }) as DOMRect
    const from = { left: 80, top: 10, width: 30, height: 10 } as DOMRect
    expect(travelFrom(element, from, 'off')).toBe(false)
    expect(travelFrom(element, null, 'bold')).toBe(false)
    expect(element.animate).not.toHaveBeenCalled()
    expect(travelFrom(element, from, 'bold')).toBe(true)
    expect(element.animate).toHaveBeenCalledTimes(1)
  })
})
