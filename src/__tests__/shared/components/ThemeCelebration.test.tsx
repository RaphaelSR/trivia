import { render } from '@testing-library/react'
import { ThemeCelebration } from '@/shared/components/ThemeCelebration'
import { emitThemeMoment } from '@/shared/theme/theme-moments'

describe('ThemeCelebration', () => {
  let reduced = false
  const frame = jest.fn(() => 1)

  beforeEach(() => {
    reduced = false
    frame.mockClear()
    window.matchMedia = jest.fn(() => ({ get matches() { return reduced } })) as unknown as typeof window.matchMedia
    window.requestAnimationFrame = frame
    window.cancelAnimationFrame = jest.fn()
  })

  it('só desenha quando há o que comemorar', () => {
    render(<ThemeCelebration theme="brazil" />)
    expect(frame).not.toHaveBeenCalled()
    emitThemeMoment('wrong')
    expect(frame).not.toHaveBeenCalled()
    emitThemeMoment('correct')
    expect(frame).toHaveBeenCalledTimes(1)
  })

  it('fica quieta com movimento reduzido e depois de sair da tela', () => {
    const { unmount } = render(<ThemeCelebration theme="brazil" />)
    reduced = true
    emitThemeMoment('game-end')
    reduced = false
    unmount()
    emitThemeMoment('correct')
    expect(frame).not.toHaveBeenCalled()
  })
})
