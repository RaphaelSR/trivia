import { createFireworks, createFlag, createSprite, drawGlow, mapArt, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Point = { x: number; y: number }
type Project = (x: number, y: number, z: number) => Point
type Car = { x: number; fromX: number; toX: number; z: number; age: number; color: string; neon: string; boost: number; weave: number; spray: number }
type Puff = { x: number; y: number; vx: number; vy: number; age: number; ttl: number; size: number; front: boolean }
type Spark = { x: number; y: number; vx: number; vy: number; age: number; ttl: number }

const RED = '#ff405f'
const CYAN = '#2de2e6'
const PINK = '#ff4fd0'
const SPRAY = '#a8c2ee'
const PAINTS: Array<[string, string]> = [['#d99a10', '#ffd75a'], ['#0f8fa3', CYAN], ['#b9c4da', '#a8c6ff'], ['#e2571e', '#ff9b4a'], ['#7a2fe0', PINK]]

/** Altura da câmera e ponto de fuga da pintura. */
const EYE = 1.43
const VANISH = { u: 0.563, v: 0.548 }

/** Rodas dos carros pintados: posição, direção do jato e força. */
const WHEELS: Array<[number, number, number, number]> = [
  [0.29, 0.62, 0.5, 1.1],
  [0.37, 0.605, 0.6, 0.6],
  [0.055, 0.605, -0.5, 1.1],
  [0.18, 0.62, -0.1, 0.8],
  [0.775, 0.655, -0.6, 1.2],
  [0.69, 0.63, -0.6, 0.6],
  [0.93, 0.665, 0.3, 1],
  [0.47, 0.598, 0, 0.35],
]

/** Corrida noturna na chuva: carros ultrapassam rumo ao ponto de fuga da pista. */
export const renderer: LivingSceneRenderer = {
  create({ viewport: initial, random, emitAudioEvent }) {
    const streaks = Array.from({ length: 120 }, () => ({ x: (random() - 0.5) * 27, z: 2 + random() * 48, long: 0.5 + random() * 1.8, tone: random() }))
    const rain = Array.from({ length: 190 }, () => ({ angle: random() * TAU, reach: random(), speed: 0.7 + random() * 0.7 }))
    const flashes = Array.from({ length: 5 }, () => ({ u: random(), v: random(), age: random() * 3, ttl: 1.2 + random() * 2.4 }))
    const cars: Car[] = []
    const puffs: Puff[] = []
    const sparks: Spark[] = []
    const fireworks = createFireworks(random, [RED, CYAN, '#ffffff', PINK])
    const checkered = createFlag(150, 100, (context) => {
      for (let index = 0; index < 54; index += 1) {
        const column = index % 9
        const row = Math.floor(index / 9)
        context.fillStyle = (column + row) % 2 ? '#10131f' : '#f7fbff'
        context.fillRect(column * 16.7, row * 16.7, 17, 17)
      }
    })
    const caution = createFlag(150, 100, (context) => {
      context.fillStyle = '#ffd21f'
      context.fillRect(0, 0, 150, 100)
    })
    const helicopter = createSprite(260, 120, paintHelicopter)
    const tyre = createSprite(120, 120, paintTyre)

    let viewport = initial
    let time = 0
    let nextCar = 0.5
    let paint = 0
    let party = 0
    let nextRocket = 0
    let yellow = 0
    let tyreAt = 2
    let storm = 9
    let stormAt = 5
    let chopper = -0.1
    let emission = 0

    const enter = (boost: number, side = random() < 0.5 ? -1 : 1) => {
      const [color, neon] = PAINTS[paint % PAINTS.length]
      paint += 1
      const fromX = side * (3 + random() * 0.4)
      cars.push({ x: fromX, fromX, toX: side * (0.7 + random() * 1.3), z: 1.7, age: 0, color, neon, boost, weave: random() * TAU, spray: 0 })
      emitAudioEvent?.({ cue: boost > 0.4 ? 'race-boost' : 'vehicle-pass', x: side > 0 ? 0.85 : 0.15, intensity: 0.35 + boost * 0.2 })
    }
    const splash = (x: number, y: number, vx: number, vy: number, size: number, ttl: number, front = false) => {
      if (puffs.length < 190) puffs.push({ x, y, vx, vy, size, ttl, age: 0, front })
    }

    return {
      resize(next) {
        viewport = next
        puffs.length = 0
        sparks.length = 0
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta)
        yellow = Math.max(0, yellow - delta)
        tyreAt += delta * 0.4
        storm += delta
        stormAt -= delta
        if (stormAt <= 0) {
          storm = 0
          stormAt = 9 + random() * 7
        }
        chopper += delta * 0.055
        if (chopper > 1.7) chopper = -0.3

        const art = mapArt(viewport)
        const project = createProject(art)
        nextCar -= delta
        if (nextCar <= 0) {
          if (party > 0) enter(1, paint % 2 ? 1 : -1)
          else enter(0.15)
          nextCar = party > 0 ? 0.6 : 2.6 + random() * 2.2
        }
        for (let index = cars.length - 1; index >= 0; index -= 1) {
          const car = cars[index]
          car.age += delta
          car.z *= Math.exp((0.72 + car.boost * 0.3) * delta)
          car.x = lerp(car.fromX, car.toX, smoothstep((car.z - 2) / 11)) + Math.sin(car.age * 1.8 + car.weave) * 0.35 * smoothstep((car.z - 4) / 8)
          car.spray += delta * 34
          while (car.spray > 1) {
            car.spray -= 1
            const side = random() < 0.5 ? -0.8 : 0.8
            const wheel = project(car.x + side, 0.1, car.z)
            const unit = (art.scale * 1000) / car.z
            splash(wheel.x, wheel.y, side * unit * (0.8 + random()), -unit * (0.5 + random() * 0.8), unit * (0.2 + random() * 0.3), 0.55 + random() * 0.35, true)
            if (random() < 0.28 && sparks.length < 90) {
              const floor = project(car.x + side * 0.4, 0.12, car.z)
              sparks.push({ x: floor.x, y: floor.y, vx: (random() - 0.5) * unit * 2.6, vy: -unit * random() * 1.4, age: 0, ttl: 0.35 + random() * 0.45 })
            }
          }
          if (car.z > 64) cars.splice(index, 1)
        }
        emission += delta * 48
        while (emission > 1) {
          emission -= 1
          const [u, v, drift, power] = WHEELS[Math.floor(random() * WHEELS.length)]
          const size = art.scale * power
          splash(art.x(u), art.y(v), (drift + random() - 0.5) * 170 * size, -(40 + random() * 130) * size, (16 + random() * 26) * size, 0.5 + random() * 0.5)
        }
        for (let index = puffs.length - 1; index >= 0; index -= 1) {
          const puff = puffs[index]
          puff.age += delta
          puff.x += puff.vx * delta
          puff.y += puff.vy * delta
          puff.vy += 190 * art.scale * delta
          if (puff.age > puff.ttl) puffs.splice(index, 1)
        }
        for (let index = sparks.length - 1; index >= 0; index -= 1) {
          const spark = sparks[index]
          spark.age += delta
          spark.x += spark.vx * delta
          spark.y += spark.vy * delta
          spark.vy += 620 * art.scale * delta
          if (spark.age > spark.ttl) sparks.splice(index, 1)
        }
        streaks.forEach((streak) => {
          streak.z -= (24 + (party > 0 ? 14 : 0)) * delta
          if (streak.z < 1.6) {
            streak.z += 48
            streak.x = (random() - 0.5) * 27
          }
        })
        rain.forEach((drop) => {
          drop.reach += drop.speed * (0.35 + drop.reach * 1.5) * delta
          if (drop.reach > 1.1) {
            drop.reach = 0.06 + random() * 0.1
            drop.angle = random() * TAU
          }
        })
        flashes.forEach((flash) => {
          flash.age += delta * (party > 0 ? 1.8 : 1)
          if (flash.age > flash.ttl) {
            flash.age = 0
            flash.u = random()
            flash.v = random()
          }
        })
        if (party > 0) {
          nextRocket -= delta
          if (nextRocket <= 0) {
            nextRocket = 0.34
            fireworks.launch((0.08 + random() * 0.84) * viewport.width, viewport.height * 0.55, viewport.height * (0.08 + random() * 0.24), 150 + random() * 100)
          }
        }
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') enter(0.5)
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 3.6 : 8
          nextCar = 0
          nextRocket = 0
          emitAudioEvent?.({ cue: 'race-lap', x: 0.5, intensity: 0.5 })
        }
        if (moment === 'wrong') {
          yellow = 3
          tyreAt = 0
        }
      },
      render(context) {
        const { width, height } = viewport
        const art = mapArt(viewport)
        const scale = viewportScale(viewport)
        const project = createProject(art)

        const flash = Math.exp(-storm * 1.6) * smoothstep(storm / 0.35)
        drawGlow(context, art.x(0.565), art.y(0.35), 300 * art.scale, '#a8cbff', 0.12 + Math.sin(time * 0.7) * 0.04 + flash * 0.6)
        if (flash > 0.02) drawGlow(context, art.x(0.42), art.y(0.22), 330 * art.scale, '#7fa8ea', flash * 0.5)

        drawChopper(context, art, helicopter, chopper, time)
        fireworks.draw(context)
        drawStadium(context, art, time, party > 0 ? 1 : 0)
        flashes.forEach((spot) => {
          const pop = Math.sin(clamp(spot.age / 0.4) * Math.PI)
          if (pop < 0.02) return
          const u = spot.u * 0.29
          drawGlow(context, art.x(u), art.y(0.255 + u * 0.36 + spot.v * (0.14 - u * 0.2)), 26 * art.scale, '#ffffff', pop * 0.9)
        })

        drawRoad(context, art, project, streaks, time)
        drawPaintedCars(context, art, time)
        drawPuffs(context, puffs, false)
        ;[...cars].sort((a, b) => b.z - a.z).forEach((car) => drawCar(context, project, car, art.scale, time))
        drawPuffs(context, puffs, true)
        context.save()
        context.globalCompositeOperation = 'lighter'
        context.lineCap = 'round'
        context.lineWidth = 2.2 * scale
        sparks.forEach((spark) => {
          context.strokeStyle = withAlpha('#ffc36b', 1 - spark.age / spark.ttl)
          context.beginPath()
          context.moveTo(spark.x, spark.y)
          context.lineTo(spark.x - spark.vx * 0.05, spark.y - spark.vy * 0.05)
          context.stroke()
        })
        context.restore()

        if (tyreAt < 1.25) {
          const x = width * (1.1 - tyreAt * 1.05)
          const bounce = Math.abs(Math.cos(tyreAt * 11)) * Math.exp(-tyreAt * 1.6) * 210 * scale
          context.fillStyle = 'rgba(0,0,10,0.4)'
          context.beginPath()
          context.ellipse(x, height * 0.93, 50 * scale, 9 * scale, 0, 0, TAU)
          context.fill()
          tyre(context, x, height * 0.93 - 50 * scale - bounce, scale, -tyreAt * 16)
        }
        drawWavingFlags(context, viewport, scale, party > 0 ? checkered : caution, party > 0 ? party : yellow, time, party > 0 ? 2 : 1)
        drawRain(context, viewport, art, rain)
      },
    }
  },
}

function createProject(art: Art): Project {
  const centerX = art.x(VANISH.u)
  const centerY = art.y(VANISH.v)
  const focal = 1000 * art.scale
  return (x, y, z) => ({ x: centerX + (x * focal) / z, y: centerY + ((EYE - y) * focal) / z })
}

function drawPuffs(context: Context, puffs: Puff[], front: boolean) {
  puffs.forEach((puff) => {
    if (puff.front !== front) return
    const progress = puff.age / puff.ttl
    drawGlow(context, puff.x, puff.y, puff.size * (0.7 + progress * 1.9), SPRAY, 0.42 * (1 - progress) * smoothstep(progress * 8), false)
  })
}

/** Brilho esticado na vertical, como luz em asfalto molhado. */
function smear(context: Context, x: number, y: number, width: number, height: number, color: string, alpha: number) {
  context.save()
  context.translate(x, y)
  context.scale(1, height / width)
  drawGlow(context, 0, 0, width, color, alpha)
  context.restore()
}

/* ── Carros ───────────────────────────────────────────────────────────────── */

/** Seções do carro, da traseira ao bico: distância, meia largura, ombro, teto e meia largura do teto. */
const SECTIONS: Array<[number, number, number, number, number]> = [
  [0, 0.97, 0.7, 0.74, 0.7],
  [0.5, 1, 0.76, 0.84, 0.62],
  [1.3, 0.99, 0.74, 1.04, 0.52],
  [2, 0.94, 0.66, 1.08, 0.5],
  [2.7, 0.94, 0.62, 0.94, 0.5],
  [3.3, 0.98, 0.6, 0.64, 0.55],
  [4.4, 0.84, 0.36, 0.38, 0.6],
]

function section(at: number) {
  let index = 0
  while (index < SECTIONS.length - 2 && SECTIONS[index + 1][0] < at) index += 1
  const a = SECTIONS[index]
  const b = SECTIONS[index + 1]
  const t = clamp((at - a[0]) / (b[0] - a[0]))
  return { half: lerp(a[1], b[1], t), shoulder: lerp(a[2], b[2], t), roof: lerp(a[3], b[3], t), top: lerp(a[4], b[4], t) }
}

/** Carro em perspectiva real: fatias da frente para trás, com a traseira detalhada por cima. */
function drawCar(context: Context, project: Project, car: Car, artScale: number, time: number) {
  const { x, z } = car
  const unit = (1000 * artScale) / z
  const fade = smoothstep((64 - z) / 24)
  const shape = (points: Array<[number, number]>, depth: number) => {
    context.beginPath()
    points.forEach(([px, py]) => {
      const point = project(x + px, py, z + depth)
      context.lineTo(point.x, point.y)
    })
    context.closePath()
  }
  const place = (px: number, py: number, depth = 0) => project(x + px, py, z + depth)
  const mirrored = (points: Array<[number, number]>): Array<[number, number]> => [...points, ...points.map(([px, py]): [number, number] => [-px, py]).reverse()]

  context.save()
  context.globalAlpha = fade
  context.lineJoin = 'round'

  const floor = place(0, 0)
  smear(context, floor.x - unit * 0.62, floor.y + unit * 0.75, unit * 0.36, unit * 1.1, '#ff2f4c', 0.75)
  smear(context, floor.x + unit * 0.62, floor.y + unit * 0.75, unit * 0.36, unit * 1.1, '#ff2f4c', 0.75)
  smear(context, floor.x, floor.y + unit * 0.4, unit * 1.3, unit * 0.5, car.neon, 0.6)
  context.fillStyle = 'rgba(2,3,12,0.75)'
  context.beginPath()
  ;[[-1, 0], [1, 0], [0.9, 4.2], [-0.9, 4.2]].forEach(([px, depth]) => {
    const point = place(px, 0, depth)
    context.lineTo(point.x, point.y)
  })
  context.fill()

  // Só o flanco voltado para a câmera aparece; `strip` une duas linhas ao longo do carro.
  const flank = x > 0 ? -1 : 1
  type Edge = (at: ReturnType<typeof section>) => [number, number]
  const strip = (from: number, to: number, low: Edge, high: Edge) => {
    const steps = 9
    context.beginPath()
    for (let step = 0; step <= steps * 2 + 1; step += 1) {
      const back = step > steps
      const depth = lerp(from, to, (back ? steps * 2 + 1 - step : step) / steps)
      const [px, py] = (back ? high : low)(section(depth))
      const point = place(px, py, depth)
      context.lineTo(point.x, point.y)
    }
    context.closePath()
  }
  const paintFill = (top: number, bottom: number, light: number, dark: number) => {
    const gradient = context.createLinearGradient(0, place(0, top).y, 0, place(0, bottom).y)
    gradient.addColorStop(0, shade(car.color, light))
    gradient.addColorStop(0.45, shade(car.color, (light + dark) / 2 - 0.1))
    gradient.addColorStop(1, shade(car.color, dark))
    return gradient
  }
  const bodyPaint = paintFill(0.8, 0.08, -0.08, -0.85)
  const shoulderLine = (side: number): Edge => ({ half, shoulder }) => [side * half * 0.86, shoulder]
  const roofLine = (side: number): Edge => ({ top, roof }) => [side * top, roof]

  strip(4.4, 0, shoulderLine(-1), shoulderLine(1))
  context.fillStyle = shade(car.color, -0.38)
  context.fill()
  const cabin: Array<[number, number, string]> = [[3.3, 2.4, '#16233c'], [2.45, 1.35, shade(car.color, -0.2)], [1.4, 0.45, '#0a1020'], [0.5, 0, shade(car.color, -0.28)]]
  cabin.forEach(([from, to, color]) => {
    strip(from, to, roofLine(-1), roofLine(1))
    context.fillStyle = color
    context.fill()
  })
  context.strokeStyle = shade(car.color, -0.3)
  context.lineWidth = Math.max(0.5, unit * 0.03)
  context.beginPath()
  ;[0.6, 0.8, 1, 1.2].forEach((depth) => {
    const { top, roof } = section(depth)
    const from = place(-top * 0.8, roof + 0.02, depth)
    const to = place(top * 0.8, roof + 0.02, depth)
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
  })
  context.stroke()
  strip(3.25, 0.5, shoulderLine(flank), roofLine(flank))
  context.fillStyle = '#101a30'
  context.fill()
  context.strokeStyle = shade(car.neon, 0.25)
  context.lineWidth = Math.max(0.5, unit * 0.014)
  context.stroke()
  ;[[2.5, 2.05, 0.16], [1.9, 1.75, 0.1]].forEach(([from, to, alpha]) => {
    strip(from, to, shoulderLine(flank), roofLine(flank))
    context.fillStyle = `rgba(170,205,255,${alpha})`
    context.fill()
  })
  strip(4.4, 0, ({ half }) => [flank * half * 0.95, 0.12], ({ half, shoulder }) => [flank * half, shoulder * 0.62])
  context.fillStyle = shade(car.color, -0.72)
  context.fill()
  strip(4.4, 0, ({ half, shoulder }) => [flank * half, shoulder * 0.45], shoulderLine(flank))
  context.fillStyle = bodyPaint
  context.fill()
  strip(2.6, 1.35, () => [flank * 0.99, 0.26], () => [flank * 0.99, 0.5])
  context.fillStyle = '#070a14'
  context.fill()
  ;[[0.86, 1, shade(car.color, 0.55), 0.02], [0.96, 0.14, car.neon, 0.03]].forEach(([wide, tall, color, thick], line) => {
    context.strokeStyle = String(color)
    context.lineWidth = Math.max(0.6, unit * Number(thick))
    context.beginPath()
    for (let step = 0; step <= 12; step += 1) {
      const depth = (step / 12) * 4.4
      const at = section(depth)
      const point = place(flank * at.half * Number(wide), line ? Number(tall) : at.shoulder, depth)
      context.lineTo(point.x, point.y)
    }
    context.stroke()
  })

  ;[0.95, 3.55].forEach((axle) => {
    ;[[0.37, '#04060d'], [0.26, '#5a6788'], [0.235, '#0c1120']].forEach(([radius, color], ring) => {
      context.fillStyle = String(color)
      context.beginPath()
      for (let step = 0; step < 16; step += 1) {
        const angle = (step / 16) * TAU
        const point = place(flank * (1.005 + ring * 0.004), 0.36 + Math.sin(angle) * Number(radius), axle + Math.cos(angle) * Number(radius))
        context.lineTo(point.x, point.y)
      }
      context.fill()
    })
    context.strokeStyle = '#8a98b8'
    context.lineWidth = Math.max(0.5, unit * 0.028)
    context.beginPath()
    for (let spoke = 0; spoke < 5; spoke += 1) {
      const angle = (spoke / 5) * TAU - time * 14
      const hub = place(flank * 1.02, 0.36, axle)
      const rim = place(flank * 1.02, 0.36 + Math.sin(angle) * 0.23, axle + Math.cos(angle) * 0.23)
      context.moveTo(hub.x, hub.y)
      context.lineTo(rim.x, rim.y)
    }
    context.stroke()
  })

  // Pneus traseiros, difusor e lanternas.
  ;[-1, 1].forEach((side) => {
    shape([[side * 0.62, 0], [side * 0.97, 0], [side * 0.97, 0.5], [side * 0.62, 0.5]], 0.05)
    context.fillStyle = '#05070f'
    context.fill()
  })
  shape(mirrored([[0.9, 0.2], [0.97, 0.42], [0.92, 0.66], [0.72, 0.74]]), 0)
  context.fillStyle = bodyPaint
  context.fill()
  shape(mirrored([[0.86, 0.44], [0.9, 0.62], [0.7, 0.66]]), 0)
  context.fillStyle = '#0a0d18'
  context.fill()
  shape(mirrored([[0.56, 0.12], [0.7, 0.4]]), 0)
  context.fill()
  context.strokeStyle = shade(car.color, -0.45)
  context.lineWidth = Math.max(0.6, unit * 0.022)
  context.beginPath()
  ;[-0.4, -0.2, 0, 0.2, 0.4].forEach((fin) => {
    const low = place(fin * 1.1, 0.12)
    const high = place(fin, 0.36)
    context.moveTo(low.x, low.y)
    context.lineTo(high.x, high.y)
  })
  context.stroke()

  const left = place(-0.84, 0.56)
  const right = place(0.84, 0.56)
  context.lineCap = 'round'
  ;[['#ff1f3f', 0.085], ['#ffb3bd', 0.032]].forEach(([color, thick]) => {
    context.strokeStyle = String(color)
    context.lineWidth = Math.max(1, unit * Number(thick))
    context.beginPath()
    context.moveTo(left.x, left.y)
    context.lineTo(left.x + unit * 0.5, left.y + unit * 0.05)
    context.moveTo(right.x, right.y)
    context.lineTo(right.x - unit * 0.5, right.y + unit * 0.05)
    context.stroke()
  })
  drawGlow(context, left.x + unit * 0.2, left.y, unit * 0.55, '#ff2f4c', 0.7)
  drawGlow(context, right.x - unit * 0.2, right.y, unit * 0.55, '#ff2f4c', 0.7)

  const flame = car.boost > 0.4 ? 1 : Math.max(0, Math.sin(car.age * 5 + car.weave) - 0.75) * 3
  ;[-0.16, 0.16].forEach((offset) => {
    const pipe = place(offset, 0.4)
    context.fillStyle = '#7d8aa6'
    context.beginPath()
    context.arc(pipe.x, pipe.y, unit * 0.062, 0, TAU)
    context.fill()
    context.fillStyle = '#080a12'
    context.beginPath()
    context.arc(pipe.x, pipe.y, unit * 0.048, 0, TAU)
    context.fill()
    if (flame > 0.05) {
      const flicker = 0.85 + Math.sin(time * 31 + offset * 9) * 0.15
      drawGlow(context, pipe.x, pipe.y + unit * 0.06, unit * 0.5 * flicker, '#5f8dff', flame)
      drawGlow(context, pipe.x, pipe.y, unit * 0.2 * flicker, '#fff1c9', flame)
    }
  })

  ;[-0.5, 0.5].forEach((strut) => {
    shape([[strut - 0.03, 0.72], [strut + 0.03, 0.72], [strut * 1.15 + 0.03, 1.06], [strut * 1.15 - 0.03, 1.06]], 0.1)
    context.fillStyle = '#0c101d'
    context.fill()
  })
  shape(mirrored([[1.02, 1.0], [1.04, 1.14], [0.6, 1.1]]), 0.05)
  context.fillStyle = shade(car.color, -0.05)
  context.fill()
  const tipA = place(-1.03, 1.13)
  const tipB = place(1.03, 1.13)
  context.strokeStyle = shade(car.neon, 0.4)
  context.lineWidth = Math.max(0.6, unit * 0.02)
  context.beginPath()
  context.moveTo(tipA.x, tipA.y)
  context.lineTo(place(-0.6, 1.1).x, place(-0.6, 1.1).y)
  context.lineTo(place(0.6, 1.1).x, place(0.6, 1.1).y)
  context.lineTo(tipB.x, tipB.y)
  context.stroke()
  context.restore()
}

/* ── Pista e estádio ──────────────────────────────────────────────────────── */

function drawRoad(context: Context, art: Art, project: Project, streaks: Array<{ x: number; z: number; long: number; tone: number }>, time: number) {
  // Manchas de luz da pintura, que respiram e escorrem.
  const pools: Array<[number, number, number, string]> = [
    [0.08, 0.72, 150, PINK], [0.21, 0.88, 170, PINK], [0.555, 0.83, 90, '#7fc4ff'], [0.442, 0.7, 60, '#9fd0ff'],
    [0.86, 0.82, 150, PINK], [0.96, 0.75, 150, '#ff4a3c'], [0.05, 0.9, 170, '#2f9dff'], [0.72, 0.75, 80, '#b98cff'],
  ]
  pools.forEach(([u, v, size, color], index) => {
    const pulse = 0.2 + 0.13 * Math.sin(time * (1.1 + index * 0.17) + index * 2)
    smear(context, art.x(u), art.y(v), size * art.scale, size * art.scale * (0.7 + 0.12 * Math.sin(time * 1.7 + index)), color, pulse)
  })
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  streaks.forEach((streak) => {
    const near = project(streak.x, 0, streak.z)
    const far = project(streak.x, 0, streak.z + streak.long)
    const side = streak.x / 13
    const color = streak.tone < 0.35 ? '#bfe0ff' : side < -0.35 ? (streak.tone < 0.7 ? PINK : '#3fa9ff') : side > 0.35 ? (streak.tone < 0.75 ? PINK : '#ff8a4c') : '#6fb4ff'
    context.strokeStyle = withAlpha(color, 0.6 * smoothstep((50 - streak.z) / 26))
    context.lineWidth = clamp((9 * art.scale) / streak.z, 0.6, 4)
    context.beginPath()
    context.moveTo(near.x, near.y)
    context.lineTo(far.x, far.y)
    context.stroke()
  })
  context.restore()
}

/** Faixas luminosas já pintadas: pulsos de luz correm por elas rumo ao fundo. */
const STRIPS: Array<[number, number, number, number, string, number]> = [
  [0, 0.005, 0.21, 0.22, CYAN, 26],
  [0, 0.215, 0.21, 0.335, '#8ff5ff', 40],
  [0.99, 0, 0.665, 0.46, '#ffbe6b', 40],
  [1, 0.14, 0.745, 0.41, PINK, 34],
  [0.88, 0.1, 0.83, 0.185, '#55b8ff', 30],
]

function drawStadium(context: Context, art: Art, time: number, party: number) {
  STRIPS.forEach(([u1, v1, u2, v2, color, size], index) => {
    for (let dot = 0; dot < 5; dot += 1) {
      const at = wrap(time * (0.3 + party * 0.35) + dot / 5 + index * 0.13)
      const near = 1 - at * 0.65
      drawGlow(context, art.x(lerp(u1, u2, at)), art.y(lerp(v1, v2, at)), size * 1.5 * near * art.scale, color, Math.sin(at * Math.PI) * (0.6 + party * 0.35))
    }
  })
  const sweep = [[0.215, 0.05, 0.5], [0.24, 0.07, -0.4]]
  sweep.forEach(([u, v, phase], index) => {
    const angle = 0.75 + Math.sin(time * 0.45 + phase * 4) * 0.35 - index * 0.2
    drawBeam(context, art.x(u), art.y(v), angle, 620 * art.scale, 0.085, '#bfe6ff', 0.2 + party * 0.1)
  })
  // Placa ambulante e luz vermelha das torres.
  const blink = smoothstep(Math.sin(time * 2.2) * 1.5)
  drawGlow(context, art.x(0.857), art.y(0.02), 34 * art.scale, RED, blink)
  drawGlow(context, art.x(0.739), art.y(0.17), 22 * art.scale, RED, 1 - blink)
}

function drawBeam(context: Context, x: number, y: number, angle: number, length: number, spread: number, color: string, alpha: number) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.globalCompositeOperation = 'lighter'
  const gradient = context.createLinearGradient(0, 0, length, 0)
  gradient.addColorStop(0, withAlpha(color, alpha * 1.6))
  gradient.addColorStop(1, withAlpha(color, 0))
  context.fillStyle = gradient
  ;[1, 0.55].forEach((share) => {
    context.beginPath()
    context.moveTo(0, -2)
    context.lineTo(length, -length * spread * share)
    context.lineTo(length, length * spread * share)
    context.lineTo(0, 2)
    context.fill()
  })
  context.restore()
}

/** Lanternas dos dois carros da pintura e o rastro vermelho que elas deixam. */
function drawPaintedCars(context: Context, art: Art, time: number) {
  const lamps: Array<[number, number, number]> = [[0.077, 0.515, 40], [0.18, 0.517, 46], [0.868, 0.551, 52], [0.985, 0.55, 46], [0.442, 0.562, 16], [0.474, 0.562, 16]]
  lamps.forEach(([u, v, size], index) => {
    const pulse = 0.62 + Math.sin(time * 2.6 + index * 1.4) * 0.16
    context.save()
    context.translate(art.x(u), art.y(v))
    context.scale(1.7, 0.75)
    drawGlow(context, 0, 0, size * art.scale, '#ff2442', pulse)
    context.restore()
    smear(context, art.x(u), art.y(v + 0.15), size * 0.8 * art.scale, size * 2.4 * art.scale, '#ff2f50', pulse * 0.4)
  })
}

function drawChopper(context: Context, art: Art, sprite: ReturnType<typeof createSprite>, at: number, time: number) {
  if (at > 1.2) return
  const x = art.x(at)
  const y = art.y(0.17 + Math.sin(time * 0.7) * 0.02)
  const size = 0.95 * art.scale
  drawBeam(context, x + 34 * size, y + 26 * size, 1.5 + Math.sin(time * 0.8) * 0.4, 430 * art.scale, 0.13, '#dff2ff', 0.34)
  sprite(context, x, y, size, 0.07)
  context.fillStyle = 'rgba(190,215,240,0.32)'
  context.beginPath()
  context.ellipse(x + 20 * size, y - 33 * size, 98 * size, 7 * size, 0.07, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(225,240,255,0.7)'
  context.lineWidth = 2.4 * size
  const blade = Math.cos(time * 21) * 96 * size
  context.beginPath()
  context.moveTo(x + 20 * size - blade, y - 33 * size)
  context.lineTo(x + 20 * size + blade, y - 33 * size)
  context.stroke()
  drawGlow(context, x - 100 * size, y - 16 * size, 22 * size, RED, smoothstep(Math.sin(time * 4)))
  drawGlow(context, x + 34 * size, y + 26 * size, 26 * size, '#ffffff', 0.9)
}

function paintHelicopter(context: Context) {
  const body = context.createLinearGradient(0, -30, 0, 34)
  body.addColorStop(0, '#6f86a8')
  body.addColorStop(0.5, '#26324b')
  body.addColorStop(1, '#0c111f')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(-14, -20)
  context.lineTo(-96, -14)
  context.lineTo(-112, -36)
  context.lineTo(-120, -35)
  context.lineTo(-110, -2)
  context.lineTo(-24, 10)
  context.quadraticCurveTo(-14, 26, 20, 26)
  context.lineTo(52, 25)
  context.quadraticCurveTo(82, 18, 76, 2)
  context.quadraticCurveTo(60, -24, 28, -25)
  context.closePath()
  context.fill()
  context.fillRect(16, -34, 8, 12)
  context.fillStyle = '#8fdcf2'
  context.beginPath()
  context.moveTo(34, -19)
  context.quadraticCurveTo(60, -18, 71, 3)
  context.lineTo(38, 4)
  context.closePath()
  context.fill()
  context.fillRect(6, -14, 20, 14)
  context.strokeStyle = '#8fa4c4'
  context.lineWidth = 3
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-16, 42)
  context.lineTo(62, 42)
  context.quadraticCurveTo(72, 41, 74, 35)
  context.moveTo(2, 25)
  context.lineTo(-2, 42)
  context.moveTo(42, 25)
  context.lineTo(46, 42)
  context.stroke()
  context.fillStyle = RED
  context.fillRect(-90, -10, 62, 4)
}

function paintTyre(context: Context) {
  const rings: Array<[number, string]> = [[50, '#05060c'], [46, '#1c2133'], [30, '#ffd21f'], [27, '#12162a'], [24, '#8792ad'], [8, '#1b2036']]
  rings.forEach(([radius, color]) => {
    context.fillStyle = color
    context.beginPath()
    context.arc(0, 0, radius, 0, TAU)
    context.fill()
  })
  context.strokeStyle = '#12162a'
  context.lineWidth = 7
  context.beginPath()
  for (let spoke = 0; spoke < 5; spoke += 1) {
    const angle = (spoke / 5) * TAU
    context.moveTo(Math.cos(angle) * 9, Math.sin(angle) * 9)
    context.lineTo(Math.cos(angle + 0.25) * 23, Math.sin(angle + 0.25) * 23)
  }
  context.stroke()
}

function drawWavingFlags(context: Context, { width, height }: LivingSceneViewport, scale: number, flag: ReturnType<typeof createFlag>, remaining: number, time: number, count: number) {
  if (remaining <= 0) return
  const rise = smoothstep(remaining / 0.6)
  for (let index = 0; index < count; index += 1) {
    const side = index ? 1 : -1
    const swing = Math.sin(time * 4.4 + index * 1.4)
    context.save()
    context.translate(index ? width * 0.97 : width * 0.03, height + (1 - rise) * 430 * scale)
    context.rotate(-side * 0.22 + swing * 0.2)
    if (index) context.scale(-1, 1)
    context.strokeStyle = '#d5dcea'
    context.lineCap = 'round'
    context.lineWidth = 7 * scale
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -390 * scale)
    context.stroke()
    flag(context, 0, -388 * scale, 1.75 * scale, time * 1.3 + index, 1.2)
    context.restore()
  }
}

/** Chuva vista de dentro da corrida: os riscos abrem a partir do ponto de fuga. */
function drawRain(context: Context, { width, height, density }: LivingSceneViewport, art: Art, rain: Array<{ angle: number; reach: number }>) {
  const x = art.x(VANISH.u)
  const y = art.y(VANISH.v) - height * 0.12
  const far = Math.hypot(width, height) * 0.62
  const visible = Math.round(rain.length * density)
  for (let layer = 0; layer < 3; layer += 1) {
    context.strokeStyle = `rgba(190,216,255,${0.24 + layer * 0.16})`
    context.lineWidth = 0.7 + layer * 0.55
    context.beginPath()
    for (let index = 0; index < visible; index += 1) {
      const drop = rain[index]
      if (Math.min(2, Math.floor(drop.reach * 3)) !== layer) continue
      const start = drop.reach * far
      const end = start * (1.05 + drop.reach * 0.06)
      context.moveTo(x + Math.cos(drop.angle) * start, y + Math.sin(drop.angle) * start)
      context.lineTo(x + Math.cos(drop.angle) * end, y + Math.sin(drop.angle) * end + drop.reach * 9)
    }
    context.stroke()
  }
}
