import type { LivingSceneViewport } from '../types'
import { drawGlow } from '../scene-kit'
import { TAU } from './scene-utils'

type Context = CanvasRenderingContext2D
export type Point = readonly [number, number]

/** Curva fechada e macia que passa perto de todos os pontos. */
export function softPath(context: Context, points: readonly Point[]) {
  const last = points[points.length - 1]
  context.beginPath()
  context.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2)
  points.forEach(([x, y], index) => {
    const next = points[(index + 1) % points.length]
    context.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2)
  })
  context.closePath()
}

export function fillSoft(context: Context, color: string | CanvasGradient, points: readonly Point[]) {
  softPath(context, points)
  context.fillStyle = color
  context.fill()
}

export function fillPolygon(context: Context, color: string | CanvasGradient, points: readonly Point[]) {
  context.beginPath()
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)))
  context.closePath()
  context.fillStyle = color
  context.fill()
}

/** Contorno de um corpo que segue `spine` com raio variável. `shift` desloca para um lado, em raios. */
export function tubePath(context: Context, spine: readonly Point[], radius: (index: number) => number, shift = 0, size = 1) {
  const left: Point[] = []
  const right: Point[] = []
  spine.forEach(([x, y], index) => {
    const before = spine[Math.max(0, index - 1)]
    const after = spine[Math.min(spine.length - 1, index + 1)]
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
    const normalX = (after[1] - before[1]) / length
    const normalY = -(after[0] - before[0]) / length
    const thick = radius(index)
    left.push([x + normalX * thick * (shift + size), y + normalY * thick * (shift + size)])
    right.push([x + normalX * thick * (shift - size), y + normalY * thick * (shift - size)])
  })
  softPath(context, [...left, ...right.reverse()])
}

/** Membro afilado, arredondado nas pontas. */
export function taper(context: Context, color: string, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
  const angle = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2
  context.fillStyle = color
  context.beginPath()
  context.arc(x0, y0, r0, angle, angle + Math.PI)
  context.arc(x1, y1, r1, angle + Math.PI, angle + TAU)
  context.closePath()
  context.fill()
}

/** Joelho entre dois pontos. `bend` 1 ou -1 escolhe o lado da dobra. */
export function joint(x0: number, y0: number, x1: number, y1: number, first: number, second: number, bend: number): Point {
  const distance = Math.min(first + second - 0.01, Math.max(0.01, Math.hypot(x1 - x0, y1 - y0)))
  const angle = Math.atan2(y1 - y0, x1 - x0)
  const cosine = (first * first + distance * distance - second * second) / (2 * first * distance)
  const inner = Math.acos(Math.min(1, Math.max(-1, cosine)))
  return [x0 + Math.cos(angle + inner * bend) * first, y0 + Math.sin(angle + inner * bend) * first]
}

/** Teto do bitmap de cada personagem, para telas grandes não pesarem. */
const MAX_ACTOR_PIXELS = 420_000

export type ActorLight = {
  rim: string
  /** Direção da luz e largura do contorno, em pixels de tela. */
  dx: number
  dy: number
  alpha?: number
  /** Nitidez do bitmap, de 0 a 1. Bichos distantes podem usar menos. */
  detail?: number
  /** Luz de cima para baixo pintada sobre o corpo. */
  tint?: ReadonlyArray<readonly [number, string]>
}

/**
 * Desenha um personagem animado em bitmap e pinta por cima a luz da cena, com
 * contorno iluminado só do lado da fonte. A origem fica em (originX, originY).
 */
export function createActor(width: number, height: number, originX: number, originY: number) {
  const make = () => {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    return context ? { canvas, context } : null
  }
  let body: ReturnType<typeof make> | undefined
  let edge: ReturnType<typeof make> | undefined
  return (context: Context, viewport: LivingSceneViewport, x: number, y: number, scale: number, facing: number, light: ActorLight, draw: (target: Context) => void, alpha = 1) => {
    const sharp = Math.min(Math.min(1.5, viewport.dpr) * (light.detail ?? 1), Math.sqrt(MAX_ACTOR_PIXELS / (width * height)) / scale)
    const ratio = scale * sharp
    const pixelsX = Math.ceil(width * ratio)
    const pixelsY = Math.ceil(height * ratio)
    if (body === undefined) {
      body = make()
      edge = make()
    }
    if (!body || !edge) {
      context.save()
      context.translate(x, y)
      context.scale(scale * facing, scale)
      draw(context)
      context.restore()
      return
    }
    const left = facing > 0 ? originX : width - originX
    // Só cresce: o mesmo ator pode aparecer em vários tamanhos no mesmo quadro.
    if (body.canvas.width < pixelsX || body.canvas.height < pixelsY) {
      body.canvas.width = edge.canvas.width = Math.max(pixelsX, body.canvas.width)
      body.canvas.height = edge.canvas.height = Math.max(pixelsY, body.canvas.height)
    }
    const target = body.context
    target.setTransform(1, 0, 0, 1, 0, 0)
    target.globalCompositeOperation = 'source-over'
    target.clearRect(0, 0, body.canvas.width, body.canvas.height)
    // A borda fica sempre vazia, para não aparecer como linha ao ampliar.
    target.save()
    target.beginPath()
    target.rect(2, 2, pixelsX - 4, pixelsY - 4)
    target.clip()
    target.setTransform(ratio * facing, 0, 0, ratio, left * ratio, originY * ratio)
    draw(target)
    target.restore()
    target.setTransform(1, 0, 0, 1, 0, 0)
    if (light.tint) {
      const gradient = target.createLinearGradient(0, 0, 0, pixelsY)
      light.tint.forEach(([offset, color]) => gradient.addColorStop(offset, color))
      target.globalCompositeOperation = 'source-atop'
      target.fillStyle = gradient
      target.fillRect(0, 0, pixelsX, pixelsY)
    }
    const rim = edge.context
    rim.globalCompositeOperation = 'source-over'
    rim.globalAlpha = 1
    rim.clearRect(0, 0, edge.canvas.width, edge.canvas.height)
    rim.drawImage(body.canvas, 0, 0, pixelsX, pixelsY, 0, 0, pixelsX, pixelsY)
    rim.globalCompositeOperation = 'source-in'
    rim.fillStyle = light.rim
    rim.fillRect(0, 0, pixelsX, pixelsY)
    rim.globalCompositeOperation = 'destination-out'
    rim.globalAlpha = 0.65
    rim.drawImage(body.canvas, 0, 0, pixelsX, pixelsY, -light.dx * sharp, -light.dy * sharp, pixelsX, pixelsY)
    rim.globalAlpha = 1
    rim.drawImage(body.canvas, 0, 0, pixelsX, pixelsY, -light.dx * sharp * 2.4, -light.dy * sharp * 2.4, pixelsX, pixelsY)

    context.save()
    context.globalAlpha *= alpha
    const drawnX = x - left * scale
    const drawnY = y - originY * scale
    context.drawImage(body.canvas, 0, 0, pixelsX, pixelsY, drawnX, drawnY, width * scale, height * scale)
    context.globalAlpha *= light.alpha ?? 0.85
    context.drawImage(edge.canvas, 0, 0, pixelsX, pixelsY, drawnX, drawnY, width * scale, height * scale)
    context.restore()
  }
}

/** Desenha só abaixo de `top`: poupa a parte vazia de camadas de chão. */
export function drawBelow(context: Context, { width, height }: LivingSceneViewport, top: number, draw: () => void) {
  context.save()
  context.beginPath()
  context.rect(0, top, width, height - top)
  context.clip()
  draw()
  context.restore()
}

type Puff = { x: number; y: number; vx: number; vy: number; size: number; grow: number; age: number; ttl: number; alpha: number; color: string; gravity: number }

/** Poeira, espuma e fumaça: manchas macias que crescem e somem. Medidas em pixels. */
export function createPuffs(limit = 90) {
  const puffs: Puff[] = []
  return {
    emit(x: number, y: number, vx: number, vy: number, size: number, color: string, options: Partial<Pick<Puff, 'grow' | 'ttl' | 'alpha' | 'gravity'>> = {}) {
      if (puffs.length >= limit) puffs.shift()
      puffs.push({ x, y, vx, vy, size, color, age: 0, grow: 1.2, ttl: 1.8, alpha: 0.6, gravity: 0, ...options })
    },
    update(delta: number) {
      for (let index = puffs.length - 1; index >= 0; index -= 1) {
        const puff = puffs[index]
        puff.age += delta
        puff.vx *= Math.exp(-0.9 * delta)
        puff.vy = puff.vy * Math.exp(-0.9 * delta) + puff.gravity * delta
        puff.x += puff.vx * delta
        puff.y += puff.vy * delta
        if (puff.age > puff.ttl) puffs.splice(index, 1)
      }
    },
    draw(context: Context, add = false) {
      puffs.forEach((puff) => {
        const life = puff.age / puff.ttl
        const fade = Math.min(1, life * 8) * (1 - life) ** 1.3
        drawGlow(context, puff.x, puff.y, puff.size * (1 + puff.grow * life), puff.color, puff.alpha * fade, add)
      })
    },
  }
}

type Chip = { x: number; y: number; vx: number; vy: number; size: number; spin: number; age: number; ttl: number; color: string }

/** Pedaços sólidos que voam e caem: pedras, areia grossa, gotas. */
export function createChips(random: () => number, limit = 140) {
  const chips: Chip[] = []
  return {
    burst(x: number, y: number, count: number, power: number, size: number, colors: readonly string[], spread = 1.1, ttl = 1.8) {
      for (let index = 0; index < count && chips.length < limit; index += 1) {
        const angle = -Math.PI / 2 + (random() - 0.5) * 2 * spread
        const speed = power * (0.35 + random() * 0.75)
        chips.push({
          x: x + (random() - 0.5) * size * 6, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          size: size * (0.4 + random()), spin: (random() - 0.5) * 9, age: 0, ttl: ttl * (0.7 + random() * 0.6),
          color: colors[Math.floor(random() * colors.length)],
        })
      }
    },
    update(delta: number, gravity: number) {
      for (let index = chips.length - 1; index >= 0; index -= 1) {
        const chip = chips[index]
        chip.age += delta
        chip.vy += gravity * delta
        chip.x += chip.vx * delta
        chip.y += chip.vy * delta
        if (chip.age > chip.ttl) chips.splice(index, 1)
      }
    },
    draw(context: Context) {
      chips.forEach((chip) => {
        context.save()
        context.globalAlpha *= Math.min(1, (1 - chip.age / chip.ttl) * 3)
        context.translate(chip.x, chip.y)
        context.rotate(chip.spin * chip.age)
        context.fillStyle = chip.color
        context.fillRect(-chip.size, -chip.size * 0.7, chip.size * 2, chip.size * 1.4)
        context.restore()
      })
    },
  }
}

/** Sobe, fica e desce: 0 → 1 → 0, com transições suaves. Tempos em segundos. */
export function envelope(time: number, rise: number, hold: number, fall: number) {
  const ease = (value: number) => {
    const t = Math.min(1, Math.max(0, value))
    return t * t * (3 - 2 * t)
  }
  return time < rise + hold ? ease(time / rise) : 1 - ease((time - rise - hold) / fall)
}
