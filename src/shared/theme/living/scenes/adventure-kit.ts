import { createSprite, drawGlow, withAlpha } from '../scene-kit'
import type { LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep } from './scene-utils'

type Context = CanvasRenderingContext2D
export type Point = readonly [number, number]

/** Como `viewportScale`, mas os atores continuam grandes em telas acima de 1080p. */
export function sceneScale({ width, height }: LivingSceneViewport) {
  return clamp(Math.min(width / 1280, height / 760), 0.68, 2.2)
}

/** Preenche a forma e acende por dentro a borda voltada para a luz. */
export function paintShape(
  context: Context, trace: () => void, fill: string | CanvasGradient, rim?: string, width = 3, lightX = 1, lightY = -1,
) {
  context.beginPath()
  trace()
  context.fillStyle = rim ?? fill
  context.fill()
  if (!rim) return
  context.save()
  context.clip()
  context.translate(-lightX * width, -lightY * width)
  context.beginPath()
  trace()
  context.fillStyle = fill
  context.fill()
  context.restore()
}

/** Membro que afina da raiz para a ponta, com as duas pontas redondas. */
export function traceTaper(context: Context, [x0, y0]: Point, [x1, y1]: Point, start: number, end: number) {
  const angle = Math.atan2(y1 - y0, x1 - x0)
  context.moveTo(x0 + Math.cos(angle + Math.PI / 2) * start, y0 + Math.sin(angle + Math.PI / 2) * start)
  context.arc(x0, y0, start, angle + Math.PI / 2, angle + Math.PI * 1.5)
  context.lineTo(x1 + Math.cos(angle - Math.PI / 2) * end, y1 + Math.sin(angle - Math.PI / 2) * end)
  context.arc(x1, y1, end, angle - Math.PI / 2, angle + Math.PI / 2)
  context.closePath()
}

/** Ponta de um segmento; ângulo zero é para baixo e positivo é para a frente. */
export const reach = ([x, y]: Point, angle: number, length: number): Point => [
  x + Math.sin(angle) * length,
  y + Math.cos(angle) * length,
]

export function createStars(random: () => number, count: number, color = '#ffffff') {
  const stars = Array.from({ length: count }, () => ({ x: random(), y: random(), size: 0.6 + random() ** 4 * 2.2 }))
  return (context: Context, viewport: LivingSceneViewport, time: number, bottom: number, alpha = 1) => {
    for (let group = 0; group < 4; group += 1) {
      context.fillStyle = withAlpha(color, alpha * (0.62 + Math.sin(time * (0.7 + group * 0.23) + group * 2) * 0.32))
      for (let index = group; index < stars.length; index += 4) {
        const star = stars[index]
        const size = star.size * (0.8 + viewport.density * 0.4)
        context.fillRect(star.x * viewport.width, star.y * bottom, size, size)
      }
    }
  }
}

/** Faixas de névoa que deslizam em velocidades diferentes. */
export function createMist(random: () => number, color: string, count = 6) {
  const puff = createSprite(420, 130, (context) => {
    for (let index = 0; index < 16; index += 1) {
      const x = -140 + (index / 15) * 280
      const y = Math.sin(index * 2.4) * 16
      const radius = 34 + Math.sin(index * 5.1) * 12
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
      gradient.addColorStop(0, withAlpha(color, 0.34))
      gradient.addColorStop(1, withAlpha(color, 0))
      context.fillStyle = gradient
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
  }, 0.6)
  const bands = Array.from({ length: count }, (_, index) => ({
    x: (index + random() * 0.6) / count, y: random(), size: 1.3 + random() * 1.5, speed: (0.008 + random() * 0.014) * (index % 2 ? 1 : 0.6),
  }))
  return (context: Context, viewport: LivingSceneViewport, time: number, top: number, bottom: number, alpha = 1) => {
    const scale = sceneScale(viewport)
    bands.forEach((band) => {
      const x = (((band.x + time * band.speed) % 1.6) - 0.3) * viewport.width
      puff(context, x, lerp(top, bottom, band.y) + Math.sin(time * 0.3 + band.x * 9) * 6, band.size * scale, 0, alpha, 1.3)
    })
  }
}

type Spark = {
  x: number; y: number; vx: number; vy: number; age: number; ttl: number; size: number; color: string; gravity: number
}
type SparkBurst = {
  count: number
  speed: number
  color: string | readonly string[]
  ttl?: number
  size?: number
  gravity?: number
  /** Direção e abertura do jato, em radianos; sem elas, espalha em círculo. */
  angle?: number
  spread?: number
}

/** Faíscas de luz, respingos e brasas. Medidas em pixels. */
export function createSparks(random: () => number, limit = 320) {
  const sparks: Spark[] = []
  return {
    emit(x: number, y: number, { count, speed, color, ttl = 1, size = 2, gravity = 90, angle = 0, spread = TAU }: SparkBurst) {
      for (let index = 0; index < count && sparks.length < limit; index += 1) {
        const direction = angle + (random() - 0.5) * spread
        const pace = speed * (0.3 + random() * 0.7)
        sparks.push({
          x, y, vx: Math.cos(direction) * pace, vy: Math.sin(direction) * pace, age: 0, gravity,
          ttl: ttl * (0.6 + random() * 0.6), size: size * (0.6 + random() * 0.8),
          color: typeof color === 'string' ? color : color[Math.floor(random() * color.length)],
        })
      }
    },
    update(delta: number) {
      const drag = Math.exp(-1.1 * delta)
      for (let index = sparks.length - 1; index >= 0; index -= 1) {
        const spark = sparks[index]
        spark.vx *= drag
        spark.vy = spark.vy * drag + spark.gravity * delta
        spark.x += spark.vx * delta
        spark.y += spark.vy * delta
        spark.age += delta
        if (spark.age > spark.ttl) sparks.splice(index, 1)
      }
    },
    draw(context: Context, add = true) {
      sparks.forEach((spark) => {
        const fade = 1 - spark.age / spark.ttl
        drawGlow(context, spark.x, spark.y, spark.size * 3.4 * (0.5 + fade * 0.5), spark.color, Math.min(1, fade * 1.6), add)
      })
    },
  }
}

type Wing = { span: number; chord: number; color: string; tip: string; rim?: string; feathers?: number }

/**
 * Asa em dois segmentos vista um pouco de cima. `side` 1 é a asa de perto e -1 a
 * de longe; `flap` avança 2π por batida.
 */
export function drawWing(context: Context, [x, y]: Point, side: number, flap: number, power: number, wing: Wing) {
  const { span, chord, color, tip, rim, feathers = 6 } = wing
  const inner = 0.24 + Math.sin(flap) * 0.85 * power
  const outer = inner - 0.16 + Math.sin(flap - 1.15) * 0.75 * power
  const project = ([fromX, fromY]: Point, angle: number, length: number, back: number): Point => [
    fromX - back * length,
    fromY - Math.sin(angle) * length + Math.cos(angle) * length * 0.36 * side,
  ]
  const wrist = project([x, y], inner, span * 0.46, -0.12)
  const end = project(wrist, outer, span * 0.62, 0.42)
  const root: Point = [x - chord, y + chord * 0.08]
  const elbow: Point = [wrist[0] - chord * 1.02, lerp(wrist[1], root[1], 0.12)]
  const trace = () => {
    context.moveTo(x, y)
    context.quadraticCurveTo(lerp(x, wrist[0], 0.5) + chord * 0.12, lerp(y, wrist[1], 0.6), wrist[0], wrist[1])
    context.quadraticCurveTo(lerp(wrist[0], end[0], 0.45) + chord * 0.14, lerp(wrist[1], end[1], 0.5), end[0], end[1])
    let previous: Point = end
    const scallop = (to: Point, depth: number) => {
      context.quadraticCurveTo(
        lerp(previous[0], to[0], 0.3) + chord * depth, lerp(previous[1], to[1], 0.62), to[0], to[1],
      )
      previous = to
    }
    for (let index = 1; index <= feathers; index += 1) {
      const u = index / feathers
      scallop([lerp(end[0], elbow[0], u) - Math.sin(u * Math.PI) * chord * 0.2, lerp(end[1], elbow[1], u)], 0.24 * (1 - u) + 0.06)
    }
    for (let index = 1; index <= 4; index += 1) {
      const u = index / 4
      scallop([lerp(elbow[0], root[0], u), lerp(elbow[1], root[1], u)], 0.06)
    }
    context.closePath()
  }
  const gradient = context.createLinearGradient(x, y, end[0], end[1])
  gradient.addColorStop(0, color)
  gradient.addColorStop(0.55, color)
  gradient.addColorStop(1, tip)
  paintShape(context, trace, gradient, rim, chord * 0.12, 0.6, -1)
}

/** Joelho ou cotovelo entre dois pontos; `bend` 1 dobra para a frente (+x). */
export function bendJoint([x0, y0]: Point, [x1, y1]: Point, upper: number, lower: number, bend: number): Point {
  const distance = clamp(Math.hypot(x1 - x0, y1 - y0), 0.001, (upper + lower) * 0.999)
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
  const out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2)) * bend
  const dx = (x1 - x0) / distance
  const dy = (y1 - y0) / distance
  return [x0 + dx * along + dy * out, y0 + dy * along - dx * out]
}

/** Pé numa passada que não escorrega: apoia de `stride` a `-stride` e volta pelo ar. */
export function stepFoot(cycle: number, stride: number, lift: number): Point {
  const phase = cycle - Math.floor(cycle)
  if (phase < 0.5) return [stride * (1 - phase * 4), 0]
  const swing = (phase - 0.5) * 2
  return [lerp(-stride, stride, smoothstep(swing)), -Math.sin(swing * Math.PI) * lift]
}

/** Fogo em três tons, com a base em (x, y). */
export function drawFire(context: Context, x: number, y: number, size: number, phase: number) {
  const lean = Math.sin(phase) * size * 0.14
  const tall = size * (1.65 + Math.sin(phase * 1.7) * 0.16)
  FIRE.forEach(([part, color]) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x, y + size * 0.12)
    context.bezierCurveTo(x - size * 0.62 * part, y - size * 0.2 * part, x - size * 0.3 * part + lean * part, y - tall * 0.6 * part, x + lean * part, y - tall * part)
    context.bezierCurveTo(x + size * 0.3 * part + lean * part, y - tall * 0.6 * part, x + size * 0.62 * part, y - size * 0.2 * part, x, y + size * 0.12)
    context.fill()
  })
}

const FIRE: ReadonlyArray<readonly [number, string]> = [[1, '#ff9a3a'], [0.62, '#ffe08a'], [0.32, '#fffbe8']]

type SwellLook = { crest: string; foam: string; glint: string; glintX: number; glow?: number }
/** Altura (0 a 1), amplitude, comprimento, velocidade, cor da crista e cor do fundo. */
type SwellRow = readonly [number, number, number, number, string, string]

/** Mar em fileiras, do horizonte para a frente: cristas agudas, espuma e reflexo da luz. */
export function createSwell(rows: ReadonlyArray<SwellRow>, look: SwellLook) {
  const at = (row: number, x: number, time: number, viewport: LivingSceneViewport) => {
    const [top, tall, long, speed] = rows[row]
    const unit = sceneScale(viewport)
    const phase = (x / (long * unit)) * TAU - time * speed + row * 2.1
    const crest = 1 - 2 * Math.abs(Math.sin(phase * 0.5)) ** 1.25
    return top * viewport.height - (crest * 0.62 + Math.sin(phase * 0.41 + row - time * 0.21) * 0.5 + Math.sin(phase * 2.3 + time * 0.4) * 0.09) * tall * unit
  }
  return {
    at,
    draw(context: Context, viewport: LivingSceneViewport, row: number, time: number) {
      const { width, height } = viewport
      const [top, tall, long, , light, dark] = rows[row]
      const unit = sceneScale(viewport)
      const step = Math.max(6, (long * unit) / 26)
      const points: Point[] = []
      for (let x = -step; x <= width + step * 2; x += step) points.push([x, at(row, x, time, viewport)])
      const trace = (offset: number) => {
        context.beginPath()
        points.forEach(([x, y]) => context.lineTo(x, y + offset))
      }
      const bottom = row < rows.length - 1 ? (rows[row + 1][0] + 0.06) * height : height
      trace(0)
      context.lineTo(width + step * 2, bottom)
      context.lineTo(-step, bottom)
      context.closePath()
      const water = context.createLinearGradient(0, top * height - tall * unit, 0, bottom)
      water.addColorStop(0, light)
      water.addColorStop(0.45, dark)
      water.addColorStop(1, dark)
      context.fillStyle = water
      context.fill()

      context.lineJoin = 'round'
      trace(1.2 * unit)
      context.strokeStyle = withAlpha(look.crest, (look.glow ?? 0.35) - row * 0.02)
      context.lineWidth = (1 + row * 0.35) * unit
      context.stroke()
      if (row > 1) {
        trace(tall * 0.42 * unit)
        context.setLineDash([long * 0.3 * unit, long * 0.44 * unit, long * 0.12 * unit, long * 0.5 * unit])
        context.lineDashOffset = -time * 22 * unit
        context.strokeStyle = withAlpha(look.crest, 0.18)
        context.lineWidth = (1.6 + row * 0.5) * unit
        context.stroke()
        context.setLineDash([])
      }
      context.lineCap = 'round'
      context.beginPath()
      for (let index = 1; index < points.length - 1; index += 1) {
        const [x, y] = points[index]
        if (points[index - 1][1] <= y || points[index + 1][1] < y) continue
        const half = (long * 0.055 + 3) * unit
        context.moveTo(x - half, y + half * 0.24)
        context.quadraticCurveTo(x, y - half * 0.12, x + half, y + half * 0.3)
      }
      context.strokeStyle = look.foam
      context.lineWidth = (1.4 + row * 0.75) * unit
      context.stroke()
      for (let index = 0; index < 9; index += 1) {
        const seed = Math.abs(Math.sin(row * 17.3 + index * 9.1) * 71) % 1
        const pulse = Math.sin(time * (1.2 + seed) + seed * 20)
        if (pulse < 0) continue
        const x = width * look.glintX + (seed - 0.5) * (90 + row * 74) * unit
        const y = at(row, x, time, viewport) + (3 + index * (2 + row * 1.5)) * unit
        context.strokeStyle = withAlpha(look.glint, pulse * 0.6)
        context.lineWidth = (1 + row * 0.5) * unit
        context.beginPath()
        context.moveTo(x - (6 + row * 5) * unit * pulse, y)
        context.lineTo(x + (6 + row * 5) * unit * pulse, y)
        context.stroke()
      }
    },
  }
}

/** Anéis de espuma em volta de quem sai da água. */
export function drawFoam(context: Context, x: number, y: number, size: number, time: number) {
  context.save()
  context.strokeStyle = 'rgba(228,255,248,0.7)'
  context.lineWidth = size * 0.07
  for (let ring = 0; ring < 2; ring += 1) {
    const age = time * 0.5 + ring * 0.5 - Math.floor(time * 0.5 + ring * 0.5)
    context.globalAlpha = 1 - age
    context.beginPath()
    context.ellipse(x, y, size * (0.6 + age * 0.7), size * (0.13 + age * 0.12), 0, 0, TAU)
    context.stroke()
  }
  context.restore()
}

/** Coluna de água de um tiro ou de uma pedra; `age` de 0 a 1. */
export function drawSplash(context: Context, x: number, y: number, size: number, age: number) {
  const tall = Math.sin(clamp(age * 1.15) * Math.PI) * size
  context.save()
  context.globalAlpha = 0.85 * (1 - age * 0.7)
  context.fillStyle = '#e2fbf6'
  context.beginPath()
  JETS.forEach(([offset, height, half]) => {
    const top = y - tall * height
    context.moveTo(x + (offset - half) * size, y + 5)
    context.quadraticCurveTo(x + (offset * 1.4 - half * 0.3) * size, y - tall * height * 0.5, x + offset * 2 * size, top)
    context.quadraticCurveTo(x + (offset * 1.4 + half * 0.5) * size, y - tall * height * 0.5, x + (offset + half) * size, y + 5)
  })
  context.fill()
  context.restore()
  drawFoam(context, x, y + 3, size * (0.35 + age * 0.6), age * 2)
}

const JETS: ReadonlyArray<readonly [number, number, number]> = [[-0.17, 0.62, 0.09], [0, 1, 0.12], [0.18, 0.55, 0.09]]
