import { createLayer, createSprite, drawGlow, fillGradient, shade, walkPose, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GREEN = '#00e05a'
const GLYPHS = [...'0123456789ｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ+*:=<>']
const TONES = ['#02331a', '#04532a', '#067a37', '#0aab48', '#1fdc66', '#7dffab', '#eafff2']
const CELL = 32
const FORM_CYCLE = 17
const STAR_POINTS = 230

type Mote = { fromX: number; fromY: number; toX: number; toY: number; angle: number; speed: number; glyph: number; delay: number }
type Segment = [number, number, number, number, number]

const noise = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return value - Math.floor(value)
}

/** Chuva de código em camadas, da qual surgem um rosto e uma pessoa caminhando. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop)
    const drawGlyph = createGlyphs()
    const glow = createGlowMap()
    const strip = (length: number, size: number, soft: boolean) => createSprite(size, length * size, (context) => {
      for (let row = 0; row < length; row += 1) {
        const light = (row + 1) / length
        const tone = row === length - 1 && !soft ? 5 : Math.min(5, Math.floor(1 + light * 4))
        context.globalAlpha = light ** 1.3
        drawGlyph(context, Math.floor(random() * GLYPHS.length), tone, -size / 2, (row - length / 2) * size, size)
      }
    }, 1)
    const farStrips = Array.from({ length: 6 }, (_, index) => strip(20 + index * 2, 10, true))
    const nearStrips = Array.from({ length: 7 }, (_, index) => strip(9 + index, 40, false))
    const far = Array.from({ length: 84 }, (_, index) => ({ x: (index + random()) / 84, y: random(), speed: 0.045 + random() * 0.05, kind: index % 6 }))
    const near = Array.from({ length: 11 }, (_, index) => ({ x: (index + 0.2 + random() * 0.6) / 11, y: random(), speed: 0.11 + random() * 0.08, kind: index % 7, size: 0.8 + random() * 0.7 }))
    const columns = Array.from({ length: 190 }, () => ({
      speed: 5 + random() * 8,
      drops: [random(), random()],
      length: 11 + random() * 20,
      power: 0.62 + random() * 0.38,
    }))
    const motes: Mote[] = Array.from({ length: STAR_POINTS }, (_, index) => {
      const point = starPoint(index)
      return {
        fromX: random(), fromY: random() * 1.1 - 0.1, toX: point.x, toY: point.y,
        angle: Math.atan2(point.y, point.x) + (random() - 0.5) * 0.7, speed: 0.35 + random() * 0.65,
        glyph: Math.floor(random() * GLYPHS.length), delay: random() * 0.35,
      }
    })

    let time = 0
    let fall = 40
    let depth = 0
    let ring = 9
    let wave = 2
    let refuse = 0
    let star = -1
    let grand = false

    return {
      resize() {},
      update(delta) {
        time += delta
        refuse *= Math.exp(-0.75 * delta)
        // No erro a chuva hesita e sobe um pouco antes de voltar a cair.
        const flow = 1 - Math.min(1, refuse * 1.3) * 1.35
        fall += delta * flow
        depth += delta * (0.16 + (star >= 0 ? 0.3 : 0))
        ring += delta
        wave += delta
        if (wave > 11) {
          wave = 0
          emitAudioEvent?.({ cue: 'drone-scan', x: 0.5, intensity: 0.15 })
        }
        if (star >= 0) {
          star += delta
          if (star > (grand ? 6 : 3.7)) star = -1
        }
      },
      react(moment) {
        if (moment === 'card-open') ring = 0
        if (moment === 'wrong') refuse = 1
        if (moment === 'correct' || moment === 'game-end') {
          star = 0
          grand = moment === 'game-end'
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        backdrop.draw(context, viewport)

        const holdUntil = grand ? 4 : 2.1
        const gather = star < 0 ? 0 : smoothstep(star / 0.7) * (1 - smoothstep((star - holdUntil) / 1.4))
        const size = Math.max(11, 17 * scale)
        const across = Math.min(columns.length, Math.ceil(width / size))
        const down = Math.ceil(height / size)

        // Figura da vez: rosto, depois alguém caminhando.
        const clock = time + 4.2
        const local = wrap(clock, FORM_CYCLE)
        const walker = Math.floor(clock / FORM_CYCLE) % 2 === 1
        const presence = smoothstep(local / 3) * (1 - smoothstep((local - 12.5) / 3)) * (1 - gather)
        const wide = width > height
        const formHeight = Math.min(height * 0.84, width * (walker ? 1.5 : 1.2))
        const formX = walker
          ? lerp(0.1, 0.92, local / FORM_CYCLE) * width
          : width * (wide ? [0.5, 0.66, 0.34][Math.floor(clock / FORM_CYCLE / 2) % 3] : 0.5)
        const formY = height * 0.5
        const yaw = Math.sin(time * 0.42) * 0.42 + Math.sin(time * 9) * 0.34 * refuse
        const blink = smoothstep(Math.abs(wrap(time, 4.3) - 0.16) / 0.13)
        const body = walker ? bodySegments(time * 2.6, refuse) : null
        const half = formHeight * (walker ? 0.3 : 0.46)

        const visibleFar = Math.round(far.length * viewport.density)
        for (let index = 0; index < visibleFar; index += 1) {
          const drop = far[index]
          farStrips[drop.kind](context, drop.x * width, (wrap(drop.y + fall * drop.speed) * 1.6 - 0.3) * height, scale, 0, 0.55 * (1 - presence * 0.4))
        }
        drawCorridor(context, viewport, depth, time, 1 - presence * 0.75)
        if (presence > 0.02) {
          glow.draw(context, formX, formY, half, formHeight / 2, presence, (u, v) => (body ? bodyLight(body, u, v) : faceLight(u, v, yaw, blink, refuse)))
        }

        const waveAt = wave * 0.34 - 0.25
        const ringAt = ring * 0.62
        for (let column = 0; column < across; column += 1) {
          const stream = columns[column]
          const x = column * size
          const cycle = down + stream.length + 12
          const headA = wrap(fall * stream.speed + stream.drops[0] * cycle, cycle)
          const headB = wrap(headA + cycle * (0.42 + stream.drops[1] * 0.16), cycle)
          const inside = presence > 0.02 && Math.abs(x + size / 2 - formX) < half
          for (let row = 0; row < down; row += 1) {
            const gapA = headA - row
            const gapB = headB - row
            const gap = gapA >= 0 && (gapB < 0 || gapA < gapB) ? gapA : gapB
            let light = 0
            if (gap >= 0 && gap < stream.length) light = gap < 1 ? 1 : (1 - gap / stream.length) ** 1.35 * 0.72 * stream.power
            light *= 1 - gather * 0.62
            const y = row * size
            const grain = noise(column, row)
            if (inside) {
              const u = (x + size / 2 - formX) / (formHeight / 2)
              const v = (y + size / 2 - formY) / (formHeight / 2)
              const form = body ? bodyLight(body, u, v) : faceLight(u, v, yaw, blink, refuse)
              if (form > 0) {
                const shown = smoothstep((presence * 1.5 - grain * 0.5 - (v + 1) * 0.12) * 1.6)
                light = lerp(light, form * (0.86 + light * 0.22), shown)
              } else light *= 1 - presence * 0.45
            }
            if (wave < 4.4) {
              const off = (x / width) * 0.75 + (y / height) * 0.4 - waveAt
              if (off > -0.16 && off < 0.05) light = Math.max(light, (off < 0 ? 1 + off / 0.16 : 1 - off / 0.05) * 0.5 * (0.5 + grain * 0.5))
            }
            if (ring < 1.8) {
              const off = Math.hypot(x / width - 0.5, (y / height - 0.5) * 0.7) - ringAt
              if (off > -0.12 && off < 0.02) light = Math.max(light, (1 + off / 0.12) * 0.75 * (1 - ring / 1.8))
            }
            if (light < 0.1) continue
            const glyph = Math.floor((grain * 97 + Math.floor(time * (0.25 + grain * 0.9) + grain * 7) * 13) % GLYPHS.length)
            drawGlyph(context, glyph, Math.min(6, Math.floor(light * 6.6)), x, y, size)
          }
        }

        near.forEach((drop) => {
          const tall = (9 + drop.kind) * 40 * drop.size * scale
          const y = wrap(drop.y + fall * drop.speed) * (height + tall * 2) - tall
          nearStrips[drop.kind](context, drop.x * width, y, drop.size * scale, 0, 0.3 * (1 - gather * 0.5))
        })

        if (star >= 0) drawStar(context, viewport, motes, drawGlyph, star, holdUntil, grand)
      },
    }
  },
}

/** Todos os caracteres em todos os tons, num só bitmap. */
function createGlyphs() {
  const canvas = document.createElement('canvas')
  canvas.width = GLYPHS.length * CELL
  canvas.height = TONES.length * CELL
  const surface = canvas.getContext('2d')
  if (surface) {
    surface.textAlign = 'center'
    surface.textBaseline = 'middle'
    surface.font = `700 ${CELL * 0.8}px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", monospace`
    TONES.forEach((tone, row) => GLYPHS.forEach((glyph, column) => {
      const x = (column + 0.5) * CELL
      const y = (row + 0.5) * CELL
      if (row > 4) drawGlow(surface, x, y, CELL * 0.5, GREEN, 0.5)
      surface.fillStyle = tone
      surface.fillText(glyph, x, y + 1, CELL * 0.9)
    }))
  }
  return (context: Context, glyph: number, tone: number, x: number, y: number, size: number) => {
    context.drawImage(canvas, glyph * CELL, tone * CELL, CELL, CELL, x, y, size, size)
  }
}

const MAP_WIDTH = 72
const MAP_HEIGHT = 104
const MAP_TONES = Array.from({ length: 21 }, (_, index) => {
  const light = index / 20
  return withAlpha(shade(GREEN, Math.max(0, light - 0.62) * 1.5), light ** 1.4 * 0.78)
})

/** Volume luminoso da figura atrás das letras: calculado pequeno e ampliado, fica macio. */
function createGlowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = MAP_WIDTH
  canvas.height = MAP_HEIGHT
  const surface = canvas.getContext('2d')
  return {
    draw(context: Context, x: number, y: number, halfWidth: number, halfHeight: number, alpha: number, lightAt: (u: number, v: number) => number) {
      if (!surface) return
      surface.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT)
      const ratio = halfWidth / halfHeight
      for (let row = 0; row < MAP_HEIGHT; row += 1) {
        const v = ((row + 0.5) / MAP_HEIGHT) * 2 - 1
        for (let column = 0; column < MAP_WIDTH; column += 1) {
          const light = lightAt((((column + 0.5) / MAP_WIDTH) * 2 - 1) * ratio, v)
          if (light < 0.05) continue
          surface.fillStyle = MAP_TONES[Math.round(light * 20)]
          surface.fillRect(column, row, 1, 1)
        }
      }
      context.save()
      context.globalAlpha = alpha
      context.imageSmoothingQuality = 'medium'
      context.drawImage(canvas, x - halfWidth, y - halfHeight, halfWidth * 2, halfHeight * 2)
      context.restore()
    },
  }
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, 0, 0, width, height, [[0, '#000502'], [0.5, '#00180b'], [1, '#000402']])
  drawGlow(context, width / 2, height * 0.48, Math.max(width, height) * 0.5, '#008a3c', 0.26)
}

/** Corredor de linhas que se aproxima devagar. */
function drawCorridor(context: Context, { width, height }: LivingSceneViewport, depth: number, time: number, strength: number) {
  const x = width * (0.5 + Math.sin(time * 0.11) * 0.05)
  const y = height * (0.48 + Math.cos(time * 0.09) * 0.03)
  const corner = (near: number, u: number, v: number) => [x + (u * width * 0.62 + width / 2 - x) * near, y + (v * height * 0.62 + height / 2 - y) * near] as const
  context.lineWidth = 1.5
  context.strokeStyle = withAlpha(GREEN, 0.2 * strength)
  context.beginPath()
  for (let line = -4; line <= 4; line += 1) {
    const u = line / 4
    ;[[u, 1], [u, -1], [1, u], [-1, u]].forEach(([a, b]) => {
      context.moveTo(...corner(0.07, a, b))
      context.lineTo(...corner(1.2, a, b))
    })
  }
  context.stroke()
  const shift = wrap(depth)
  for (let gate = 0; gate < 11; gate += 1) {
    const near = 1 / (gate + 1.02 - shift)
    if (near > 1.5) continue
    const fade = clamp((11 - gate + shift) / 3) * clamp((1.5 - near) * 3)
    const [left, top] = corner(near, -1, -1)
    const [right, bottom] = corner(near, 1, 1)
    context.strokeStyle = withAlpha(GREEN, fade * strength * (0.2 + near * 0.3))
    context.lineWidth = 1 + near * 2.4
    context.strokeRect(left, top, right - left, bottom - top)
  }
}

const bump = (x: number, y: number, radiusX: number, radiusY: number) => Math.max(0, 1 - (x / radiusX) ** 2 - (y / radiusY) ** 2)

/** Luz de um rosto genérico num ponto; 0 é fora dele. A cabeça gira com `yaw`. */
function faceLight(u: number, v: number, yaw: number, open: number, upset: number) {
  const y = v + 0.12
  const jaw = y > 0.1 ? 1 - ((y - 0.1) / 0.74) ** 2 * 0.36 : 1
  const wide = 0.56 * jaw
  const dome = 1 - (u / wide) ** 2 - (y / (y < 0 ? 0.78 : 0.82)) ** 2
  if (dome <= 0) {
    const ear = bump(Math.abs(u) - 0.55, y - 0.02, 0.075, 0.16)
    if (ear > 0) return 0.2 + ear * 0.22
    // Pescoço e ombros, que se perdem na chuva.
    if (v < 0.5) return 0
    const side = Math.abs(u)
    if (side > 0.24 && v < 0.78 + (side - 0.24) ** 1.5 * 0.42) return 0
    return (0.2 + 0.22 * clamp(1 - Math.abs(u + 0.2))) * (1 - smoothstep((v - 0.8) / 0.2))
  }
  const z = Math.sqrt(dome)
  const x = (u / wide) * Math.cos(yaw) - z * Math.sin(yaw)
  const side = Math.abs(x)
  let light = 0.24 + z * 0.3 + clamp(-u * 0.5 - y * 0.24) * 0.5 + (1 - z) ** 4 * 0.3
  // Cabelo curto repartido de lado.
  const hairline = -0.42 + (x - 0.25) ** 2 * 0.34 - (side > 0.86 ? -0.34 : 0)
  if (y < hairline) return clamp(0.16 + z * 0.12 + Math.sin(x * 26 + y * 9) * 0.07 + clamp(-u - y - 0.5) * 0.34 + (1 - z) ** 3 * 0.24, 0.09, 1)
  light -= bump(side - 0.42, y + 0.05, 0.3, 0.12) * 0.3
  light += bump(side - 0.42, y + 0.035, 0.22, 0.012 + 0.052 * open) * 0.8 * open
  light -= bump(side - 0.42, y + 0.035, 0.07, 0.055) * 0.95 * open
  light -= bump(side - 0.42, y + 0.035 + 0.05 * open, 0.25, 0.02) * 0.3
  light -= bump(side - 0.43, y + 0.21 - (side - 0.43) * 0.1 * (1 - upset * 4), 0.27, 0.035) * 0.42
  light += bump(x + 0.02, y - 0.1, 0.07, 0.24) * 0.24 + bump(x, y - 0.25, 0.12, 0.075) * 0.24
  light -= bump(x - 0.13, y - 0.14, 0.07, 0.22) * 0.2
  light -= bump(side - 0.08, y - 0.325, 0.08, 0.03) * 0.42
  light += bump(side - 0.58, y - 0.2, 0.24, 0.16) * 0.14
  const smile = y - 0.49 + (0.1 - upset * 0.26) * x * x * 2.6
  light += bump(x, smile, 0.3, 0.075) * 0.24
  light -= bump(x, smile, 0.34, 0.018) * 0.6
  light -= bump(x, y - 0.6, 0.2, 0.035) * 0.16
  return clamp(light, 0.09, 1)
}

/** Ossos da pessoa caminhando, no espaço -1..1 da figura. */
function bodySegments(phase: number, slump: number): Segment[] {
  const pose = walkPose(phase)
  const hipY = 0.02 + pose.hip * 2
  const lean = pose.lean + 0.03 + slump * 0.45
  const shoulderX = Math.sin(lean) * 0.52
  const shoulderY = hipY - Math.cos(lean) * 0.52
  const limb = (x: number, y: number, [first, second]: [number, number], lengths: [number, number], thick: number): Segment[] => {
    const midX = x + Math.sin(first) * lengths[0]
    const midY = y + Math.cos(first) * lengths[0]
    return [
      [x, y, midX, midY, thick],
      [midX, midY, midX + Math.sin(first + second) * lengths[1], midY + Math.cos(first + second) * lengths[1], thick * 0.78],
    ]
  }
  const legs = [pose.legL, pose.legR].flatMap((angles) => {
    const [thigh, shin] = limb(0, hipY, angles, [0.45, 0.43], 0.098)
    return [thigh, shin, [shin[2], shin[3], shin[2] + 0.12, shin[3] + 0.01, 0.05] as Segment]
  })
  const headX = shoulderX + Math.sin(lean * 1.6) * 0.2
  return [
    [0, hipY, shoulderX * 0.94, shoulderY + 0.07, 0.15],
    [shoulderX - 0.02, shoulderY + 0.07, shoulderX + 0.02, shoulderY + 0.07, 0.17],
    [headX, shoulderY - 0.17, headX + 0.015, shoulderY - 0.23, 0.115],
    [shoulderX, shoulderY, headX, shoulderY - 0.12, 0.06],
    ...legs,
    ...limb(shoulderX, shoulderY + 0.05, pose.armL, [0.29, 0.28], 0.07),
    ...limb(shoulderX, shoulderY + 0.05, pose.armR, [0.29, 0.28], 0.07),
  ]
}

function bodyLight(segments: Segment[], u: number, v: number) {
  let best = 0
  for (let index = 0; index < segments.length; index += 1) {
    const [ax, ay, bx, by, radius] = segments[index]
    const dx = bx - ax
    const dy = by - ay
    const t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))
    const distance = Math.hypot(u - ax - dx * t, v - ay - dy * t) / radius
    if (distance < 1) best = Math.max(best, 0.42 + (1 - distance) * 0.36 + clamp((ax + dx * t - u) / radius) * 0.3)
  }
  return clamp(best)
}

/** Pontos do contorno e do miolo de uma estrela de raio 1. */
function starPoint(index: number) {
  const layer = index < 120 ? 1 : index < 190 ? 0.66 : 0.3
  const start = index < 120 ? 0 : index < 190 ? 120 : 190
  const total = index < 120 ? 120 : index < 190 ? 70 : STAR_POINTS - 190
  const along = ((index - start) / total) * 10
  const corner = (at: number) => {
    const radius = (at % 2 ? 0.45 : 1) * layer
    const angle = -Math.PI / 2 + (at / 10) * TAU
    return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const
  }
  const from = corner(Math.floor(along))
  const to = corner((Math.floor(along) + 1) % 10)
  return { x: lerp(from[0], to[0], along % 1), y: lerp(from[1], to[1], along % 1) }
}

/** O código se junta numa estrela, pulsa e se espalha em anéis. */
function drawStar(context: Context, viewport: LivingSceneViewport, motes: Mote[], drawGlyph: ReturnType<typeof createGlyphs>, age: number, hold: number, grand: boolean) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const middle = height * 0.48
  const radius = Math.min(width * 0.42, height * (grand ? 0.44 : 0.38))
  const burst = Math.max(0, age - hold)
  const spread = 1 - Math.exp(-burst * 1.9)
  const formed = smoothstep((age - 0.35) / 0.7)
  const pulse = 1 + Math.sin(age * 5) * 0.025 * formed
  const glow = formed * (1 - smoothstep(burst / 1.1))
  drawGlow(context, width / 2, middle, radius * (1.5 + spread * 1.4), GREEN, glow * 0.6)
  if (burst > 0 && burst < 1.5) {
    for (let echo = 0; echo < (grand ? 3 : 2); echo += 1) {
      const reach = clamp((burst - echo * 0.18) / 1.3)
      if (!reach) continue
      context.strokeStyle = withAlpha('#7dffab', (1 - reach) * 0.55)
      context.lineWidth = (1 + (1 - reach) * 7) * scale
      context.beginPath()
      context.arc(width / 2, middle, radius * 0.5 + reach * Math.hypot(width, height) * 0.5, 0, TAU)
      context.stroke()
    }
  }
  const turn = Math.sin(age * 1.1) * 0.12
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const alpha = 1 - smoothstep((burst - 0.5) / 1.1)
  if (alpha <= 0) return
  context.save()
  context.globalAlpha = alpha
  motes.forEach((mote) => {
    const travel = smoothstep((age - mote.delay) / 0.75)
    const starX = width / 2 + (mote.toX * cos - mote.toY * sin) * radius * pulse
    const starY = middle + (mote.toX * sin + mote.toY * cos) * radius * pulse
    const x = lerp(mote.fromX * width, starX, travel) + Math.cos(mote.angle) * spread * mote.speed * width * 0.55
    const y = lerp((mote.fromY + age * 0.25) * height, starY, travel) + Math.sin(mote.angle) * spread * mote.speed * width * 0.45 + burst * burst * 90 * scale
    const size = lerp(16, 25, travel) * scale
    const tone = burst > 0.45 ? 4 : travel > 0.9 ? 6 : 5
    drawGlyph(context, (mote.glyph + Math.floor(age * 3 + mote.delay * 20)) % GLYPHS.length, tone, x - size / 2, y - size / 2, size)
  })
  context.restore()
}
