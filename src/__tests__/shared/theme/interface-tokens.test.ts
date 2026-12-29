import { themeTokens } from '@/app/providers/themeTokens'
import { filmsMetadata } from '@/data/films'
import { THEME_MODES } from '@/shared/constants/theme'
import { contrast, mix, readableOn } from '@/shared/theme/color'
import { FILM_PALETTE, FILM_TINT, filmColor, interfaceTokens } from '@/shared/theme/interface-tokens'

/** O mesmo valor de `--card-solid` em theme-scenes.css. */
const CARD_OPACITY = 0.88

describe.each(THEME_MODES)('legibilidade do tema %s', (mode) => {
  const theme = themeTokens[mode]
  const ui = interfaceTokens(theme)
  const surfaces = [theme['--color-background'], theme['--color-surface'], ui['--color-raised']]

  it.each(['--color-text', '--color-muted', '--color-accent-ink', '--color-danger', '--color-success', '--color-warning'])(
    '%s se lê em todos os fundos',
    (token) => {
      for (const surface of surfaces) expect(contrast(ui[token], surface)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('botões cheios têm texto legível', () => {
    expect(contrast(ui['--color-on-primary'], theme['--color-primary'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ui['--color-on-danger'], ui['--color-danger'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ui['--color-on-success'], ui['--color-success'])).toBeGreaterThanOrEqual(4.5)
  })

  it('os pontos se leem sobre a cor de qualquer filme', () => {
    const films = [...FILM_PALETTE, ...Object.values(filmsMetadata).map((film) => film.theme.primary)]
    for (const film of films) {
      expect(contrast(ui['--color-text'], mix(film, theme['--color-background'], FILM_TINT))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(readableOn(film), film)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('os pontos se leem mesmo com o trecho mais claro ou mais escuro do cenário atrás da carta', () => {
    for (const film of FILM_PALETTE) {
      const card = mix(film, theme['--color-background'], FILM_TINT)
      for (const scenery of ['#ffffff', '#000000']) {
        expect(contrast(ui['--color-text'], mix(card, scenery, CARD_OPACITY))).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

it('filmes sem cor própria não ficam todos iguais', () => {
  const colors = [0, 1, 2, 3].map((index) => filmColor('#4f46e5', index))
  expect(new Set(colors).size).toBe(4)
  expect(filmColor('#2e7d32', 3)).toBe('#2e7d32')
  expect(filmColor('var(--x)', 1)).toBe(FILM_PALETTE[1])
})
