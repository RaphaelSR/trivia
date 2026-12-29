import { createClouds, createFalling, createFireworks, createFlag, createLayer, createSprite, drawFigure, drawGlow, drawWaterGlints, fillGradient, ridgePath, shade, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { drawPerson, drawReflection, type PersonLook } from './folk-kit'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GREEN = '#009246'
const WHITE = '#ffffff'
const RED = '#ce2b37'
const QUAY = 0.79
const RIDE = 13

const PIZZAIOLO: PersonLook = { skin: '#e3b48f', top: '#ffffff', bottom: '#3c4a63', apron: '#c8372d', scarf: GREEN, hat: 'chef', hatColor: '#ffffff', moustache: true, hair: '#2a1a14' }
const GONDOLIER: PersonLook = { skin: '#d9a273', top: '#ffffff', stripes: '#23407c', bottom: '#1f2740', hat: 'boater', hatColor: '#f2d283', hatBand: RED, scarf: RED, hair: '#1c1512' }
const LOVERS: PersonLook[] = [
  { skin: '#8a5836', top: '#f0a63a', bottom: '#7a2f3a', hair: '#1c1512', hairStyle: 'long' },
  { skin: '#e9bd94', top: '#3f7f6b', bottom: '#2d3448', hair: '#5a3620' },
]

/** Altura da estrada na tela, em fração da altura. */
const road = (u: number) => 0.705 + Math.sin(u * 5.2 + 0.6) * 0.022 - u * 0.012

/** Tarde dourada: colinas e ciprestes, arena antiga, lambreta, gôndola e pizza no ar. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const clouds = createClouds(random, '#fffaf0', 5, 'rgba(230,160,110,0.2)')
    const lemon = createSprite(50, 40, paintLemon)
    const falling = createFalling({
      random,
      count: 44,
      speed: [0.03, 0.09],
      wind: 0.014,
      size: [0.7, 1.4],
      draw(context, index) {
        if (index % 6 === 0) {
          lemon(context, 0, 0, 0.62)
          return
        }
        context.fillStyle = ['#5f9a3e', '#8dbb4c', '#ffffff'][index % 3]
        context.beginPath()
        context.moveTo(-8, 0)
        context.quadraticCurveTo(0, -6, 8, 0)
        context.quadraticCurveTo(0, 6, -8, 0)
        context.fill()
      },
    })
    const flag = createFlag(150, 100, (context) => {
      ;[GREEN, WHITE, RED].forEach((color, index) => {
        context.fillStyle = color
        context.fillRect(index * 50, 0, 50, 100)
      })
    })
    const fireworks = createFireworks(random, ['#3fbf6f', '#ffffff', '#ff5a4e', '#ffd84d'])
    const cypress = createSprite(60, 190, paintCypress)
    const branch = createSprite(460, 260, paintBranch)
    const backdrop = createLayer(paintBackdrop, 24)
    const hills = createLayer(paintHills, 24)
    const canal = createLayer(paintCanal)
    const trees = Array.from({ length: 17 }, (_, index) => ({ u: (index + 0.2 + random() * 0.6) / 17, size: 0.62 + random() * 0.5, phase: random() * TAU }))
    const doves = Array.from({ length: 11 }, (_, index) => ({ lag: index * 0.11 + random() * 0.12, y: (random() - 0.5) * 0.22, size: 0.75 + random() * 0.5, phase: random() * TAU }))

    let time = 0
    let ride = RIDE * 0.3
    let voyage = 0.33
    let stroke = 0
    let toss = 0
    let high = 0
    let splat = 9
    let flight = 9
    let flock = 10
    let joy = 0
    let rockets = 0
    let nextRocket = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        const before = ride
        ride = wrap(ride + delta, RIDE)
        if (before > ride) emitAudioEvent?.({ cue: 'vehicle-pass', x: 0.1, intensity: 0.2 })
        joy *= Math.exp(-0.36 * delta)
        splat += delta
        flight += delta
        flock += delta
        if (flock > 17) flock = 0
        stroke += delta * (2.1 + joy * 1.6)
        // A gôndola ganha impulso em cada remada
        voyage = wrap(voyage + delta * 0.026 * (0.62 + Math.max(0, Math.sin(stroke)) * 0.95) * (1 + joy), 1)
        if (splat > 3.4) {
          toss += delta / (1.9 + high * 0.9)
          if (toss >= 1) {
            toss -= 1
            high = joy > 0.3 ? 1 : random() < 0.3 ? 0.55 : 0
          }
        }
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0 && current) {
          rockets -= 1
          nextRocket = 0.36
          fireworks.launch((0.1 + random() * 0.8) * current.width, current.height * 0.7, current.height * (0.1 + random() * 0.25), 180 * viewportScale(current))
        }
        falling.update(delta)
        fireworks.update(delta)
      },
      react(moment) {
        falling.gust()
        if (moment === 'wrong') {
          splat = 0
          toss = 0
        }
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          flight = 0
          flock = 0
          rockets = moment === 'game-end' ? 16 : 0
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const portrait = height > width
        const pan = Math.sin(time * 0.1)

        backdrop.draw(context, viewport, pan * 4)
        drawGlow(context, width * 0.7, height * 0.3, (330 + Math.sin(time * 0.6) * 14) * scale, '#ffdf94', 0.5)
        clouds.draw(context, viewport, time, height * 0.08, height * 0.34, 0.95, scale)
        if (flight < 6) drawPlanes(context, viewport, flight, scale)
        fireworks.draw(context)
        hills.draw(context, viewport, pan * 9)

        const arena = portrait ? 0.27 : 0.19
        trees.forEach((tree, index) => {
          if (portrait && index % 2) return
          const lean = Math.sin(time * 1.1 + tree.phase) * 0.03 + Math.sin(time * 2.3 + tree.phase) * 0.012
          const size = tree.size * scale * (Math.abs(tree.u - arena) < (portrait ? 0.3 : 0.14) ? 0.58 : 1)
          const x = tree.u * width + pan * 9
          const y = (road(tree.u) - 0.014) * height
          cypress(context, x + Math.sin(lean) * 92 * size, y - Math.cos(lean) * 92 * size, size, lean)
        })
        drawScooter(context, viewport, ride / RIDE, time, scale)

        canal.draw(context, viewport)
        const floor = height * QUAY
        drawReflection(context, width * 0.7, floor + 10 * scale, height, 120 * scale, '#ffe7ad', 0.5, time)
        ;[0.12, 0.3, 0.5].forEach((u, index) => drawReflection(context, u * width, floor + 14 * scale, height, 34 * scale, ['#e2a15e', '#f6d08a', '#3f7a4c'][index], 0.34, time + index * 2))
        drawWaterGlints(context, 0, floor + 12 * scale, width, height * 1.02, time, '#ffffff', viewport.density)

        const stand = width - (portrait ? 92 : 190) * scale
        drawPizzeria(context, stand, floor + 6 * scale, scale, time)
        flag(context, stand + 48 * scale, floor - 330 * scale, 0.95 * scale, time, 1 + joy * 0.4)
        drawPizzaiolo(context, stand - (portrait ? 46 : 74) * scale, floor + 6 * scale, 190 * scale, time, toss, high, splat, joy)

        drawPoles(context, viewport, time, scale)
        drawGondola(context, lerp(-230 * scale, width + 230 * scale, voyage), height * 0.905 + Math.sin(time * 1.3) * 3 * scale, scale, time, stroke, joy)

        if (flock < 9) {
          doves.forEach((dove) => {
            const t = (flock - dove.lag * 2) / 6.4
            if (t < 0 || t > 1) return
            drawDove(context, lerp(-0.08, 1.08, t) * width, height * (0.5 + dove.y * (0.4 + t) - Math.sin(t * 2.4) * 0.26), dove.size * scale * 1.35, time + dove.phase)
          })
        }
        const sway = Math.sin(time * 0.8) * 0.03
        branch(context, 150 * scale, 66 * scale, 1.02 * scale, sway, 1)
        branch(context, width - 150 * scale, 60 * scale, 1.02 * scale, -sway - 0.04, 1, -1)
        if (!portrait) drawBunting(context, 330 * scale, width - 330 * scale, 26 * scale, time, joy, scale)
        falling.draw(context, viewport)
      },
    }
  },
}

/* ── Paisagem ─────────────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -24, 0, width + 48, height, [[0, '#6cbbe6'], [0.28, '#b4dde4'], [0.48, '#fdeac0'], [0.66, '#ffcf8a'], [1, '#f0b568']])
  context.fillStyle = '#fffbe2'
  context.beginPath()
  context.arc(width * 0.7, height * 0.3, 42 * (height / 720), 0, TAU)
  context.fill()
  ;[[0.6, 0.2, 1.3, '#c9b7a8', 0.9], [0.64, 0.17, 3.9, '#d8b98a', 1.1]].forEach(([base, tall, seed, color, detail]) => {
    ridgePath(context, width + 24, height * Number(base), height * Number(tall), Number(seed), Number(detail), -24)
    context.fillStyle = String(color)
    context.fill()
    context.fillRect(-24, height * Number(base) - 1, width + 48, height * 0.12)
  })
}

function paintHills(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = Math.max(0.68, height / 760)
  const slope = (top: (u: number) => number, light: string, dark: string) => {
    context.beginPath()
    context.moveTo(-24, height)
    for (let x = -24; x <= width + 24; x += 6) context.lineTo(x, top(x / width) * height)
    context.lineTo(width + 24, height)
    const fill = context.createLinearGradient(0, height * 0.5, 0, height * 0.78)
    fill.addColorStop(0, light)
    fill.addColorStop(1, dark)
    context.fillStyle = fill
    context.fill()
  }
  const far = (u: number) => 0.585 - Math.sin(u * 4.4 + 5.2) * 0.045 - Math.sin(u * 9 + 1) * 0.012
  slope(far, '#dcc15f', '#a8a645')
  // Vinhedos em curva
  context.save()
  context.clip()
  context.strokeStyle = 'rgba(92,116,40,0.45)'
  context.lineWidth = 4 * unit
  for (let row = 0; row < 24; row += 1) {
    context.beginPath()
    context.moveTo(width * (0.36 + row * 0.016), height * 0.5)
    context.quadraticCurveTo(width * (0.36 + row * 0.024), height * 0.62, width * (0.24 + row * 0.042), height * 0.74)
    context.stroke()
  }
  context.restore()
  paintVillage(context, width * 0.55, far(0.55) * height + 6 * unit, unit)
  const near = (u: number) => 0.65 - Math.sin(u * 5.6 + 1.4) * 0.028
  paintArena(context, width * (height > width ? 0.27 : 0.19), height * 0.685, unit * (height > width ? 128 : 172))
  slope((u) => near(u) + 0.022, '#b3b04a', '#7c8f3a')
  paintArenaFront(context, width * (height > width ? 0.27 : 0.19), height * 0.69, unit)

  // Estrada branca com muro de pedra
  const ribbon = (offset: number, thick: number, color: string) => {
    context.beginPath()
    for (let x = -24; x <= width + 24; x += 8) context.lineTo(x, road(x / width) * height + offset * unit)
    for (let x = width + 24; x >= -24; x -= 8) context.lineTo(x, road(x / width) * height + (offset + thick) * unit)
    context.fillStyle = color
    context.fill()
  }
  ribbon(-14, 34, '#f6e2b8')
  ribbon(-14, 4, '#cda86a')
  ribbon(18, 5, '#c39a5c')
  for (let bush = 0; bush < 26; bush += 1) {
    const x = ((bush * 0.618) % 1) * width
    const y = height * (0.752 + (bush % 4) * 0.012)
    context.fillStyle = bush % 2 ? '#6f8c37' : '#8ba342'
    context.beginPath()
    context.arc(x, y, (13 + (bush % 5) * 3) * unit, 0, TAU)
    context.fill()
    context.fillStyle = bush % 3 ? '#e5484d' : '#fff3df'
    ;[-6, 1, 7].forEach((dx, order) => context.fillRect(x + dx * unit, y - (7 + (order % 2) * 5) * unit, 4 * unit, 4 * unit))
  }
}

/** Vila com torres e campanário no alto da colina. */
function paintVillage(context: Context, x: number, base: number, unit: number) {
  const block = (left: number, wide: number, tall: number, tone: string, roof: 'flat' | 'gable') => {
    fillGradient(context, x + left * unit, base - tall * unit, wide * unit, tall * unit, [[0, tone], [1, shade(tone, -0.18)]])
    context.fillStyle = '#c4633a'
    if (roof === 'gable') {
      context.beginPath()
      context.moveTo(x + (left - 3) * unit, base - tall * unit + 1)
      context.lineTo(x + (left + wide / 2) * unit, base - (tall + wide * 0.32) * unit)
      context.lineTo(x + (left + wide + 3) * unit, base - tall * unit + 1)
      context.fill()
    } else for (let step = 0; step < 4; step += 1) context.fillRect(x + (left + (step * wide) / 4) * unit, base - (tall + 4) * unit, wide * 0.15 * unit, 5 * unit)
    context.fillStyle = '#8a5a3a'
    for (let row = 0; row < tall / 24 - 0.5; row += 1) context.fillRect(x + (left + wide * 0.4) * unit, base - (tall - 9 - row * 22) * unit, wide * 0.2 * unit, 8 * unit)
  }
  block(-92, 34, 34, '#f0c98a', 'gable')
  block(-60, 17, 92, '#e2b478', 'flat')
  block(-44, 38, 46, '#f6d9a4', 'gable')
  block(-6, 15, 74, '#dca86c', 'flat')
  block(8, 44, 40, '#f3cf95', 'gable')
  block(50, 20, 112, '#eec48a', 'gable')
  block(70, 36, 34, '#f6d9a4', 'gable')
}

function paintArena(context: Context, x: number, base: number, radius: number) {
  const tier = radius * 0.27
  const curve = radius * 0.13
  // Parede de dentro, vista por cima da parte quebrada
  context.fillStyle = '#a9713f'
  context.beginPath()
  context.ellipse(x, base - tier * 2.3, radius * 0.97, curve * 1.5, 0, 0, TAU)
  context.fill()
  for (let slice = 0; slice < 13; slice += 1) {
    const from = x + Math.sin(-0.35 + slice * 0.135) * radius * 0.97
    const wide = x + Math.sin(-0.35 + (slice + 1) * 0.135) * radius * 0.97 - from
    const top = base - tier * (3.45 - Math.max(0, slice - 5) * 0.09) - Math.cos(-0.35 + slice * 0.135) * curve * 0.5
    context.fillStyle = shade('#c98f55', -slice * 0.008)
    context.fillRect(from - 0.5, top, wide + 1, base - tier * 2.1 - top)
    context.fillStyle = '#8a5430'
    context.beginPath()
    context.moveTo(from + wide * 0.22, top + tier * 0.95)
    context.lineTo(from + wide * 0.22, top + tier * 0.5)
    context.ellipse(from + wide / 2, top + tier * 0.5, wide * 0.28, tier * 0.22, 0, Math.PI, TAU)
    context.lineTo(from + wide * 0.78, top + tier * 0.95)
    context.fill()
    context.fillStyle = '#e8bd85'
    context.fillRect(from - 0.5, top, wide + 1, tier * 0.08)
  }
  const slices = 23
  for (let level = 0; level < 4; level += 1) {
    for (let slice = 0; slice < slices; slice += 1) {
      const from = -Math.PI / 2 + (slice / slices) * Math.PI
      const to = -Math.PI / 2 + ((slice + 1) / slices) * Math.PI
      const left = x + Math.sin(from) * radius
      const right = x + Math.sin(to) * radius
      const middle = (from + to) / 2
      const drop = Math.cos(middle) * curve
      const ruined = slice > 12 + (3 - level) * 3 - (level === 3 ? 1 : 0)
      if (level > 1 && ruined) continue
      const top = base - (level + 1) * tier + drop * (1 - level * 0.12)
      // A luz vem da direita
      const light = Math.sin(middle) * 0.14 - 0.02
      const stone = shade('#eac08a', light)
      context.fillStyle = stone
      context.fillRect(left - 0.5, top, right - left + 1, tier + curve * 0.3)
      const wide = right - left
      context.fillStyle = level === 3 ? stone : '#8a5430'
      if (level === 3) {
        context.fillStyle = '#8a5430'
        context.fillRect(left + wide * 0.36, top + tier * 0.4, wide * 0.28, tier * 0.24)
      } else {
        context.beginPath()
        context.moveTo(left + wide * 0.2, top + tier)
        context.lineTo(left + wide * 0.2, top + tier * 0.48)
        context.ellipse(left + wide / 2, top + tier * 0.48, wide * 0.3, tier * 0.26, 0, Math.PI, TAU)
        context.lineTo(left + wide * 0.8, top + tier)
        context.fill()
      }
      context.fillStyle = shade(stone, 0.35)
      context.fillRect(left - 0.5, top, wide + 1, tier * 0.09)
      context.fillStyle = shade(stone, -0.2)
      context.fillRect(left - 0.5, top + tier * 0.09, wide + 1, tier * 0.05)
    }
  }
}

function paintArenaFront(context: Context, x: number, base: number, unit: number) {
  ;[[-150, 14], [-96, 9], [120, 16], [152, 10]].forEach(([dx, size]) => {
    context.fillStyle = '#d9ad74'
    context.fillRect(x + dx * unit, base - size * unit, size * 1.8 * unit, size * unit)
    context.fillStyle = '#f3d3a0'
    context.fillRect(x + dx * unit, base - size * unit, size * 1.8 * unit, 3 * unit)
  })
}

function paintCypress(context: Context) {
  context.fillStyle = '#5b3d28'
  context.fillRect(-3, 74, 6, 20)
  const half = (side: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, -92)
    context.bezierCurveTo(side * 13, -48, side * 25, 34, side * 15, 76)
    context.quadraticCurveTo(side * 8, 86, 0, 84)
    context.fill()
  }
  half(-1, '#2f5b36')
  half(1, '#4b7f3d')
  context.fillStyle = '#6f9f48'
  ;[-60, -28, 4, 38].forEach((y, index) => {
    context.beginPath()
    context.ellipse(6 + index * 1.6, y, 2.6 + index, 11, -0.18, 0, TAU)
    context.fill()
  })
}

function paintCanal(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const top = height * QUAY
  fillGradient(context, 0, top, width, height - top, [[0, '#6fae9c'], [0.3, '#3f9795'], [1, '#1f6f7f']])
  fillGradient(context, 0, top - 8 * scale, width, 30 * scale, [[0, '#fbe6bf'], [0.3, '#e0b47c'], [1, '#a5713f']])
  context.fillStyle = 'rgba(110,65,35,0.35)'
  for (let x = 0; x < width; x += 46 * scale) context.fillRect(x, top + 2 * scale, 2 * scale, 20 * scale)
  context.fillStyle = 'rgba(15,60,70,0.35)'
  context.fillRect(0, top + 22 * scale, width, 5 * scale)
}

/* ── Lambreta ─────────────────────────────────────────────────────────────── */

function drawScooter(context: Context, viewport: LivingSceneViewport, progress: number, time: number, scale: number) {
  const { width, height } = viewport
  const x = lerp(-160 * scale, width + 160 * scale, progress / 0.86)
  if (progress > 0.86) return
  const u = x / width
  const size = 0.92 * scale
  const angle = Math.atan2((road(u + 0.02) - road(u - 0.02)) * height, 0.04 * width)
  context.save()
  context.translate(x, road(u) * height + 8 * scale)
  // Poeira
  for (let puff = 0; puff < 6; puff += 1) {
    const age = wrap(time * 1.5 + puff / 6, 1)
    context.fillStyle = `rgba(255,240,208,${0.55 * (1 - age)})`
    context.beginPath()
    context.arc(-(46 + age * 74) * size, -(5 + age * 15) * size, (5 + age * 15) * size, 0, TAU)
    context.fill()
  }
  context.rotate(angle)
  context.scale(size, size)
  context.fillStyle = 'rgba(80,50,20,0.28)'
  context.beginPath()
  context.ellipse(0, 3, 62, 6, 0, 0, TAU)
  context.fill()
  const bump = Math.sin(time * 15) * 0.8 + Math.sin(time * 6.1) * 1.2
  ;[-36, 40].forEach((wheel) => {
    context.save()
    context.translate(wheel, -13)
    context.rotate(x * 0.08)
    context.fillStyle = '#2a2a30'
    context.beginPath()
    context.arc(0, 0, 14, 0, TAU)
    context.fill()
    context.fillStyle = '#e8e8ee'
    context.beginPath()
    context.arc(0, 0, 7.5, 0, TAU)
    context.fill()
    context.fillStyle = '#8b8b95'
    context.fillRect(-7, -1.2, 14, 2.4)
    context.fillRect(-1.2, -7, 2.4, 14)
    context.restore()
  })
  context.translate(0, bump)
  const seated = (reach: number): Pose => ({ lean: 0.1, hip: 0, armL: [reach, 0.3], armR: [reach + 0.08, 0.26], legL: [1.25, -1.15], legR: [1.32, -1.2] })
  drawFigure(context, -28, 5, 128, seated(1.05), { skin: '#e9bd94', hair: '#7a3f22', shirt: '#fff3df', shorts: '#e5a11f', shoes: '#c8372d' })
  // Lenço ao vento
  context.strokeStyle = RED
  context.lineWidth = 7
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-26, -97)
  for (let step = 1; step <= 7; step += 1) context.lineTo(-26 - step * 7, -97 + Math.sin(time * 11 - step * 0.9) * step * 1.3 - step)
  context.stroke()
  drawFigure(context, -4, 3, 132, seated(1.18), { skin: '#c98f62', hair: '#1c1512', shirt: '#2f6690', shorts: '#38405a', socks: '#38405a' })
  // Carenagem
  context.fillStyle = '#7fd0b8'
  context.beginPath()
  context.moveTo(-58, -20)
  context.quadraticCurveTo(-58, -46, -34, -48)
  context.lineTo(2, -46)
  context.quadraticCurveTo(4, -18, 14, -14)
  context.lineTo(26, -14)
  context.quadraticCurveTo(34, -38, 28, -66)
  context.lineTo(35, -67)
  context.quadraticCurveTo(46, -34, 38, -10)
  context.lineTo(-14, -7)
  context.quadraticCurveTo(-22, -30, -44, -24)
  context.fill()
  context.fillStyle = '#5bb49b'
  context.beginPath()
  context.ellipse(-32, -31, 17, 9, 0.12, 0, TAU)
  context.fill()
  context.fillStyle = '#7fd0b8'
  context.beginPath()
  context.moveTo(24, -22)
  context.quadraticCurveTo(42, -38, 57, -20)
  context.quadraticCurveTo(42, -28, 26, -14)
  context.fill()
  context.fillStyle = '#7a3f22'
  drawRoundedRect(context, -52, -55, 50, 9, 4)
  context.fill()
  context.strokeStyle = '#4c4c55'
  context.lineWidth = 3.4
  context.beginPath()
  context.moveTo(33, -64)
  context.lineTo(30, -77)
  context.lineTo(22, -79)
  context.stroke()
  context.fillStyle = '#fff6cf'
  context.beginPath()
  context.arc(38, -66, 5.4, 0, TAU)
  context.fill()
  context.restore()
}

/* ── Gôndola ──────────────────────────────────────────────────────────────── */

function drawPoles(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  ;[0.035, 0.085, 0.36, 0.41, 0.66].forEach((u, index) => {
    const x = u * width
    const top = height * QUAY - (52 + (index % 2) * 22) * scale
    const foot = height * QUAY + (54 + (index % 2) * 10) * scale
    const wide = 11 * scale
    drawReflection(context, x, foot, height, wide * 0.8, index % 2 ? '#c8372d' : '#2b5a9e', 0.5, time + index)
    context.save()
    context.beginPath()
    context.rect(x - wide / 2, top, wide, foot - top)
    context.clip()
    context.fillStyle = '#fffaf0'
    context.fillRect(x - wide / 2, top, wide, foot - top)
    context.fillStyle = index % 2 ? '#c8372d' : '#2b5a9e'
    for (let band = 0; band < 9; band += 1) {
      const y = top + band * 21 * scale
      context.beginPath()
      context.moveTo(x - wide / 2, y + 7 * scale)
      context.lineTo(x + wide / 2, y)
      context.lineTo(x + wide / 2, y + 10 * scale)
      context.lineTo(x - wide / 2, y + 17 * scale)
      context.fill()
    }
    context.fillStyle = 'rgba(60,30,40,0.18)'
    context.fillRect(x - wide / 2, top, wide * 0.35, foot - top)
    context.restore()
    context.fillStyle = '#e6b23c'
    context.beginPath()
    context.arc(x, top - 3 * scale, 7 * scale, 0, TAU)
    context.fill()
  })
}

function drawGondola(context: Context, x: number, y: number, scale: number, time: number, stroke: number, joy: number) {
  const size = scale * 1.16
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.fillStyle = 'rgba(8,46,56,0.4)'
  context.beginPath()
  context.ellipse(-4, 11, 166, 10, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.65)'
  context.lineWidth = 2.4
  context.beginPath()
  ;[0, 1].forEach((line) => {
    context.moveTo(-138, 9 + line * 5)
    context.quadraticCurveTo(-178, 11 + line * 7, -(206 + Math.sin(time * 2 + line) * 14), 15 + line * 9)
  })
  context.stroke()
  context.rotate(Math.sin(stroke) * 0.012 + Math.sin(time * 1.1) * 0.01)

  // A mão descreve um laço; o remo gira na forcola e a pá entra na água só na puxada
  const push = Math.sin(stroke)
  const lift = Math.cos(stroke)
  const standX = -98
  const standY = -13
  const person = 118
  const unit = person / 100
  const grip = [standX + (15 + push * 11) * unit, standY - (57 - lift * 5) * unit] as const
  const pivot = [-66, -25] as const
  const length = Math.hypot(pivot[0] - grip[0], pivot[1] - grip[1])
  const blade = 74 / length
  const tip = [pivot[0] + (pivot[0] - grip[0]) * blade, pivot[1] + (pivot[1] - grip[1]) * blade] as const

  drawPerson(context, standX, standY, person, GONDOLIER, {
    hands: [[8 + push * 11, -52 - lift * -5], [15 + push * 11, -57 + lift * 5]],
    feet: [[-10, 0], [8, 0]],
    crouch: 2 + push * 1.6,
    lean: 0.05 + push * 0.13,
    tilt: -push * 0.07,
    look: 0.8,
    sing: Math.max(0, Math.sin(time * 1.9)) * 0.8,
    blink: wrap(time, 3.9) < 0.13,
  })
  LOVERS.forEach((lover, index) => {
    const close = Math.sin(time * 0.7) * 0.04
    drawPerson(context, -6 + index * 25, 21, 96, lover, {
      crouch: 18,
      feet: [[-4, -14], [4, -14]],
      hands: index ? [[-13, -38], [11 + joy * 5, -32 - joy * (46 + Math.sin(time * 8) * 6)]] : [[-11 - joy * 5, -32 - joy * (46 + Math.sin(time * 8 + 1) * 6)], [9, -33]],
      lean: (index ? -1 : 1) * (0.06 + close),
      tilt: (index ? -1 : 1) * (0.13 + close),
      look: index ? -0.5 : 0.5,
      blink: wrap(time + index * 1.7, 3.3) < 0.13,
    })
  })
  // Casco preto com ferro de proa
  context.fillStyle = '#17171f'
  context.beginPath()
  context.moveTo(-158, -46)
  context.quadraticCurveTo(-142, -16, -92, -13)
  context.quadraticCurveTo(10, -4, 104, -15)
  context.quadraticCurveTo(142, -20, 152, -58)
  context.quadraticCurveTo(160, -12, 116, 6)
  context.quadraticCurveTo(60, 17, -40, 15)
  context.quadraticCurveTo(-136, 14, -158, -46)
  context.fill()
  context.strokeStyle = '#e6b23c'
  context.lineWidth = 2.4
  context.beginPath()
  context.moveTo(-148, -26)
  context.quadraticCurveTo(-132, -6, -88, -5)
  context.quadraticCurveTo(12, 3, 106, -7)
  context.quadraticCurveTo(138, -11, 148, -32)
  context.stroke()
  context.fillStyle = '#c8372d'
  drawRoundedRect(context, -30, -21, 66, 14, 6)
  context.fill()
  context.fillStyle = '#d6dbe4'
  context.beginPath()
  context.moveTo(150, -30)
  context.lineTo(148, -66)
  context.quadraticCurveTo(152, -82, 168, -76)
  context.quadraticCurveTo(170, -66, 158, -62)
  context.lineTo(158, -26)
  context.fill()
  for (let tooth = 0; tooth < 5; tooth += 1) context.fillRect(156, -58 + tooth * 6.4, 11, 3.6)

  context.strokeStyle = '#8a5a30'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(grip[0] - (pivot[0] - grip[0]) * 0.18, grip[1] - (pivot[1] - grip[1]) * 0.18)
  context.lineTo(tip[0], tip[1])
  context.stroke()
  context.lineWidth = 8
  context.beginPath()
  context.moveTo(lerp(pivot[0], tip[0], 0.6), lerp(pivot[1], tip[1], 0.6))
  context.lineTo(tip[0], tip[1])
  context.stroke()
  context.fillStyle = '#5b3a20'
  context.beginPath()
  context.arc(pivot[0], pivot[1], 4.6, 0, TAU)
  context.fill()
  context.fillRect(pivot[0] - 2.5, pivot[1], 5, 14)
  context.strokeStyle = `rgba(255,255,255,${0.35 + Math.max(0, push) * 0.5})`
  context.lineWidth = 2.2
  ;[9, 17].forEach((radius) => {
    context.beginPath()
    context.ellipse(lerp(pivot[0], tip[0], 0.78), 18, radius + lift * 3, 3.4, 0, 0, TAU)
    context.stroke()
  })
  context.restore()
}

/* ── Pizza ────────────────────────────────────────────────────────────────── */

function drawPizzeria(context: Context, x: number, y: number, scale: number, time: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = '#7a5230'
  context.fillRect(44, -340, 6, 130)
  context.fillStyle = '#efc58c'
  context.fillRect(20, -214, 240, 214)
  context.fillStyle = '#c4633a'
  context.beginPath()
  context.moveTo(4, -210)
  context.lineTo(32, -246)
  context.lineTo(260, -246)
  context.lineTo(260, -210)
  context.fill()
  context.fillStyle = 'rgba(120,60,30,0.3)'
  for (let tile = 0; tile < 12; tile += 1) context.fillRect(26 + tile * 20, -246, 3, 36)
  // Forno a lenha
  context.fillStyle = '#b9743f'
  context.beginPath()
  context.moveTo(44, 0)
  context.lineTo(44, -92)
  context.quadraticCurveTo(50, -168, 116, -168)
  context.quadraticCurveTo(182, -168, 188, -92)
  context.lineTo(188, 0)
  context.fill()
  context.strokeStyle = 'rgba(255,225,180,0.4)'
  context.lineWidth = 2
  for (let row = 0; row < 5; row += 1) {
    context.beginPath()
    context.moveTo(46, -14 - row * 17)
    context.lineTo(186, -14 - row * 17)
    context.stroke()
  }
  context.fillStyle = '#3a1a12'
  context.beginPath()
  context.moveTo(72, -58)
  context.quadraticCurveTo(72, -128, 116, -128)
  context.quadraticCurveTo(160, -128, 160, -58)
  context.fill()
  for (let flame = 0; flame < 5; flame += 1) {
    const tall = 32 + Math.sin(time * 6.3 + flame * 2.1) * 9 + Math.sin(time * 10 + flame) * 4
    const at = 88 + flame * 14
    context.fillStyle = flame % 2 ? '#ffc93c' : '#ff7a2f'
    context.beginPath()
    context.moveTo(at - 9, -58)
    context.quadraticCurveTo(at - 9, -58 - tall * 0.5, at + Math.sin(time * 5 + flame) * 4, -58 - tall)
    context.quadraticCurveTo(at + 9, -58 - tall * 0.5, at + 9, -58)
    context.fill()
  }
  drawGlow(context, 116, -76, 100 + Math.sin(time * 5) * 5, '#ff8a3c', 0.6)
  context.fillStyle = '#f7e3bd'
  context.fillRect(66, -58, 100, 8)
  context.restore()
}

function drawDough(context: Context, x: number, y: number, radius: number, tilt: number, spin: number) {
  context.save()
  context.translate(x, y)
  context.scale(1, Math.max(0.16, Math.abs(tilt)))
  context.fillStyle = '#d9a765'
  context.beginPath()
  context.arc(0, radius * 0.1, radius, 0, TAU)
  context.fill()
  context.fillStyle = '#fbe8c0'
  context.beginPath()
  for (let step = 0; step <= 24; step += 1) {
    const angle = (step / 24) * TAU
    const wobble = 1 + Math.sin(angle * 3 + spin) * 0.045
    context.lineTo(Math.cos(angle) * radius * wobble, Math.sin(angle) * radius * wobble)
  }
  context.fill()
  context.fillStyle = '#f0cf95'
  for (let spot = 0; spot < 6; spot += 1) {
    const angle = spin + spot * 1.05
    context.beginPath()
    context.arc(Math.cos(angle) * radius * 0.56, Math.sin(angle) * radius * 0.56, radius * 0.1, 0, TAU)
    context.fill()
  }
  context.restore()
}

/** Agacha, lança, a massa abre girando no ar e volta para as mãos. */
function drawPizzaiolo(context: Context, x: number, y: number, size: number, time: number, toss: number, high: number, splat: number, joy: number) {
  const unit = size / 100
  const fallen = splat < 3.4
  const wind = smoothstep(toss / 0.16) * (1 - smoothstep((toss - 0.16) / 0.08))
  const air = clamp((toss - 0.2) / 0.66)
  const catching = Math.sin(clamp((toss - 0.84) / 0.16) * Math.PI)
  const raise = smoothstep((toss - 0.16) / 0.1) * (1 - smoothstep((toss - 0.88) / 0.12) * 0.5)
  const crouch = wind * 7 + catching * 4
  const rest = -82
  const handY = fallen ? -50 : rest + 14 + crouch * 1.4 - raise * 24
  const peak = 62 + high * 90
  const doughY = air > 0 && air < 1 ? handY - 5 - Math.sin(air * Math.PI) * peak : handY - 5
  const shrug = fallen ? Math.sin(clamp(splat / 3.4) * Math.PI) : 0
  drawPerson(context, x, y, size, PIZZAIOLO, {
    hands: fallen ? [[-20 - shrug * 3, -58 - shrug * 6], [20 + shrug * 3, -58 - shrug * 6]] : [[-11 - raise * 2, handY], [11 + raise * 2, handY]],
    feet: [[-8, 0], [8, 0]],
    crouch,
    lean: Math.sin(time * 1.4) * 0.03 + (fallen ? Math.sin(splat * 7) * 0.04 * shrug : 0),
    tilt: Math.sin(time * 1.7) * 0.05,
    look: Math.sin(time * 0.6) * 0.5 - 0.2,
    sing: fallen ? 0 : raise * 0.7 + joy * 0.3,
    blink: wrap(time, 3.1) < 0.14,
  })
  if (fallen) {
    // Massa na cabeça, escorrendo; no fim ela é puxada de volta para as mãos
    const drop = smoothstep(splat / 0.32)
    const off = smoothstep((splat - 2.7) / 0.7)
    const headY = y + lerp(lerp(-190, -110, drop), -73, off) * unit
    const droop = drop * (1 - off)
    const point = (dx: number, dy: number, sag: number) => [x + dx * unit, headY + (dy + sag * droop) * unit] as const
    context.fillStyle = '#f7dca6'
    context.strokeStyle = '#d9a765'
    context.lineWidth = 1.2 * unit
    context.beginPath()
    context.moveTo(...point(-20, 2, 13))
    context.quadraticCurveTo(...point(-15, -8, -1), ...point(0, -8, -3))
    context.quadraticCurveTo(...point(15, -8, -1), ...point(20, 2, 13))
    context.quadraticCurveTo(...point(18, 8, 15), ...point(12, 5, 7))
    context.quadraticCurveTo(...point(6, 9, 1), ...point(0, 6, 6))
    context.quadraticCurveTo(...point(-6, 9, 1), ...point(-12, 5, 7))
    context.quadraticCurveTo(...point(-18, 8, 15), ...point(-20, 2, 13))
    context.stroke()
    context.fill()
    return
  }
  const flip = air > 0 && air < 1 ? Math.cos(air * TAU * (1 + Math.round(high))) : 1
  drawDough(context, x, y + doughY * unit, (15 + Math.sin(air * Math.PI) * 6) * unit, 0.24 + (1 - Math.abs(flip)) * 0.7, time * 8)
}

/* ── Céu em festa ─────────────────────────────────────────────────────────── */

/** Três aviões abrem uma faixa tricolor em arco. */
function drawPlanes(context: Context, { width, height }: LivingSceneViewport, age: number, scale: number) {
  const head = age / 2.6
  const at = (t: number, lane: number) => [lerp(-0.1, 1.15, t) * width, height * (0.47 - Math.sin(clamp(t) * 2.2) * 0.31) + lane * 31 * scale] as const
  const fade = 1 - smoothstep((age - 3.4) / 2.4)
  ;[GREEN, WHITE, RED].forEach((color, index) => {
    const lane = index - 1
    context.save()
    context.globalAlpha = fade * 0.86
    context.strokeStyle = color
    context.lineCap = 'butt'
    context.lineJoin = 'round'
    context.lineWidth = (27 + age * 3) * scale
    context.beginPath()
    for (let step = 0; step <= 30; step += 1) {
      const t = lerp(-0.1, Math.min(head - 0.022, 1.05), step / 30)
      const [x, y] = at(t, lane)
      context.lineTo(x, y + Math.sin(t * 24 + age * 1.6) * age * 1.6 * scale)
    }
    context.stroke()
    context.restore()
    if (head > 1.1) return
    const [x, y] = at(head, lane)
    const [nextX, nextY] = at(head + 0.01, lane)
    context.save()
    context.translate(x, y)
    context.rotate(Math.atan2(nextY - y, nextX - x))
    context.scale(scale * 1.25, scale * 1.25)
    context.fillStyle = '#234a8f'
    context.beginPath()
    context.moveTo(30, 0)
    context.quadraticCurveTo(12, -7, -18, -4)
    context.lineTo(-27, -15)
    context.lineTo(-30, 0)
    context.lineTo(-18, 5)
    context.quadraticCurveTo(12, 6, 30, 0)
    context.fill()
    context.fillStyle = '#3566bd'
    context.beginPath()
    context.moveTo(8, 1)
    context.lineTo(-14, 17)
    context.lineTo(-20, 16)
    context.lineTo(-8, 1)
    context.fill()
    context.fillStyle = '#d7efff'
    context.beginPath()
    context.ellipse(9, -4, 7, 3, 0.1, 0, TAU)
    context.fill()
    context.restore()
  })
}

function drawDove(context: Context, x: number, y: number, size: number, time: number) {
  const flap = Math.sin(time * 9)
  context.save()
  context.translate(x, y - flap * 3 * size)
  context.scale(size, size)
  context.rotate(-0.12)
  const wing = (color: string, lean: number) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(6, -1)
    context.quadraticCurveTo(2 + lean, -20 * flap - 4, -12 + lean, -27 * flap - 2)
    context.quadraticCurveTo(-13 + lean, -9 * flap, -7, 1)
    context.fill()
  }
  wing('#d5d3dc', 6)
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(-23, -3)
  context.lineTo(-9, -3)
  context.quadraticCurveTo(4, -8, 11, -4)
  context.quadraticCurveTo(17, -7, 18, -1)
  context.quadraticCurveTo(8, 8, -9, 3)
  context.lineTo(-23, 4)
  context.fill()
  context.fillStyle = '#e8953c'
  context.fillRect(17, -2, 5, 2)
  wing('#f4f2f8', 0)
  context.restore()
}

/* ── Moldura ──────────────────────────────────────────────────────────────── */

function paintLemon(context: Context) {
  const skin = context.createRadialGradient(-5, -6, 2, 0, 0, 20)
  skin.addColorStop(0, '#fff7a8')
  skin.addColorStop(0.5, '#ffdc3a')
  skin.addColorStop(1, '#eeb01c')
  context.fillStyle = skin
  context.beginPath()
  context.moveTo(-20, 0)
  context.quadraticCurveTo(-14, -14, 0, -14)
  context.quadraticCurveTo(14, -14, 17, -3)
  context.quadraticCurveTo(23, 0, 17, 3)
  context.quadraticCurveTo(14, 14, 0, 14)
  context.quadraticCurveTo(-14, 14, -20, 0)
  context.fill()
}

function paintBranch(context: Context) {
  context.strokeStyle = '#7a5634'
  context.lineCap = 'round'
  context.lineWidth = 8
  context.beginPath()
  context.moveTo(-226, -96)
  context.quadraticCurveTo(-90, -92, 40, -34)
  context.stroke()
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(-150, -92)
  context.quadraticCurveTo(-90, -30, -86, 40)
  context.moveTo(40, -34)
  context.quadraticCurveTo(110, -10, 168, 4)
  context.moveTo(-40, -72)
  context.quadraticCurveTo(30, -84, 96, -78)
  context.stroke()
  const leaf = (x: number, y: number, angle: number, size: number, tone: number) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.scale(size, size)
    context.fillStyle = ['#3f7d35', '#5b9a3f', '#7db04a'][tone % 3]
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(20, -17, 46, 0)
    context.quadraticCurveTo(20, 17, 0, 0)
    context.fill()
    context.strokeStyle = 'rgba(240,255,200,0.4)'
    context.lineWidth = 1.4
    context.beginPath()
    context.moveTo(3, 0)
    context.lineTo(40, 0)
    context.stroke()
    context.restore()
  }
  const twigs = [[-226, -96, 40, -34], [-150, -92, -86, 40], [40, -34, 168, 4], [-40, -72, 96, -78]]
  twigs.forEach(([fromX, fromY, toX, toY], twig) => {
    for (let index = 0; index < 11; index += 1) {
      const t = (index + 0.6) / 11
      leaf(lerp(fromX, toX, t), lerp(fromY, toY, t) - Math.sin(t * Math.PI) * 8, Math.atan2(toY - fromY, toX - fromX) + (index % 2 ? 0.85 : -0.85) + Math.sin(index * 5 + twig) * 0.3, 0.85 + ((index * 3) % 4) * 0.12, index + twig)
    }
  })
  ;[[-92, 62, 1.25, 1.4], [-128, 4, 1.05, 1.2], [4, -18, 1.3, 1.5], [96, 22, 1.1, 1.3], [-196, -52, 1.15, 1.5], [152, 30, 0.95, 1.7], [66, -52, 0.95, 1.4]].forEach(([x, y, size, angle]) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.scale(size, size)
    paintLemon(context)
    context.restore()
  })
  ;[[-60, -8], [44, -4], [-168, -24], [120, -6]].forEach(([x, y]) => {
    context.fillStyle = '#ffffff'
    for (let petal = 0; petal < 5; petal += 1) {
      context.beginPath()
      context.arc(x + Math.cos(petal * 1.257) * 6, y + Math.sin(petal * 1.257) * 6, 5, 0, TAU)
      context.fill()
    }
    context.fillStyle = '#ffcf4a'
    context.beginPath()
    context.arc(x, y, 4, 0, TAU)
    context.fill()
  })
}

function drawBunting(context: Context, from: number, to: number, top: number, time: number, joy: number, scale: number) {
  const sag = (34 + Math.sin(time * 0.9) * 5) * scale
  const count = Math.max(6, Math.round((to - from) / (44 * scale)))
  const y = (t: number) => top + sag * 4 * t * (1 - t)
  context.strokeStyle = '#8a6a48'
  context.lineWidth = 2 * scale
  context.beginPath()
  for (let step = 0; step <= 20; step += 1) context.lineTo(lerp(from, to, step / 20), y(step / 20))
  context.stroke()
  for (let index = 0; index < count; index += 1) {
    const t = (index + 0.5) / count
    context.save()
    context.translate(lerp(from, to, t), y(t))
    context.rotate(Math.sin(time * 2.2 - index * 0.7) * (0.14 + joy * 0.2))
    context.scale(scale, scale)
    context.fillStyle = [GREEN, WHITE, RED][index % 3]
    context.beginPath()
    context.moveTo(-17, 0)
    context.lineTo(17, 0)
    context.lineTo(0, 38)
    context.fill()
    context.restore()
  }
}
