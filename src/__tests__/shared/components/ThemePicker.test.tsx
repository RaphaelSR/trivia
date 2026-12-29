import '@testing-library/jest-dom'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { ThemePicker } from '@/shared/components/ThemePicker'
import { THEME_MODES, THEME_OPTIONS } from '@/shared/constants/theme'

const themeButtons = (container: HTMLElement) => container.querySelectorAll('[data-theme-option]')

describe('ThemePicker', () => {
  it('mostra todo o catálogo e identifica o tema atual', () => {
    const { container } = render(<ThemePicker value="moonlit-liner" onChange={jest.fn()} />)

    expect(themeButtons(container)).toHaveLength(THEME_OPTIONS.length)
    expect(screen.getByRole('heading', { name: 'Países' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Transatlântico ao Luar/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Final 2026/i })).toHaveAttribute('aria-pressed', 'false')
  })

  it('filtra por tipo e volta a mostrar todos', () => {
    const { container } = render(<ThemePicker value="light" onChange={jest.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Países' }))
    expect(themeButtons(container)).toHaveLength(THEME_OPTIONS.filter(({ category }) => category === 'country').length)
    expect(screen.getByRole('button', { name: 'Argentina' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    expect(themeButtons(container)).toHaveLength(THEME_OPTIONS.length)
  })

  it('entrega o id escolhido', () => {
    const onChange = jest.fn()
    render(<ThemePicker value="light" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: /Grande Prêmio Neon/i }))
    expect(onChange).toHaveBeenCalledWith('neon-grand-prix')
  })

  // Uma miniatura só com o degradê do fundo, sem a cena, tem cerca de 1 kB.
  it.each(THEME_MODES)('%s tem miniatura com a cena', (theme) => {
    expect(statSync(join(process.cwd(), 'public/theme-previews', `${theme}.webp`)).size).toBeGreaterThan(1500)
  })
})
