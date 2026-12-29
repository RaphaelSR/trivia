import { createFalling, createFireworks, createFlag, createLayer, createSprite, drawGlow, drawWaterGlints, fillGradient, ridgePath, shade } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { accordionPose, bellows, drawPerson, drawReflection, type PersonLook } from './folk-kit'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const BLUE = '#0055a4'
const WHITE = '#ffffff'
const RED = '#ef4135'
const LAMP = '#ffcf7a'
const BANK = 0.69
const QUAY = 0.865
const SPARKLE_EVERY = 17
const SPARKLE_FOR = 6

const PLAYER: PersonLook = { skin: '#e3b48f', top: '#f4efe6', stripes: '#27407c', bottom: '#2b2f4a', hat: 'beret', hatColor: '#b8283a', scarf: '#e23b45', moustache: true, hair: '#3a2417' }
const WAITER: PersonLook = { skin: '#c98f62', top: '#f7f3ec', vest: '#1d2036', bottom: '#1d2036', apron: '#f7f3ec', scarf: '#1d2036', hair: '#1c1512' }
const GUESTS: PersonLook[] = [
  { skin: '#8a5836', top: '#e0a030', bottom: '#33365a', hair: '#1c1512', hairStyle: 'bun' },
  { skin: '#e9bd94', top: '#3f6fc2', bottom: '#2a2c44', hair: '#7a4a28' },
]

/** Hora azul em Paris: torre iluminada, balões, barco no Sena e um café com sanfona. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const stars = Array.from({ length: 90 }, () => ({ x: random(), y: random() ** 1.4 * 0.5, size: 0.7 + random() * 1.5, phase: random() * TAU }))
    // Cada ponto: altura na torre, posição na largura e fase do brilho
    const bulbs = Array.from({ length: 150 }, () => ({ t: random() ** 1.35 * 0.97, side: random() * 2 - 1, phase: random() * TAU, speed: 5 + random() * 6 }))
    const leaves = createFalling({
      random,
      count: 34,
      speed: [0.03, 0.07],
      wind: 0.016,
      flip: true,
      draw(context, index) {
        context.fillStyle = ['#ffb56b', '#f58aa0', '#ffd9a0'][index % 3]
        context.beginPath()
        context.ellipse(0, 0, 6, 3.2, 0, 0, TAU)
        context.fill()
      },
    })
    const fireworks = createFireworks(random, ['#7fb0ff', '#ffffff', '#ff7b78'])
    const flag = createFlag(150, 100, (context) => {
      ;[BLUE, WHITE, RED].forEach((color, index) => {
        context.fillStyle = color
        context.fillRect(index * 50, 0, 50, 100)
      })
    })
    const balloons = [
      { x: 0.1, y: 0.27, size: 1.15, speed: 0.0042, colors: ['#e84855', '#fff3df'] },
      { x: 0.63, y: 0.19, size: 0.82, speed: 0.003, colors: ['#3f7ae0', '#ffd166'] },
      { x: 0.86, y: 0.34, size: 1.35, speed: 0.0052, colors: ['#f6a53b', '#8e4fc7'] },
      { x: 0.48, y: 0.41, size: 0.5, speed: 0.0024, colors: ['#2fb39a', '#fff3df'] },
    ].map((balloon, index) => ({ ...balloon, phase: index * 2.3, sprite: createSprite(140, 190, (context) => paintBalloon(context, balloon.colors)) }))
    const boat = createSprite(440, 120, paintBoat)
    const backdrop = createLayer(paintBackdrop, 24)
    const city = createLayer(paintCity, 24)
    const tower = createLayer(paintTower, 24)
    const quay = createLayer(paintQuay)

    let time = 0
    let sparkle = SPARKLE_EVERY - 3
    let joy = 0
    let trip = 0
    let sulk = 9
    let rockets = 0
    let nextRocket = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        sparkle += delta
        sulk += delta
        trip += delta * (1 + joy * 0.4)
        joy *= Math.exp(-0.36 * delta)
        if (sparkle > SPARKLE_EVERY) {
          sparkle = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.4, intensity: 0.18 })
        }
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0 && current) {
          rockets -= 1
          nextRocket = 0.36
          fireworks.launch((0.08 + random() * 0.84) * current.width, current.height * BANK, current.height * (0.1 + random() * 0.26), 185 * viewportScale(current))
        }
        leaves.update(delta)
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          leaves.gust()
          sparkle = Math.min(sparkle, SPARKLE_FOR - 2)
        }
        if (moment === 'wrong') sulk = 0
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          sparkle = moment === 'game-end' ? -6 : 0
          rockets = moment === 'game-end' ? 18 : 6
          nextRocket = 0
          leaves.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const pan = Math.sin(time * 0.1)
        const shine = smoothstep(sparkle < 0 ? 1 : Math.min((SPARKLE_FOR - sparkle) / 1.5, 1))
        const spot = towerSpot(viewport)

        backdrop.draw(context, viewport, pan * 3)
        context.fillStyle = '#fff6e0'
        stars.forEach((star) => {
          context.globalAlpha = 0.35 + (Math.sin(time * 1.1 + star.phase) + 1) * 0.3
          context.fillRect(star.x * width, star.y * height, star.size * scale * 1.2, star.size * scale * 1.2)
        })
        context.globalAlpha = 1
        fireworks.draw(context)

        const distant = balloons.filter((balloon) => balloon.size < 0.7)
        distant.forEach((balloon) => drawBalloon(context, viewport, balloon, time, joy, scale))
        drawBeams(context, spot.x + pan * 6, spot.top, Math.max(width, height) * 0.95, time)
        city.draw(context, viewport, pan * 6)
        drawGlow(context, spot.x + pan * 6, spot.base - spot.tall * 0.3, spot.tall * (0.62 + shine * 0.06), '#e88b3c', 0.42 + shine * 0.12)
        tower.draw(context, viewport, pan * 6)
        drawGlow(context, spot.x + pan * 6, spot.top, 60 * scale, '#fff1c0', 0.95)
        if (shine > 0) {
          bulbs.forEach((bulb) => {
            const flicker = Math.max(0, Math.sin(time * bulb.speed + bulb.phase)) ** 4
            if (flicker < 0.06) return
            const half = towerHalf(bulb.t) * spot.tall
            const hollow = bulb.t < 0.33 ? 0.5 + Math.abs(bulb.side) * 0.5 : Math.abs(bulb.side)
            drawGlow(context, spot.x + pan * 6 + Math.sign(bulb.side) * hollow * half, spot.base - bulb.t * spot.tall, 15 * scale, '#fff8e2', flicker * shine)
          })
        }
        balloons.filter((balloon) => balloon.size >= 0.7).forEach((balloon) => drawBalloon(context, viewport, balloon, time, joy, scale))

        // Reflexos no rio
        const water = height * BANK + 16 * scale
        const end = height * QUAY
        drawReflection(context, spot.x + pan * 6, water, end, spot.tall * 0.15, '#ffb861', 0.5 + shine * 0.2, time)
        for (let light = 0; light < 9; light += 1) drawReflection(context, ((light + 0.5) / 9) * width, water, lerp(water, end, 0.7), 12 * scale, light % 3 ? LAMP : '#ff8f7a', 0.38, time + light * 1.7)
        drawWaterGlints(context, 0, water, width, end, time, '#ffd0b0', viewport.density)

        const progress = wrap(trip / 26 + 0.3, 1)
        const boatX = lerp(-250 * scale, width + 250 * scale, progress)
        const boatY = height * 0.785 + Math.sin(time * 1.2) * 2.5 * scale
        ;[-150, -90, -30, 30, 90, 150].forEach((offset, index) => drawReflection(context, boatX + offset * scale, boatY + 4 * scale, end, 17 * scale, index % 2 ? '#ffe2a0' : '#ffb35c', 0.62, time * 1.4 + index))
        boat(context, boatX, boatY - 38 * scale, scale, Math.sin(time * 0.9) * 0.008)
        ;[-126, -72, -18, 36, 90].forEach((offset, index) => {
          const dance = Math.sin(time * (2.4 + joy * 4) + index) * (2 + joy * 4)
          drawBust(context, boatX + offset * scale, boatY - (34 + dance * 0.6) * scale, scale * 1.15, index)
        })
        drawGlow(context, boatX, boatY - 26 * scale, 210 * scale, '#ffb35c', 0.26)

        quay.draw(context, viewport)
        drawLamp(context, width * 0.045, height * 0.95, 1.15 * scale, time)
        if (width > height) drawLamp(context, width * 0.56, height * 0.93, scale, time + 2)
        drawCafe(context, viewport, flag, time, joy, scale)

        const sulking = sulk < 3 ? Math.sin((sulk / 3) * Math.PI) : 0
        const beat = time * (3.2 + joy * 2.4)
        const squeeze = accordionPose(bellows(time, 2.1 + joy) * (1 - sulking * 0.7), '#b3263a', 2 + Math.sin(beat) * 1.5)
        const playerX = width * (width > height ? 0.15 : 0.24)
        drawShadow(context, playerX, height * 0.965, 60 * scale)
        drawPerson(context, playerX, height * 0.965, 196 * scale, PLAYER, {
          ...squeeze,
          crouch: 2 + Math.sin(beat) * 1.5,
          feet: [[-7, 0], [7, -Math.max(0, Math.sin(beat)) * 3.4]],
          lean: Math.sin(beat * 0.5) * 0.07,
          tilt: Math.sin(beat * 0.5 + 0.6) * 0.12 + sulking * 0.2,
          look: 0.55,
          sing: joy > 0.25 ? 0.4 + Math.sin(time * 7) * 0.3 : 0,
          blink: wrap(time, 3.7) < 0.14 || sulking > 0.4,
        })
        drawNotes(context, playerX + 40 * scale, height * 0.965 - 130 * scale, time, scale, joy)
        drawLights(context, viewport, time, joy, scale)
        leaves.draw(context, viewport)
      },
    }
  },
}

/* ── Céu, cidade e torre ──────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -24, 0, width + 48, height * BANK + 4, [[0, '#101747'], [0.38, '#3a3480'], [0.7, '#94568f'], [0.88, '#ea8a78'], [1, '#ffc48a']])
  for (let band = 0; band < 7; band += 1) {
    context.fillStyle = band % 2 ? 'rgba(255,170,140,0.16)' : 'rgba(80,50,120,0.24)'
    context.beginPath()
    context.ellipse(width * ((band * 0.29) % 1.1), height * (0.4 + band * 0.035), width * (0.2 + (band % 3) * 0.06), height * 0.011, 0, 0, TAU)
    context.fill()
  }
  const moon = Math.min(width, height) * 0.05
  const moonX = width * 0.73
  drawGlow(context, moonX, height * 0.15, moon * 4, '#dfe4ff', 0.4)
  context.fillStyle = '#fdf4dd'
  context.beginPath()
  context.arc(moonX, height * 0.15, moon, -Math.PI / 2, Math.PI / 2)
  context.quadraticCurveTo(moonX + moon * 0.75, height * 0.15, moonX, height * 0.15 - moon)
  context.fill()
  fillGradient(context, -24, height * BANK, width + 48, height * (1 - BANK), [[0, '#d98583'], [0.12, '#6d4d8c'], [0.6, '#262a68'], [1, '#141a48']])
}

function paintCity(context: Context, { width, height }: LivingSceneViewport) {
  const base = height * BANK
  const unit = Math.max(0.7, height / 760)
  // Colina com basílica branca ao fundo
  ridgePath(context, width + 24, base, height * 0.13, 2.4, 0.9, -24)
  context.fillStyle = '#6a4685'
  context.fill()
  const domeX = width * 0.8
  const domeY = base - height * 0.12
  context.fillStyle = '#dcb7c0'
  context.fillRect(domeX - 38 * unit, domeY - 18 * unit, 76 * unit, 44 * unit)
  ;[[0, -18, 17, 44], [-27, -14, 9, 24], [27, -14, 9, 24]].forEach(([dx, dy, radius, tall]) => {
    context.beginPath()
    context.moveTo(domeX + (dx - radius) * unit, domeY + dy * unit)
    context.quadraticCurveTo(domeX + (dx - radius) * unit, domeY + (dy - tall * 0.8) * unit, domeX + dx * unit, domeY + (dy - tall) * unit)
    context.quadraticCurveTo(domeX + (dx + radius) * unit, domeY + (dy - tall * 0.8) * unit, domeX + (dx + radius) * unit, domeY + dy * unit)
    context.fill()
  })
  const spot = towerSpot({ width, height })
  let index = 0
  for (let x = -24; x < width + 24;) {
    const wide = (74 + ((index * 31) % 46)) * unit
    const tall = (92 + ((index * 47) % 44)) * unit
    const middle = x + wide / 2
    if (Math.abs(middle - spot.x) > spot.tall * 0.2 + wide * 0.3) paintBlock(context, x, base, wide, tall, index)
    x += wide + 2
    index += 1
  }
  for (let x = -24, tree = 0; x < width + 24; x += 34 * unit, tree += 1) {
    const radius = (15 + ((tree * 7) % 9)) * unit
    context.fillStyle = tree % 2 ? '#2f2a58' : '#3a2f5e'
    context.beginPath()
    context.arc(x, base - radius * 0.8, radius, 0, TAU)
    context.fill()
  }
  // Cais do outro lado
  fillGradient(context, -24, base - 6 * unit, width + 48, 24 * unit, [[0, '#b98a92'], [1, '#54406f']])
  context.fillStyle = 'rgba(30,20,60,0.35)'
  for (let x = -24; x < width + 24; x += 30 * unit) context.fillRect(x, base, 1.5 * unit, 18 * unit)
}

/** Prédio de pedra clara com mansarda de zinco. */
function paintBlock(context: Context, x: number, base: number, wide: number, tall: number, seed: number) {
  const tone = ['#a97f92', '#b88c92', '#97708e'][seed % 3]
  fillGradient(context, x, base - tall, wide, tall, [[0, shade(tone, -0.12)], [1, shade(tone, 0.08)]])
  const roof = tall * 0.26
  context.fillStyle = '#434a7c'
  context.beginPath()
  context.moveTo(x - 2, base - tall)
  context.quadraticCurveTo(x + 2, base - tall - roof * 0.8, x + wide * 0.12, base - tall - roof)
  context.lineTo(x + wide * 0.88, base - tall - roof)
  context.quadraticCurveTo(x + wide - 2, base - tall - roof * 0.8, x + wide + 2, base - tall)
  context.fill()
  context.fillStyle = '#9c5a58'
  ;[0.2, 0.68].forEach((at) => context.fillRect(x + wide * at, base - tall - roof * 1.32, wide * 0.1, roof * 0.34))
  const columns = Math.max(3, Math.round(wide / 20))
  const step = wide / columns
  const floor = tall / 4
  for (let row = 0; row < 4; row += 1) {
    context.fillStyle = 'rgba(40,24,70,0.4)'
    context.fillRect(x, base - tall + row * floor + floor * 0.84, wide, 2)
    for (let column = 0; column < columns; column += 1) {
      context.fillStyle = (row * 5 + column * 3 + seed * 7) % 4 ? '#4a3f70' : '#ffcf82'
      context.fillRect(x + column * step + step * 0.28, base - tall + row * floor + floor * 0.22, step * 0.44, floor * 0.6)
    }
  }
  for (let column = 0; column < columns; column += 1) {
    context.fillStyle = (column + seed) % 2 ? '#ffcf82' : '#2f3260'
    context.fillRect(x + column * step + step * 0.32, base - tall - roof * 0.62, step * 0.36, roof * 0.42)
  }
}

function towerSpot({ width, height }: Pick<LivingSceneViewport, 'width' | 'height'>) {
  const portrait = height > width
  const base = height * BANK
  const tall = portrait ? height * 0.5 : height * 0.64
  return { x: width * (portrait ? 0.52 : 0.355), base, tall, top: base - tall }
}

/** Meia largura da torre (em alturas) na altura `t`. */
const towerHalf = (t: number) => 0.013 + 0.185 * Math.exp(-t * 4.2) * (1 - t * 0.4)

function paintTower(context: Context, viewport: LivingSceneViewport) {
  const { x, base, tall } = towerSpot(viewport)
  const at = (t: number) => base - t * tall
  const light = context.createLinearGradient(0, base, 0, base - tall)
  light.addColorStop(0, '#d9823a')
  light.addColorStop(0.2, '#ffcf7a')
  light.addColorStop(0.36, '#e2923f')
  light.addColorStop(0.5, '#ffd489')
  light.addColorStop(1, '#f7b55a')
  const shadow = '#7d4030'
  const outer = (from: number, to: number, side: number, inner: (t: number) => number) => {
    context.beginPath()
    for (let step = 0; step <= 20; step += 1) {
      const t = lerp(from, to, step / 20)
      context.lineTo(x + side * towerHalf(t) * tall, at(t))
    }
    for (let step = 20; step >= 0; step -= 1) {
      const t = lerp(from, to, step / 20)
      context.lineTo(x + side * inner(t) * tall, at(t))
    }
    context.closePath()
  }
  const lattice = (from: number, to: number, side: number, inner: (t: number) => number, rows: number) => {
    outer(from, to, side, inner)
    context.fillStyle = shadow
    context.fill()
    context.strokeStyle = light
    context.lineWidth = Math.max(1.1, tall * 0.0042)
    context.stroke()
    context.lineWidth = Math.max(0.7, tall * 0.0025)
    context.beginPath()
    for (let row = 0; row < rows; row += 1) {
      const low = lerp(from, to, row / rows)
      const high = lerp(from, to, (row + 1) / rows)
      const a = [x + side * towerHalf(low) * tall, x + side * inner(low) * tall]
      const b = [x + side * towerHalf(high) * tall, x + side * inner(high) * tall]
      context.moveTo(a[0], at(low))
      context.lineTo(b[1], at(high))
      context.moveTo(a[1], at(low))
      context.lineTo(b[0], at(high))
      context.moveTo(b[0], at(high))
      context.lineTo(b[1], at(high))
    }
    context.stroke()
  }
  ;[-1, 1].forEach((side) => {
    lattice(0, 0.175, side, (t) => towerHalf(t) * 0.56, 5)
    lattice(0.19, 0.35, side, (t) => towerHalf(t) * 0.42, 6)
    lattice(0.365, 0.9, side, () => 0, 24)
  })
  // Arco entre os pés
  context.strokeStyle = light
  context.lineWidth = tall * 0.013
  context.beginPath()
  context.ellipse(x, at(0.045), towerHalf(0.05) * tall * 0.66, tall * 0.1, 0, Math.PI, TAU)
  context.stroke()
  const deck = (t: number, grow: number, thick: number) => {
    const half = towerHalf(t) * tall * grow
    context.fillStyle = shadow
    context.fillRect(x - half, at(t) - thick * tall, half * 2, thick * tall * 1.6)
    context.fillStyle = '#ffe0a0'
    context.fillRect(x - half * 1.06, at(t) - thick * tall, half * 2.12, thick * tall * 0.4)
    for (let step = 0; step < 14; step += 1) context.fillRect(x - half + (step + 0.3) * (half / 7), at(t) - thick * tall * 0.3, half * 0.05, thick * tall * 0.75)
  }
  deck(0.18, 1.12, 0.018)
  deck(0.355, 1.22, 0.014)
  deck(0.9, 1.9, 0.012)
  context.fillStyle = '#f7c06a'
  context.beginPath()
  context.moveTo(x - tall * 0.012, at(0.912))
  context.quadraticCurveTo(x - tall * 0.012, at(0.945), x, at(0.95))
  context.quadraticCurveTo(x + tall * 0.012, at(0.945), x + tall * 0.012, at(0.912))
  context.fill()
  context.fillRect(x - tall * 0.0025, at(1), tall * 0.005, tall * 0.055)
  context.fillStyle = '#8f6f80'
  ;[-1, 1].forEach((side) => context.fillRect(x + side * towerHalf(0) * tall * 0.78 - tall * 0.055, base - tall * 0.012, tall * 0.11, tall * 0.02))
}

function drawBeams(context: Context, x: number, y: number, reach: number, time: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  const gradient = context.createRadialGradient(x, y, 0, x, y, reach)
  gradient.addColorStop(0, 'rgba(255,240,200,0.5)')
  gradient.addColorStop(0.45, 'rgba(255,230,190,0.13)')
  gradient.addColorStop(1, 'rgba(255,230,190,0)')
  context.fillStyle = gradient
  // O facho gira em volta da torre: some e alarga quando aponta para nós
  ;[0, Math.PI].forEach((offset) => {
    const turn = time * 0.32 + offset
    const side = Math.cos(turn)
    const angle = 0.1 + Math.sin(turn) * 0.12
    const open = 0.05 + (1 - Math.abs(side)) * 0.08
    context.globalAlpha = Math.abs(side) ** 0.7
    context.beginPath()
    context.moveTo(x, y)
    ;[-open, open].forEach((edge) => context.lineTo(x + Math.sign(side) * Math.cos(angle + edge) * reach, y + Math.sin(angle + edge) * reach))
    context.fill()
  })
  context.restore()
}

/* ── Balões e rio ─────────────────────────────────────────────────────────── */

function paintBalloon(context: Context, [first, second]: readonly string[]) {
  const outline = (squeeze: number) => {
    context.beginPath()
    context.moveTo(0, -88)
    context.bezierCurveTo(62 * squeeze, -88, 74 * squeeze, -22, 15 * squeeze, 36)
    context.lineTo(-15 * squeeze, 36)
    context.bezierCurveTo(-74 * squeeze, -22, -62 * squeeze, -88, 0, -88)
  }
  ;[1, 0.72, 0.42, 0.14].forEach((squeeze, index) => {
    outline(squeeze)
    context.fillStyle = index % 2 ? second : first
    context.fill()
  })
  outline(1)
  context.save()
  context.clip()
  const volume = context.createLinearGradient(-60, 0, 60, 0)
  volume.addColorStop(0, 'rgba(255,240,210,0.3)')
  volume.addColorStop(0.4, 'rgba(255,240,210,0)')
  volume.addColorStop(1, 'rgba(20,14,70,0.5)')
  context.fillStyle = volume
  context.fillRect(-70, -90, 140, 130)
  context.restore()
  context.fillStyle = shade(first, -0.3)
  context.fillRect(-15, 34, 30, 5)
  context.strokeStyle = '#e8c9a0'
  context.lineWidth = 1.3
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * 13, 38)
    context.lineTo(side * 10, 64)
  })
  context.stroke()
  ;[-4, 4].forEach((at, index) => {
    context.fillStyle = index ? '#ffd9b0' : '#8a5836'
    context.beginPath()
    context.arc(at, 58, 3.6, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#8a5630'
  drawRoundedRect(context, -12, 62, 24, 19, 4)
  context.fill()
  context.fillStyle = '#b87a45'
  context.fillRect(-12, 62, 24, 4)
}

function drawBalloon(context: Context, { width, height }: LivingSceneViewport, balloon: { x: number; y: number; size: number; speed: number; phase: number; sprite: ReturnType<typeof createSprite> }, time: number, joy: number, scale: number) {
  const size = balloon.size * scale * 1.15
  const x = (wrap(balloon.x + time * balloon.speed + 0.14, 1.28) - 0.14) * width
  const y = balloon.y * height + Math.sin(time * 0.45 + balloon.phase) * 16 * scale - joy * 26 * scale
  const burn = smoothstep(Math.sin(time * 0.9 + balloon.phase) * 1.4 - 0.2) * 0.75 + joy * 0.4
  balloon.sprite(context, x, y, size, Math.sin(time * 0.5 + balloon.phase) * 0.035)
  drawGlow(context, x, y - 14 * size, 78 * size, '#ffa64d', burn * 0.5)
  drawGlow(context, x, y + 42 * size, 24 * size, '#ffe08a', burn)
}

function paintBoat(context: Context) {
  context.fillStyle = '#fff4df'
  context.beginPath()
  context.moveTo(-206, 14)
  context.lineTo(214, 10)
  context.quadraticCurveTo(192, 42, 160, 44)
  context.lineTo(-182, 44)
  context.quadraticCurveTo(-202, 40, -206, 14)
  context.fill()
  context.fillStyle = '#23408f'
  context.beginPath()
  context.moveTo(-203, 26)
  context.lineTo(203, 24)
  context.quadraticCurveTo(186, 42, 160, 44)
  context.lineTo(-182, 44)
  context.quadraticCurveTo(-200, 40, -203, 26)
  context.fill()
  context.fillStyle = RED
  context.fillRect(-203, 23, 408, 3)
  fillGradient(context, -170, -26, 318, 40, [[0, '#ffb95e'], [1, '#fff0c0']])
  context.fillStyle = '#fff4df'
  drawRoundedRect(context, -178, -36, 344, 11, 5)
  context.fill()
  for (let x = -172; x < 150; x += 27) context.fillRect(x, -26, 3.4, 40)
  context.fillRect(150, -26, 5, 38)
  context.strokeStyle = '#fff4df'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(156, -6)
  context.lineTo(206, -4)
  context.moveTo(180, -5)
  context.lineTo(180, 10)
  context.moveTo(204, -4)
  context.lineTo(206, 10)
  context.stroke()
}

function drawBust(context: Context, x: number, y: number, scale: number, index: number) {
  context.fillStyle = ['#7b2f55', '#2f4b8f', '#8a4a2a'][index % 3]
  context.beginPath()
  context.ellipse(x, y + 12 * scale, 10 * scale, 9 * scale, 0, Math.PI, TAU)
  context.fill()
  context.fillStyle = ['#6f4326', '#d9a273', '#a86d43'][index % 3]
  context.beginPath()
  context.arc(x, y - 3 * scale, 6.5 * scale, 0, TAU)
  context.fill()
}

/* ── Cais e café ──────────────────────────────────────────────────────────── */

function paintQuay(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * QUAY
  fillGradient(context, 0, top, width, height - top, [[0, '#6b5180'], [0.1, '#4b3d6c'], [1, '#2a2550']])
  context.fillStyle = '#b08a96'
  context.fillRect(0, top - 3, width, 7)
  const row = (height - top) / 5
  for (let line = 0; line < 5; line += 1) {
    const wide = 40 + line * 14
    for (let x = -(line % 2) * wide * 0.5; x < width; x += wide) {
      context.fillStyle = (Math.round(x / wide) + line) % 3 ? 'rgba(255,200,150,0.06)' : 'rgba(255,200,150,0.14)'
      drawRoundedRect(context, x + 2, top + 8 + line * row, wide - 4, row - 4, 4)
      context.fill()
    }
  }
}

function drawShadow(context: Context, x: number, y: number, radius: number) {
  context.fillStyle = 'rgba(12,8,40,0.4)'
  context.beginPath()
  context.ellipse(x, y, radius, radius * 0.13, 0, 0, TAU)
  context.fill()
}

function drawLamp(context: Context, x: number, y: number, scale: number, time: number) {
  const top = y - 330 * scale
  context.fillStyle = '#1a1c3c'
  context.fillRect(x - 4 * scale, top, 8 * scale, y - top)
  context.fillRect(x - 11 * scale, y - 36 * scale, 22 * scale, 36 * scale)
  context.fillRect(x - 7 * scale, y - 190 * scale, 14 * scale, 5 * scale)
  context.beginPath()
  context.moveTo(x - 20 * scale, top - 36 * scale)
  context.lineTo(x, top - 54 * scale)
  context.lineTo(x + 20 * scale, top - 36 * scale)
  context.fill()
  context.fillStyle = '#ffe9b0'
  context.beginPath()
  context.moveTo(x - 16 * scale, top - 35 * scale)
  context.lineTo(x + 16 * scale, top - 35 * scale)
  context.lineTo(x + 9 * scale, top)
  context.lineTo(x - 9 * scale, top)
  context.fill()
  const warm = 0.62 + Math.sin(time * 1.3) * 0.05
  drawGlow(context, x, top - 18 * scale, 150 * scale, '#ffb35c', warm)
  drawGlow(context, x, y, 120 * scale, '#ffb35c', 0.16)
}

function drawCafe(context: Context, viewport: LivingSceneViewport, flag: ReturnType<typeof createFlag>, time: number, joy: number, scale: number) {
  const { width, height } = viewport
  const portrait = height > width
  const floor = height * 0.96
  const wall = width - (portrait ? 78 : 170) * scale
  const roof = floor - 300 * scale

  // Fachada iluminada na borda direita
  context.fillStyle = '#7a2138'
  context.fillRect(wall, roof, width - wall, floor - roof)
  context.fillStyle = '#ffcb77'
  context.fillRect(wall + 20 * scale, roof + 66 * scale, 122 * scale, 176 * scale)
  context.fillStyle = '#fff0c4'
  context.fillRect(wall + 28 * scale, roof + 74 * scale, 50 * scale, 80 * scale)
  context.fillRect(wall + 86 * scale, roof + 74 * scale, 50 * scale, 80 * scale)
  context.fillStyle = '#4a1428'
  context.fillRect(wall, roof - 12 * scale, width - wall, 18 * scale)
  context.fillRect(wall + 20 * scale, roof + 160 * scale, 122 * scale, 5 * scale)
  drawGlow(context, wall + 80 * scale, floor - 130 * scale, 230 * scale, '#ff9d4d', 0.34)

  // Toldo listrado com a barra ao vento
  const left = wall - 74 * scale
  const stripes = Math.ceil((width - left) / (27 * scale))
  for (let stripe = 0; stripe < stripes; stripe += 1) {
    const from = left + stripe * 27 * scale
    const flap = Math.sin(time * 2 + stripe * 0.6) * 3 * scale
    context.fillStyle = stripe % 2 ? '#fff1dc' : '#d8323f'
    context.beginPath()
    context.moveTo(Math.max(wall, from + 40 * scale), roof + 4 * scale)
    context.lineTo(Math.max(wall, from + 67 * scale), roof + 4 * scale)
    context.lineTo(from + 27 * scale, roof + 66 * scale)
    context.lineTo(from + 27 * scale, roof + 82 * scale + flap)
    context.quadraticCurveTo(from + 13 * scale, roof + 94 * scale + flap, from, roof + 82 * scale + flap)
    context.lineTo(from, roof + 66 * scale)
    context.fill()
  }
  context.strokeStyle = '#e8d2b0'
  context.lineWidth = 5 * scale
  context.beginPath()
  context.moveTo(wall + 8 * scale, roof - 4 * scale)
  context.lineTo(wall - 32 * scale, roof - 132 * scale)
  context.stroke()
  context.save()
  context.translate(wall - 32 * scale, roof - 132 * scale)
  context.rotate(-0.12)
  flag(context, 0, 0, 1.12 * scale, time, 1 + joy * 0.4)
  context.restore()

  const waiter = (at: number, size: number) => {
    // Vai até a mesa, serve com uma reverência e volta
    const loop = wrap(time / 11 + 0.02, 1)
    const go = loop < 0.36 ? smoothstep(loop / 0.36) : loop < 0.56 ? 1 : loop < 0.9 ? 1 - smoothstep((loop - 0.56) / 0.34) : 0
    const moving = (loop > 0.02 && loop < 0.34) || (loop > 0.58 && loop < 0.88)
    const serve = clamp(Math.sin(((loop - 0.36) / 0.2) * Math.PI)) * (loop > 0.36 && loop < 0.56 ? 1 : 0)
    const facing = loop < 0.5 ? 1 : lerp(1, -1, smoothstep((loop - 0.53) / 0.02)) * (loop > 0.94 ? lerp(1, -1, smoothstep((loop - 0.94) / 0.02)) : 1)
    const x = at + go * (portrait ? 66 : 145) * scale
    const step = time * 8.5
    const stride = moving ? 1 : 0
    const spill = joy * Math.sin(time * 9) * 4
    drawShadow(context, x, floor, 46 * scale)
    drawPerson(context, x, floor, size, WAITER, {
      hands: [[-13, -52 + serve * 5], [23 + serve * 3, -72 + serve * 13 - joy * 12]],
      feet: [[-4 + Math.sin(step) * 9 * stride, -Math.max(0, Math.cos(step)) * 5 * stride], [4 - Math.sin(step) * 9 * stride, -Math.max(0, -Math.cos(step)) * 5 * stride]],
      crouch: Math.abs(Math.sin(step)) * 1.2 * stride,
      lean: serve * 0.24 + stride * 0.04,
      look: 0.7,
      blink: wrap(time + 1, 4.1) < 0.14,
      prop(target) {
        const handX = 23 + serve * 3
        const handY = -75 + serve * 13 - joy * 12
        target.fillStyle = '#e4e8f4'
        target.beginPath()
        target.ellipse(handX, handY, 15, 2.6, spill * 0.01, 0, TAU)
        target.fill()
        target.fillStyle = '#2f7d4f'
        target.fillRect(handX - 6, handY - 19, 5, 18)
        target.fillRect(handX - 4.7, handY - 25 - spill * 0.3, 2.4, 7)
        target.fillStyle = '#d8485a'
        ;[4, 10].forEach((glass) => {
          target.beginPath()
          target.arc(handX + glass, handY - 9, 3, 0, Math.PI)
          target.fill()
          target.fillRect(handX + glass - 0.5, handY - 7, 1, 6)
        })
      },
    }, Math.abs(facing) < 0.3 ? 0.3 : facing)
  }

  const table = wall - (portrait ? 20 : 74) * scale
  waiter(table - (portrait ? 175 : 300) * scale, 192 * scale)
  const guests = portrait ? GUESTS.slice(0, 1) : GUESTS
  guests.forEach((guest, index) => {
    const side = index ? 1 : -1
    const x = table + side * 52 * scale
    const toast = smoothstep(Math.sin(time * 0.7) * 2 - 0.7) * (1 - joy) + joy * (0.7 + Math.sin(time * 6) * 0.3)
    context.fillStyle = '#231c40'
    context.fillRect(x - side * 4 * scale - 22 * scale, floor - 52 * scale, 44 * scale, 6 * scale)
    context.fillRect(x + side * 16 * scale, floor - 110 * scale, 5 * scale, 110 * scale)
    context.fillRect(x - side * 20 * scale, floor - 50 * scale, 5 * scale, 50 * scale)
    drawPerson(context, x, floor + 34 * scale, 178 * scale, guest, {
      crouch: 0,
      feet: [[-side * 10 - 4, -19], [-side * 10 + 4, -19]],
      hands: index ? [[-15, -56 - toast * 20], [10, -48]] : [[-10, -48], [15, -56 - toast * 20]],
      look: -side,
      lean: -side * toast * 0.06,
      tilt: Math.sin(time * 1.3 + index * 2) * 0.07,
      sing: Math.max(0, Math.sin(time * 5 + index * 3)) * (Math.sin(time * 0.9 + index * Math.PI) > 0 ? 0.6 : 0),
      blink: wrap(time + index * 1.6, 3.4) < 0.13,
      prop(target) {
        const handX = -side * 15
        const handY = -58 - toast * 20
        target.fillStyle = '#ffe9a8'
        target.beginPath()
        target.moveTo(handX - side * 2 - 3, handY - 10)
        target.lineTo(handX - side * 2 + 3, handY - 10)
        target.lineTo(handX - side * 2, handY)
        target.fill()
      },
    })
  })
  context.fillStyle = '#efe2d2'
  context.beginPath()
  context.ellipse(table, floor - 64 * scale, 46 * scale, 8 * scale, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#231c40'
  context.fillRect(table - 3 * scale, floor - 60 * scale, 6 * scale, 60 * scale)
  context.fillRect(table - 22 * scale, floor - 4 * scale, 44 * scale, 5 * scale)
  context.fillStyle = '#fff4df'
  context.fillRect(table - 4 * scale, floor - 82 * scale, 7 * scale, 16 * scale)
  drawGlow(context, table, floor - 90 * scale, (30 + Math.sin(time * 5) * 3) * scale, '#ffc65c', 0.9)
}

function drawNotes(context: Context, x: number, y: number, time: number, scale: number, joy: number) {
  for (let index = 0; index < 5; index += 1) {
    const t = wrap(time * 0.22 + index / 5, 1)
    const noteX = x + (t * 120 + Math.sin(t * 9 + index) * 16) * scale
    const noteY = y - t * 170 * scale
    context.save()
    context.translate(noteX, noteY)
    context.rotate(Math.sin(time * 2 + index) * 0.22)
    context.scale(scale * (1.05 + joy * 0.4), scale * (1.05 + joy * 0.4))
    context.globalAlpha = Math.sin(t * Math.PI) * 0.95
    context.fillStyle = index % 2 ? '#ffe2a0' : '#ffb3b8'
    context.beginPath()
    context.ellipse(0, 0, 7, 5, -0.35, 0, TAU)
    context.fill()
    context.fillRect(4.6, -25, 2.4, 25)
    context.beginPath()
    context.moveTo(5, -26)
    context.quadraticCurveTo(17, -20, 14, -8)
    context.quadraticCurveTo(13, -17, 5, -18)
    context.fill()
    context.restore()
  }
}

/** Varal de lâmpadas da festa, por cima de tudo. */
function drawLights(context: Context, { width, height }: LivingSceneViewport, time: number, joy: number, scale: number) {
  const spans = width > height ? 3 : 2
  for (let span = 0; span < spans; span += 1) {
    const from = (span / spans) * width
    const reach = width / spans
    const sag = (50 + Math.sin(time * 0.8 + span) * 6) * scale
    const y = (t: number) => height * 0.035 + sag * 4 * t * (1 - t)
    context.strokeStyle = '#151738'
    context.lineWidth = 2.2 * scale
    context.beginPath()
    for (let step = 0; step <= 16; step += 1) context.lineTo(from + (step / 16) * reach, y(step / 16))
    context.stroke()
    for (let bulb = 0; bulb < 9; bulb += 1) {
      const t = (bulb + 0.5) / 9
      const color = ['#8fb4ff', '#fff3d8', '#ff7b70'][bulb % 3]
      const x = from + t * reach + Math.sin(time * 1.4 + bulb) * 2 * scale
      const pulse = 0.55 + Math.sin(time * (1.2 + joy * 4) + bulb * 1.4 + span) * 0.25
      drawGlow(context, x, y(t) + 11 * scale, 32 * scale, color, pulse)
      context.fillStyle = color
      context.beginPath()
      context.ellipse(x, y(t) + 11 * scale, 5.4 * scale, 7.4 * scale, 0, 0, TAU)
      context.fill()
    }
  }
}
