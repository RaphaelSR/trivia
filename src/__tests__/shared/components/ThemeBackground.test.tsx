import '@testing-library/jest-dom'
import { render } from '@testing-library/react'
import { ThemeBackground } from '@/shared/components/ThemeBackground'
import { THEME_MODES } from '@/shared/constants/theme'

jest.mock('@/shared/components/LivingThemeCanvas', () => ({
  LivingThemeCanvas: ({ theme }: { theme: string }) => <canvas data-living-scene={theme} />,
}))

jest.mock('@/shared/components/ThemeAudioController', () => ({
  ThemeAudioController: ({ theme }: { theme: string }) => <span data-theme-audio={theme} />,
}))

describe('ThemeBackground', () => {
  beforeAll(() => {
    window.matchMedia = jest.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia
  })

  it.each(THEME_MODES)('mostra o cenário %s fora da interação', (theme) => {
    const { container, unmount } = render(<ThemeBackground theme={theme} />)
    const scene = container.querySelector(`[data-theme-scene="${theme}"]`)

    expect(scene).toHaveAttribute('aria-hidden', 'true')
    expect(scene).toHaveClass('pointer-events-none')
    expect(scene?.querySelector(`[data-living-scene="${theme}"]`)).toBeInTheDocument()

    const celebration = document.querySelector(`[data-theme-celebration="${theme}"]`)
    expect(celebration).toHaveAttribute('aria-hidden', 'true')
    expect(celebration).toHaveClass('pointer-events-none')
    unmount()
    expect(document.querySelector('[data-theme-celebration]')).not.toBeInTheDocument()
  })

  it('monta o controlador de áudio somente quando a tela pede', () => {
    const { container, rerender } = render(<ThemeBackground theme="light" />)
    expect(container.querySelector('[data-theme-audio]')).not.toBeInTheDocument()

    rerender(<ThemeBackground theme="light" audioEnabled />)
    expect(container.querySelector('[data-theme-audio="light"]')).toBeInTheDocument()
  })
})
