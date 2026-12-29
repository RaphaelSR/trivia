import {
  blendPose,
  createFireworks,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  shade,
  walkPose,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Building = { x: number; width: number; top: number; seed: number }

const MINT = '#27f4d2'
const PINK = '#ff4fd8'
const VIOLET = '#8a5bff'
const GOLD = '#ffb84d'
const CORAL = '#ff5d73'
const SIGN_COLORS = [PINK, MINT, GOLD, VIOLET, CORAL, '#4fb8ff']

/** Linha da calçada, dos trilhos e centro do sol, em alturas de tela. */
const STREET = 0.8
const TRACK = 0.52
const SUN = { x: 0.6, y: 0.33 }

const fraction = (value: number) => {
  const wave = Math.sin(value * 127.1) * 43758.5
  return wave - Math.floor(wave)
}

/** Rua noir de neon: sol gigante, trem elevado, carpas holográficas, chuva e uma barraca de lámen. */
export const renderer: LivingSceneRenderer = {
  create({ viewport: initial, random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 40)
    const far = createLayer(paintFarSkyline, 40)
    const middle = createLayer(paintMiddleSkyline, 40)
    const shops = createLayer(paintShops, 40)
    const front = createLayer(paintFrontFrame, 40)
    const mirror = createMirror()
    const car = createSprite(120, 50, paintCar)
    const umbrellas = SIGN_COLORS.map((color) => createSprite(130, 70, (context) => paintUmbrella(context, color)))
    const fireworks = createFireworks(random, [MINT, PINK, '#ffffff', GOLD])
    const walkers = Array.from({ length: 9 }, (_, index) => ({
      x: ((index * 4) % 9 + random() * 0.6) / 7 - 0.12,
      direction: index % 2 ? 1 : -1,
      speed: 0.62 + random() * 0.26,
      size: 0.92 + random() * 0.2,
      color: index % SIGN_COLORS.length,
      coat: ['#2b2350', '#3a1f4a', '#1c3350', '#40243a'][index % 4],
      skin: ['#e6b58f', '#b97f56', '#7d4e30'][index % 3],
      phase: random() * TAU,
    }))
    const cars = Array.from({ length: 11 }, (_, index) => ({
      x: random(), lane: index % 4, speed: 0.05 + random() * 0.05, color: SIGN_COLORS[index % SIGN_COLORS.length],
    }))
    const rain = Array.from({ length: 170 }, () => ({ x: random(), y: random() }))
    const ripples = Array.from({ length: 26 }, () => ({ x: random(), y: random(), age: random() * 0.9 }))
    const steam = Array.from({ length: 14 }, (_, index) => ({ age: (index / 14) * 2.8, side: index % 2, drift: random() - 0.5 }))
    const twinkles = Array.from({ length: 90 }, () => ({ building: random(), x: random(), y: random(), phase: random() * TAU }))

    let viewport = initial
    let buildings = middleBuildings(initial)
    let time = 0
    let joy = 0
    let gold = 9
    let outage = 9
    let pulse = 0
    let nextRocket = 0
    let train = -0.1
    let trainWait = 0
    let trainSide = 1

    return {
      resize(next) {
        viewport = next
        buildings = middleBuildings(next)
      },
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta)
        gold += delta
        outage += delta
        pulse *= Math.exp(-1.6 * delta)
        if (trainWait > 0) trainWait -= delta
        else {
          train += delta * 0.21
          if (train > 1) {
            train = 0
            trainWait = 6 + random() * 5
            trainSide *= -1
          } else if (train > 0.02 && train - delta * 0.21 <= 0.02) emitAudioEvent?.({ cue: 'vehicle-pass', x: trainSide > 0 ? 0.1 : 0.9, intensity: 0.3 })
        }
        const pace = (viewportScale(viewport) * 62) / viewport.width
        walkers.forEach((walker) => {
          walker.phase += delta * walker.speed * 5.4
          walker.x = wrap(walker.x + 0.15 + walker.direction * walker.speed * pace * delta, 1.3) - 0.15
        })
        cars.forEach((item) => { item.x = wrap(item.x + item.speed * delta * (joy > 0 ? 1.7 : 1)) })
        rain.forEach((drop, index) => {
          drop.y += (1 + (index % 3) * 0.4) * delta
          drop.x -= 0.09 * delta
          if (drop.y > 1.05) drop.y -= 1.12
          if (drop.x < -0.05) drop.x += 1.1
        })
        ripples.forEach((ripple) => {
          ripple.age += delta
          if (ripple.age > 0.9) {
            ripple.age -= 0.9
            ripple.x = random()
            ripple.y = random()
          }
        })
        steam.forEach((puff) => { puff.age = wrap(puff.age + delta, 2.8) })
        if (joy > 0) {
          nextRocket -= delta
          if (nextRocket <= 0) {
            nextRocket = 0.36
            fireworks.launch((0.08 + random() * 0.84) * viewport.width, viewport.height * 0.6, viewport.height * (0.08 + random() * 0.26), 160 + random() * 90)
          }
        }
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') pulse = 1
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'correct' ? 3.4 : 8
          nextRocket = 0
          gold = 0
          pulse = 1
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.4 })
        }
        if (moment === 'wrong') {
          outage = 0
          emitAudioEvent?.({ cue: 'lamp-flicker', x: 0.4, intensity: 0.4 })
        }
      },
      render(context) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const sway = Math.sin(time * 0.11)
        const street = height * STREET
        const party = smoothstep(joy / 0.8)

        sky.draw(context, viewport, sway * 4)
        drawSun(context, width * SUN.x, height * SUN.y, height * 0.27 * Math.min(1, width / height + 0.25), time)
        far.draw(context, viewport, sway * 9)
        drawCars(context, viewport, car, cars, scale, 0)
        drawKoi(context, viewport, scale * 1.05, wrap(time * 0.036 + 0.62, 1.4) - 0.2, 0.2, 1, MINT, PINK, time, 0.8)
        fireworks.draw(context)

        middle.draw(context, viewport, sway * 16)
        context.save()
        context.translate(sway * 16, 0)
        twinkles.forEach((light, index) => {
          const building = buildings[Math.floor(light.building * buildings.length)]
          const level = smoothstep(Math.sin(time * 0.5 + light.phase) * 2)
          if (level < 0.05) return
          context.fillStyle = withAlpha(index % 3 ? '#ffd58a' : '#7ff3ff', level * 0.85)
          const column = Math.floor(light.x * 6)
          const row = Math.floor(light.y * 12)
          context.fillRect(building.x + building.width * (0.12 + column * 0.135), building.top + (22 + row * 22) * scale, building.width * 0.075, 11 * scale)
        })
        buildings.forEach((building, index) => {
          const delay = outage - 0.35 - fraction(index + 2) * 1.7
          const power = outage > 2.6 ? 1 : 1 - smoothstep(outage / 0.35) + smoothstep(delay * 2.4) * smoothstep(outage / 0.35)
          const wave = party * (0.5 + 0.5 * Math.sin(time * 6 - index * 0.8)) + pulse * 0.6
          const size = Math.min(building.width * 0.42, 60 * scale) * (0.74 + fraction(index * 2.3) * 0.32)
          const y = lerp(building.top + size * 1.25, height * TRACK - 78 * scale - size, fraction(index * 3.7 + 1))
          drawSign(context, building.x + building.width / 2, y, size, index, time, clamp(power) * (0.85 + wave * 0.4))
        })
        context.restore()

        drawCars(context, viewport, car, cars, scale, 1)
        drawKoi(context, viewport, scale * 1.5, 1.2 - wrap(time * 0.044 + 0.5, 1.4), 0.33, -1, PINK, GOLD, time + 7, 0.95)
        if (gold < 5) drawKoi(context, viewport, scale * 2.1, -0.35 + (gold / 5) * 1.75, 0.46 - Math.sin((gold / 5) * Math.PI) * 0.26, 1, GOLD, CORAL, time * 1.5, 1)

        drawRailway(context, viewport, scale, trainWait > 0 ? null : trainSide > 0 ? train : 1 - train, trainSide, time)
        shops.draw(context, viewport)
        drawRamenStall(context, width * 0.3, street, scale * 1.12, time, steam, outage)
        walkers.slice(0, Math.ceil(width / (145 * scale))).forEach((walker) => {
          drawWalker(context, walker.x * width, street + 3 * scale, 132 * scale * walker.size, walker, umbrellas[walker.color], time, party)
        })
        mirror(context, viewport, time)
        drawStreetLight(context, viewport, buildings, scale, time, ripples)

        front.draw(context, viewport, sway * -10)
        drawWires(context, viewport, scale, time)

        const visible = Math.round(rain.length * viewport.density)
        for (let layer = 0; layer < 3; layer += 1) {
          context.strokeStyle = `rgba(200,206,255,${0.13 + layer * 0.09})`
          context.lineWidth = 0.8 + layer * 0.5
          context.beginPath()
          for (let index = layer; index < visible; index += 3) {
            const length = height * (0.028 + layer * 0.02)
            context.moveTo(rain[index].x * width, rain[index].y * height)
            context.lineTo(rain[index].x * width - length * 0.09, rain[index].y * height + length)
          }
          context.stroke()
        }
      },
    }
  },
}

/* ── Céu e prédios ────────────────────────────────────────────────────────── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height, [
    [0, '#0b0a26'],
    [0.24, '#241350'],
    [0.44, '#66217a'],
    [0.6, '#c93b84'],
    [0.72, '#ff8a5c'],
    [1, '#1a1030'],
  ])
  for (let star = 0; star < 90; star += 1) {
    context.fillStyle = `rgba(255,240,255,${0.25 + fraction(star) * 0.6})`
    const size = 0.8 + fraction(star + 40) * 1.6
    context.fillRect(fraction(star + 7) * width, fraction(star + 19) * height * 0.34, size, size)
  }
}

/** Sol listrado: as frestas escorrem e engrossam perto do horizonte. */
function drawSun(context: Context, x: number, y: number, radius: number, time: number) {
  drawGlow(context, x, y, radius * 2.2, PINK, 0.42)
  drawGlow(context, x, y, radius * 1.5, '#ff7a5c', 0.3)
  context.save()
  context.beginPath()
  const bands = 9
  const top = y - radius
  let from = top
  for (let band = 0; band <= bands; band += 1) {
    const at = clamp((band + wrap(time * 0.12)) / bands)
    const center = top + radius * (0.5 + at * 1.5)
    const gap = radius * 0.105 * at
    context.rect(x - radius, from, radius * 2, Math.max(0, center - gap / 2 - from))
    from = center + gap / 2
  }
  context.clip()
  const gradient = context.createLinearGradient(0, y - radius, 0, y + radius)
  gradient.addColorStop(0, '#ffe27a')
  gradient.addColorStop(0.3, '#ffa24a')
  gradient.addColorStop(0.6, '#ff4f86')
  gradient.addColorStop(1, '#d92fae')
  context.fillStyle = gradient
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
  context.restore()
}

function paintFarSkyline(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  let x = -40
  for (let index = 0; x < width + 40; index += 1) {
    const wide = (34 + fraction(index + 3) * 46) * scale
    const tall = height * (0.12 + fraction(index + 11) * 0.24)
    const top = height * 0.68 - tall
    fillGradient(context, x, top, wide + 1, height - top, [[0, '#5a2480'], [0.35, '#8a2f86'], [1, '#b43f86']])
    context.fillStyle = '#5a2480'
    if (index % 3 === 0) context.fillRect(x + wide * 0.46, top - 34 * scale, 2.5 * scale, 34 * scale)
    if (index % 4 === 1) context.fillRect(x + wide * 0.2, top - 12 * scale, wide * 0.6, 13 * scale)
    context.fillStyle = 'rgba(255,205,150,0.5)'
    for (let row = 0; row < tall / (13 * scale); row += 1) {
      for (let column = 0; column < 4; column += 1) {
        if (fraction(index * 31 + row * 7 + column) > 0.6) context.fillRect(x + wide * (0.14 + column * 0.21), top + (8 + row * 13) * scale, wide * 0.1, 4 * scale)
      }
    }
    x += wide
  }
}

function middleBuildings(viewport: LivingSceneViewport): Building[] {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const list: Building[] = []
  let x = -40
  for (let index = 0; x < width + 40; index += 1) {
    const wide = (96 + fraction(index + 5) * 62) * scale
    const middle = Math.abs((x + wide / 2) / width - SUN.x)
    const tall = 0.33 + fraction(index + 21) * 0.17 + Math.min(0.2, middle * 0.46)
    list.push({ x, width: wide, top: height * (STREET - tall), seed: index })
    x += wide + 5 * scale
  }
  return list
}

function paintMiddleSkyline(context: Context, viewport: LivingSceneViewport) {
  const { height } = viewport
  const scale = viewportScale(viewport)
  middleBuildings(viewport).forEach(({ x, width, top, seed }) => {
    const tone = ['#1a1444', '#221650', '#17183f', '#2a1650'][seed % 4]
    fillGradient(context, x, top, width, height - top, [[0, tone], [0.55, shade(tone, 0.06)], [1, '#4a1d5c']])
    context.fillStyle = shade(tone, -0.4)
    context.fillRect(x, top, width * 0.07, height - top)
    context.fillStyle = withAlpha(SIGN_COLORS[(seed + 2) % 6], 0.85)
    context.fillRect(x, top, width, 2.6 * scale)
    context.fillStyle = tone
    if (seed % 3 === 0) {
      context.fillRect(x + width * 0.55, top - 28 * scale, width * 0.26, 28 * scale)
      context.fillRect(x + width * 0.6, top - 34 * scale, width * 0.16, 8 * scale)
    } else if (seed % 3 === 1) {
      context.fillRect(x + width * 0.3, top - 60 * scale, 3 * scale, 60 * scale)
      context.fillRect(x + width * 0.24, top - 40 * scale, 15 * scale, 2 * scale)
    } else {
      context.fillRect(x + width * 0.18, top - 14 * scale, width * 0.64, 15 * scale)
    }
    for (let row = 0; top + (22 + row * 22) * scale < height * STREET; row += 1) {
      for (let column = 0; column < 6; column += 1) {
        const lit = fraction(seed * 57 + row * 13 + column * 3)
        context.fillStyle = lit > 0.8 ? 'rgba(255,205,122,0.8)' : lit > 0.72 ? 'rgba(110,235,255,0.65)' : 'rgba(5,5,25,0.45)'
        context.fillRect(x + width * (0.12 + column * 0.135), top + (22 + row * 22) * scale, width * 0.075, 11 * scale)
      }
    }
  })
}

/* ── Letreiros ────────────────────────────────────────────────────────────── */

/** Desenhos em tubo de neon, num quadro de -1 a 1. */
const SIGNS: Array<(context: Context, time: number) => void> = [
  // Tigela com macarrão e hashis.
  (context, time) => {
    context.moveTo(-0.75, 0)
    context.lineTo(0.75, 0)
    context.quadraticCurveTo(0.65, 0.7, 0, 0.72)
    context.quadraticCurveTo(-0.65, 0.7, -0.75, 0)
    ;[-0.35, 0, 0.35].forEach((x, index) => {
      const lift = Math.sin(time * 3 + index) * 0.08
      context.moveTo(x, -0.14)
      context.bezierCurveTo(x - 0.2 + lift, -0.35, x + 0.2 - lift, -0.5, x + lift, -0.76)
    })
  },
  // Peixe.
  (context, time) => {
    const tail = Math.sin(time * 4) * 0.14
    context.moveTo(0.8, 0)
    context.quadraticCurveTo(0.2, -0.62, -0.42, 0)
    context.quadraticCurveTo(0.2, 0.62, 0.8, 0)
    context.moveTo(-0.42, 0)
    context.lineTo(-0.82, -0.38 + tail)
    context.lineTo(-0.82, 0.38 + tail)
    context.closePath()
    context.moveTo(0.5, -0.1)
    context.arc(0.44, -0.1, 0.06, 0, TAU)
  },
  // Taça com bolhas.
  (context, time) => {
    context.moveTo(-0.62, -0.55)
    context.lineTo(0.62, -0.55)
    context.lineTo(0, 0.12)
    context.closePath()
    context.moveTo(0, 0.12)
    context.lineTo(0, 0.7)
    context.moveTo(-0.34, 0.7)
    context.lineTo(0.34, 0.7)
    for (let bubble = 0; bubble < 3; bubble += 1) {
      const rise = wrap(time * 0.4 + bubble / 3)
      context.moveTo(0.06 + (bubble - 1) * 0.2, -0.6 - rise * 0.35)
      context.arc((bubble - 1) * 0.2, -0.6 - rise * 0.35, 0.06, 0, TAU)
    }
  },
  // Setas em sequência.
  (context, time) => {
    for (let arrow = 0; arrow < 3; arrow += 1) {
      const y = -0.65 + wrap(arrow / 3 + time * 0.28) * 1.3
      const half = 0.5 * Math.sin(((y + 0.65) / 1.3) * Math.PI)
      context.moveTo(-half, y - 0.16)
      context.lineTo(0, y + 0.16)
      context.lineTo(half, y - 0.16)
    }
  },
  // Lua e estrela.
  (context, time) => {
    context.moveTo(0.18, -0.68)
    context.arc(0, 0, 0.7, -1.3, 1.3, true)
    context.quadraticCurveTo(-0.38, 0, 0.18, -0.68)
    const beat = 0.2 + Math.sin(time * 2.4) * 0.05
    for (let point = 0; point <= 10; point += 1) {
      const angle = (point / 10) * TAU - Math.PI / 2
      const radius = point % 2 ? beat * 0.45 : beat
      const x = 0.42 + Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      if (point) context.lineTo(x, y)
      else context.moveTo(x, y)
    }
  },
  // Coração.
  (context, time) => {
    ;[1, 0.55].forEach((share, index) => {
      const size = share * (0.94 + Math.sin(time * 3 - index) * 0.07)
      context.moveTo(0, 0.68 * size)
      context.bezierCurveTo(-1.1 * size, -0.05 * size, -0.62 * size, -0.88 * size, 0, -0.32 * size)
      context.bezierCurveTo(0.62 * size, -0.88 * size, 1.1 * size, -0.05 * size, 0, 0.68 * size)
    })
  },
  // Flor girando.
  (context, time) => {
    for (let petal = 0; petal < 6; petal += 1) {
      const angle = (petal / 6) * TAU + time * 0.5
      context.moveTo(Math.cos(angle) * 0.46 + Math.cos(angle) * 0.3, Math.sin(angle) * 0.46 + Math.sin(angle) * 0.3)
      context.ellipse(Math.cos(angle) * 0.46, Math.sin(angle) * 0.46, 0.3, 0.17, angle, 0, TAU)
    }
    context.moveTo(0.13, 0)
    context.arc(0, 0, 0.13, 0, TAU)
  },
  // Ondas de som.
  (context, time) => {
    for (let bar = 0; bar < 6; bar += 1) {
      const tall = 0.14 + 0.5 * Math.abs(Math.sin(time * 2.1 + bar * 0.8))
      context.moveTo(-0.62 + bar * 0.25, -tall)
      context.lineTo(-0.62 + bar * 0.25, tall)
    }
  },
]

function drawSign(context: Context, x: number, y: number, size: number, index: number, time: number, power: number) {
  const color = SIGN_COLORS[index % SIGN_COLORS.length]
  drawGlow(context, x, y, size * 2.3, color, 0.5 * power)
  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(8,6,28,0.78)'
  drawRoundedRect(context, -size, -size, size * 2, size * 2, size * 0.2)
  context.fill()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const tube = (width: number, tint: string, alpha: number) => {
    context.strokeStyle = withAlpha(tint, alpha)
    context.lineWidth = width
    context.stroke()
  }
  const neon = (tint: string) => {
    const strong = clamp(power, 0.12, 1.2)
    tube(size * 0.2, tint, 0.22 * strong)
    tube(size * 0.085, tint, clamp(0.95 * strong))
    tube(size * 0.03, '#ffffff', clamp(0.85 * strong))
  }
  drawRoundedRect(context, -size * 0.93, -size * 0.93, size * 1.86, size * 1.86, size * 0.16)
  neon(SIGN_COLORS[(index + 1) % SIGN_COLORS.length])
  context.save()
  context.scale(size * 0.86, size * 0.86)
  context.beginPath()
  SIGNS[index % SIGNS.length](context, time + index)
  context.restore()
  neon(color)
  context.restore()
}

/* ── Trânsito ─────────────────────────────────────────────────────────────── */

function drawCars(context: Context, { width, height }: LivingSceneViewport, sprite: ReturnType<typeof createSprite>, cars: Array<{ x: number; lane: number; speed: number; color: string }>, scale: number, depth: number) {
  cars.forEach((item, index) => {
    if (Math.floor(item.lane / 2) !== depth) return
    const direction = item.lane % 2 ? -1 : 1
    const size = scale * (depth ? 0.95 : 0.5)
    const margin = 150 * size
    const progress = direction > 0 ? item.x : 1 - item.x
    const x = -margin + progress * (width + margin * 2)
    const y = height * [0.4, 0.31, 0.13, 0.23][item.lane] + Math.sin(item.x * 19 + index) * 9 * scale
    context.globalCompositeOperation = 'lighter'
    context.lineCap = 'round'
    for (let tail = 0; tail < 4; tail += 1) {
      context.strokeStyle = withAlpha(item.color, 0.42 - tail * 0.1)
      context.lineWidth = (7 - tail * 1.5) * size
      context.beginPath()
      context.moveTo(x - direction * (50 + tail * 34) * size, y + 3 * size)
      context.lineTo(x - direction * (84 + tail * 34) * size, y + 3 * size)
      context.stroke()
    }
    context.globalCompositeOperation = 'source-over'
    drawGlow(context, x, y + 16 * size, 46 * size, item.color, 0.75)
    sprite(context, x, y, size, 0, 1, direction)
    drawGlow(context, x + direction * 56 * size, y + 4 * size, 30 * size, '#fff3d6', 0.85)
  })
}

function paintCar(context: Context) {
  context.fillStyle = '#1b1740'
  context.beginPath()
  context.moveTo(-54, 6)
  context.quadraticCurveTo(-54, -7, -34, -8)
  context.quadraticCurveTo(-18, -21, 8, -19)
  context.quadraticCurveTo(24, -17, 32, -7)
  context.quadraticCurveTo(54, -4, 57, 7)
  context.lineTo(48, 13)
  context.lineTo(-48, 13)
  context.closePath()
  context.fill()
  context.strokeStyle = '#8f7de8'
  context.lineWidth = 1.6
  context.stroke()
  context.fillStyle = '#7ff3ff'
  context.beginPath()
  context.moveTo(-26, -8)
  context.quadraticCurveTo(-12, -18, 7, -16)
  context.quadraticCurveTo(18, -14, 25, -7)
  context.fill()
  context.fillStyle = '#1b1740'
  context.fillRect(-4, -18, 4, 12)
  context.fillStyle = '#ff3d68'
  context.fillRect(-55, 0, 6, 5)
  context.fillStyle = '#fff6df'
  context.fillRect(49, 1, 7, 4)
}

function drawRailway(context: Context, { width, height }: LivingSceneViewport, scale: number, at: number | null, direction: number, time: number) {
  const y = height * TRACK
  if (at !== null) {
    const wagon = 236 * scale
    const count = 5
    const length = wagon * count
    const head = -length + at * (width + length * 2)
    const tall = 66 * scale
    for (let index = 0; index < count; index += 1) {
      const left = head + index * wagon - length / 2
      if (left > width + 20 || left + wagon < -20) continue
      const nose = direction > 0 ? index === count - 1 : index === 0
      context.fillStyle = '#2c2560'
      context.beginPath()
      const start = nose && direction < 0 ? 46 * scale : 4 * scale
      const end = nose && direction > 0 ? 46 * scale : 4 * scale
      context.moveTo(left + 3 * scale, y)
      context.quadraticCurveTo(left + 3 * scale, y - tall, left + start + 6 * scale, y - tall)
      context.lineTo(left + wagon - end - 6 * scale, y - tall)
      context.quadraticCurveTo(left + wagon - 3 * scale, y - tall, left + wagon - 3 * scale, y)
      context.closePath()
      context.fill()
      context.fillStyle = MINT
      context.fillRect(left + 4 * scale, y - 13 * scale, wagon - 8 * scale, 3.5 * scale)
      context.fillStyle = PINK
      context.fillRect(left + 4 * scale, y - 7 * scale, wagon - 8 * scale, 2 * scale)
      for (let pane = 0; pane < 6; pane += 1) {
        const x = left + (24 + pane * 33) * scale
        context.fillStyle = '#ffe3a0'
        context.fillRect(x, y - 52 * scale, 25 * scale, 27 * scale)
        if (fraction(index * 7 + pane) > 0.35) {
          context.fillStyle = '#4a2a5e'
          context.beginPath()
          context.arc(x + 12 * scale, y - 38 * scale, 6 * scale, 0, TAU)
          context.fill()
          context.fillRect(x + 4 * scale, y - 33 * scale, 16 * scale, 8 * scale)
        }
      }
      drawGlow(context, left + wagon / 2, y - 38 * scale, 130 * scale, GOLD, 0.34)
      if (nose) drawGlow(context, direction > 0 ? left + wagon : left, y - 22 * scale, 90 * scale, '#fff6d8', 0.9)
    }
  }
  fillGradient(context, 0, y, width, 20 * scale, [[0, '#4b3a86'], [0.25, '#251c52'], [1, '#100c2c']])
  context.fillStyle = '#b06bff'
  context.fillRect(0, y, width, 2 * scale)
  const gap = 250 * scale
  for (let x = gap * 0.32; x < width; x += gap) {
    context.fillStyle = '#15103a'
    context.fillRect(x - 11 * scale, y + 18 * scale, 22 * scale, height * (STREET - TRACK))
    context.fillStyle = '#5a3aa8'
    context.fillRect(x - 11 * scale, y + 18 * scale, 3 * scale, height * (STREET - TRACK))
    context.fillStyle = '#15103a'
    context.beginPath()
    context.moveTo(x - 46 * scale, y + 19 * scale)
    context.lineTo(x + 46 * scale, y + 19 * scale)
    context.lineTo(x + 11 * scale, y + 48 * scale)
    context.lineTo(x - 11 * scale, y + 48 * scale)
    context.fill()
  }
  for (let x = gap * 0.32 + gap / 2; x < width; x += gap) {
    drawGlow(context, x, y + 24 * scale, 34 * scale, '#a9f3ff', 0.7 + Math.sin(time * 1.3 + x) * 0.12)
  }
}

/* ── Carpas holográficas ──────────────────────────────────────────────────── */

/** Carpa de luz vista de cima: a espinha segue o caminho e ondula até a cauda. */
function drawKoi(context: Context, { width, height }: LivingSceneViewport, scale: number, at: number, level: number, direction: number, color: string, patch: string, time: number, alpha: number) {
  const joints = 15
  const gap = 19 * scale
  const headX = at * width
  if (headX < -330 * scale || headX > width + 330 * scale) return
  const curve = (x: number) => height * (level + Math.sin(x / (210 * scale) + time * 0.12) * 0.045)
  const spine = Array.from({ length: joints }, (_, index) => {
    const x = headX - direction * index * gap
    const wag = Math.sin(time * 3.4 - index * 0.48) * scale * (2 + index * index * 0.13)
    return { x, y: curve(x) + wag }
  })
  const profile = [9, 21, 28, 31, 31, 29, 26, 22, 18, 14, 11, 8, 6, 5, 4]
  const sides = spine.map((point, index) => {
    const before = spine[Math.max(0, index - 1)]
    const after = spine[Math.min(joints - 1, index + 1)]
    const span = Math.hypot(before.x - after.x, before.y - after.y) || 1
    const nx = -(before.y - after.y) / span
    const ny = (before.x - after.x) / span
    return { ...point, nx, ny, half: profile[index] * scale }
  })
  const edge = (index: number, side: number, share = 1) => ({ x: sides[index].x + sides[index].nx * sides[index].half * side * share, y: sides[index].y + sides[index].ny * sides[index].half * side * share })

  drawGlow(context, spine[5].x, spine[5].y, 170 * scale, color, 0.26 * alpha)
  context.save()
  context.lineJoin = 'round'
  context.lineCap = 'round'

  const fin = (index: number, side: number, long: number, sweep: number, phase: number) => {
    const root = edge(index, side, 0.85)
    const flap = Math.sin(time * 2.6 + phase) * 0.22
    const { nx, ny } = sides[index]
    const close = edge(Math.min(joints - 1, index + 2), side, 0.8)
    const spread = (reach: number, back: number) => ({ x: root.x + nx * side * reach * (1 + flap) - direction * back, y: root.y + ny * side * reach * (1 + flap) })
    const front = spread(long * 0.75, sweep * -0.12)
    const tip = spread(long, sweep * 0.95)
    const under = spread(long * 0.42, sweep * 1.15)
    context.beginPath()
    context.moveTo(root.x, root.y)
    context.quadraticCurveTo(front.x, front.y, tip.x, tip.y)
    context.quadraticCurveTo(under.x, under.y, close.x, close.y)
    context.moveTo(root.x, root.y)
    context.lineTo(lerp(front.x, tip.x, 0.62), lerp(front.y, tip.y, 0.62))
    context.moveTo((root.x + close.x) / 2, (root.y + close.y) / 2)
    context.lineTo(lerp(tip.x, under.x, 0.3), lerp(tip.y, under.y, 0.3))
    context.fillStyle = withAlpha(patch, 0.4 * alpha)
    context.fill()
    context.strokeStyle = withAlpha(patch, 0.75 * alpha)
    context.lineWidth = 1.6 * scale
    context.stroke()
  }
  ;[1, -1].forEach((side) => {
    fin(3, side, 62 * scale, 54 * scale, side)
    fin(8, side, 30 * scale, 34 * scale, side + 2)
  })

  const end = spine[joints - 1]
  const lash = Math.sin(time * 3.4 - joints * 0.48) * 26 * scale
  context.fillStyle = withAlpha(patch, 0.45 * alpha)
  context.strokeStyle = withAlpha(patch, 0.8 * alpha)
  context.lineWidth = 1.8 * scale
  ;[1, -1].forEach((side) => {
    context.beginPath()
    context.moveTo(end.x, end.y)
    context.quadraticCurveTo(end.x - direction * 34 * scale, end.y + side * 34 * scale + lash * 0.4, end.x - direction * 92 * scale, end.y + side * 38 * scale + lash)
    context.quadraticCurveTo(end.x - direction * 58 * scale, end.y + side * 8 * scale + lash * 0.7, end.x, end.y)
    context.fill()
    context.stroke()
  })

  context.beginPath()
  context.moveTo(spine[0].x + direction * 13 * scale, spine[0].y)
  for (let index = 0; index < joints; index += 1) {
    const point = edge(index, 1)
    context.lineTo(point.x, point.y)
  }
  for (let index = joints - 1; index >= 0; index -= 1) {
    const point = edge(index, -1)
    context.lineTo(point.x, point.y)
  }
  context.closePath()
  context.fillStyle = withAlpha(color, 0.5 * alpha)
  context.fill()
  context.strokeStyle = withAlpha(shade(color, 0.35), alpha)
  context.lineWidth = 2.4 * scale
  context.stroke()

  context.fillStyle = withAlpha(patch, 0.85 * alpha)
  ;[[1.5, 0.2, 17], [4.6, -0.3, 21], [7.4, 0.25, 15], [10, 0, 9]].forEach(([place, side, size]) => {
    const point = edge(Math.floor(place), side)
    context.beginPath()
    context.ellipse(point.x, point.y, size * 1.3 * scale, size * 0.8 * scale, side, 0, TAU)
    context.fill()
  })
  context.strokeStyle = withAlpha('#ffffff', 0.4 * alpha)
  context.lineWidth = 1.1 * scale
  context.beginPath()
  for (let index = 3; index < joints - 2; index += 1) {
    ;[-0.55, 0, 0.55].forEach((side) => {
      const point = edge(index, side)
      const radius = sides[index].half * 0.3
      const start = direction > 0 ? Math.PI * 0.6 : -Math.PI * 0.4
      context.moveTo(point.x + Math.cos(start) * radius, point.y + Math.sin(start) * radius)
      context.arc(point.x, point.y, radius, start, start + Math.PI * 0.8)
    })
  }
  context.stroke()
  context.beginPath()
  ;[1, -1].forEach((side) => {
    const root = edge(0, side)
    context.moveTo(root.x, root.y)
    context.quadraticCurveTo(root.x + direction * 24 * scale, root.y + side * 6 * scale, root.x + direction * 20 * scale, root.y + side * (22 + Math.sin(time * 3 + side) * 5) * scale)
  })
  context.strokeStyle = withAlpha(color, 0.9 * alpha)
  context.stroke()
  context.fillStyle = withAlpha('#ffffff', alpha)
  ;[1, -1].forEach((side) => {
    const eye = edge(1, side, 0.72)
    context.beginPath()
    context.arc(eye.x, eye.y, 3.4 * scale, 0, TAU)
    context.fill()
  })
  context.restore()
}

/* ── Rua ──────────────────────────────────────────────────────────────────── */

function paintShops(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const base = height * STREET
  const tall = 122 * scale
  let x = -40
  for (let index = 0; x < width + 40; index += 1) {
    const wide = (150 + fraction(index + 60) * 70) * scale
    const color = SIGN_COLORS[(index + 1) % SIGN_COLORS.length]
    fillGradient(context, x, base - tall, wide, tall, [[0, '#1b1238'], [1, '#0e0a24']])
    context.fillStyle = color
    context.fillRect(x + 6 * scale, base - tall + 8 * scale, wide - 12 * scale, 3 * scale)
    for (let stripe = 0; stripe < 8; stripe += 1) {
      context.fillStyle = stripe % 2 ? shade(color, -0.45) : '#f3e6ff'
      context.beginPath()
      const left = x + 8 * scale + (stripe * (wide - 16 * scale)) / 8
      const step = (wide - 16 * scale) / 8
      context.moveTo(left, base - tall + 16 * scale)
      context.lineTo(left + step, base - tall + 16 * scale)
      context.lineTo(left + step, base - tall + 32 * scale)
      context.arc(left + step / 2, base - tall + 32 * scale, step / 2, 0, Math.PI)
      context.fill()
    }
    const glass = index % 2 ? '#ffce7a' : '#79e6ff'
    fillGradient(context, x + 14 * scale, base - 76 * scale, wide * 0.52, 58 * scale, [[0, withAlpha(glass, 0.95)], [1, withAlpha(glass, 0.35)]])
    context.fillStyle = '#1a1036'
    for (let item = 0; item < 4; item += 1) {
      const size = (14 + fraction(index * 5 + item) * 18) * scale
      context.fillRect(x + (22 + item * 20) * scale, base - 18 * scale - size, 11 * scale, size)
    }
    context.fillStyle = '#0a0720'
    context.fillRect(x + wide * 0.7, base - 80 * scale, wide * 0.22, 80 * scale)
    context.fillStyle = withAlpha(color, 0.5)
    context.fillRect(x + wide * 0.73, base - 74 * scale, wide * 0.16, 40 * scale)
    x += wide
  }
}

/** Barraca de lámen: noren ao vento, lanternas, cozinheiro, fregueses e o gato no telhado. */
function drawRamenStall(context: Context, x: number, ground: number, scale: number, time: number, steam: Array<{ age: number; side: number; drift: number }>, outage: number) {
  context.save()
  context.translate(x, ground)
  context.scale(scale, scale)
  drawGlow(context, 0, -80, 250, '#ff9a3d', 0.55 + Math.sin(time * 2.2) * 0.04)
  context.fillStyle = '#5a2430'
  context.fillRect(-132, -150, 264, 150)
  fillGradient(context, -124, -140, 248, 84, [[0, '#ffdf96'], [1, '#e87b35']])
  context.fillStyle = '#a8482c'
  context.fillRect(-124, -118, 70, 4)
  context.fillRect(54, -118, 70, 4)
  ;[-112, -98, -84, -68, 64, 80, 96, 110].forEach((shelf, index) => {
    context.fillStyle = ['#fff4dc', '#c2304a', '#2f8f86'][index % 3]
    context.fillRect(shelf - 5, -118 - 10 - (index % 3) * 4, 10, 10 + (index % 3) * 4)
  })

  // Cozinheiro mexendo a panela.
  const stir = time * 2.4
  const cook: Pose = {
    lean: 0.06 + Math.sin(stir) * 0.03, hip: Math.sin(stir * 2) * 0.006,
    armL: [0.75 + Math.sin(stir) * 0.2, 0.7], armR: [0.5 + Math.cos(stir) * 0.15, 0.9], legL: [0, 0], legR: [0, 0],
  }
  context.save()
  context.beginPath()
  context.rect(-124, -160, 248, 106)
  context.clip()
  drawFigure(context, -8, 3, 116, cook, { skin: '#e2ae86', hair: '#ffffff', shirt: '#f7f3ff', shorts: '#c2304a', sleeve: 'long' })
  context.fillStyle = '#c2304a'
  context.fillRect(-14, -107, 16, 4)
  context.restore()
  context.fillStyle = '#3b4464'
  context.fillRect(20, -84, 46, 30)
  context.fillRect(-100, -78, 38, 24)
  context.fillStyle = '#8290b8'
  context.fillRect(17, -87, 52, 6)
  context.fillRect(-103, -81, 44, 5)

  context.fillStyle = '#7a2f26'
  context.fillRect(-140, -56, 280, 56)
  context.fillStyle = '#e0884a'
  context.fillRect(-146, -62, 292, 9)
  context.fillStyle = '#5a1f22'
  for (let plank = -120; plank < 140; plank += 28) context.fillRect(plank, -52, 2, 52)

  // Fregueses de costas nos bancos.
  ;[[-78, '#2b6f8f', '#1c1512'], [84, '#7a3f9a', '#5b2f1c']].forEach(([seat, coat, hair], index) => {
    const place = Number(seat)
    const nod = Math.max(0, Math.sin(time * 1.5 + index * 2.2)) * 5
    context.fillStyle = '#0f0a22'
    context.fillRect(place - 3, -34, 6, 34)
    context.fillRect(place - 13, -3, 26, 4)
    context.fillRect(place - 18, -37, 36, 6)
    context.fillStyle = String(coat)
    context.beginPath()
    context.moveTo(place - 20, -36)
    context.quadraticCurveTo(place - 25, -78, place - 8, -83 + nod)
    context.lineTo(place + 8, -83 + nod)
    context.quadraticCurveTo(place + 25, -78, place + 20, -36)
    context.fill()
    context.fillStyle = '#dba57c'
    context.fillRect(place - 5, -89 + nod, 10, 9)
    context.fillStyle = String(hair)
    context.beginPath()
    context.ellipse(place, -99 + nod, 12, 14, 0, 0, TAU)
    context.fill()
  })

  steam.forEach((puff) => {
    const progress = puff.age / 2.8
    drawGlow(context, (puff.side ? 43 : -81) + puff.drift * 40 * progress + Math.sin(time + puff.drift * 9) * 6, -90 - progress * 150, 12 + progress * 38, '#ffe9d0', 0.4 * Math.sin(progress * Math.PI), false)
  })

  // Telhado e noren.
  context.fillStyle = '#2a1238'
  context.beginPath()
  context.moveTo(-172, -146)
  context.quadraticCurveTo(-140, -156, -118, -182)
  context.lineTo(118, -182)
  context.quadraticCurveTo(140, -156, 172, -146)
  context.closePath()
  context.fill()
  context.strokeStyle = CORAL
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-172, -146)
  context.lineTo(172, -146)
  context.stroke()
  for (let cloth = 0; cloth < 6; cloth += 1) {
    const left = -120 + cloth * 40
    const wave = Math.sin(time * 2 + cloth * 0.9) * 5
    context.fillStyle = cloth % 2 ? '#c2304a' : '#a3243f'
    context.beginPath()
    context.moveTo(left, -145)
    context.lineTo(left + 39, -145)
    context.quadraticCurveTo(left + 39 + wave * 0.4, -130, left + 38 + wave, -114)
    context.lineTo(left + 1 + wave, -114)
    context.quadraticCurveTo(left + wave * 0.4, -130, left, -145)
    context.fill()
    context.strokeStyle = '#ffe3b0'
    context.lineWidth = 2.4
    context.beginPath()
    context.arc(left + 20 + wave * 0.6, -129, 7, 0.4, TAU - 0.6)
    context.stroke()
  }
  ;[-152, 152].forEach((side, index) => {
    const swing = Math.sin(time * 1.5 + index) * 0.12
    context.save()
    context.translate(side, -146)
    context.rotate(swing)
    context.fillStyle = '#2a1238'
    context.fillRect(-1, 0, 2, 12)
    context.fillRect(-8, 10, 16, 5)
    context.fillRect(-8, 49, 16, 5)
    context.fillStyle = '#ff5a3c'
    context.beginPath()
    context.ellipse(0, 32, 17, 20, 0, 0, TAU)
    context.fill()
    context.strokeStyle = '#b92f2a'
    context.lineWidth = 1.6
    context.beginPath()
    ;[-9, 0, 9].forEach((line) => {
      context.moveTo(-15, 32 + line)
      context.quadraticCurveTo(0, 35 + line, 15, 32 + line)
    })
    context.stroke()
    drawGlow(context, 0, 32, 62, '#ff8a4c', 0.75)
    context.restore()
  })
  drawCat(context, 74, -181, time, outage)
  context.restore()
}

/** Gato sentado: rabo pendente, orelha que treme, piscada e bocejo quando falta luz. */
function drawCat(context: Context, x: number, y: number, time: number, outage: number) {
  context.save()
  context.translate(x, y)
  const breath = Math.sin(time * 1.7) * 0.02
  const look = Math.sin(time * 0.42) * 4
  const yawn = outage < 2.4 ? Math.sin(clamp(outage / 2.4) * Math.PI) : 0
  const swing = Math.sin(time * 1.3)
  const fur = '#15102e'
  const rim = '#ff8ae6'
  context.lineCap = 'round'
  ;[[rim, 11], [fur, 8]].forEach(([color, wide]) => {
    context.strokeStyle = String(color)
    context.lineWidth = Number(wide)
    context.beginPath()
    context.moveTo(20, -7)
    context.bezierCurveTo(44, -4, 40 + swing * 5, 22, 32 + swing * 12, 38)
    context.quadraticCurveTo(28 + swing * 15, 48, 36 + swing * 20, 50)
    context.stroke()
  })
  context.scale(1, 1 + breath)
  context.fillStyle = fur
  context.strokeStyle = rim
  context.lineWidth = 2.4
  context.beginPath()
  context.moveTo(-17, 0)
  context.quadraticCurveTo(-20, -24, -13, -42)
  context.lineTo(6, -44)
  context.quadraticCurveTo(31, -28, 27, 0)
  context.closePath()
  context.stroke()
  context.fill()
  const twitch = Math.max(0, Math.sin(time * 2.1) - 0.93) * 60
  context.translate(-5 + look * 0.5, -54 - yawn * 3)
  context.rotate(-yawn * 0.2)
  context.beginPath()
  context.moveTo(-18, -4)
  context.lineTo(-17 - twitch * 0.4, -27)
  context.lineTo(-6, -16)
  context.lineTo(6, -16)
  context.lineTo(17, -27)
  context.lineTo(18, -4)
  context.quadraticCurveTo(17, 14, 0, 14)
  context.quadraticCurveTo(-17, 14, -18, -4)
  context.closePath()
  context.stroke()
  context.fill()
  const open = Math.sin(time * 0.9) > 0.985 || yawn > 0.3 ? 0.12 : 1
  ;[-8, 8].forEach((eye) => {
    context.fillStyle = '#9dffd8'
    context.beginPath()
    context.ellipse(eye + look * 0.4, -3, 4.6, 5 * open, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#0a0720'
    context.beginPath()
    context.ellipse(eye + look * 0.65, -3, 1.5, 4.2 * open, 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#ff9fc4'
  context.beginPath()
  context.ellipse(look * 0.4, 6 + yawn * 2, 2.4 + yawn * 2, 1.7 + yawn * 5, 0, 0, TAU)
  context.fill()
  context.restore()
}

type Walker = { direction: number; phase: number; coat: string; skin: string; color: number }

function drawWalker(context: Context, x: number, y: number, size: number, walker: Walker, umbrella: ReturnType<typeof createSprite>, time: number, party: number) {
  const walking = walkPose(walker.phase)
  const cheer = Math.max(0, Math.sin(time * 5 + walker.phase)) * party
  const pose = blendPose({ ...walking, armL: [0.35, 1.8] }, { ...walking, armL: [1.5, 1.4], armR: [2.6, 0.2] }, party * 0.8)
  const handX = walker.direction * size * lerp(0.19, 0.17, party)
  const top = y - size * (1.17 + cheer * 0.12) + walking.hip * size
  context.strokeStyle = '#cfc6ee'
  context.lineWidth = size * 0.014
  context.beginPath()
  context.moveTo(handX + x, y - size * 0.7)
  context.lineTo(x + walker.direction * size * 0.1, top - size * 0.1)
  context.stroke()
  drawFigure(context, x, y, size, pose, { skin: walker.skin, hair: '#1a1230', shirt: walker.coat, shorts: walker.coat, socks: '#16112e', shoes: '#0b0818', sleeve: 'long' }, walker.direction)
  const swing = Math.sin(walker.phase) * size * 0.018
  context.fillStyle = walker.coat
  context.beginPath()
  context.moveTo(x - size * 0.075, y - size * 0.62)
  context.lineTo(x + size * 0.075, y - size * 0.62)
  context.quadraticCurveTo(x + size * 0.09, y - size * 0.42, x + size * 0.13 + swing, y - size * 0.29)
  context.lineTo(x - size * 0.13 + swing, y - size * 0.29)
  context.quadraticCurveTo(x - size * 0.09, y - size * 0.42, x - size * 0.075, y - size * 0.62)
  context.fill()
  umbrella(context, x + walker.direction * size * 0.09, top, size / 128, walker.direction * 0.07 + Math.sin(walker.phase) * 0.03)
  drawGlow(context, x, top + size * 0.05, size * 0.5, SIGN_COLORS[walker.color], 0.34)
}

function paintUmbrella(context: Context, color: string) {
  const canopy = context.createLinearGradient(0, -30, 0, 14)
  canopy.addColorStop(0, withAlpha(shade(color, 0.35), 0.95))
  canopy.addColorStop(1, withAlpha(shade(color, -0.25), 0.8))
  context.fillStyle = canopy
  context.beginPath()
  context.moveTo(-56, 12)
  context.bezierCurveTo(-50, -34, 50, -34, 56, 12)
  for (let scallop = 0; scallop < 4; scallop += 1) {
    const right = 56 - scallop * 28
    context.quadraticCurveTo(right - 14, 1, right - 28, 12)
  }
  context.fill()
  context.strokeStyle = shade(color, 0.6)
  context.lineWidth = 1.8
  context.stroke()
  context.beginPath()
  ;[-28, 0, 28].forEach((rib) => {
    context.moveTo(0, -23)
    context.quadraticCurveTo(rib * 0.8, -14, rib, 11)
  })
  context.moveTo(0, -23)
  context.lineTo(0, -31)
  context.stroke()
}

/** Reflexo de verdade: copia a rua desenhada e a devolve invertida, em faixas ondulantes. */
function createMirror() {
  let copy: HTMLCanvasElement | null = null
  return (context: Context, { width, height, dpr }: LivingSceneViewport, time: number) => {
    const street = height * STREET
    const depth = height - street
    const reach = depth * 1.7
    fillGradient(context, 0, street, width, depth, [[0, '#1d1440'], [0.4, '#110c2c'], [1, '#070518']])
    copy ??= document.createElement('canvas')
    const copyWidth = Math.max(1, Math.round(width / 2))
    const copyHeight = Math.max(1, Math.round(reach / 2))
    if (copy.width !== copyWidth || copy.height !== copyHeight) {
      copy.width = copyWidth
      copy.height = copyHeight
    }
    const target = copy.getContext('2d')
    if (!target) return
    target.drawImage(context.canvas, 0, (street - reach) * dpr, width * dpr, reach * dpr, 0, 0, copyWidth, copyHeight)
    const slices = 30
    context.save()
    for (let slice = 0; slice < slices; slice += 1) {
      const at = slice / slices
      const thick = depth / slices
      const offset = Math.sin(time * 2.1 + slice * 0.9) * (1 + at * 9) + Math.sin(time * 3.3 - slice * 0.37) * at * 5
      const sourceHeight = copyHeight / slices
      context.globalAlpha = 0.78 - at * 0.42
      context.save()
      context.translate(offset, street + (slice + 1) * thick)
      context.scale(1, -1)
      context.drawImage(copy, 0, copyHeight - (slice + 1) * sourceHeight, copyWidth, sourceHeight, -14, -0.4, width + 28, thick + 0.8)
      context.restore()
    }
    context.restore()
  }
}

function drawStreetLight(context: Context, { width, height }: LivingSceneViewport, buildings: Building[], scale: number, time: number, ripples: Array<{ x: number; y: number; age: number }>) {
  const street = height * STREET
  const depth = height - street
  context.fillStyle = '#4b3a86'
  context.fillRect(0, street, width, 2.4 * scale)
  buildings.forEach((building, index) => {
    context.save()
    context.translate(building.x + building.width / 2 + Math.sin(time * 1.2 + index) * 5, street + depth * 0.45)
    context.scale(1, 2.6)
    drawGlow(context, 0, 0, 40 * scale, SIGN_COLORS[index % SIGN_COLORS.length], 0.32 + Math.sin(time * 1.7 + index * 2) * 0.1)
    context.restore()
  })
  context.strokeStyle = 'rgba(226,214,255,0.5)'
  context.lineWidth = 1.2 * scale
  context.beginPath()
  ripples.forEach((ripple) => {
    const progress = ripple.age / 0.9
    const x = ripple.x * width
    const y = street + (0.08 + ripple.y * 0.9) * depth
    const radius = (3 + progress * (10 + ripple.y * 16)) * scale
    const span = TAU * (1 - progress * 0.7)
    context.moveTo(x + radius * Math.cos(progress * 2), y + radius * 0.3 * Math.sin(progress * 2))
    context.ellipse(x, y, radius, radius * 0.3, 0, progress * 2, progress * 2 + span)
  })
  context.stroke()
}

/* ── Primeiro plano ───────────────────────────────────────────────────────── */

function paintFrontFrame(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const wide = Math.max(20, width * 0.042)
  ;[-1, 1].forEach((side) => {
    context.save()
    if (side > 0) {
      context.translate(width, 0)
      context.scale(-1, 1)
    }
    const wall = context.createLinearGradient(0, 0, wide, 0)
    wall.addColorStop(0, '#060414')
    wall.addColorStop(1, '#130d30')
    context.fillStyle = wall
    context.fillRect(-40, 0, wide + 40, height)
    context.fillStyle = side > 0 ? MINT : PINK
    context.fillRect(wide - 3 * scale, 0, 3 * scale, height)
    for (let floor = 0; floor < 5; floor += 1) {
      const y = height * (0.12 + floor * 0.18)
      context.fillStyle = '#0a0722'
      context.fillRect(wide, y, 26 * scale, 7 * scale)
      context.fillRect(wide, y - 27 * scale, 20 * scale, 27 * scale)
      context.fillStyle = '#3a2f70'
      context.fillRect(wide + 3 * scale, y - 23 * scale, 14 * scale, 2 * scale)
      context.fillRect(wide + 3 * scale, y - 17 * scale, 14 * scale, 2 * scale)
      context.fillRect(wide + 3 * scale, y - 11 * scale, 14 * scale, 2 * scale)
      const lit = floor % 2 === 1
      ;[0, 1, 2, 3].forEach((pane) => {
        context.fillStyle = lit ? ['#c9803f', '#e0a052', '#8f4f3a', '#c9803f'][pane] : '#1d1747'
        context.fillRect(wide * (0.2 + (pane % 2) * 0.27), y + (14 + Math.floor(pane / 2) * 24) * scale, wide * 0.24, 21 * scale)
      })
    }
    context.restore()
  })
}

/** Fios de um lado ao outro da rua, com lanterninhas de papel. */
function drawWires(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number) {
  const wires: Array<[number, number, number]> = [[0.05, 0.1, 0.085], [0.16, 0.03, 0.12]]
  wires.forEach(([from, to, sag], wire) => {
    const breeze = Math.sin(time * 0.9 + wire) * 0.006
    const point = (u: number) => ({ x: u * width, y: height * (lerp(from, to, u) + Math.sin(u * Math.PI) * (sag + breeze)) })
    context.strokeStyle = '#0b0824'
    context.lineWidth = 2.6 * scale
    context.beginPath()
    for (let step = 0; step <= 20; step += 1) {
      const at = point(step / 20)
      context.lineTo(at.x, at.y)
    }
    context.stroke()
    if (wire) return
    const count = Math.max(5, Math.round(width / (110 * scale)))
    for (let index = 1; index < count; index += 1) {
      const at = point(index / count)
      const color = SIGN_COLORS[index % SIGN_COLORS.length]
      const swing = Math.sin(time * 1.6 + index * 0.8) * 0.16
      context.save()
      context.translate(at.x, at.y)
      context.rotate(swing)
      context.fillStyle = shade(color, 0.15)
      context.beginPath()
      context.ellipse(0, 17 * scale, 10 * scale, 12 * scale, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#0b0824'
      context.fillRect(-5 * scale, 3 * scale, 10 * scale, 3 * scale)
      context.fillRect(-5 * scale, 27 * scale, 10 * scale, 3 * scale)
      drawGlow(context, 0, 17 * scale, 36 * scale, color, 0.6)
      context.restore()
    }
  })
}
