import type { LivingSceneViewport } from './types'
import { TAU, clamp, lerp, smoothstep } from './scenes/scene-utils'

type Context = CanvasRenderingContext2D
type Draw = (context: Context, viewport: LivingSceneViewport) => void

/* ── Camadas ──────────────────────────────────────────────────────────────── */

function createSurface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  const context = canvas.getContext('2d')
  return context ? { canvas, context } : null
}

/**
 * Guarda em bitmap o que não se mexe (céu, prédios, montanhas). `bleed` desenha
 * uma folga lateral para a camada poder deslizar sem mostrar a borda.
 */
export function createLayer(draw: Draw, bleed = 0) {
  let surface: ReturnType<typeof createSurface> = null
  let key = ''
  return {
    draw(context: Context, viewport: LivingSceneViewport, offsetX = 0, offsetY = 0) {
      const { width, height, dpr } = viewport
      const nextKey = `${width}|${height}|${dpr}`
      if (key !== nextKey) {
        key = nextKey
        surface = createSurface((width + bleed * 2) * dpr, height * dpr)
        if (surface) {
          surface.context.setTransform(dpr, 0, 0, dpr, bleed * dpr, 0)
          draw(surface.context, viewport)
        }
      }
      if (surface) {
        context.drawImage(surface.canvas, offsetX - bleed, offsetY, width + bleed * 2, height)
        return
      }
      context.save()
      context.translate(offsetX, offsetY)
      draw(context, viewport)
      context.restore()
    },
  }
}

/** Um desenho pequeno e repetido (nuvem, folha, flor) guardado em bitmap. Origem no centro. */
export function createSprite(width: number, height: number, draw: (context: Context) => void, resolution = 2) {
  let surface: ReturnType<typeof createSurface> | undefined
  return (context: Context, x: number, y: number, scale = 1, rotation = 0, alpha = 1, scaleX = 1) => {
    if (surface === undefined) {
      surface = createSurface(width * resolution, height * resolution)
      if (surface) {
        surface.context.setTransform(resolution, 0, 0, resolution, (width / 2) * resolution, (height / 2) * resolution)
        draw(surface.context)
      }
    }
    context.save()
    context.globalAlpha *= alpha
    context.translate(x, y)
    if (rotation) context.rotate(rotation)
    context.scale(scale * scaleX, scale)
    if (surface) context.drawImage(surface.canvas, -width / 2, -height / 2, width, height)
    else draw(context)
    context.restore()
  }
}

const glows = new Map<string, ReturnType<typeof createSprite>>()

/** Brilho macio e barato. Com `add`, soma luz ao que está atrás. */
export function drawGlow(context: Context, x: number, y: number, radius: number, color: string, alpha = 1, add = true) {
  let glow = glows.get(color)
  if (!glow) {
    glow = createSprite(64, 64, (target) => {
      const gradient = target.createRadialGradient(0, 0, 0, 0, 0, 32)
      gradient.addColorStop(0, withAlpha(color, 1))
      gradient.addColorStop(0.25, withAlpha(color, 0.55))
      gradient.addColorStop(0.6, withAlpha(color, 0.14))
      gradient.addColorStop(1, withAlpha(color, 0))
      target.fillStyle = gradient
      target.fillRect(-32, -32, 64, 64)
    })
    glows.set(color, glow)
  }
  const previous = context.globalCompositeOperation
  if (add) context.globalCompositeOperation = 'lighter'
  glow(context, x, y, radius / 32, 0, alpha)
  context.globalCompositeOperation = previous
}

/** `color` em hexadecimal de seis dígitos. */
export function withAlpha(color: string, alpha: number) {
  const value = parseInt(color.slice(1), 16)
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
}

export function shade(color: string, amount: number) {
  const value = parseInt(color.slice(1), 16)
  const target = amount < 0 ? 0 : 255
  const channel = (shift: number) => Math.round(lerp((value >> shift) & 255, target, Math.abs(amount)))
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

export function fillGradient(
  context: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  stops: ReadonlyArray<readonly [number, string]>,
) {
  const gradient = context.createLinearGradient(0, y, 0, y + height)
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color))
  context.fillStyle = gradient
  context.fillRect(x, y, width, height)
}

/* ── Pinturas ─────────────────────────────────────────────────────────────── */

const ART_WIDTH = 1672
const ART_HEIGHT = 941

/**
 * Converte um ponto da pintura (0 a 1) para a tela, igual ao recorte do CSS
 * (`background-size: cover`). `focusX` deve ser o mesmo de `--theme-art-position`.
 */
export function mapArt(viewport: LivingSceneViewport, focusX = 0.5) {
  const scale = Math.max(viewport.width / ART_WIDTH, viewport.height / ART_HEIGHT)
  const left = (viewport.width - ART_WIDTH * scale) * focusX
  const top = (viewport.height - ART_HEIGHT * scale) * 0.5
  return {
    /** Pixels de tela por pixel da pintura (1672 × 941). */
    scale,
    x: (u: number) => left + u * ART_WIDTH * scale,
    y: (v: number) => top + v * ART_HEIGHT * scale,
  }
}

/* ── Bandeiras e fitas ────────────────────────────────────────────────────── */

/**
 * Tremula um desenho pronto, em colunas. `paint` desenha a bandeira reta em
 * 0..width × 0..height; use o retorno para desenhá-la a cada quadro.
 */
export function createFlag(width: number, height: number, paint: (context: Context) => void) {
  let surface: ReturnType<typeof createSurface> | undefined
  return (context: Context, x: number, y: number, scale: number, time: number, wind = 1) => {
    if (surface === undefined) {
      surface = createSurface(width * 2, height * 2)
      if (surface) {
        surface.context.setTransform(2, 0, 0, 2, 0, 0)
        paint(surface.context)
      }
    }
    if (!surface) return
    const columns = Math.min(80, Math.max(12, Math.round((width * scale) / 2.5)))
    const step = width / columns
    const amplitude = height * 0.09 * wind
    context.save()
    context.translate(x, y)
    context.scale(scale, scale)
    for (let index = 0; index < columns; index += 1) {
      const u = index / columns
      const phase = u * 7.5 - time * 4.2 * wind
      const offset = Math.sin(phase) * amplitude * (0.15 + u)
      const light = Math.cos(phase) * (0.2 + u * 0.8)
      context.drawImage(surface.canvas, index * step * 2, 0, step * 2, height * 2, index * step, offset, step + 0.4, height)
      context.fillStyle = light > 0 ? `rgba(255,255,255,${light * 0.16})` : `rgba(0,0,30,${-light * 0.2})`
      context.fillRect(index * step, offset + 0.6, step, height - 1.2)
    }
    context.restore()
  }
}

/* ── Pessoas ──────────────────────────────────────────────────────────────── */

export type Pose = {
  /** Inclinação do tronco. Ângulos em radianos; zero é para baixo, positivo é para a frente. */
  lean: number
  hip: number
  armL: [number, number]
  armR: [number, number]
  legL: [number, number]
  legR: [number, number]
}

export type FigureStyle = {
  skin: string
  hair?: string
  shirt: string
  shorts: string
  socks?: string
  shoes?: string
  sleeve?: 'short' | 'long'
  number?: string
  numberColor?: string
}

export const POSES = {
  stand: { lean: 0, hip: 0, armL: [0.12, 0.1], armR: [-0.12, 0.1], legL: [0.06, 0], legR: [-0.06, 0] },
  cheer: { lean: -0.06, hip: 0.02, armL: [2.7, 0.25], armR: [-2.7, -0.25], legL: [0.14, -0.05], legR: [-0.14, -0.05] },
  kick: { lean: -0.3, hip: 0, armL: [1.3, 0.3], armR: [-1.2, 0.5], legL: [1.35, -0.1], legR: [-0.25, -0.2] },
  windup: { lean: 0.12, hip: 0, armL: [-0.9, 0.5], armR: [1, 0.6], legL: [-0.9, -1.2], legR: [0.2, -0.15] },
  jump: { lean: 0.05, hip: -0.1, armL: [2.4, 0.4], armR: [-0.8, 0.8], legL: [0.7, -1.3], legR: [-0.3, -0.9] },
} satisfies Record<string, Pose>

/** Ciclo de corrida; `phase` avança 2π por passada completa. */
export function runPose(phase: number, effort = 1): Pose {
  const leg = (offset: number): [number, number] => {
    const swing = Math.sin(phase + offset)
    const lift = Math.max(0, Math.cos(phase + offset))
    return [swing * 0.95 * effort, -(0.25 + lift * 1.45 * effort)]
  }
  return {
    lean: 0.2 * effort,
    hip: -Math.abs(Math.sin(phase)) * 0.055 * effort,
    armL: [-Math.sin(phase) * 1.05 * effort, 1.45],
    armR: [Math.sin(phase) * 1.05 * effort, 1.45],
    legL: leg(0),
    legR: leg(Math.PI),
  }
}

export function walkPose(phase: number): Pose {
  return {
    lean: 0.04,
    hip: -Math.abs(Math.sin(phase)) * 0.018,
    armL: [-Math.sin(phase) * 0.5, 0.25],
    armR: [Math.sin(phase) * 0.5, 0.25],
    legL: [Math.sin(phase) * 0.5, -Math.max(0, Math.cos(phase)) * 0.65],
    legR: [-Math.sin(phase) * 0.5, -Math.max(0, -Math.cos(phase)) * 0.65],
  }
}

export function blendPose(from: Pose, to: Pose, amount: number): Pose {
  const t = smoothstep(amount)
  const pair = (a: [number, number], b: [number, number]): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
  return {
    lean: lerp(from.lean, to.lean, t),
    hip: lerp(from.hip, to.hip, t),
    armL: pair(from.armL, to.armL),
    armR: pair(from.armR, to.armR),
    legL: pair(from.legL, to.legL),
    legR: pair(from.legR, to.legR),
  }
}

/** Pessoa articulada, com os pés em (x, y) e `size` de altura. `facing` -1 olha para a esquerda. */
export function drawFigure(context: Context, x: number, y: number, size: number, pose: Pose, style: FigureStyle, facing = 1) {
  const unit = size
  const thigh = unit * 0.24
  const shin = unit * 0.24
  const upperArm = unit * 0.15
  const foreArm = unit * 0.15
  const torso = unit * 0.3
  const socks = style.socks ?? style.skin
  const shoes = style.shoes ?? '#1b1b22'

  context.save()
  context.translate(x, y - thigh - shin - unit * 0.02 + pose.hip * unit)
  context.scale(facing, 1)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  const limb = (fromX: number, fromY: number, angle: number, length: number, width: number, color: string) => {
    const toX = fromX + Math.sin(angle) * length
    const toY = fromY + Math.cos(angle) * length
    context.strokeStyle = color
    context.lineWidth = width
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.lineTo(toX, toY)
    context.stroke()
    return [toX, toY] as const
  }
  const leg = ([hip, knee]: [number, number], back: boolean) => {
    const tone = back ? -0.28 : 0
    const [kneeX, kneeY] = limb(0, 0, hip, thigh, unit * 0.082, shade(style.skin, tone))
    limb(0, 0, hip, thigh * 0.62, unit * 0.115, shade(style.shorts, tone))
    const [footX, footY] = limb(kneeX, kneeY, hip + knee, shin, unit * 0.066, shade(socks, tone))
    limb(footX, footY, hip + knee + Math.PI / 2 - 0.1, unit * 0.062, unit * 0.056, shade(shoes, tone))
  }
  const shoulderX = Math.sin(pose.lean) * torso
  const shoulderY = -Math.cos(pose.lean) * torso
  const arm = ([shoulder, elbow]: [number, number], back: boolean) => {
    const tone = back ? -0.28 : 0
    const [elbowX, elbowY] = limb(shoulderX, shoulderY + unit * 0.03, shoulder, upperArm, unit * 0.058, shade(style.skin, tone))
    limb(shoulderX, shoulderY + unit * 0.03, shoulder, upperArm * (style.sleeve === 'long' ? 1 : 0.62), unit * 0.078, shade(style.shirt, tone))
    const [handX, handY] = limb(elbowX, elbowY, shoulder + elbow, foreArm, unit * 0.05, shade(style.sleeve === 'long' ? style.shirt : style.skin, tone))
    context.fillStyle = shade(style.skin, tone)
    context.beginPath()
    context.arc(handX, handY, unit * 0.03, 0, TAU)
    context.fill()
  }

  leg(pose.legR, true)
  arm(pose.armR, true)
  leg(pose.legL, false)

  context.save()
  context.rotate(pose.lean)
  context.fillStyle = style.shirt
  context.beginPath()
  context.moveTo(-unit * 0.068, unit * 0.02)
  context.quadraticCurveTo(-unit * 0.062, -torso * 0.5, -unit * 0.092, -torso * 0.96)
  context.quadraticCurveTo(0, -torso * 1.12, unit * 0.092, -torso * 0.96)
  context.quadraticCurveTo(unit * 0.07, -torso * 0.5, unit * 0.068, unit * 0.02)
  context.closePath()
  context.fill()
  context.fillStyle = 'rgba(0,0,0,0.13)'
  context.fillRect(-unit * 0.075, -torso * 0.92, unit * 0.05, torso * 0.93)
  if (style.number) {
    context.save()
    context.scale(facing, 1)
    context.fillStyle = style.numberColor ?? '#ffffff'
    context.font = `800 ${unit * 0.13}px system-ui, sans-serif`
    context.textAlign = 'center'
    context.fillText(style.number, 0, -torso * 0.4)
    context.restore()
  }
  context.fillStyle = shade(style.skin, -0.12)
  context.fillRect(-unit * 0.024, -torso - unit * 0.05, unit * 0.048, unit * 0.07)
  context.fillStyle = style.skin
  context.beginPath()
  context.ellipse(unit * 0.008, -torso - unit * 0.1, unit * 0.057, unit * 0.07, 0, 0, TAU)
  context.fill()
  context.fillStyle = style.hair ?? '#231815'
  context.beginPath()
  context.ellipse(-unit * 0.008, -torso - unit * 0.122, unit * 0.061, unit * 0.056, -0.25, Math.PI * 0.92, TAU * 0.99)
  context.fill()
  context.restore()

  arm(pose.armL, false)
  context.restore()
}

/* ── Multidão ─────────────────────────────────────────────────────────────── */

type CrowdOptions = {
  random: () => number
  colors: readonly string[]
  /** Raio da cabeça em pixels, no computador. */
  size?: number
  rows?: number
}

/**
 * Torcida em fileiras que pulam. Cada fileira é um bitmap repetido em duas
 * metades fora de fase, então mil pessoas custam poucas imagens por quadro.
 */
export function createCrowd({ random, colors, size = 9, rows = 4 }: CrowdOptions) {
  const people = Array.from({ length: rows * 2 }, () => Array.from({ length: 20 }, () => ({
    x: random(),
    y: random(),
    color: colors[Math.floor(random() * colors.length)],
    skin: ['#f0c8a0', '#d9a273', '#a86d43', '#6f4326', '#3f2618'][Math.floor(random() * 5)],
    hair: ['#1c1512', '#3a2417', '#6b4526', '#b98544', '#26201f'][Math.floor(random() * 5)],
    arms: random() < 0.34,
  })))
  const tile = size * 44
  const sprites = people.map((group, index) => createSprite(tile, size * 9, (context) => {
    const tone = -0.42 + (Math.floor(index / 2) / Math.max(1, rows - 1)) * 0.4
    group.forEach((person, order) => {
      const x = -tile / 2 + ((order + 0.5 + (person.x - 0.5) * 0.5) / group.length) * tile
      const y = (person.y - 0.5) * size * 0.9
      context.fillStyle = shade(person.color, tone)
      context.beginPath()
      context.ellipse(x, y + size * 2.6, size * 1.05, size * 1.9, 0, 0, TAU)
      context.fill()
      context.strokeStyle = shade(person.skin, tone)
      context.lineCap = 'round'
      context.lineWidth = size * 0.42
      if (person.arms) {
        context.beginPath()
        context.moveTo(x - size * 0.9, y + size * 1.4)
        context.lineTo(x - size * 1.15, y - size * 1.3)
        context.moveTo(x + size * 0.9, y + size * 1.4)
        context.lineTo(x + size * 1.15, y - size * 1.5)
        context.stroke()
      }
      context.fillStyle = shade(person.skin, tone)
      context.beginPath()
      context.arc(x, y, size * 0.72, 0, TAU)
      context.fill()
      context.fillStyle = shade(person.hair, tone * 0.6)
      context.beginPath()
      context.arc(x, y - size * 0.14, size * 0.74, Math.PI, TAU)
      context.fill()
    })
  }))

  return {
    /** `top` é a altura da fileira do fundo (cada uma ocupa 2,5 × size); `energy` de 0 (parada) a 1 (pulando). */
    draw(context: Context, left: number, top: number, width: number, time: number, energy = 0.5, scale = 1) {
      const step = size * 2.5 * scale
      for (let row = 0; row < rows; row += 1) {
        const depth = 0.72 + (row / Math.max(1, rows - 1)) * 0.28
        const rowTile = tile * scale * depth
        for (let half = 0; half < 2; half += 1) {
          const wave = Math.sin(time * (4.6 + half * 0.7) + row * 1.1 + half * 2.4)
          const y = top + row * step + size * scale * 2 - Math.max(0, wave) * size * scale * energy
          let index = 0
          for (let x = left + rowTile * (0.5 - ((row * 0.37 + half * 0.5) % 1)); x < left + width + rowTile / 2; x += rowTile) {
            const ripple = Math.sin(time * 2.1 - index * 1.3) * size * scale * 0.35 * energy
            sprites[row * 2 + half](context, x, y + ripple, scale * depth)
            index += 1
          }
        }
      }
    },
  }
}

/* ── Partículas ───────────────────────────────────────────────────────────── */

type Spark = { x: number; y: number; vx: number; vy: number; life: number; ttl: number; color: string; size: number }
type Rocket = { x: number; y: number; vy: number; targetY: number; color: string; power: number }

/** Fogos com subida, explosão e rastro. Chame `launch` quando quiser; medidas em pixels. */
export function createFireworks(random: () => number, colors: readonly string[]) {
  const sparks: Spark[] = []
  const rockets: Rocket[] = []
  const burst = (x: number, y: number, color: string, power: number) => {
    const count = Math.round(46 + random() * 26)
    const ring = random() < 0.35
    const second = colors[Math.floor(random() * colors.length)]
    for (let index = 0; index < count && sparks.length < 520; index += 1) {
      const angle = (index / count) * TAU + random() * 0.1
      const speed = power * (ring ? 0.92 + random() * 0.1 : 0.25 + Math.sqrt(random()) * 0.8)
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0, ttl: 1.1 + random() * 0.9, color: index % 3 ? color : second, size: 1.2 + random() * 1.3,
      })
    }
  }
  return {
    launch(x: number, floorY: number, targetY: number, power = 190) {
      rockets.push({ x, y: floorY, vy: -(floorY - targetY) * 1.35, targetY, power, color: colors[Math.floor(random() * colors.length)] })
    },
    burst,
    update(delta: number) {
      for (let index = rockets.length - 1; index >= 0; index -= 1) {
        const rocket = rockets[index]
        rocket.y += rocket.vy * delta
        rocket.vy *= Math.exp(-0.55 * delta)
        if (rocket.y <= rocket.targetY || rocket.vy > -30) {
          burst(rocket.x, rocket.y, rocket.color, rocket.power)
          rockets.splice(index, 1)
        }
      }
      for (let index = sparks.length - 1; index >= 0; index -= 1) {
        const spark = sparks[index]
        const drag = Math.exp(-1.9 * delta)
        spark.vx *= drag
        spark.vy = spark.vy * drag + 70 * delta
        spark.x += spark.vx * delta
        spark.y += spark.vy * delta
        spark.life += delta
        if (spark.life > spark.ttl) sparks.splice(index, 1)
      }
    },
    draw(context: Context) {
      const previous = context.globalCompositeOperation
      context.globalCompositeOperation = 'lighter'
      context.lineCap = 'round'
      rockets.forEach((rocket) => {
        context.strokeStyle = withAlpha(rocket.color, 0.8)
        context.lineWidth = 2.2
        context.beginPath()
        context.moveTo(rocket.x, rocket.y)
        context.lineTo(rocket.x, rocket.y + 26)
        context.stroke()
      })
      sparks.forEach((spark) => {
        const fade = 1 - spark.life / spark.ttl
        context.strokeStyle = withAlpha(spark.color, clamp(fade * 1.25))
        context.lineWidth = spark.size * (0.5 + fade)
        context.beginPath()
        context.moveTo(spark.x, spark.y)
        context.lineTo(spark.x - spark.vx * 0.07, spark.y - spark.vy * 0.07)
        context.stroke()
      })
      context.globalCompositeOperation = previous
    },
  }
}

type FallingOptions = {
  random: () => number
  count: number
  /** Desenha uma peça centrada em (0, 0), com cerca de 10 px. */
  draw: (context: Context, index: number) => void
  speed?: [number, number]
  sway?: number
  /** Gira em 3D, como papel picado. */
  flip?: boolean
  size?: [number, number]
  wind?: number
}

/** Coisas caindo sem parar: papel picado, pétalas, neve, folhas. `speed` em alturas de tela por segundo. */
export function createFalling({ random, count, draw, speed = [0.05, 0.12], sway = 0.02, flip = false, size = [0.6, 1.4], wind = 0 }: FallingOptions) {
  const pieces = Array.from({ length: count }, (_, index) => ({
    index,
    x: random(),
    y: random(),
    speed: lerp(speed[0], speed[1], random()),
    size: lerp(size[0], size[1], random()),
    phase: random() * TAU,
    spin: (random() - 0.5) * 3,
  }))
  let time = 0
  let boost = 0
  return {
    /** Um sopro que acelera tudo por um instante. */
    gust() {
      boost = 1
    },
    update(delta: number) {
      time += delta
      boost *= Math.exp(-0.8 * delta)
      pieces.forEach((piece) => {
        piece.y += piece.speed * (1 + boost * 2) * delta
        piece.x += (wind + boost * 0.12) * piece.size * delta
        if (piece.y > 1.06) piece.y -= 1.12
        if (piece.x > 1.06) piece.x -= 1.12
        if (piece.x < -0.06) piece.x += 1.12
      })
    },
    draw(context: Context, viewport: LivingSceneViewport) {
      const visible = Math.round(pieces.length * viewport.density)
      for (let order = 0; order < visible; order += 1) {
        const piece = pieces[order]
        context.save()
        context.translate(
          (piece.x + Math.sin(time * 1.1 + piece.phase) * sway) * viewport.width,
          piece.y * viewport.height,
        )
        context.rotate(piece.phase + time * piece.spin)
        context.scale(piece.size, piece.size * (flip ? Math.cos(time * 3.4 + piece.phase) : 1))
        draw(context, piece.index)
        context.restore()
      }
    },
  }
}

/* ── Paisagem ─────────────────────────────────────────────────────────────── */

export function createClouds(random: () => number, color: string, count = 5, shadow = 'rgba(40,60,110,0.12)') {
  const clouds = Array.from({ length: count }, (_, index) => {
    const lobes = Array.from({ length: 9 }, (_, lobe) => ({
      x: (lobe / 8 - 0.5) * 210 + (random() - 0.5) * 20,
      y: -Math.sin((lobe / 8) * Math.PI) * (18 + random() * 28) + 14,
      r: 24 + Math.sin((lobe / 8) * Math.PI) * 26 + random() * 10,
    }))
    const paint = (context: Context) => {
      context.beginPath()
      lobes.forEach(({ x, y, r }) => {
        context.moveTo(x + r, y)
        context.arc(x, y, r, 0, TAU)
      })
    }
    return {
      x: (index + random() * 0.7) / count,
      y: random(),
      scale: 0.55 + random() * 0.75,
      speed: 0.004 + random() * 0.007,
      sprite: createSprite(320, 180, (context) => {
        context.save()
        context.beginPath()
        context.rect(-160, -90, 320, 126)
        context.clip()
        paint(context)
        context.fillStyle = color
        context.fill()
        context.clip()
        context.fillStyle = shadow
        context.fillRect(-160, 12, 320, 60)
        context.restore()
      }),
    }
  })
  return {
    draw(context: Context, viewport: LivingSceneViewport, time: number, top: number, bottom: number, alpha = 1, scale = 1) {
      clouds.forEach((cloud) => {
        const x = (((cloud.x + time * cloud.speed) % 1.3) - 0.15) * viewport.width
        const y = lerp(top, bottom, cloud.y)
        cloud.sprite(context, x, y, cloud.scale * scale * (0.6 + viewport.density * 0.4), 0, alpha)
      })
    },
  }
}

/** Faixas de luz que se mexem na superfície da água, entre `top` e `bottom`. */
export function drawWaterGlints(context: Context, left: number, top: number, width: number, bottom: number, time: number, color: string, density = 1) {
  const rows = Math.round(16 * density)
  context.lineCap = 'round'
  for (let row = 0; row < rows; row += 1) {
    const depth = row / rows
    const y = top + (bottom - top) * depth ** 1.5 + 3
    const count = Math.round(5 + (1 - depth) * 7)
    for (let index = 0; index < count; index += 1) {
      const seed = Math.sin(row * 91.7 + index * 47.3) * 43758.5
      const place = seed - Math.floor(seed)
      const pulse = Math.sin(time * (0.9 + place) + seed)
      if (pulse < 0) continue
      const length = (14 + depth * 74) * (0.4 + pulse * 0.6)
      const x = left + ((place + time * 0.006 * (row % 2 ? 1 : -1) + 1) % 1) * width
      context.strokeStyle = withAlpha(color, pulse * (0.16 + depth * 0.3))
      context.lineWidth = 1 + depth * 2.4
      context.beginPath()
      context.moveTo(x - length / 2, y)
      context.lineTo(x + length / 2, y)
      context.stroke()
    }
  }
}

/** Cordilheira ou colina: devolve o caminho fechado até `base`. */
export function ridgePath(context: Context, width: number, base: number, height: number, seed: number, detail = 1, left = 0) {
  context.beginPath()
  context.moveTo(left, base)
  const step = Math.max(4, 9 / detail)
  for (let x = left; x <= width + step; x += step) {
    const u = x / width
    const y = Math.sin(u * 5.1 * detail + seed) * 0.32
      + Math.sin(u * 11.7 * detail + seed * 2.3) * 0.2
      + Math.sin(u * 27.3 * detail + seed * 4.1) * 0.08
    context.lineTo(x, base - height * (0.55 + y))
  }
  context.lineTo(width + step, base)
  context.closePath()
}
