import {
  POSES,
  createClouds,
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  ridgePath,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]
type KoiColors = { body: string; spots: string; marks?: string }

const HORIZON = 0.64
const VERMILION = '#d8412f'
const KOI: readonly KoiColors[] = [
  { body: '#fff6ec', spots: '#ec5424' },
  { body: '#ffb03b', spots: '#ff8a1f' },
  { body: '#fff6ec', spots: '#e23d2b', marks: '#2b2733' },
  { body: '#f7e3c0', spots: '#33303c' },
]
const CARP = ['#2f3550', '#d63a4a', '#2f7fc4', '#3a9b6a'] as const

/** Manhã de primavera: vulcão nevado, torii na água, carpas, grous e trem-bala. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 30)
    const shore = createLayer(paintShore, 30)
    const clouds = createClouds(random, '#ffe9f0', 5, 'rgba(214,120,160,0.2)')
    const torii = createSprite(420, 340, paintTorii)
    const branch = createSprite(660, 520, (context) => paintBranch(context, 3))
    const twig = createSprite(660, 520, (context) => paintBranch(context, 11))
    const petals = createFalling({
      random,
      count: 90,
      flip: true,
      speed: [0.045, 0.12],
      size: [0.7, 1.7],
      sway: 0.03,
      wind: 0.035,
      draw(context, index) {
        context.fillStyle = ['#ffd3e2', '#ffb3cd', '#fff0f5'][index % 3]
        context.beginPath()
        context.moveTo(-6, 0)
        context.bezierCurveTo(-3, -6, 5, -5, 6, -1.5)
        context.lineTo(4, 0)
        context.lineTo(6, 1.5)
        context.bezierCurveTo(5, 5, -3, 6, -6, 0)
        context.fill()
      },
    })
    const koi = Array.from({ length: 7 }, (_, index) => ({
      x: (index + random() * 0.6) / 7,
      y: [0.93, 0.79, 0.87, 0.97, 0.74, 0.9, 0.83][index],
      direction: index % 2 ? -1 : 1,
      speed: 0.03 + random() * 0.025,
      phase: random() * TAU,
      colors: KOI[index % KOI.length],
    }))
    const leaps: Array<{ x: number; y: number; age: number; direction: number; high: number; colors: KoiColors }> = []
    const ripples: Array<{ x: number; y: number; age: number; size: number }> = []
    const drops: Array<{ x: number; y: number; vx: number; vy: number; age: number; floor: number }> = []

    let view: LivingSceneViewport | null = null
    let time = 0
    let gust = 0
    let wind = 0
    let rush = 0
    let nextLeap = 4
    let nextRipple = 0
    let train = 0.05
    let trainDirection = 1
    let flock = 0.25
    let queued = 0

    const splash = (x: number, y: number, power: number) => {
      ripples.push({ x, y, age: 0, size: 1.5 * power }, { x, y, age: -0.25, size: 1.1 * power })
      for (let index = 0; index < 16 * power; index += 1) {
        drops.push({ x, y, vx: (random() - 0.5) * 190 * power, vy: -(110 + random() * 210) * power, age: 0, floor: y + random() * 12 })
      }
    }
    const leap = (high = 1) => {
      if (!view) return
      const x = (0.14 + random() * 0.72) * view.width
      const y = (0.84 + random() * 0.08) * view.height
      leaps.push({ x, y, age: 0, direction: random() < 0.5 ? -1 : 1, high, colors: KOI[Math.floor(random() * KOI.length)] })
      splash(x, y, viewportScale(view) * (0.5 + high * 0.4))
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        rush += delta * (1 + wind * 0.6)
        gust *= Math.exp(-0.5 * delta)
        wind = lerp(wind, gust, 1 - Math.exp(-2.5 * delta))
        petals.update(delta)
        train += delta / 9
        if (train > 1.9) {
          train = 0
          trainDirection *= -1
          emitAudioEvent?.({ cue: 'vehicle-pass', x: trainDirection > 0 ? 0.1 : 0.9, intensity: 0.18 })
        }
        flock += delta / 19
        if (flock > 1.35) flock = 0
        nextLeap -= delta
        if (nextLeap <= 0) {
          leap(queued > 0 ? 1.25 : 0.9)
          queued = Math.max(0, queued - 1)
          nextLeap = queued > 0 ? 0.32 : 7 + random() * 6
        }
        nextRipple -= delta
        if (nextRipple <= 0 && view) {
          ripples.push({ x: random() * view.width, y: (0.72 + random() * 0.26) * view.height, age: 0, size: 0.7 + random() * 0.5 })
          nextRipple = 0.7
        }
        koi.forEach((fish) => {
          fish.x = wrap(fish.x + 0.2 + fish.direction * fish.speed * (1 + wind) * delta, 1.4) - 0.2
        })
        for (let index = leaps.length - 1; index >= 0; index -= 1) {
          const jump = leaps[index]
          jump.age += delta / 1.25
          if (jump.age >= 1 && view) {
            const scale = viewportScale(view)
            splash(jump.x + jump.direction * 150 * scale, jump.y, scale * (0.6 + jump.high * 0.5))
            leaps.splice(index, 1)
          }
        }
        for (let index = ripples.length - 1; index >= 0; index -= 1) {
          ripples[index].age += delta / 2.4
          if (ripples[index].age > 1) ripples.splice(index, 1)
        }
        for (let index = drops.length - 1; index >= 0; index -= 1) {
          const drop = drops[index]
          drop.age += delta
          drop.vy += 520 * delta
          drop.x += drop.vx * delta
          drop.y += drop.vy * delta
          if (drop.vy > 0 && drop.y > drop.floor) drops.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          petals.gust()
          gust = Math.max(gust, 0.5)
        }
        if (moment === 'wrong') leap(0.28)
        if (moment === 'correct' || moment === 'game-end') {
          petals.gust()
          gust = 1.6
          queued = moment === 'correct' ? 6 : 16
          nextLeap = 0
          if (flock > 1) flock = 0
          emitAudioEvent?.({ cue: 'ocean-accent', x: 0.5, intensity: 0.3 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const narrow = width < height
        const drift = Math.sin(time * 0.13)

        backdrop.draw(context, viewport, drift * 5)
        clouds.draw(context, viewport, time, height * 0.3, height * 0.5, 0.88, scale * 0.95)
        drawFlock(context, viewport, flock, time, scale)
        drawTrain(context, viewport, train, trainDirection, scale)
        shore.draw(context, viewport, drift * 10)
        drawWaterGlints(context, 0, height * (HORIZON + 0.015), width, height, time, '#ffffff', 0.8)

        const toriiX = width * (narrow ? 0.6 : 0.665) + drift * 14
        const toriiY = height * 0.8
        const toriiScale = scale * (narrow ? 0.92 : 1.12)
        for (let band = 0; band < 14; band += 1) {
          const top = toriiY + band * 11 * toriiScale
          context.save()
          context.beginPath()
          context.rect(toriiX - 230 * toriiScale, top, 460 * toriiScale, 11 * toriiScale)
          context.clip()
          context.translate(toriiX + Math.sin(time * 1.7 + band * 0.55) * (1 + band * 0.4) * toriiScale, toriiY)
          context.scale(1, -0.62)
          torii(context, 0, -165 * toriiScale, toriiScale, 0, 0.42 - band * 0.026)
          context.restore()
        }
        drawBoat(context, wrap(0.36 + time * 0.012, 1.3) * width - width * 0.15, height * 0.735 + Math.sin(time * 1.2) * 2 * scale, scale, time)
        torii(context, toriiX, toriiY - 165 * toriiScale, toriiScale)
        drawRope(context, toriiX, toriiY, toriiScale, time, wind)

        context.strokeStyle = '#ffffff'
        ripples.forEach((ripple) => {
          if (ripple.age < 0) return
          const depth = 0.5 + (ripple.y / height - HORIZON) * 1.9
          const radius = (8 + smoothstep(ripple.age) * 62) * ripple.size * depth * scale
          context.globalAlpha = (1 - ripple.age) * 0.65
          context.lineWidth = (1 + (1 - ripple.age) * 2) * scale
          context.beginPath()
          context.ellipse(ripple.x, ripple.y, radius, radius * 0.3, 0, 0, TAU)
          context.stroke()
        })
        context.globalAlpha = 1

        koi.forEach((fish) => {
          const depth = lerp(0.6, 1.3, (fish.y - 0.72) / 0.26)
          const swim = time * 0.45 + fish.phase
          const x = fish.x * width
          const y = fish.y * height + Math.sin(swim) * 12 * scale
          const size = 128 * scale * depth
          context.save()
          context.translate(x, y)
          context.scale(fish.direction, 0.62)
          context.rotate(Math.cos(swim) * 0.2)
          context.fillStyle = 'rgba(24,72,110,0.2)'
          context.beginPath()
          context.ellipse(-size * 0.05, size * 0.2, size * 0.46, size * 0.11, 0, 0, TAU)
          context.fill()
          context.globalAlpha = 0.92
          drawKoi(context, size, rush * 5 + fish.phase, fish.colors)
          context.restore()
        })
        leaps.forEach((jump) => {
          const u = jump.age
          const reach = 150 * scale
          const rise = (60 + 170 * jump.high) * scale
          context.save()
          context.beginPath()
          context.rect(0, 0, width, jump.y + 6 * scale)
          context.clip()
          context.translate(jump.x + jump.direction * reach * u, jump.y + 34 * scale - Math.sin(u * Math.PI) * rise)
          context.scale(jump.direction, 1)
          context.rotate(Math.atan2(-Math.cos(u * Math.PI) * Math.PI * rise, reach) * 0.85)
          drawKoi(context, 130 * scale, time * 16, jump.colors, 0.28)
          context.restore()
        })
        context.fillStyle = 'rgba(255,255,255,0.9)'
        context.beginPath()
        drops.forEach((drop) => {
          const radius = (1.6 + ((drop.floor * 7) % 3)) * scale
          context.moveTo(drop.x + radius, drop.y)
          context.arc(drop.x, drop.y, radius, 0, TAU)
        })
        context.fill()

        drawStreamers(context, width * (narrow ? 0.09 : 0.062), height, scale * (narrow ? 0.72 : 1), rush, wind)

        const reach = scale * (narrow ? 0.6 : 0.8)
        const swing = (speed: number, phase: number) => Math.sin(time * speed + phase) * (0.022 + wind * 0.025)
        drawHanging(context, width * 0.36, -34 * scale, reach * 0.62, -0.1 + swing(0.8, 2), 1, twig)
        drawHanging(context, width + 10, -8 * scale, reach, 0.02 + swing(0.7, 0), -1, branch)
        drawHanging(context, -14, -14 * scale, reach * 0.95, -0.04 + swing(0.9, 1.2), 1, branch)
        petals.draw(context, viewport)
      },
    }
  },
}

function noise(value: number) {
  const seed = Math.sin(value * 127.1) * 43758.5453
  return seed - Math.floor(seed)
}

/** Curva macia que passa perto de todos os pontos. */
function smoothPath(context: Context, points: readonly Point[]) {
  const last = points.length - 1
  context.moveTo((points[last][0] + points[0][0]) / 2, (points[last][1] + points[0][1]) / 2)
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]
    context.quadraticCurveTo(point[0], point[1], (point[0] + next[0]) / 2, (point[1] + next[1]) / 2)
  })
  context.closePath()
}

function drawHanging(
  context: Context,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  side: number,
  sprite: ReturnType<typeof createSprite>,
  alpha = 1,
) {
  context.save()
  context.translate(x, y)
  context.scale(side, 1)
  context.rotate(rotation * side)
  sprite(context, 300 * scale, 198 * scale, scale, 0, alpha)
  context.restore()
}

/* ── Cenário parado ───────────────────────────────────────────────────────── */

function volcanoSize({ width, height }: LivingSceneViewport) {
  return { x: width * 0.38, half: Math.max(width * 0.44, height * 0.62), top: height * 0.19, base: height * (HORIZON + 0.01) }
}

function volcanoPath(context: Context, x: number, half: number, top: number, base: number) {
  const tall = base - top
  context.beginPath()
  context.moveTo(x - half, base)
  context.bezierCurveTo(x - half * 0.5, base - tall * 0.16, x - half * 0.26, base - tall * 0.62, x - half * 0.105, top)
  context.quadraticCurveTo(x - half * 0.05, top + tall * 0.035, x, top + tall * 0.018)
  context.quadraticCurveTo(x + half * 0.05, top + tall * 0.04, x + half * 0.1, top + tall * 0.005)
  context.bezierCurveTo(x + half * 0.27, base - tall * 0.6, x + half * 0.52, base - tall * 0.15, x + half, base)
  context.closePath()
}

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  fillGradient(context, -30, 0, width + 60, height, [[0, '#86c3ec'], [0.3, '#c5e2f4'], [0.52, '#fde2ea'], [0.66, '#ffc9d6']])
  const sunX = width * 0.62
  const sunY = height * 0.27
  drawGlow(context, sunX, sunY, height * 0.42, '#fff0dc', 0.95, false)
  context.fillStyle = '#f7818a'
  context.beginPath()
  context.arc(sunX, sunY, height * 0.115, 0, TAU)
  context.fill()

  const { x, half, top, base } = volcanoSize(viewport)
  const tall = base - top
  context.save()
  volcanoPath(context, x, half, top, base)
  context.clip()
  fillGradient(context, x - half, top, half * 2, tall, [[0, '#5a7fb4'], [0.55, '#7d9ccb'], [1, '#d9c7dd']])
  context.beginPath()
  context.moveTo(x - half, top - 10)
  for (let step = 0; step <= 22; step += 1) {
    const u = step / 22
    const edge = Math.abs(u - 0.5) * 2
    const depth = step % 2 ? 0.27 + noise(step) * 0.2 : 0.17 + noise(step) * 0.06
    context.lineTo(x + (u - 0.5) * half * 1.1, top + tall * (depth + edge * 0.16))
  }
  context.lineTo(x + half, top - 10)
  context.closePath()
  context.fillStyle = '#ffffff'
  context.fill()
  // Lado da sombra e vincos da encosta.
  context.fillStyle = 'rgba(54,82,142,0.2)'
  context.beginPath()
  context.moveTo(x - half * 0.02, top)
  context.lineTo(x - half * 0.06, top + tall * 0.24)
  context.lineTo(x - half * 0.01, top + tall * 0.4)
  context.lineTo(x - half * 0.14, base)
  context.lineTo(x - half, base)
  context.lineTo(x - half * 0.3, top)
  context.closePath()
  context.fill()
  context.strokeStyle = 'rgba(62,92,150,0.22)'
  context.lineWidth = tall * 0.009
  for (let line = 0; line < 9; line += 1) {
    const side = (line - 4) / 4
    context.beginPath()
    context.moveTo(x + side * half * 0.11, top + tall * (0.2 + noise(line + 40) * 0.12))
    context.quadraticCurveTo(x + side * half * 0.24, top + tall * 0.55, x + side * half * 0.5, top + tall * (0.8 + noise(line) * 0.1))
    context.stroke()
  }
  context.restore()

  fillGradient(context, -30, height * 0.46, width + 60, height * 0.2, [[0, 'rgba(255,236,242,0)'], [1, 'rgba(255,232,240,0.9)']])
}

function deckY(height: number) {
  return height * (HORIZON - 0.055)
}

function paintShore(context: Context, { width, height }: LivingSceneViewport) {
  const unit = Math.max(0.7, Math.min(1.7, height / 760))
  const horizon = height * HORIZON
  const deck = deckY(height)

  // Colinas verdes por trás do viaduto e morro do pagode.
  ridgePath(context, width + 30, horizon + 4, height * 0.075, 1.7, 1.2, -30)
  context.fillStyle = '#9cc7a4'
  context.fill()
  const hillX = width * 0.9
  context.fillStyle = '#7fb48c'
  context.beginPath()
  context.moveTo(hillX - 260 * unit, horizon + 4)
  context.bezierCurveTo(hillX - 130 * unit, horizon - 20 * unit, hillX - 90 * unit, horizon - 92 * unit, hillX, horizon - 94 * unit)
  context.bezierCurveTo(hillX + 90 * unit, horizon - 92 * unit, hillX + 140 * unit, horizon - 40 * unit, hillX + 300 * unit, horizon + 4)
  context.fill()
  paintPagoda(context, hillX, horizon - 88 * unit, unit)

  // Viaduto do trem.
  for (let x = -20; x < width + 40; x += 74 * unit) {
    fillGradient(context, x, deck, 11 * unit, horizon - deck + 4, [[0, '#c4bfd0'], [1, '#9c97ae']])
  }
  context.fillStyle = '#e6e2ec'
  context.fillRect(-30, deck, width + 60, 8 * unit)
  context.fillStyle = '#a9a4b9'
  context.fillRect(-30, deck + 8 * unit, width + 60, 4 * unit)

  // Cerejeiras na margem.
  for (let index = 0; index < width / (34 * unit) + 2; index += 1) {
    const x = -20 + index * 34 * unit + noise(index) * 14
    const size = (15 + noise(index + 9) * 15) * unit
    const tone = ['#f7a9c4', '#ffc4d8', '#f08fb2', '#ffd9e6'][index % 4]
    context.fillStyle = '#7a4e4e'
    context.fillRect(x - 2 * unit, horizon - size, 4 * unit, size + 3)
    ;[[-0.6, -0.9, 0.7], [0.55, -0.95, 0.72], [0, -1.5, 0.85], [0, -0.8, 0.8]].forEach(([dx, dy, radius], lobe) => {
      context.fillStyle = shade(tone, lobe === 3 ? -0.08 : 0.12 * (lobe === 2 ? 1 : 0))
      context.beginPath()
      context.arc(x + dx * size, horizon + dy * size, radius * size, 0, TAU)
      context.fill()
    })
  }

  fillGradient(context, -30, horizon, width + 60, height - horizon, [[0, '#f6cdd9'], [0.16, '#b9d3e8'], [0.5, '#7dbbdc'], [1, '#3f8fc0']])
  const volcano = volcanoSize({ width, height, dpr: 1, density: 1 })
  context.save()
  context.beginPath()
  context.rect(-30, horizon, width + 60, height - horizon)
  context.clip()
  context.translate(0, horizon * 2)
  context.scale(1, -1)
  context.globalAlpha = 0.2
  volcanoPath(context, volcano.x, volcano.half * 0.9, horizon - (horizon - volcano.top) * 0.62, horizon)
  context.fillStyle = '#5876ad'
  context.fill()
  context.restore()
  context.fillStyle = 'rgba(150,120,110,0.5)'
  context.fillRect(-30, horizon - 1, width + 60, 3 * unit)
}

function paintPagoda(context: Context, x: number, base: number, unit: number) {
  const storey = 36 * unit
  for (let floor = 0; floor < 5; floor += 1) {
    const wide = (42 - floor * 5) * unit
    const y = base - floor * storey
    context.fillStyle = '#fff3e4'
    context.fillRect(x - wide * 0.62, y - storey, wide * 1.24, storey)
    context.fillStyle = VERMILION
    ;[-0.62, -0.24, 0.16, 0.54].forEach((post) => context.fillRect(x + wide * post, y - storey, wide * 0.08, storey))
    context.fillRect(x - wide * 0.7, y - 5 * unit, wide * 1.4, 5 * unit)
    context.fillStyle = '#8d2f2a'
    context.fillRect(x - wide * 0.14, y - storey * 0.62, wide * 0.28, storey * 0.5)
    const roof = y - storey
    context.fillStyle = '#4b5670'
    context.beginPath()
    context.moveTo(x - wide * 1.34, roof + 3 * unit)
    context.quadraticCurveTo(x - wide * 0.8, roof, x - wide * 0.5, roof - 14 * unit)
    context.lineTo(x + wide * 0.5, roof - 14 * unit)
    context.quadraticCurveTo(x + wide * 0.8, roof, x + wide * 1.34, roof + 3 * unit)
    context.quadraticCurveTo(x, roof + 12 * unit, x - wide * 1.34, roof + 3 * unit)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.2)'
    context.fillRect(x - wide * 0.5, roof - 14 * unit, wide, 2.5 * unit)
  }
  const top = base - storey * 5 - 12 * unit
  context.fillStyle = '#c79a3a'
  context.fillRect(x - 1.5 * unit, top - 44 * unit, 3 * unit, 46 * unit)
  for (let ring = 0; ring < 5; ring += 1) context.fillRect(x - (6 - ring * 0.7) * unit, top - (10 + ring * 6) * unit, (12 - ring * 1.4) * unit, 2.4 * unit)
}

/** Base dos pilares em y = 165; origem no centro do desenho. */
function paintTorii(context: Context) {
  const pillar = (side: number) => {
    const gradient = context.createLinearGradient(side * 104 - 15, 0, side * 104 + 15, 0)
    gradient.addColorStop(0, '#f0604a')
    gradient.addColorStop(0.45, VERMILION)
    gradient.addColorStop(1, '#9c2520')
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(side * 98 - 12, -118)
    context.lineTo(side * 98 + 12, -118)
    context.lineTo(side * 112 + 15, 165)
    context.lineTo(side * 112 - 15, 165)
    context.fill()
    context.fillStyle = '#2f2a36'
    context.beginPath()
    context.moveTo(side * 111 - 17, 132)
    context.lineTo(side * 111 + 17, 132)
    context.lineTo(side * 112 + 18, 165)
    context.lineTo(side * 112 - 18, 165)
    context.fill()
  }
  pillar(-1)
  pillar(1)
  context.fillStyle = '#c33527'
  context.fillRect(-146, -66, 292, 22)
  context.fillStyle = 'rgba(255,190,160,0.35)'
  context.fillRect(-146, -66, 292, 5)
  context.fillStyle = '#a82a22'
  context.fillRect(-14, -112, 28, 48)
  context.fillStyle = '#e5b84a'
  context.fillRect(-9, -106, 18, 34)
  const beam = (top: number, thick: number, reach: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-reach, top - 20)
    context.quadraticCurveTo(0, top + 14, reach, top - 20)
    context.lineTo(reach - 9, top - 20 + thick)
    context.quadraticCurveTo(0, top + 14 + thick, -reach + 9, top - 20 + thick)
    context.fill()
  }
  beam(-132, 20, 172, VERMILION)
  beam(-146, 17, 188, '#38323f')
  beam(-147, 5, 188, '#6b6274')
}

function paintBranch(context: Context, seed: number) {
  context.lineCap = 'round'
  const clusters: Array<readonly [number, number, number]> = []
  const grow = (x: number, y: number, angle: number, length: number, thick: number, id: number) => {
    const middle: Point = [x + Math.cos(angle) * length * 0.5, y + Math.sin(angle) * length * 0.5 - length * 0.07]
    const end: Point = [x + Math.cos(angle) * length, y + Math.sin(angle) * length]
    context.strokeStyle = '#5d3d3c'
    context.lineWidth = thick
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(middle[0], middle[1], end[0], end[1])
    context.stroke()
    context.strokeStyle = 'rgba(190,140,130,0.5)'
    context.lineWidth = thick * 0.25
    context.beginPath()
    context.moveTo(x, y - thick * 0.25)
    context.quadraticCurveTo(middle[0], middle[1] - thick * 0.25, end[0], end[1])
    context.stroke()
    if (thick < 11) clusters.push([middle[0], middle[1], 15 + noise(id) * 9], [end[0], end[1], 17 + noise(id + 3) * 12])
    if (thick < 3.4) return
    const turn = 0.32 + noise(id + 1) * 0.32
    grow(end[0], end[1], angle + turn * 0.5 - 0.12, length * 0.8, thick * 0.66, id * 2 + 1)
    grow(middle[0], middle[1], angle + turn + 0.22, length * 0.62, thick * 0.5, id * 2 + 2)
    grow(end[0], end[1], angle - turn - 0.08, length * 0.52, thick * 0.46, id * 2 + 5)
  }
  grow(-308, -200, 0.12, 178, 17, seed)
  const dot = (x: number, y: number, radius: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.fill()
  }
  clusters.forEach(([x, y, radius], order) => {
    for (let blob = 0; blob < 5; blob += 1) {
      const angle = noise(order * 7 + blob) * TAU
      dot(x + Math.cos(angle) * radius * 0.7, y + Math.sin(angle) * radius * 0.55 + 2, radius * 0.58, ['#ee8fb0', '#f6a8c3', '#f9b9cf'][blob % 3])
    }
  })
  clusters.forEach(([x, y, radius], order) => {
    for (let flower = 0; flower < 6; flower += 1) {
      const angle = noise(order * 13 + flower) * TAU
      const far = Math.sqrt(noise(order * 5 + flower * 3)) * radius
      const size = 5.5 + noise(order + flower) * 3.4
      const flowerX = x + Math.cos(angle) * far
      const flowerY = y + Math.sin(angle) * far * 0.8
      for (let petal = 0; petal < 5; petal += 1) {
        const turn = (petal / 5) * TAU + angle
        dot(flowerX + Math.cos(turn) * size * 0.62, flowerY + Math.sin(turn) * size * 0.62, size * 0.52, flower % 2 ? '#fff1f6' : '#ffd6e4')
      }
      dot(flowerX, flowerY, size * 0.26, '#d94f7d')
    }
  })
}

/* ── Atores ───────────────────────────────────────────────────────────────── */

const KOI_PROFILE = [0.3, 0.72, 0.95, 1, 0.94, 0.8, 0.62, 0.44, 0.29, 0.2]

/** Carpa com a cabeça para +x; a onda nasce no meio e cresce até a cauda. */
function drawKoi(context: Context, size: number, phase: number, colors: KoiColors, bend = 0) {
  const spine = KOI_PROFILE.map((_, index): Point => {
    const u = index / (KOI_PROFILE.length - 1)
    return [(0.46 - u * 0.8) * size, (Math.sin(phase - u * 3.8) * 0.075 * (0.12 + u * u * 1.2) + bend * (u - 0.35) ** 2) * size]
  })
  const tail = spine[spine.length - 1]
  const before = spine[spine.length - 3]
  const angle = Math.atan2(tail[1] - before[1], tail[0] - before[0])
  const flick = Math.sin(phase - 4.6) * 0.35
  context.fillStyle = withAlpha(shade(colors.spots, 0.35), 0.85)
  context.save()
  context.translate(tail[0], tail[1])
  context.rotate(angle + flick)
  context.beginPath()
  context.moveTo(-size * 0.03, -size * 0.02)
  context.quadraticCurveTo(size * 0.1, -size * 0.12, size * 0.23, -size * 0.13)
  context.quadraticCurveTo(size * 0.15, 0, size * 0.21, size * 0.12)
  context.quadraticCurveTo(size * 0.1, size * 0.1, -size * 0.03, size * 0.02)
  context.fill()
  context.restore()
  ;[-1, 1].forEach((side) => {
    const [x, y] = spine[3]
    context.save()
    context.translate(x + size * 0.04, y + side * size * 0.1)
    context.rotate(side * (2.3 + Math.sin(phase * 0.5 + side) * 0.28))
    context.beginPath()
    context.ellipse(size * 0.08, 0, size * 0.105, size * 0.045, 0, 0, TAU)
    context.fill()
    context.restore()
  })
  const half = (index: number) => KOI_PROFILE[index] * size * 0.12
  const outline = [
    ...spine.map(([x, y], index): Point => [x, y - half(index)]),
    ...spine.map(([x, y], index): Point => [x, y + half(index)]).reverse(),
  ]
  context.save()
  context.beginPath()
  smoothPath(context, outline)
  context.fillStyle = colors.body
  context.fill()
  context.clip()
  const spot = (index: number, dy: number, radius: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(spine[index][0], spine[index][1] + dy * size, radius * size * 1.25, radius * size, 0.4, 0, TAU)
    context.fill()
  }
  spot(1, -0.02, 0.07, colors.spots)
  spot(4, -0.05, 0.095, colors.spots)
  spot(6, 0.03, 0.07, colors.spots)
  spot(8, -0.01, 0.045, colors.spots)
  if (colors.marks) {
    spot(3, 0.07, 0.04, colors.marks)
    spot(5, -0.07, 0.035, colors.marks)
    spot(7, 0.03, 0.03, colors.marks)
  }
  context.strokeStyle = 'rgba(255,255,255,0.5)'
  context.lineWidth = size * 0.022
  context.beginPath()
  spine.slice(1, 8).forEach(([x, y], index) => (index ? context.lineTo(x, y - size * 0.03) : context.moveTo(x, y - size * 0.03)))
  context.stroke()
  context.restore()
  context.fillStyle = '#1d1a24'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.arc(spine[1][0] + size * 0.025, spine[1][1] + side * size * 0.062, size * 0.014, 0, TAU)
    context.fill()
  })
}

function drawFlock(context: Context, { width, height }: LivingSceneViewport, progress: number, time: number, scale: number) {
  if (progress > 1.1) return
  const places: readonly Point[] = [[0, 0], [-0.085, 0.055], [-0.09, -0.06], [-0.175, 0.11], [-0.185, -0.1]]
  places.forEach(([dx, dy], index) => {
    const spread = Math.max(width, 760 * scale)
    const x = lerp(-90 * scale, width + spread * 0.32, progress) + dx * spread
    const y = height * (0.34 - progress * 0.12 + dy) + Math.sin(time * 0.8 + index) * 8 * scale
    drawCrane(context, x, y, scale * (1.15 - index * 0.07), time * 4.2 - index * 0.75)
  })
}

/** Grou voando para a direita; a ponta da asa atrasa em relação ao ombro. */
function drawCrane(context: Context, x: number, y: number, scale: number, phase: number) {
  const beat = Math.sin(phase)
  const tip = Math.sin(phase - 0.9)
  context.save()
  context.translate(x, y - beat * 4 * scale)
  context.scale(scale, scale)
  context.rotate(-0.06)
  const wing = (tone: string, dark: string, shift: number, reach: number) => {
    const middleY = -beat * 30 * reach
    const endY = middleY - tip * 34 * reach
    context.fillStyle = dark
    context.beginPath()
    context.moveTo(10 + shift, -3)
    context.quadraticCurveTo(12 + shift, middleY, -4 + shift, middleY - 2)
    context.quadraticCurveTo(-14 + shift, middleY, -26 + shift, endY)
    context.quadraticCurveTo(-34 + shift, middleY * 0.7, -28 + shift, middleY * 0.35 + 6)
    context.quadraticCurveTo(-20 + shift, 2, -12 + shift, 1)
    context.fill()
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(11 + shift, -3)
    context.quadraticCurveTo(14 + shift, middleY, -3 + shift, middleY - 3)
    context.quadraticCurveTo(-14 + shift, middleY - 1, -26 + shift, endY)
    context.quadraticCurveTo(-25 + shift, middleY * 0.8, -15 + shift, middleY * 0.5)
    context.quadraticCurveTo(-8 + shift, 0, -8 + shift, 0)
    context.fill()
  }
  context.lineCap = 'round'
  wing('#dfe4ee', '#474a5c', 5, 0.86)
  context.strokeStyle = '#3a3944'
  context.lineWidth = 1.8
  context.beginPath()
  context.moveTo(-16, 1)
  context.lineTo(-50, 5 + beat * 1.5)
  context.moveTo(-16, 3)
  context.lineTo(-48, 8 + beat * 1.5)
  context.stroke()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(-2, 0, 21, 7, 0.04, 0, TAU)
  context.fill()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 6
  context.beginPath()
  context.moveTo(14, -1)
  context.quadraticCurveTo(24, 0, 31, -4)
  context.stroke()
  context.strokeStyle = '#2f2d38'
  context.lineWidth = 3.6
  context.beginPath()
  context.moveTo(23, -1.5)
  context.quadraticCurveTo(34, -3, 43, -7)
  context.stroke()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(45, -8, 4.6, 3.4, -0.2, 0, TAU)
  context.fill()
  context.fillStyle = '#e0303a'
  context.beginPath()
  context.ellipse(45.5, -10.4, 3, 1.7, -0.1, 0, TAU)
  context.fill()
  context.fillStyle = '#6d6a55'
  context.beginPath()
  context.moveTo(48.5, -9.6)
  context.lineTo(62, -8.4)
  context.lineTo(48.5, -6.6)
  context.fill()
  wing('#ffffff', '#2f2d38', 0, 1)
  context.restore()
}

/** Trem-bala no viaduto, com nariz longo e janelas em fita. */
function drawTrain(context: Context, { width, height }: LivingSceneViewport, progress: number, direction: number, scale: number) {
  if (progress > 1) return
  const unit = scale * 1.05
  const car = 132 * unit
  const cars = 7
  const length = car * cars
  const travel = lerp(-20, width + length + 20, progress)
  context.save()
  context.translate(direction > 0 ? travel : width - travel, deckY(height) + 3 * unit)
  context.scale(direction, 1)
  const top = -33 * unit
  for (let index = 0; index < cars; index += 1) {
    const left = -(index + 1) * car
    const nose = index === 0 ? 74 * unit : 0
    const back = index === cars - 1 ? 74 * unit : 0
    context.fillStyle = '#fbfdff'
    context.beginPath()
    context.moveTo(left + 2, 0)
    if (back) context.bezierCurveTo(left + 4, top * 0.42, left + back * 0.5, top * 0.62, left + back, top)
    else context.lineTo(left + 2, top)
    context.lineTo(left + car - nose - 1, top)
    if (nose) context.bezierCurveTo(left + car - nose * 0.5, top * 0.62, left + car - 4, top * 0.42, left + car, 0)
    else context.lineTo(left + car - 1, 0)
    context.fill()
    context.fillStyle = '#2566c0'
    context.fillRect(left + (back ? 10 * unit : 2), -12 * unit, car - (nose ? 14 * unit : 3) - (back ? 10 * unit : 0), 4 * unit)
    context.fillStyle = '#2d3a55'
    for (let window = 0; window < 7; window += 1) {
      const x = left + (12 + window * 16) * unit
      if (x < left + back || x > left + car - nose - 12 * unit) continue
      context.fillRect(x, -25 * unit, 10 * unit, 8 * unit)
    }
    if (nose) {
      context.beginPath()
      context.moveTo(left + car - nose + 4 * unit, -29 * unit)
      context.lineTo(left + car - nose + 26 * unit, -22 * unit)
      context.lineTo(left + car - nose + 4 * unit, -20 * unit)
      context.fill()
    }
    context.fillStyle = 'rgba(80,96,130,0.2)'
    context.fillRect(left + 2, -5 * unit, car - 3, 5 * unit)
  }
  drawGlow(context, -8 * unit, -7 * unit, 26 * unit, '#fff2b8', 0.9)
  context.restore()
}

function drawBoat(context: Context, x: number, y: number, scale: number, time: number) {
  const push = Math.sin(time * 1.1)
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 1.2 + 0.7) * 0.018)
  context.scale(scale, scale)
  context.fillStyle = 'rgba(40,70,110,0.24)'
  context.beginPath()
  context.ellipse(0, 11, 96, 8, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#8a6a3c'
  context.lineWidth = 3
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-36 + push * 6, -92)
  context.lineTo(-78 - push * 16, 14)
  context.stroke()
  drawFigure(context, -56, 4, 92, {
    ...POSES.stand,
    lean: 0.1 + push * 0.12,
    armL: [0.9 + push * 0.25, 0.7],
    armR: [1.25 + push * 0.25, 0.4],
  }, { skin: '#e2b48c', shirt: '#33507e', shorts: '#26344f', socks: '#26344f', sleeve: 'long' })
  context.fillStyle = '#e3c27c'
  context.beginPath()
  context.moveTo(-70 + push * 4, -79)
  context.quadraticCurveTo(-46 + push * 4, -108, -26 + push * 4, -77)
  context.quadraticCurveTo(-48 + push * 4, -72, -70 + push * 4, -79)
  context.fill()
  context.fillStyle = '#7a4a30'
  context.beginPath()
  context.moveTo(-100, -12)
  context.quadraticCurveTo(-60, 2, 10, 0)
  context.quadraticCurveTo(76, -2, 106, -20)
  context.quadraticCurveTo(92, 14, 60, 15)
  context.lineTo(-74, 15)
  context.quadraticCurveTo(-94, 12, -100, -12)
  context.fill()
  context.strokeStyle = '#b57c50'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-100, -12)
  context.quadraticCurveTo(-60, 2, 10, 0)
  context.quadraticCurveTo(76, -2, 106, -20)
  context.stroke()
  context.fillStyle = '#e94f4a'
  context.fillRect(20, -30, 5, 30)
  context.fillRect(68, -32, 5, 30)
  context.beginPath()
  context.moveTo(8, -28)
  context.quadraticCurveTo(46, -58, 86, -30)
  context.closePath()
  context.fill()
  drawGlow(context, 46, -18, 24, '#ffd27a', 0.8, false)
  context.fillStyle = '#ffdf96'
  context.beginPath()
  context.ellipse(46, -17, 7, 9, 0, 0, TAU)
  context.fill()
  context.restore()
}

/** Corda sagrada com tiras de papel dobrado ao vento. */
function drawRope(context: Context, x: number, base: number, scale: number, time: number, wind: number) {
  context.save()
  context.translate(x, base - 165 * scale)
  context.scale(scale, scale)
  const drop = (u: number) => -40 + Math.sin(u * Math.PI) * 24
  context.strokeStyle = '#e2c583'
  context.lineWidth = 7
  context.beginPath()
  context.moveTo(-92, drop(0))
  context.quadraticCurveTo(0, drop(0.5) + 22, 92, drop(1))
  context.stroke()
  context.fillStyle = '#ffffff'
  for (let strip = 0; strip < 4; strip += 1) {
    const u = (strip + 0.5) / 4
    context.save()
    context.translate(-92 + u * 184, drop(u) + 3)
    context.rotate(-Math.sin(time * 1.8 + strip * 0.8) * (0.12 + wind * 0.2) - 0.08 - wind * 0.25)
    context.beginPath()
    for (let fold = 0; fold < 3; fold += 1) {
      context.rect(-6 + (fold % 2) * 6, fold * 10, 10, 11)
    }
    context.fill()
    context.restore()
  }
  context.restore()
}

/** Mastro com carpas de pano enchidas pelo vento. */
function drawStreamers(context: Context, x: number, height: number, scale: number, time: number, wind: number) {
  const top = height * 0.2
  context.fillStyle = '#f3ede6'
  context.fillRect(x - 4 * scale, top, 8 * scale, height - top)
  context.fillStyle = 'rgba(80,60,80,0.22)'
  context.fillRect(x + 1 * scale, top, 3 * scale, height - top)
  context.save()
  context.translate(x, top)
  context.fillStyle = '#e8b53c'
  for (let blade = 0; blade < 8; blade += 1) {
    context.rotate(TAU / 8)
    context.save()
    context.rotate(time * 1.6)
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(19 * scale, -5 * scale)
    context.lineTo(19 * scale, 5 * scale)
    context.fill()
    context.restore()
  }
  context.restore()
  CARP.forEach((color, index) => {
    const size = (238 - index * 30) * scale
    drawStreamer(context, x + 6 * scale, top + (62 + index * 88) * scale, size, color, time * 1.15 + index * 0.9, wind)
  })
}

function drawStreamer(context: Context, x: number, y: number, size: number, color: string, phase: number, wind: number) {
  const joints = 12
  const droop = clamp(0.2 - wind * 0.14, 0, 1)
  const points = Array.from({ length: joints + 1 }, (_, index) => {
    const u = index / joints
    return {
      x: u * size * 0.97,
      y: (Math.sin(phase * 2.6 - u * 5.2) * 0.07 * (0.1 + u) * (1 + wind * 0.4) + u * u * droop) * size,
      half: size * (u < 0.72 ? 0.13 - u * 0.055 : 0.09 - (u - 0.72) * 0.12) * (1 + Math.sin(phase * 2.6 - u * 5.2 + 1) * 0.07),
    }
  })
  context.save()
  context.translate(x, y)
  context.beginPath()
  points.forEach((point, index) => (index ? context.lineTo(point.x, point.y - point.half) : context.moveTo(0, point.y - point.half)))
  const end = points[joints]
  context.lineTo(end.x + size * 0.1, end.y - size * 0.11)
  context.quadraticCurveTo(end.x + size * 0.03, end.y, end.x + size * 0.09, end.y + size * 0.12)
  for (let index = joints; index >= 0; index -= 1) context.lineTo(points[index].x, points[index].y + points[index].half)
  context.closePath()
  context.fillStyle = color
  context.fill()
  context.clip()
  context.lineWidth = size * 0.012
  context.strokeStyle = 'rgba(255,255,255,0.62)'
  for (let column = 4; column < joints; column += 1) {
    const { x: scaleX, y: scaleY, half } = points[column]
    context.beginPath()
    for (let row = -1; row <= 1; row += 1) {
      const centerY = scaleY + (row + (column % 2 ? 0.5 : 0) - 0.25) * half * 0.8
      context.moveTo(scaleX, centerY - half * 0.4)
      context.arc(scaleX, centerY, half * 0.4, -Math.PI / 2, Math.PI / 2)
    }
    context.stroke()
  }
  context.fillStyle = 'rgba(255,255,255,0.32)'
  context.beginPath()
  points.forEach((point, index) => (index ? context.lineTo(point.x, point.y + point.half * 0.45) : context.moveTo(0, point.y + point.half * 0.45)))
  for (let index = joints; index >= 0; index -= 1) context.lineTo(points[index].x, points[index].y + points[index].half + 1)
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillRect(0, -size * 0.16, size * 0.035, size * 0.32)
  context.strokeStyle = '#ffffff'
  context.lineWidth = size * 0.02
  context.beginPath()
  context.arc(size * 0.13, points[3].y, size * 0.13, -1.1, 1.1)
  context.stroke()
  context.restore()
  const eyeY = y + points[1].y - size * 0.035
  ;[[0.047, '#ffffff'], [0.025, '#20202c']].forEach(([radius, tone]) => {
    context.fillStyle = String(tone)
    context.beginPath()
    context.arc(x + size * 0.115, eyeY, size * Number(radius), 0, TAU)
    context.fill()
  })
}
