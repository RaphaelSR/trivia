import { createLayer, createSprite, drawFigure, drawGlow, drawWaterGlints, fillGradient, ridgePath, shade, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

const HORIZON = 0.68
const AURORA_WIDTH = 160
const AURORA_HEIGHT = 90
const RIBBONS = [
  { y: 0.36, tall: 0.52, speed: 0.07, seed: 0.4, drift: 0.021, color: '#7c6cf5', power: 0.44 },
  { y: 0.58, tall: 0.62, speed: 0.1, seed: 2.7, drift: -0.028, color: '#2fd6a8', power: 0.46 },
  { y: 0.72, tall: 0.5, speed: 0.085, seed: 5.1, drift: 0.034, color: '#38bdf8', power: 0.34 },
]

type Meteor = { x: number; y: number; age: number; ttl: number; length: number; slope: number }

/** Noite na montanha: aurora refletida no lago e uma canoa com lanterna. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky)
    const farRange = createLayer((context, viewport) => paintRange(context, viewport, 0.36, 3.4, '#30417a', '#a9bdee', 1.5), 30)
    const nearRange = createLayer((context, viewport) => {
      paintRange(context, viewport, 0.19, 7.9, '#1b2752', '#5268a6', 1.5)
      paintFarShore(context, viewport)
    }, 30)
    const shore = createLayer(paintNearShore, 30)
    const aurora = createAurora()
    const stars = Array.from({ length: 170 }, (_, index) => ({
      x: random(),
      y: random() ** 1.25,
      depth: random(),
      phase: random() * TAU,
      bright: index % 13 === 0,
    }))
    const fog = Array.from({ length: 7 }, (_, index) => ({ x: index / 7, y: random(), speed: 0.004 + random() * 0.006, size: 0.7 + random() * 0.6 }))
    const rings: Array<{ x: number; y: number; age: number }> = []
    const fireflies = Array.from({ length: 22 }, () => ({ x: random(), y: random(), phase: random() * TAU, speed: 0.3 + random() * 0.5 }))
    let meteors: Meteor[] = []
    let time = 0
    let glow = 0
    let dim = 0
    let nextMeteor = 3
    let nextRing = 1.5
    let shower = 0

    const addMeteor = () => {
      meteors.push({
        x: 0.05 + random() * 0.75, y: 0.02 + random() * 0.24, age: 0, ttl: 1 + random() * 0.5,
        length: 0.24 + random() * 0.18, slope: 0.32 + random() * 0.16,
      })
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        glow *= Math.exp(-0.42 * delta)
        dim *= Math.exp(-0.5 * delta)
        nextMeteor -= delta
        nextRing -= delta
        shower = Math.max(0, shower - delta)
        if (nextMeteor <= 0) {
          addMeteor()
          nextMeteor = shower > 0 ? 0.22 : 8 + random() * 6
          if (shower <= 0) emitAudioEvent?.({ cue: 'magic', x: random(), intensity: 0.18 })
        }
        if (nextRing <= 0) {
          rings.push({ x: 0.15 + random() * 0.7, y: 0.2 + random() * 0.5, age: 0 })
          nextRing = 3 + random() * 3
        }
        meteors.forEach((meteor) => { meteor.age += delta })
        meteors = meteors.filter((meteor) => meteor.age < meteor.ttl)
        rings.forEach((ring) => { ring.age += delta })
        while (rings.length && rings[0].age > 3.5) rings.shift()
        aurora.update(time, glow, dim)
      },
      react(moment) {
        if (moment === 'card-open') rings.push({ x: 0.3 + random() * 0.4, y: 0.35, age: 0 })
        if (moment === 'wrong') dim = 1
        if (moment === 'correct' || moment === 'game-end') {
          glow = 1
          shower = moment === 'correct' ? 2.6 : 6
          nextMeteor = 0
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const water = height * HORIZON
        const sway = Math.sin(time * 0.07)
        sky.draw(context, viewport)

        const visible = Math.round(stars.length * viewport.density)
        for (let index = 0; index < visible; index += 1) {
          const star = stars[index]
          const x = wrap(star.x + time * (0.0006 + star.depth * 0.0022)) * width
          const y = star.y * water * 0.92
          const twinkle = 0.62 + Math.sin(time * (0.8 + star.depth) + star.phase) * 0.38
          if (star.bright) drawGlow(context, x, y, 11 * scale, '#cfe0ff', twinkle)
          const size = (star.bright ? 2.2 : 0.8 + star.depth * 1.1) * scale
          context.fillStyle = `rgba(226,236,255,${twinkle * (0.45 + star.depth * 0.5)})`
          context.fillRect(x - size / 2, y - size / 2, size, size)
        }

        aurora.draw(context, width, water, false)
        meteors.forEach((meteor) => drawMeteor(context, meteor, width, height, scale))
        farRange.draw(context, viewport, sway * 5)
        fog.forEach((bank) => {
          const x = (wrap(bank.x + time * bank.speed) * 1.4 - 0.2) * width
          context.save()
          context.translate(x, water - (4 + bank.y * 26) * scale)
          context.scale(1, 0.16)
          drawGlow(context, 0, 0, 260 * bank.size * scale, '#8fb2e8', 0.3)
          context.restore()
        })
        nearRange.draw(context, viewport, sway * 10)

        // O lago devolve a aurora e as montanhas, já pintadas de cabeça para baixo nas camadas.
        aurora.draw(context, width, water, true, height)
        drawWaterGlints(context, 0, water, width, height, time, '#a9d4ff', viewport.density)
        rings.forEach((ring) => {
          const progress = ring.age / 3.5
          const y = lerp(water, height, ring.y)
          const depth = 0.35 + ring.y
          context.strokeStyle = `rgba(186,220,255,${0.42 * (1 - progress)})`
          context.lineWidth = 1.6 * scale
          for (let echo = 0; echo < 2; echo += 1) {
            const radius = Math.max(0, progress - echo * 0.16) * 120 * depth * scale
            context.beginPath()
            context.ellipse(ring.x * width, y, radius, radius * 0.22, 0, 0, TAU)
            context.stroke()
          }
        })

        const journey = wrap(time * 0.0125 + 0.36)
        drawCanoe(context, lerp(-0.18, 1.18, journey) * width, lerp(water, height, 0.5), 1.45 * scale, time, glow)
        shore.draw(context, viewport, sway * 18)
        fireflies.forEach((fly) => {
          const pulse = Math.max(0, Math.sin(time * fly.speed * 1.6 + fly.phase))
          if (pulse < 0.05) return
          const side = fly.x < 0.5 ? fly.x * 0.5 : 0.75 + (fly.x - 0.5) * 0.5
          drawGlow(
            context,
            (side + Math.sin(time * fly.speed + fly.phase) * 0.02) * width,
            (0.62 + fly.y * 0.34 + Math.cos(time * fly.speed * 0.8 + fly.phase) * 0.02) * height,
            9 * scale, '#ffe08a', pulse * (0.75 + glow * 0.25),
          )
        })
      },
    }
  },
}

/** A aurora é pintada pequena e ampliada: fica macia e custa pouco. */
function createAurora() {
  const canvas = document.createElement('canvas')
  canvas.width = AURORA_WIDTH
  canvas.height = AURORA_HEIGHT
  const surface = canvas.getContext('2d')
  const curtains = RIBBONS.map(({ color }) => createSprite(4, 64, (context) => {
    fillGradient(context, -2, -32, 4, 64, [
      [0, withAlpha(color, 0)],
      [0.55, withAlpha(color, 0.3)],
      [0.86, withAlpha(color, 0.95)],
      [0.92, 'rgba(214,255,240,0.8)'],
      [1, withAlpha(color, 0)],
    ])
  }, 1))
  return {
    update(time: number, glow: number, dim: number) {
      if (!surface) return
      surface.clearRect(0, 0, AURORA_WIDTH, AURORA_HEIGHT)
      surface.globalCompositeOperation = 'lighter'
      RIBBONS.forEach((ribbon, index) => {
        for (let column = 0; column < AURORA_WIDTH; column += 2) {
          const u = column / AURORA_WIDTH
          const flow = u + time * ribbon.drift
          const fold = Math.sin(flow * 7.3 + ribbon.seed + Math.sin(flow * 3.1 + time * ribbon.speed) * 1.7)
          const rays = 0.72 + Math.sin(flow * 61 + time * 0.5 + ribbon.seed) * 0.16 + Math.sin(flow * 113 - time * 0.4) * 0.12
          const breath = 0.6 + Math.sin(flow * 4.2 - time * ribbon.speed * 2 + ribbon.seed * 2) * 0.4
          const tall = AURORA_HEIGHT * ribbon.tall * (0.75 + breath * 0.35 + glow * 0.2)
          const foot = AURORA_HEIGHT * (ribbon.y + fold * 0.13)
          const alpha = clamp(ribbon.power * rays * breath * (1 + glow * 0.6) * (1 - dim * 0.65))
          curtains[index](surface, column + 1, foot - tall / 2, tall / 64, 0, alpha, 64 / tall)
        }
      })
      surface.globalCompositeOperation = 'source-over'
    },
    draw(context: CanvasRenderingContext2D, width: number, water: number, mirrored: boolean, bottom = 0) {
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.imageSmoothingQuality = 'medium'
      if (mirrored) {
        context.globalAlpha = 0.42
        context.translate(0, bottom)
        context.scale(1, -1)
        context.drawImage(canvas, 0, 0, width, bottom - water)
      } else context.drawImage(canvas, 0, 0, width, water)
      context.restore()
    },
  }
}

function paintSky(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  const water = height * HORIZON
  fillGradient(context, 0, 0, width, water, [
    [0, '#070c22'],
    [0.5, '#111c48'],
    [1, '#2b3f7e'],
  ])
  for (let index = 0; index < 34; index += 1) {
    const u = index / 33
    const wobble = Math.sin(index * 7.7)
    drawGlow(context, width * (0.02 + u * 0.96), water * (0.62 - u * 0.52 + wobble * 0.05), height * (0.09 + Math.abs(wobble) * 0.08), index % 3 ? '#4a5fb0' : '#6d5bb8', 0.16)
  }
  fillGradient(context, 0, water, width, height - water, [
    [0, '#223468'],
    [0.4, '#121d44'],
    [1, '#070c20'],
  ])
}

/** Serra e seu reflexo, que perde força para baixo. */
function paintRange(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport, tall: number, seed: number, color: string, snow: string, detail: number) {
  const water = height * HORIZON
  const size = height * tall
  const count = Math.max(4, Math.round((width / size) * detail))
  const paint = (alpha: number) => {
    context.globalAlpha = alpha
    for (let order = 0; order < count; order += 1) {
      const index = (order * 3) % count
      const noise = wrap(Math.sin(index * 12.9 + seed) * 437.5)
      const other = wrap(Math.sin(index * 78.2 + seed) * 951.3)
      paintPeak(context, ((index + 0.2 + noise * 0.6) / count) * (width + 60) - 30, water, size * (0.5 + other * 0.5), noise, color, snow)
    }
    context.globalAlpha = 1
  }
  paint(1)
  context.save()
  context.translate(0, water * 2)
  context.scale(1, -1)
  context.beginPath()
  context.rect(-30, water - height * (1 - HORIZON), width + 60, height * (1 - HORIZON))
  context.clip()
  paint(0.4)
  context.restore()
}

/** Um pico com a face iluminada, a face em sombra e neve no alto. */
function paintPeak(context: CanvasRenderingContext2D, x: number, base: number, size: number, noise: number, color: string, snow: string) {
  const spread = size * (0.95 + noise * 0.4)
  const lean = (noise - 0.5) * size * 0.3
  const outline: Array<[number, number]> = [
    [-spread, 0], [-spread * 0.66, 0.24], [-spread * 0.5, 0.31], [-spread * 0.3, 0.58], [-spread * 0.19, 0.66],
    [0, 1],
    [spread * 0.13, 0.8], [spread * 0.24, 0.73], [spread * 0.42, 0.42], [spread * 0.6, 0.33], [spread, 0],
  ]
  const face = (points: Array<[number, number]>, top: string, bottom: string) => {
    const gradient = context.createLinearGradient(0, base - size, 0, base)
    gradient.addColorStop(0, top)
    gradient.addColorStop(0.4, bottom)
    gradient.addColorStop(1, bottom)
    context.fillStyle = gradient
    context.beginPath()
    points.forEach(([dx, dy]) => context.lineTo(x + dx + lean * dy, base - dy * size))
    context.closePath()
    context.fill()
  }
  face(outline, shade(snow, -0.38), shade(color, -0.24))
  const spine: Array<[number, number]> = [[0, 1], [spread * 0.05, 0.78], [-spread * 0.05, 0.6], [spread * 0.09, 0.34], [-spread * 0.02, 0]]
  face([...outline.slice(0, 5), ...spine], snow, color)
}

function pine(context: CanvasRenderingContext2D, x: number, base: number, size: number) {
  context.beginPath()
  context.moveTo(x, base - size)
  for (let tier = 1; tier <= 6; tier += 1) {
    const y = base - size + (tier / 6) * size * 0.92
    context.lineTo(x + size * 0.05 * tier * 0.92, y)
    context.lineTo(x + size * 0.024 * tier, y - size * 0.02)
  }
  context.lineTo(x + size * 0.025, base)
  context.lineTo(x - size * 0.025, base)
  for (let tier = 6; tier >= 1; tier -= 1) {
    const y = base - size + (tier / 6) * size * 0.92
    context.lineTo(x - size * 0.024 * tier, y - size * 0.02)
    context.lineTo(x - size * 0.05 * tier * 0.92, y)
  }
  context.closePath()
  context.fill()
}

function paintFarShore(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  const water = height * HORIZON
  const unit = height / 760
  const trees = (alpha: number) => {
    context.fillStyle = `rgba(9,16,40,${alpha})`
    for (let x = -30, index = 0; x < width + 30; x += (9 + ((index * 7) % 8)) * unit, index += 1) {
      const cluster = 0.5 + Math.sin(x / width * 9 + 1) * 0.5
      pine(context, x, water + 2, (18 + cluster * 40 + ((index * 29) % 17)) * unit)
    }
    context.fillRect(-30, water - 3 * unit, width + 60, 5 * unit)
  }
  trees(1)
  context.save()
  context.translate(0, water * 2)
  context.scale(1, -1)
  trees(0.4)
  context.restore()

  // Cabana acesa na outra margem.
  const x = width * 0.77
  context.fillStyle = '#0c1330'
  context.fillRect(x - 26 * unit, water - 30 * unit, 52 * unit, 32 * unit)
  context.beginPath()
  context.moveTo(x - 36 * unit, water - 28 * unit)
  context.lineTo(x, water - 58 * unit)
  context.lineTo(x + 36 * unit, water - 28 * unit)
  context.fill()
  context.fillStyle = '#ffd27a'
  ;[-16, 4].forEach((left) => context.fillRect(x + left * unit, water - 22 * unit, 12 * unit, 12 * unit))
  drawGlow(context, x, water - 16 * unit, 70 * unit, '#ffb04a', 0.6)
  context.save()
  context.translate(x, water + 26 * unit)
  context.scale(0.3, 1)
  drawGlow(context, 0, 0, 58 * unit, '#ffb04a', 0.5)
  context.restore()
}

function paintNearShore(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  const unit = Math.max(0.6, Math.min(width / 1280, height / 760))
  context.fillStyle = '#050919'
  ridgePath(context, width + 60, height + 2, 54 * unit, 2.2, 1.2, -30)
  context.fill()
  const trees = [[-0.005, 470], [0.055, 330], [0.105, 210], [0.15, 120], [0.865, 150], [0.905, 260], [0.955, 390], [1.01, 510]]
  trees.forEach(([x, size]) => pine(context, x * width, height + 6, size * unit))
}

function drawMeteor(context: CanvasRenderingContext2D, meteor: Meteor, width: number, height: number, scale: number) {
  const progress = smoothstep(meteor.age / meteor.ttl)
  const fade = Math.sin((meteor.age / meteor.ttl) * Math.PI)
  const x = (meteor.x + meteor.length * progress) * width
  const y = meteor.y * height + meteor.length * progress * width * meteor.slope
  const tail = (60 + 130 * fade) * scale
  context.lineCap = 'round'
  for (let part = 0; part < 4; part += 1) {
    const reach = tail * (1 - part * 0.24)
    context.strokeStyle = `rgba(214,232,255,${fade * 0.26})`
    context.lineWidth = (1 + part * 0.7) * scale
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x - reach, y - reach * meteor.slope)
    context.stroke()
  }
  drawGlow(context, x, y, 10 * scale, '#e3f0ff', fade)
}

/** Canoa com remada em tempo de verdade: puxa, solta e desliza. */
function drawCanoe(context: CanvasRenderingContext2D, x: number, y: number, size: number, time: number, joy: number) {
  const stroke = time * 1.5
  const pull = Math.sin(stroke)
  const bob = Math.sin(time * 1.1) * 1.6
  const flicker = 0.86 + Math.sin(time * 5.3) * 0.05 + Math.sin(time * 3.1) * 0.06
  context.save()
  context.translate(x + pull * 3 * size, y + bob * size)
  context.scale(size, size)
  context.rotate(Math.sin(time * 1.1 + 0.8) * 0.012)

  context.strokeStyle = 'rgba(176,214,255,0.26)'
  context.lineWidth = 1.4
  context.beginPath()
  for (let wake = 0; wake < 4; wake += 1) {
    const back = 78 + wake * 34 + wrap(time * 14, 34)
    context.moveTo(-back, 7)
    context.lineTo(-back - 26 - wake * 6, 7 + wake * 3)
    context.moveTo(-back + 8, 11 + wake * 2)
    context.lineTo(-back - 14, 13 + wake * 5)
  }
  context.stroke()
  for (let row = 0; row < 5; row += 1) {
    context.fillStyle = `rgba(255,190,96,${0.3 - row * 0.05})`
    context.fillRect(62 - 11 + Math.sin(time * 2 + row * 1.7) * 5, 14 + row * 8, 22 - row * 2, 2.6)
  }
  drawGlow(context, 62, -34, 96 + joy * 60, '#ffb653', 0.62 * flicker)

  const row: Pose = {
    lean: 0.12 + pull * 0.2,
    hip: 0,
    armL: [0.95 - pull * 0.5, 0.3 + pull * 0.2],
    armR: [1.75 - pull * 0.3, 0.35],
    legL: [1.62, -0.12],
    legR: [1.5, -0.05],
  }
  drawFigure(context, -16, 32, 74, row, { skin: '#b9835c', hair: '#1a1420', shirt: '#b8523f', shorts: '#26304f', sleeve: 'long' })
  // Um cachorro curioso na proa.
  context.fillStyle = '#d9c3a0'
  context.beginPath()
  context.ellipse(38, -10, 9, 12, 0.2, 0, TAU)
  context.fill()
  context.save()
  context.translate(43, -24)
  context.rotate(Math.sin(time * 0.7) * 0.16 - joy * 0.35)
  context.beginPath()
  context.ellipse(0, 0, 7.5, 6.5, 0, 0, TAU)
  context.ellipse(7, 2, 5, 3.4, 0.1, 0, TAU)
  context.fill()
  context.fillStyle = '#7d5a3c'
  context.beginPath()
  context.ellipse(-4, 2, 3, 6.5, 0.25, 0, TAU)
  context.fill()
  context.fillStyle = '#1b1420'
  context.fillRect(10, 0, 2.6, 2.4)
  context.fillRect(2, -2.4, 1.8, 1.8)
  context.restore()

  const hull = context.createLinearGradient(0, -8, 0, 12)
  hull.addColorStop(0, '#a4593a')
  hull.addColorStop(1, '#3a1f2a')
  context.fillStyle = hull
  context.beginPath()
  context.moveTo(-78, -17)
  context.quadraticCurveTo(-58, -5, 0, -4)
  context.quadraticCurveTo(58, -5, 78, -17)
  context.quadraticCurveTo(76, 6, 54, 11)
  context.lineTo(-54, 11)
  context.quadraticCurveTo(-76, 6, -78, -17)
  context.fill()
  context.strokeStyle = '#e2a06a'
  context.lineWidth = 1.6
  context.beginPath()
  context.moveTo(-77, -16)
  context.quadraticCurveTo(-58, -5, 0, -4)
  context.quadraticCurveTo(58, -5, 77, -16)
  context.stroke()

  // O remo passa pelas duas mãos e só entra na água durante a puxada.
  const hand = ([shoulder, elbow]: [number, number]) => ({
    x: -16 + (Math.sin(row.lean) * 0.3 + (Math.sin(shoulder) + Math.sin(shoulder + elbow)) * 0.15) * 74,
    y: -5 + (0.03 - Math.cos(row.lean) * 0.3 + (Math.cos(shoulder) + Math.cos(shoulder + elbow)) * 0.15) * 74,
  })
  const upper = hand(row.armR)
  const lower = hand(row.armL)
  const reach = Math.hypot(lower.x - upper.x, lower.y - upper.y)
  context.save()
  context.translate(upper.x, upper.y)
  context.rotate(Math.atan2(lower.y - upper.y, lower.x - upper.x))
  context.strokeStyle = '#c79a63'
  context.lineWidth = 2.6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-5, 0)
  context.lineTo(reach + 26, 0)
  context.stroke()
  context.fillStyle = '#e0b67c'
  context.beginPath()
  context.ellipse(reach + 34 - Math.max(0, Math.cos(stroke)) * 4, 0, 12, 3.8, 0, 0, TAU)
  context.fill()
  context.restore()

  context.strokeStyle = '#6d4c33'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(66, -8)
  context.lineTo(68, -46)
  context.lineTo(62, -48)
  context.stroke()
  context.fillStyle = '#ffe3a0'
  context.beginPath()
  context.ellipse(62, -38, 4.6, 7, Math.sin(time * 1.3) * 0.12, 0, TAU)
  context.fill()
  context.restore()
}
