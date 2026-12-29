import { contrast, isHexColor, legible, mix, readableOn } from './color'

/** Quanto da cor do filme entra no fundo das cartas do quadro. */
export const FILM_TINT = 0.16

/** Cores para filmes que não trazem uma cor própria. */
export const FILM_PALETTE = [
  '#4f46e5', '#0e9f6e', '#ea580c', '#a855f7', '#e11d48',
  '#0891b2', '#ca8a04', '#db2777', '#2563eb', '#65a30d',
] as const

const GENERIC_FILM_COLOR = '#4f46e5'

/**
 * Completa um tema com as cores da interface. Os temas guardam só a identidade;
 * aqui textos, botões e avisos são ajustados até ficarem legíveis em qualquer um.
 */
export function interfaceTokens(theme: Record<string, string>): Record<string, string> {
  const ground = theme['--color-surface']
  const panel = theme['--color-background']
  const accent = theme['--color-primary']
  const ink = legible(theme['--color-text'], [panel, ground], 7)
  const raised = mix(ink, panel, 0.07)
  const surfaces = [panel, ground, raised]
  const danger = legible('#ef4444', surfaces, 4.5)
  const success = legible('#10b981', surfaces, 4.5)
  const onAccent = theme['--color-on-primary']

  return {
    '--color-text': ink,
    '--color-muted': legible(theme['--color-muted'], surfaces, 4.5),
    '--color-border': mix(ink, panel, 0.18),
    '--color-raised': raised,
    '--color-on-primary': contrast(onAccent, accent) >= 4.5 ? onAccent : readableOn(accent),
    '--color-accent-ink': legible(accent, [...surfaces, mix(accent, panel, 0.14)], 4.5),
    '--color-on-secondary': readableOn(theme['--color-secondary']),
    '--color-danger': danger,
    '--color-on-danger': readableOn(danger),
    '--color-success': success,
    '--color-on-success': readableOn(success),
    '--color-warning': legible('#f59e0b', surfaces, 4.5),
  }
}

/** Cor de um filme no quadro: a dele ou, se for a padrão, uma da paleta. */
export function filmColor(primary: string | undefined, index: number): string {
  if (isHexColor(primary) && (primary.toLowerCase() !== GENERIC_FILM_COLOR || index === 0)) return primary
  return FILM_PALETTE[index % FILM_PALETTE.length]
}
