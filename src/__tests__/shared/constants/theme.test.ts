import {
  DEFAULT_THEME_MODE,
  THEME_CATEGORIES,
  THEME_MODES,
  THEME_OPTIONS,
} from '@/shared/constants/theme'

describe('catálogo de temas', () => {
  it('começa no tema claro', () => {
    expect(DEFAULT_THEME_MODE).toBe('light')
  })

  it('mantém os temas que já estão gravados nos navegadores', () => {
    expect(THEME_MODES).toEqual(expect.arrayContaining([
      'light', 'dark', 'cinema', 'retro', 'matrix', 'brazil', 'easter', 'world-cup-2026',
      'kawaii', 'neon-city', 'storybook', 'web-city', 'deep-space', 'midnight-cinema', 'underwater',
      'neon-grand-prix', 'pixel-bomb-arena', 'shadow-dojo', 'wasteland-rooftops', 'enchanted-kingdom',
      'starfighter-battle', 'moonlit-liner', 'castaway-island', 'family-noir',
    ]))
  })

  it('não repete temas e usa todas as categorias', () => {
    expect(new Set(THEME_MODES).size).toBe(THEME_MODES.length)
    expect([...new Set(THEME_OPTIONS.map(({ category }) => category))]).toEqual([...THEME_CATEGORIES])
  })
})
