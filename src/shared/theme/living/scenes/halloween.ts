import {
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  shade,
  walkPose,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const PUMPKIN = '#f27a1a'
const CANDY = ['#ff5fa2', '#7ce06a', '#ffd34d', '#b18cff', '#5cd6ff']
/** Segundos entre voos da bruxa e duração de cada travessia. */
const FLIGHT = 15
const CROSSING = 7.5

/** Janelas da casa, em unidades da própria casa: x, y, largura, altura e quem passa por trás. */
const WINDOWS: Array<[number, number, number, number, number]> = [
  [-78, -92, 34, 48, 0], [-14, -96, 34, 48, 1], [46, -92, 32, 46, 2], [100, -205, 30, 46, 3], [-134, -152, 24, 38, 4], [-6, -176, 28, 32, 5],
]

/** Noite das bruxas: casa torta sob a lua, fantasmas, desfile de fantasias e abóboras acesas. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const leaves = createFalling({
      random,
      count: 46,
      speed: [0.035, 0.08],
      sway: 0.035,
      wind: 0.03,
      flip: true,
      size: [0.7, 1.5],
      draw(context, index) {
        context.fillStyle = ['#e0702a', '#b8431f', '#f0a040', '#8a3a5c'][index % 4]
        context.beginPath()
        context.moveTo(-8, 0)
        context.quadraticCurveTo(0, -7, 8, 0)
        context.quadraticCurveTo(0, 7, -8, 0)
        context.fill()
      },
    })
    const bats = Array.from({ length: 20 }, (_, index) => ({ orbit: random() * TAU, reach: 0.5 + random() * 0.9, rate: (0.22 + random() * 0.2) * (index % 3 ? 1 : -1), size: 0.6 + random() ** 2 * 1.5, phase: random() * TAU }))
    const ghosts = Array.from({ length: 5 }, (_, index) => ({ x: (index + random() * 0.6) / 5, y: [0.4, 0.2, 0.56, 0.3, 0.5][index], speed: (0.013 + random() * 0.009) * (index % 2 ? -1 : 1), size: [1.15, 0.8, 1.3, 0.72, 0.95][index], phase: random() * TAU, mood: index % 3 }))
    const candies = Array.from({ length: 60 }, (_, index) => ({ from: index % 7, vx: (random() - 0.5) * 0.24, vy: 0.75 + random() * 0.5, delay: random() * 1.5, spin: (random() - 0.5) * 9, color: CANDY[index % 5], round: index % 2 === 0 }))
    const fog = createSprite(700, 200, (context) => {
      context.scale(1, 0.28)
      ;[[-150, 0, 190], [130, 40, 210], [0, -50, 230]].forEach(([x, y, radius]) => {
        const mist = context.createRadialGradient(x, y, 0, x, y, radius)
        mist.addColorStop(0, 'rgba(196,170,236,0.5)')
        mist.addColorStop(0.5, 'rgba(176,146,226,0.22)')
        mist.addColorStop(1, 'rgba(160,130,220,0)')
        context.fillStyle = mist
        context.fillRect(-350, -350, 700, 700)
      })
    }, 0.6)
    const pumpkin = createSprite(150, 150, paintPumpkin)
    const fullMoon = createSprite(290, 290, paintMoon)
    const sky = createLayer(paintSky, 16)
    const hill = createLayer(paintHill, 24)
    const ground = createLayer(paintGround)

    let time = 0
    let joy = 0
    let treat = 9
    let oops = 0
    let accent = 0
    let flight = -1

    return {
      resize() {},
      update(delta) {
        time += delta
        treat += delta
        joy *= Math.exp(-0.36 * delta)
        accent *= Math.exp(-1.3 * delta)
        oops = Math.max(0, oops - delta)
        const next = Math.floor((time + 12.4) / FLIGHT)
        if (next !== flight) {
          if (flight >= 0) emitAudioEvent?.({ cue: 'magic', x: next % 2 ? 1 : 0, intensity: 0.3 })
          flight = next
        }
        leaves.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') accent = 1
        if (moment === 'wrong') oops = 2.6
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'game-end' ? 2.6 : 1
          treat = 0
          leaves.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const party = Math.min(1, joy)
        const drift = Math.sin(time * 0.1)
        const moon = moonShape(viewport)

        sky.draw(context, viewport, drift * 4)
        drawGlow(context, moon.x, moon.y, moon.radius * (2.7 + Math.sin(time * 0.5) * 0.08 + party * 0.5), '#ffc98a', 0.5 + party * 0.14)
        fullMoon(context, moon.x, moon.y, moon.radius / 142)
        for (let index = 0; index < 5; index += 1) {
          const x = wrap(index * 0.27 + time * 0.007 * (1 + (index % 2) * 0.6), 1.5) - 0.25
          fog(context, x * width, height * (0.1 + (index * 0.13) % 0.36), 0.85 * scale, 0, 0.5)
        }
        bats.forEach((bat, index) => {
          if (index > bats.length * (viewport.density + 0.1)) return
          const orbit = bat.orbit + time * bat.rate
          const burst = 1 + party * 0.55
          const x = moon.x + Math.cos(orbit) * moon.radius * bat.reach * 2.3 * burst
          const y = moon.y + Math.sin(orbit * 1.3 + bat.phase) * moon.radius * bat.reach * 0.85 * burst
          drawBat(context, x, y, 17 * bat.size * scale, time * (7 + (index % 4)) + bat.phase, Math.cos(orbit) * 0.3)
        })

        hill.draw(context, viewport, drift * 8)
        drawHouseLights(context, viewport, scale, drift * 8, time, party)
        for (let index = 0; index < 5; index += 1) {
          const x = wrap(index * 0.31 - time * 0.011, 1.5) - 0.25
          fog(context, x * width, height * (0.63 + (index % 3) * 0.045), 1.05 * scale, 0, 0.55)
        }

        ghosts.forEach((ghost, index) => {
          if (width < height && index > 3) return
          const speed = ghost.speed
          const x = wrap(ghost.x + time * speed, 1.3) - 0.15
          const y = ghost.y * height + Math.sin(time * 0.8 + ghost.phase) * 26 * scale - Math.abs(Math.sin(time * 3.2 + index)) * party * 40 * scale
          const boo = oops > 0 && index === 2 ? Math.sin(clamp(oops / 2.6) * Math.PI) : 0
          drawGhost(context, x * width, y, 62 * ghost.size * scale * (1 + boo * 0.45), time + ghost.phase, Math.sign(speed), ghost.mood, party, boo)
        })
        const flown = (time + 12.4) % FLIGHT
        if (flown < CROSSING) drawWitch(context, viewport, scale, time, flown / CROSSING, flight % 2 ? -1 : 1)

        ground.draw(context, viewport)
        drawCat(context, width * (width > height ? 0.835 : 0.8), height * 0.762, 106 * scale, time, party)
        drawSpider(context, width * 0.125, height * 0.2, height * (0.2 + Math.sin(time * 0.45) * 0.09 - accent * 0.1), 15 * scale, time)

        drawParade(context, viewport, scale, time, party, oops)
        for (let index = 0; index < 5; index += 1) {
          const x = wrap(index * 0.29 + time * 0.016, 1.5) - 0.25
          fog(context, x * width, height * (0.9 + (index % 2) * 0.05), 1.2 * scale, 0, 0.42)
        }

        const row = width > height ? 7 : 4
        const spots = Array.from({ length: row }, (_, index) => {
          const size = [1.2, 0.8, 1.05, 0.72, 0.95, 0.78, 1.25][index] * scale
          return { x: (index + 0.5) / row * width + Math.sin(index * 7) * 24 * scale, y: height - (18 + (index % 2) * 9) * scale, size }
        })
        spots.forEach((spot, index) => {
          const hop = Math.max(0, Math.sin(time * 5 + index * 0.9)) * party
          const press = party * Math.max(0, -Math.sin(time * 5 + index * 0.9)) * 0.12
          drawPumpkin(context, spot.x, spot.y - hop * 46 * scale, spot.size, press, time, index, party, accent, pumpkin)
        })

        if (treat < 4.5) {
          candies.forEach((candy) => {
            const age = treat - candy.delay
            if (age < 0) return
            const spot = spots[candy.from % row]
            const x = spot.x + candy.vx * age * width * 0.7
            const y = spot.y - 60 * scale - (candy.vy * age - 0.42 * age * age) * height
            if (y > height + 20) return
            drawCandy(context, x, y, 10 * scale, age * candy.spin, candy.color, candy.round)
          })
        }
        leaves.draw(context, viewport)
      },
    }
  },
}

function moonShape(viewport: LivingSceneViewport) {
  const { width, height } = viewport
  return { x: width * 0.42, y: height * (width > height ? 0.28 : 0.3), radius: 142 * viewportScale(viewport) }
}

const houseX = ({ width, height }: LivingSceneViewport) => width * (width > height ? 0.58 : 0.55)

function paintSky(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  fillGradient(context, -16, 0, width + 32, height, [[0, '#0d0722'], [0.32, '#2e1557'], [0.56, '#743068'], [0.7, '#d5602f'], [1, '#d5602f']])
  for (let index = 0; index < 90; index += 1) {
    const size = (0.8 + ((index * 0.73) % 1.4)) * scale
    context.fillStyle = `rgba(255,235,215,${0.2 + ((index * 0.37) % 0.5)})`
    context.fillRect(wrap(index * 0.61803) * width, wrap(index * 0.4142) * height * 0.45, size, size)
  }
  ;[[0.17, 1.1, '#5b2560'], [0.11, 3.4, '#421b52']].forEach(([tall, seed, color]) => {
    ridgePath(context, width + 30, height * 0.72, height * (tall as number), seed as number, 1.2, -16)
    context.fillStyle = color as string
    context.fill()
  })
  // Fileira de pinheiros ao longe.
  context.fillStyle = '#331446'
  context.fillRect(-16, height * 0.715, width + 32, height * 0.285)
  for (let index = 0; index < 60; index += 1) {
    const left = (index / 59) * (width + 32) - 16
    const tall = (30 + ((index * 37) % 38)) * scale
    context.beginPath()
    context.moveTo(left - 11 * scale, height * 0.72)
    context.lineTo(left, height * 0.7 - tall)
    context.lineTo(left + 11 * scale, height * 0.72)
    context.fill()
  }
}

function paintMoon(context: Context) {
  const disc = context.createRadialGradient(-43, -43, 0, 0, 0, 142)
  disc.addColorStop(0, '#fff8df')
  disc.addColorStop(0.7, '#ffe3a8')
  disc.addColorStop(1, '#f6bd72')
  context.fillStyle = disc
  context.beginPath()
  context.arc(0, 0, 142, 0, TAU)
  context.fill()
  ;[[-57, -28, 28], [34, -64, 18], [51, 28, 34], [-21, 60, 23], [-88, 34, 13], [3, -3, 14]].forEach(([x, y, radius]) => {
    context.fillStyle = 'rgba(208,140,76,0.32)'
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(255,240,205,0.4)'
    context.beginPath()
    context.arc(x + radius * 0.16, y + radius * 0.16, radius * 0.82, 0, TAU)
    context.fill()
  })
}

/** Colina com a casa torta, a trilha e as lápides. */
function paintHill(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const center = houseX(viewport)
  const top = height * 0.6
  const slope = context.createLinearGradient(0, top, 0, height)
  slope.addColorStop(0, '#3d1f5e')
  slope.addColorStop(0.5, '#1f0f38')
  slope.addColorStop(1, '#1f0f38')
  context.fillStyle = slope
  context.beginPath()
  context.moveTo(-24, height)
  context.lineTo(-24, height * 0.74)
  context.bezierCurveTo(center - 380 * scale, height * 0.74, center - 270 * scale, top, center - 130 * scale, top)
  context.lineTo(center + 150 * scale, top)
  context.bezierCurveTo(center + 290 * scale, top, center + 340 * scale, height * 0.73, width + 24, height * 0.71)
  context.lineTo(width + 24, height)
  context.fill()
  context.fillStyle = 'rgba(255,170,90,0.24)'
  context.beginPath()
  context.moveTo(center - 15 * scale, top)
  context.bezierCurveTo(center - 80 * scale, height * 0.68, center + 130 * scale, height * 0.71, center + 10 * scale, height * 0.84)
  context.lineTo(center + 120 * scale, height * 0.84)
  context.bezierCurveTo(center + 190 * scale, height * 0.71, center - 20 * scale, height * 0.67, center + 17 * scale, top)
  context.fill()

  context.save()
  context.translate(center, top + 3 * scale)
  context.scale(scale * 1.12, scale * 1.12)
  const wall = '#20102f'
  const lit = '#55347c'
  const roof = '#150a24'
  const shape = (points: number[][], color: string) => {
    context.fillStyle = color
    context.beginPath()
    points.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
    context.fill()
  }
  shape([[72, -90], [82, -262], [136, -268], [142, -90]], wall)
  shape([[72, -90], [82, -262], [89, -263], [80, -90]], lit)
  shape([[-150, -70], [-160, -186], [-106, -194], [-100, -70]], wall)
  shape([[-150, -70], [-160, -186], [-154, -187], [-143, -70]], lit)
  shape([[-112, 0], [-124, -128], [112, -142], [122, 0]], wall)
  shape([[-112, 0], [-124, -128], [-116, -129], [-103, 0]], lit)
  context.strokeStyle = 'rgba(110,76,156,0.35)'
  context.lineWidth = 1.6
  context.beginPath()
  for (let board = 1; board < 9; board += 1) {
    context.moveTo(-112 - board * 1.3, -board * 14)
    context.lineTo(120 - board, -board * 15.4)
  }
  context.stroke()
  const cap = (left: number, right: number, base: number, tipX: number, tipY: number) => {
    context.fillStyle = roof
    context.beginPath()
    context.moveTo(left, base)
    context.quadraticCurveTo(lerp(left, right, 0.42), base - 24, tipX, tipY)
    context.quadraticCurveTo(lerp(left, right, 0.7), base - 34, right, base - 4)
    context.closePath()
    context.fill()
    context.strokeStyle = '#7a52a8'
    context.lineWidth = 2.6
    context.beginPath()
    context.moveTo(left, base)
    context.quadraticCurveTo(lerp(left, right, 0.42), base - 24, tipX, tipY)
    context.stroke()
  }
  shape([[-52, -210], [-54, -258], [-28, -260], [-26, -214]], wall)
  shape([[-59, -256], [-58, -265], [-22, -267], [-23, -258]], roof)
  shape([[-146, -118], [-52, -218], [64, -228], [140, -136]], roof)
  context.strokeStyle = '#7a52a8'
  context.lineWidth = 2.6
  context.beginPath()
  context.moveTo(-146, -118)
  context.lineTo(-52, -218)
  context.lineTo(64, -228)
  context.stroke()
  shape([[-28, -140], [-30, -186], [8, -214], [42, -190], [42, -142]], wall)
  cap(66, 154, -258, 124, -374)
  cap(-178, -94, -184, -148, -282)
  // Varanda e porta.
  shape([[-52, -56], [-46, -70], [52, -74], [60, -58]], roof)
  ;[-44, 46].forEach((x) => shape([[x, 0], [x + 2, -60], [x + 8, -60], [x + 7, 0]], '#352050'))
  shape([[-60, 8], [-54, -4], [62, -4], [68, 8]], '#352050')
  context.fillStyle = '#4b2618'
  context.beginPath()
  context.moveTo(-17, -4)
  context.lineTo(-18, -36)
  context.quadraticCurveTo(0, -58, 18, -37)
  context.lineTo(18, -4)
  context.fill()
  context.strokeStyle = '#7a52a8'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(124, -372)
  context.lineTo(125, -398)
  context.moveTo(106, -396)
  context.lineTo(146, -399)
  context.stroke()
  shape([[144, -406], [156, -400], [145, -392]], '#7a52a8')
  shape([[108, -397], [98, -404], [100, -389]], '#7a52a8')
  context.restore()

  ;[[-360, 0.735, 1], [-290, 0.71, 0.8], [-430, 0.76, 1.2], [270, 0.7, 0.85], [350, 0.735, 1.1], [440, 0.745, 0.9], [-520, 0.765, 1]].forEach(([dx, y, size], index) => {
    context.save()
    context.translate(center + dx * scale, y * height)
    context.rotate((index % 2 ? 1 : -1) * 0.09)
    context.scale(size * scale, size * scale)
    context.fillStyle = '#6f5a92'
    context.beginPath()
    if (index % 3 === 1) {
      context.rect(-5, -52, 10, 54)
      context.rect(-19, -40, 38, 10)
    } else {
      context.moveTo(-18, 3)
      context.lineTo(-18, -30)
      context.quadraticCurveTo(0, -56, 18, -30)
      context.lineTo(18, 3)
    }
    context.fill()
    context.fillStyle = 'rgba(20,8,40,0.4)'
    if (index % 3 !== 1) {
      context.fillRect(-9, -29, 18, 3)
      context.fillRect(-6, -21, 12, 3)
      context.fillRect(8, -38, 10, 41)
    }
    context.restore()
  })
}

/** Primeiro plano: árvores secas, cerca e o caminho do desfile. */
function paintGround(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const floor = height * 0.835
  context.lineCap = 'round'
  context.strokeStyle = '#1a0c2b'
  context.fillStyle = '#1a0c2b'
  const post = 27 * scale
  ;[0.775, 0.815].forEach((y) => context.fillRect(0, height * y, width, 4 * scale))
  for (let x = 6 * scale; x < width; x += post) {
    if (Math.abs(x - houseX(viewport) - 40 * scale) < 88 * scale) continue
    context.fillRect(x - 2.5 * scale, height * 0.765, 5 * scale, floor - height * 0.76)
    context.beginPath()
    context.moveTo(x - 6 * scale, height * 0.767)
    context.lineTo(x, height * 0.767 - 15 * scale)
    context.lineTo(x + 6 * scale, height * 0.767)
    context.fill()
  }
  const branch = (x: number, y: number, angle: number, length: number, wide: number, depth: number) => {
    const endX = x + Math.cos(angle) * length
    const endY = y + Math.sin(angle) * length
    context.lineWidth = wide
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + Math.cos(angle - 0.45) * length * 0.55, y + Math.sin(angle - 0.45) * length * 0.55, endX, endY)
    context.stroke()
    if (!depth) return
    const twist = Math.sin(depth * 5.3 + x)
    branch(endX, endY, angle - 0.42 - twist * 0.16, length * 0.74, wide * 0.62, depth - 1)
    branch(endX, endY, angle + 0.5 - twist * 0.2, length * 0.66, wide * 0.54, depth - 1)
  }
  const tree = Math.min(1, width / 900) * scale
  context.strokeStyle = '#170a27'
  ;[[0.02, -1.38, 190], [0.985, -1.8, 176]].forEach(([x, angle, length]) => {
    const root = x * width
    context.fillStyle = '#170a27'
    context.beginPath()
    context.moveTo(root - 58 * tree, height * 0.9)
    context.quadraticCurveTo(root - 20 * tree, height * 0.8, root - 18 * tree, height * 0.65)
    context.lineTo(root + 18 * tree, height * 0.65)
    context.quadraticCurveTo(root + 22 * tree, height * 0.8, root + 60 * tree, height * 0.9)
    context.fill()
    branch(root, height * 0.65, angle, length * tree, 38 * tree, 5)
  })
  context.save()
  context.beginPath()
  context.moveTo(0, height)
  for (let x = 0; x <= width + 12; x += 12) context.lineTo(x, floor + Math.sin(x * 0.006 / scale) * 6 * scale)
  context.lineTo(width + 12, height)
  context.clip()
  fillGradient(context, 0, floor - 8, width, height - floor + 8, [[0, '#6b3a5e'], [0.2, '#4a2550'], [1, '#1a0b2b']])
  context.restore()
  context.strokeStyle = '#2c1440'
  context.lineWidth = 3 * scale
  context.beginPath()
  for (let x = 0; x < width; x += 13 * scale) {
    const base = floor + Math.sin(x * 0.006 / scale) * 6 * scale + 2
    context.moveTo(x, base)
    context.lineTo(x + Math.sin(x) * 7 * scale, base - (8 + Math.abs(Math.sin(x * 3)) * 10) * scale)
  }
  context.stroke()
}

/** Janelas que respiram luz de vela, com vultos passando. */
function drawHouseLights(context: Context, viewport: LivingSceneViewport, scale: number, shift: number, time: number, party: number) {
  const unit = scale * 1.12
  context.save()
  context.translate(houseX(viewport) + shift, viewport.height * 0.6 + 3 * scale)
  context.scale(unit, unit)
  WINDOWS.forEach(([x, y, wide, tall, guest]) => {
    const wake = smoothstep(0.5 + Math.sin(time * 0.42 + guest * 1.7) * 1.5)
    const light = Math.max(0.24, wake, party) * (0.9 + Math.sin(time * 2.7 + guest * 3) * 0.07)
    drawGlow(context, x, y - tall * 0.4, wide * 2.3, '#ffa63d', light * 0.6)
    const arch = () => {
      context.beginPath()
      context.moveTo(-wide / 2, 0)
      context.lineTo(-wide / 2, -tall * 0.62)
      context.quadraticCurveTo(0, -tall * 1.2, wide / 2, -tall * 0.62)
      context.lineTo(wide / 2, 0)
      context.closePath()
    }
    context.save()
    context.translate(x, y)
    context.rotate(guest % 2 ? 0.05 : -0.05)
    arch()
    context.fillStyle = '#2a1230'
    context.fill()
    context.fillStyle = `rgba(255,190,84,${light})`
    context.fill()
    context.save()
    context.clip()
    context.fillStyle = `rgba(40,14,44,${light})`
    const walk = Math.sin(time * (0.36 + guest * 0.05) + guest * 2) * wide * (0.78 - party * 0.6)
    const wave = Math.sin(time * 3 + guest)
    context.beginPath()
    if (guest % 3 === 0) {
      context.arc(walk, -tall * 0.5, wide * 0.17, 0, TAU)
      context.ellipse(walk, 0, wide * 0.26, tall * 0.36, 0, 0, TAU)
      context.moveTo(walk - wide * 0.32, -tall * 0.6)
      context.lineTo(walk, -tall * 0.98)
      context.lineTo(walk + wide * 0.32, -tall * 0.6)
    } else if (guest % 3 === 1) {
      context.arc(walk, -tall * 0.48, wide * 0.18, 0, TAU)
      context.ellipse(walk, 0, wide * 0.24, tall * 0.34, 0, 0, TAU)
      context.moveTo(walk + wide * 0.16, -tall * 0.2)
      context.lineTo(walk + wide * 0.42, -tall * (0.6 + wave * 0.12))
      context.lineTo(walk + wide * 0.5, -tall * (0.56 + wave * 0.12))
      context.lineTo(walk + wide * 0.2, -tall * 0.08)
    } else {
      context.ellipse(walk, 0, wide * 0.3, tall * 0.42, 0, 0, TAU)
      context.arc(walk + wide * 0.16, -tall * 0.42, wide * 0.2, 0, TAU)
      context.moveTo(walk + wide * 0.02, -tall * 0.5)
      context.lineTo(walk + wide * 0.06, -tall * 0.78)
      context.lineTo(walk + wide * 0.18, -tall * 0.56)
      context.lineTo(walk + wide * 0.3, -tall * 0.78)
      context.lineTo(walk + wide * 0.34, -tall * 0.48)
    }
    context.fill()
    context.restore()
    context.strokeStyle = '#160a26'
    context.lineWidth = 3
    arch()
    context.stroke()
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -tall * 0.92)
    context.moveTo(-wide / 2, -tall * 0.46)
    context.lineTo(wide / 2, -tall * 0.46)
    context.stroke()
    context.restore()
  })
  for (let puff = 0; puff < 7; puff += 1) {
    const life = wrap(time * 0.13 + puff / 7)
    drawGlow(context, -40 + Math.sin(life * 5 + puff) * 9 + life * 44, -266 - life * 120, 12 + life * 34, '#a98fd0', Math.sin(life * Math.PI) * 0.4, false)
  }
  context.restore()
}

function drawBat(context: Context, x: number, y: number, size: number, phase: number, turn: number) {
  const flap = Math.sin(phase)
  const tip = -flap * size * 0.7
  context.save()
  context.translate(x, y + flap * size * 0.12)
  context.rotate(turn)
  context.fillStyle = '#1a0b2c'
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(0, -size * 0.2)
    context.quadraticCurveTo(side * size * 0.6, tip - size * 0.6, side * size * 1.5, tip)
    context.quadraticCurveTo(side * size * 1.15, tip * 0.7 + size * 0.02, side * size * 1.02, tip * 0.6 + size * 0.34)
    context.quadraticCurveTo(side * size * 0.78, tip * 0.4 + size * 0.04, side * size * 0.56, tip * 0.3 + size * 0.36)
    context.quadraticCurveTo(side * size * 0.36, size * 0.1, 0, size * 0.36)
  })
  context.fill()
  context.beginPath()
  context.ellipse(0, 0, size * 0.21, size * 0.36, 0, 0, TAU)
  context.moveTo(-size * 0.2, -size * 0.2)
  context.lineTo(-size * 0.17, -size * 0.58)
  context.lineTo(0, -size * 0.32)
  context.lineTo(size * 0.17, -size * 0.58)
  context.lineTo(size * 0.2, -size * 0.2)
  context.fill()
  context.restore()
}

/** Fantasma camarada: a barra do pano ondula e fica para trás do movimento. */
function drawGhost(context: Context, x: number, y: number, size: number, time: number, facing: number, mood: number, party: number, boo: number) {
  drawGlow(context, x, y, size * 2, '#b9a4ff', 0.34)
  context.save()
  context.translate(x, y)
  context.rotate(facing * 0.08 + Math.sin(time * 0.9) * 0.07 + Math.sin(time * 4) * party * 0.16)
  context.scale(facing, 1)
  const cloth = context.createLinearGradient(0, -size, 0, size * 1.5)
  cloth.addColorStop(0, 'rgba(255,252,255,0.97)')
  cloth.addColorStop(0.55, 'rgba(222,208,255,0.88)')
  cloth.addColorStop(1, 'rgba(170,146,244,0.12)')
  const lag = (v: number) => -v * v * size * 0.42 + Math.sin(time * 2.3 - v * 3) * v * size * 0.13
  const arm = (side: number, lift: number) => {
    context.beginPath()
    context.moveTo(side * size * 0.5, -size * 0.15)
    context.quadraticCurveTo(side * size * 1.05, -size * (0.1 + lift), side * size * 1.02, -size * (0.3 + lift))
    context.quadraticCurveTo(side * size * 1.32, -size * (0.05 + lift * 0.6), side * size * 0.95, size * 0.24)
    context.quadraticCurveTo(side * size * 0.7, size * 0.3, side * size * 0.45, size * 0.26)
    context.fill()
  }
  context.fillStyle = cloth
  const swing = Math.sin(time * 1.9) * 0.12
  arm(-1, party * 0.5 + boo * 0.35 - swing)
  context.beginPath()
  context.moveTo(-size * 0.66, 0)
  context.bezierCurveTo(-size * 0.68, -size * 1.28, size * 0.68, -size * 1.28, size * 0.66, 0)
  for (let step = 1; step <= 5; step += 1) {
    const v = step / 5
    context.lineTo(size * (0.66 + v * 0.12) + lag(v), v * size * 1.3)
  }
  for (let step = 0; step <= 24; step += 1) {
    const u = step / 24
    context.lineTo(size * lerp(0.78, -0.78, u) + lag(1), size * (1.32 + Math.abs(Math.sin(u * Math.PI * 4 + time * 1.7)) * 0.2 - Math.sin(time * 2.6 + u * 5) * 0.07))
  }
  for (let step = 5; step >= 0; step -= 1) {
    const v = step / 5
    context.lineTo(-size * (0.66 + v * 0.12) + lag(v), v * size * 1.3)
  }
  context.fill()
  arm(1, party * 0.5 + boo * 0.35 + swing)
  context.strokeStyle = 'rgba(140,116,214,0.35)'
  context.lineWidth = size * 0.035
  context.lineCap = 'round'
  context.beginPath()
  ;[-0.34, 0.02, 0.36].forEach((fold) => {
    context.moveTo(fold * size, size * 0.34)
    context.quadraticCurveTo(fold * size + lag(0.5), size * 0.7, fold * size * 1.1 + lag(0.9), size * 1.08)
  })
  context.stroke()
  const blink = Math.sin(time * 0.9) > 0.97 ? 0.15 : 1
  context.fillStyle = '#2a1546'
  context.beginPath()
  ;[0.02, 0.38].forEach((eye) => {
    context.moveTo(size * eye + size * 0.1, -size * 0.4)
    context.ellipse(size * eye, -size * 0.4, size * 0.1, size * 0.155 * blink * (1 + boo * 0.3), 0, 0, TAU)
  })
  context.fill()
  context.beginPath()
  if (boo > 0.1 || mood === 1) context.ellipse(size * 0.2, -size * 0.08, size * (0.1 + boo * 0.1), size * (0.12 + boo * 0.16), 0, 0, TAU)
  else {
    context.moveTo(0, -size * 0.17)
    context.quadraticCurveTo(size * 0.2, size * (0.12 + party * 0.1), size * 0.42, -size * 0.17)
    context.quadraticCurveTo(size * 0.2, -size * 0.06, 0, -size * 0.17)
  }
  context.fill()
  context.fillStyle = 'rgba(255,128,170,0.5)'
  context.beginPath()
  context.ellipse(-size * 0.12, -size * 0.18, size * 0.1, size * 0.06, 0, 0, TAU)
  context.ellipse(size * 0.52, -size * 0.18, size * 0.08, size * 0.06, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(size * 0.05, -size * 0.46, size * 0.035 * blink, 0, TAU)
  context.arc(size * 0.41, -size * 0.46, size * 0.035 * blink, 0, TAU)
  context.fill()
  context.restore()
}

/** Bruxa na vassoura, com capa ao vento e um rastro de faíscas. */
function drawWitch(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, progress: number, facing: number) {
  const size = 150 * scale
  const path = (value: number) => {
    const u = facing > 0 ? value : 1 - value
    return [lerp(-size * 1.4, width + size * 1.4, u), height * 0.2 + Math.sin(value * 8.5) * height * 0.055 - Math.sin(value * Math.PI) * height * 0.04] as const
  }
  const [x, y] = path(progress)
  const [aheadX, aheadY] = path(progress + 0.01)
  for (let spark = 2; spark < 42; spark += 1) {
    const [trailX, trailY] = path(progress - spark * 0.0062)
    const fade = 1 - spark / 42
    const spread = (1 - fade) * 34 * scale
    drawGlow(context, trailX - facing * size * 0.62 + Math.sin(spark * 5.3) * spread * 0.5, trailY + size * 0.05 + Math.cos(spark * 7.1 + time) * spread, (5 + fade * 15) * scale, ['#ffd34d', '#b18cff', '#8dff8a'][spark % 3], fade * (0.75 + Math.sin(time * 5 + spark) * 0.2))
  }
  context.save()
  context.translate(x, y)
  context.scale(facing, 1)
  context.rotate(Math.atan2(aheadY - y, Math.abs(aheadX - x)) * 0.6 - 0.06)
  context.lineCap = 'round'
  context.fillStyle = '#9a4fe0'
  context.beginPath()
  context.moveTo(size * 0.06, -size * 0.27)
  context.quadraticCurveTo(-size * 0.2, -size * 0.34 + Math.sin(time * 5) * size * 0.04, -size * 0.56, -size * 0.2 + Math.sin(time * 5 - 1) * size * 0.07)
  context.quadraticCurveTo(-size * 0.44, -size * 0.08, -size * 0.5, size * 0.02 + Math.sin(time * 5 - 1.5) * size * 0.05)
  context.quadraticCurveTo(-size * 0.2, -size * 0.02, -size * 0.04, 0)
  context.fill()
  context.strokeStyle = '#a5652e'
  context.lineWidth = size * 0.034
  context.beginPath()
  context.moveTo(-size * 0.5, size * 0.07)
  context.lineTo(size * 0.62, -size * 0.03)
  context.stroke()
  context.fillStyle = '#e2a23f'
  context.beginPath()
  context.moveTo(-size * 0.44, size * 0.03)
  context.quadraticCurveTo(-size * 0.66, -size * 0.06, -size * 0.86, size * (0.02 + Math.sin(time * 6) * 0.02))
  context.lineTo(-size * 0.8, size * 0.09)
  context.lineTo(-size * 0.88, size * 0.16)
  context.quadraticCurveTo(-size * 0.62, size * 0.2, -size * 0.44, size * 0.11)
  context.fill()
  context.fillStyle = '#8a3a1c'
  context.fillRect(-size * 0.5, size * 0.02, size * 0.045, size * 0.1)
  const pose: Pose = { lean: 0.3 + Math.sin(time * 2) * 0.03, hip: 0, armL: [0.95, 0.35], armR: [0.8, 0.4], legL: [0.95, -1.35], legR: [0.7, -1.2] }
  drawFigure(context, 0, size * 0.51, size, pose, { skin: '#a9d18a', hair: '#e06a2a', shirt: '#6b35c4', shorts: '#6b35c4', socks: '#9fe06a', shoes: '#ff8c2b', sleeve: 'long' })
  context.fillStyle = '#6b35c4'
  context.beginPath()
  context.moveTo(-size * 0.09, -size * 0.06)
  context.quadraticCurveTo(size * 0.12, -size * 0.09, size * 0.24, size * 0.1)
  context.quadraticCurveTo(size * 0.06, size * 0.19, -size * 0.12, size * 0.12)
  context.fill()
  context.translate(Math.sin(pose.lean) * size * 0.4, -Math.cos(pose.lean) * size * 0.4)
  context.strokeStyle = '#e06a2a'
  context.lineWidth = size * 0.04
  context.beginPath()
  for (let lock = 0; lock < 4; lock += 1) {
    context.moveTo(-size * 0.03, size * (lock * 0.02 - 0.02))
    context.quadraticCurveTo(-size * 0.14, size * (lock * 0.03) + Math.sin(time * 5 + lock) * size * 0.03, -size * 0.25, size * (lock * 0.045 - 0.02) + Math.sin(time * 5 + lock - 1) * size * 0.03)
  }
  context.stroke()
  context.fillStyle = '#a9d18a'
  context.beginPath()
  context.moveTo(size * 0.045, -size * 0.02)
  context.lineTo(size * 0.12, size * 0.02)
  context.lineTo(size * 0.04, size * 0.03)
  context.fill()
  context.fillStyle = '#1a0b30'
  context.beginPath()
  context.arc(size * 0.04, -size * 0.015, size * 0.011, 0, TAU)
  context.fill()
  drawHat(context, 0, -size * 0.045, size * 0.17, '#6b35c4', '#ff8c2b', Math.sin(time * 3) * 0.1)
  context.restore()
}

function drawHat(context: Context, x: number, y: number, size: number, color: string, band: string, bend: number) {
  context.save()
  context.translate(x, y)
  context.rotate(-0.12)
  context.fillStyle = color
  context.beginPath()
  context.ellipse(0, 0, size, size * 0.2, 0, 0, TAU)
  context.moveTo(-size * 0.5, 0)
  context.quadraticCurveTo(-size * 0.24, -size * 0.8, -size * (0.42 + bend), -size * 1.5)
  context.quadraticCurveTo(size * 0.28, -size * 0.95, size * 0.5, 0)
  context.fill()
  context.fillStyle = band
  context.beginPath()
  context.moveTo(-size * 0.49, -size * 0.04)
  context.quadraticCurveTo(0, size * 0.12, size * 0.49, -size * 0.04)
  context.lineTo(size * 0.42, -size * 0.26)
  context.quadraticCurveTo(0, -size * 0.12, -size * 0.41, -size * 0.26)
  context.fill()
  context.restore()
}

/** Gata na cerca: rabo em S, orelha que treme e piscadas lentas. */
function drawCat(context: Context, x: number, y: number, size: number, time: number, party: number) {
  context.save()
  context.translate(x, y)
  const color = '#120720'
  context.strokeStyle = color
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = size * 0.085
  context.beginPath()
  context.moveTo(size * 0.2, -size * 0.06)
  for (let step = 1; step <= 14; step += 1) {
    const u = step / 14
    context.lineTo(size * (0.2 + Math.sin(u * 2.4) * 0.3) + Math.sin(time * 1.7 - u * 3.4) * u * size * (0.17 + party * 0.1), size * (-0.06 + u * 0.72) - u * u * size * party * 0.7)
  }
  context.stroke()
  const breath = Math.sin(time * 1.4) * size * 0.012
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-size * 0.2, 0)
  context.bezierCurveTo(-size * 0.24, -size * 0.3, -size * 0.14, -size * 0.5 - breath, -size * 0.04, -size * 0.6 - breath)
  context.lineTo(size * 0.1, -size * 0.56 - breath)
  context.bezierCurveTo(size * 0.26, -size * 0.42, size * 0.32, -size * 0.14, size * 0.24, 0)
  context.closePath()
  context.fill()
  context.translate(-size * 0.04, -size * 0.68 - breath)
  context.rotate(Math.sin(time * 0.6) * 0.14)
  const ear = Math.sin(time * 1.3) > 0.93 ? size * 0.03 : 0
  context.beginPath()
  context.ellipse(0, 0, size * 0.19, size * 0.16, 0, 0, TAU)
  context.moveTo(-size * 0.18, -size * 0.04)
  context.lineTo(-size * 0.17, -size * 0.28)
  context.lineTo(-size * 0.03, -size * 0.14)
  context.lineTo(size * 0.03, -size * 0.14)
  context.lineTo(size * 0.17 + ear, -size * 0.28 + ear)
  context.lineTo(size * 0.18, -size * 0.04)
  context.fill()
  context.strokeStyle = 'rgba(190,150,240,0.5)'
  context.lineWidth = size * 0.012
  context.beginPath()
  ;[-1, 1].forEach((side) => [0.03, 0.065].forEach((drop) => {
    context.moveTo(side * size * 0.08, size * drop)
    context.lineTo(side * size * 0.27, size * (drop * 1.6 - 0.02))
  }))
  context.stroke()
  const open = clamp((1 - Math.sin(time * 0.8) ** 40) * 1.2)
  ;[-1, 1].forEach((side) => {
    drawGlow(context, side * size * 0.075, -size * 0.015, size * 0.11, '#b7ff5a', 0.55 * open)
    context.fillStyle = '#c9ff66'
    context.beginPath()
    context.ellipse(side * size * 0.075, -size * 0.015, size * 0.045, size * 0.05 * open, side * 0.2, 0, TAU)
    context.fill()
    context.fillStyle = color
    context.beginPath()
    context.ellipse(side * size * 0.075, -size * 0.015, size * 0.011, size * 0.042 * open, 0, 0, TAU)
    context.fill()
  })
  context.restore()
}

function drawSpider(context: Context, x: number, top: number, drop: number, size: number, time: number) {
  const atX = x + Math.sin(time * 0.9) * size * 0.8
  const y = top + drop
  context.strokeStyle = 'rgba(226,210,255,0.55)'
  context.lineWidth = Math.max(1, size * 0.08)
  context.beginPath()
  context.moveTo(x, top)
  context.lineTo(atX, y)
  context.stroke()
  context.strokeStyle = '#120720'
  context.lineWidth = size * 0.16
  context.lineCap = 'round'
  context.beginPath()
  for (let leg = 0; leg < 4; leg += 1) {
    ;[-1, 1].forEach((side) => {
      const lift = Math.sin(time * 4 + leg * 1.4 + side) * size * 0.14
      context.moveTo(atX, y)
      context.lineTo(atX + side * size * (1 + leg * 0.14), y - size * (0.9 - leg * 0.5) + lift)
      context.lineTo(atX + side * size * (1.35 + leg * 0.1), y - size * (0.2 - leg * 0.55) + lift)
    })
  }
  context.stroke()
  context.fillStyle = '#120720'
  context.beginPath()
  context.ellipse(atX, y + size * 0.3, size * 0.66, size * 0.78, 0, 0, TAU)
  context.arc(atX, y - size * 0.5, size * 0.42, 0, TAU)
  context.fill()
  context.fillStyle = '#ff8c2b'
  context.beginPath()
  context.arc(atX - size * 0.16, y - size * 0.55, size * 0.1, 0, TAU)
  context.arc(atX + size * 0.16, y - size * 0.55, size * 0.1, 0, TAU)
  context.fill()
}

/** Mão da frente de uma figura, para pendurar o balde de doces. */
function handOf(x: number, y: number, size: number, pose: Pose) {
  const total = pose.armL[0] + pose.armL[1]
  return [
    x + (Math.sin(pose.lean) * 0.3 + (Math.sin(pose.armL[0]) + Math.sin(total)) * 0.15) * size,
    y + (-0.5 + pose.hip - Math.cos(pose.lean) * 0.3 + 0.03 + (Math.cos(pose.armL[0]) + Math.cos(total)) * 0.15) * size,
  ] as const
}

function drawBucket(context: Context, x: number, y: number, size: number, swing: number) {
  context.save()
  context.translate(x, y)
  context.rotate(swing)
  context.strokeStyle = '#2a1238'
  context.lineWidth = size * 0.1
  context.beginPath()
  context.arc(0, size * 0.62, size * 0.52, Math.PI * 1.1, Math.PI * 1.9)
  context.stroke()
  CANDY.slice(0, 3).forEach((color, index) => {
    context.fillStyle = color
    context.beginPath()
    context.arc((index - 1) * size * 0.3, size * 0.5, size * 0.2, 0, TAU)
    context.fill()
  })
  context.fillStyle = PUMPKIN
  context.beginPath()
  context.ellipse(0, size * 0.98, size * 0.62, size * 0.5, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#3a1226'
  context.beginPath()
  context.moveTo(-size * 0.32, size * 0.92)
  context.lineTo(-size * 0.2, size * 0.7)
  context.lineTo(-size * 0.08, size * 0.92)
  context.moveTo(size * 0.08, size * 0.92)
  context.lineTo(size * 0.2, size * 0.7)
  context.lineTo(size * 0.32, size * 0.92)
  context.moveTo(-size * 0.32, size * 1.06)
  context.quadraticCurveTo(0, size * 1.42, size * 0.32, size * 1.06)
  context.fill()
  context.restore()
}

/** Desfile de fantasias; cada um tem o seu jeito de andar. */
function drawParade(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, party: number, oops: number) {
  const speed = 47 * scale
  const gap = 142 * scale
  const count = 7
  const span = Math.max(width + 220 * scale, gap * count)
  for (let index = 0; index < count; index += 1) {
    const x = wrap(width * 0.74 + time * speed - index * gap, span) - 110 * scale
    const size = [172, 122, 134, 116, 124, 138, 118][index] * scale
    const phase = (time * speed * TAU) / (0.92 * size) + index
    const beat = Math.abs(Math.sin(time * 5 + index))
    const y = height * 0.893 + (index % 2) * 7 * scale - beat * party * 24 * scale
    const walk = walkPose(phase)
    const cheer = (pose: Pose): Pose => party < 0.05 ? pose : { ...pose, armR: [lerp(pose.armR[0], -2.6, party), lerp(pose.armR[1], -0.2, party)] }
    context.fillStyle = 'rgba(10,3,24,0.4)'
    context.beginPath()
    context.ellipse(x, height * 0.895 + (index % 2) * 7 * scale, size * 0.2, size * 0.025, 0, 0, TAU)
    context.fill()
    const carry: Pose = cheer({ ...walk, armL: [0.55 + Math.sin(phase) * 0.12, 0.5] })
    const swing = Math.sin(phase + 0.8) * 0.2
    if (index === 0) {
      const pop = oops > 0 ? Math.sin(clamp(oops / 2.6) * Math.PI) : 0
      drawSkeleton(context, x, y, size, cheer({ ...walk, hip: walk.hip * 1.6, lean: 0.02 + Math.sin(phase * 2) * 0.03 }), pop, time)
    } else if (index === 1) {
      drawCape(context, x, y, size, time, '#6a2fc0', walk.lean)
      drawFigure(context, x, y, size, carry, { skin: '#e9bd94', hair: '#c4562a', shirt: '#35185f', shorts: '#35185f', socks: '#8ddf5a', shoes: '#140824', sleeve: 'long' })
      drawHat(context, x + Math.sin(carry.lean) * size * 0.45, y - size * 0.965 + carry.hip * size, size * 0.17, '#35185f', '#8ddf5a', Math.sin(phase) * 0.08)
      const [handX, handY] = handOf(x, y, size, carry)
      drawBucket(context, handX, handY, size * 0.13, swing)
    } else if (index === 2) {
      // Zumbi: braços esticados e uma perna que arrasta.
      const limp: Pose = { lean: 0.12 + Math.sin(phase) * 0.09, hip: walk.hip, armL: [1.5 + Math.sin(phase) * 0.12, 0.1 + party * 0.9], armR: [1.62 - Math.sin(phase) * 0.12, -0.12], legL: walk.legL, legR: [walk.legR[0] * 0.6, walk.legR[1] * 0.25] }
      drawFigure(context, x, y, size, limp, { skin: '#8fc27a', hair: '#2b3a22', shirt: '#5c7f9c', shorts: '#6b4a34', shoes: '#241626' })
      context.fillStyle = '#8fc27a'
      context.beginPath()
      context.arc(x + size * 0.03, y - size * 0.62, size * 0.024, 0, TAU)
      context.arc(x - size * 0.02, y - size * 0.7, size * 0.018, 0, TAU)
      context.fill()
      drawEyes(context, x + Math.sin(limp.lean) * size * 0.4 + size * 0.035, y - size * 0.9, size * 0.022, '#fff6c9')
    } else if (index === 3) {
      drawFigure(context, x, y, size, walk, { skin: '#c98f62', shirt: '#efe8ff', shorts: '#4b3a7a', shoes: '#ff5fa2' })
      drawSheet(context, x, y + walk.hip * size, size, phase)
    } else if (index === 4) {
      drawFigure(context, x, y, size, carry, { skin: '#8a5836', hair: '#1d1114', shirt: '#3f8a3a', shorts: '#3f8a3a', shoes: '#2a1238', sleeve: 'long' })
      context.fillStyle = PUMPKIN
      context.beginPath()
      ;[-0.12, 0.12, 0].forEach((side) => {
        context.moveTo(x + side * size + size * 0.13, y - size * 0.6)
        context.ellipse(x + side * size, y - size * 0.6, size * 0.13, size * 0.2, 0, 0, TAU)
      })
      context.fill()
      context.strokeStyle = '#b8500e'
      context.lineWidth = size * 0.014
      context.beginPath()
      context.ellipse(x, y - size * 0.6, size * 0.1, size * 0.2, 0, 0, TAU)
      context.stroke()
      context.fillStyle = '#3f8a3a'
      context.beginPath()
      context.ellipse(x, y - size * 0.97, size * 0.075, size * 0.035, 0, 0, TAU)
      context.rect(x - size * 0.014, y - size * 1.05, size * 0.028, size * 0.08)
      context.fill()
      const [handX, handY] = handOf(x, y, size, carry)
      drawBucket(context, handX, handY, size * 0.13, swing)
    } else if (index === 5) {
      const stiff: Pose = cheer({ ...walk, armL: [1.35 + Math.sin(phase) * 0.1, 0.15] })
      drawFigure(context, x, y, size, stiff, { skin: '#eee3c8', hair: '#eee3c8', shirt: '#eee3c8', shorts: '#e4d7b8', socks: '#eee3c8', shoes: '#d8c9a5', sleeve: 'long' })
      context.strokeStyle = 'rgba(130,104,86,0.6)'
      context.lineWidth = size * 0.012
      context.beginPath()
      for (let wrapLine = 0; wrapLine < 9; wrapLine += 1) {
        const lineY = y + stiff.hip * size - size * (0.5 + wrapLine * 0.052)
        const half = wrapLine > 6 ? 0.05 : 0.075
        context.moveTo(x - size * half, lineY)
        context.lineTo(x + size * half, lineY - size * 0.02 * (wrapLine % 2 ? 1 : -1))
      }
      context.stroke()
      context.strokeStyle = '#eee3c8'
      context.lineWidth = size * 0.028
      context.beginPath()
      context.moveTo(x - size * 0.06, y - size * 0.52)
      context.quadraticCurveTo(x - size * 0.2, y - size * 0.5 + Math.sin(time * 4) * size * 0.04, x - size * 0.32, y - size * 0.42 + Math.sin(time * 4 - 1) * size * 0.06)
      context.stroke()
      context.fillStyle = '#2a1238'
      context.fillRect(x + size * 0.005, y - size * 0.93, size * 0.065, size * 0.035)
      drawEyes(context, x + size * 0.042, y - size * 0.912, size * 0.014, '#ffd34d')
    } else {
      drawCape(context, x, y, size, time, '#a3203a', walk.lean)
      drawFigure(context, x, y, size, carry, { skin: '#f3e4e4', hair: '#120720', shirt: '#ffffff', shorts: '#1c1028', socks: '#1c1028', shoes: '#120720', sleeve: 'long' })
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.moveTo(x + size * 0.035, y - size * 0.862)
      context.lineTo(x + size * 0.044, y - size * 0.835)
      context.lineTo(x + size * 0.053, y - size * 0.862)
      context.fill()
      drawEyes(context, x + size * 0.04, y - size * 0.912, size * 0.012, '#c22040')
      const [handX, handY] = handOf(x, y, size, carry)
      drawBucket(context, handX, handY, size * 0.13, swing)
    }
  }
}

function drawEyes(context: Context, x: number, y: number, size: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x - size, y, size, 0, TAU)
  context.arc(x + size * 1.6, y, size, 0, TAU)
  context.fill()
}

function drawCape(context: Context, x: number, y: number, size: number, time: number, color: string, lean: number) {
  const flow = Math.sin(time * 3.4) * size * 0.045
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x + Math.sin(lean) * size * 0.3 + size * 0.05, y - size * 0.81)
  context.quadraticCurveTo(x - size * 0.2, y - size * 0.6, x - size * 0.33 + flow, y - size * 0.18)
  context.quadraticCurveTo(x - size * 0.16, y - size * 0.24 - flow * 0.5, x + size * 0.05, y - size * 0.2)
  context.fill()
}

/** Criança de lençol: só os pés aparecem. */
function drawSheet(context: Context, x: number, y: number, size: number, phase: number) {
  const sway = Math.sin(phase) * size * 0.035
  context.fillStyle = '#f7f2ff'
  context.beginPath()
  context.moveTo(x - size * 0.1, y - size * 0.86)
  context.bezierCurveTo(x - size * 0.1, y - size * 1.05, x + size * 0.13, y - size * 1.05, x + size * 0.12, y - size * 0.86)
  context.quadraticCurveTo(x + size * 0.17, y - size * 0.5, x + size * 0.23 + sway, y - size * 0.13)
  for (let fold = 0; fold < 5; fold += 1) {
    const from = lerp(0.23, -0.25, (fold + 0.5) / 5)
    const to = lerp(0.23, -0.25, (fold + 1) / 5)
    context.quadraticCurveTo(x + size * from + sway, y - size * (0.05 + (fold % 2) * 0.03), x + size * to + sway, y - size * 0.13)
  }
  context.quadraticCurveTo(x - size * 0.16, y - size * 0.5, x - size * 0.1, y - size * 0.86)
  context.fill()
  context.fillStyle = 'rgba(120,96,190,0.2)'
  context.beginPath()
  context.moveTo(x - size * 0.1, y - size * 0.84)
  context.quadraticCurveTo(x - size * 0.06, y - size * 0.5, x - size * 0.1 + sway, y - size * 0.12)
  context.lineTo(x - size * 0.25 + sway, y - size * 0.13)
  context.quadraticCurveTo(x - size * 0.16, y - size * 0.5, x - size * 0.1, y - size * 0.84)
  context.fill()
  context.fillStyle = '#2a1546'
  context.beginPath()
  context.ellipse(x + size * 0.015, y - size * 0.88, size * 0.022, size * 0.032, 0, 0, TAU)
  context.ellipse(x + size * 0.08, y - size * 0.88, size * 0.02, size * 0.032, 0, 0, TAU)
  context.fill()
}

/** Esqueleto articulado; no erro a cabeça salta e volta para o lugar. */
function drawSkeleton(context: Context, x: number, y: number, size: number, pose: Pose, pop: number, time: number) {
  const bone = '#fbf3df'
  const back = '#b9a9c9'
  context.save()
  context.translate(x, y - size * 0.5 + pose.hip * size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const segment = (fromX: number, fromY: number, angle: number, length: number, color: string) => {
    const toX = fromX + Math.sin(angle) * length
    const toY = fromY + Math.cos(angle) * length
    context.strokeStyle = color
    context.lineWidth = size * 0.028
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.lineTo(toX, toY)
    context.stroke()
    context.fillStyle = color
    context.beginPath()
    context.arc(fromX, fromY, size * 0.025, 0, TAU)
    context.arc(toX, toY, size * 0.025, 0, TAU)
    context.fill()
    return [toX, toY] as const
  }
  const leg = ([hip, knee]: [number, number], color: string) => {
    const [kneeX, kneeY] = segment(0, 0, hip, size * 0.24, color)
    const [footX, footY] = segment(kneeX, kneeY, hip + knee, size * 0.24, color)
    segment(footX, footY, hip + knee + Math.PI / 2 - 0.1, size * 0.075, color)
  }
  const shoulderX = Math.sin(pose.lean) * size * 0.29
  const shoulderY = -Math.cos(pose.lean) * size * 0.29
  const arm = ([shoulder, elbow]: [number, number], color: string) => {
    const [elbowX, elbowY] = segment(shoulderX, shoulderY, shoulder, size * 0.15, color)
    const [handX, handY] = segment(elbowX, elbowY, shoulder + elbow, size * 0.15, color)
    ;[-0.5, 0, 0.5].forEach((finger) => {
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + Math.sin(shoulder + elbow + finger) * size * 0.05, handY + Math.cos(shoulder + elbow + finger) * size * 0.05)
      context.lineWidth = size * 0.012
      context.stroke()
    })
  }
  leg(pose.legR, back)
  arm(pose.armR, back)
  leg(pose.legL, bone)
  context.save()
  context.rotate(pose.lean)
  context.strokeStyle = bone
  context.lineWidth = size * 0.026
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, -size * 0.35)
  context.moveTo(-size * 0.06, -size * 0.01)
  context.quadraticCurveTo(0, size * 0.045, size * 0.06, -size * 0.01)
  context.stroke()
  context.lineWidth = size * 0.02
  context.beginPath()
  for (let rib = 0; rib < 5; rib += 1) {
    const ribY = -size * (0.29 - rib * 0.042)
    const half = size * (0.085 - rib * 0.007)
    context.moveTo(-half, ribY + size * 0.012)
    context.quadraticCurveTo(0, ribY - size * 0.022, half, ribY + size * 0.012)
  }
  context.stroke()
  context.translate(size * 0.01 + pop * size * 0.1, -size * 0.42 - pop * size * 0.38)
  context.rotate(pop * Math.sin(time * 5) * 0.9 + pose.lean * 0.4)
  context.fillStyle = bone
  context.beginPath()
  context.arc(0, -size * 0.012, size * 0.072, 0, TAU)
  context.fill()
  context.fillRect(-size * 0.03, size * 0.03, size * 0.078, size * 0.045)
  context.fillStyle = '#2a1238'
  context.beginPath()
  context.arc(size * 0.004, -size * 0.01, size * 0.02, 0, TAU)
  context.arc(size * 0.05, -size * 0.01, size * 0.018, 0, TAU)
  context.moveTo(size * 0.03, size * 0.014)
  context.lineTo(size * 0.02, size * 0.032)
  context.lineTo(size * 0.04, size * 0.032)
  context.fill()
  context.fillRect(-size * 0.02, size * (0.049 + pop * 0.006), size * 0.062, size * (0.007 + pop * 0.014))
  context.fillStyle = '#ff8c2b'
  context.beginPath()
  context.arc(size * 0.006, -size * 0.01, size * 0.007, 0, TAU)
  context.arc(size * 0.052, -size * 0.01, size * 0.007, 0, TAU)
  context.fill()
  context.restore()
  arm(pose.armL, bone)
  context.restore()
}

function paintPumpkin(context: Context) {
  const lobe = (x: number, wide: number, color: string) => {
    const skin = context.createRadialGradient(x - wide * 0.2, -14, 4, x, 8, 58)
    skin.addColorStop(0, shade(color, 0.28))
    skin.addColorStop(0.6, color)
    skin.addColorStop(1, shade(color, -0.45))
    context.fillStyle = skin
    context.beginPath()
    context.ellipse(x, 10, wide, 46, 0, 0, TAU)
    context.fill()
  }
  lobe(-38, 26, '#d8620f')
  lobe(38, 26, '#d8620f')
  lobe(-21, 28, '#e86f14')
  lobe(21, 28, '#e86f14')
  lobe(0, 27, PUMPKIN)
  context.strokeStyle = '#4f8a35'
  context.lineCap = 'round'
  context.lineWidth = 12
  context.beginPath()
  context.moveTo(0, -34)
  context.quadraticCurveTo(-1, -50, 12, -58)
  context.stroke()
  context.lineWidth = 3.5
  context.beginPath()
  context.moveTo(2, -38)
  context.bezierCurveTo(26, -56, 34, -36, 46, -48)
  context.stroke()
}

/** Abóbora acesa: a luz do rosto oscila sem piscar. */
function drawPumpkin(context: Context, x: number, y: number, size: number, press: number, time: number, index: number, party: number, accent: number, body: ReturnType<typeof createSprite>) {
  const flame = 0.88 + Math.sin(time * 3.1 + index * 2) * 0.1 + Math.sin(time * 7.3 + index) * 0.05 + (party + accent) * 0.12
  drawGlow(context, x, y - 26 * size, 118 * size * (0.9 + flame * 0.2), '#ff8a24', 0.42 * flame)
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 1.2 + index) * 0.03 + party * Math.sin(time * 5 + index) * 0.09)
  context.scale(1 + press, 1 - press)
  body(context, 0, -50 * size, size)
  context.scale(size, size)
  context.translate(0, -40)
  context.beginPath()
  const eyes = index % 3
  ;[-1, 1].forEach((side) => {
    if (eyes === 0) {
      context.moveTo(side * 31, -4)
      context.lineTo(side * 19, -22)
      context.lineTo(side * 8, -3)
    } else if (eyes === 1) {
      context.moveTo(side * 19 + 10, -11)
      context.ellipse(side * 19, -11, 9.5, 11.5, 0, 0, TAU)
    } else {
      context.moveTo(side * 32, -17)
      context.quadraticCurveTo(side * 21, -5, side * 7, -9)
      context.quadraticCurveTo(side * 17, 5, side * 32, -17)
    }
  })
  context.moveTo(-5, 5)
  context.lineTo(0, -4)
  context.lineTo(5, 5)
  const grin = 14 + party * 9
  context.moveTo(-34, 10)
  context.quadraticCurveTo(0, 10 + grin * 0.75, 34, 10)
  context.quadraticCurveTo(24, 16 + grin, 11, 17 + grin)
  context.lineTo(9, 10 + grin)
  context.lineTo(-3, 11 + grin)
  context.lineTo(-5, 18 + grin)
  context.quadraticCurveTo(-26, 14 + grin, -34, 10)
  context.fillStyle = '#5a1c08'
  context.fill()
  context.translate(1.5, 1.5)
  context.fillStyle = `rgba(255,${Math.round(196 + flame * 32)},96,${clamp(flame)})`
  context.fill()
  context.restore()
  drawGlow(context, x, y - 38 * size, 46 * size, '#ffcf6a', 0.4 * flame)
}

function drawCandy(context: Context, x: number, y: number, size: number, turn: number, color: string, round: boolean) {
  context.save()
  context.translate(x, y)
  context.rotate(turn)
  if (round) {
    context.fillStyle = shade(color, 0.3)
    context.beginPath()
    ;[-1, 1].forEach((side) => {
      context.moveTo(side * size * 0.7, 0)
      context.lineTo(side * size * 1.7, -size * 0.65)
      context.lineTo(side * size * 1.7, size * 0.65)
    })
    context.fill()
    context.fillStyle = color
    context.beginPath()
    context.ellipse(0, 0, size, size * 0.74, 0, 0, TAU)
    context.fill()
    context.fillStyle = withAlpha('#ffffff', 0.65)
    context.fillRect(-size * 0.15, -size * 0.7, size * 0.3, size * 1.4)
  } else {
    // Doce de milho em três cores.
    ;[[1, 0.45, '#ffd34d'], [0.45, -0.15, '#ff8c2b'], [-0.15, -0.95, '#fff7e6']].forEach(([from, to, tone]) => {
      const half = (v: number) => size * (0.3 + (v + 0.95) * 0.32)
      context.fillStyle = tone as string
      context.beginPath()
      context.moveTo(-half(from as number), (from as number) * size)
      context.lineTo(half(from as number), (from as number) * size)
      context.lineTo(half(to as number), (to as number) * size)
      context.lineTo(-half(to as number), (to as number) * size)
      context.fill()
    })
  }
  context.restore()
}
