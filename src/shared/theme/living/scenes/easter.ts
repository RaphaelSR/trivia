import {
  createClouds,
  createFalling,
  createLayer,
  createSprite,
  drawGlow,
  fillGradient,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, getActiveCount, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>
type Fur = { coat: string; inner: string; bow: string }

const EGGS = [
  ['#7c3aed', '#fde68a', '#ffffff'],
  ['#f472b6', '#ffffff', '#7dd3fc'],
  ['#38bdf8', '#fef08a', '#f472b6'],
  ['#fb923c', '#ffffff', '#a78bfa'],
  ['#34d399', '#fef9c3', '#f472b6'],
  ['#facc15', '#f472b6', '#7c3aed'],
] as const
const FURS: readonly Fur[] = [
  { coat: '#fffaf5', inner: '#ffb8d2', bow: '#7c3aed' },
  { coat: '#d9b08c', inner: '#ffc9d6', bow: '#38bdf8' },
  { coat: '#b9b3c9', inner: '#ffc4dc', bow: '#f472b6' },
  { coat: '#f3d9b8', inner: '#ffb8c9', bow: '#34d399' },
]
const PAINT_CYCLE = 12

/** Campina de primavera: coelhos saltando e pintando ovos, pintinhos e arco-íris. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 24)
    const meadow = createLayer(paintMeadow, 36)
    const clouds = createClouds(random, '#ffffff', 5, 'rgba(150,120,210,0.14)')
    const eggs = EGGS.map((_, kind) => createSprite(108, 136, (context) => paintEgg(context, kind)))
    const crown = createSprite(420, 340, paintCrown)
    const tufts = [0, 1, 2, 3].map((kind) => createSprite(130, 120, (context) => paintTuft(context, kind)))
    const petals = createFalling({
      random,
      count: 54,
      flip: true,
      speed: [0.035, 0.09],
      size: [0.7, 1.5],
      sway: 0.035,
      wind: 0.022,
      draw(context, index) {
        context.fillStyle = ['#ffc6de', '#ffffff', '#e2ccff'][index % 3]
        context.beginPath()
        context.ellipse(0, 0, 6.5, 4, 0.2, 0, TAU)
        context.fill()
      },
    })
    const hoppers = [
      { hops: 0.4, start: 0.05, y: 0.665, size: 82, pace: 0.95, facing: 1, fur: 1, cargo: 0 },
      { hops: 2.2, start: 0.42, y: 0.69, size: 88, pace: 1.05, facing: 1, fur: 2, cargo: 3 },
      { hops: 1.7, start: 0.86, y: 0.72, size: 96, pace: 0.9, facing: -1, fur: 3, cargo: 1 },
      { hops: 0.1, start: 0.62, y: 0.955, size: 148, pace: 1.1, facing: -1, fur: 0, cargo: 4 },
    ]
    const rollers = Array.from({ length: 5 }, (_, index) => ({ x: index / 5 + random() * 0.08, speed: 0.045 + random() * 0.03, y: 0.8 + random() * 0.18, size: 0.42 + random() * 0.18, kind: index }))
    const chicks = [
      { x: 0.045, y: 0.93, size: 1.1, offset: 0, kind: 1, pop: 0 },
      { x: 0.47, y: 0.965, size: 0.95, offset: 3.4, kind: 2, pop: 0 },
      { x: 0.575, y: 0.86, size: 0.8, offset: 6.1, kind: 5, pop: 0 },
      { x: 0.79, y: 0.955, size: 1.05, offset: 7.7, kind: 4, pop: 0 },
    ]
    const butterflies = Array.from({ length: 8 }, (_, index) => ({ x: (index + 0.5) / 8, y: 0.25 + random() * 0.5, phase: random() * TAU, color: ['#f472b6', '#7c5cf0', '#fbbf24', '#38bdf8'][index % 4] }))
    const flying: Array<{ x: number; y: number; vx: number; vy: number; spin: number; angle: number; kind: number; size: number }> = []

    let view: LivingSceneViewport | null = null
    let time = 0
    let joy = 0
    let cheer = 0
    let droop = 0
    let peek = 5
    let throws = 0
    let nextThrow = 0
    let paint = PAINT_CYCLE * 0.45
    let painted = 0

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 3.4)
        cheer = lerp(cheer, clamp(joy * 1.6), 1 - Math.exp(-6 * delta))
        droop = Math.max(0, droop - delta / 1.9)
        petals.update(delta)
        peek += delta
        if (peek > 17) peek = 0
        paint += delta
        if (paint > PAINT_CYCLE) {
          paint -= PAINT_CYCLE
          painted += 1
        }
        hoppers.forEach((rabbit) => {
          rabbit.hops += rabbit.pace * (1 + joy * 0.5) * delta
        })
        rollers.forEach((egg) => {
          egg.x = wrap(egg.x + 0.1 + egg.speed * delta, 1.2) - 0.1
        })
        chicks.forEach((chick) => {
          chick.pop = lerp(chick.pop, joy > 0.1 ? 1 : 0, 1 - Math.exp(-5 * delta))
        })
        nextThrow -= delta
        if (throws > 0 && nextThrow <= 0 && view) {
          throws -= 1
          nextThrow = 0.09
          const scale = viewportScale(view)
          const side = throws % 2
          flying.push({
            x: view.width * (side ? 0.93 : 0.03), y: view.height * 0.86,
            vx: (side ? -1 : 1) * (90 + random() * 460) * scale * (view.width < view.height ? 0.6 : 1), vy: -(620 + random() * 330) * scale,
            spin: (random() - 0.5) * 9, angle: random() * TAU, kind: Math.floor(random() * EGGS.length), size: 0.36 + random() * 0.26,
          })
        }
        for (let index = flying.length - 1; index >= 0; index -= 1) {
          const egg = flying[index]
          egg.vy += 680 * (view ? viewportScale(view) : 1) * delta
          egg.x += egg.vx * delta
          egg.y += egg.vy * delta
          egg.angle += egg.spin * delta
          if (view && egg.y > view.height + 90) flying.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          petals.gust()
          if (peek > 5.5) peek = 0
        }
        if (moment === 'wrong') droop = 1
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'game-end' ? 2 : 1
          throws = moment === 'game-end' ? 60 : 24
          petals.gust()
          if (peek > 5.5) peek = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.3 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const narrow = width < height
        const drift = Math.sin(time * 0.13)
        const sad = Math.sin(clamp(droop) * Math.PI)

        backdrop.draw(context, viewport, drift * 4)
        clouds.draw(context, viewport, time, height * 0.08, height * 0.34, 0.95, scale)
        meadow.draw(context, viewport, drift * 10)
        drawSmoke(context, viewport, scale, time, drift * 10)

        hoppers.slice(0, 3).forEach((rabbit) => placeHopper(context, rabbit, viewport, scale, eggs, cheer, sad))

        ;[[-0.01, 1], [1.01, -1]].forEach(([u, side], index) => {
          const size = scale * (narrow ? 0.72 : 1.05)
          const x = u * width
          const base = height * 0.82
          context.strokeStyle = '#9a6b5e'
          context.lineCap = 'round'
          context.lineWidth = 34 * size
          context.beginPath()
          context.moveTo(x, base)
          context.quadraticCurveTo(x + side * 18 * size, base - 150 * size, x + side * 6 * size, base - 330 * size)
          context.stroke()
          context.lineWidth = 15 * size
          context.beginPath()
          context.moveTo(x + side * 14 * size, base - 190 * size)
          context.quadraticCurveTo(x + side * 60 * size, base - 230 * size, x + side * 84 * size, base - 300 * size)
          context.stroke()
          crown(context, x + side * 20 * size + Math.sin(time * 0.8 + index * 2) * 7 * size, base - 390 * size, size, Math.sin(time * 0.8 + index * 2 - 0.5) * 0.022, 1, side)
        })

        rollers.slice(0, getActiveCount(rollers.length, viewport)).forEach((egg) => {
          const x = egg.x * width
          const turn = x / (48 * egg.size * scale)
          const y = egg.y * height
          shadow(context, x, y, 44 * egg.size * scale)
          eggs[egg.kind](context, x, y - (56 + Math.abs(Math.cos(turn)) * 9) * egg.size * scale, egg.size * scale, turn)
        })

        const painterX = width * (narrow ? 0.3 : 0.245)
        drawEasel(context, painterX, height * 0.86, scale * (narrow ? 0.9 : 1.12), width, eggs, paint, painted, time, cheer, sad)
        drawBasket(context, width * (narrow ? 0.87 : 0.925), height * 0.965, scale * (narrow ? 0.8 : 1.12), eggs, time, cheer)

        chicks.forEach((chick) => {
          const beat = wrap((time + chick.offset) / 9)
          const natural = smoothstep((beat - 0.22) / 0.07) * (1 - smoothstep((beat - 0.82) / 0.08))
          const shake = beat < 0.22 ? Math.sin(time * 19) * 0.09 * Math.max(0, Math.sin(beat * 43)) : 0
          drawHatching(context, chick.x * width, chick.y * height, chick.size * scale, Math.max(natural, chick.pop), shake, chick.kind, time + chick.offset, cheer)
        })

        const count = Math.ceil(width / (92 * scale)) + 1
        for (let index = 0; index < count; index += 1) {
          const sway = Math.sin(time * 1.5 - index * 0.7)
          tufts[index % 4](context, index * 92 * scale + sway * 4 * scale, height - (22 + (index * 37) % 20) * scale, scale * (0.85 + ((index * 53) % 30) / 100), sway * 0.05)
        }
        placeHopper(context, hoppers[3], viewport, scale, eggs, cheer, sad)

        butterflies.slice(0, getActiveCount(butterflies.length, viewport)).forEach((butterfly) => {
          const angle = time * 0.34 + butterfly.phase
          drawButterfly(
            context,
            (butterfly.x + Math.sin(angle) * 0.11 + Math.sin(angle * 2.3) * 0.02) * width,
            (butterfly.y + Math.sin(angle * 1.7) * 0.09) * height + Math.sin(time * 5.4 + butterfly.phase) * 5 * scale,
            scale * 1.15,
            time * 9 + butterfly.phase,
            Math.cos(angle),
            butterfly.color,
          )
        })
        flying.forEach((egg) => eggs[egg.kind](context, egg.x, egg.y, egg.size * scale, egg.angle))
        drawPeeker(context, width * (narrow ? 0.55 : 0.66), height, scale * (narrow ? 1 : 1.25), peek, time, sad, cheer)
        petals.draw(context, viewport)
      },
    }
  },
}

function noise(value: number) {
  const seed = Math.sin(value * 127.1) * 43758.5453
  return seed - Math.floor(seed)
}

function oval(context: Context, x: number, y: number, radiusX: number, radiusY: number, color: string, rotation = 0) {
  context.fillStyle = color
  context.beginPath()
  context.ellipse(x, y, radiusX, radiusY, rotation, 0, TAU)
  context.fill()
}

function shadow(context: Context, x: number, y: number, radius: number) {
  oval(context, x, y, radius, radius * 0.17, 'rgba(48,92,52,0.24)')
}

/* ── Cenário parado ───────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  fillGradient(context, -24, 0, width + 48, height, [[0, '#9fc9ff'], [0.34, '#d5d6ff'], [0.62, '#ffe3ef'], [1, '#fff4d8']])
  const sunX = width * 0.2
  const sunY = height * 0.18
  drawGlow(context, sunX, sunY, height * 0.55, '#fff2bd', 0.95, false)
  oval(context, sunX, sunY, height * 0.055, height * 0.055, '#fffbe2')

  const radius = Math.max(width * 0.4, height * 0.5)
  const thick = radius * 0.042
  const colors = ['#ff8fa8', '#ffb981', '#ffe88a', '#a8e6a0', '#8fd0f7', '#a9a4f5', '#dba6f0']
  context.lineWidth = thick + 1
  colors.forEach((color, band) => {
    context.strokeStyle = withAlpha(color, 0.78)
    context.beginPath()
    context.arc(width * 0.57, height * 0.72, radius - band * thick, Math.PI, TAU)
    context.stroke()
  })
}

function hill(context: Context, width: number, height: number, top: number, swell: number, phase: number, from: string, to: string) {
  context.beginPath()
  context.moveTo(-36, height)
  for (let x = -36; x <= width + 46; x += 10) {
    const u = x / width
    context.lineTo(x, height * (top - Math.sin(u * 5.2 + phase) * swell - Math.sin(u * 9.1 + phase * 2) * swell * 0.3))
  }
  context.lineTo(width + 46, height)
  context.closePath()
  const gradient = context.createLinearGradient(0, height * (top - swell), 0, height)
  gradient.addColorStop(0, from)
  gradient.addColorStop(1, to)
  context.fillStyle = gradient
  context.fill()
}

function homes({ width, height }: LivingSceneViewport) {
  return [
    { x: width * 0.38, y: height * 0.625, size: 0.92, kind: 0 },
    { x: width * 0.7, y: height * 0.6, size: 1.12, kind: 1 },
    { x: width * 0.86, y: height * 0.64, size: 0.8, kind: 2 },
  ]
}

function paintMeadow(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  hill(context, width, height, 0.55, 0.05, 0.6, '#cdeeb4', '#a6da92')
  for (let index = 0; index < 16; index += 1) {
    const x = noise(index + 3) * width
    const y = height * (0.55 + noise(index) * 0.035)
    const size = (12 + noise(index + 8) * 13) * unit
    context.fillStyle = '#a07a68'
    context.fillRect(x - 2 * unit, y, 4 * unit, size * 1.5)
    ;[[-0.5, 0, 0.8], [0.5, 0, 0.8], [0, -0.6, 0.95]].forEach(([dx, dy, radius]) => oval(context, x + dx * size, y + dy * size, radius * size, radius * size, ['#ffbfdc', '#d9c4ff', '#ffd9e8'][index % 3]))
  }
  hill(context, width, height, 0.625, 0.035, 2.7, '#b2e292', '#84cc74')
  homes(viewport).forEach((home) => paintHome(context, home.x, home.y, home.size * unit, home.kind))
  hill(context, width, height, 0.75, 0.016, 4.4, '#9fda7d', '#58ae55')
  // Caminho claro e flores miúdas.
  context.fillStyle = 'rgba(255,244,208,0.75)'
  context.beginPath()
  context.moveTo(width * 0.7, height * 0.735)
  context.bezierCurveTo(width * 0.66, height * 0.8, width * 0.5, height * 0.8, width * 0.4, height)
  context.lineTo(width * 0.56, height)
  context.bezierCurveTo(width * 0.6, height * 0.84, width * 0.7, height * 0.8, width * 0.703, height * 0.735)
  context.fill()
  for (let index = 0; index < 90; index += 1) {
    const depth = noise(index + 71)
    const x = noise(index + 20) * width
    const y = height * (0.66 + depth * 0.33)
    const size = (1.6 + depth * 2.6) * unit
    const color = ['#ffffff', '#ffd1e6', '#fff0a3', '#d9c6ff'][index % 4]
    for (let petal = 0; petal < 5; petal += 1) oval(context, x + Math.cos((petal / 5) * TAU) * size, y + Math.sin((petal / 5) * TAU) * size * 0.8, size * 0.72, size * 0.62, color)
    oval(context, x, y, size * 0.55, size * 0.5, '#ffb52e')
  }
}

function eggPath(context: Context, wide: number, tall: number) {
  context.beginPath()
  context.moveTo(0, -tall)
  context.bezierCurveTo(wide * 0.72, -tall, wide, -tall * 0.05, wide, tall * 0.25)
  context.bezierCurveTo(wide, tall * 0.78, wide * 0.52, tall, 0, tall)
  context.bezierCurveTo(-wide * 0.52, tall, -wide, tall * 0.78, -wide, tall * 0.25)
  context.bezierCurveTo(-wide, -tall * 0.05, -wide * 0.72, -tall, 0, -tall)
  context.closePath()
}

/** Casinha em forma de ovo, com porta, janela e chaminé. */
function paintHome(context: Context, x: number, y: number, unit: number, kind: number) {
  const [base, second, third] = EGGS[kind]
  context.save()
  context.translate(x, y)
  context.scale(unit, unit)
  context.fillStyle = '#b98a78'
  context.fillRect(20, -124, 15, 40)
  context.fillStyle = '#e8c4b4'
  context.fillRect(17, -128, 21, 8)
  context.translate(0, -52)
  context.save()
  eggPath(context, 52, 70)
  context.fillStyle = shade(base, 0.42)
  context.fill()
  context.clip()
  context.fillStyle = shade(second, 0.15)
  context.fillRect(-60, -40, 120, 13)
  context.fillStyle = shade(third, 0.25)
  for (let spot = 0; spot < 6; spot += 1) oval(context, -46 + spot * 18, -14, 5, 5, shade(third, 0.25))
  context.fillStyle = 'rgba(70,30,110,0.12)'
  context.fillRect(20, -70, 40, 150)
  context.restore()
  context.fillStyle = '#8a5a48'
  context.beginPath()
  context.arc(-8, 36, 15, Math.PI, TAU)
  context.lineTo(7, 68)
  context.lineTo(-23, 68)
  context.fill()
  oval(context, 2, 50, 2.2, 2.2, '#ffe08a')
  oval(context, 26, 18, 12, 12, '#ffffff')
  oval(context, 26, 18, 9, 9, '#ffe9a0')
  context.fillStyle = '#ffffff'
  context.fillRect(25, 9, 2, 18)
  context.fillRect(17, 17, 18, 2)
  context.restore()
}

function paintEgg(context: Context, kind: number) {
  const [base, second, third] = EGGS[kind]
  context.save()
  eggPath(context, 48, 62)
  context.fillStyle = base
  context.fill()
  context.clip()
  const zigzag = (y: number, color: string, thick: number) => {
    context.strokeStyle = color
    context.lineWidth = thick
    context.lineJoin = 'round'
    context.beginPath()
    for (let step = 0; step <= 12; step += 1) context.lineTo(-54 + step * 9, y + (step % 2 ? -7 : 7))
    context.stroke()
  }
  const band = (y: number, tall: number, color: string) => {
    context.fillStyle = color
    context.fillRect(-60, y, 120, tall)
  }
  const spots = (y: number, radius: number, color: string, gap: number) => {
    for (let x = -54; x <= 54; x += gap) oval(context, x, y, radius, radius, color)
  }
  if (kind % 3 === 0) {
    band(-10, 26, second)
    zigzag(3, third === '#ffffff' ? base : third, 6)
    spots(-28, 5, second, 18)
    spots(34, 6, second, 20)
  } else if (kind % 3 === 1) {
    zigzag(-22, second, 7)
    zigzag(-4, third, 7)
    zigzag(14, second, 7)
    spots(38, 6, third, 18)
  } else {
    band(-34, 9, second)
    band(28, 9, second)
    for (let x = -40; x <= 40; x += 27) {
      for (let petal = 0; petal < 5; petal += 1) oval(context, x + Math.cos((petal / 5) * TAU) * 7, Math.sin((petal / 5) * TAU) * 7, 5.4, 5.4, third)
      oval(context, x, 0, 4, 4, second)
    }
  }
  oval(context, 22, 14, 46, 70, 'rgba(60,20,100,0.1)', 0.2)
  oval(context, -8, -6, 44, 60, withAlpha('#ffffff', 0.06))
  oval(context, -20, -30, 9, 17, 'rgba(255,255,255,0.6)', 0.42)
  context.restore()
}

function paintCrown(context: Context) {
  for (let blob = 0; blob < 26; blob += 1) {
    const angle = noise(blob) * TAU
    const far = Math.sqrt(noise(blob + 40))
    oval(context, Math.cos(angle) * far * 136, Math.sin(angle) * far * 92 + 8, 56, 50, ['#ef9cc4', '#f6b3d3', '#fbc4de'][Math.min(2, Math.floor(blob / 9))])
  }
  for (let flower = 0; flower < 120; flower += 1) {
    const angle = noise(flower + 200) * TAU
    const far = Math.sqrt(noise(flower + 90))
    const x = Math.cos(angle) * far * 176
    const y = Math.sin(angle) * far * 128 + 4
    const size = 5 + noise(flower + 7) * 4
    for (let petal = 0; petal < 5; petal += 1) {
      const turn = (petal / 5) * TAU + angle
      oval(context, x + Math.cos(turn) * size * 0.75, y + Math.sin(turn) * size * 0.75, size * 0.62, size * 0.62, flower % 3 ? '#fff3f9' : '#ffd8ea')
    }
    oval(context, x, y, size * 0.34, size * 0.34, '#e0609a')
  }
}

function paintTuft(context: Context, kind: number) {
  context.lineCap = 'round'
  for (let blade = 0; blade < 13; blade += 1) {
    const x = -52 + blade * 8.6
    context.strokeStyle = ['#4a9d4a', '#6cbf57', '#3d8c45'][blade % 3]
    context.lineWidth = 6
    context.beginPath()
    context.moveTo(x, 58)
    context.quadraticCurveTo(x + (noise(blade + kind) - 0.5) * 8, 30, x + (noise(blade + kind * 9) - 0.5) * 30, 6 + noise(blade * 3 + kind) * 22)
    context.stroke()
  }
  const color = ['#f472b6', '#fde047', '#ffffff', '#a78bfa'][kind]
  ;[-32, 4, 36].forEach((x, index) => {
    const y = [-14, -34, -8][index]
    context.strokeStyle = '#3f8f47'
    context.lineWidth = 4.5
    context.beginPath()
    context.moveTo(x * 0.8, 58)
    context.quadraticCurveTo(x * 0.8, 20, x, y)
    context.stroke()
    if (kind % 2) {
      for (let petal = 0; petal < 8; petal += 1) oval(context, x + Math.cos((petal / 8) * TAU) * 11, y + Math.sin((petal / 8) * TAU) * 10, 6.4, 6, color)
      oval(context, x, y, 7, 6.6, kind === 1 ? '#e2791f' : '#ffd54a')
      return
    }
    context.fillStyle = shade(color, -0.12)
    context.beginPath()
    context.ellipse(x, y - 2, 11, 16, 0, 0, TAU)
    context.fill()
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x - 14, y - 16)
    context.quadraticCurveTo(x - 16, y + 14, x, y + 15)
    context.quadraticCurveTo(x + 16, y + 14, x + 14, y - 16)
    context.lineTo(x + 6, y - 5)
    context.lineTo(x, y - 18)
    context.lineTo(x - 6, y - 5)
    context.fill()
  })
}

function drawSmoke(context: Context, viewport: LivingSceneViewport, scale: number, time: number, offset: number) {
  homes(viewport).forEach((home, index) => {
    for (let puff = 0; puff < 4; puff += 1) {
      const age = wrap(time * 0.16 + puff / 4 + index * 0.13)
      const size = home.size * scale
      context.globalAlpha = Math.sin(age * Math.PI) * 0.75
      oval(context, home.x + offset + (28 + Math.sin(age * 5 + index) * 9 + age * 22) * size, home.y - (134 + age * 74) * size, (6 + age * 15) * size, (6 + age * 13) * size, '#ffffff')
    }
  })
  context.globalAlpha = 1
}

/* ── Coelhos ──────────────────────────────────────────────────────────────── */

function drawEar(context: Context, x: number, y: number, long: number, wide: number, angle: number, fur: Fur, back = false) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.fillStyle = shade(fur.coat, back ? -0.14 : 0)
  context.beginPath()
  context.moveTo(-wide * 0.5, 0)
  context.bezierCurveTo(-wide * 1.15, -long * 0.6, -wide * 0.5, -long, 0, -long)
  context.bezierCurveTo(wide * 0.5, -long, wide * 1.15, -long * 0.6, wide * 0.5, 0)
  context.fill()
  oval(context, 0, -long * 0.5, wide * 0.42, long * 0.36, fur.inner)
  context.restore()
}

type Hopper = { hops: number; start: number; y: number; size: number; pace: number; facing: number; fur: number; cargo: number }

function placeHopper(context: Context, rabbit: Hopper, { width, height }: LivingSceneViewport, scale: number, eggs: readonly Sprite[], cheer: number, sad: number) {
  const size = rabbit.size * scale
  const phase = wrap(rabbit.hops)
  const air = clamp((phase - 0.34) / 0.66)
  const span = width + size * 3
  const travelled = (Math.floor(rabbit.hops) + air) * size * 1.25
  const x = wrap(rabbit.start * span + travelled * rabbit.facing, span) - size * 1.5
  drawHopper(context, x, rabbit.y * height, size, phase, FURS[rabbit.fur], rabbit.facing, eggs[rabbit.cargo], cheer, sad)
}

/** Coelho de perfil em um salto: encolhe, estica na subida e amassa na chegada. */
function drawHopper(context: Context, x: number, y: number, size: number, phase: number, fur: Fur, facing: number, egg: Sprite, cheer: number, sad: number) {
  const air = clamp((phase - 0.34) / 0.66)
  const lift = 4 * air * (1 - air)
  const squash = phase < 0.34 ? Math.sin((phase / 0.34) * Math.PI) : 0
  const stretch = lift * 0.1
  shadow(context, x, y, size * (0.52 - lift * 0.18))
  context.save()
  context.translate(x, y - lift * size * (0.5 + cheer * 0.45))
  context.scale(facing * size * (1 + squash * 0.13 + stretch), size * (1 - squash * 0.2 - stretch * 0.4))
  context.translate(0, -0.3)
  context.rotate(air > 0 && air < 1 ? lerp(-0.42, 0.38, air) * Math.min(1, lift * 2.4) : 0)
  context.translate(0, 0.3)
  const dark = shade(fur.coat, -0.13)
  const kick = Math.min(1, lift * 1.8) * (1 - air * 0.85)
  const reach = Math.min(1, lift * 1.8)
  context.lineCap = 'round'

  const foreleg = (shift: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = 0.095
    context.beginPath()
    context.moveTo(0.2 + shift, -0.24)
    context.quadraticCurveTo(0.27 + shift, -0.12, lerp(0.27, 0.5, reach) + shift, lerp(-0.045, -0.13, reach))
    context.stroke()
  }
  foreleg(0.06, dark)
  oval(context, -0.5, -0.36, 0.105, 0.1, '#ffffff')
  drawEar(context, 0.33, -0.7, 0.44, 0.1, -0.5 - lift * 0.35 + squash * 0.2 - sad * 1.1, fur, true)
  context.fillStyle = fur.coat
  context.beginPath()
  context.moveTo(-0.46, -0.22)
  context.bezierCurveTo(-0.52, -0.62, -0.1, -0.72, 0.14, -0.58)
  context.bezierCurveTo(0.34, -0.5, 0.38, -0.26, 0.24, -0.14)
  context.bezierCurveTo(0.04, -0.04, -0.36, -0.02, -0.46, -0.22)
  context.fill()
  oval(context, 0.23, -0.29, 0.13, 0.15, shade(fur.coat, 0.5))

  // Cesto preso às costas, com um ovo dentro.
  context.save()
  context.translate(-0.17, -0.66)
  context.rotate(-0.16 + lift * 0.1)
  egg(context, 0, -0.17 - lift * 0.05, 0.0033)
  context.fillStyle = '#c98f52'
  context.beginPath()
  context.moveTo(-0.2, -0.12)
  context.lineTo(0.2, -0.12)
  context.lineTo(0.15, 0.1)
  context.lineTo(-0.15, 0.1)
  context.fill()
  context.fillStyle = '#e6b878'
  context.fillRect(-0.22, -0.15, 0.44, 0.06)
  context.fillRect(-0.17, -0.02, 0.34, 0.03)
  context.restore()
  context.strokeStyle = fur.bow
  context.lineWidth = 0.035
  context.beginPath()
  context.moveTo(-0.3, -0.58)
  context.quadraticCurveTo(-0.1, -0.2, 0.1, -0.6)
  context.stroke()

  // Coxa e pé: estendem para trás na decolagem e voltam para a frente na chegada.
  const footX = lerp(-0.16, -0.62, kick)
  const footY = lerp(-0.045, -0.02, kick)
  context.strokeStyle = dark
  context.lineWidth = 0.13
  context.beginPath()
  context.moveTo(-0.26, -0.22)
  context.lineTo(footX - 0.1 * (1 - kick), footY - 0.03)
  context.stroke()
  oval(context, -0.24, -0.27, 0.23, 0.21, shade(fur.coat, -0.05), -0.3)
  oval(context, footX, footY, 0.17, 0.055, fur.coat, kick * 0.75)
  foreleg(-0.02, fur.coat)

  context.save()
  context.translate(0.4, -0.63 + squash * 0.05 + sad * 0.06)
  context.rotate(lift * 0.12 + sad * 0.25)
  oval(context, 0, 0, 0.2, 0.17, fur.coat, 0.12)
  oval(context, 0.13, 0.05, 0.105, 0.085, shade(fur.coat, 0.45))
  oval(context, 0.015, 0.075, 0.06, 0.04, withAlpha(fur.inner, 0.8))
  oval(context, 0.07, -0.04, 0.032, 0.042, '#33202e')
  oval(context, 0.08, -0.055, 0.012, 0.013, '#ffffff')
  oval(context, 0.225, 0.015, 0.026, 0.02, '#ef6f98')
  drawEar(context, -0.09, -0.11, 0.46, 0.105, -0.36 - lift * 0.42 + squash * 0.24 - sad * 1.15, fur)
  context.restore()
  context.restore()
}

/** Pintor e seu ovo: a cor sobe com o pincel; pronto, o ovo rola embora e outro chega. */
function drawEasel(
  context: Context,
  x: number,
  y: number,
  scale: number,
  width: number,
  eggs: readonly Sprite[],
  clock: number,
  painted: number,
  time: number,
  cheer: number,
  sad: number,
) {
  const eggX = x + 118 * scale
  const size = 1.22 * scale
  const arrive = smoothstep(clock / 2.2)
  const leave = clamp((clock - 9.4) / 2.6)
  const progress = clamp((clock - 2.4) / 6.2)
  const from = -120 * scale
  const center = clock < 9.4 ? lerp(from, eggX, arrive) : lerp(eggX, width + 140 * scale, leave * leave)
  const turn = (center - eggX) / (52 * size)
  const hop = clock > 8.8 && clock < 9.4 ? Math.sin(((clock - 8.8) / 0.6) * Math.PI) * 26 * scale : 0
  const wobble = Math.sin(time * 24) * 0.05 * sad

  shadow(context, center, y, 50 * size)
  context.save()
  context.translate(center, y - 62 * size - hop)
  context.rotate(turn + wobble)
  context.scale(size, size)
  eggPath(context, 48, 62)
  context.fillStyle = '#fffaf2'
  context.fill()
  context.strokeStyle = 'rgba(124,58,237,0.16)'
  context.lineWidth = 2
  context.stroke()
  if (progress > 0) {
    context.beginPath()
    const edge = 64 - progress * 130
    context.moveTo(-60, 70)
    for (let step = 0; step <= 12; step += 1) context.lineTo(-60 + step * 10, edge + Math.sin(step * 1.9 + time * 0.5) * 3)
    context.lineTo(60, 70)
    context.clip()
    eggs[painted % EGGS.length](context, 0, 0)
  }
  context.restore()

  const busy = clock > 2.2 && clock < 8.7
  const dab = busy ? Math.sin(time * 5.2) : 0
  const tip = busy
    ? { x: eggX - (22 - dab * 24) * scale, y: y - (progress * 124 + 14) * size }
    : { x: x + 58 * scale, y: y - (150 + cheer * 60) * scale }
  drawPainter(context, x, y, scale, time, tip, EGGS[painted % EGGS.length][0], cheer, sad)
}

function drawPainter(context: Context, x: number, y: number, scale: number, time: number, tip: { x: number; y: number }, color: string, cheer: number, sad: number) {
  const fur = FURS[0]
  const breath = Math.sin(time * 2.3)
  const jump = Math.abs(Math.sin(time * 6)) * 34 * cheer
  const blink = wrap(time * 0.27) > 0.965 ? 0.12 : 1
  shadow(context, x, y, 54 * scale)
  context.save()
  context.translate(x, y - jump * scale)
  context.scale(scale, scale * (1 + breath * 0.012))
  oval(context, -44, -38, 17, 16, '#ffffff')
  oval(context, -20, -8, 26, 11, shade(fur.coat, -0.07))
  oval(context, 22, -7, 27, 11, fur.coat)
  context.fillStyle = fur.coat
  context.beginPath()
  context.moveTo(-44, -30)
  context.bezierCurveTo(-46, -86, -28, -118, 2, -118)
  context.bezierCurveTo(32, -118, 44, -80, 42, -30)
  context.bezierCurveTo(36, -2, -36, -2, -44, -30)
  context.fill()
  // Avental com manchas de tinta.
  context.fillStyle = '#8b5cf6'
  context.beginPath()
  context.moveTo(-16, -98)
  context.lineTo(26, -98)
  context.bezierCurveTo(44, -70, 44, -40, 38, -22)
  context.quadraticCurveTo(8, -12, -24, -22)
  context.bezierCurveTo(-30, -50, -26, -78, -16, -98)
  context.fill()
  oval(context, 2, -44, 7, 6, '#fde68a')
  oval(context, 20, -60, 5, 6, '#f472b6')
  oval(context, 14, -34, 4, 4, '#7dd3fc')

  context.save()
  context.translate(6, -142 + breath * 1.5 + sad * 5)
  context.rotate(0.05 + Math.sin(time * 1.3) * 0.04 + sad * 0.14)
  const twitch = Math.sin(time * 1.7) * 0.05
  drawEar(context, -16, -26, 82, 19, -0.24 + twitch - sad * 1.5, fur, true)
  drawEar(context, 14, -28, 82, 19, 0.16 - twitch * 1.4 + sad * 1.6, fur)
  oval(context, 0, 0, 43, 37, fur.coat)
  oval(context, 17, 15, 21, 14, '#ffffff')
  oval(context, -8, 13, 9, 6, withAlpha('#ff9fc0', 0.6))
  oval(context, 37, 9, 6, 5, withAlpha('#ff9fc0', 0.6))
  oval(context, 3, -4, 5.2, 7.4 * blink, '#3a2233')
  oval(context, 29, -4, 4.8, 7.4 * blink, '#3a2233')
  if (blink === 1) {
    oval(context, 4.8, -7, 1.9, 2.1, '#ffffff')
    oval(context, 30.6, -7, 1.8, 2.1, '#ffffff')
  }
  oval(context, 19, 7 + Math.sin(time * 7) * 0.7, 4.4, 3.3, '#ef6f98')
  context.strokeStyle = '#6b3f55'
  context.lineWidth = 1.8
  context.lineCap = 'round'
  context.beginPath()
  const smile = 5 - sad * 8
  context.moveTo(10, 14)
  context.quadraticCurveTo(14, 14 + smile, 19, 12)
  context.quadraticCurveTo(24, 14 + smile, 28, 14)
  context.stroke()
  // Boina de pintor.
  context.fillStyle = '#f472b6'
  context.beginPath()
  context.ellipse(-4, -33, 30, 11, -0.14, 0, TAU)
  context.fill()
  oval(context, -5, -43, 4, 5, '#d6458f')
  context.restore()

  // Paleta na mão de trás e pincel na outra.
  oval(context, -34, -66, 24, 17, '#d9a566', -0.4)
  ;['#f472b6', '#38bdf8', '#fde047', '#34d399'].forEach((tone, index) => oval(context, -48 + index * 9, -62 - index * 5, 4.4, 4, tone))
  oval(context, -26, -74, 10, 9, fur.coat)
  context.restore()

  const handX = lerp(x + 24 * scale, tip.x, 0.55)
  const handY = lerp(y - jump * scale - 88 * scale, tip.y, 0.55)
  context.lineCap = 'round'
  context.strokeStyle = shade(fur.coat, -0.06)
  context.lineWidth = 19 * scale
  context.beginPath()
  context.moveTo(x + 24 * scale, y - (88 + jump) * scale)
  context.quadraticCurveTo(x + 44 * scale, y - (66 + jump) * scale, handX, handY)
  context.stroke()
  context.strokeStyle = '#a8683a'
  context.lineWidth = 5 * scale
  context.beginPath()
  context.moveTo(handX - (tip.x - handX) * 0.4, handY - (tip.y - handY) * 0.4)
  context.lineTo(tip.x, tip.y)
  context.stroke()
  oval(context, tip.x, tip.y, 9 * scale, 6 * scale, color, Math.atan2(tip.y - handY, tip.x - handX))
  oval(context, handX, handY, 11 * scale, 10 * scale, fur.coat)
}

/** Um coelho enorme espia pela borda de baixo e some de novo. */
function drawPeeker(context: Context, x: number, floor: number, scale: number, clock: number, time: number, sad: number, cheer: number) {
  if (clock > 5.5) return
  const rise = smoothstep(clock / 0.7) * (1 - smoothstep((clock - 4.6) / 0.8))
  const overshoot = Math.sin(clamp(clock / 1.3) * Math.PI) * 10
  const fur = FURS[3]
  const look = Math.sin(clock * 1.9) * 5
  const blink = Math.abs(wrap(clock * 0.55) - 0.5) < 0.035 ? 0.12 : 1
  context.save()
  context.translate(x, floor + (170 - rise * 262 - overshoot * rise) * scale)
  context.rotate(Math.sin(clock * 1.9) * 0.05)
  context.scale(scale, scale)
  const flick = Math.sin(time * 6) * 0.07 * cheer
  drawEar(context, -30, -46, 112, 27, -0.22 + Math.sin(clock * 2.4) * 0.07 + flick - sad * 0.7, fur)
  drawEar(context, 30, -46, 112, 27, 0.2 + Math.sin(clock * 2.4 + 0.8) * 0.07 - flick + sad * 0.7, fur)
  oval(context, 0, 118, 66, 84, shade(fur.coat, -0.06))
  oval(context, 0, 0, 78, 64, fur.coat)
  oval(context, 0, 30, 34, 23, '#fff8ee')
  ;[-1, 1].forEach((side) => {
    oval(context, side * 48, 20, 15, 10, withAlpha('#ff8fb4', 0.55))
    oval(context, side * 29 + look, -4, 9.5, 13 * blink, '#3b2331')
    if (blink === 1) oval(context, side * 29 + look + 3, -9, 3.4, 4, '#ffffff')
  })
  oval(context, look * 0.6, 15 + Math.sin(time * 8), 8, 6, '#ef6f98')
  context.fillStyle = '#ffffff'
  context.fillRect(-7, 29, 6.5, 11)
  context.fillRect(0.5, 29, 6.5, 11)
  context.strokeStyle = '#7a4a5c'
  context.lineWidth = 2.6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-15, 25)
  context.quadraticCurveTo(-8, 33, 0, 25)
  context.quadraticCurveTo(8, 33, 15, 25)
  context.stroke()
  ;[-1, 1].forEach((side) => oval(context, side * 58, 78 - cheer * 40 * Math.abs(Math.sin(time * 5)), 20, 17, shade(fur.coat, 0.2)))
  context.restore()
}

/* ── Pintinhos, cesta e borboletas ────────────────────────────────────────── */

function shellPath(context: Context, upper: boolean) {
  const edge = upper ? -1 : 1
  context.beginPath()
  context.moveTo(-40, -4)
  for (let step = 1; step <= 8; step += 1) context.lineTo(-40 + step * 10, step % 2 ? -13 : -2)
  if (upper) context.bezierCurveTo(38, -46, 22, edge * 70, 0, edge * 70)
  else context.bezierCurveTo(44, 34, 24, 52, 0, 52)
  if (upper) context.bezierCurveTo(-22, edge * 70, -38, -46, -40, -4)
  else context.bezierCurveTo(-24, 52, -44, 34, -40, -4)
  context.closePath()
}

function drawHatching(context: Context, x: number, y: number, scale: number, open: number, shake: number, kind: number, time: number, cheer: number) {
  const [base, second] = EGGS[kind]
  const bob = Math.sin(time * 5.5) * 2.5 * open
  const jump = Math.abs(Math.sin(time * 7)) * 20 * cheer
  shadow(context, x, y, 42 * scale)
  context.save()
  context.translate(x, y - 50 * scale)
  context.rotate(shake + Math.sin(time * 2.2) * 0.03 * open)
  context.scale(scale, scale)
  const rise = open * 38 + bob + jump
  if (open > 0.02) {
    const flap = Math.sin(time * (cheer > 0.05 ? 20 : 5)) * (0.25 + cheer * 0.5)
    context.save()
    context.translate(0, 8 - rise)
    ;[-1, 1].forEach((side) => {
      context.save()
      context.translate(side * 27, 2)
      context.rotate(side * (-0.7 - flap - cheer * 0.5))
      oval(context, side * 9, 3, 15, 8.5, '#f9c62f')
      context.restore()
    })
    oval(context, 0, 0, 32, 32, '#ffdc4f')
    oval(context, -8, -10, 15, 12, 'rgba(255,255,255,0.28)')
    const blink = wrap(time * 0.31) > 0.96 ? 0.12 : 1
    ;[-1, 1].forEach((side) => {
      oval(context, side * 11, -6, 4, 5.4 * blink, '#3a2a20')
      if (blink === 1) oval(context, side * 11 + 1.4, -8, 1.5, 1.7, '#ffffff')
      oval(context, side * 19, 3, 5, 3.4, 'rgba(255,130,110,0.5)')
    })
    const beak = Math.max(0, Math.sin(time * 9)) * (cheer > 0.05 || Math.sin(time * 1.3) > 0.4 ? 5 : 0)
    context.fillStyle = '#f2802b'
    context.beginPath()
    context.moveTo(-7, 0)
    context.lineTo(7, 0)
    context.lineTo(0, 7 + beak)
    context.fill()
    context.fillStyle = '#ffa04a'
    context.beginPath()
    context.moveTo(-7, 0)
    context.quadraticCurveTo(0, -6, 7, 0)
    context.lineTo(0, 5)
    context.fill()
    context.restore()
  }
  context.fillStyle = shade(base, 0.12)
  shellPath(context, false)
  context.fill()
  for (let spot = -1; spot <= 1; spot += 1) oval(context, spot * 21, 18 + Math.abs(spot) * -3, 6, 6, second)
  oval(context, 20, 24, 12, 22, 'rgba(60,20,100,0.09)', 0.4)
  context.save()
  context.translate(open * 4, -rise * 0.92 - open * 4)
  context.rotate(open * 0.2)
  context.scale(1 - open * 0.16, 1 - open * 0.3)
  context.fillStyle = shade(base, 0.12)
  shellPath(context, true)
  context.fill()
  oval(context, -11, -42, 5, 10, 'rgba(255,255,255,0.6)', 0.45)
  oval(context, 12, -28, 6, 6, second)
  context.restore()
  context.restore()
}

function drawBasket(context: Context, x: number, y: number, scale: number, eggs: readonly Sprite[], time: number, cheer: number) {
  shadow(context, x, y, 118 * scale)
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.strokeStyle = '#b97b45'
  context.lineWidth = 13
  context.beginPath()
  context.ellipse(0, -96, 86, 112, 0, Math.PI, TAU)
  context.stroke()
  context.strokeStyle = '#e3b076'
  context.lineWidth = 4
  context.setLineDash([11, 9])
  context.stroke()
  context.setLineDash([])
  ;[[-58, -112, -0.4], [58, -112, 0.4], [-20, -126, -0.12], [24, -124, 0.18]].forEach(([eggX, eggY, angle], index) => {
    const bounce = Math.abs(Math.sin(time * 6 + index)) * 22 * cheer
    eggs[(index * 2 + 1) % EGGS.length](context, eggX, eggY - bounce + Math.sin(time * 1.6 + index * 1.4) * 1.5, 0.66, angle + Math.sin(time * 1.6 + index) * 0.04)
  })
  context.fillStyle = '#d59a5c'
  context.beginPath()
  context.moveTo(-108, -92)
  context.lineTo(108, -92)
  context.quadraticCurveTo(100, -8, 78, 0)
  context.lineTo(-78, 0)
  context.quadraticCurveTo(-100, -8, -108, -92)
  context.fill()
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 9; column += 1) {
      const half = 100 - row * 7
      const left = -half + ((column + (row % 2) * 0.5) / 9) * half * 2
      if (left > half - 14) continue
      context.fillStyle = (row + column) % 2 ? '#e8b87c' : '#c28549'
      context.beginPath()
      context.ellipse(left + 10, -72 + row * 19, 11, 7, 0, 0, TAU)
      context.fill()
    }
  }
  context.fillStyle = '#eec28a'
  context.beginPath()
  context.ellipse(0, -91, 112, 11, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#7c3aed'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(0, -88)
    context.bezierCurveTo(side * 16, -118, side * 48, -112, side * 40, -84)
    context.bezierCurveTo(side * 40, -66, side * 14, -72, 0, -88)
    context.fill()
    context.beginPath()
    context.moveTo(0, -86)
    context.lineTo(side * 30, -44 + Math.sin(time * 2 + side) * 2)
    context.lineTo(side * 12, -46 + Math.sin(time * 2 + side) * 2)
    context.fill()
  })
  oval(context, 0, -88, 9, 9, '#a879ff')
  context.restore()
}

/** Borboleta em três quartos: a asa de trás aparece por cima do corpo. */
function drawButterfly(context: Context, x: number, y: number, scale: number, phase: number, heading: number, color: string) {
  const flap = 0.22 + Math.abs(Math.sin(phase)) * 0.78
  context.save()
  context.translate(x, y)
  context.rotate(heading * 0.45)
  context.scale(scale, scale)
  ;[-1, 1].forEach((side) => {
    context.save()
    context.scale(side * flap, 1)
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, 0)
    context.bezierCurveTo(4, -28, 34, -28, 28, -8)
    context.bezierCurveTo(26, 0, 12, 2, 0, 0)
    context.bezierCurveTo(16, 2, 24, 12, 16, 19)
    context.bezierCurveTo(8, 23, 1, 12, 0, 0)
    context.fill()
    oval(context, 18, -13, 6, 5, withAlpha('#ffffff', 0.75), 0.5)
    oval(context, 12, 11, 4, 4, withAlpha('#ffffff', 0.6))
    context.restore()
  })
  oval(context, 0, 1, 2.2, 10, '#4a2b52')
  context.strokeStyle = '#4a2b52'
  context.lineWidth = 1.2
  context.beginPath()
  context.moveTo(-7, -17)
  context.quadraticCurveTo(-2, -15, 0, -8)
  context.quadraticCurveTo(2, -15, 7, -17)
  context.stroke()
  context.restore()
}
