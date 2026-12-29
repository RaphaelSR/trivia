import { createFalling, createLayer, createSprite, drawGlow, fillGradient, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, getActiveCount, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>
/** Estado comum dos rostinhos: `joy` fecha os olhos sorrindo, `oops` abre a boca. */
type Mood = { time: number; joy: number; oops: number }

const INK = '#5b3a56'
const CANDY = ['#ff9ecb', '#c4b5fd', '#8ee8d8', '#ffd97a', '#ffb199', '#9fd3ff'] as const
const CLOUDS = [
  { x: 0.1, y: 0.2, size: 0.95, tone: 0, rain: true },
  { x: 0.42, y: 0.15, size: 0.8, tone: 1, rain: false },
  { x: 0.66, y: 0.31, size: 1.05, tone: 2, rain: true },
  { x: 0.95, y: 0.47, size: 0.9, tone: 0, rain: true },
  { x: 0.2, y: 0.48, size: 0.72, tone: 1, rain: false },
] as const
const CAKES = [
  { x: 0.065, size: 1.06, kind: 0, wide: true },
  { x: 0.29, size: 0.86, kind: 1, wide: false },
  { x: 0.505, size: 0.98, kind: 2, wide: true },
  { x: 0.725, size: 0.88, kind: 3, wide: false },
  { x: 0.94, size: 1.1, kind: 4, wide: true },
] as const

/** Céu de doces: nuvens que chovem corações, baleia, gatinho alado e chá de bolhas. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 24)
    const hills = createLayer(paintHills, 36)
    const clouds = ['#fff3f9', '#f3eeff', '#eefcf9'].map((color, kind) => createSprite(300, 200, (context) => paintCloud(context, color, CANDY[kind])))
    const cakes = CAKES.map(({ kind }) => createSprite(260, 330, (context) => paintCake(context, kind)))
    const hearts = CANDY.map((color) => createSprite(40, 40, (context) => {
      context.fillStyle = color
      heartPath(context, 0, 0, 16)
      context.fill()
      oval(context, -7, -6, 3.6, 2.6, 'rgba(255,255,255,0.8)', -0.6)
    }))
    const lollies = [0, 1, 2].map((kind) => createSprite(110, 110, (context) => paintLolly(context, kind)))
    const stars = createSprite(44, 44, (context) => {
      context.fillStyle = '#ffffff'
      sparklePath(context, 18)
      context.fill()
    })
    const sprinkles = createFalling({
      random,
      count: 46,
      speed: [0.03, 0.08],
      size: [0.7, 1.4],
      sway: 0.03,
      draw(context, index) {
        context.strokeStyle = CANDY[index % CANDY.length]
        context.lineCap = 'round'
        context.lineWidth = 4.5
        context.beginPath()
        context.moveTo(-4.5, 0)
        context.lineTo(4.5, 0)
        context.stroke()
      },
    })
    const twinkles = Array.from({ length: 26 }, () => ({ x: random(), y: random() * 0.62, phase: random() * TAU, size: 0.3 + random() * 0.6 }))
    const bursts: Array<{ x: number; y: number; vx: number; vy: number; age: number; kind: number; size: number; spin: number }> = []

    let view: LivingSceneViewport | null = null
    const mood: Mood = { time: 0, joy: 0, oops: 0 }
    let party = 0
    let fright = 0
    let whale = 0.36
    let cat = 0.42
    let star = 1.3
    let landed = 1
    let spout = 5
    let fountain = 0
    let nextJet = 0

    const burst = (x: number, y: number, count: number, power: number) => {
      const scale = view ? viewportScale(view) : 1
      for (let index = 0; index < count && bursts.length < 190; index += 1) {
        const angle = -Math.PI / 2 + (random() - 0.5) * 1.5
        const speed = power * (0.5 + random() * 0.6) * scale
        bursts.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, kind: Math.floor(random() * CANDY.length), size: 0.6 + random() * 0.8, spin: (random() - 0.5) * 3 })
      }
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        mood.time += delta
        party = Math.max(0, party - delta / 3.6)
        fright = Math.max(0, fright - delta / 1.7)
        mood.joy = lerp(mood.joy, clamp(party * 2), 1 - Math.exp(-6 * delta))
        mood.oops = lerp(mood.oops, fright > 0 ? 1 : 0, 1 - Math.exp(-9 * delta))
        whale = wrap(whale + delta / 34)
        cat = wrap(cat + delta / 23)
        star += delta * 0.95
        if (Math.floor(star) !== landed) {
          landed = Math.floor(star)
          if (view) {
            const place = starPlace(star, view)
            burst(place.x, place.ground, 4, 190)
          }
        }
        spout = spout > 13 ? 0 : spout + delta
        sprinkles.update(delta)
        nextJet -= delta
        if (fountain > 0 && nextJet <= 0 && view) {
          fountain -= 1
          nextJet = 0.22
          const cake = CAKES[fountain % CAKES.length]
          burst(cake.x * view.width, view.height * 0.74, 9, 640)
        }
        for (let index = bursts.length - 1; index >= 0; index -= 1) {
          const piece = bursts[index]
          piece.age += delta / 2.4
          piece.vx *= Math.exp(-0.7 * delta)
          piece.vy = piece.vy * Math.exp(-0.7 * delta) + 300 * delta
          piece.x += piece.vx * delta
          piece.y += piece.vy * delta
          if (piece.age > 1) bursts.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          sprinkles.gust()
          spout = 0
        }
        if (moment === 'wrong') fright = 1
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 2 : 1
          fountain = moment === 'game-end' ? 26 : 10
          spout = 0
          sprinkles.gust()
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.35 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const { time } = mood
        const scale = viewportScale(viewport)
        const narrow = width < height
        const drift = Math.sin(time * 0.14)

        backdrop.draw(context, viewport, drift * 4)
        twinkles.slice(0, getActiveCount(twinkles.length, viewport)).forEach((twinkle) => {
          const pulse = 0.5 + Math.sin(time * 1.6 + twinkle.phase) * 0.5
          stars(context, twinkle.x * width, twinkle.y * height, twinkle.size * scale * (0.5 + pulse * 0.5), time * 0.2 + twinkle.phase, pulse * 0.95)
        })
        drawSun(context, width * (narrow ? 0.8 : 0.83), height * 0.19, 66 * scale, mood)
        hills.draw(context, viewport, drift * 12)

        ;[0.17, 0.4, 0.62, 0.835].forEach((u, index) => {
          if (narrow && index % 2) return
          const size = scale * [1.05, 0.8, 0.95, 1.1][index]
          const base = height * (0.77 - Math.sin(u * 7 + 1.2) * 0.03) + 18 * scale
          const lean = Math.sin(time * 1.1 + index * 1.4) * 0.05
          context.save()
          context.translate(u * width + drift * 12, base)
          context.rotate(lean)
          oval(context, 0, 2 * size, 20 * size, 7 * size, '#ffffff')
          context.strokeStyle = '#ffffff'
          context.lineWidth = 9 * size
          context.lineCap = 'round'
          context.beginPath()
          context.moveTo(0, 0)
          context.lineTo(0, -120 * size)
          context.stroke()
          lollies[index % 3](context, 0, -152 * size, size, time * 0.25 * (index % 2 ? -1 : 1))
          context.restore()
        })

        CLOUDS.forEach((cloud, index) => {
          const x = (cloud.x + Math.sin(time * 0.16 + index * 2) * 0.03) * width
          const bob = Math.sin(time * 1.15 + index * 1.7)
          const y = cloud.y * height + bob * 9 * scale - mood.joy * Math.abs(Math.sin(time * 5 + index)) * 16 * scale
          const size = cloud.size * scale * (narrow ? 0.85 : 1)
          if (cloud.rain) {
            for (let drop = 0; drop < 8; drop += 1) {
              const age = wrap(time * 0.17 + drop * 0.382 + index * 0.21)
              hearts[(drop + index) % CANDY.length](
                context,
                x + (((drop * 5) % 8) - 3.5) * 25 * size + Math.sin(time * 2 + drop) * 5 * scale,
                y + (34 + age * age * 330 + age * 60) * size,
                size * (0.45 + (drop % 3) * 0.14),
                Math.sin(time * 2 + drop) * 0.25,
                Math.min(1, age * 6) * (1 - age ** 3),
              )
            }
          }
          const breath = bob * 0.025
          context.save()
          context.translate(x, y)
          context.scale(1 + breath, 1 - breath)
          clouds[cloud.tone](context, 0, 0, size)
          drawFace(context, 0, 4 * size, 48 * size, mood, index * 1.9)
          context.restore()
        })

        drawWhale(context, lerp(width + 230 * scale, -230 * scale, whale), height * 0.37 + Math.sin(time * 0.7) * 22 * scale, scale * (narrow ? 0.8 : 1.08), mood, spout, hearts)

        const teaX = width * (narrow ? 0.27 : 0.305) + Math.sin(time * 0.5) * 16 * scale
        drawBubbleTea(context, teaX, height * (narrow ? 0.62 : 0.63) + Math.sin(time * 0.8) * 20 * scale, scale * (narrow ? 0.85 : 1), mood)

        CAKES.forEach((cake, index) => {
          if (narrow && !cake.wide) return
          const beat = Math.sin(time * 2.1 + index * 1.3)
          const jump = mood.joy * Math.abs(Math.sin(time * 5.2 + index * 0.8))
          const squash = beat * 0.014 + (mood.joy * 0.05 - jump * 0.08)
          const size = cake.size * scale * (narrow ? 0.95 : 1)
          context.save()
          context.translate(cake.x * width, height + 26 * scale - jump * 34 * scale)
          context.rotate(Math.sin(time * 0.9 + index) * 0.018)
          context.scale(1 + squash, 1 - squash)
          cakes[index](context, 0, -165 * size, size)
          drawFace(context, 0, -88 * size, 42 * size, mood, index * 2.7 + 1)
          context.restore()
        })

        const flight = cat * TAU
        const catX = lerp(-150 * scale, width + 150 * scale, cat)
        const catY = height * (0.6 - Math.sin(flight * 1.5) * 0.17)
        const climb = -Math.cos(flight * 1.5) * 0.32
        for (let trail = 1; trail < 13; trail += 1) {
          const past = cat - trail * 0.011
          const age = trail / 13
          stars(
            context,
            lerp(-150 * scale, width + 150 * scale, past) - 40 * scale,
            height * (0.6 - Math.sin(past * TAU * 1.5) * 0.17) + Math.sin(trail * 2.4 + time * 2) * 16 * scale,
            scale * (1.05 - age * 0.7),
            time + trail,
            1 - age,
          )
        }
        drawCat(context, catX, catY, scale * (narrow ? 0.9 : 1.12), climb, mood)

        const hop = starPlace(star, viewport)
        drawStar(context, hop.x, hop.y, hop.ground, 40 * scale, hop.air, hop.turn, mood)

        const mochis = narrow ? [0.27, 0.74] : [0.178, 0.398, 0.615, 0.832]
        mochis.forEach((u, index) => {
          const peek = Math.max(mood.joy * 0.9, smoothstep(Math.sin(time * 0.75 + index * 2.1) * 0.9 + 0.35))
          const wiggle = Math.sin(time * 4.5 + index) * 0.03 * (1 + mood.joy)
          context.save()
          context.translate(u * width, height + (52 - peek * 118) * scale)
          context.scale(scale * (1 + wiggle), scale * (1 - wiggle))
          const color = CANDY[(index * 2 + 1) % CANDY.length]
          ;[-1, 1].forEach((side) => oval(context, side * 21, -32, 10, 13, shade(color, 0.25), side * 0.35))
          oval(context, 0, 40, 41, 54, shade(color, 0.3))
          oval(context, 0, 0, 46, 38, shade(color, 0.42))
          oval(context, -16, -19, 13, 7, 'rgba(255,255,255,0.7)', -0.5)
          drawFace(context, 0, -2, 34, mood, index * 3.1)
          context.restore()
        })

        bursts.forEach((piece) => {
          hearts[piece.kind](context, piece.x, piece.y, piece.size * scale * Math.min(1, piece.age * 14), piece.age * piece.spin, 1 - piece.age ** 2)
        })
        sprinkles.draw(context, viewport)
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

function heartPath(context: Context, x: number, y: number, size: number) {
  context.beginPath()
  context.moveTo(x, y + size * 0.9)
  context.bezierCurveTo(x - size * 1.6, y - size * 0.1, x - size * 0.9, y - size * 1.2, x, y - size * 0.4)
  context.bezierCurveTo(x + size * 0.9, y - size * 1.2, x + size * 1.6, y - size * 0.1, x, y + size * 0.9)
}

function sparklePath(context: Context, size: number) {
  context.beginPath()
  context.moveTo(0, -size)
  ;[[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([x, y]) => context.quadraticCurveTo(0, 0, x * size, y * size))
}

function starPath(context: Context, radius: number) {
  context.beginPath()
  for (let point = 0; point < 5; point += 1) {
    const outer = (point / 5) * TAU - Math.PI / 2
    const inner = outer + TAU / 10
    const next = outer + TAU / 5
    if (point === 0) context.moveTo(Math.cos(outer - 0.13) * radius * 0.93, Math.sin(outer - 0.13) * radius * 0.93)
    context.quadraticCurveTo(Math.cos(outer) * radius * 1.1, Math.sin(outer) * radius * 1.1, Math.cos(outer + 0.13) * radius * 0.93, Math.sin(outer + 0.13) * radius * 0.93)
    context.quadraticCurveTo(Math.cos(inner) * radius * 0.5, Math.sin(inner) * radius * 0.5, Math.cos(next - 0.13) * radius * 0.93, Math.sin(next - 0.13) * radius * 0.93)
  }
  context.closePath()
}

/** Rostinho com piscada própria; `size` é a distância entre os olhos. */
function drawFace(context: Context, x: number, y: number, size: number, mood: Mood, seed: number, color = INK) {
  const blink = wrap(mood.time * 0.23 + seed * 0.37)
  const lid = blink > 0.955 ? Math.abs((blink - 0.9775) / 0.0225) : 1
  const happy = mood.joy > 0.45
  const scared = mood.oops > 0.45 && !happy
  context.save()
  context.translate(x, y)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = color
  context.lineWidth = size * 0.1
  ;[-1, 1].forEach((side) => {
    oval(context, side * size * 0.78, size * 0.24, size * 0.2, size * 0.12, 'rgba(255,120,165,0.5)')
    if (happy) {
      context.beginPath()
      context.moveTo(side * size * 0.5 - size * 0.16, size * 0.03)
      context.quadraticCurveTo(side * size * 0.5, -size * 0.24, side * size * 0.5 + size * 0.16, size * 0.03)
      context.stroke()
    } else if (scared) {
      context.beginPath()
      context.moveTo(side * size * 0.64, -size * 0.14)
      context.lineTo(side * size * 0.38, 0)
      context.lineTo(side * size * 0.64, size * 0.12)
      context.stroke()
    } else {
      oval(context, side * size * 0.5, 0, size * 0.125, size * 0.17 * Math.max(0.14, lid), color)
      if (lid > 0.7) oval(context, side * size * 0.5 + size * 0.04, -size * 0.06, size * 0.048, size * 0.052, '#ffffff')
    }
  })
  if (happy) {
    context.fillStyle = '#d6446f'
    context.beginPath()
    context.moveTo(-size * 0.2, size * 0.1)
    context.quadraticCurveTo(0, size * 0.17, size * 0.2, size * 0.1)
    context.quadraticCurveTo(size * 0.15, size * 0.42, 0, size * 0.42)
    context.quadraticCurveTo(-size * 0.15, size * 0.42, -size * 0.2, size * 0.1)
    context.fill()
    oval(context, 0, size * 0.34, size * 0.09, size * 0.05, '#ff9db8')
  } else if (scared) {
    oval(context, 0, size * 0.25, size * 0.08, size * 0.1, '#d6446f')
  } else {
    context.lineWidth = size * 0.075
    context.beginPath()
    context.moveTo(-size * 0.17, size * 0.11)
    context.quadraticCurveTo(-size * 0.085, size * 0.24, 0, size * 0.12)
    context.quadraticCurveTo(size * 0.085, size * 0.24, size * 0.17, size * 0.11)
    context.stroke()
  }
  context.restore()
}

/* ── Cenário parado ───────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -24, 0, width + 48, height, [[0, '#ffc3df'], [0.3, '#e6cdff'], [0.6, '#cbe6ff'], [0.85, '#d6fbef']])
  drawGlow(context, width * 0.25, height * 0.42, Math.max(width, height) * 0.4, '#fff4fb', 0.7, false)
  // Arco-íris macio de ponta a ponta.
  const radius = Math.max(width * 0.42, height * 0.5)
  const thick = radius * 0.05
  context.lineWidth = thick + 1
  ;['#ffa3c4', '#ffc9a3', '#fff0a8', '#b3f0cb', '#a9dcff', '#cbb8ff'].forEach((color, band) => {
    context.strokeStyle = withAlpha(color, 0.8)
    context.beginPath()
    context.arc(width * 0.44, height * 0.8, radius - band * thick, Math.PI, TAU)
    context.stroke()
  })
}

function paintHills(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  // Montanhas de sorvete em casquinhas.
  ;[[0.02, 0.9, 0], [0.245, 0.7, 2], [0.545, 0.78, 1], [0.76, 0.95, 5], [0.985, 0.8, 3]].forEach(([u, size, kind]) => {
    const x = u * width
    const top = height * 0.72
    const radius = 96 * unit * size
    context.fillStyle = '#f3c48d'
    context.fillRect(x - radius * 0.86, top - radius * 0.3, radius * 1.72, radius * 2)
    const color = CANDY[kind]
    const scoop = context.createLinearGradient(x, top - radius * 2.1, x, top)
    scoop.addColorStop(0, shade(color, 0.6))
    scoop.addColorStop(1, shade(color, 0.12))
    context.fillStyle = scoop
    context.beginPath()
    context.arc(x, top - radius * 0.75, radius, Math.PI * 0.9, TAU + Math.PI * 0.1)
    for (let drip = 0; drip < 5; drip += 1) {
      const from = x + radius * (0.95 - drip * 0.38)
      const deep = noise(drip + kind * 9) * 0.3 + 0.12
      context.bezierCurveTo(from, top - radius * (0.36 - deep), from - radius * 0.38, top - radius * (0.36 - deep), from - radius * 0.38, top - radius * 0.44)
    }
    context.fill()
    oval(context, x - radius * 0.42, top - radius * 1.3, radius * 0.24, radius * 0.13, 'rgba(255,255,255,0.75)', -0.6)
    for (let bit = 0; bit < 12; bit += 1) {
      context.save()
      context.translate(x + (noise(bit + kind) - 0.5) * radius * 1.4, top - radius * (0.75 + noise(bit * 3 + kind) * 0.75))
      context.rotate(noise(bit) * 3)
      context.fillStyle = CANDY[(bit + kind + 1) % CANDY.length]
      context.fillRect(-5 * unit, -1.8 * unit, 10 * unit, 3.6 * unit)
      context.restore()
    }
  })
  // Colinas de glacê com bolinhas.
  ;[['#ffd3e8', '#ffb7d8', 0.77, 1.2], ['#d9f7ee', '#b4ecdf', 0.835, 3.9]].forEach(([from, to, top, phase], order) => {
    const level = (x: number) => height * (Number(top) - Math.sin((x / width) * 7 + Number(phase)) * 0.03)
    context.save()
    context.beginPath()
    context.moveTo(-36, height)
    for (let x = -36; x <= width + 44; x += 8) context.lineTo(x, level(x))
    context.lineTo(width + 44, height)
    context.closePath()
    const gradient = context.createLinearGradient(0, height * 0.74, 0, height)
    gradient.addColorStop(0, String(from))
    gradient.addColorStop(1, String(to))
    context.fillStyle = gradient
    context.fill()
    context.clip()
    context.strokeStyle = 'rgba(255,255,255,0.85)'
    context.lineWidth = 12 * unit
    context.beginPath()
    for (let x = -36; x <= width + 44; x += 8) context.lineTo(x, level(x) + 3 * unit)
    context.stroke()
    for (let dot = 0; dot < 46; dot += 1) {
      const x = noise(dot + order * 60) * width
      const radius = (4 + noise(dot + 9) * 7) * unit
      oval(context, x, level(x) + (26 + noise(dot + 30) * 130) * unit, radius, radius * 0.8, withAlpha(CANDY[dot % CANDY.length], 0.5))
    }
    context.restore()
  })
}

function paintCloud(context: Context, color: string, tint: string) {
  const puffs = [[-88, 18, 46], [-48, -18, 54], [8, -36, 60], [60, -10, 52], [96, 22, 40], [44, 34, 48], [-8, 34, 52], [-54, 36, 44]]
  const trace = (dx: number, dy: number) => {
    context.beginPath()
    puffs.forEach(([x, y, radius]) => {
      context.moveTo(x + dx + radius, y + dy)
      context.arc(x + dx, y + dy, radius, 0, TAU)
    })
  }
  trace(0, 0)
  context.fillStyle = shade(tint, 0.42)
  context.fill()
  context.save()
  context.clip()
  trace(-3, -11)
  context.fillStyle = color
  context.fill()
  context.restore()
  oval(context, -58, -40, 20, 10, '#ffffff', -0.6)
}

function paintCake(context: Context, kind: number) {
  const frosting = [CANDY[0], CANDY[2], CANDY[1], CANDY[3], CANDY[5]][kind]
  const wrapper = ['#c4b5fd', '#ff9ecb', '#ffd97a', '#9fd3ff', '#ffb199'][kind]
  context.beginPath()
  context.moveTo(-96, 8)
  context.lineTo(96, 8)
  context.lineTo(74, 165)
  context.lineTo(-74, 165)
  context.closePath()
  context.save()
  context.fillStyle = shade(wrapper, 0.3)
  context.fill()
  context.clip()
  context.fillStyle = withAlpha(shade(wrapper, -0.1), 0.42)
  for (let pleat = -6; pleat <= 6; pleat += 1) {
    context.beginPath()
    context.moveTo(pleat * 16.5 - 4, 0)
    context.lineTo(pleat * 16.5 + 4, 0)
    context.lineTo(pleat * 12.5 + 3, 168)
    context.lineTo(pleat * 12.5 - 3, 168)
    context.fill()
  }
  context.restore()
  const tiers = [[8, 112, 42], [-38, 88, 38], [-80, 60, 34], [-114, 32, 26]]
  tiers.forEach(([y, wide, tall]) => {
    const gradient = context.createLinearGradient(0, y - tall, 0, y + tall * 0.6)
    gradient.addColorStop(0, shade(frosting, 0.62))
    gradient.addColorStop(1, shade(frosting, 0.02))
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(-wide, y)
    context.bezierCurveTo(-wide * 1.08, y - tall * 0.9, -wide * 0.5, y - tall, 0, y - tall)
    context.bezierCurveTo(wide * 0.5, y - tall, wide * 1.08, y - tall * 0.9, wide, y)
    for (let scallop = 0; scallop < 5; scallop += 1) {
      const from = wide - (scallop / 5) * wide * 2
      const to = wide - ((scallop + 1) / 5) * wide * 2
      context.quadraticCurveTo((from + to) / 2, y + tall * 0.72, to, y)
    }
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.6)'
    context.lineWidth = 5
    context.lineCap = 'round'
    context.beginPath()
    context.arc(-wide * 0.1, y + tall * 0.12, wide * 0.78, Math.PI * 1.13, Math.PI * 1.4)
    context.stroke()
  })
  for (let bit = 0; bit < 24; bit += 1) {
    const tier = tiers[bit % 3]
    context.save()
    context.translate((noise(bit + kind * 30) - 0.5) * tier[1] * 1.6, tier[0] - noise(bit * 5 + kind) * tier[2] * 0.7 + 6)
    context.rotate(noise(bit + 3) * 3)
    context.fillStyle = ['#ffffff', '#ff6fae', '#7c6ee6', '#ffc93c', '#3dc7b0'][bit % 5]
    context.beginPath()
    context.ellipse(0, 0, 6.5, 2.7, 0, 0, TAU)
    context.fill()
    context.restore()
  }
  oval(context, 0, -141, 17, 17, '#f2467a')
  oval(context, -6, -147, 4.5, 3.5, 'rgba(255,255,255,0.85)', -0.5)
  context.strokeStyle = '#5fae72'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(1, -155)
  context.quadraticCurveTo(4, -162, 12, -163)
  context.stroke()
}

function paintLolly(context: Context, kind: number) {
  const pair = [['#ff9ecb', '#ffffff'], ['#8ee8d8', '#fffbe0'], ['#c4b5fd', '#ffe3f1']][kind]
  oval(context, 0, 0, 50, 50, pair[0])
  context.fillStyle = pair[1]
  for (let arm = 0; arm < 6; arm += 1) {
    context.save()
    context.rotate((arm / 6) * TAU)
    context.beginPath()
    context.moveTo(0, 0)
    context.bezierCurveTo(12, -16, 10, -38, -4, -46)
    context.arc(0, 0, 46, -Math.PI / 2 - 0.09, -Math.PI / 2 + 0.44)
    context.bezierCurveTo(30, -26, 20, -8, 0, 0)
    context.fill()
    context.restore()
  }
  context.strokeStyle = withAlpha(shade(pair[0], -0.12), 0.7)
  context.lineWidth = 4
  context.beginPath()
  context.arc(0, 0, 49, 0, TAU)
  context.stroke()
  oval(context, -22, -26, 12, 6, 'rgba(255,255,255,0.85)', -0.75)
}

/* ── Atores ───────────────────────────────────────────────────────────────── */

function drawSun(context: Context, x: number, y: number, radius: number, mood: Mood) {
  const pulse = 1 + Math.sin(mood.time * 1.6) * 0.025 + mood.joy * 0.08
  drawGlow(context, x, y, radius * 3.6, '#fff3b8', 0.9, false)
  context.save()
  context.translate(x, y)
  context.scale(pulse, pulse)
  context.save()
  context.rotate(mood.time * 0.18)
  for (let ray = 0; ray < 14; ray += 1) {
    const angle = (ray / 14) * TAU
    const far = radius * (1.15 + Math.sin(mood.time * 3 + ray * 2.2) * 0.04)
    oval(context, Math.cos(angle) * far, Math.sin(angle) * far, radius * 0.24, radius * 0.19, ray % 2 ? '#ffd166' : '#ffb4cf', angle)
  }
  context.restore()
  oval(context, 0, 0, radius, radius, '#ffe07d')
  oval(context, -radius * 0.08, -radius * 0.1, radius * 0.86, radius * 0.84, '#fff0ac')
  drawFace(context, 0, 0, radius * 0.72, mood, 4.2)
  context.restore()
}

function drawWhale(context: Context, x: number, y: number, scale: number, mood: Mood, spout: number, hearts: readonly Sprite[]) {
  const { time } = mood
  const wag = Math.sin(time * 1.9)
  if (spout < 3.4) {
    const force = Math.min(1, spout * 3) * (1 - smoothstep((spout - 2.4) / 1))
    for (let drop = 0; drop < 16; drop += 1) {
      const age = wrap(time * 0.75 + drop / 16)
      const side = ((drop * 7) % 16) / 7.5 - 1
      hearts[drop % 6](
        context,
        x + (-36 + side * age * 96) * scale,
        y - (70 + (age * 2.1 - age * age * 1.75) * 190 * force) * scale,
        scale * (0.4 + age * 0.45),
        side * age,
        force * (1 - age ** 3),
      )
    }
  }
  context.save()
  context.translate(x, y)
  context.scale(-scale, scale)
  context.rotate(Math.sin(time * 0.7 + 0.8) * 0.07)
  const tailY = -34 + wag * 16
  context.fillStyle = '#7fb4f2'
  context.save()
  context.translate(-128, tailY)
  context.rotate(0.35 + wag * 0.32)
  ;[-1, 0.86].forEach((side) => {
    context.beginPath()
    context.moveTo(14, side * -8)
    context.bezierCurveTo(-4, side * 18, -20, side * 50, -56, side * 52)
    context.bezierCurveTo(-54, side * 30, -34, side * 6, 14, side * 8)
    context.fill()
  })
  context.restore()
  const body = context.createLinearGradient(0, -74, 0, 72)
  body.addColorStop(0, '#a9d2ff')
  body.addColorStop(1, '#7fb1f0')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(-134, tailY - 8)
  context.bezierCurveTo(-96, -34 + wag * 8, -70, -72, 12, -74)
  context.bezierCurveTo(88, -76, 122, -36, 122, 4)
  context.bezierCurveTo(122, 52, 70, 74, 6, 72)
  context.bezierCurveTo(-66, 70, -104, 26, -134, tailY + 10)
  context.closePath()
  context.fill()
  context.save()
  context.clip()
  context.fillStyle = '#fff6fb'
  context.beginPath()
  context.moveTo(130, 14)
  context.bezierCurveTo(90, 44, 10, 30, -70, 34)
  context.lineTo(-60, 90)
  context.lineTo(130, 90)
  context.fill()
  context.strokeStyle = 'rgba(150,170,220,0.45)'
  context.lineWidth = 3
  for (let line = 0; line < 5; line += 1) {
    context.beginPath()
    context.moveTo(94 - line * 6, 36 + line * 9)
    context.quadraticCurveTo(20, 48 + line * 8, -50, 44 + line * 6)
    context.stroke()
  }
  oval(context, 20, -56, 52, 11, 'rgba(255,255,255,0.4)', -0.04)
  ;[[-44, -26, 8], [-62, -10, 5], [-24, -38, 5]].forEach(([spotX, spotY, radius]) => oval(context, spotX, spotY, radius, radius, 'rgba(255,255,255,0.5)'))
  context.restore()
  context.save()
  context.translate(12, 34)
  context.rotate(0.5 + Math.sin(time * 1.9 - 0.8) * 0.35)
  context.fillStyle = '#6fa3e6'
  context.beginPath()
  context.moveTo(14, -6)
  context.bezierCurveTo(12, 28, -20, 54, -46, 48)
  context.bezierCurveTo(-40, 24, -26, 0, -14, -8)
  context.fill()
  context.restore()
  // O corpo está espelhado; o rosto é simétrico e continua certo.
  drawFace(context, 70, -10, 50, mood, 7.3)
  context.restore()
}

function drawWing(context: Context, flap: number, tone: string) {
  context.save()
  context.rotate(-0.3 - flap * 0.8)
  context.fillStyle = tone
  ;[[-16, -58, 0.42, 34], [-25, -43, 0.75, 28], [-30, -27, 1.08, 22]].forEach(([x, y, angle, long]) => {
    context.beginPath()
    context.ellipse(x, y, 13, long, -angle, 0, TAU)
    context.fill()
  })
  oval(context, -10, -22, 16, 24, tone, -0.5)
  context.restore()
}

/** Gatinho alado voando para a direita, com chifre de açúcar e cauda listrada. */
function drawCat(context: Context, x: number, y: number, scale: number, climb: number, mood: Mood) {
  const { time } = mood
  const flap = Math.sin(time * 7.5)
  const trot = time * 6
  context.save()
  context.translate(x, y - flap * 5 * scale)
  context.rotate(climb * 0.8)
  context.scale(scale, scale)
  context.save()
  context.translate(-4, -18)
  drawWing(context, Math.sin(time * 7.5 - 0.5), '#c9b8fb')
  context.restore()

  // Cauda em gomos que atrasam um após o outro.
  let tailX = -48
  let tailY = 0
  for (let ring = 0; ring < 9; ring += 1) {
    const angle = Math.PI + 0.35 + ring * 0.1 + Math.sin(time * 3.6 - ring * 0.45) * 0.38
    tailX += Math.cos(angle) * 9.5
    tailY += Math.sin(angle) * 9.5
    oval(context, tailX, tailY, 11 + Math.sin((ring / 8) * Math.PI) * 5, 11 + Math.sin((ring / 8) * Math.PI) * 5, ['#ffb3d6', '#fff4ea', '#c9baff'][ring % 3])
  }
  const leg = (originX: number, offset: number, color: string) => {
    const swing = Math.sin(trot + offset) * 0.6
    context.strokeStyle = color
    context.lineCap = 'round'
    context.lineWidth = 17
    context.beginPath()
    context.moveTo(originX, 16)
    context.lineTo(originX + Math.sin(swing + 0.15) * 26, 18 + Math.cos(swing) * 22)
    context.stroke()
  }
  leg(-30, 0, '#ecdcd6')
  leg(26, Math.PI, '#ecdcd6')
  oval(context, -4, 4, 52, 31, '#fff6ee')
  oval(context, -28, -8, 19, 13, '#c9baff', 0.4)
  oval(context, 4, -20, 13, 7, '#ffc3dc', 0.1)
  leg(-38, Math.PI * 0.8, '#fff6ee')
  leg(18, Math.PI * 1.8, '#fff6ee')

  context.save()
  context.translate(46, -26)
  context.rotate(-climb * 0.45 + Math.sin(time * 1.8) * 0.05)
  const ear = Math.sin(time * 2.6) * 0.06 - mood.oops * 0.35
  ;[-1, 1].forEach((side) => {
    context.save()
    context.translate(side * 25, -24)
    context.rotate(side * (0.3 - ear))
    context.fillStyle = side < 0 ? '#c9baff' : '#fff6ee'
    context.beginPath()
    context.moveTo(-17, 10)
    context.quadraticCurveTo(-7, -28, 1, -29)
    context.quadraticCurveTo(10, -25, 17, 10)
    context.fill()
    context.fillStyle = '#ffb3d0'
    context.beginPath()
    context.moveTo(-8, 7)
    context.quadraticCurveTo(-3, -16, 1, -17)
    context.quadraticCurveTo(6, -14, 9, 7)
    context.fill()
    context.restore()
  })
  oval(context, 0, 0, 45, 37, '#fff6ee')
  context.save()
  context.beginPath()
  context.ellipse(0, 0, 45, 37, 0, 0, TAU)
  context.clip()
  oval(context, -34, -20, 28, 24, '#c9baff', 0.4)
  context.restore()
  context.fillStyle = '#ffd36b'
  context.beginPath()
  context.moveTo(-8, -33)
  context.lineTo(1, -66)
  context.lineTo(9, -33)
  context.quadraticCurveTo(0, -28, -8, -33)
  context.fill()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-5, -42)
  context.lineTo(7, -39)
  context.moveTo(-3, -51)
  context.lineTo(4, -49)
  context.stroke()
  drawFace(context, 3, 4, 38, mood, 2.2)
  context.strokeStyle = 'rgba(91,58,86,0.45)'
  context.lineWidth = 1.8
  ;[-1, 1].forEach((side) => [-3, 5].forEach((whisker) => {
    context.beginPath()
    context.moveTo(3 + side * 37, 13 + whisker)
    context.lineTo(3 + side * 54, 11 + whisker * 1.8)
    context.stroke()
  }))
  context.restore()

  context.save()
  context.translate(2, -14)
  drawWing(context, flap, '#ebe4ff')
  context.restore()
  context.restore()
}

/** Copo de chá com bolinhas, pendurado em balões de coração. */
function drawBubbleTea(context: Context, x: number, y: number, scale: number, mood: Mood) {
  const { time } = mood
  const swing = Math.sin(time * 0.9) * 0.07
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  ;[[-52, -196, '#ff9ecb', 0], [50, -200, '#c4b5fd', 1.2], [0, -238, '#ffd97a', 2.3]].forEach(([balloonX, balloonY, color, phase]) => {
    const bob = Math.sin(time * 1.4 + Number(phase))
    const px = Number(balloonX) + bob * 6
    const py = Number(balloonY) + Math.cos(time * 1.1 + Number(phase)) * 5
    context.strokeStyle = 'rgba(130,95,140,0.55)'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(0, -72)
    context.quadraticCurveTo(px * 0.4, py * 0.6, px, py + 34)
    context.stroke()
    context.fillStyle = String(color)
    heartPath(context, px, py, 38)
    context.fill()
    oval(context, px - 19, py - 15, 9, 5.5, 'rgba(255,255,255,0.8)', -0.6)
  })
  context.rotate(swing)
  context.fillStyle = '#ff86b8'
  context.save()
  context.rotate(0.12)
  context.fillRect(6, -112, 13, 70)
  context.fillStyle = '#ffffff'
  for (let band = 0; band < 4; band += 1) context.fillRect(6, -106 + band * 16, 13, 6)
  context.restore()
  context.beginPath()
  context.moveTo(-52, -50)
  context.lineTo(52, -50)
  context.lineTo(41, 54)
  context.quadraticCurveTo(39, 64, 28, 64)
  context.lineTo(-28, 64)
  context.quadraticCurveTo(-39, 64, -41, 54)
  context.closePath()
  context.save()
  context.fillStyle = '#fffaf4'
  context.fill()
  context.clip()
  const surface = Math.sin(time * 1.8) * 4
  context.fillStyle = '#f5cfae'
  context.beginPath()
  context.moveTo(-60, -28 - surface)
  context.quadraticCurveTo(0, -34 + surface * 2, 60, -28 + surface)
  context.lineTo(60, 70)
  context.lineTo(-60, 70)
  context.fill()
  for (let pearl = 0; pearl < 15; pearl += 1) {
    const row = Math.floor(pearl / 5)
    const lift = Math.abs(Math.sin(time * 1.6 + pearl * 1.9)) * (3 + mood.joy * 24)
    oval(context, -30 + (pearl % 5) * 15 + (row % 2) * 6, 56 - row * 12 - lift, 7, 7, '#7a4a45')
    oval(context, -32 + (pearl % 5) * 15 + (row % 2) * 6, 53 - row * 12 - lift, 2, 1.8, 'rgba(255,255,255,0.7)')
  }
  context.fillStyle = 'rgba(255,255,255,0.4)'
  context.fillRect(-42, -50, 11, 116)
  context.restore()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(-58, -48)
  context.bezierCurveTo(-54, -88, 54, -88, 58, -48)
  context.closePath()
  context.globalAlpha = 0.62
  context.fill()
  context.globalAlpha = 1
  context.fillStyle = '#ff9ecb'
  context.beginPath()
  context.ellipse(0, -49, 60, 7, 0, 0, TAU)
  context.fill()
  drawFace(context, 0, 0, 40, mood, 5.6)
  context.restore()
}

/** A estrela quica pela tela; cada unidade de `star` é um pulo. */
function starPlace(star: number, { width, height, dpr, density }: LivingSceneViewport) {
  const scale = viewportScale({ width, height, dpr, density })
  const hop = wrap(star)
  const air = clamp((hop - 0.16) / 0.84)
  const stride = 170 * scale
  const span = width + stride * 2
  const x = wrap((Math.floor(star) + air) * stride, span) - stride
  const ground = height * 0.86
  return { x, ground, y: ground - 4 * air * (1 - air) * 215 * scale, air: hop < 0.16 ? -Math.sin((hop / 0.16) * Math.PI) : air, turn: air * TAU }
}

function drawStar(context: Context, x: number, y: number, ground: number, radius: number, air: number, turn: number, mood: Mood) {
  const squash = air < 0 ? -air * 0.28 : -Math.sin(air * Math.PI) * 0.06
  const near = clamp(1 - (ground - y) / (radius * 6))
  oval(context, x, ground + radius * 0.92, radius * (0.4 + near * 0.5), radius * 0.14, `rgba(120,80,130,${0.08 + near * 0.12})`)
  context.save()
  context.translate(x, y + squash * radius * 0.8)
  context.scale(1 + squash, 1 - squash)
  context.save()
  context.rotate(turn * 0.2 * Math.sin(turn))
  context.fillStyle = '#ffc94a'
  starPath(context, radius * 1.08)
  context.fill()
  context.fillStyle = '#ffe27d'
  context.translate(-radius * 0.03, -radius * 0.05)
  starPath(context, radius * 0.93)
  context.fill()
  drawFace(context, 0, radius * 0.05, radius * 0.66, mood, 8.8)
  context.restore()
  context.restore()
}
