/** Contas de cor puras, usadas pelos temas e pelos testes de contraste. */
type Channels = [number, number, number]

const channels = (hex: string): Channels => {
  const value = Number.parseInt(hex.slice(1, 7), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const toHex = (values: number[]): string =>
  `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`

export const isHexColor = (value: string | undefined): value is string =>
  /^#[0-9a-f]{6}$/i.test(value ?? '')

/** Luminância relativa da WCAG 2.x. */
export const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const contrast = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

/** `amount` (0 a 1) de `color` misturado em `base`. */
export const mix = (color: string, base: string, amount: number): string => {
  const below = channels(base)
  return toHex(channels(color).map((value, index) => value * amount + below[index] * (1 - amount)))
}

/** Preto ou branco: o que se lê melhor sobre `background`. */
export const readableOn = (background: string): string =>
  contrast('#ffffff', background) >= contrast('#0b0d12', background) ? '#ffffff' : '#0b0d12'

/** Aproxima `color` do preto ou do branco só o necessário para ser lida em todos os fundos. */
export const legible = (color: string, backgrounds: string[], minimum: number): string => {
  const target = readableOn(backgrounds[0])
  for (let step = 0; step <= 20; step += 1) {
    const candidate = mix(target, color, step / 20)
    if (backgrounds.every((background) => contrast(candidate, background) >= minimum)) return candidate
  }
  return target
}
