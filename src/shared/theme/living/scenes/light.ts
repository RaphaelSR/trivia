import { createFalling, createLayer, createSprite, drawGlow, fillGradient, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

const INDIGO = '#4f46e5'
const CYAN = '#22d3ee'
const SKY = '#60a5fa'

type Point = { x: number; y: number }
type Burst = { age: number; x: number; lean: number; curl: number; size: number }

const WAVES = [
  { base: 0.5, height: 0.085, length: 1.15, speed: 0.1, color: CYAN, alpha: 0.08 },
  { base: 0.62, height: 0.075, length: 1.5, speed: -0.13, color: SKY, alpha: 0.1 },
  { base: 0.74, height: 0.06, length: 1.3, speed: 0.17, color: INDIGO, alpha: 0.075 },
  { base: 0.87, height: 0.045, length: 1.8, speed: -0.22, color: CYAN, alpha: 0.13 },
]

/** Ateliê claro: ondas de luz, quadros de filme, ingressos e aviões de papel. */
export const renderer: LivingSceneRenderer = {
  create({ random }) {
    const backdrop = createLayer(paintBackdrop)
    const frames = [paintHills, paintSea, paintPlanet].map((paint) => createSprite(300, 210, (context) => paintFilmFrame(context, paint)))
    const ticket = createSprite(150, 80, paintTicket)
    // Cada faixa anda junta, no mesmo passo, para os quadros nunca se cobrirem.
    const lanes = [
      { y: 0.2, speed: 0.0075, start: 0.62 },
      { y: 0.53, speed: -0.0095, start: 0.18 },
      { y: 0.84, speed: 0.0085, start: 0.86 },
    ]
    const floaters = lanes.flatMap((lane, row) => [0, 1, 2, 3].map((order) => ({
      row,
      x: lane.start + order * 0.35,
      y: lane.y + (order % 2 ? 0.035 : -0.02),
      speed: lane.speed,
      size: 0.86 + random() * 0.3,
      phase: random() * TAU,
      kind: order % 2 ? -1 : [[0, 1], [1, 2], [1, 0]][row][order / 2],
    })))
    const planes = [
      { y: 0.3, size: 1.25, speed: 0.055, offset: 0.36, loop: 0.42, direction: 1 },
      { y: 0.66, size: 0.95, speed: 0.044, offset: 0.7, loop: 0.6, direction: -1 },
      { y: 0.86, size: 1.1, speed: 0.05, offset: 0.02, loop: 0.35, direction: 1 },
    ]
    const petals = createFalling({
      random,
      count: 34,
      flip: true,
      speed: [0.018, 0.045],
      size: [0.7, 1.7],
      wind: 0.006,
      draw(context, index) {
        context.fillStyle = withAlpha(index % 2 ? INDIGO : CYAN, 0.17)
        context.fillRect(-4.5, -3, 9, 6)
      },
    })

    let time = 0
    let joy = 0
    let sag = 0
    let bursts: Burst[] = []
    let waveFills: CanvasGradient[] = []
    let fillKey = ''

    const throwPlanes = (count: number) => {
      bursts = Array.from({ length: count }, (_, index) => ({
        age: -(index % 6) * 0.13 - Math.floor(index / 6) * 0.7,
        x: (index + 0.5) / count,
        lean: ((index + 0.5) / count - 0.5) * 0.9 + (random() - 0.5) * 0.2,
        curl: random() * TAU,
        size: 0.75 + random() * 0.55,
      }))
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        joy *= Math.exp(-0.6 * delta)
        sag *= Math.exp(-0.9 * delta)
        petals.update(delta)
        bursts.forEach((burst) => { burst.age += delta })
        if (bursts.length && bursts.every((burst) => burst.age > 3.4)) bursts = []
      },
      react(moment) {
        if (moment === 'card-open') petals.gust()
        if (moment === 'wrong') sag = 1
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          petals.gust()
          throwPlanes(moment === 'correct' ? 9 : 24)
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        backdrop.draw(context, viewport)

        drawGlow(context, width * (0.2 + Math.sin(time * 0.09) * 0.12), height * 0.3, 420 * scale, '#c7d2fe', 0.34, false)
        drawGlow(context, width * (0.82 + Math.cos(time * 0.07) * 0.1), height * 0.42, 460 * scale, '#bff1fa', 0.48, false)

        const key = `${width}|${height}`
        if (key !== fillKey) {
          fillKey = key
          waveFills = WAVES.map((wave) => {
            const gradient = context.createLinearGradient(0, height * (wave.base - wave.height), 0, height * (wave.base + 0.34))
            gradient.addColorStop(0, withAlpha(wave.color, wave.alpha))
            gradient.addColorStop(1, withAlpha(wave.color, 0))
            return gradient
          })
        }

        WAVES.forEach((wave, index) => {
          drawWave(context, viewport, wave, waveFills[index], time, joy, sag)
          floaters.forEach((item) => {
            if (item.row !== index) return
            const x = (wrap(item.x + time * item.speed, 1.4) - 0.2) * Math.max(width, 900 * scale) - Math.max(0, 900 * scale - width) / 2
            const y = (item.y + Math.sin(time * 0.32 + item.phase) * 0.025 - joy * 0.03 + sag * 0.025) * height
            const tilt = Math.sin(time * 0.21 + item.phase) * 0.2 + joy * Math.sin(time * 2.4 + item.phase) * 0.06
            const size = item.size * scale
            if (item.kind < 0) ticket(context, x, y, size, tilt * 1.6, 1, 0.45 + Math.abs(Math.cos(time * 0.42 + item.phase)) * 0.55)
            else frames[item.kind](context, x, y, size, tilt)
          })
        })

        petals.draw(context, viewport)
        planes.forEach((plane) => {
          // O rastro usa a volta atual, senão ligaria a saída à entrada seguinte.
          const lap = Math.floor(time * plane.speed + plane.offset)
          const cycle = (at: number) => {
            const progress = at * plane.speed + plane.offset - lap
            const turn = smoothstep((progress - plane.loop) / 0.2) * TAU
            const radius = 70 * scale * plane.size
            const travel = lerp(-0.2, 1.2, progress) * width + Math.sin(turn) * radius
            return {
              x: plane.direction > 0 ? travel : width - travel,
              y: height * (plane.y + Math.sin(at * 0.5 + plane.offset * 9) * 0.03) - (1 - Math.cos(turn)) * radius
                + sag * Math.sin(Math.min(1, (1 - sag) * 1.6) * Math.PI) * 60 * scale,
            }
          }
          drawPlane(context, cycle, time, plane.size * scale, 1, 2.4)
        })
        bursts.forEach((burst) => {
          if (burst.age <= 0 || burst.age >= 3.4) return
          const path = (age: number) => {
            const progress = Math.max(0, age) / 3.4
            return {
              x: (burst.x + burst.lean * progress) * width + Math.sin(progress * 5 + burst.curl) * 46 * scale,
              y: height * (1.1 - (1 - (1 - progress) ** 1.7) * 1.35),
            }
          }
          drawPlane(context, path, burst.age, burst.size * scale, 1, 0.55)
        })
      },
    }
  },
}

function paintBackdrop(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  fillGradient(context, 0, 0, width, height, [
    [0, '#ffffff'],
    [0.45, '#fafbff'],
    [1, '#edf3ff'],
  ])
}

function drawWave(
  context: CanvasRenderingContext2D,
  { width, height }: LivingSceneViewport,
  wave: (typeof WAVES)[number],
  fill: CanvasGradient,
  time: number,
  joy: number,
  sag: number,
) {
  const lift = height * wave.height * (1 + joy * 0.9 - sag * 0.55)
  const base = height * (wave.base - joy * 0.02 + sag * 0.02)
  const stretch = Math.max(0.55, Math.min(1, width / height))
  const at = (u: number) => base
    + Math.sin(u * TAU * wave.length * stretch + time * wave.speed * 4) * lift
    + Math.sin(u * TAU * wave.length * stretch * 0.47 - time * wave.speed * 2.6 + wave.base * 8) * lift * 0.7
  context.beginPath()
  context.moveTo(0, at(0))
  for (let step = 1; step <= 28; step += 1) context.lineTo((step / 28) * width, at(step / 28))
  context.strokeStyle = withAlpha(wave.color, 0.16)
  context.lineWidth = 1.5
  context.stroke()
  context.lineTo(width, height)
  context.lineTo(0, height)
  context.closePath()
  context.fillStyle = fill
  context.fill()
}

/** Avião de dobradura que segue `path` e deixa um rastro pontilhado. */
function drawPlane(context: CanvasRenderingContext2D, path: (at: number) => Point, at: number, size: number, alpha: number, trail: number) {
  const now = path(at)
  const before = path(at - 0.05)
  context.save()
  context.lineCap = 'round'
  context.lineWidth = 2 * size
  context.setLineDash([1, 9 * size])
  context.lineDashOffset = 0
  for (let part = 0; part < 3; part += 1) {
    context.strokeStyle = withAlpha(INDIGO, 0.34 * (1 - part / 3) * alpha)
    context.beginPath()
    for (let step = 0; step <= 6; step += 1) {
      const point = path(at - trail * ((part + step / 6) / 3) - 0.08)
      if (step) context.lineTo(point.x, point.y)
      else context.moveTo(point.x, point.y)
    }
    context.stroke()
  }
  context.setLineDash([])
  context.translate(now.x, now.y)
  const angle = Math.atan2(now.y - before.y, now.x - before.x)
  context.rotate(angle)
  context.scale(size, size * (now.x < before.x ? -1 : 1))
  context.lineJoin = 'round'
  context.lineWidth = 1
  context.strokeStyle = 'rgba(79,70,229,0.4)'
  const facets: Array<[string, number[]]> = [
    ['#c9d3fb', [36, 0, -26, -21, -13, -4]],
    ['#a5b4fc', [36, 0, -13, -4, -17, 14]],
    ['#f5f8ff', [36, 0, -13, -4, -32, 5]],
  ]
  facets.forEach(([color, points]) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(points[0], points[1])
    context.lineTo(points[2], points[3])
    context.lineTo(points[4], points[5])
    context.closePath()
    context.fill()
    context.stroke()
  })
  context.restore()
}

function paintFilmFrame(context: CanvasRenderingContext2D, paint: (context: CanvasRenderingContext2D) => void) {
  context.beginPath()
  context.roundRect(-140, -96, 280, 192, 14)
  for (let hole = 0; hole < 8; hole += 1) {
    context.roundRect(-128 + hole * 33.5, -87, 20, 13, 4)
    context.roundRect(-128 + hole * 33.5, 74, 20, 13, 4)
  }
  context.roundRect(-126, -64, 252, 128, 8)
  context.fillStyle = withAlpha(INDIGO, 0.11)
  context.fill('evenodd')
  context.strokeStyle = withAlpha(INDIGO, 0.14)
  context.lineWidth = 1
  context.stroke()
  context.beginPath()
  context.roundRect(-126, -64, 252, 128, 8)
  context.clip()
  context.fillStyle = 'rgba(255,255,255,0.62)'
  context.fillRect(-126, -64, 252, 128)
  paint(context)
}

function paintHills(context: CanvasRenderingContext2D) {
  context.fillStyle = withAlpha(CYAN, 0.2)
  context.beginPath()
  context.arc(52, -18, 24, 0, TAU)
  context.fill()
  ;[[-60, 74, 0.12], [30, 92, 0.1], [104, 60, 0.13]].forEach(([x, size, alpha]) => {
    context.fillStyle = withAlpha(INDIGO, alpha)
    context.beginPath()
    context.moveTo(x - size, 64)
    context.lineTo(x, 64 - size)
    context.lineTo(x + size, 64)
    context.fill()
  })
}

function paintSea(context: CanvasRenderingContext2D) {
  context.fillStyle = withAlpha(INDIGO, 0.15)
  context.beginPath()
  context.moveTo(-8, 22)
  context.lineTo(-8, -46)
  context.lineTo(40, 22)
  context.moveTo(-14, 22)
  context.lineTo(-14, -30)
  context.lineTo(-44, 22)
  context.moveTo(-50, 27)
  context.lineTo(48, 27)
  context.lineTo(32, 44)
  context.lineTo(-36, 44)
  context.fill()
  context.fillStyle = withAlpha(CYAN, 0.2)
  context.beginPath()
  context.moveTo(-126, 38)
  for (let x = -126; x <= 126; x += 6) context.lineTo(x, 38 + Math.sin(x * 0.1) * 5)
  context.lineTo(126, 64)
  context.lineTo(-126, 64)
  context.fill()
}

function paintPlanet(context: CanvasRenderingContext2D) {
  context.fillStyle = withAlpha(SKY, 0.24)
  context.beginPath()
  context.arc(0, 0, 32, 0, TAU)
  context.fill()
  context.strokeStyle = withAlpha(INDIGO, 0.2)
  context.lineWidth = 5
  context.beginPath()
  context.ellipse(0, 0, 58, 14, -0.35, 0, TAU)
  context.stroke()
  context.fillStyle = withAlpha(INDIGO, 0.2)
  ;[[-92, -34], [-76, 30], [84, 34], [98, -26], [60, -46], [-46, -48]].forEach(([x, y]) => {
    context.beginPath()
    context.arc(x, y, 3, 0, TAU)
    context.fill()
  })
}

function paintTicket(context: CanvasRenderingContext2D) {
  context.beginPath()
  context.moveTo(-66, -32)
  context.lineTo(66, -32)
  context.lineTo(66, -10)
  context.arc(66, 0, 10, -Math.PI / 2, Math.PI / 2, true)
  context.lineTo(66, 32)
  context.lineTo(-66, 32)
  context.lineTo(-66, 10)
  context.arc(-66, 0, 10, Math.PI / 2, -Math.PI / 2, true)
  context.closePath()
  context.fillStyle = '#e4f9fd'
  context.fill()
  context.strokeStyle = withAlpha('#0891b2', 0.3)
  context.lineWidth = 1.5
  context.stroke()
  context.setLineDash([4, 5])
  context.beginPath()
  context.moveTo(30, -26)
  context.lineTo(30, 26)
  context.stroke()
  context.setLineDash([])
  context.fillStyle = withAlpha('#0891b2', 0.3)
  context.beginPath()
  for (let corner = 0; corner < 10; corner += 1) {
    const angle = -Math.PI / 2 + (corner / 10) * TAU
    const radius = corner % 2 ? 7 : 16
    context.lineTo(-16 + Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  context.fill()
}
