import {
  POSES,
  blendPose,
  createCrowd,
  createFalling,
  createFireworks,
  createFlag,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  ridgePath,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const NEON = ['#ff4fb0', '#48dcff', '#a65bff', '#ffc857']
const BEAT = 1.72
/** Segundos entre refrões, quando o palco inteiro cresce. */
const CHORUS = 17

const horizontal = (...colors: string[]) => (context: Context) => colors.forEach((color, index) => {
  context.fillStyle = color
  context.fillRect(0, (40 / colors.length) * index, 60, 40 / colors.length + 0.5)
})
const vertical = (...colors: string[]) => (context: Context) => colors.forEach((color, index) => {
  context.fillStyle = color
  context.fillRect((60 / colors.length) * index, 0, 60 / colors.length + 0.5, 40)
})
const nordic = (field: string, cross: string) => (context: Context) => {
  context.fillStyle = field
  context.fillRect(0, 0, 60, 40)
  context.fillStyle = cross
  context.fillRect(18, 0, 8, 40)
  context.fillRect(0, 16, 60, 8)
}
const FLAGS = [
  horizontal('#ffffff', '#00966e', '#d62612'),
  nordic('#006aa7', '#fecc02'),
  vertical('#008c45', '#f4f5f0', '#cd212a'),
  horizontal('#0057b7', '#ffd700'),
  vertical('#0055a4', '#ffffff', '#ef4135'),
  nordic('#ffffff', '#003580'),
  horizontal('#111111', '#dd0000', '#ffce00'),
  vertical('#169b62', '#ffffff', '#ff883e'),
  horizontal('#ffffff', '#dc143c'),
  vertical('#111111', '#fae042', '#ed2939'),
  horizontal('#fdb913', '#006a44', '#c1272d'),
  vertical('#002b7f', '#fcd116', '#ce1126'),
]

/** Oito tempos de dança; a pose muda no começo de cada batida e segura. */
const STEPS: Pose[] = [
  { lean: -0.04, hip: 0.02, armL: [2.55, 0.2], armR: [-2.55, -0.2], legL: [0.32, -0.04], legR: [-0.32, 0.04] },
  { lean: 0.26, hip: 0.09, armL: [0.9, 1.5], armR: [-0.7, 1.7], legL: [0.74, -1.1], legR: [-0.16, -0.75] },
  { lean: -0.12, hip: 0.01, armL: [2.2, 0], armR: [-0.7, 1.9], legL: [0.36, -0.08], legR: [-0.16, 0] },
  { lean: 0.05, hip: 0.01, armL: [1.57, 0], armR: [-1.57, 0], legL: [0.1, -0.1], legR: [-0.3, 0] },
  { lean: -0.22, hip: 0, armL: [1.6, 0.6], armR: [-1.4, 0.3], legL: [1.5, -0.15], legR: [-0.06, -0.06] },
  { lean: 0.12, hip: 0.04, armL: [1.9, 1.1], armR: [-1.1, -1.2], legL: [0.5, -0.7], legR: [-0.34, -0.05] },
  { lean: 0, hip: 0.01, armL: [2.95, -0.5], armR: [-0.5, 1.6], legL: [0.24, 0], legR: [-0.3, 0] },
  { lean: 0.2, hip: 0.06, armL: [0.4, 0.4], armR: [-0.9, -0.3], legL: [0.6, -0.9], legR: [-0.2, -0.45] },
]

/** Festival da canção à beira do Mar Negro: palco em arco, coreografia e um mar de luzes. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: ['#43217d', '#5b2a97', '#2c4a9b', '#87307f', '#35206b'], size: 12 })
    const fireworks = createFireworks(random, NEON)
    const glitter = createFalling({
      random,
      count: 110,
      flip: true,
      speed: [0.05, 0.13],
      size: [0.5, 1.2],
      draw(context, index) {
        context.fillStyle = NEON[index % 4]
        context.fillRect(-5, -3, 10, 6)
      },
    })
    const flags = FLAGS.map((paint, index) => ({
      wave: createFlag(60, 40, paint),
      x: (index + 0.5) / FLAGS.length + (random() - 0.5) * 0.03,
      lift: random(),
      phase: random() * TAU,
    }))
    const phones = Array.from({ length: 50 }, () => ({ x: random(), y: random(), phase: random() * TAU, tone: random() }))
    const floaters = Array.from({ length: 26 }, (_, index) => ({
      heart: index % 5 < 3, x: random(), y: random(), speed: 0.028 + random() * 0.04, size: 0.6 + random() * 1.1, phase: random() * TAU, color: NEON[index % 3],
    }))
    const gulls = Array.from({ length: 5 }, () => ({ x: random(), y: 0.08 + random() * 0.3, speed: 0.016 + random() * 0.016, phase: random() * TAU }))
    const levels = Array.from({ length: 48 }, () => ({ rate: 1.4 + random() * 2.2, phase: random() * TAU }))
    const beams = NEON.map((color) => createSprite(200, 900, (context) => {
      const light = context.createLinearGradient(0, -450, 0, 450)
      light.addColorStop(0, withAlpha(color, 0.62))
      light.addColorStop(0.3, withAlpha(color, 0.24))
      light.addColorStop(1, withAlpha(color, 0))
      context.fillStyle = light
      ;[[4, 98], [2, 52]].forEach(([near, far]) => {
        context.beginPath()
        context.moveTo(-near, -450)
        context.lineTo(near, -450)
        context.lineTo(far, 450)
        context.lineTo(-far, 450)
        context.fill()
      })
    }, 0.5))
    const backdrop = createLayer(paintBackdrop, 24)
    const stage = createLayer(paintStage)

    let time = 0
    let party = 0
    let hush = 0
    let accent = 0
    let nextRocket = 0
    let chorusPlayed = false
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.38 * delta)
        hush *= Math.exp(-0.75 * delta)
        accent *= Math.exp(-1.4 * delta)
        nextRocket -= delta
        if (party > 0.3 && nextRocket <= 0 && current) {
          nextRocket = 0.34
          const side = random() < 0.5 ? random() * 0.3 : 0.7 + random() * 0.3
          fireworks.launch(side * current.width, current.height * 0.55, current.height * (0.08 + random() * 0.2), 170)
        }
        const chorus = time % CHORUS > CHORUS - 5
        if (chorus && !chorusPlayed) emitAudioEvent?.({ cue: 'flare', x: 0.5, intensity: 0.3 })
        chorusPlayed = chorus
        fireworks.update(delta)
        glitter.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') accent = 1
        if (moment === 'wrong') hush = 1
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 2.4 : 1
          hush = 0
          nextRocket = 0
          glitter.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const { floor, radius, middle } = stageShape(viewport)
        const near = Math.max(scale, (height * 0.205) / 158)
        const pit = height - 158 * near
        const beat = time * BEAT
        const pulse = Math.exp(-(beat % 1) * 2.4)
        const verse = time % CHORUS
        const chorus = smoothstep((verse - (CHORUS - 5)) / 0.7) * (1 - smoothstep((verse - (CHORUS - 0.8)) / 0.8))
        const energy = Math.max(chorus * 0.8, Math.min(1, party)) * (1 - hush)
        const glow = 1 - hush * 0.6

        backdrop.draw(context, viewport, Math.sin(time * 0.1) * 12)
        drawWaterGlints(context, 0, height * 0.5, width, height * 0.7, time, '#8fd8ff', viewport.density)
        drawShip(context, wrap(time * 9 * scale + width * 0.1, width + 260 * scale) - 130 * scale, height * 0.535, scale, time)
        fireworks.draw(context)
        gulls.forEach((gull) => {
          const x = wrap(gull.x + time * gull.speed, 1.2) - 0.1
          drawGull(context, x * width, gull.y * height + Math.sin(time * 0.6 + gull.phase) * 16 * scale, 24 * scale, time, gull.phase)
        })

        drawLedArch(context, middle, floor, radius, time, pulse, energy, glow, levels)
        stage.draw(context, viewport)
        if (width > height) {
          ;[-1, 1].forEach((side) => drawSideScreen(context, middle + side * (radius + (width / 2 - radius) * 0.52), height * 0.4, (width / 2 - radius) * 0.66, time, side, glow))
        }

        // Canhões no arco e no chão; no erro, todos baixam a cabeça.
        const previous = context.globalCompositeOperation
        context.globalCompositeOperation = 'lighter'
        const count = width > height ? 9 : 7
        for (let index = 0; index < count; index += 1) {
          const u = index / (count - 1)
          const angle = Math.PI * (1 - u)
          const x = middle + Math.cos(angle) * radius * 1.09
          const y = floor - Math.sin(angle) * radius * 1.09
          const sweep = Math.sin(time * 0.62 + u * Math.PI * 2) * 0.62 + Math.sin(time * 0.27 + index) * 0.2
          const turn = lerp(sweep + (u - 0.5) * -0.8, (u - 0.5) * 0.12, clamp(hush * 1.4))
          const long = height / 1080
          beams[index % 4](context, x - Math.sin(turn) * 450 * long, y + Math.cos(turn) * 450 * long, long, turn, (0.4 + energy * 0.35 + accent * 0.2) * glow)
        }
        for (let index = 0; index < 5; index += 1) {
          const u = index / 4
          const x = lerp(-0.02, 1.02, u) * width
          const turn = Math.PI + Math.sin(time * 0.5 + index * 0.8) * 0.45 + (u - 0.5) * 0.5
          const long = height / 900
          beams[(index + 1) % 4](context, x - Math.sin(turn) * 450 * long, pit + 12 * near + Math.cos(turn) * 450 * long, long, turn, (0.24 + energy * 0.4) * glow)
        }
        context.globalCompositeOperation = previous
        for (let index = 0; index < count; index += 1) {
          const angle = Math.PI * (1 - index / (count - 1))
          drawGlow(context, middle + Math.cos(angle) * radius * 1.09, floor - Math.sin(angle) * radius * 1.09, 34 * scale, NEON[index % 4], glow)
        }

        // Chafarizes de faísca nas pontas do palco durante o refrão.
        if (energy > 0.02) {
          ;[-0.92, -0.62, 0.62, 0.92].forEach((side, index) => drawSparkFountain(context, middle + side * radius, floor + 14 * scale, height * 0.3 * energy, time + index * 0.3, energy))
        }

        const tall = Math.min(172 * scale, radius * 0.56)
        const dancers = width > height ? 6 : 4
        for (let index = 0; index < dancers; index += 1) {
          const side = index < dancers / 2 ? -1 : 1
          const rank = side < 0 ? dancers / 2 - index : index - dancers / 2 + 1
          // Uma frase em uníssono, outra em cânone.
          const canon = Math.floor(beat / 8) % 2 ? rank * 0.5 : 0
          const swap = Math.sin(time * 0.37) * radius * 0.05 * side
          const x = middle + side * (radius * (0.1 + rank * (width > height ? 0.22 : 0.27))) + swap
          const y = floor + (rank % 2 ? 22 : 9) * scale
          drawDancer(context, x, y, tall * (rank % 2 ? 1 : 0.94), beat - canon, side, index, energy, hush)
        }
        drawSinger(context, middle, floor + 34 * scale - chorus * 26 * scale, tall * 1.2, time, beat, energy, hush, chorus * 26 * scale)

        fillGradient(context, 0, pit - 34 * scale, width, 90 * scale, [[0, 'rgba(15,4,40,0)'], [0.6, 'rgba(15,4,40,0.75)'], [1, '#0f0428']])
        crowd.draw(context, 0, pit, width, time, 0.5 + energy * 0.7, near)
        fillGradient(context, 0, pit - 20 * scale, width, height - pit + 20 * scale, [[0, 'rgba(255,80,190,0.02)'], [0.25, 'rgba(120,40,190,0.26)'], [1, 'rgba(12,3,34,0.72)']])

        const visible = Math.round(phones.length * viewport.density)
        for (let index = 0; index < visible; index += 1) {
          const phone = phones[index]
          const sway = Math.sin(time * BEAT * Math.PI * 0.5 + phone.x * 3) * 9 * scale
          const x = phone.x * width + sway
          const y = pit + (4 + phone.y * 118) * near - energy * Math.abs(Math.sin(beat * Math.PI + phone.phase)) * 6 * scale
          const tone = phone.tone > 0.6 ? '#bfe9ff' : '#fff1d6'
          drawGlow(context, x, y, (16 + phone.y * 14) * scale, tone, 0.7 + Math.sin(time * 1.4 + phone.phase) * 0.15)
          context.fillStyle = '#ffffff'
          context.fillRect(x - 2 * scale, y - 3 * scale, 4 * scale, 6 * scale)
        }
        flags.forEach((flag, index) => {
          if (width < height && index % 2) return
          const x = flag.x * width + Math.sin(time * 1.1 + flag.phase) * 6 * scale
          const y = height - (34 + flag.lift * 40) * near - Math.abs(Math.sin(beat * Math.PI * 0.5 + flag.phase)) * (7 + energy * 15) * scale
          const size = (0.95 + flag.lift * 0.4) * (width > height ? near : scale)
          context.save()
          context.translate(x, y)
          context.rotate(Math.sin(time * BEAT * Math.PI * 0.5 + flag.phase) * 0.2)
          context.strokeStyle = '#e8d8ff'
          context.lineWidth = 2.6 * size
          context.lineCap = 'round'
          context.beginPath()
          context.moveTo(0, 90 * size)
          context.lineTo(0, -58 * size)
          context.stroke()
          flag.wave(context, 1, -57 * size, size * 1.1, time + flag.phase, 1.1)
          context.strokeStyle = ['#c98f62', '#e9bd94', '#7a4a2c'][index % 3]
          context.lineWidth = 9 * size
          context.beginPath()
          context.moveTo(-9 * size, 90 * size)
          context.lineTo(0, 16 * size)
          context.stroke()
          context.restore()
        })

        floaters.forEach((item, index) => {
          if (index >= floaters.length * viewport.density) return
          const progress = wrap(item.y + time * item.speed)
          const x = item.x * width + Math.sin(time * 0.8 + item.phase) * 34 * scale
          const alpha = Math.sin(progress * Math.PI) * 0.9
          const size = item.size * scale * (1 + pulse * 0.12 + energy * 0.4) * 15
          drawGlow(context, x, height * (1 - progress), size * 2.4, item.color, alpha * 0.4)
          context.fillStyle = withAlpha(item.color, alpha)
          if (item.heart) heart(context, x, height * (1 - progress), size, Math.sin(time + item.phase) * 0.25)
          else note(context, x, height * (1 - progress), size, Math.sin(time * 1.2 + item.phase) * 0.25)
        })
        if (energy > 0.05) {
          context.globalAlpha = Math.min(1, energy * 1.3)
          glitter.draw(context, viewport)
          context.globalAlpha = 1
        }
      },
    }
  },
}

function stageShape({ width, height }: LivingSceneViewport) {
  const floor = height * (width > height ? 0.68 : 0.735)
  return { floor, middle: width / 2, radius: Math.min(width * 0.44, height * 0.51) }
}

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const sea = height * 0.5
  fillGradient(context, -24, 0, width + 48, sea, [[0, '#0a0322'], [0.5, '#2b0f63'], [0.82, '#7a2394'], [1, '#e2569a']])
  for (let index = 0; index < 90; index += 1) {
    context.fillStyle = `rgba(240,225,255,${0.25 + ((index * 0.37) % 0.6)})`
    const size = (0.8 + ((index * 0.73) % 1.4)) * scale
    context.fillRect(wrap(index * 0.61803) * width, wrap(index * 0.4142) ** 1.4 * sea * 0.8, size, size)
  }
  ;[[0.11, 2.2, '#3f1a6d'], [0.07, 5.1, '#28104f']].forEach(([tall, seed, color]) => {
    ridgePath(context, width + 60, sea, height * (tall as number), seed as number, 1, -30)
    context.fillStyle = color as string
    context.fill()
  })
  // Cidade na baía, com as janelas acesas.
  let x = -24
  for (let index = 0; x < width + 24; index += 1) {
    const wide = (20 + ((index * 17) % 22)) * scale
    const tall = (18 + ((index * 29) % 46)) * scale
    context.fillStyle = index % 2 ? '#1d0c42' : '#261052'
    context.fillRect(x, sea - tall, wide, tall)
    for (let row = 0; row < tall / (9 * scale) - 1; row += 1) {
      for (let column = 0; column < 3; column += 1) {
        if ((index * 5 + row * 3 + column * 7) % 4 === 0) continue
        context.fillStyle = (index + row + column) % 3 ? '#ffd48a' : '#8fe6ff'
        context.fillRect(x + wide * (0.16 + column * 0.27), sea - tall + (4 + row * 9) * scale, 3 * scale, 4 * scale)
      }
    }
    x += wide + 2 * scale
  }
  fillGradient(context, -24, sea, width + 48, height - sea, [[0, '#a83d95'], [0.1, '#4a2389'], [0.35, '#1c1259'], [1, '#0c0428']])
}

/** Treliça do arco, piso espelhado e degraus. */
function paintStage(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const { floor, radius, middle } = stageShape(viewport)
  const outer = radius * 1.09
  context.lineCap = 'round'
  ;[outer - 9 * scale, outer + 9 * scale].forEach((size) => {
    context.strokeStyle = '#8f79c9'
    context.lineWidth = 3.4 * scale
    context.beginPath()
    context.arc(middle, floor, size, Math.PI, TAU)
    context.stroke()
  })
  context.lineWidth = 1.8 * scale
  context.strokeStyle = '#6b57a6'
  context.beginPath()
  const joints = 56
  for (let index = 0; index <= joints; index += 1) {
    const angle = Math.PI + (index / joints) * Math.PI
    const size = outer + (index % 2 ? 9 : -9) * scale
    context.lineTo(middle + Math.cos(angle) * size, floor + Math.sin(angle) * size)
  }
  context.stroke()
  const half = radius * 1.24
  const front = floor + 58 * scale
  const shine = context.createLinearGradient(middle - half, 0, middle + half, 0)
  shine.addColorStop(0, '#1b0a42')
  shine.addColorStop(0.25, '#5a2a9e')
  shine.addColorStop(0.5, '#e47fd0')
  shine.addColorStop(0.75, '#2d5fae')
  shine.addColorStop(1, '#1b0a42')
  context.fillStyle = shine
  context.beginPath()
  context.moveTo(middle - half * 0.92, floor - 6 * scale)
  context.lineTo(middle + half * 0.92, floor - 6 * scale)
  context.lineTo(middle + half * 1.08, front)
  context.lineTo(middle - half * 1.08, front)
  context.fill()
  context.fillStyle = 'rgba(12,3,40,0.42)'
  context.fill()
  fillGradient(context, middle - half * 1.08, front, half * 2.16, 30 * scale, [[0, '#3a1a78'], [1, '#12062f']])
  context.fillStyle = '#ff8bd0'
  context.fillRect(middle - half * 1.08, front - 2 * scale, half * 2.16, 4 * scale)
  if (width > height) {
    ;[-1, 1].forEach((side) => {
      const at = middle + side * (radius + (width / 2 - radius) * 0.52)
      context.fillStyle = '#281355'
      context.fillRect(at - 5 * scale, height * 0.4, 10 * scale, height * 0.4)
    })
  }
}

/** Telão: anéis que viajam para fora e um equalizador em leque. */
function drawLedArch(
  context: Context, x: number, y: number, radius: number, time: number, pulse: number, energy: number, glow: number,
  levels: ReadonlyArray<{ rate: number; phase: number }>,
) {
  context.fillStyle = '#12052f'
  context.beginPath()
  context.arc(x, y, radius * 1.03, Math.PI, TAU)
  context.fill()
  context.lineCap = 'butt'
  for (let ring = 0; ring < 9; ring += 1) {
    const travel = wrap(ring / 9 + time * 0.055)
    const size = radius * lerp(0.34, 1, travel)
    context.strokeStyle = withAlpha(NEON[ring % 3], Math.sin(travel * Math.PI) * (0.3 + energy * 0.2) * glow)
    context.lineWidth = radius * 0.035 * (0.5 + travel)
    context.beginPath()
    context.arc(x, y, size, Math.PI, TAU)
    context.stroke()
  }
  const inner = radius * 0.37
  for (let tone = 0; tone < 3; tone += 1) {
    context.strokeStyle = withAlpha(NEON[tone], 0.92 * glow)
    context.lineWidth = (Math.PI * inner) / levels.length * 0.95
    context.beginPath()
    levels.forEach((level, index) => {
      const u = index / (levels.length - 1)
      if (Math.floor(u * 2.99) !== tone) return
      const angle = Math.PI + 0.03 + u * (Math.PI - 0.06)
      const wave = 0.5 + Math.sin(time * level.rate * 2.1 + level.phase) * 0.28 + Math.sin(time * 1.6 - Math.abs(u - 0.5) * 12) * 0.22
      const length = radius * (0.06 + clamp(wave) * (0.3 + energy * 0.17)) * (0.35 + glow * 0.65)
      context.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner)
      context.lineTo(x + Math.cos(angle) * (inner + length), y + Math.sin(angle) * (inner + length))
    })
    context.stroke()
  }
  drawGlow(context, x, y - inner * 0.4, inner * (2.1 + pulse * 0.18), '#ff62bd', 0.5 * glow)
  context.fillStyle = withAlpha('#ffd6ef', 0.26 * glow)
  heart(context, x, y - inner * 0.5, inner * (0.62 + pulse * 0.05 + energy * 0.08), 0)
  context.strokeStyle = withAlpha('#ffffff', 0.7 * glow)
  context.lineWidth = Math.max(2, radius * 0.01)
  context.beginPath()
  context.arc(x, y, inner * 0.96, Math.PI, TAU)
  context.stroke()
}

function drawSideScreen(context: Context, x: number, y: number, wide: number, time: number, side: number, glow: number) {
  const tall = wide * 0.72
  drawGlow(context, x, y, wide * 0.95, side < 0 ? '#48dcff' : '#ff4fb0', 0.34 * glow)
  context.fillStyle = '#1a0a45'
  context.fillRect(x - wide / 2, y - tall / 2, wide, tall)
  for (let line = 0; line < 5; line += 1) {
    context.strokeStyle = withAlpha(NEON[(line + (side < 0 ? 1 : 0)) % 4], (0.9 - line * 0.13) * glow)
    context.lineWidth = wide * 0.016
    context.beginPath()
    for (let step = 0; step <= 26; step += 1) {
      const u = step / 26
      const swell = Math.sin(u * Math.PI) * tall * 0.36 * glow
      context.lineTo(x + (u - 0.5) * wide * 0.96, y + Math.sin(u * 9 + side * time * 2.4 + line * 0.55) * swell * Math.sin(time * 0.8 + line * 0.7))
    }
    context.stroke()
  }
  context.strokeStyle = '#b79cf5'
  context.lineWidth = wide * 0.02
  context.strokeRect(x - wide / 2, y - tall / 2, wide, tall)
}

function drawSparkFountain(context: Context, x: number, y: number, tall: number, time: number, strength: number) {
  drawGlow(context, x, y, tall * 0.42, '#ffcf7a', 0.7 * strength)
  const previous = context.globalCompositeOperation
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  for (let index = 0; index < 46; index += 1) {
    const age = wrap(index * 0.618 + time * 0.85)
    const spread = Math.sin(index * 12.9) * tall * 0.24
    const at = (value: number) => [x + spread * value, y - tall * (2.7 * value - 2.1 * value * value) * (0.7 + (index % 5) * 0.08)] as const
    const [fromX, fromY] = at(age)
    const [toX, toY] = at(Math.max(0, age - 0.07))
    context.strokeStyle = withAlpha(index % 3 ? '#ffd98a' : '#fff6de', (1 - age * age) * strength)
    context.lineWidth = tall * 0.018 * (1 - age * 0.5)
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.lineTo(toX, toY)
    context.stroke()
  }
  context.globalCompositeOperation = previous
}

function danceStep(beat: number): Pose {
  const step = Math.floor(beat)
  return blendPose(STEPS[wrap(step - 1, 8)], STEPS[wrap(step, 8)], (beat - step) * 1.9)
}

function drawDancer(context: Context, x: number, y: number, size: number, beat: number, side: number, index: number, energy: number, hush: number) {
  const sad: Pose = { ...POSES.stand, lean: 0.2, armL: [0.25, 0.1], armR: [0.1, 0.1] }
  const pose = blendPose(danceStep(beat), sad, clamp(hush * 1.3))
  const hop = Math.max(0, Math.sin(beat * TAU)) * size * (0.02 + energy * 0.07) * (1 - hush)
  drawGlow(context, x, y, size * 0.5, side < 0 ? '#48dcff' : '#ff4fb0', 0.35)
  drawFigure(context, x, y - hop, size, pose, {
    skin: ['#e9bd94', '#8a5836', '#c98f62', '#6f4326', '#f0c8a0', '#b87a50'][index],
    hair: ['#2a1512', '#15100f', '#c78a3c'][index % 3],
    shirt: side < 0 ? '#22c6ee' : '#ff58b4',
    shorts: '#f4ecff',
    socks: '#f4ecff',
    shoes: '#ffc857',
    sleeve: index % 2 ? 'long' : 'short',
  }, -side)
}

/** Cantora no praticável: vestido e cabelo ao vento, microfone na mão. */
function drawSinger(context: Context, x: number, y: number, size: number, time: number, beat: number, energy: number, hush: number, riser: number) {
  const phrase = Math.sin(time * 0.9)
  const reach = clamp(0.35 + phrase * 0.35 + energy * 0.7)
  const pose: Pose = {
    lean: -0.05 - energy * 0.1 + Math.sin(beat * Math.PI) * 0.025,
    hip: 0,
    armL: [1.05, 1.75],
    armR: blendPose({ ...POSES.stand, armR: [-0.5, -0.3] }, { ...POSES.stand, armR: [-2.5, 0.1] }, reach * (1 - hush)).armR,
    legL: [0.13, 0],
    legR: [-0.13, 0],
  }
  const skirt = context.createLinearGradient(x - size * 0.5, 0, x + size * 0.5, 0)
  skirt.addColorStop(0, '#3a1a78')
  skirt.addColorStop(0.45, '#e06cc8')
  skirt.addColorStop(1, '#2a1060')
  context.fillStyle = skirt
  context.beginPath()
  context.moveTo(x - size * 0.5, y)
  context.lineTo(x - size * 0.5, y + riser + size * 0.05)
  context.ellipse(x, y + riser + size * 0.05, size * 0.5, size * 0.06, 0, Math.PI, 0, true)
  context.lineTo(x + size * 0.5, y)
  context.fill()
  context.fillStyle = '#ffe3f6'
  context.beginPath()
  context.ellipse(x, y, size * 0.5, size * 0.06, 0, 0, TAU)
  context.fill()
  drawGlow(context, x, y - size * 0.5, size * 1.05, '#fff0d0', 0.42)

  const hip = y - size * 0.5
  const headX = x + Math.sin(pose.lean) * size * 0.4
  const headY = hip - size * 0.4
  const wind = 0.6 + energy * 0.5
  context.strokeStyle = '#d98a3f'
  context.lineCap = 'round'
  for (let lock = 0; lock < 6; lock += 1) {
    const flow = Math.sin(time * 3 + lock * 0.8) * size * 0.035
    context.lineWidth = size * 0.045
    context.beginPath()
    context.moveTo(headX - size * 0.02, headY - size * 0.035 + lock * size * 0.012)
    context.quadraticCurveTo(headX - size * 0.13, headY + (lock * 0.022 - 0.02) * size + flow, headX - size * (0.17 + wind * 0.1), headY + size * (0.05 + lock * 0.032) - flow)
    context.stroke()
  }
  const drawTrain = (tone: string, reachX: number, delay: number) => {
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(x - size * 0.066, hip - size * 0.05)
    context.quadraticCurveTo(x - size * 0.16, hip + size * 0.2, x - size * reachX, y - size * 0.05 + Math.sin(time * 2.4 - delay) * size * 0.035)
    context.quadraticCurveTo(x - size * reachX * 0.5, y + size * 0.01 + Math.sin(time * 2.4 - delay - 1) * size * 0.02, x + size * 0.02, y - size * 0.02)
    context.quadraticCurveTo(x + size * 0.12, hip + size * 0.2, x + size * 0.066, hip - size * 0.05)
    context.fill()
  }
  drawTrain('#c98a1f', 0.52 * wind + 0.12, 0.8)
  drawFigure(context, x, y, size, pose, { skin: '#efc3a0', hair: '#d98a3f', shirt: '#ffd76a', shorts: '#ffd76a', shoes: '#fff3cf' })
  drawTrain('#ffd76a', 0.34 * wind + 0.06, 0)
  for (let spark = 0; spark < 12; spark += 1) {
    const shine = Math.max(0, Math.sin(time * 2.6 + spark * 2.1))
    drawGlow(context, x + Math.sin(spark * 7.3) * size * 0.08, hip - size * 0.24 + (spark / 12) * size * 0.62, size * 0.04 * shine, '#ffffff', shine)
  }
  // O microfone fica na mão da frente, junto ao rosto.
  const elbowX = x + Math.sin(pose.lean) * size * 0.3 + Math.sin(pose.armL[0]) * size * 0.15
  const elbowY = hip - Math.cos(pose.lean) * size * 0.27 + Math.cos(pose.armL[0]) * size * 0.15
  const total = pose.armL[0] + pose.armL[1]
  const handX = elbowX + Math.sin(total) * size * 0.15
  const handY = elbowY + Math.cos(total) * size * 0.15
  context.strokeStyle = '#2a2140'
  context.lineWidth = size * 0.03
  context.beginPath()
  context.moveTo(handX + size * 0.02, handY + size * 0.05)
  context.lineTo(handX - size * 0.012, handY - size * 0.03)
  context.stroke()
  context.fillStyle = '#dfe6ff'
  context.beginPath()
  context.arc(handX - size * 0.018, handY - size * 0.042, size * 0.024, 0, TAU)
  context.fill()
}

function drawShip(context: Context, x: number, y: number, scale: number, time: number) {
  const bob = Math.sin(time * 0.9) * 1.6 * scale
  context.save()
  context.translate(x, y + bob)
  context.scale(scale, scale)
  context.fillStyle = '#ece4ff'
  context.beginPath()
  context.moveTo(-86, -8)
  context.lineTo(98, -12)
  context.quadraticCurveTo(84, 12, 66, 12)
  context.lineTo(-74, 12)
  context.closePath()
  context.fill()
  context.fillStyle = '#cbb8f2'
  context.fillRect(-64, -24, 116, 16)
  context.fillRect(-44, -37, 74, 13)
  context.fillStyle = '#ffd98a'
  for (let index = 0; index < 9; index += 1) context.fillRect(-58 + index * 12, -20, 7, 6)
  context.strokeStyle = '#cbb8f2'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(-6, -37)
  context.lineTo(-6, -72)
  context.stroke()
  context.restore()
  for (let index = 0; index < 13; index += 1) {
    const u = index / 12
    const lightX = x + lerp(-84, 94, u) * scale
    const top = u < 0.44 ? lerp(-10, -72, u / 0.44) : lerp(-72, -14, (u - 0.44) / 0.56)
    drawGlow(context, lightX, y + bob + top * scale, 9 * scale, NEON[index % 4], 0.9)
  }
}

function drawGull(context: Context, x: number, y: number, size: number, time: number, phase: number) {
  // Alterna batidas e planeio.
  const glide = smoothstep(0.5 + Math.sin(time * 0.7 + phase) * 1.4)
  const flap = lerp(Math.sin(time * 6.5 + phase), 0.25, glide)
  context.fillStyle = '#f4e9ff'
  context.beginPath()
  context.moveTo(x - size * 1.15, y - flap * size * 0.55)
  context.quadraticCurveTo(x - size * 0.6, y - size * 0.42 - flap * size * 0.35, x - size * 0.1, y - size * 0.08)
  context.quadraticCurveTo(x + size * 0.02, y - size * 0.2, x + size * 0.12, y - size * 0.08)
  context.quadraticCurveTo(x + size * 0.6, y - size * 0.42 - flap * size * 0.35, x + size * 1.15, y - flap * size * 0.55)
  context.quadraticCurveTo(x + size * 0.55, y - size * 0.16 - flap * size * 0.25, x + size * 0.12, y + size * 0.12)
  context.quadraticCurveTo(x, y + size * 0.22, x - size * 0.12, y + size * 0.12)
  context.quadraticCurveTo(x - size * 0.55, y - size * 0.16 - flap * size * 0.25, x - size * 1.15, y - flap * size * 0.55)
  context.fill()
}

function heart(context: Context, x: number, y: number, size: number, turn: number) {
  context.save()
  context.translate(x, y)
  context.rotate(turn)
  context.beginPath()
  context.moveTo(0, size * 0.85)
  context.bezierCurveTo(-size * 1.5, -size * 0.1, -size * 0.8, -size * 1.15, 0, -size * 0.4)
  context.bezierCurveTo(size * 0.8, -size * 1.15, size * 1.5, -size * 0.1, 0, size * 0.85)
  context.fill()
  context.restore()
}

function note(context: Context, x: number, y: number, size: number, turn: number) {
  context.save()
  context.translate(x, y)
  context.rotate(turn)
  context.beginPath()
  context.ellipse(-size * 0.55, size * 0.7, size * 0.38, size * 0.27, -0.3, 0, TAU)
  context.ellipse(size * 0.65, size * 0.5, size * 0.38, size * 0.27, -0.3, 0, TAU)
  context.rect(-size * 0.32, -size * 0.75, size * 0.14, size * 1.4)
  context.rect(size * 0.88, -size * 0.95, size * 0.14, size * 1.4)
  context.moveTo(-size * 0.32, -size * 0.8)
  context.lineTo(size * 1.02, -size * 1.05)
  context.lineTo(size * 1.02, -size * 0.65)
  context.lineTo(-size * 0.32, -size * 0.4)
  context.fill()
  context.restore()
}
