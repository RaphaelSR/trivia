import {
  POSES,
  blendPose,
  createClouds,
  createFalling,
  createLayer,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  shade,
  walkPose,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]
type Camera = { x: number; y: number; focus: number; bottom: number }
type Frame = { y: number; z: number; sin: number; cos: number }
type Box = { s: number; x: number; length: number; width: number; height: number; from?: number; inset?: number }
type Item = { depth: number; draw: () => void }

/* A cidade é uma fita: reta até FLAT e depois dobrada com raio RADIUS. */
const FLAT = 11.5
const RADIUS = 4.3
const CITY_LENGTH = 37
const EYE = 2.5
const NEAR = 1.1
const HAZE = '#cfe0ee'

const SUIT: FigureStyle = {
  skin: '#e2b18c', hair: '#2a1b14', shirt: '#26304a', shorts: '#26304a', socks: '#26304a', shoes: '#11141f', sleeve: 'long',
}
const SUITS: FigureStyle[] = [
  SUIT,
  { ...SUIT, skin: '#8a5836', hair: '#15100f', shirt: '#6b5a4a', shorts: '#6b5a4a', socks: '#6b5a4a' },
  { ...SUIT, skin: '#f0c8a0', hair: '#6b3d1e', shirt: '#7d2f3c', shorts: '#2b2530', socks: '#2b2530' },
  { ...SUIT, skin: '#c98f62', hair: '#1a1412', shirt: '#4b6079', shorts: '#4b6079', socks: '#4b6079' },
]
const FLOATING: Pose = { lean: -0.12, hip: 0, armL: [1.25, 0.5], armR: [-1.1, -0.4], legL: [0.5, -0.8], legR: [-0.35, -0.45] }

/** Assalto em sonho: a cidade dobra sobre si mesma, escadas sem fim e um pião que não cai. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const buildings = createBuildings(random)
    const trees = Array.from({ length: 46 }, (_, index) => ({
      s: 1 + Math.floor(index / 2) * 1.55, x: index % 2 ? 1.28 : -1.28, size: 0.2 + random() * 0.08,
    }))
    const cars = Array.from({ length: 22 }, (_, index) => ({
      s: (index / 22) * CITY_LENGTH + random(),
      lane: index % 2 ? 0.78 : -0.78,
      speed: 0.95,
      color: ['#d8453b', '#f3c23c', '#3d7fc4', '#f4f4f0', '#2f3a4c', '#3fa58c'][index % 6],
    }))
    const trams = [-3.62, 3.62].map((x, index) => ({ x, s: index * 14 + 6, direction: index ? 1 : -1 }))
    const walkers = Array.from({ length: 34 }, (_, index) => ({
      s: random() * CITY_LENGTH, x: (index % 2 ? 1 : -1) * (1.12 + random() * 0.2), direction: random() < 0.5 ? 1 : -1,
      phase: random() * TAU, style: SUITS[index % SUITS.length],
    }))
    const floaters = Array.from({ length: 4 }, (_, index) => ({
      x: [0.24, 0.47, 0.7, 0.96][index], y: [0.2, 0.5, 0.3, 0.62][index], size: [150, 118, 132, 170][index], phase: random() * TAU,
      spin: (random() < 0.5 ? -1 : 1) * (0.1 + random() * 0.09), style: SUITS[index],
    }))
    const debris = Array.from({ length: 34 }, (_, index) => ({
      x: random(), y: random(), size: 7 + random() ** 2 * 30, spin: (random() - 0.5) * 0.7, phase: random() * TAU,
      kind: index % 3, drift: (random() - 0.5) * 0.008, corners: Array.from({ length: 6 }, () => 0.65 + random() * 0.5),
    }))
    const papers = createFalling({
      random, count: 26, flip: true, speed: [0.012, 0.035], size: [0.7, 1.6], wind: 0.012,
      draw(context, index) {
        context.fillStyle = index % 4 ? '#ffffff' : '#f3e3bd'
        context.fillRect(-7, -9, 14, 18)
        context.fillStyle = 'rgba(70,90,120,0.35)'
        for (let line = 0; line < 4; line += 1) context.fillRect(-5, -6 + line * 4, line === 3 ? 6 : 10, 1.2)
      },
    })
    const clouds = createClouds(random, '#ffffff', 6, 'rgba(110,140,180,0.18)')
    const mist = createClouds(random, '#ffffff', 4, 'rgba(150,175,205,0.2)')
    const backdrop = createLayer(paintBackdrop, 40)
    const light = createLayer(paintLight)

    let time = 0
    let fold = 0.8
    let joy = 0
    let doubt = 0
    let burst = 0
    let roll = 0
    let finale = 0
    let train = 22

    return {
      resize() {},
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4)
        doubt = Math.max(0, doubt - delta / 2.6)
        finale = Math.max(0, finale - delta / 9)
        burst *= Math.exp(-0.55 * delta)
        const wanted = Math.max(0.74 + Math.sin(time * 0.17 - 0.3) * 0.2, smoothstep(joy * 2) * 1.02, smoothstep(finale * 3))
        fold += (wanted - fold) * (1 - Math.exp(-1.1 * delta))
        const lean = Math.sin(time * 0.11) * 0.025 + Math.sin(doubt * 9) * doubt * 0.07 + Math.sin(finale * TAU) * 0.2
        roll += (lean - roll) * (1 - Math.exp(-2.5 * delta))
        train -= delta * 4.4
        if (train < -34) {
          train = CITY_LENGTH + 2
          emitAudioEvent?.({ cue: 'vehicle-pass', x: 0.5, intensity: 0.3 })
        }
        cars.forEach((car) => { car.s = wrap(car.s + delta * car.speed * (car.lane > 0 ? 1 : -1), CITY_LENGTH) })
        trams.forEach((tram) => { tram.s = wrap(tram.s + delta * 0.8 * tram.direction, CITY_LENGTH) })
        walkers.forEach((walker) => { walker.s = wrap(walker.s + delta * 0.16 * walker.direction, CITY_LENGTH) })
        debris.forEach((piece) => {
          piece.y = wrap(piece.y - delta * (0.006 + piece.size * 0.0003) * (1 + burst * 5) + 0.1, 1.2) - 0.1
          piece.x = wrap(piece.x + delta * piece.drift + 0.1, 1.2) - 0.1
        })
        papers.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') burst = Math.max(burst, 0.35)
        if (moment === 'correct') { joy = 1; burst = 1 }
        if (moment === 'wrong') doubt = 1
        if (moment === 'game-end') { joy = 1; finale = 1; burst = 1 }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const portrait = height > width
        const camera: Camera = { x: width * 0.5, y: height * (portrait ? 0.6 : 0.58), focus: height * (portrait ? 0.74 : 0.86), bottom: height }
        const angle = fold * Math.PI
        const items: Item[] = []

        backdrop.draw(context, viewport, Math.sin(time * 0.1) * 10)
        drawGlow(context, width * 0.14, height * 0.2, 330 * scale, '#fff0c4', 0.85)
        clouds.draw(context, viewport, time * 1.6, height * 0.06, height * 0.55, 0.95, scale * 1.15)

        context.save()
        context.translate(camera.x, camera.y)
        context.rotate(roll)
        context.translate(-camera.x, -camera.y)
        drawGround(context, camera, angle)
        buildings.forEach((building) => {
          const frame = frameAt(building.s, angle)
          if (frame.z - Math.abs(frame.cos) * building.length * 0.5 - frame.sin * building.height > NEAR) {
            items.push({ depth: frame.z + Math.abs(building.x) * 0.24, draw: () => drawBuilding(context, camera, frame, building) })
          }
        })
        trees.forEach((tree) => {
          const frame = frameAt(tree.s, angle)
          if (frame.z > NEAR + 0.4) items.push({ depth: frame.z + 0.2, draw: () => drawTree(context, camera, frame, tree.x, tree.size) })
        })
        cars.forEach((car) => {
          const frame = frameAt(car.s, angle)
          if (frame.z < NEAR + 0.3) return
          items.push({ depth: frame.z + 0.1, draw: () => {
            drawBox(context, camera, frame, { s: 0, x: car.lane, length: 0.5, width: 0.24, height: 0.13, from: 0.03 }, car.color)
            drawBox(context, camera, frame, { s: 0, x: car.lane, length: 0.27, width: 0.21, height: 0.22, from: 0.13, inset: 0.03 }, '#58718c')
          } })
        })
        trams.forEach((tram) => [-0.95, 0, 0.95].forEach((offset) => {
          const frame = frameAt(tram.s + offset, angle)
          if (frame.z < NEAR + 0.8 || tram.s + offset < 0.6) return
          items.push({ depth: frame.z + 0.9, draw: () => drawCarriage(context, camera, frame, tram.x, 0.9, 0.36, 0.44, '#e9e2cc', '#2f8f7d') })
        }))
        for (let wagon = 0; wagon < 6; wagon += 1) {
          const s = train + wagon * 2.05
          if (s < 0.5 || s > CITY_LENGTH) continue
          const frame = frameAt(s, angle)
          if (frame.z < NEAR + 1.1) continue
          items.push({ depth: frame.z, draw: () => {
            drawCarriage(context, camera, frame, 0, 1.78, 0.66, 0.74, wagon ? '#b9c4d0' : '#d9543f', '#b8432f')
            drawBox(context, camera, frame, { s: 0, x: 0, length: 0.9, width: 0.3, height: 0.84, from: 0.74 }, '#7f90a3')
            if (!wagon && frame.cos > 0.2) {
              ;[-0.2, 0.2].forEach((side) => {
                const lamp = project(camera, frame, side, -0.9, 0.22)
                if (lamp) drawGlow(context, lamp[0], lamp[1], (camera.focus / frame.z) * 0.4, '#fff2b8', 0.9)
              })
            }
          } })
        }
        walkers.forEach((walker) => {
          const frame = frameAt(walker.s, angle)
          if (frame.z < NEAR + 0.5) return
          items.push({ depth: frame.z + 0.05, draw: () => {
            const foot = project(camera, frame, walker.x, 0, 0)
            const head = project(camera, frame, walker.x, 0, 0.24)
            if (!foot || !head) return
            const tall = Math.hypot(head[0] - foot[0], head[1] - foot[1])
            if (tall < 5) return
            context.save()
            context.translate(foot[0], foot[1])
            context.rotate(Math.atan2(head[0] - foot[0], foot[1] - head[1]))
            drawFigure(context, 0, 0, tall, blendPose(walkPose(time * 5 + walker.phase), POSES.cheer, joy * 1.5), walker.style, walker.direction)
            context.restore()
          } })
        })
        items.sort((a, b) => b.depth - a.depth)
        items.forEach((item) => item.draw())
        context.restore()
        mist.draw(context, viewport, time * 3 + 40, height * 0.3, height * 0.66, 0.5, scale * 0.9)
        light.draw(context, viewport)

        const stairs = portrait ? 25 : 43 * scale
        drawEndlessStairs(context, width * (portrait ? 0.27 : 0.155), height * (portrait ? 0.5 : 0.36) + Math.sin(time * 0.5) * 8, stairs, time, joy)
        drawCorridor(context, width * (portrait ? 0.76 : 0.855), height * (portrait ? 0.4 : 0.33) + Math.sin(time * 0.45 + 2) * 8, (portrait ? 74 : 138) * scale, time, joy)

        debris.forEach((piece, index) => {
          if (index > 34 * viewport.density) return
          const push = burst * (0.05 + piece.size * 0.004)
          const x = piece.x + (piece.x - 0.5) * push
          const y = piece.y + (piece.y - 0.6) * push
          drawDebris(context, x * width, y * height, piece.size * scale, piece.phase + time * piece.spin, piece.kind, piece.corners, time)
        })
        floaters.forEach((person, index) => {
          if (portrait && index === 2) return
          const x = person.x * width + Math.sin(time * 0.23 + person.phase) * 46 * scale
          const y = person.y * height + Math.sin(time * 0.31 + person.phase * 2) * 34 * scale
          const reach = Math.sin(time * 0.8 + person.phase) * 0.22
          const pose: Pose = blendPose({
            ...FLOATING,
            armL: [FLOATING.armL[0] + reach, FLOATING.armL[1]],
            armR: [FLOATING.armR[0] + reach, FLOATING.armR[1]],
            legL: [FLOATING.legL[0] - reach, FLOATING.legL[1]],
            legR: [FLOATING.legR[0] + reach, FLOATING.legR[1]],
          }, POSES.cheer, joy * 1.6)
          context.save()
          context.translate(x, y)
          context.rotate(Math.sin(time * person.spin + person.phase) * 1.2 + smoothstep(1 - joy) * TAU * (joy > 0 ? 1 : 0))
          drawSuit(context, 0, person.size * scale * 0.5, person.size * scale, pose, person.style, index % 2 ? -1 : 1)
          context.restore()
        })
        papers.draw(context, viewport)
        drawTopTable(context, width * (portrait ? 0.5 : 0.5), height, (portrait ? 0.86 : 1.18) * scale, time, doubt, joy)
      },
    }
  },
}

/* ── Projeção ─────────────────────────────────────────────────────────────── */

function frameAt(s: number, angle: number): Frame {
  if (s <= FLAT) return { y: 0, z: s, sin: 0, cos: 1 }
  const bend = Math.min(angle, (s - FLAT) / RADIUS)
  const rest = Math.max(0, s - FLAT - angle * RADIUS)
  const sin = Math.sin(bend)
  const cos = Math.cos(bend)
  return { y: RADIUS * (1 - cos) + sin * rest, z: FLAT + RADIUS * sin + cos * rest, sin, cos }
}

/** `x` de lado, `along` ao longo da rua e `up` para fora do chão dobrado. */
function project(camera: Camera, frame: Frame, x: number, along: number, up: number): Point | null {
  const y = frame.y + frame.sin * along + frame.cos * up
  const z = frame.z + frame.cos * along - frame.sin * up
  if (z < 0.35) return null
  const ratio = camera.focus / z
  return [camera.x + x * ratio, camera.y - (y - EYE) * ratio]
}

function haze(color: string, depth: number) {
  const amount = clamp((depth - 7) / 17) * 0.62
  const from = parseInt(color.slice(1), 16)
  const to = parseInt(HAZE.slice(1), 16)
  const channel = (shift: number) => Math.round(lerp((from >> shift) & 255, (to >> shift) & 255, amount))
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

function polygon(context: Context, points: readonly Point[]) {
  context.beginPath()
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)))
  context.closePath()
}

type Decorate = (quad: readonly Point[], side: 'near' | 'far' | 'left' | 'right') => void

/** Caixa rígida apoiada na fita. Só pinta as faces viradas para a câmera. */
function drawBox(context: Context, camera: Camera, frame: Frame, box: Box, color: string, roof = shade(color, 0.22), decorate?: Decorate) {
  const { x, length, width, height, from = 0, inset = 0 } = box
  const corner = (side: number, end: number, up: number) => {
    const shrink = up === height ? inset : 0
    return project(camera, frame, x + side * (width / 2 - shrink), end * (length / 2 - shrink), up)
  }
  const points: Array<Point | null> = [
    corner(-1, -1, from), corner(1, -1, from), corner(1, 1, from), corner(-1, 1, from),
    corner(-1, -1, height), corner(1, -1, height), corner(1, 1, height), corner(-1, 1, height),
  ]
  if (points.some((point) => !point)) return
  const solid = points as Point[]
  const margin = 40
  const screenWide = camera.x * 2
  const outside = solid.every(([px]) => px < -margin) || solid.every(([px]) => px > screenWide + margin)
    || solid.every(([, py]) => py < -margin) || solid.every(([, py]) => py > camera.bottom + margin)
  if (outside) return
  const depth = frame.z
  const face = (order: readonly number[], tone: string, side?: Parameters<Decorate>[1]) => {
    const quad = order.map((index) => solid[index])
    const area = (quad[1][0] - quad[0][0]) * (quad[2][1] - quad[0][1]) - (quad[2][0] - quad[0][0]) * (quad[1][1] - quad[0][1])
    if (area >= 0) return
    context.fillStyle = haze(tone, depth)
    polygon(context, quad)
    context.fill()
    if (side) decorate?.(quad, side)
  }
  face([0, 1, 5, 4], shade(color, -0.04), 'near')
  face([2, 3, 7, 6], shade(color, -0.12), 'far')
  face([3, 0, 4, 7], shade(color, -0.3), 'left')
  face([1, 2, 6, 5], shade(color, 0.12), 'right')
  face([4, 5, 6, 7], roof)
}

function mixPoint(a: Point, b: Point, amount: number): Point {
  return [lerp(a[0], b[0], amount), lerp(a[1], b[1], amount)]
}

/** Janelas em grade dentro de um quadrilátero (base esquerda, base direita, topo direito, topo esquerdo). */
function drawWindows(context: Context, quad: readonly Point[], columns: number, rows: number, color: string, tall = 0.56) {
  const [a, b, c, d] = quad
  const span = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - d[0], c[1] - d[1]))
  const rise = Math.hypot(d[0] - a[0], d[1] - a[1])
  if (span < 7 || rise < 7) return
  const across = Math.min(columns, Math.max(1, Math.floor(span / 8)))
  const levels = Math.min(rows, Math.max(1, Math.floor(rise / 9)))
  context.fillStyle = color
  context.beginPath()
  for (let row = 0; row < levels; row += 1) {
    const low = (row + 0.5 - tall / 2) / levels
    const high = (row + 0.5 + tall / 2) / levels
    const lowLeft = mixPoint(a, d, low)
    const lowRight = mixPoint(b, c, low)
    const highLeft = mixPoint(a, d, high)
    const highRight = mixPoint(b, c, high)
    for (let column = 0; column < across; column += 1) {
      const left = (column + 0.26) / across
      const right = (column + 0.74) / across
      const p = mixPoint(lowLeft, lowRight, left)
      const q = mixPoint(lowLeft, lowRight, right)
      const r = mixPoint(highLeft, highRight, right)
      const t = mixPoint(highLeft, highRight, left)
      context.moveTo(p[0], p[1])
      context.lineTo(q[0], q[1])
      context.lineTo(r[0], r[1])
      context.lineTo(t[0], t[1])
      context.closePath()
    }
  }
  context.fill()
}

/* ── Cidade ───────────────────────────────────────────────────────────────── */

type Building = Box & { color: string; mansard: boolean; rows: number; columns: number; glass: string }

function createBuildings(random: () => number): Building[] {
  const result: Building[] = []
  for (let block = 0; block * 2.9 < CITY_LENGTH - 2; block += 1) {
    ;[1.55, 3.95, 6.4].forEach((inner, row) => [-1, 1].forEach((side) => {
      const parts = row === 2 ? 1 : 2
      for (let part = 0; part < parts; part += 1) {
        const length = 2.45 / parts
        const mansard = random() < 0.7
        const height = (mansard ? 1.05 + random() * 0.5 : 1.5 + random() * 0.85) + row * 0.16
        result.push({
          s: 1.6 + block * 2.9 + part * length,
          x: side * (inner + 0.92),
          length: length - 0.02,
          width: 1.84,
          height,
          color: mansard
            ? ['#f0dfc2', '#ead2ae', '#f6ead6', '#e2c9ab'][Math.floor(random() * 4)]
            : ['#c4826a', '#a9bccd', '#d8a878', '#8fa9c0'][Math.floor(random() * 4)],
          mansard,
          rows: mansard ? 5 : 8,
          columns: parts === 1 ? 8 : 5,
          glass: mansard ? '#5f7f9f' : '#42607f',
        })
      }
    }))
  }
  return result
}

function drawBuilding(context: Context, camera: Camera, frame: Frame, building: Building) {
  const { height, mansard, glass } = building
  drawBox(context, camera, frame, building, building.color, mansard ? '#d9ccb4' : '#c9c4bb', (quad, side) => {
    const deep = side === 'left' || side === 'right'
    drawWindows(context, quad, deep ? building.columns : 6, building.rows, haze(side === 'right' ? shade(glass, 0.18) : glass, frame.z))
    if (frame.z > 13) return
    // Sacada corrida e toldo dão a escala da rua.
    const [a, b, c, d] = quad
    context.strokeStyle = haze(shade(building.color, 0.45), frame.z)
    context.lineWidth = Math.max(0.6, (camera.focus / frame.z) * 0.035)
    context.beginPath()
    ;[0.2, 0.985].forEach((level) => {
      const left = mixPoint(a, d, level)
      const right = mixPoint(b, c, level)
      context.moveTo(left[0], left[1])
      context.lineTo(right[0], right[1])
    })
    context.stroke()
  })
  if (mansard) {
    drawBox(context, camera, frame, { ...building, from: height, height: height + 0.36, inset: 0.2 }, '#6f8aa6', '#8ba4bd', (quad) => {
      drawWindows(context, quad, 5, 1, haze('#f7e6bd', frame.z), 0.45)
    })
    drawBox(context, camera, frame, { ...building, x: building.x + 0.4, width: 0.16, length: 0.34, from: height + 0.3, height: height + 0.58 }, '#c07a5c')
  } else {
    drawBox(context, camera, frame, { ...building, width: 0.7, length: 0.5, from: height, height: height + 0.24 }, '#9c8f86')
  }
}

function drawCarriage(context: Context, camera: Camera, frame: Frame, x: number, length: number, width: number, height: number, color: string, band: string) {
  drawBox(context, camera, frame, { s: 0, x, length, width, height: height * 0.4, from: 0.05 }, band)
  drawBox(context, camera, frame, { s: 0, x, length, width, height, from: height * 0.4, inset: 0.03 }, color, shade(color, 0.35), (quad, side) => {
    drawWindows(context, quad, side === 'near' || side === 'far' ? 2 : 6, 1, haze('#2f4660', frame.z), 0.6)
  })
}

function drawTree(context: Context, camera: Camera, frame: Frame, x: number, size: number) {
  const root = project(camera, frame, x, 0, 0)
  const crown = project(camera, frame, x, 0, size * 1.9)
  if (!root || !crown) return
  const radius = (camera.focus / frame.z) * size
  context.strokeStyle = haze('#6d5138', frame.z)
  context.lineWidth = Math.max(1, radius * 0.2)
  context.beginPath()
  context.moveTo(root[0], root[1])
  context.lineTo(crown[0], crown[1])
  context.stroke()
  ;[['#4f8f58', 0, 1], ['#7fb768', -0.25, 0.66], ['#aed488', -0.38, 0.32]].forEach(([color, offset, part]) => {
    context.fillStyle = haze(String(color), frame.z)
    context.beginPath()
    context.arc(crown[0] + radius * Number(offset), crown[1] + radius * Number(offset), radius * Number(part), 0, TAU)
    context.fill()
  })
}

function drawGround(context: Context, camera: Camera, angle: number) {
  const strips: Array<{ depth: number; from: Frame; to: Frame; s: number }> = []
  for (let s = 0.6; s < CITY_LENGTH; s += 0.725) {
    const from = frameAt(s, angle)
    const to = frameAt(s + 0.74, angle)
    if (Math.min(from.z, to.z) > 0.4) strips.push({ depth: from.z, from, to, s })
  }
  strips.sort((a, b) => b.depth - a.depth)
  const band = (from: Frame, to: Frame, left: number, right: number, color: string) => {
    const points = [project(camera, from, left, 0, 0), project(camera, from, right, 0, 0), project(camera, to, right, 0, 0), project(camera, to, left, 0, 0)]
    if (points.some((point) => !point)) return
    context.fillStyle = haze(color, from.z)
    polygon(context, points as Point[])
    context.fill()
  }
  strips.forEach(({ from, to, s }) => {
    const crossing = wrap(s - 0.35, 2.9) > 2.2
    band(from, to, -8.8, 8.8, crossing ? '#8d99a8' : '#cbbfae')
    band(from, to, -3.92, -3.4, '#8d99a8')
    band(from, to, 3.4, 3.92, '#8d99a8')
    band(from, to, -1.06, 1.06, '#7d8a9b')
    ;[-0.44, 0.44].forEach((x) => band(from, to, x - 0.02, x + 0.02, '#e9edf2'))
    if (Math.floor(s / 0.725) % 2) [-0.76, 0.72].forEach((x) => band(from, to, x, x + 0.03, '#f7f2dd'))
  })
}

/* ── Objetos do sonho ─────────────────────────────────────────────────────── */

function drawSuit(context: Context, x: number, y: number, size: number, pose: Pose, style: FigureStyle, facing: number) {
  drawFigure(context, x, y, size, pose, style, facing)
  context.save()
  context.translate(x, y - size * 0.5 + pose.hip * size)
  context.scale(facing * size, size)
  context.rotate(pose.lean)
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(-0.012, -0.305)
  context.lineTo(0.055, -0.3)
  context.lineTo(0.032, -0.16)
  context.closePath()
  context.fill()
  context.fillStyle = '#c0392f'
  context.beginPath()
  context.moveTo(0.018, -0.3)
  context.lineTo(0.038, -0.3)
  context.lineTo(0.04, -0.2)
  context.lineTo(0.03, -0.175)
  context.lineTo(0.02, -0.2)
  context.closePath()
  context.fill()
  context.restore()
}

/** Escada impossível: quatro lances que sobem sempre e se fecham no começo. */
const STAIRS = (() => {
  const sides: Array<readonly [number, number, number]> = [[6, 1, 0.5], [5, -1, 0.5], [3, -1, -0.5], [2, 1, -0.5]]
  const total = sides.reduce((sum, [count]) => sum + count, 0)
  const rise = 3 / total
  const steps: Array<{ x: number; y: number }> = []
  let x = -1
  let y = -2
  sides.forEach(([count, dx, dy]) => {
    for (let index = 0; index < count; index += 1) {
      steps.push({ x, y })
      x += dx
      y += dy - rise
    }
  })
  return { steps, order: steps.map((_, index) => index).sort((a, b) => steps[a].y - steps[b].y) }
})()

function drawEndlessStairs(context: Context, x: number, y: number, unit: number, time: number, joy: number) {
  const { steps, order } = STAIRS
  context.save()
  context.translate(x, y)
  context.scale(unit, unit)
  const deep = 1.15
  const walkers = Array.from({ length: 6 }, (_, index) => {
    const place = wrap(time * (index % 2 ? -0.55 : 0.55) + (index / 6) * steps.length, steps.length)
    return { index, place, step: Math.floor(place) }
  })
  order.forEach((index) => {
    const step = steps[index]
    const quad = (points: readonly Point[], color: string) => {
      context.fillStyle = color
      polygon(context, points.map(([px, py]) => [step.x + px, step.y + py]))
      context.fill()
    }
    quad([[-1, 0], [0, 0.5], [0, 0.5 + deep], [-1, deep]], '#c9ad88')
    quad([[0, 0.5], [1, 0], [1, deep], [0, 0.5 + deep]], '#8f7a6d')
    quad([[-1, 0], [0, -0.5], [1, 0], [0, 0.5]], index % 2 ? '#fff6e4' : '#f1e2c6')
    context.strokeStyle = 'rgba(120,90,60,0.35)'
    context.lineWidth = 0.03
    context.stroke()
    walkers.forEach((walker) => {
      if (walker.step !== index) return
      const next = steps[(index + 1) % steps.length]
      const amount = smoothstep(walker.place - walker.step)
      const px = lerp(step.x, next.x, amount)
      const py = lerp(step.y, next.y, amount)
      const facing = (next.x > step.x ? 1 : -1) * (walker.index % 2 ? -1 : 1)
      const pose = blendPose(walkPose(time * 5 + walker.index), POSES.cheer, joy * 1.4)
      drawSuit(context, px, py + 0.05 - Math.abs(Math.sin(time * 6)) * joy * 0.25, 1.55, pose, SUITS[walker.index % 4], facing)
    })
  })
  context.restore()
}

/** Corredor de hotel que gira, visto por um espelho redondo. */
function drawCorridor(context: Context, x: number, y: number, radius: number, time: number, joy: number) {
  context.save()
  context.translate(x, y)
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.save()
  context.clip()
  const turn = time * 0.22 + smoothstep(1 - joy) * (joy > 0 ? TAU : 0)
  const depths = 6
  context.rotate(turn)
  for (let ring = 0; ring < depths; ring += 1) {
    const outer = radius * 1.5 * 0.62 ** ring
    const inner = outer * 0.62
    const light = -ring * 0.06
    context.save()
    context.rotate(Math.sin(time * 0.3 + ring * 0.4) * 0.03 * ring)
    ;[['#b5483c', 0], ['#e8c891', 1], ['#f4e2bb', 2], ['#d9b478', 3]].forEach(([color, side]) => {
      context.save()
      context.rotate((Number(side) * Math.PI) / 2)
      context.fillStyle = shade(String(color), light)
      polygon(context, [[-outer, outer], [outer, outer], [inner, inner], [-inner, inner]])
      context.fill()
      if (side === 1 || side === 3) {
        context.fillStyle = shade('#7c4a2d', light)
        polygon(context, [[-outer * 0.55, outer * 0.92], [outer * 0.62, outer * 0.92], [inner * 0.75, inner * 1.12], [-inner * 0.5, inner * 1.12]])
        context.fill()
      } else if (side === 2) {
        context.fillStyle = '#fffbe6'
        polygon(context, [[-outer * 0.22, outer * 0.86], [outer * 0.22, outer * 0.86], [inner * 0.24, inner * 1.16], [-inner * 0.24, inner * 1.16]])
        context.fill()
      } else {
        context.fillStyle = shade('#e0a24a', light)
        polygon(context, [[-outer * 0.62, outer], [-outer * 0.54, outer], [-inner * 0.54, inner], [-inner * 0.62, inner]])
        context.fill()
        polygon(context, [[outer * 0.62, outer], [outer * 0.54, outer], [inner * 0.54, inner], [inner * 0.62, inner]])
        context.fill()
      }
      context.restore()
    })
    context.restore()
  }
  drawGlow(context, 0, 0, radius * 0.5, '#fff3cf', 0.9)
  ;[0, 1].forEach((index) => {
    context.save()
    context.rotate(-turn * 1.6 + index * 2.7)
    context.translate(radius * (0.36 + index * 0.12), Math.sin(time * 0.6 + index) * radius * 0.12)
    context.rotate(time * (index ? -0.3 : 0.24))
    drawSuit(context, 0, radius * 0.36, radius * 0.74, { ...FLOATING, legL: [0.5 + Math.sin(time + index) * 0.3, -0.7] }, SUITS[index * 2], index ? -1 : 1)
    context.restore()
  })
  context.restore()
  const rim = context.createLinearGradient(-radius, -radius, radius, radius)
  rim.addColorStop(0, '#fff2c4')
  rim.addColorStop(0.4, '#c98a2b')
  rim.addColorStop(0.6, '#f7dc94')
  rim.addColorStop(1, '#8c5a18')
  context.strokeStyle = rim
  context.lineWidth = radius * 0.085
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.stroke()
  context.strokeStyle = 'rgba(255,255,255,0.55)'
  context.lineWidth = radius * 0.03
  context.beginPath()
  context.arc(0, 0, radius * 0.9, 3.5 + Math.sin(time * 0.4) * 0.3, 4.4 + Math.sin(time * 0.4) * 0.3)
  context.stroke()
  context.restore()
}

/** Pedras, livros e cacos de espelho em câmera lenta. */
function drawDebris(context: Context, x: number, y: number, size: number, angle: number, kind: number, corners: readonly number[], time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  if (kind === 1) {
    context.scale(1, 0.55 + Math.sin(time * 0.5 + angle) * 0.35)
    const shine = Math.sin(time * 0.9 + corners[0] * 20) * 0.5 + 0.5
    polygon(context, [[-size, -size * 0.4], [size * 0.3, -size * corners[1]], [size, size * 0.5], [-size * 0.2, size * corners[2]]])
    context.fillStyle = '#a9cfe9'
    context.fill()
    context.strokeStyle = '#ffffff'
    context.lineWidth = 1.6
    context.stroke()
    context.fillStyle = `rgba(255,255,255,${0.25 + shine * 0.6})`
    polygon(context, [[-size * 0.5, -size * 0.45], [size * 0.1, -size * 0.6], [size * 0.5, size * 0.4], [0, size * 0.55]])
    context.fill()
  } else {
    const color = kind ? '#c9a583' : '#a7b0bb'
    const outline = corners.map((reach, index): Point => [Math.cos((index / 6) * TAU) * size * reach, Math.sin((index / 6) * TAU) * size * reach * 0.8])
    context.fillStyle = shade(color, -0.32)
    polygon(context, outline.map(([px, py]): Point => [px + size * 0.12, py + size * 0.24]))
    context.fill()
    context.fillStyle = color
    polygon(context, outline)
    context.fill()
    context.fillStyle = shade(color, 0.3)
    polygon(context, [outline[3], outline[4], outline[5], [0, 0]])
    context.fill()
  }
  context.restore()
}

/** Mesa de café em primeiro plano, com o pião que balança e nunca cai. */
function drawTopTable(context: Context, x: number, bottom: number, scale: number, time: number, doubt: number, joy: number) {
  context.save()
  context.translate(x, bottom - 62 * scale)
  context.scale(scale, scale)
  context.fillStyle = '#5a3d28'
  context.fillRect(-14, 20, 28, 90)
  context.fillStyle = '#7c593b'
  context.beginPath()
  context.ellipse(0, 13, 214, 44, 0, 0, TAU)
  context.fill()
  const marble = context.createLinearGradient(-210, 0, 210, 0)
  marble.addColorStop(0, '#fffaf0')
  marble.addColorStop(0.5, '#f0e8dc')
  marble.addColorStop(1, '#c8c0ba')
  context.fillStyle = marble
  context.beginPath()
  context.ellipse(0, 0, 214, 44, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#c98a2b'
  context.lineWidth = 4
  context.stroke()
  drawCup(context, -122, 2, time)
  // Precessão: abre quando alguém erra e se recupera sozinha.
  const unrest = 0.07 + Math.sin(time * 0.37) ** 2 * 0.06 + Math.sin(doubt * Math.PI) * 0.42
  const swing = time * 3.1
  const tilt = Math.sin(swing) * unrest
  context.fillStyle = 'rgba(60,40,40,0.28)'
  context.beginPath()
  context.ellipse(16 + tilt * 60, 8, 42, 9, 0, 0, TAU)
  context.fill()
  context.translate(Math.cos(time * 0.6) * 9, 6 + Math.sin(time * 0.6) * 3)
  drawGlow(context, 0, -54, 80 + joy * 90, '#ffe3a0', 0.4 + joy * 0.5)
  context.rotate(tilt)
  const metal = context.createLinearGradient(-44, 0, 44, 0)
  const spin = Math.sin(time * 5) * 0.08
  metal.addColorStop(0, '#5c4a3f')
  metal.addColorStop(0.28 + spin, '#f5dfb0')
  metal.addColorStop(0.5, '#b08040')
  metal.addColorStop(0.74 + spin, '#fff1cd')
  metal.addColorStop(1, '#57402f')
  context.fillStyle = metal
  context.beginPath()
  context.moveTo(0, 0)
  context.bezierCurveTo(-6, -20, -44, -26, -43, -46)
  context.bezierCurveTo(-40, -58, -12, -60, -6, -68)
  context.lineTo(-4, -108)
  context.quadraticCurveTo(0, -114, 4, -108)
  context.lineTo(6, -68)
  context.bezierCurveTo(12, -60, 40, -58, 43, -46)
  context.bezierCurveTo(44, -26, 6, -20, 0, 0)
  context.fill()
  context.strokeStyle = withAlpha('#7a3b22', 0.7)
  context.lineWidth = 3
  context.beginPath()
  context.ellipse(0, -44, 42, 7, 0, 0.1, Math.PI - 0.1)
  context.stroke()
  context.strokeStyle = 'rgba(255,255,255,0.6)'
  context.lineWidth = 2
  ;[0, 2.1, 4.2].forEach((offset) => {
    const start = wrap(time * 7 + offset, TAU)
    context.beginPath()
    context.ellipse(0, -48, 47, 9, 0, start, start + 0.9)
    context.stroke()
  })
  context.restore()
}

function drawCup(context: Context, x: number, y: number, time: number) {
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(x, y, 42, 10, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#d7dee6'
  context.lineWidth = 2
  context.stroke()
  context.lineWidth = 6
  context.strokeStyle = '#f2f5f8'
  context.beginPath()
  context.arc(x - 26, y - 20, 9, 0, TAU)
  context.stroke()
  context.fillStyle = '#f7fafc'
  context.beginPath()
  context.moveTo(x - 26, y - 34)
  context.quadraticCurveTo(x - 22, y, x, y)
  context.quadraticCurveTo(x + 22, y, x + 26, y - 34)
  context.fill()
  context.fillStyle = '#6b4128'
  context.beginPath()
  context.ellipse(x, y - 34, 24, 6, 0, 0, TAU)
  context.fill()
  // O café flutua em gotas, como no resto do sonho.
  for (let drop = 0; drop < 5; drop += 1) {
    const rise = wrap(time * 0.09 + drop * 0.2)
    context.fillStyle = withAlpha('#7a4a2c', Math.sin(rise * Math.PI))
    context.beginPath()
    context.arc(x + Math.sin(time * 0.7 + drop * 2) * 14, y - 40 - rise * 90, 5 - rise * 2.4, 0, TAU)
    context.fill()
  }
}

/** Sol da manhã vindo da esquerda e sombra fria no canto oposto. */
function paintLight(context: Context, { width, height }: LivingSceneViewport) {
  const reach = Math.max(width, height)
  const sun = context.createRadialGradient(width * 0.1, height * 0.1, 0, width * 0.1, height * 0.1, reach * 0.95)
  sun.addColorStop(0, 'rgba(255,226,160,0.62)')
  sun.addColorStop(0.45, 'rgba(255,214,150,0.2)')
  sun.addColorStop(1, 'rgba(30,50,100,0.26)')
  context.fillStyle = sun
  context.fillRect(0, 0, width, height)
  context.fillStyle = 'rgba(255,244,206,0.13)'
  for (let ray = 0; ray < 5; ray += 1) {
    const angle = 0.28 + ray * 0.2
    context.beginPath()
    context.moveTo(width * 0.04, -20)
    context.lineTo(width * 0.04 + Math.cos(angle) * reach * 1.3, Math.sin(angle) * reach * 1.3)
    context.lineTo(width * 0.04 + Math.cos(angle + 0.08) * reach * 1.3, Math.sin(angle + 0.08) * reach * 1.3)
    context.fill()
  }
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height, [[0, '#7fb3de'], [0.4, '#c3def0'], [0.64, '#f8ead0'], [1, '#e9d2b4']])
  ;[[0.62, 0.13, 1.7, '#c3d6e6'], [0.65, 0.09, 4.2, '#afc6da']].forEach(([base, tall, seed, color]) => {
    ridgePath(context, width + 40, height * Number(base), height * Number(tall), Number(seed), 1.4, -40)
    context.fillStyle = String(color)
    context.fill()
  })
  let x = -40
  for (let index = 0; x < width + 40; index += 1) {
    const wide = 16 + ((index * 29) % 26)
    const tall = height * (0.05 + ((index * 47) % 37) / 420)
    context.fillStyle = index % 2 ? '#a9c1d6' : '#b9cddd'
    context.fillRect(x, height * 0.66 - tall, wide, tall + height * 0.4)
    x += wide
  }
  fillGradient(context, -40, height * 0.6, width + 80, height * 0.4, [[0, 'rgba(240,226,204,0.2)'], [0.5, '#e3d5c0'], [1, '#c9b8a2']])
}
