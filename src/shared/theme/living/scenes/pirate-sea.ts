import { blendPose, createClouds, createFlag, createLayer, createSprite, drawFigure, drawGlow, fillGradient, shade, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { bendJoint, createMist, createSparks, createStars, createSwell, drawFoam, drawSplash, drawWing, paintShape, reach, sceneScale, traceTaper, type Point } from './adventure-kit'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const MOON = '#e8fff2'
const RIM = '#a8f0e0'
const GOLD = '#ffcf5a'

const sea = createSwell([
  [0.505, 2.5, 90, 0.5, '#4fa3a0', '#2f7f84'],
  [0.535, 5, 150, 0.6, '#3a8e90', '#236a72'],
  [0.585, 11, 230, 0.7, '#2b7a80', '#185660'],
  [0.655, 19, 330, 0.8, '#206872', '#0f444f'],
  [0.735, 27, 440, 0.9, '#185560', '#0a343f'],
  [0.825, 33, 560, 1, '#124550', '#06232d'],
], { crest: RIM, foam: 'rgba(235,255,248,0.75)', glint: MOON, glintX: 0.4 })
const CONSTELLATIONS: ReadonlyArray<readonly [number, number, number, ReadonlyArray<Point>, ReadonlyArray<readonly [number, number]>]> = [
  // Navio, âncora e peixe
  [0.55, 0.1, 0.13, [[0, 0.6], [0.2, 0.85], [0.8, 0.85], [1, 0.6], [0.5, 0.6], [0.5, 0], [0.85, 0.45]], [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 4]]],
  [0.86, 0.06, 0.12, [[0.5, 0], [0.5, 1], [0.1, 0.65], [0.9, 0.65], [0.25, 0.2], [0.75, 0.2]], [[0, 1], [1, 2], [1, 3], [4, 5]]],
  [0.04, 0.07, 0.1, [[0, 0.5], [0.35, 0.2], [0.75, 0.5], [0.35, 0.8], [1, 0.2], [1, 0.8]], [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5], [5, 2]]],
]

type Hull = { wood: string; trim: string; sail: string; stripe?: string; light: string; torn?: boolean }
const RAIDER: Hull = { wood: '#6b3f2a', trim: '#e0a548', sail: '#e8dcc0', light: '#ffc45a' }
const RIVAL: Hull = { wood: '#4a2f3c', trim: '#c98a4a', sail: '#d8c8b8', stripe: '#a8323c', light: '#ffb04a' }
const GHOST: Hull = { wood: '#4f9a8c', trim: '#c8ffe4', sail: '#a8f0d4', light: '#d8ffe0', torn: true }

/** Batalha de galeões ao luar: ondas de verdade, navio fantasma, tentáculos e um esqueleto violinista. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent, viewport: initial }) {
    const sky = createLayer(paintSky, 30)
    const shore = createLayer(paintShore, 0)
    const stars = createStars(random, 170, '#d8fff4')
    const clouds = createClouds(random, '#2c5a68', 6, 'rgba(6,24,34,0.5)')
    const fog = createMist(random, '#9fe0d0', 7)
    const sparks = createSparks(random, 300)
    const ghost = createSprite(760, 640, (context) => {
      context.translate(-30, 270)
      drawShip(context, 480, GHOST, 0.6)
    }, 1.4)
    const chest = createSprite(240, 200, paintChest)
    const flag = createFlag(64, 40, paintFlag)
    const pennant = createFlag(64, 22, (context) => {
      context.fillStyle = '#c23a3f'
      context.beginPath()
      context.moveTo(0, 0)
      context.lineTo(64, 11)
      context.lineTo(0, 22)
      context.fill()
    })
    const smoke: Array<{ x: number; y: number; vx: number; age: number; size: number }> = []
    const balls: Array<{ from: Point; to: Point; age: number; ttl: number }> = []
    const coins: Array<{ x: number; y: number; vx: number; vy: number; spin: number; age: number }> = []
    const columns: Array<{ x: number; y: number; age: number; size: number }> = []
    const queue: Array<{ side: number; wait: number; gun: number }> = []
    const tentacles = [
      { x: 0.56, row: 4, long: 250, lag: 0, facing: 1 },
      { x: 0.665, row: 3, long: 230, lag: 1.1, facing: -1 },
      { x: 0.93, row: 4, long: 300, lag: 0.5, facing: -1 },
      { x: 0.03, row: 5, long: 240, lag: 1.8, facing: 1 },
      { x: 0.79, row: 5, long: 180, lag: 2.4, facing: 1 },
    ]

    let view = initial
    let time = 0
    let party = 0
    let slip = 0
    let slap = 0
    let nextVolley = 1.2
    let bolt = -9
    let boltSeed = 0
    let nextBolt = 5
    let nextSound = 3
    let fountain = 0
    let nextCoin = 0

    const ship = (side: number) => {
      const { width, height } = view
      const unit = sceneScale(view)
      const wide = width > height
      const row = side ? 2 : 3
      const x = side ? width * (wide ? 0.815 : 0.86) : width * (wide ? 0.27 : 0.33)
      const size = (side ? 300 : 440) * unit * (wide ? 1 : 0.78)
      const y = sea.at(row, x, time, view)
      const slope = (sea.at(row, x + size * 0.3, time, view) - sea.at(row, x - size * 0.3, time, view)) / (size * 0.6)
      return { x, y: y + size * 0.035, size, facing: side ? -1 : 1, tilt: slope * 0.8 + Math.sin(time * 0.7 + side) * 0.02 }
    }
    const fire = (side: number, gun: number) => {
      const { x, y, size, facing, tilt } = ship(side)
      const rival = ship(side ? 0 : 1)
      const muzzle: Point = [x + facing * (gun * 0.105 - 0.18) * size, y - 0.1 * size + tilt * (gun * 0.105 - 0.18) * size]
      const miss = (random() - 0.5) * rival.size * 0.9
      balls.push({ from: muzzle, to: [rival.x - rival.facing * -rival.size * 0.5 + miss * 0.4, rival.y + rival.size * 0.06], age: 0, ttl: 1.25 + random() * 0.3 })
      const scale = size / 440
      sparks.emit(muzzle[0], muzzle[1], { count: 9, speed: 190 * scale, color: ['#ffd070', '#ff8a3a'], ttl: 0.5, size: 4 * scale, gravity: 20, angle: facing > 0 ? 0 : Math.PI, spread: 0.8 })
      for (let puff = 0; puff < 4 && smoke.length < 46; puff += 1) {
        smoke.push({ x: muzzle[0] + facing * puff * 9 * scale, y: muzzle[1], vx: facing * (54 - puff * 9) * scale, age: 0, size: (24 + random() * 20) * scale })
      }
    }
    const broadside = (rounds: number) => {
      for (let round = 0; round < rounds; round += 1) {
        for (let gun = 0; gun < 5; gun += 1) queue.push({ side: round % 2, gun, wait: round * 0.75 + gun * 0.13 })
      }
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta / 3.6)
        slip = Math.max(0, slip - delta / 2.6)
        slap = Math.max(0, slap - delta / 1.8)
        fountain = Math.max(0, fountain - delta)
        nextSound -= delta
        const unit = sceneScale(view)
        const { width, height } = view

        nextVolley -= delta
        if (nextVolley <= 0) {
          const side = random() < 0.5 ? 0 : 1
          const first = Math.floor(random() * 3)
          for (let gun = 0; gun < 3; gun += 1) queue.push({ side, gun: first + gun, wait: gun * 0.22 })
          nextVolley = 3.2 + random() * 3
          if (nextSound <= 0) {
            emitAudioEvent?.({ cue: 'broadside', x: ship(side).x / width, intensity: 0.35 })
            nextSound = 11
          }
        }
        for (let index = queue.length - 1; index >= 0; index -= 1) {
          queue[index].wait -= delta
          if (queue[index].wait <= 0) {
            fire(queue[index].side, queue[index].gun)
            queue.splice(index, 1)
          }
        }
        for (let index = balls.length - 1; index >= 0; index -= 1) {
          const ball = balls[index]
          ball.age += delta
          if (ball.age < ball.ttl) continue
          columns.push({ x: ball.to[0], y: ball.to[1], age: 0, size: (70 + random() * 40) * unit })
          sparks.emit(ball.to[0], ball.to[1] - 10 * unit, { count: 12, speed: 200 * unit, color: '#c8f4ec', ttl: 0.9, size: 2.6 * unit, gravity: 330 * unit, angle: -Math.PI / 2, spread: 1.1 })
          balls.splice(index, 1)
        }
        for (let index = columns.length - 1; index >= 0; index -= 1) {
          columns[index].age += delta
          if (columns[index].age > 1.1) columns.splice(index, 1)
        }
        for (let index = smoke.length - 1; index >= 0; index -= 1) {
          const puff = smoke[index]
          puff.age += delta
          puff.x += puff.vx * delta
          puff.vx *= Math.exp(-0.9 * delta)
          puff.y -= 13 * unit * delta
          if (puff.age > 3.2) smoke.splice(index, 1)
        }

        nextCoin -= delta
        if (fountain > 0 && nextCoin <= 0 && coins.length < 70) {
          const spot = chestSpot(view)
          for (let index = 0; index < 3; index += 1) {
            coins.push({
              x: spot.x + (random() - 0.5) * 70 * unit, y: spot.y - 80 * unit,
              vx: (random() - 0.34) * 330 * unit, vy: -(330 + random() * 380) * unit, spin: random() * TAU, age: 0,
            })
          }
          nextCoin = 0.075
        }
        for (let index = coins.length - 1; index >= 0; index -= 1) {
          const coin = coins[index]
          coin.age += delta
          coin.vy += 760 * unit * delta
          coin.x += coin.vx * delta
          coin.y += coin.vy * delta
          if (coin.y > height + 30) coins.splice(index, 1)
        }

        nextBolt -= delta
        if (nextBolt <= 0) {
          bolt = time
          boltSeed = random() * 90
          nextBolt = 8 + random() * 7
          if (random() < 0.6) emitAudioEvent?.({ cue: 'thunder', x: 0.7, intensity: 0.22 })
        }
        sparks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          fountain = Math.max(fountain, 0.25)
        }
        if (moment === 'correct' || moment === 'game-end') {
          const finale = moment === 'game-end'
          party = finale ? 2.2 : 1
          fountain = finale ? 6 : 2.4
          broadside(finale ? 8 : 3)
          slip = 0
        }
        if (moment === 'wrong') {
          slip = 1
          slap = 1
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const unit = sceneScale(viewport)
        const wide = width > height
        const sway = Math.sin(time * 0.11)

        sky.draw(context, viewport, sway * 4)
        stars(context, viewport, time, height * 0.46)
        drawConstellations(context, viewport, time, party)
        drawBolt(context, viewport, time - bolt, boltSeed)
        clouds.draw(context, viewport, time * 1.5, height * 0.16, height * 0.38, 0.62, unit * 1.3)

        // Navio fantasma: surge da névoa, cruza devagar e se desfaz.
        const haunt = wrap(time / 27 + 0.16)
        const presence = smoothstep(clamp(haunt * 5)) * smoothstep(clamp((0.8 - haunt) * 5))
        const ghostX = width * lerp(wide ? 0.42 : 0.3, wide ? 0.68 : 0.85, haunt)
        if (presence > 0) {
          const lift = Math.sin(time * 0.8) * 5 * unit
          drawGlow(context, ghostX, height * 0.38, 260 * unit, '#5fe0b0', 0.5 * presence)
          ghost(context, ghostX, sea.at(0, ghostX, time, viewport) - 178 * unit * (wide ? 0.72 : 0.6) + lift, unit * (wide ? 0.72 : 0.6), Math.sin(time * 0.6) * 0.02, presence * 0.78)
        }
        sea.draw(context, viewport, 0, time)
        fog(context, viewport, time, height * 0.44, height * 0.55, 0.85)
        sea.draw(context, viewport, 1, time)
        drawKraken(context, width * (wide ? 0.61 : 0.6), sea.at(2, width * 0.61, time, viewport), 170 * unit, time, party)

        const drawVessel = (side: number) => {
          const { x, y, size, facing, tilt } = ship(side)
          context.save()
          context.translate(x, y)
          context.rotate(tilt)
          context.scale(facing, 1)
          drawShip(context, size, side ? RIVAL : RAIDER, time + side * 2)
          const mast = shipMasts[1]
          if (side) pennant(context, mast[0] * size, -mast[1] * size, size / 330, time, 1.1)
          else {
            flag(context, mast[0] * size, -mast[1] * size, size / 330, time, 1.1)
            drawClimber(context, size, time)
            drawSwinger(context, size, time, party)
          }
          context.restore()
          drawGlow(context, x - facing * size * 0.46, y - size * 0.34, size * 0.16, GOLD, 0.8 + Math.sin(time * 5 + side) * 0.08)
        }
        drawVessel(1)
        sea.draw(context, viewport, 2, time)
        const drawArms = (row: number) => tentacles.forEach((arm, index) => {
          if (arm.row !== row || (!wide && index === 3)) return
          const cycle = Math.sin(time * 0.33 + arm.lag * 1.7)
          const rise = clamp(0.62 + cycle * 0.5 + party * 0.4)
          if (rise < 0.03) return
          const x = arm.x * width
          drawTentacle(context, x, sea.at(row, x, time, viewport) + 34 * unit, arm.long * unit * (0.35 + rise * 0.65), time + arm.lag * 3, arm.facing, party, index === 4 ? slap : 0)
          drawFoam(context, x, sea.at(row, x, time, viewport) + 4 * unit, 46 * unit, time + index)
        })
        drawArms(3)
        drawVessel(0)
        smoke.forEach((puff) => {
          const age = puff.age / 3.2
          drawGlow(context, puff.x, puff.y, puff.size * (0.8 + age * 2.2), '#b8d4d2', 0.75 * (1 - age), false)
        })
        balls.forEach((ball) => {
          const t = ball.age / ball.ttl
          const at = (u: number): Point => [lerp(ball.from[0], ball.to[0], u), lerp(ball.from[1], ball.to[1], u) - Math.sin(u * Math.PI) * height * 0.17]
          for (let step = 5; step > 0; step -= 1) {
            const [tx, ty] = at(Math.max(0, t - step * 0.018))
            drawGlow(context, tx, ty, (13 - step * 1.4) * unit, '#ff9a4a', 0.5)
          }
          const [x, y] = at(t)
          context.fillStyle = '#0c1418'
          context.beginPath()
          context.arc(x, y, 5.5 * unit, 0, TAU)
          context.fill()
        })
        sea.draw(context, viewport, 3, time)
        columns.forEach((column) => drawSplash(context, column.x, column.y, column.size, column.age / 1.1))
        drawArms(4)
        sea.draw(context, viewport, 4, time)
        fog(context, viewport, time * 0.8 + 40, height * 0.66, height * 0.78, 0.3)
        drawArms(5)
        sea.draw(context, viewport, 5, time)

        shore.draw(context, viewport)
        const spot = chestSpot(viewport)
        drawGlow(context, spot.x, spot.y - 74 * unit, (190 + party * 90) * unit, GOLD, 0.5 + Math.sin(time * 2) * 0.05 + party * 0.2)
        chest(context, spot.x, spot.y - 78 * unit, unit)
        for (let index = 0; index < 7; index += 1) {
          const blink = Math.sin(time * 1.7 + index * 2.3)
          if (blink > 0.55) drawTwinkle(context, spot.x + Math.sin(index * 4.1) * 80 * unit, spot.y - (24 + Math.abs(Math.cos(index * 3)) * 62) * unit, (blink - 0.55) * 34 * unit)
        }
        drawFiddler(context, width * (wide ? 0.875 : 0.76), height * (wide ? 0.915 : 0.885), 212 * unit, time, party, slip)
        coins.forEach((coin) => drawCoin(context, coin.x, coin.y, 10 * unit, coin.spin + coin.age * 9))
        drawParrot(context, viewport, time, party, unit)
        sparks.draw(context)
      },
    }
  },
}

function chestSpot({ width, height }: LivingSceneViewport) {
  return width > height ? { x: width * 0.12, y: height * 0.925 } : { x: width * 0.24, y: height * 0.9 }
}

/* ── Céu ──────────────────────────────────────────────────────────────────── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.56, [[0, '#071521'], [0.35, '#12384a'], [0.75, '#2a7078'], [1, '#7cc0ae']])
  const x = width * 0.4
  const y = height * 0.2
  const moon = Math.min(width, height) * 0.105
  drawGlow(context, x, y, moon * 7, '#6fd0c0', 0.5)
  drawGlow(context, x, y, moon * 3, MOON, 0.6)
  const disc = context.createRadialGradient(x - moon * 0.3, y - moon * 0.3, 0, x, y, moon)
  disc.addColorStop(0, '#fffff4')
  disc.addColorStop(1, '#bfe6d8')
  context.fillStyle = disc
  context.beginPath()
  context.arc(x, y, moon, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(100,160,150,0.35)'
  ;[[-0.35, -0.1, 0.22], [0.25, 0.3, 0.27], [0.15, -0.45, 0.14], [-0.15, 0.55, 0.13], [0.55, -0.1, 0.1]].forEach(([cx, cy, r]) => {
    context.beginPath()
    context.arc(x + cx * moon, y + cy * moon, r * moon, 0, TAU)
    context.fill()
  })
  // Rosa dos ventos, como num mapa.
  context.save()
  context.translate(width * 0.72, height * 0.21)
  const rose = Math.min(width, height) * 0.13
  context.strokeStyle = 'rgba(190,240,224,0.22)'
  context.fillStyle = 'rgba(190,240,224,0.14)'
  context.lineWidth = 1.2
  ;[1, 0.72].forEach((part) => {
    context.beginPath()
    context.arc(0, 0, rose * part, 0, TAU)
    context.stroke()
  })
  for (let point = 0; point < 8; point += 1) {
    const long = point % 2 ? 0.68 : 1.12
    context.rotate(Math.PI / 4)
    context.beginPath()
    context.moveTo(0, -rose * long)
    context.lineTo(rose * 0.1, -rose * 0.12)
    context.lineTo(0, 0)
    context.closePath()
    context.fill()
    context.stroke()
  }
  context.restore()
  // Ilha distante com palmeiras
  context.fillStyle = '#2f6f76'
  context.beginPath()
  context.moveTo(-30, height * 0.52)
  context.quadraticCurveTo(width * 0.03, height * 0.43, width * 0.07, height * 0.455)
  context.quadraticCurveTo(width * 0.12, height * 0.4, width * 0.16, height * 0.47)
  context.quadraticCurveTo(width * 0.2, height * 0.49, width * 0.24, height * 0.52)
  context.fill()
}

function drawConstellations(context: Context, { width, height }: LivingSceneViewport, time: number, party: number) {
  const size = Math.min(width, height * 1.2)
  CONSTELLATIONS.forEach(([u, v, scale, points, lines], index) => {
    const alpha = 0.34 + Math.sin(time * 0.5 + index * 2) * 0.14 + party * 0.35
    const place = ([x, y]: Point): Point => [u * width + x * scale * size, v * height + y * scale * size * 0.8]
    context.strokeStyle = `rgba(190,245,228,${clamp(alpha)})`
    context.lineWidth = 1.3
    context.setLineDash([5, 5])
    context.beginPath()
    lines.forEach(([from, to]) => {
      context.moveTo(...place(points[from]))
      context.lineTo(...place(points[to]))
    })
    context.stroke()
    context.setLineDash([])
    points.forEach((point) => drawGlow(context, ...place(point), 9 + party * 6, MOON, 0.9))
  })
}

/** Relâmpago distante: acende devagar e some, sem piscar a tela. */
function drawBolt(context: Context, { width, height }: LivingSceneViewport, age: number, seed: number) {
  if (age < 0 || age > 1) return
  const light = smoothstep(clamp(age * 9)) * (1 - age) ** 1.6
  const x = width * (0.86 + Math.sin(seed) * 0.09)
  drawGlow(context, x, height * 0.3, height * 0.24, '#9fd8ff', light * 0.6)
  context.strokeStyle = `rgba(225,246,255,${light})`
  context.lineWidth = 2.4
  context.lineJoin = 'round'
  context.beginPath()
  for (let index = 0; index <= 9; index += 1) {
    const px = x + Math.sin(seed + index * 2.7) * 15 + index * 2
    const py = height * (0.24 + (index / 9) * 0.26)
    if (index) context.lineTo(px, py)
    else context.moveTo(px, py)
    if (index === 4) {
      context.lineTo(px + 26, py + height * 0.05)
      context.lineTo(px + 20, py + height * 0.09)
      context.moveTo(px, py)
    }
  }
  context.stroke()
}

/* ── Navios ───────────────────────────────────────────────────────────────── */

const shipMasts: ReadonlyArray<readonly [number, number, number]> = [[-0.27, 0.68, 0.8], [0.01, 0.87, 1], [0.27, 0.72, 0.84]]

/** Galeão com a proa para +x; origem na linha d'água, `size` do casco. */
function drawShip(context: Context, size: number, hull: Hull, time: number) {
  const s = (value: number) => value * size
  const edge = s(0.007)
  const billow = 0.86 + Math.sin(time * 1.1) * 0.1
  context.lineCap = 'round'
  context.lineJoin = 'round'

  // Cordames
  context.strokeStyle = shade(hull.wood, -0.45)
  context.lineWidth = Math.max(0.8, s(0.0035))
  context.beginPath()
  shipMasts.forEach(([x, top], index) => {
    ;[-0.085, -0.045, 0.045, 0.085].forEach((foot) => {
      context.moveTo(s(x), -s(top * 0.84))
      context.lineTo(s(x + foot), -s(0.17))
    })
    const next: Point = index < 2 ? [shipMasts[index + 1][0], shipMasts[index + 1][1] * 0.55] : [0.7, 0.3]
    context.moveTo(s(x), -s(top * 0.95))
    context.lineTo(s(next[0]), -s(next[1]))
  })
  for (let step = 1; step < 12; step += 1) {
    const u = step / 12
    const y = -s(lerp(0.17, 0.73, u))
    context.moveTo(s(0.01 - 0.085 * (1 - u)), y)
    context.lineTo(s(0.01 + 0.085 * (1 - u)), y)
  }
  context.stroke()

  // Vela de proa
  paintShape(context, () => {
    context.moveTo(s(0.67), -s(0.3))
    context.quadraticCurveTo(s(0.46), -s(0.36), s(0.29), -s(0.62))
    context.quadraticCurveTo(s(0.4), -s(0.34), s(0.37), -s(0.22))
    context.quadraticCurveTo(s(0.52), -s(0.22), s(0.67), -s(0.3))
    context.closePath()
  }, shade(hull.sail, -0.2), hull.torn ? undefined : MOON, edge, 0.6, -1)

  shipMasts.forEach(([x, top, scale], index) => {
    paintShape(context, () => traceTaper(context, [s(x), -s(0.1)], [s(x), -s(top)], s(0.012), s(0.006)), shade(hull.wood, -0.2), MOON, edge * 0.6, 1, 0)
    const rows: ReadonlyArray<readonly [number, number, number]> = [[0.93, 0.67, 0.1], [0.66, 0.29, 0.135]]
    rows.forEach(([from, to, half], row) => {
      const y0 = -s(top * from)
      const y1 = -s(top * to)
      const wide = s(half * scale)
      const push = s(0.052 * billow * scale)
      const cloth = context.createLinearGradient(s(x) - wide, 0, s(x) + wide + push, 0)
      cloth.addColorStop(0, shade(hull.sail, -0.42))
      cloth.addColorStop(0.55, hull.sail)
      cloth.addColorStop(1, shade(hull.sail, -0.1))
      const trace = () => {
        context.moveTo(s(x) - wide * 0.88, y0)
        context.lineTo(s(x) + wide * 0.88, y0)
        context.quadraticCurveTo(s(x) + wide + push * 1.5, (y0 + y1) / 2, s(x) + wide + push * 0.2, y1)
        if (hull.torn) {
          for (let rip = 0; rip < 5; rip += 1) {
            const u = (rip + 0.5) / 5
            context.lineTo(s(x) + lerp(wide, -wide, u) + push * 0.3, y1 - s(rip % 2 ? 0.02 : 0.085))
            context.lineTo(s(x) + lerp(wide, -wide, (rip + 1) / 5), y1 + s(rip % 2 ? 0.015 : -0.01))
          }
        } else context.quadraticCurveTo(s(x) + push, y1 - s(0.045) * billow, s(x) - wide, y1)
        context.quadraticCurveTo(s(x) - wide + push * 1.1, (y0 + y1) / 2, s(x) - wide * 0.88, y0)
        context.closePath()
      }
      paintShape(context, trace, cloth, MOON, edge * 1.4, 0.7, -0.8)
      if (hull.stripe) {
        context.save()
        context.beginPath()
        trace()
        context.clip()
        context.fillStyle = withAlpha(hull.stripe, 0.8)
        for (let stripe = 0; stripe < 3; stripe += 1) {
          const left = s(x) - wide * 0.72 + stripe * wide * 0.66
          context.beginPath()
          context.moveTo(left, y0)
          context.lineTo(left + wide * 0.3, y0)
          context.quadraticCurveTo(left + wide * 0.3 + push * 1.3, (y0 + y1) / 2, left + wide * 0.32, y1)
          context.lineTo(left, y1)
          context.quadraticCurveTo(left + push * 1.3, (y0 + y1) / 2, left, y0)
          context.fill()
        }
        context.restore()
      } else if (!hull.torn) {
        context.strokeStyle = 'rgba(90,70,60,0.28)'
        context.lineWidth = Math.max(0.7, s(0.003))
        context.beginPath()
        ;[-0.4, 0.05, 0.5].forEach((seam) => {
          context.moveTo(s(x) + wide * seam, y0)
          context.quadraticCurveTo(s(x) + wide * seam + push * 1.4, (y0 + y1) / 2, s(x) + wide * seam * 1.1, y1)
        })
        context.stroke()
      }
      context.strokeStyle = shade(hull.wood, -0.3)
      context.lineWidth = s(0.013)
      context.beginPath()
      context.moveTo(s(x) - wide * 1.02, y0)
      context.lineTo(s(x) + wide * 1.02, y0)
      context.stroke()
      if (index === 1 && row === 1) paintNest(context, s(x), -s(top * 0.69), s(0.03), hull.wood)
    })
  })

  // Gurupés e casco
  paintShape(context, () => traceTaper(context, [s(0.38), -s(0.16)], [s(0.72), -s(0.32)], s(0.013), s(0.006)), shade(hull.wood, -0.15), MOON, edge * 0.7, 0, -1)
  const wood = context.createLinearGradient(0, -s(0.36), 0, s(0.08))
  wood.addColorStop(0, shade(hull.wood, 0.14))
  wood.addColorStop(0.5, hull.wood)
  wood.addColorStop(1, shade(hull.wood, -0.6))
  paintShape(context, () => {
    context.moveTo(-s(0.53), -s(0.37))
    context.lineTo(-s(0.34), -s(0.35))
    context.lineTo(-s(0.335), -s(0.27))
    context.lineTo(-s(0.2), -s(0.255))
    context.lineTo(-s(0.195), -s(0.185))
    context.quadraticCurveTo(s(0.06), -s(0.155), s(0.25), -s(0.18))
    context.lineTo(s(0.255), -s(0.235))
    context.lineTo(s(0.41), -s(0.25))
    context.quadraticCurveTo(s(0.47), -s(0.2), s(0.52), -s(0.2))
    context.quadraticCurveTo(s(0.43), -s(0.06), s(0.33), s(0.08))
    context.lineTo(-s(0.42), s(0.08))
    context.quadraticCurveTo(-s(0.5), -s(0.14), -s(0.53), -s(0.37))
    context.closePath()
  }, wood, MOON, edge * 1.6, 0.4, -1)
  context.strokeStyle = shade(hull.wood, -0.35)
  context.lineWidth = Math.max(0.8, s(0.004))
  context.beginPath()
  ;[0.13, 0.055, 0.015].forEach((level, index) => {
    context.moveTo(-s(0.49 - index * 0.02), -s(level + 0.03))
    context.quadraticCurveTo(0, -s(level - 0.025), s(0.45 - index * 0.03), -s(level + 0.02))
  })
  context.stroke()
  context.strokeStyle = hull.trim
  context.lineWidth = s(0.011)
  context.beginPath()
  context.moveTo(-s(0.5), -s(0.205))
  context.quadraticCurveTo(0, -s(0.125), s(0.47), -s(0.185))
  context.moveTo(-s(0.53), -s(0.365))
  context.lineTo(-s(0.345), -s(0.345))
  context.stroke()
  // Canhões nas escotilhas
  for (let port = 0; port < 6; port += 1) {
    const x = -0.24 + port * 0.105
    const y = -0.105 - Math.abs(port - 2.5) * 0.003
    context.fillStyle = '#120c10'
    context.fillRect(s(x - 0.021), s(y - 0.021), s(0.042), s(0.04))
    context.fillStyle = hull.torn ? hull.trim : '#4a4a52'
    context.fillRect(s(x - 0.008), s(y - 0.008), s(0.045), s(0.018))
    context.fillStyle = shade(hull.wood, 0.1)
    context.fillRect(s(x - 0.021), s(y - 0.038), s(0.042), s(0.014))
  }
  // Janelas do castelo de popa
  context.fillStyle = hull.light
  ;[-0.485, -0.44, -0.395].forEach((x) => {
    context.fillRect(s(x - 0.013), -s(0.325), s(0.027), s(0.042))
    context.fillRect(s(x - 0.008), -s(0.25), s(0.024), s(0.034))
  })
  context.strokeStyle = shade(hull.wood, -0.3)
  context.lineWidth = s(0.008)
  context.beginPath()
  for (let post = 0; post < 9; post += 1) {
    const x = -0.18 + post * 0.05
    context.moveTo(s(x), -s(0.17))
    context.lineTo(s(x), -s(0.205))
  }
  context.moveTo(-s(0.195), -s(0.21))
  context.quadraticCurveTo(s(0.03), -s(0.195), s(0.25), -s(0.21))
  context.moveTo(-s(0.52), -s(0.37))
  context.lineTo(-s(0.53), -s(0.43))
  context.stroke()
  context.fillStyle = hull.light
  context.fillRect(-s(0.543), -s(0.465), s(0.026), s(0.038))
}

function paintNest(context: Context, x: number, y: number, size: number, wood: string) {
  context.fillStyle = shade(wood, -0.1)
  context.beginPath()
  context.moveTo(x - size * 1.1, y - size)
  context.lineTo(x + size * 1.1, y - size)
  context.lineTo(x + size * 0.8, y)
  context.lineTo(x - size * 0.8, y)
  context.fill()
}

function paintFlag(context: Context) {
  context.fillStyle = '#0d1114'
  context.fillRect(0, 0, 64, 40)
  context.strokeStyle = '#eef6ee'
  context.lineCap = 'round'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(19, 27)
  context.lineTo(45, 35)
  context.moveTo(45, 27)
  context.lineTo(19, 35)
  context.stroke()
  context.fillStyle = '#eef6ee'
  context.beginPath()
  context.arc(32, 15, 9, 0, TAU)
  context.rect(27.5, 19, 9, 8)
  context.fill()
  context.fillStyle = '#0d1114'
  context.beginPath()
  context.arc(28.6, 15.5, 2.5, 0, TAU)
  context.arc(35.4, 15.5, 2.5, 0, TAU)
  context.fill()
}

const SAILOR = { skin: '#b87a50', hair: '#c23a3f', shirt: '#f0e6d0', shorts: '#2f4a5c', shoes: '#2a1a14', sleeve: 'long' as const }

/** Sobe a enxárcia mão após mão, espia no topo e desce. */
function drawClimber(context: Context, size: number, time: number) {
  const lap = wrap(time / 13)
  const climb = lap < 0.42 ? smoothstep(lap / 0.42) : lap < 0.55 ? 1 : 1 - smoothstep((lap - 0.55) / 0.45)
  const moving = lap < 0.42 || lap > 0.55 ? 1 : 0
  const grip = Math.sin(climb * 34) * moving
  const pose: Pose = {
    lean: 0.16, hip: 0,
    armL: [2.45 + grip * 0.45, 0.3], armR: [2.45 - grip * 0.45, 0.3],
    legL: [0.75 - grip * 0.45, -1.1 + grip * 0.5], legR: [0.75 + grip * 0.45, -1.1 - grip * 0.5],
  }
  const y = lerp(0.2, 0.5, climb)
  drawFigure(context, -size * (0.12 - climb * 0.055), -size * y, size * 0.155, pose, SAILOR)
}

/** Balança preso à verga: o corpo atrasa em relação à corda. */
function drawSwinger(context: Context, size: number, time: number, party: number) {
  const beat = time * 1.25
  const angle = Math.sin(beat) * (0.72 + party * 0.16)
  const speed = Math.cos(beat)
  const long = size * 0.4
  context.save()
  context.translate(size * 0.356, -size * 0.67)
  context.rotate(-angle)
  context.strokeStyle = '#e8d8b0'
  context.lineWidth = Math.max(1, size * 0.006)
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, long + size * 0.04)
  context.stroke()
  context.translate(-size * 0.012, long + size * 0.135)
  const flight: Pose = { lean: 0, hip: 0, armL: [2.95, 0.15], armR: [-0.9 - party, -0.6], legL: [0.35 - speed * 0.75, -0.5], legR: [-0.1 - speed * 0.75, -0.7] }
  const tuck: Pose = { ...flight, legL: [1.1, -1.5], legR: [0.8, -1.3] }
  drawFigure(context, 0, 0, size * 0.17, blendPose(flight, tuck, 1 - Math.abs(speed)), { ...SAILOR, hair: '#1d1512', shirt: '#b8384a', skin: '#8a5636' }, speed >= 0 ? 1 : -1)
  context.restore()
}

/* ── Monstro ──────────────────────────────────────────────────────────────── */

function drawTentacle(context: Context, x: number, y: number, long: number, time: number, facing: number, party: number, slap: number) {
  const count = 20
  const step = long / count
  const left: Point[] = []
  const right: Point[] = []
  const suckers: Array<readonly [number, number, number]> = []
  let px = x
  let py = y
  let angle = -Math.PI / 2 - facing * (0.25 + Math.sin(time * 0.8) * 0.16) - facing * Math.sin(slap * Math.PI) * -1.1
  for (let index = 0; index <= count; index += 1) {
    const u = index / count
    const wave = Math.sin(time * (1.3 + party * 1.6) - u * 4.4)
    angle += facing * (u ** 2.2 * 0.62 + wave * 0.075 * (0.3 + u))
    const half = long * 0.095 * (1 - u) ** 0.8 + long * 0.006
    const nx = -Math.sin(angle)
    const ny = Math.cos(angle)
    left.push([px + nx * half, py + ny * half])
    right.push([px - nx * half, py - ny * half])
    if (index > 1 && index < count - 1) suckers.push([px + nx * half * 0.62 * facing, py + ny * half * 0.62 * facing, half * 0.34])
    px += Math.cos(angle) * step
    py += Math.sin(angle) * step
  }
  const outline = [...left, ...right.reverse()]
  const skin = context.createLinearGradient(0, y - long * 0.8, 0, y)
  skin.addColorStop(0, '#c2557a')
  skin.addColorStop(0.6, '#7d2f5a')
  skin.addColorStop(1, '#2c1838')
  paintShape(context, () => {
    outline.forEach(([ox, oy], index) => (index ? context.lineTo(ox, oy) : context.moveTo(ox, oy)))
    context.closePath()
  }, skin, '#ffb8d0', long * 0.014, -0.6, -1)
  suckers.forEach(([sx, sy, radius]) => {
    context.fillStyle = '#f2a8b8'
    context.beginPath()
    context.arc(sx, sy, radius, 0, TAU)
    context.fill()
    context.fillStyle = '#8a3358'
    context.beginPath()
    context.arc(sx, sy, radius * 0.5, 0, TAU)
    context.fill()
  })
}

/** A cabeça só espia de vez em quando, entre os dois navios. */
function drawKraken(context: Context, x: number, y: number, size: number, time: number, party: number) {
  const peek = smoothstep(clamp(Math.sin(time * 0.29 + 0.5) * 1.7 - 0.35 + party))
  if (peek <= 0) return
  const top = y + size * (0.75 - peek * 0.95)
  const skin = context.createLinearGradient(0, top - size * 0.4, 0, y)
  skin.addColorStop(0, '#a84a74')
  skin.addColorStop(1, '#35183c')
  paintShape(context, () => {
    context.moveTo(x - size * 0.5, y + size * 0.3)
    context.bezierCurveTo(x - size * 0.72, top - size * 0.1, x - size * 0.38, top - size * 0.46, x, top - size * 0.44)
    context.bezierCurveTo(x + size * 0.38, top - size * 0.46, x + size * 0.72, top - size * 0.1, x + size * 0.5, y + size * 0.3)
    context.closePath()
  }, skin, '#ffb8d0', size * 0.022, -0.6, -1)
  const blink = wrap(time * 0.21) > 0.965 ? 0.1 : 1
  const look = Math.sin(time * 0.7) * size * 0.035
  ;[-1, 1].forEach((side) => {
    const ex = x + side * size * 0.25
    drawGlow(context, ex, top + size * 0.04, size * 0.27, '#ffc04a', 0.6)
    context.fillStyle = '#ffd35c'
    context.beginPath()
    context.ellipse(ex, top + size * 0.04, size * 0.115, size * 0.09 * blink, side * 0.2, 0, TAU)
    context.fill()
    context.fillStyle = '#1c0a1c'
    context.beginPath()
    context.ellipse(ex + look, top + size * 0.04, size * 0.07, size * 0.026 * blink, 0, 0, TAU)
    context.fill()
    context.strokeStyle = '#5c2448'
    context.lineWidth = size * 0.035
    context.beginPath()
    context.moveTo(ex - side * size * 0.13, top - size * 0.02)
    context.lineTo(ex + side * size * 0.13, top - size * 0.1)
    context.stroke()
  })
}

/* ── Praia ────────────────────────────────────────────────────────────────── */

function paintShore(context: Context, { width, height }: LivingSceneViewport) {
  const unit = sceneScale({ width, height, dpr: 1, density: 1 })
  const top = (x: number) => {
    const u = x / width
    const side = Math.abs(u - 0.5) * 2
    return height * (0.955 - smoothstep(side * 1.3 - 0.25) * (width > height ? 0.075 : 0.095)) + Math.sin(u * 23) * 3 * unit
  }
  const line = (offset: number) => {
    context.beginPath()
    for (let x = 0; x <= width + 10; x += 10) context.lineTo(x, top(x) + offset)
  }
  line(-9 * unit)
  context.strokeStyle = 'rgba(224,255,246,0.4)'
  context.lineWidth = 4 * unit
  context.stroke()
  line(0)
  context.lineTo(width + 10, height)
  context.lineTo(0, height)
  context.closePath()
  const sand = context.createLinearGradient(0, height * 0.86, 0, height)
  sand.addColorStop(0, '#b08a62')
  sand.addColorStop(0.3, '#6d5648')
  sand.addColorStop(1, '#2a2a30')
  context.fillStyle = sand
  context.fill()
  line(1)
  context.strokeStyle = 'rgba(255,240,200,0.55)'
  context.lineWidth = 2 * unit
  context.stroke()
  for (let index = 0; index < 90; index += 1) {
    const x = (Math.abs(Math.sin(index * 7.3) * 91) % 1) * width
    const y = top(x) + (6 + (Math.abs(Math.sin(index * 3.1) * 57) % 1) * 60) * unit
    context.fillStyle = index % 3 ? 'rgba(30,20,24,0.3)' : 'rgba(255,230,180,0.3)'
    context.fillRect(x, y, 4 * unit, 1.6 * unit)
  }
  const spot = chestSpot({ width, height, dpr: 1, density: 1 })
  ;[-116, -82, 96, 122, 148, 176, 214].forEach((offset, index) => {
    const x = spot.x + offset * unit
    drawCoin(context, x, top(x) + (4 + (index % 3) * 5) * unit, 9 * unit, 0.5 + index)
  })
}

function drawCoin(context: Context, x: number, y: number, radius: number, spin: number) {
  const turn = Math.abs(Math.cos(spin))
  context.fillStyle = '#a86a16'
  context.beginPath()
  context.ellipse(x, y + radius * 0.14, radius, radius * (0.2 + turn * 0.8), 0, 0, TAU)
  context.fill()
  context.fillStyle = turn > 0.6 ? '#ffe28a' : '#ffc640'
  context.beginPath()
  context.ellipse(x, y, radius, radius * (0.16 + turn * 0.8), 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#c98a1e'
  context.lineWidth = radius * 0.14
  context.beginPath()
  context.ellipse(x, y, radius * 0.62, radius * (0.1 + turn * 0.5), 0, 0, TAU)
  context.stroke()
}

function drawTwinkle(context: Context, x: number, y: number, size: number) {
  context.fillStyle = '#fffbe0'
  context.beginPath()
  for (let point = 0; point < 8; point += 1) {
    const angle = (point / 8) * TAU
    const radius = point % 2 ? size * 0.2 : size
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
  }
  context.fill()
}

/** Baú aberto e transbordando. */
function paintChest(context: Context) {
  context.fillStyle = 'rgba(8,10,14,0.4)'
  context.beginPath()
  context.ellipse(0, 78, 104, 13, 0, 0, TAU)
  context.fill()
  const lid = context.createLinearGradient(0, -90, 0, -8)
  lid.addColorStop(0, '#8a5230')
  lid.addColorStop(1, '#3a1e14')
  paintShape(context, () => {
    context.moveTo(-84, -6)
    context.quadraticCurveTo(-98, -88, -58, -92)
    context.lineTo(58, -92)
    context.quadraticCurveTo(98, -88, 84, -6)
    context.closePath()
  }, lid, RIM, 3, 0.3, -1)
  context.fillStyle = '#24120e'
  context.beginPath()
  context.moveTo(-72, -8)
  context.quadraticCurveTo(-82, -74, -50, -78)
  context.lineTo(50, -78)
  context.quadraticCurveTo(82, -74, 72, -8)
  context.fill()
  fillGradientGold(context)
  for (let index = 0; index < 46; index += 1) {
    const x = -70 + (Math.abs(Math.sin(index * 5.7) * 73) % 1) * 140
    const depth = (index / 46)
    const top = -44 * Math.cos((x / 78) * 1.45)
    drawCoin(context, x, lerp(top, 4, depth), 9, 0.3 + index * 1.7)
  }
  ;[[-34, -34, '#e2445a'], [28, -38, '#3fd0c0'], [4, -14, '#8a6cff'], [54, -14, '#e2445a']].forEach(([x, y, color]) => {
    const cx = Number(x)
    const cy = Number(y)
    paintShape(context, () => {
      context.moveTo(cx - 10, cy)
      context.lineTo(cx - 5, cy - 8)
      context.lineTo(cx + 5, cy - 8)
      context.lineTo(cx + 10, cy)
      context.lineTo(cx, cy + 12)
      context.closePath()
    }, String(color), '#ffffff', 2.4, -0.4, -1)
  })
  const box = context.createLinearGradient(0, 0, 0, 80)
  box.addColorStop(0, '#9a5c34')
  box.addColorStop(1, '#3f2116')
  paintShape(context, () => context.roundRect(-90, 2, 180, 76, 5), box, '#ffdf9a', 3, 0.2, -1)
  context.strokeStyle = 'rgba(30,12,8,0.55)'
  context.lineWidth = 2.4
  context.beginPath()
  ;[28, 53].forEach((y) => {
    context.moveTo(-88, y)
    context.lineTo(88, y)
  })
  context.stroke()
  ;[-74, 60].forEach((x) => paintShape(context, () => context.rect(x, 2, 15, 76), '#c08a34', '#ffe9a8', 2.4, -1, -1))
  paintShape(context, () => context.roundRect(-17, -2, 34, 34, 5), '#d9a03c', '#fff0b8', 3, -0.6, -1)
  context.fillStyle = '#2a1408'
  context.beginPath()
  context.arc(0, 12, 4.6, 0, TAU)
  context.rect(-2, 12, 4, 11)
  context.fill()
}

function fillGradientGold(context: Context) {
  const gold = context.createLinearGradient(0, -48, 0, 8)
  gold.addColorStop(0, '#ffd85c')
  gold.addColorStop(1, '#b8741a')
  context.fillStyle = gold
  context.beginPath()
  context.moveTo(-82, 6)
  context.quadraticCurveTo(-40, -52, 0, -50)
  context.quadraticCurveTo(44, -52, 82, 6)
  context.fill()
}

/* ── Esqueleto violinista ─────────────────────────────────────────────────── */

function drawFiddler(context: Context, x: number, y: number, size: number, time: number, party: number, slip: number) {
  const s = (value: number) => value * size
  const bone = '#e8f4e4'
  const shadow = '#8fb0a8'
  const tempo = time * (4.4 + party * 3)
  const bob = Math.sin(tempo) * 0.012 * (1 + party)
  const edge = s(0.009)
  context.save()
  context.translate(x, y)
  context.scale(-1, 1)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.fillStyle = 'rgba(8,10,14,0.42)'
  context.beginPath()
  context.ellipse(s(0.04), s(0.01), s(0.36), s(0.04), 0, 0, TAU)
  context.fill()

  // Barril
  const stave = context.createLinearGradient(-s(0.22), 0, s(0.2), 0)
  stave.addColorStop(0, '#3a2018')
  stave.addColorStop(0.55, '#8a5632')
  stave.addColorStop(1, '#4a2a1c')
  paintShape(context, () => {
    context.moveTo(-s(0.19), 0)
    context.quadraticCurveTo(-s(0.25), -s(0.18), -s(0.19), -s(0.35))
    context.lineTo(s(0.13), -s(0.35))
    context.quadraticCurveTo(s(0.19), -s(0.18), s(0.13), 0)
    context.closePath()
  }, stave, MOON, edge, 0.8, -0.6)
  context.strokeStyle = '#2a2c34'
  context.lineWidth = s(0.022)
  context.beginPath()
  ;[-0.06, -0.29].forEach((hoop) => {
    context.moveTo(-s(0.215), s(hoop))
    context.quadraticCurveTo(-s(0.03), s(hoop + 0.03), s(0.155), s(hoop))
  })
  context.stroke()

  const strut = (from: Point, to: Point, wide: number, back = false) => {
    context.strokeStyle = back ? shadow : bone
    context.lineWidth = s(wide)
    context.beginPath()
    context.moveTo(...from)
    context.lineTo(...to)
    context.stroke()
    context.fillStyle = back ? shadow : bone
    context.beginPath()
    context.arc(from[0], from[1], s(wide * 0.95), 0, TAU)
    context.arc(to[0], to[1], s(wide * 0.95), 0, TAU)
    context.fill()
  }
  const hip: Point = [0, -s(0.4)]
  const neck: Point = [s(0.03 + bob), -s(0.73) + s(bob)]
  const tap = Math.max(0, Math.sin(tempo)) * (0.05 + party * 0.12)
  // Perna de trás apoiada, perna da frente marcando o compasso.
  const farKnee: Point = [s(0.22), -s(0.38)]
  const farFoot: Point = [s(0.2), -s(0.02)]
  strut(hip, farKnee, 0.026, true)
  strut(farKnee, farFoot, 0.022, true)
  strut(farFoot, [s(0.27), -s(0.015)], 0.018, true)

  // Casaco rasgado
  const flap = Math.sin(time * 2.2) * s(0.015)
  const coat = context.createLinearGradient(-s(0.16), 0, s(0.16), 0)
  coat.addColorStop(0, '#1c2f3c')
  coat.addColorStop(1, '#35607a')
  paintShape(context, () => {
    context.moveTo(neck[0] - s(0.1), neck[1] + s(0.03))
    context.quadraticCurveTo(-s(0.17), -s(0.55), -s(0.14), -s(0.39))
    context.lineTo(-s(0.28) + flap, -s(0.12))
    context.lineTo(-s(0.21) + flap, -s(0.16))
    context.lineTo(-s(0.17) + flap, -s(0.08))
    context.lineTo(-s(0.11), -s(0.2))
    context.lineTo(-s(0.02), -s(0.36))
    context.lineTo(neck[0] - s(0.02), neck[1] + s(0.04))
    context.closePath()
  }, coat, RIM, edge, -0.6, -1)
  // Coluna, costelas e bacia
  strut(hip, neck, 0.02)
  context.strokeStyle = bone
  context.lineWidth = s(0.017)
  context.beginPath()
  for (let rib = 0; rib < 4; rib += 1) {
    const u = 0.32 + rib * 0.17
    const cx = lerp(hip[0], neck[0], u)
    const cy = lerp(hip[1], neck[1], u)
    const wide = s(0.066 + rib * 0.012)
    context.moveTo(cx - wide * 0.75, cy - s(0.012))
    context.quadraticCurveTo(cx + wide * 0.2, cy + s(0.034), cx + wide, cy - s(0.006))
  }
  context.stroke()
  context.fillStyle = bone
  context.beginPath()
  context.ellipse(hip[0] + s(0.01), hip[1], s(0.072), s(0.036), 0, 0, TAU)
  context.fill()

  const knee: Point = [s(0.25), -s(0.44 + tap * 0.5)]
  const foot: Point = [s(0.32 + tap * 0.6), -s(0.03 + tap)]
  strut(hip, knee, 0.028)
  strut(knee, foot, 0.023)
  strut(foot, [foot[0] + s(0.075), foot[1] - s(tap * 0.7 - 0.006)], 0.019)

  // O crânio cai no colo quando erram, e ele o recoloca.
  const drop = slip > 0 ? Math.sin(clamp((1 - slip) * 1.25) * Math.PI) : 0
  const shoulder: Point = [neck[0], neck[1] + s(0.05)]
  const fiddle: Point = [neck[0] + s(0.13), neck[1] - s(0.005) + drop * s(0.05)]
  const slide = Math.sin(tempo) * (1 - drop)
  const farHand: Point = [fiddle[0] + s(0.23), fiddle[1] + s(0.02 + Math.sin(tempo * 2) * 0.006)]
  const farElbow = bendJoint(shoulder, farHand, s(0.2), s(0.2), -1)
  strut(shoulder, farElbow, 0.02, true)
  strut(farElbow, farHand, 0.017, true)

  context.save()
  context.translate(...fiddle)
  context.rotate(0.06 + bob * 2 + drop * 0.5)
  paintShape(context, () => context.rect(s(0.06), -s(0.013), s(0.19), s(0.022)), '#2a1410')
  paintShape(context, () => {
    context.ellipse(-s(0.03), 0, s(0.052), s(0.036), 0, 0, TAU)
    context.moveTo(s(0.1), 0)
    context.ellipse(s(0.055), 0, s(0.046), s(0.03), 0, 0, TAU)
    context.rect(-s(0.03), -s(0.022), s(0.08), s(0.044))
  }, '#c2622a', '#ffd9a0', edge, -0.3, -1)
  context.restore()

  const head: Point = [neck[0] + s(0.045 + bob) + drop * s(0.1), neck[1] - s(0.105) + drop * s(0.3)]
  context.save()
  context.translate(...head)
  context.rotate(0.16 + Math.sin(tempo * 0.5) * 0.07 + drop * 5.4)
  paintShape(context, () => {
    context.moveTo(-s(0.05), s(0.03))
    context.lineTo(s(0.06), s(0.05))
    context.lineTo(s(0.055), s(0.085 + Math.abs(Math.sin(tempo * 0.5)) * 0.012 * (1 + party)))
    context.lineTo(-s(0.015), s(0.078))
    context.closePath()
  }, bone, '#ffffff', edge, -0.4, -1)
  paintShape(context, () => {
    context.arc(0, -s(0.012), s(0.082), Math.PI * 0.72, TAU + 0.35)
    context.lineTo(s(0.074), s(0.05))
    context.lineTo(-s(0.018), s(0.055))
    context.closePath()
  }, bone, '#ffffff', edge, -0.4, -1)
  context.fillStyle = '#14242a'
  context.beginPath()
  context.ellipse(s(0.022), -s(0.004), s(0.019), s(0.022), 0, 0, TAU)
  context.ellipse(s(0.066), 0, s(0.012), s(0.019), 0, 0, TAU)
  context.moveTo(s(0.05), s(0.02))
  context.lineTo(s(0.062), s(0.036))
  context.lineTo(s(0.044), s(0.036))
  context.fill()
  drawGlow(context, s(0.024), -s(0.002), s(0.034), '#7dffd0', 0.9)
  context.strokeStyle = '#5c7a76'
  context.lineWidth = s(0.005)
  context.beginPath()
  for (let tooth = 0; tooth < 5; tooth += 1) {
    context.moveTo(s(0.004 + tooth * 0.014), s(0.043))
    context.lineTo(s(0.004 + tooth * 0.014), s(0.058))
  }
  context.stroke()
  paintShape(context, () => {
    context.moveTo(s(0.08), -s(0.036))
    context.quadraticCurveTo(s(0.05), -s(0.112), -s(0.02), -s(0.1))
    context.quadraticCurveTo(-s(0.088), -s(0.08), -s(0.086), -s(0.004))
    context.lineTo(-s(0.15), s(0.03) + flap)
    context.lineTo(-s(0.1), s(0.034))
    context.lineTo(-s(0.13), s(0.09) + flap)
    context.lineTo(-s(0.07), s(0.03))
    context.closePath()
  }, '#c23a3f', '#ffc0b0', edge, -0.4, -1)
  context.restore()

  // Braço do arco
  const hand: Point = drop > 0.05
    ? [lerp(fiddle[0], head[0] - s(0.06), smoothstep(drop * 2)), lerp(fiddle[1] + s(0.1), head[1] + s(0.05), smoothstep(drop * 2))]
    : [fiddle[0] - s(0.04) - slide * s(0.055), fiddle[1] + s(0.13) + slide * s(0.06)]
  const elbow = bendJoint(shoulder, hand, s(0.17), s(0.17), -1)
  strut(shoulder, elbow, 0.022)
  strut(elbow, hand, 0.018)
  paintShape(context, () => traceTaper(context, shoulder, [lerp(shoulder[0], elbow[0], 0.85), lerp(shoulder[1], elbow[1], 0.85)], s(0.045), s(0.04)), '#2b4e64', RIM, edge, -0.6, -1)
  const bowTip = reach(hand, 2.55, s(0.36))
  context.strokeStyle = '#6b3a20'
  context.lineWidth = s(0.011)
  context.beginPath()
  context.moveTo(...hand)
  context.quadraticCurveTo((hand[0] + bowTip[0]) / 2 + s(0.018), (hand[1] + bowTip[1]) / 2 + s(0.012), ...bowTip)
  context.stroke()
  context.restore()

  // Notas que sobem da rabeca
  for (let index = 0; index < 5; index += 1) {
    const age = wrap(time * 0.2 + index / 5)
    const nx = x - s(0.24 + age * 0.35) + Math.sin(age * 7 + index) * s(0.07)
    const ny = y - s(0.84 + age * 0.75)
    context.globalAlpha = Math.sin(age * Math.PI) * (1 - drop) * 0.9
    context.fillStyle = index % 2 ? GOLD : '#9ff5dc'
    context.beginPath()
    context.ellipse(nx, ny, s(0.024), s(0.018), -0.4, 0, TAU)
    context.rect(nx + s(0.016), ny - s(0.09), s(0.008), s(0.09))
    context.moveTo(nx + s(0.02), ny - s(0.09))
    context.quadraticCurveTo(nx + s(0.06), ny - s(0.07), nx + s(0.05), ny - s(0.03))
    context.lineTo(nx + s(0.022), ny - s(0.065))
    context.fill()
  }
  context.globalAlpha = 1
}

/* ── Papagaio ─────────────────────────────────────────────────────────────── */

function drawParrot(context: Context, viewport: LivingSceneViewport, time: number, party: number, unit: number) {
  const { width, height } = viewport
  const spot = chestSpot(viewport)
  const home: Point = [spot.x + 66 * unit, spot.y - 176 * unit]
  const lap = wrap(time / 19 + 0.72)
  const flight = clamp((lap - 0.52) / 0.48)
  const flying = flight > 0 && flight < 1
  const ease = smoothstep(flight)
  const x = home[0] + Math.sin(ease * Math.PI) ** 2 * width * 0.62
  const y = home[1] - Math.sin(ease * Math.PI) * height * 0.3 + Math.sin(ease * TAU) * height * 0.1
  const facing = flying && ease > 0.5 ? -1 : 1
  const size = 82 * unit
  const s = (value: number) => value * size
  const excited = party > 0.1 && !flying
  const hop = excited ? Math.abs(Math.sin(time * 9)) * s(0.16) : 0
  context.save()
  context.translate(x, y - hop)
  context.scale(facing, 1)
  context.rotate(flying ? 0 : -1.05)
  const wing = { span: s(1.05), chord: s(0.42), color: '#2f7fd8', tip: '#f2c23a', rim: '#d8fff0' }
  const spread = flying || excited
  const flap = time * (flying ? 13 : 17)
  if (spread) drawWing(context, [s(0.12), -s(0.08)], -1, flap, 0.9, { ...wing, color: '#1c558f', tip: '#a8822a' })
  ;[['#2f7fd8', -0.07, 1.12], ['#e2343c', 0, 1.25], ['#f2c23a', 0.06, 1]].forEach(([color, offset, long]) => {
    paintShape(context, () => {
      context.moveTo(-s(0.2), s(Number(offset) - 0.05))
      context.lineTo(-s(Number(long)), s(Number(offset) * 1.7))
      context.lineTo(-s(0.2), s(Number(offset) + 0.07))
      context.closePath()
    }, String(color), '#ffe0c8', s(0.025))
  })
  paintShape(context, () => {
    context.moveTo(s(0.4), -s(0.14))
    context.quadraticCurveTo(0, -s(0.24), -s(0.36), 0)
    context.quadraticCurveTo(-s(0.1), s(0.24), s(0.28), s(0.12))
    context.closePath()
  }, '#e2343c', '#ffc8b8', s(0.035))
  context.save()
  context.translate(s(0.38), -s(0.06))
  context.rotate((flying ? 0 : 1.05) + (flying ? 0 : Math.sin(time * 1.6) * 0.16))
  paintShape(context, () => context.arc(0, 0, s(0.19), 0, TAU), '#e2343c', '#ffc8b8', s(0.035))
  context.fillStyle = '#fff6e6'
  context.beginPath()
  context.ellipse(s(0.08), -s(0.01), s(0.09), s(0.08), 0, 0, TAU)
  context.fill()
  context.fillStyle = '#140c10'
  context.beginPath()
  context.arc(s(0.08), -s(0.03), s(0.03), 0, TAU)
  context.fill()
  paintShape(context, () => {
    context.moveTo(s(0.14), -s(0.1))
    context.quadraticCurveTo(s(0.36), -s(0.08), s(0.27), s(0.15))
    context.quadraticCurveTo(s(0.24), s(0.04), s(0.13), s(0.05))
    context.closePath()
  }, '#2a2630', '#c8d8d8', s(0.03))
  context.restore()
  if (spread) drawWing(context, [s(0.12), -s(0.06)], 1, flap, 0.9, wing)
  else {
    paintShape(context, () => {
      context.moveTo(s(0.2), -s(0.1))
      context.quadraticCurveTo(-s(0.02), -s(0.16), -s(0.5), -s(0.02))
      context.quadraticCurveTo(-s(0.14), s(0.14), s(0.16), s(0.06))
      context.closePath()
    }, '#2f7fd8', '#d8fff0', s(0.03))
    context.fillStyle = '#f2c23a'
    context.beginPath()
    context.ellipse(s(0.04), -s(0.03), s(0.12), s(0.05), 0, 0, TAU)
    context.fill()
  }
  context.restore()
}
