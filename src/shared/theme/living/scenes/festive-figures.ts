import { createSprite, drawFigure, fillGradient, type FigureStyle, type Pose } from '../scene-kit'
import type { LivingSceneViewport } from '../types'
import { TAU, clamp, lerp } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]
export type Joints = Record<'hip' | 'head' | 'handL' | 'handR' | 'footL' | 'footR', Point>

/** Como `viewportScale`, mas as pessoas continuam grandes em telas acima de 1080p. */
export function festiveScale({ width, height }: LivingSceneViewport) {
  return clamp(Math.min(width / 1280, height / 760), 0.68, 2.2)
}

const chain = (from: Point, [first, second]: Point, length: number, facing: number): Point => [
  from[0] + facing * (Math.sin(first) + Math.sin(first + second)) * length,
  from[1] + (Math.cos(first) + Math.cos(first + second)) * length,
]

/**
 * Desenha a pessoa com o pé mais baixo no chão (menos `lift`) e devolve onde
 * ficaram cabeça, mãos e pés, para prender cabelo, bola, fita ou sombrinha.
 */
export function drawActor(
  context: Context, x: number, ground: number, size: number, pose: Pose, style: FigureStyle, facing = 1, lift = 0,
): Joints {
  const reach = ([hip, knee]: Point) => (Math.cos(hip) + Math.cos(hip + knee)) * 0.24
  const legs = Math.max(reach(pose.legL), reach(pose.legR))
  const y = ground - lift + (0.48 - legs - pose.hip) * size
  drawFigure(context, x, y, size, pose, style, facing)
  const hip: Point = [x, y - 0.5 * size + pose.hip * size]
  const side = Math.sin(pose.lean) * facing
  const up = Math.cos(pose.lean)
  const shoulder: Point = [x + side * 0.3 * size, hip[1] - up * 0.3 * size + 0.03 * size]
  return {
    hip,
    head: [x + side * 0.4 * size, hip[1] - up * 0.4 * size],
    handL: chain(shoulder, pose.armL, 0.15 * size, facing),
    handR: chain(shoulder, pose.armR, 0.15 * size, facing),
    footL: chain(hip, pose.legL, 0.24 * size, facing),
    footR: chain(hip, pose.legR, 0.24 * size, facing),
  }
}

/** Rabo de cavalo; `swing` de -1 a 1 balança, `drag` de 0 a 1 estica para trás na corrida. */
export function drawPonytail(context: Context, [x, y]: Point, size: number, facing: number, swing: number, drag: number, color: string) {
  const back = -facing
  const rootX = x + back * size * 0.05
  const rootY = y - size * 0.045
  const tipX = rootX + back * size * (0.05 + drag * 0.12 + swing * 0.03)
  const tipY = rootY + size * (0.17 - drag * 0.1 - swing * 0.05)
  const bendX = rootX + back * size * (0.09 + drag * 0.03)
  const bendY = rootY - size * (0.01 + swing * 0.035)
  context.fillStyle = color
  context.beginPath()
  context.moveTo(rootX, rootY - size * 0.02)
  context.quadraticCurveTo(bendX + back * size * 0.025, bendY - size * 0.02, tipX, tipY)
  context.quadraticCurveTo(bendX - back * size * 0.02, bendY + size * 0.04, rootX, rootY + size * 0.022)
  context.closePath()
  context.fill()
}

/** Bola de futebol com 20 px de raio em escala 1. */
export const drawBall = createSprite(44, 44, (context) => {
  const shine = context.createRadialGradient(-6, -8, 2, 0, 0, 20)
  shine.addColorStop(0, '#ffffff')
  shine.addColorStop(0.7, '#eef1f5')
  shine.addColorStop(1, '#b4bdc9')
  context.fillStyle = shine
  context.beginPath()
  context.arc(0, 0, 20, 0, TAU)
  context.fill()
  context.clip()
  context.fillStyle = '#222a36'
  context.strokeStyle = '#4b5666'
  context.lineWidth = 1.2
  const patch = (x: number, y: number, radius: number, turn: number) => {
    context.beginPath()
    for (let corner = 0; corner < 5; corner += 1) {
      const angle = turn + (corner / 5) * TAU
      context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    }
    context.closePath()
    context.fill()
  }
  patch(0, 0, 7.5, -Math.PI / 2)
  for (let side = 0; side < 5; side += 1) {
    const angle = -Math.PI / 2 + (side / 5) * TAU
    context.beginPath()
    context.moveTo(Math.cos(angle) * 7, Math.sin(angle) * 7)
    context.lineTo(Math.cos(angle) * 14, Math.sin(angle) * 14)
    context.stroke()
    patch(Math.cos(angle) * 18.5, Math.sin(angle) * 18.5, 6.5, angle + Math.PI)
  }
}, 3)

export function drawShadow(context: Context, x: number, y: number, radius: number, alpha = 0.25) {
  context.fillStyle = `rgba(10,16,30,${alpha})`
  context.beginPath()
  context.ellipse(x, y, radius, radius * 0.2, 0, 0, TAU)
  context.fill()
}

/** Valor num roteiro de [tempo, valor], com as quinas suavizadas para ninguém frear de repente. */
export function follow(keys: ReadonlyArray<Point>, time: number) {
  const read = (moment: number) => {
    const next = keys.findIndex(([at]) => at > moment)
    if (next === 0) return keys[0][1]
    if (next < 0) return keys[keys.length - 1][1]
    const [startAt, start] = keys[next - 1]
    const [endAt, end] = keys[next]
    return lerp(start, end, clamp((moment - startAt) / (endAt - startAt)))
  }
  return (read(time - 0.16) + read(time - 0.06) + read(time + 0.06) + read(time + 0.16)) / 4
}

/** Gramado com faixas de corte em perspectiva. */
export function paintPitch(context: Context, width: number, top: number, bottom: number, light: string, dark: string) {
  const middle = width / 2
  const lane = Math.max(80, width / 11)
  fillGradient(context, -60, top, width + 120, bottom - top, [[0, dark], [1, light]])
  context.fillStyle = 'rgba(255,255,255,0.09)'
  for (let index = -14; index < 14; index += 2) {
    context.beginPath()
    context.moveTo(middle + index * lane * 0.55, top)
    context.lineTo(middle + (index + 1) * lane * 0.55, top)
    context.lineTo(middle + (index + 1) * lane * 1.5, bottom)
    context.lineTo(middle + index * lane * 1.5, bottom)
    context.fill()
  }
}

/** Facho de refletor apontado para baixo a partir de (0, 0). */
export function createBeam(color: string) {
  return createSprite(200, 1000, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, 500)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = gradient
    ;[1, 0.66, 0.36].forEach((share) => {
      context.globalAlpha = 0.34
      context.beginPath()
      context.moveTo(-7, 0)
      context.lineTo(7, 0)
      context.lineTo(95 * share, 500)
      context.lineTo(-95 * share, 500)
      context.fill()
    })
  }, 1)
}

/* ── Bandeiras: cada uma pinta 0..width × 0..height ───────────────────────── */

const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [0.12, -0.56, 1.2], [-0.76, -0.06, 1.2], [-0.32, 0, 1], [0.3, 0.13, 0.8],
  [-0.78, 0.2, 1.3], [-0.89, 0.27, 0.8], [-0.7, 0.32, 0.9], [-0.62, 0.42, 0.9], [-0.74, 0.44, 0.8], [-0.45, 0.52, 1.2],
  [0, 0.22, 1], [0, 0.58, 1.2], [-0.13, 0.36, 1], [0.13, 0.33, 0.9], [0.07, 0.44, 0.6],
  [0.76, 0.28, 1.2], [0.87, 0.3, 0.8], [0.72, 0.4, 0.8], [0.69, 0.5, 0.9], [0.62, 0.59, 0.8], [0.5, 0.62, 0.9], [0.44, 0.54, 0.9], [0.54, 0.49, 0.7],
  [0.28, 0.7, 1], [0.17, 0.76, 0.8], [0.32, 0.81, 0.8], [0, 0.88, 0.6],
]

/** Proporção oficial de 20 × 14 módulos, com a faixa e as 27 estrelas. */
export function paintBrazil(context: Context, width: number, height: number) {
  const unit = width / 20
  context.fillStyle = '#009739'
  context.fillRect(0, 0, width, height)
  context.save()
  context.translate(width / 2, height / 2)
  context.scale(unit, height / 14)
  context.fillStyle = '#fedd00'
  context.beginPath()
  context.moveTo(-8.3, 0)
  context.lineTo(0, -5.3)
  context.lineTo(8.3, 0)
  context.lineTo(0, 5.3)
  context.closePath()
  context.fill()
  context.fillStyle = '#012169'
  context.beginPath()
  context.arc(0, 0, 3.5, 0, TAU)
  context.fill()
  context.save()
  context.clip()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 0.55
  context.beginPath()
  context.arc(-2, 7, 8.25, Math.PI, TAU)
  context.stroke()
  context.fillStyle = '#ffffff'
  STARS.forEach(([x, y, size]) => {
    context.beginPath()
    context.arc(x * 3.5, y * 3.5, size * 0.13, 0, TAU)
    context.fill()
  })
  context.restore()
  // O lema faz parte da bandeira nacional.
  context.fillStyle = '#009739'
  context.font = '800 0.42px system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  Array.from('ORDEM E PROGRESSO').forEach((letter, index) => {
    const angle = -0.137 + index * 0.0465
    context.save()
    context.translate(-2 + Math.sin(angle) * 8.25, 7 - Math.cos(angle) * 8.25)
    context.rotate(angle)
    context.fillText(letter, 0, 0)
    context.restore()
  })
  context.restore()
}

export function paintStripes(context: Context, width: number, height: number, stripes: ReadonlyArray<readonly [string, number]>, vertical = false) {
  const total = stripes.reduce((sum, [, share]) => sum + share, 0)
  let start = 0
  stripes.forEach(([color, share]) => {
    const size = share / total
    context.fillStyle = color
    if (vertical) context.fillRect(start * width, 0, size * width + 0.5, height)
    else context.fillRect(0, start * height, width, size * height + 0.5)
    start += size
  })
}

/** Cruz nórdica, com o braço vertical deslocado para a tralha. */
export function paintNordic(context: Context, width: number, height: number, field: string, cross: string) {
  context.fillStyle = field
  context.fillRect(0, 0, width, height)
  context.fillStyle = cross
  context.fillRect(width * 0.3125, 0, width * 0.125, height)
  context.fillRect(0, height * 0.4, width, height * 0.2)
}

export function paintJapan(context: Context, width: number, height: number) {
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#bc002d'
  context.beginPath()
  context.arc(width / 2, height / 2, height * 0.3, 0, TAU)
  context.fill()
}

export function paintArgentina(context: Context, width: number, height: number) {
  paintStripes(context, width, height, [['#6cace4', 1], ['#ffffff', 1], ['#6cace4', 1]])
  const radius = height * 0.078
  context.save()
  context.translate(width / 2, height / 2)
  context.fillStyle = '#f6b40e'
  context.strokeStyle = '#85340a'
  context.lineWidth = radius * 0.12
  for (let ray = 0; ray < 32; ray += 1) {
    context.rotate(TAU / 32)
    context.beginPath()
    context.moveTo(radius * 0.9, -radius * 0.11)
    if (ray % 2) context.lineTo(radius * 1.95, 0)
    else context.quadraticCurveTo(radius * 1.4, radius * 0.3, radius * 1.75, -radius * 0.06)
    context.lineTo(radius * 0.9, radius * 0.11)
    context.fill()
  }
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.stroke()
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * radius * 0.2, -radius * 0.15)
    context.lineTo(side * radius * 0.5, -radius * 0.15)
  })
  context.moveTo(-radius * 0.28, radius * 0.4)
  context.quadraticCurveTo(0, radius * 0.55, radius * 0.28, radius * 0.4)
  context.stroke()
  context.restore()
}
