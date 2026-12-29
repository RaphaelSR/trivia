import {
  POSES,
  blendPose,
  createFalling,
  createFireworks,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'
import { drawShadow, drawTumble, hash, plant, span } from './sports-kit'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>
type Skater = { lane: number; pace: number; phase: number; size: number; hat: string; style: FigureStyle }

const LIGHTS = ['#ff5a5a', '#ffd76a', '#5fd38d', '#6fc3ff', '#ff9ad1']
const PUSH: Pose = { lean: 0.42, hip: 0, armL: [-0.95, 0.35], armR: [1.05, 0.4], legL: [0.5, -0.6], legR: [-0.95, -0.12] }
const GLIDE: Pose = { lean: 0.3, hip: 0, armL: [0.9, 0.4], armR: [-0.8, 0.3], legL: [-0.6, -0.7], legR: [0.36, -0.42] }
const SPIN: Pose = { lean: 0, hip: 0, armL: [2.95, 0.05], armR: [-2.95, -0.05], legL: [0.55, -1.5], legR: [0, 0] }
const SPIRAL: Pose = { lean: 1.05, hip: 0, armL: [1.9, 0.1], armR: [-1.2, -0.1], legL: [0.06, -0.08], legR: [-1.75, 0.1] }
const SLIP: Pose = { lean: -0.35, hip: 0, armL: [2.2, 0.4], armR: [-1.9, -0.3], legL: [1.75, 0.05], legR: [1.35, 0.1] }
const SING: Pose = { lean: -0.03, hip: 0, armL: [0.75, 1.25], armR: [0.65, 1.3], legL: [0.05, 0], legR: [-0.05, 0] }

/** Véspera de Natal: vila acesa, trem no viaduto, trenó diante da lua e patinação ao pé da árvore. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const flake = (context: Context) => {
      context.beginPath()
      context.arc(0, 0, 4, 0, TAU)
      context.fill()
    }
    const snow = [
      createFalling({ random, count: 95, speed: [0.035, 0.06], size: [0.22, 0.45], sway: 0.012, wind: 0.008, draw: (context) => { context.fillStyle = 'rgba(214,232,248,0.8)'; context.fillRect(-3.5, -3.5, 7, 7) } }),
      createFalling({ random, count: 80, speed: [0.07, 0.12], size: [0.5, 0.9], sway: 0.02, wind: 0.014, draw: (context) => { context.fillStyle = 'rgba(255,255,255,0.9)'; flake(context) } }),
      createFalling({ random, count: 20, speed: [0.15, 0.22], size: [1.5, 2.6], sway: 0.035, wind: 0.03, draw: (context) => { context.fillStyle = 'rgba(255,255,255,0.42)'; flake(context) } }),
    ]
    const fireworks = createFireworks(random, ['#ffe08a', '#ff6b6b', '#5fd38d', '#ffffff'])
    const sky = createLayer(paintSky, 30)
    const moon = createSprite(600, 600, paintMoon, 1.5)
    const valley = createLayer(paintValley, 30)
    const village = createLayer(paintVillage, 20)
    const ice = createLayer(paintIce)
    const tree = createSprite(520, 640, paintTree)
    const curtain = createSprite(40, 300, (context) => {
      const gradient = context.createLinearGradient(0, -150, 0, 150)
      gradient.addColorStop(0, 'rgba(150,110,255,0)')
      gradient.addColorStop(0.35, 'rgba(120,150,255,0.35)')
      gradient.addColorStop(0.75, 'rgba(80,255,190,0.75)')
      gradient.addColorStop(1, 'rgba(80,255,190,0)')
      context.fillStyle = gradient
      for (let column = 0; column < 20; column += 1) {
        context.globalAlpha = Math.sin(((column + 0.5) / 20) * Math.PI)
        context.fillRect(-20 + column * 2, -150, 2, 300)
      }
    }, 1)
    const stars = Array.from({ length: 60 }, () => ({ x: random(), y: random() * 0.42, size: 0.7 + random() * 1.2, phase: random() * TAU }))
    const bulbs = Array.from({ length: 58 }, (_, index) => {
      const row = 1 - Math.sqrt(random())
      return { row: row * 0.93, side: random() * 2 - 1, color: LIGHTS[index % LIGHTS.length], phase: random() * TAU, rate: 1.1 + random() * 1.5 }
    })
    const skaters: Skater[] = [
      { lane: 0.12, pace: 0.21, phase: 0.6, size: 112, hat: '#5fd38d', style: { skin: '#eabf9c', shirt: '#c8373f', shorts: '#2c3e62', socks: '#2c3e62', shoes: '#f4f8ff', sleeve: 'long' } },
      { lane: 0.45, pace: 0.17, phase: 2.7, size: 132, hat: '#ff6b6b', style: { skin: '#8f5b3a', shirt: '#2f9c74', shorts: '#26304a', socks: '#26304a', shoes: '#f4f8ff', sleeve: 'long' } },
      { lane: 0.85, pace: 0.19, phase: 4.4, size: 152, hat: '#ffd76a', style: { skin: '#f0cba8', hair: '#a8582c', shirt: '#7a59c9', shorts: '#3a2b63', socks: '#3a2b63', shoes: '#f4f8ff', sleeve: 'long' } },
    ]
    const gifts = Array.from({ length: 9 }, (_, index) => ({ delay: index * 0.22 + random() * 0.16, color: LIGHTS[index % 5], ribbon: index % 2 ? '#ffffff' : '#ffd76a', phase: random() * TAU, drift: random() - 0.5 }))

    let time = 0
    let sleigh = 1.4
    let train = 2.5
    let joy = 0
    let slip = 9
    let drop = 99
    let rockets = 0
    let nextRocket = 0
    let viewport: LivingSceneViewport = { width: 1280, height: 720, dpr: 1, density: 1 }
    const sleighTime = () => (viewport.width + 760 * viewportScale(viewport)) / (205 * viewportScale(viewport))
    const trainTime = () => (viewport.width + 1000 * viewportScale(viewport)) / (120 * viewportScale(viewport))

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        joy *= Math.exp(-0.3 * delta)
        slip += delta
        drop += delta
        sleigh += delta
        train += delta
        if (sleigh > sleighTime() + 5) {
          sleigh = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.1, intensity: 0.25 })
        }
        if (train > trainTime() + 2) train = 0
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0) {
          rockets -= 1
          nextRocket = 0.42
          fireworks.launch((0.08 + random() * 0.84) * viewport.width, viewport.height * 0.6, viewport.height * (0.1 + random() * 0.2), 110 + random() * 90)
        }
        fireworks.update(delta)
        snow.forEach((layer) => layer.update(delta))
      },
      react(moment) {
        if (moment === 'card-open') snow[1].gust()
        if (moment === 'wrong') slip = 0
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'game-end' ? 1.7 : 1.1
          drop = 0
          rockets = moment === 'game-end' ? 13 : 3
          nextRocket = 0.5
          if (sleigh > sleighTime()) sleigh = 0
        }
      },
      render(context, view) {
        const { width, height } = view
        const scale = viewportScale(view)
        const drift = Math.sin(time * 0.09)

        sky.draw(context, view, drift * 4)
        stars.forEach((star) => {
          const light = 0.45 + Math.sin(time * 1.3 + star.phase) * 0.4
          context.fillStyle = `rgba(240,248,255,${Math.max(0.05, light)})`
          context.fillRect(star.x * width, star.y * height, star.size * scale * 1.5, star.size * scale * 1.5)
        })
        drawAurora(context, curtain, width, height, time, joy)
        const place = moonOf(width, height)
        moon(context, place.x + drift * 4, place.y, place.radius / 100)
        fireworks.draw(context)
        drawSleigh(context, width, height, scale, sleigh, time)
        valley.draw(context, view, drift * 9)
        drawTrain(context, width, height, scale, train, time)
        snow[0].draw(context, view)
        village.draw(context, view, drift * 14)
        drawSmoke(context, width, height, scale, time)

        ice.draw(context, view)
        const treeX = width * (width < 700 ? 0.63 : 0.7)
        const treeBase = height * 0.815
        const treeSize = Math.min(height * 0.6, width * 0.95) / 600
        drawIceLights(context, width, height, treeX, time, joy)
        drawTreeLights(context, tree, treeX, treeBase, treeSize, bulbs, time, joy)
        drawCarolers(context, width, height, scale, time, joy)
        if (drop < 9) drawGifts(context, width, height, scale, drop, gifts)

        skaters.map((skater, index) => placeSkater(skater, index, width, height, scale, time, index === 1 ? slip : 9))
          .sort((a, b) => a.y - b.y)
          .forEach((place) => drawSkater(context, place, time, joy))

        drawSnowman(context, width * (width < 700 ? 0.13 : 0.105), height * 0.965, 215 * scale, time, joy, slip)
        snow[1].draw(context, view)
        snow[2].draw(context, view)
      },
    }
  },
}

const moonOf = (width: number, height: number) => ({ x: width * 0.27, y: height * 0.235, radius: Math.min(height * 0.13, width * 0.2) })

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.75, [[0, '#06132f'], [0.4, '#123a63'], [0.75, '#2f6c8f'], [1, '#8fb6cc']])
}

/** Lua com raio 100 e halo, centrada na origem. */
function paintMoon(context: Context) {
  drawGlow(context, 0, 0, 300, '#cfe6ff', 0.4)
  const disc = context.createRadialGradient(-30, -30, 0, 0, 0, 100)
  disc.addColorStop(0, '#fffdf2')
  disc.addColorStop(0.8, '#f3ecd2')
  disc.addColorStop(1, '#d8d6cb')
  context.fillStyle = disc
  context.beginPath()
  context.arc(0, 0, 100, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(170,175,180,0.28)'
  ;[[-35, -20, 20], [25, 30, 26], [30, -38, 13], [-20, 45, 14], [60, 0, 10]].forEach(([x, y, radius]) => {
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.fill()
  })
}

function paintPine(context: Context, x: number, ground: number, size: number, tone: string, snowy: number) {
  for (let tier = 0; tier < 4; tier += 1) {
    const half = size * (0.32 - tier * 0.066)
    const base = ground - size * tier * 0.21
    const tip = base - size * 0.38
    context.fillStyle = shade(tone, tier * 0.05)
    context.beginPath()
    context.moveTo(x - half, base)
    context.quadraticCurveTo(x, base + size * 0.045, x + half, base)
    context.lineTo(x, tip)
    context.fill()
    context.fillStyle = `rgba(228,240,250,${snowy})`
    context.beginPath()
    context.moveTo(x, tip)
    context.lineTo(x + half * 0.62, base - size * 0.15)
    context.quadraticCurveTo(x + half * 0.2, base - size * 0.19, x, base - size * 0.11)
    context.quadraticCurveTo(x - half * 0.25, base - size * 0.2, x - half * 0.5, base - size * 0.19)
    context.fill()
  }
}

function paintValley(context: Context, { width, height }: LivingSceneViewport) {
  const unit = viewportScale({ width, height, dpr: 1, density: 1 })
  ;[[0.6, 0.3, 1.2, '#5b8db0', '#e4f1fb'], [0.62, 0.2, 5.1, '#3f6f95', '#c2dcef']].forEach(([base, tall, seed, color, cap]) => {
    context.save()
    ridgePath(context, width + 30, height * Number(base), height * Number(tall), Number(seed), 1.6, -30)
    context.fillStyle = String(color)
    context.fill()
    context.clip()
    fillGradient(context, -30, height * (Number(base) - Number(tall)), width + 60, height * Number(tall) * 0.7, [[0, String(cap)], [0.5, withAlpha(String(cap), 0.6)], [1, withAlpha(String(cap), 0)]])
    context.restore()
  })
  for (let index = 0; index < 46; index += 1) paintPine(context, (index / 45) * (width + 60) - 30, height * 0.625, (46 + hash(index) * 44) * unit, '#1f4b5f', 0.45)
  // Viaduto de pedra.
  const deck = height * 0.578
  const foot = height * 0.7
  const pitch = 92 * unit
  context.fillStyle = '#4b5f7d'
  context.beginPath()
  context.rect(-30, deck, width + 60, foot - deck)
  for (let x = -30; x < width + 40; x += pitch) {
    context.moveTo(x + pitch * 0.14, foot)
    context.lineTo(x + pitch * 0.14, deck + pitch * 0.5)
    context.arc(x + pitch * 0.5, deck + pitch * 0.5, pitch * 0.36, Math.PI, 0)
    context.lineTo(x + pitch * 0.86, foot)
    context.closePath()
  }
  context.fill('evenodd')
  context.fillStyle = '#33455f'
  context.fillRect(-30, deck + 6 * unit, width + 60, 3 * unit)
  context.fillStyle = '#e9f4fc'
  context.fillRect(-30, deck - 4 * unit, width + 60, 6 * unit)
  for (let index = 0; index < 34; index += 1) paintPine(context, hash(index + 60) * width, height * 0.715, (52 + hash(index + 30) * 52) * unit, '#173f4f', 0.65)
}

const chimneysOf = (width: number) => width < 700 ? [0.1, 0.35, 0.93] : [0.07, 0.2, 0.33, 0.47, 0.86, 0.965]

function paintVillage(context: Context, { width, height }: LivingSceneViewport) {
  const unit = viewportScale({ width, height, dpr: 1, density: 1 })
  context.fillStyle = '#cfe2f0'
  context.beginPath()
  context.moveTo(-20, height)
  for (let x = -20; x <= width + 20; x += 20) context.lineTo(x, height * (0.705 + Math.sin((x / width) * 7) * 0.012))
  context.lineTo(width + 20, height)
  context.fill()
  // Igreja com torre.
  const church = width * (width < 700 ? 0.5 : 0.405)
  const nave = height * 0.755
  context.fillStyle = '#c9b7a4'
  context.fillRect(church - 24 * unit, nave - 128 * unit, 48 * unit, 128 * unit)
  context.fillStyle = '#ffdf8f'
  context.beginPath()
  context.arc(church, nave - 96 * unit, 12 * unit, 0, TAU)
  context.fill()
  context.fillStyle = '#34486a'
  context.beginPath()
  context.moveTo(church - 31 * unit, nave - 126 * unit)
  context.lineTo(church, nave - 212 * unit)
  context.lineTo(church + 31 * unit, nave - 126 * unit)
  context.fill()
  context.fillStyle = '#f5fbff'
  context.beginPath()
  context.moveTo(church - 31 * unit, nave - 126 * unit)
  context.lineTo(church, nave - 212 * unit)
  context.lineTo(church + 6 * unit, nave - 190 * unit)
  context.lineTo(church - 14 * unit, nave - 126 * unit)
  context.fill()
  chimneysOf(width).forEach((place, index) => paintHouse(context, place * width, height * (0.775 + (index % 2) * 0.012), (118 + (index % 3) * 16) * unit, index))
  for (let index = 0; index < 8; index += 1) paintPine(context, [0.005, 0.135, 0.27, 0.54, 0.585, 0.8, 0.91, 1][index] * width, height * 0.79, (92 + hash(index) * 46) * unit, '#12404a', 0.9)
  // Postes de luz.
  ;(width < 700 ? [0.24, 0.84] : [0.265, 0.53, 0.905]).forEach((place) => {
    const x = place * width
    const ground = height * 0.815
    context.strokeStyle = '#1c2a42'
    context.lineWidth = 5 * unit
    context.beginPath()
    context.moveTo(x, ground)
    context.lineTo(x, ground - 98 * unit)
    context.stroke()
    drawGlow(context, x, ground - 108 * unit, 78 * unit, '#ffcf73', 0.75)
    context.fillStyle = '#fff0b8'
    context.fillRect(x - 7 * unit, ground - 118 * unit, 14 * unit, 20 * unit)
    context.fillStyle = '#f5fbff'
    context.beginPath()
    context.ellipse(x, ground - 119 * unit, 12 * unit, 5 * unit, 0, Math.PI, TAU)
    context.fill()
    context.fillStyle = '#c8373f'
    context.beginPath()
    context.ellipse(x - 6 * unit, ground - 84 * unit, 7 * unit, 4 * unit, 0.4, 0, TAU)
    context.ellipse(x + 6 * unit, ground - 84 * unit, 7 * unit, 4 * unit, -0.4, 0, TAU)
    context.fill()
  })
}

function paintHouse(context: Context, x: number, ground: number, size: number, index: number) {
  const wall = ['#b85c4a', '#d9a35f', '#7a8fb5', '#c77f6a', '#8a6fa8', '#cf9a57'][index % 6]
  const half = size / 2
  const tall = size * 0.52
  fillGradient(context, x - half, ground - tall, size, tall, [[0, shade(wall, -0.12)], [1, wall]])
  context.fillStyle = shade(wall, -0.35)
  context.beginPath()
  context.moveTo(x - half, ground - tall)
  context.lineTo(x, ground - tall - size * 0.4)
  context.lineTo(x + half, ground - tall)
  context.fill()
  context.fillStyle = '#6d4048'
  context.fillRect(x + half * 0.42, ground - tall - size * 0.44, size * 0.13, size * 0.32)
  context.fillStyle = '#f5fbff'
  context.fillRect(x + half * 0.38, ground - tall - size * 0.47, size * 0.17, size * 0.05)
  // Telhado carregado de neve, com pingentes de gelo.
  context.beginPath()
  context.moveTo(x - half * 1.2, ground - tall + size * 0.05)
  context.lineTo(x, ground - tall - size * 0.5)
  context.lineTo(x + half * 1.2, ground - tall + size * 0.05)
  context.quadraticCurveTo(x + half * 1.08, ground - tall + size * 0.12, x + half * 0.98, ground - tall + size * 0.01)
  context.lineTo(x, ground - tall - size * 0.34)
  context.lineTo(x - half * 0.98, ground - tall + size * 0.01)
  context.quadraticCurveTo(x - half * 1.08, ground - tall + size * 0.12, x - half * 1.2, ground - tall + size * 0.05)
  context.fill()
  for (let bulb = 0; bulb < 14; bulb += 1) {
    const u = bulb / 13
    const side = u < 0.5 ? -1 : 1
    const reach = Math.abs(u - 0.5) * 2
    context.fillStyle = LIGHTS[bulb % 5]
    context.beginPath()
    context.arc(x + side * reach * half * 0.94, ground - tall - size * 0.31 * (1 - reach) + size * 0.035, size * 0.022, 0, TAU)
    context.fill()
  }
  const window = (dx: number, dy: number, wide: number, high: number) => {
    drawGlow(context, x + dx * size, ground - dy * size, size * 0.3, '#ffb84d', 0.55)
    context.fillStyle = '#ffd97a'
    context.fillRect(x + (dx - wide / 2) * size, ground - (dy + high / 2) * size, wide * size, high * size)
    context.fillStyle = shade(wall, -0.5)
    context.fillRect(x + dx * size - size * 0.009, ground - (dy + high / 2) * size, size * 0.018, high * size)
    context.fillRect(x + (dx - wide / 2) * size, ground - dy * size - size * 0.009, wide * size, size * 0.018)
    context.fillStyle = '#f5fbff'
    context.fillRect(x + (dx - wide / 2 - 0.02) * size, ground - (dy - high / 2) * size, (wide + 0.04) * size, size * 0.028)
  }
  window(-0.28, 0.28, 0.19, 0.2)
  window(0.28, 0.28, 0.19, 0.2)
  window(0, 0.6, 0.13, 0.13)
  context.fillStyle = '#4c2c33'
  context.fillRect(x - size * 0.085, ground - size * 0.31, size * 0.17, size * 0.31)
  context.strokeStyle = '#3d9c63'
  context.lineWidth = size * 0.03
  context.beginPath()
  context.arc(x, ground - size * 0.2, size * 0.045, 0, TAU)
  context.stroke()
}

function paintIce(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * 0.795
  context.fillStyle = '#edf6fd'
  context.beginPath()
  context.moveTo(0, height)
  for (let x = 0; x <= width + 16; x += 16) context.lineTo(x, top - 6 + Math.sin((x / width) * 11) * 5)
  context.lineTo(width, height)
  context.fill()
  const middle = width / 2
  const y = height * 0.935
  context.save()
  context.beginPath()
  context.ellipse(middle, y, width * 0.6, height * 0.107, 0, 0, TAU)
  context.clip()
  fillGradient(context, 0, y - height * 0.11, width, height * 0.2, [[0, '#5f9cc0'], [0.4, '#86bedb'], [1, '#b9deef']])
  context.lineCap = 'round'
  for (let scratch = 0; scratch < 46; scratch += 1) {
    const px = hash(scratch) * width
    const py = lerp(height * 0.84, height, hash(scratch + 50))
    const length = 30 + hash(scratch + 90) * 120
    context.strokeStyle = `rgba(255,255,255,${0.2 + hash(scratch + 7) * 0.35})`
    context.lineWidth = 1.4
    context.beginPath()
    context.moveTo(px, py)
    context.quadraticCurveTo(px + length / 2, py + (hash(scratch + 13) - 0.5) * 22, px + length, py + 3)
    context.stroke()
  }
  context.restore()
  context.strokeStyle = 'rgba(255,255,255,0.9)'
  context.lineWidth = 5
  context.beginPath()
  context.ellipse(middle, y, width * 0.6, height * 0.107, 0, Math.PI, TAU)
  context.stroke()
}

/** Pinheiro em camadas de galhos; a base fica em y = 290 e a ponta em y = -290. */
function paintTree(context: Context) {
  context.fillStyle = '#5b3a2b'
  context.fillRect(-20, 240, 40, 62)
  for (let tier = 0; tier < 8; tier += 1) {
    const u = tier / 7
    const half = lerp(212, 42, u)
    const base = lerp(262, -188, u)
    const tall = lerp(150, 98, u)
    const teeth = 9
    const edge = (side: number) => {
      for (let tooth = 0; tooth <= teeth; tooth += 1) {
        const p = side < 0 ? tooth / teeth : 1 - tooth / teeth
        const x = lerp(-half, half, p)
        const sag = 1 - (p * 2 - 1) ** 2
        context.lineTo(x, base + sag * 20 + (tooth % 2 ? -9 : 9))
      }
    }
    const gradient = context.createLinearGradient(0, base - tall, 0, base + 24)
    gradient.addColorStop(0, '#2f8a5a')
    gradient.addColorStop(1, '#0e4638')
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(0, base - tall)
    context.quadraticCurveTo(-half * 0.34, base - tall * 0.34, -half, base)
    edge(-1)
    context.quadraticCurveTo(half * 0.34, base - tall * 0.34, 0, base - tall)
    context.fill()
    context.fillStyle = 'rgba(240,249,255,0.9)'
    for (let clump = 0; clump < 5; clump += 1) {
      const p = (clump + 0.5) / 5 + (hash(tier * 9 + clump) - 0.5) * 0.1
      const x = lerp(-half, half, p) * 0.9
      const y = base + (1 - (p * 2 - 1) ** 2) * 16 - 4
      context.beginPath()
      context.ellipse(x, y, half * 0.13, 6.5, (p - 0.5) * -0.5, 0, TAU)
      context.fill()
    }
    context.strokeStyle = '#ffd76a'
    context.lineWidth = 4.5
    context.beginPath()
    context.moveTo(-half * 0.72, base - tall * 0.16)
    context.quadraticCurveTo(half * 0.08, base + 16, half * 0.62, base - tall * 0.26)
    context.stroke()
  }
  for (let bauble = 0; bauble < 34; bauble += 1) {
    const row = 1 - Math.sqrt(hash(bauble + 3))
    const y = 250 - row * 470
    const x = (hash(bauble + 41) * 2 - 1) * lerp(168, 14, row)
    const radius = 7 + hash(bauble + 71) * 6
    const color = ['#e0434c', '#ffd76a', '#d9ecff', '#e0434c', '#7a59c9'][bauble % 5]
    context.fillStyle = color
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(0,10,40,0.2)'
    context.beginPath()
    context.arc(x, y, radius, 0.1, 2.4)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.75)'
    context.beginPath()
    context.arc(x - radius * 0.35, y - radius * 0.35, radius * 0.26, 0, TAU)
    context.fill()
  }
}

function drawAurora(context: Context, curtain: Sprite, width: number, height: number, time: number, joy: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  const count = width < 700 ? 12 : 17
  for (let band = 0; band < 2; band += 1) {
    for (let index = 0; index < count; index += 1) {
      const u = index / (count - 1)
      const x = u * width * 1.1 - width * 0.05
      const y = height * (0.2 + band * 0.07 + Math.sin(u * 5 + time * 0.22 + band * 2) * 0.055 + Math.sin(u * 11 - time * 0.31) * 0.02)
      const light = 0.34 + 0.32 * Math.sin(u * 8 - time * 0.5 + band * 1.7) + 0.2 * Math.sin(u * 19 + time * 0.8)
      if (light < 0.04) continue
      curtain(context, x, y, (height / 300) * (0.42 + band * 0.12), Math.sin(u * 5 + time * 0.2) * 0.12, clamp(light * (0.5 + joy * 0.3)), ((width / count) * 2) / (40 * (height / 300) * 0.42))
    }
  }
  context.restore()
}

function drawReindeer(context: Context, x: number, y: number, size: number, beat: number, color: string) {
  context.save()
  context.translate(x, y + Math.sin(beat) * size * 0.05)
  context.rotate(-0.1 + Math.cos(beat) * 0.07)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const leg = (dx: number, offset: number, front: boolean, tone: string) => {
    const swing = Math.sin(beat + offset)
    const hip = swing * 0.95
    const knee = front ? -Math.max(0, Math.cos(beat + offset)) * 1.4 : -0.3 - Math.max(0, Math.cos(beat + offset)) * 0.9
    const midX = dx * size + Math.sin(hip) * size * 0.2
    const midY = size * 0.08 + Math.cos(hip) * size * 0.2
    context.strokeStyle = tone
    context.lineWidth = size * 0.055
    context.beginPath()
    context.moveTo(dx * size, size * 0.06)
    context.lineTo(midX, midY)
    context.lineTo(midX + Math.sin(hip + knee) * size * 0.22, midY + Math.cos(hip + knee) * size * 0.22)
    context.stroke()
  }
  leg(-0.26, 0.4, false, shade(color, -0.3))
  leg(0.22, 2.9, true, shade(color, -0.3))
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-size * 0.36, -size * 0.08)
  context.quadraticCurveTo(-size * 0.05, -size * 0.17, size * 0.2, -size * 0.13)
  context.quadraticCurveTo(size * 0.33, -size * 0.2, size * 0.4, -size * 0.4)
  context.lineTo(size * 0.52, -size * 0.36)
  context.quadraticCurveTo(size * 0.48, -size * 0.06, size * 0.28, size * 0.1)
  context.quadraticCurveTo(-size * 0.08, size * 0.12, -size * 0.32, size * 0.11)
  context.quadraticCurveTo(-size * 0.41, size * 0.02, -size * 0.36, -size * 0.08)
  context.fill()
  context.beginPath()
  context.ellipse(size * 0.53, -size * 0.4, size * 0.135, size * 0.068, 0.3, 0, TAU)
  context.fill()
  context.beginPath()
  context.ellipse(size * 0.4, -size * 0.47, size * 0.08, size * 0.028, -2.6, 0, TAU)
  context.fill()
  context.fillStyle = '#fff4e2'
  context.beginPath()
  context.arc(-size * 0.38, -size * 0.07, size * 0.055, 0, TAU)
  context.fill()
  context.strokeStyle = '#f0c98f'
  context.lineWidth = size * 0.032
  context.beginPath()
  ;[0, 0.07].forEach((dx) => {
    context.moveTo((0.45 + dx) * size, -size * 0.46)
    context.quadraticCurveTo((0.34 + dx) * size, -size * 0.6, (0.42 + dx) * size, -size * 0.8)
    context.moveTo((0.39 + dx) * size, -size * 0.6)
    context.lineTo((0.29 + dx) * size, -size * 0.7)
    context.moveTo((0.385 + dx) * size, -size * 0.68)
    context.lineTo((0.49 + dx) * size, -size * 0.74)
  })
  context.stroke()
  context.strokeStyle = '#e0434c'
  context.lineWidth = size * 0.045
  context.beginPath()
  context.moveTo(size * 0.26, -size * 0.18)
  context.lineTo(size * 0.36, size * 0.02)
  context.stroke()
  leg(-0.3, 0, false, color)
  leg(0.26, 2.4, true, color)
  context.restore()
}

/** Trenó puxado por quatro renas, passando em arco diante da lua. */
function drawSleigh(context: Context, width: number, height: number, scale: number, clock: number, time: number) {
  const pace = 205 * scale
  const size = 78 * scale
  const head = clock * pace - 40 * scale
  if (head - 760 * scale > width) return
  const moon = moonOf(width, height)
  const path = (x: number) => moon.y + ((x - moon.x) / width) ** 2 * height * 0.16 + Math.sin(x * 0.006 / scale + 1) * 7 * scale
  const slope = (x: number) => Math.atan2(path(x + 4) - path(x - 4), 8)
  const sleighX = head - size * 5.1
  for (let mote = 0; mote < 44; mote += 1) {
    const age = mote / 44
    const x = sleighX - size * 0.6 - age * size * 5
    const twinkle = 0.5 + Math.sin(time * 5 + mote * 2.1) * 0.5
    context.fillStyle = withAlpha(mote % 3 ? '#ffe9a8' : '#ffffff', (1 - age) * twinkle * 0.95)
    context.beginPath()
    context.arc(x, path(x) + size * 0.2 + (hash(mote) - 0.4) * size * (0.4 + age * 1.3), (2.6 - age * 1.3) * scale, 0, TAU)
    context.fill()
  }
  context.strokeStyle = '#e8b45a'
  context.lineWidth = 2 * scale
  context.beginPath()
  context.moveTo(sleighX + size * 0.5, path(sleighX) - size * 0.1)
  for (let rein = 0; rein < 4; rein += 1) {
    const x = head - size * (3.55 - rein * 1.05)
    context.quadraticCurveTo(x - size * 0.4, path(x) + size * 0.08, x + size * 0.2, path(x) - size * 0.08)
  }
  context.stroke()
  for (let index = 0; index < 4; index += 1) {
    const x = head - size * (3.55 - index * 1.05)
    context.save()
    context.translate(x, path(x))
    context.rotate(slope(x))
    drawReindeer(context, 0, 0, size, time * 8.5 - index * 0.75, index % 2 ? '#8a5a38' : '#9c6a42')
    context.restore()
  }
  context.save()
  context.translate(sleighX, path(sleighX) + Math.sin(time * 3) * 2)
  context.rotate(slope(sleighX) - 0.04)
  drawGlow(context, 0, 0, size * 1.5, '#ffd27a', 0.32)
  context.fillStyle = '#8a5a34'
  context.beginPath()
  context.ellipse(-size * 0.42, -size * 0.46, size * 0.36, size * 0.36, -0.2, 0, TAU)
  context.fill()
  ;[['#5fd38d', -0.62, -0.78], ['#ffd76a', -0.32, -0.86], ['#6fc3ff', -0.46, -0.98]].forEach(([color, dx, dy]) => {
    context.fillStyle = String(color)
    context.fillRect(Number(dx) * size, Number(dy) * size, size * 0.22, size * 0.2)
  })
  // Condutor de casaco vermelho.
  context.fillStyle = '#d1323c'
  context.beginPath()
  context.ellipse(size * 0.18, -size * 0.38, size * 0.24, size * 0.34, 0.1, 0, TAU)
  context.fill()
  context.fillStyle = '#f0c4a0'
  context.beginPath()
  context.arc(size * 0.24, -size * 0.77, size * 0.14, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(size * 0.27, -size * 0.65, size * 0.16, size * 0.16, 0, -0.2, Math.PI + 0.2)
  context.fill()
  context.fillStyle = '#d1323c'
  context.beginPath()
  context.moveTo(size * 0.09, -size * 0.83)
  context.quadraticCurveTo(size * 0.14, -size * 1.14, -size * 0.2, -size * (1 + Math.sin(time * 7) * 0.05))
  context.quadraticCurveTo(size * 0.3, -size * 1.22, size * 0.4, -size * 0.85)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(-size * 0.2, -size * (1 + Math.sin(time * 7) * 0.05), size * 0.065, 0, TAU)
  context.fill()
  context.fillRect(size * 0.07, -size * 0.88, size * 0.35, size * 0.08)
  context.strokeStyle = '#d1323c'
  context.lineCap = 'round'
  context.lineWidth = size * 0.13
  context.beginPath()
  context.moveTo(size * 0.24, -size * 0.5)
  context.lineTo(size * 0.52, -size * (0.3 + Math.sin(time * 4) * 0.05))
  context.stroke()
  context.fillStyle = '#a81f35'
  context.beginPath()
  context.moveTo(-size * 0.86, -size * 0.52)
  context.quadraticCurveTo(-size * 0.76, size * 0.16, -size * 0.3, size * 0.17)
  context.lineTo(size * 0.44, size * 0.17)
  context.quadraticCurveTo(size * 0.76, size * 0.08, size * 0.68, -size * 0.32)
  context.quadraticCurveTo(size * 0.46, -size * 0.1, size * 0.2, -size * 0.12)
  context.quadraticCurveTo(-size * 0.5, -size * 0.06, -size * 0.86, -size * 0.52)
  context.fill()
  context.strokeStyle = '#ffd76a'
  context.lineWidth = size * 0.045
  context.stroke()
  context.beginPath()
  context.moveTo(-size * 0.8, size * 0.34)
  context.lineTo(size * 0.66, size * 0.34)
  context.quadraticCurveTo(size * 0.96, size * 0.32, size * 0.88, size * 0.08)
  context.moveTo(-size * 0.4, size * 0.17)
  context.lineTo(-size * 0.44, size * 0.34)
  context.moveTo(size * 0.32, size * 0.17)
  context.lineTo(size * 0.36, size * 0.34)
  context.stroke()
  context.restore()
}

/** Maria-fumaça e vagões acesos atravessando o viaduto. */
function drawTrain(context: Context, width: number, height: number, scale: number, clock: number, time: number) {
  const pace = 120 * scale
  const rail = height * 0.573
  const front = width + 60 * scale - clock * pace
  const unit = 1.12 * scale
  if (front + 800 * scale < 0) return
  for (let puff = 0; puff < 22; puff += 1) {
    const age = (puff + ((time * 3) % 1)) / 22
    const x = front + 34 * unit + age * 300 * scale
    const y = rail - 76 * unit - age ** 0.7 * 92 * scale - Math.sin(puff * 2.1) * 5 * scale
    context.fillStyle = `rgba(226,238,248,${0.52 * (1 - age) * Math.min(1, age * 14)})`
    context.beginPath()
    context.arc(x, y, (7 + age * 27) * scale, 0, TAU)
    context.fill()
  }
  const wheel = (x: number, radius: number) => {
    context.fillStyle = '#1a1f33'
    context.beginPath()
    context.arc(x, rail - radius, radius, 0, TAU)
    context.fill()
    context.strokeStyle = '#e0a94e'
    context.lineWidth = 1.8 * unit
    context.beginPath()
    for (let spoke = 0; spoke < 3; spoke += 1) {
      const angle = -(clock * pace) / radius + (spoke * Math.PI) / 3
      context.moveTo(x - Math.cos(angle) * radius * 0.8, rail - radius - Math.sin(angle) * radius * 0.8)
      context.lineTo(x + Math.cos(angle) * radius * 0.8, rail - radius + Math.sin(angle) * radius * 0.8)
    }
    context.stroke()
  }
  for (let car = 0; car < 5; car += 1) {
    const x = front + (178 + car * 112) * unit
    const bob = Math.sin(time * 7 + car * 1.4) * 0.8 * unit
    context.fillStyle = car % 2 ? '#1f7a56' : '#b52f3c'
    context.fillRect(x, rail - 60 * unit + bob, 102 * unit, 48 * unit)
    context.fillStyle = '#f0c46a'
    context.fillRect(x, rail - 24 * unit + bob, 102 * unit, 3 * unit)
    context.fillStyle = '#f4faff'
    context.beginPath()
    context.ellipse(x + 51 * unit, rail - 59 * unit + bob, 55 * unit, 9 * unit, 0, Math.PI, TAU)
    context.fill()
    context.fillStyle = '#ffe08a'
    for (let window = 0; window < 4; window += 1) context.fillRect(x + (9 + window * 23) * unit, rail - 51 * unit + bob, 16 * unit, 18 * unit)
    drawGlow(context, x + 51 * unit, rail - 40 * unit, 70 * unit, '#ffb84d', 0.4)
    wheel(x + 20 * unit, 9 * unit)
    wheel(x + 82 * unit, 9 * unit)
    context.fillStyle = '#1a1f33'
    context.fillRect(x - 12 * unit, rail - 17 * unit, 14 * unit, 4 * unit)
  }
  const bob = Math.sin(time * 9) * 0.9 * unit
  context.save()
  context.translate(front, bob)
  context.fillStyle = '#24304f'
  context.beginPath()
  context.roundRect(20 * unit, rail - 56 * unit, 84 * unit, 36 * unit, 12 * unit)
  context.fill()
  context.fillRect(28 * unit, rail - 80 * unit, 13 * unit, 28 * unit)
  context.fillRect(23 * unit, rail - 84 * unit, 23 * unit, 8 * unit)
  context.beginPath()
  context.arc(66 * unit, rail - 57 * unit, 10 * unit, Math.PI, TAU)
  context.fill()
  context.fillStyle = '#b52f3c'
  context.fillRect(98 * unit, rail - 78 * unit, 48 * unit, 62 * unit)
  context.fillRect(16 * unit, rail - 23 * unit, 130 * unit, 8 * unit)
  context.fillStyle = '#ffe08a'
  context.fillRect(108 * unit, rail - 69 * unit, 25 * unit, 22 * unit)
  context.fillStyle = '#f4faff'
  context.fillRect(92 * unit, rail - 84 * unit, 60 * unit, 7 * unit)
  context.fillStyle = '#e0a94e'
  context.fillRect(48 * unit, rail - 56 * unit, 4 * unit, 36 * unit)
  context.fillRect(80 * unit, rail - 56 * unit, 4 * unit, 36 * unit)
  context.beginPath()
  context.moveTo(16 * unit, rail - 18 * unit)
  context.lineTo(-2 * unit, rail - 2 * unit)
  context.lineTo(20 * unit, rail - 2 * unit)
  context.fill()
  context.restore()
  ;[40, 68, 96].forEach((x) => wheel(front + x * unit, 14 * unit))
  wheel(front + 130 * unit, 11 * unit)
  const turn = -(clock * pace) / (14 * unit)
  context.strokeStyle = '#f4d9a0'
  context.lineWidth = 3.6 * unit
  context.beginPath()
  context.moveTo(front + 40 * unit + Math.cos(turn) * 7 * unit, rail - 14 * unit + Math.sin(turn) * 7 * unit)
  context.lineTo(front + 96 * unit + Math.cos(turn) * 7 * unit, rail - 14 * unit + Math.sin(turn) * 7 * unit)
  context.stroke()
  drawGlow(context, front + 14 * unit, rail - 42 * unit, 62 * unit, '#fff0b0', 0.95)
  context.fillStyle = 'rgba(255,240,176,0.13)'
  context.beginPath()
  context.moveTo(front + 14 * unit, rail - 44 * unit)
  context.lineTo(front - 190 * unit, rail - 74 * unit)
  context.lineTo(front - 190 * unit, rail + 4 * unit)
  context.fill()
}

function drawSmoke(context: Context, width: number, height: number, scale: number, time: number) {
  chimneysOf(width).forEach((place, index) => {
    const size = (118 + (index % 3) * 16) * scale
    const x = place * width + size * 0.275
    const y = height * (0.775 + (index % 2) * 0.012) - size
    for (let puff = 0; puff < 6; puff += 1) {
      const age = wrap(time * 0.14 + puff / 6 + index * 0.13)
      context.fillStyle = `rgba(218,232,244,${0.34 * Math.sin(age * Math.PI)})`
      context.beginPath()
      context.arc(x + Math.sin(age * 4 + index) * 13 * scale + age * 24 * scale, y - age * 105 * scale, (6 + age * 17) * scale, 0, TAU)
      context.fill()
    }
    drawGlow(context, place * width, height * 0.75, size * (0.62 + Math.sin(time * 2.1 + index * 2) * 0.04), '#ffb04d', 0.24)
  })
}

function drawIceLights(context: Context, width: number, height: number, treeX: number, time: number, joy: number) {
  LIGHTS.forEach((color, index) => {
    context.save()
    context.translate(treeX + (index - 2) * width * 0.034 + Math.sin(time * 0.8 + index) * 5, height * 0.905)
    context.scale(0.3, 1)
    drawGlow(context, 0, 0, height * 0.1, color, 0.42 + Math.sin(time * 1.4 + index * 1.3) * 0.12 + joy * 0.15)
    context.restore()
  })
}

function drawTreeLights(
  context: Context,
  tree: Sprite,
  x: number,
  base: number,
  size: number,
  bulbs: ReadonlyArray<{ row: number; side: number; color: string; phase: number; rate: number }>,
  time: number,
  joy: number,
) {
  const middle = base - 296 * size
  drawGlow(context, x, middle + 40 * size, 420 * size, '#ffc766', 0.26 + joy * 0.24)
  drawShadow(context, x, base + 4 * size, 190 * size, 0.2)
  tree(context, x, middle, size)
  // Presentes ao pé da árvore.
  ;[[-150, 58, '#e0434c', '#ffd76a'], [-84, 44, '#6fc3ff', '#ffffff'], [62, 52, '#ffd76a', '#e0434c'], [122, 66, '#7a59c9', '#ffd76a'], [184, 40, '#5fd38d', '#ffffff']].forEach(([dx, wide, color, ribbon]) => {
    drawGift(context, x + Number(dx) * size, base + 12 * size, Number(wide) * size, String(color), String(ribbon))
  })
  bulbs.forEach((bulb) => {
    const px = x + bulb.side * lerp(186, 16, bulb.row) * size
    const py = middle + (258 - bulb.row * 500 + (1 - bulb.side ** 2) * 10) * size
    const light = 0.55 + 0.45 * Math.sin(time * bulb.rate + bulb.phase)
    const power = clamp(light + joy * 0.5)
    drawGlow(context, px, py, (15 + power * 15 + joy * 9) * size, bulb.color, power)
    context.fillStyle = `rgba(255,255,255,${0.25 + power * 0.7})`
    context.beginPath()
    context.arc(px, py, 3.1 * size, 0, TAU)
    context.fill()
  })
  const topY = middle - 298 * size
  const beat = 1 + Math.sin(time * 1.8) * 0.06 + joy * 0.35
  drawGlow(context, x, topY, 125 * size * beat, '#ffe08a', 0.9)
  context.save()
  context.translate(x, topY)
  context.rotate(Math.sin(time * 0.9) * 0.06)
  context.fillStyle = 'rgba(255,240,180,0.4)'
  for (let ray = 0; ray < 8; ray += 1) {
    context.rotate(TAU / 8)
    context.beginPath()
    context.moveTo(-3.5 * size, 0)
    context.lineTo(0, -92 * size * beat * (ray % 2 ? 0.62 : 1))
    context.lineTo(3.5 * size, 0)
    context.fill()
  }
  context.fillStyle = '#fff3bf'
  context.beginPath()
  for (let point = 0; point < 10; point += 1) {
    const angle = (point / 10) * TAU - Math.PI / 2
    const radius = (point % 2 ? 15 : 35) * size
    context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  context.fill()
  context.restore()
}

function drawGift(context: Context, x: number, ground: number, wide: number, color: string, ribbon: string) {
  const tall = wide * 0.8
  context.fillStyle = color
  context.fillRect(x - wide / 2, ground - tall, wide, tall)
  context.fillStyle = 'rgba(0,10,40,0.18)'
  context.fillRect(x + wide * 0.22, ground - tall, wide * 0.28, tall)
  context.fillStyle = ribbon
  context.fillRect(x - wide * 0.08, ground - tall, wide * 0.16, tall)
  context.fillRect(x - wide * 0.54, ground - tall, wide * 1.08, tall * 0.16)
  context.beginPath()
  context.ellipse(x - wide * 0.14, ground - tall * 1.08, wide * 0.16, wide * 0.08, 0.5, 0, TAU)
  context.ellipse(x + wide * 0.14, ground - tall * 1.08, wide * 0.16, wide * 0.08, -0.5, 0, TAU)
  context.fill()
}

/** Presentes descem de paraquedas quando alguém acerta. */
function drawGifts(context: Context, width: number, height: number, scale: number, clock: number, gifts: ReadonlyArray<{ delay: number; color: string; ribbon: string; phase: number; drift: number }>) {
  gifts.forEach((gift, index) => {
    const life = clock - gift.delay
    if (life <= 0) return
    const fall = life / 4.4
    const alpha = 1 - span(life, 6.3, 7)
    if (alpha <= 0) return
    const ground = height * (0.86 + (index % 3) * 0.045)
    const x = ((index + 0.5) / gifts.length + gift.drift * 0.05) * width + Math.sin(life * 1.6 + gift.phase) * 18 * scale * (1 - clamp(fall))
    const y = Math.min(ground, lerp(-90 * scale, ground, fall))
    const open = 1 - smoothstep(span(fall, 1, 1.12))
    context.save()
    context.globalAlpha *= alpha
    context.translate(x, y)
    if (fall < 1) context.rotate(Math.sin(life * 1.6 + gift.phase + 0.8) * 0.16)
    if (open > 0) {
      context.strokeStyle = 'rgba(255,255,255,0.8)'
      context.lineWidth = 1.3
      context.beginPath()
      ;[-36, -12, 12, 36].forEach((dx) => {
        context.moveTo(0, -36 * scale)
        context.lineTo(dx * scale, -78 * scale * open)
      })
      context.stroke()
      ;[-1, 0, 1].forEach((panel) => {
        context.fillStyle = panel ? gift.color : '#ffffff'
        context.beginPath()
        context.moveTo((panel * 25 - 13) * scale, -76 * scale * open)
        context.quadraticCurveTo(panel * 15 * scale, -132 * scale * open, (panel * 25 + 13) * scale, -76 * scale * open)
        context.fill()
      })
    }
    drawGift(context, 0, 0, 40 * scale, gift.color, gift.ribbon)
    context.restore()
  })
}

function drawCarolers(context: Context, width: number, height: number, scale: number, time: number, joy: number) {
  const coats = ['#c8373f', '#2f7f9c', '#d99a3a', '#3f8f5f']
  const count = width < 700 ? 2 : 4
  for (let index = 0; index < count; index += 1) {
    const x = width * (width < 700 ? 0.2 : 0.345) + index * 46 * scale
    const y = height * 0.835 + (index % 2) * 5 * scale
    const size = (100 - (index === 2 ? 26 : 0)) * scale
    const sway = Math.sin(time * 1.6 + index * 0.4)
    const hop = Math.max(0, Math.sin(time * 6 + index)) * joy * 7 * scale
    const pose = blendPose({ ...SING, lean: sway * 0.06 }, POSES.cheer, clamp(joy * 1.3 - 0.35))
    drawShadow(context, x, y + 1, size * 0.22, 0.2)
    drawFigure(context, x, y - hop, size, pose, { skin: ['#eabf9c', '#8f5b3a', '#f0cba8', '#a86d43'][index], shirt: coats[index], shorts: shade(coats[index], -0.35), socks: '#2a2c3e', shoes: '#20222f', sleeve: 'long' }, index < 2 ? 1 : -1)
    drawBeanie(context, x + Math.sin(pose.lean) * size * 0.4 * (index < 2 ? 1 : -1), y - hop - size * 0.93, size, coats[(index + 1) % 4])
    if (joy < 0.5) {
      const note = wrap(time * 0.32 + index * 0.27)
      const nx = x + Math.sin(note * 5 + index) * 11 * scale
      const ny = y - size - note * 60 * scale
      context.fillStyle = `rgba(255,232,170,${Math.sin(note * Math.PI) * 0.9})`
      context.strokeStyle = context.fillStyle
      context.lineWidth = 2 * scale
      context.beginPath()
      context.ellipse(nx, ny, 5 * scale, 3.6 * scale, -0.4, 0, TAU)
      context.fill()
      context.beginPath()
      context.moveTo(nx + 4.4 * scale, ny)
      context.lineTo(nx + 4.4 * scale, ny - 15 * scale)
      context.lineTo(nx + 11 * scale, ny - 11 * scale)
      context.stroke()
    }
  }
}

function drawBeanie(context: Context, x: number, y: number, size: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y + size * 0.025, size * 0.072, Math.PI, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillRect(x - size * 0.078, y + size * 0.012, size * 0.156, size * 0.028)
  context.beginPath()
  context.arc(x, y - size * 0.055, size * 0.026, 0, TAU)
  context.fill()
}

/** Percurso em vaivém no gelo, com piruetas nas pontas e um tombo quando alguém erra. */
function placeSkater(skater: Skater, index: number, width: number, height: number, scale: number, time: number, slip: number) {
  const angle = time * skater.pace * (width < 700 ? 1.3 : 1) + skater.phase
  const reach = width * (width < 700 ? 0.38 : 0.33)
  const x = width * 0.54 + Math.sin(angle) * reach
  const y = height * lerp(0.875, 0.965, skater.lane) + Math.sin(angle * 2) * height * 0.012
  const speed = Math.cos(angle)
  const turning = 1 - smoothstep(span(Math.abs(speed), 0.12, 0.4))
  return { skater, index, x, y, size: skater.size * scale, speed, turning, slip }
}

function drawSkater(context: Context, { skater, index, x, y, size, speed, turning, slip }: ReturnType<typeof placeSkater>, time: number, joy: number) {
  const stride = 0.5 + Math.sin(time * 2.7 + index * 1.9) * 0.5
  const figure = Math.sin(time * 0.33 + index * 2) > 0.5 && index !== 1 ? smoothstep(span(Math.abs(speed), 0.5, 0.75)) : 0
  const spin = Math.max(turning, clamp(joy * 1.6 - 0.5))
  let pose = blendPose(blendPose(PUSH, GLIDE, stride), SPIRAL, figure)
  pose = plant(blendPose(pose, SPIN, spin))
  // Cosseno do giro em torno do próprio eixo: a figura estreita e alarga.
  const twirl = Math.cos(time * 9 + index)
  const facing = lerp(clamp(speed * 6, -1, 1), Math.sign(twirl) * Math.max(0.4, Math.abs(twirl)), spin)
  const fall = slip < 4 ? smoothstep(span(slip, 0, 0.35)) * (1 - smoothstep(span(slip, 2.7, 3.4))) : 0
  const direction = speed < 0 ? -1 : 1

  context.save()
  context.globalAlpha = 0.2
  context.translate(0, y * 2)
  context.scale(1, -1)
  if (fall <= 0) drawFigure(context, x, y, size, pose, skater.style, facing)
  context.restore()
  drawShadow(context, x, y + 2, size * 0.26, 0.2)
  if (fall > 0) {
    const kick = Math.sin(slip * 9) * Math.exp(-slip * 1.2) * 0.25
    const sprawl = blendPose(pose, { ...SLIP, legL: [SLIP.legL[0] + kick, 0.05] }, fall)
    const hipY = lerp(y - size * 0.5, y - size * 0.07, fall)
    drawTumble(context, x, hipY, size, -direction * fall * 0.24, sprawl, skater.style, direction)
    context.save()
    context.translate(x, hipY)
    context.rotate(-direction * fall * 0.24 + sprawl.lean * direction)
    drawBeanie(context, 0, -size * 0.435, size, skater.hat)
    context.restore()
    for (let star = 0; star < 4 && slip > 0.4 && fall > 0.8; star += 1) {
      const angle = slip * 4 + (star / 4) * TAU
      context.fillStyle = '#ffe08a'
      context.beginPath()
      context.arc(x - direction * size * 0.24 + Math.cos(angle) * size * 0.16, y - size * 0.56 + Math.sin(angle) * size * 0.045, size * 0.024, 0, TAU)
      context.fill()
    }
    return
  }
  const neckX = x + Math.sin(pose.lean) * size * 0.31 * facing
  const neckY = y - size * (0.5 - pose.hip) - Math.cos(pose.lean) * size * 0.31
  context.strokeStyle = skater.hat
  context.lineCap = 'round'
  context.lineWidth = size * 0.05
  context.beginPath()
  context.moveTo(neckX, neckY)
  for (let link = 1; link <= 6; link += 1) {
    const u = link / 6
    context.lineTo(neckX - facing * u * size * 0.34, neckY + u * size * 0.06 + Math.sin(time * 8 - u * 5) * size * 0.035 * u)
  }
  context.stroke()
  drawFigure(context, x, y, size, pose, skater.style, facing)
  const headX = x + Math.sin(pose.lean) * size * 0.415 * facing
  const headY = y - size * (0.5 - pose.hip) - Math.cos(pose.lean) * size * 0.415
  context.save()
  context.translate(headX, headY)
  context.rotate(pose.lean * facing)
  drawBeanie(context, 0, -size * 0.02, size, skater.hat)
  context.restore()
  context.strokeStyle = 'rgba(255,255,255,0.65)'
  context.lineWidth = 1.6
  context.beginPath()
  context.moveTo(x - direction * size * 0.15, y + 2)
  context.quadraticCurveTo(x - direction * size * 0.7, y + 4, x - direction * size * (0.7 + Math.abs(speed) * 0.8), y - 1)
  context.stroke()
}

function drawSnowman(context: Context, x: number, ground: number, size: number, time: number, joy: number, slip: number) {
  const sway = Math.sin(time * 1.4) * 0.025 + Math.sin(time * 7) * joy * 0.05
  const no = slip < 2.6 ? Math.sin(slip * 8) * Math.sin(span(slip, 0, 2.6) * Math.PI) * size * 0.035 : 0
  const ball = (y: number, radius: number) => {
    context.fillStyle = '#a9c8de'
    context.beginPath()
    context.arc(0, y, radius, 0, TAU)
    context.fill()
    context.save()
    context.clip()
    context.fillStyle = '#f7fbff'
    context.beginPath()
    context.arc(radius * 0.17, -radius * 0.15 + y, radius * 0.96, 0, TAU)
    context.fill()
    context.restore()
  }
  drawShadow(context, x, ground, size * 0.34, 0.22)
  context.save()
  context.translate(x, ground - Math.max(0, Math.sin(time * 7)) * joy * size * 0.06)
  context.rotate(sway)
  context.strokeStyle = '#5b3a2b'
  context.lineCap = 'round'
  context.lineWidth = size * 0.026
  const wave = 0.75 + Math.sin(time * 4.2) * 0.32 * (0.6 + 0.4 * Math.sin(time * 0.7)) + joy * 0.2
  const arm = (side: number, lift: number) => {
    const fromX = side * size * 0.15
    const fromY = -size * 0.52
    const handX = fromX + side * Math.cos(lift) * size * 0.3
    const handY = fromY - Math.sin(lift) * size * 0.3
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.lineTo(handX, handY)
    ;[-0.5, 0.05, 0.6].forEach((finger) => {
      context.moveTo(handX, handY)
      context.lineTo(handX + side * Math.cos(lift + finger) * size * 0.07, handY - Math.sin(lift + finger) * size * 0.07)
    })
    context.stroke()
  }
  arm(-1, joy > 0.3 ? wave : -0.2 + Math.sin(time) * 0.08)
  ball(-size * 0.22, size * 0.235)
  ball(-size * 0.52, size * 0.175)
  arm(1, wave)
  context.fillStyle = '#26304a'
  ;[-0.58, -0.49, -0.4].forEach((y) => {
    context.beginPath()
    context.arc(size * 0.03, y * size, size * 0.014, 0, TAU)
    context.fill()
  })
  context.translate(no, 0)
  ball(-size * 0.77, size * 0.13)
  context.fillStyle = '#c8373f'
  context.beginPath()
  context.ellipse(0, -size * 0.655, size * 0.125, size * 0.035, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#c8373f'
  context.lineWidth = size * 0.05
  context.beginPath()
  context.moveTo(-size * 0.06, -size * 0.65)
  context.quadraticCurveTo(-size * 0.17, -size * 0.6, -size * (0.2 + Math.sin(time * 3) * 0.02), -size * (0.47 + Math.cos(time * 3) * 0.015))
  context.stroke()
  context.fillStyle = '#26304a'
  const blink = Math.sin(time * 0.9) > 0.985 ? 0.15 : 1
  context.beginPath()
  context.ellipse(-size * 0.025 + no * 0.4, -size * 0.8, size * 0.015, size * 0.019 * blink, 0, 0, TAU)
  context.ellipse(size * 0.06 + no * 0.4, -size * 0.8, size * 0.015, size * 0.019 * blink, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#26304a'
  context.lineWidth = size * 0.011
  context.beginPath()
  if (slip < 2.6) context.arc(size * 0.02, -size * 0.69, size * 0.035, Math.PI + 0.4, TAU - 0.4)
  else context.arc(size * 0.02, -size * 0.745, size * 0.05, 0.3, Math.PI - 0.3)
  context.stroke()
  context.fillStyle = '#ff8c3a'
  context.beginPath()
  context.moveTo(size * 0.01, -size * 0.785)
  context.lineTo(size * 0.17 + no, -size * 0.755)
  context.lineTo(size * 0.012, -size * 0.745)
  context.fill()
  context.translate(0, -joy * Math.max(0, Math.sin(time * 7)) * size * 0.05)
  context.rotate(-0.12)
  context.fillStyle = '#1f2942'
  context.fillRect(-size * 0.055, -size * 1.07, size * 0.18, size * 0.17)
  context.fillRect(-size * 0.115, -size * 0.905, size * 0.3, size * 0.028)
  context.fillStyle = '#5fd38d'
  context.fillRect(-size * 0.055, -size * 0.95, size * 0.18, size * 0.034)
  context.restore()
}
