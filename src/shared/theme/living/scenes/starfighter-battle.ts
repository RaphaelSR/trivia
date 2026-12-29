import { drawGlow, mapArt, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type V3 = readonly [number, number, number]

/* ── Naves em 3D ──────────────────────────────────────────────────────────── */

/** Eixos da nave: x é a proa, y a asa direita, z o teto. */
type Face = { points: readonly V3[]; normal: V3; color: V3; thin: boolean; glow: boolean }
type Mesh = { faces: readonly Face[]; engines: readonly V3[]; exhaust: string; windows: readonly V3[] }

const rgb = (hex: string): V3 => {
  const value = parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

function face(points: readonly V3[], color: string, center: V3 | null, glow = false): Face {
  let normal = unit(cross(add(points[1], points[0], -1), add(points[2], points[0], -1)))
  if (center && dot(normal, add(points[0], center, -1)) < 0) normal = [-normal[0], -normal[1], -normal[2]]
  return { points, normal, color: rgb(color), thin: !center, glow }
}

/** Casco torneado: seções [x, meia largura, meia altura] em volta de (y, z). */
function loft(sections: ReadonlyArray<V3>, y: number, z: number, sides: number, colors: readonly string[], glow = false): Face[] {
  const ring = ([x, wide, high]: V3) => Array.from({ length: sides }, (_, side): V3 => {
    const angle = ((side + 0.5) / sides) * TAU
    return [x, y + Math.cos(angle) * wide, z + Math.sin(angle) * high]
  })
  const faces: Face[] = []
  for (let part = 0; part < sections.length - 1; part += 1) {
    const a = ring(sections[part])
    const b = ring(sections[part + 1])
    const center: V3 = [(sections[part][0] + sections[part + 1][0]) / 2, y, z]
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides
      faces.push(face([a[side], b[side], b[next], a[next]], colors[(part + side) % colors.length], center, glow))
    }
  }
  return faces
}

const mirror = (points: readonly V3[]) => points.map(([x, y, z]): V3 => [x, -y, z])
const plates = (points: readonly V3[], color: string) => [face(points, color, null), face(mirror(points), color, null)]

const GUARDIAN: Mesh = {
  faces: [
    ...loft([[1.4, 0.015, 0.015], [0.78, 0.12, 0.08], [0.12, 0.2, 0.14], [-0.55, 0.19, 0.14], [-0.88, 0.1, 0.08]], 0, 0, 6, ['#c4d2e4', '#93a5be', '#dfe8f3']),
    ...loft([[0.66, 0.02, 0.02], [0.4, 0.075, 0.075], [0.08, 0.075, 0.08], [-0.2, 0.02, 0.02]], 0, 0.12, 5, ['#3fb6ff', '#7fd4ff']),
    ...plates([[0.34, 0.14, 0], [-0.12, 0.6, -0.05], [-0.64, 0.6, -0.05], [-0.6, 0.14, 0]], '#8fa1ba'),
    ...plates([[-0.12, 0.6, -0.05], [-0.24, 0.72, -0.065], [-0.66, 0.72, -0.065], [-0.64, 0.6, -0.05]], '#2f8df0'),
    ...plates([[-0.24, 0.72, -0.065], [-0.52, 1.12, -0.11], [-0.76, 1.12, -0.11], [-0.66, 0.72, -0.065]], '#c9d5e5'),
    ...plates([[-0.3, 0.17, 0.08], [-0.82, 0.36, 0.5], [-1.02, 0.37, 0.5], [-0.82, 0.18, 0.08]], '#2f8df0'),
    ...[-1, 1].flatMap((side) => [
      ...loft([[0.22, 0.05, 0.05], [-0.25, 0.11, 0.1], [-1, 0.085, 0.085]], side * 0.3, -0.03, 5, ['#6f8099', '#8d9db5']),
      ...loft([[0.2, 0.012, 0.012], [-0.4, 0.035, 0.035], [-0.85, 0.02, 0.02]], side * 1.13, -0.11, 4, ['#aebcd0']),
    ]),
  ],
  engines: [[-1.02, 0.3, -0.03], [-1.02, -0.3, -0.03]],
  exhaust: '#58b4ff',
  windows: [],
}

const RAIDER: Mesh = {
  faces: [
    ...loft([[0.95, 0.03, 0.03], [0.55, 0.2, 0.11], [-0.1, 0.3, 0.17], [-0.75, 0.2, 0.13]], 0, 0, 6, ['#4c3f52', '#33293b', '#5d4c60']),
    ...loft([[0.5, 0.03, 0.02], [0.25, 0.09, 0.07], [-0.1, 0.03, 0.02]], 0, 0.14, 5, ['#ff8a4c', '#ffb45e']),
    ...plates([[0.2, 0.24, 0], [0.3, 0.62, 0.05], [-0.36, 0.66, 0.05], [-0.62, 0.22, 0]], '#413548'),
    ...plates([[0.3, 0.62, 0.05], [0.98, 1.0, -0.12], [0.5, 1.02, -0.12], [-0.36, 0.66, 0.05]], '#d9344c'),
    ...plates([[-0.3, 0.02, 0.14], [-0.85, 0.04, 0.6], [-1.02, 0.04, 0.58], [-0.72, 0.02, 0.12]], '#d9344c'),
    ...plates([[-0.15, 0.2, -0.05], [-0.6, 0.5, -0.4], [-0.82, 0.5, -0.38], [-0.62, 0.2, -0.05]], '#54445a'),
  ],
  engines: [[-0.8, 0.13, 0], [-0.8, -0.13, 0]],
  exhaust: '#ff6a4a',
  windows: [],
}

const CRUISER: Mesh = {
  faces: [
    ...loft([[5.2, 0.06, 0.04], [3.6, 0.42, 0.2], [0.4, 0.62, 0.34], [-2.8, 0.78, 0.42], [-4.2, 0.6, 0.34]], 0, 0, 6, ['#7f90ab', '#3f4d66', '#9fb0c8']),
    ...loft([[2.6, 0.14, 0.05], [1.4, 0.26, 0.17], [-0.6, 0.3, 0.2], [-1.1, 0.24, 0.16]], 0, 0.4, 4, ['#8394ad', '#66788f']),
    ...loft([[-1.5, 0.2, 0.24], [-2, 0.26, 0.42], [-2.9, 0.24, 0.36]], 0, 0.72, 4, ['#93a4bb', '#71829b']),
    ...[-1, 1].flatMap((side) => loft([[1.2, 0.05, 0.05], [0.4, 0.17, 0.13], [-3.4, 0.2, 0.17], [-4.5, 0.14, 0.12]], side * 0.98, -0.1, 5, ['#5a6b85', '#4a5a72'])),
    ...plates([[-0.4, 0.5, -0.05], [-1, 0.95, -0.08], [-2.8, 0.95, -0.08], [-2.4, 0.5, -0.05]], '#4d5d76'),
    ...plates([[-2.6, 0.12, 0.9], [-3.5, 0.16, 1.7], [-3.8, 0.16, 1.7], [-3.3, 0.12, 0.8]], '#2f8df0'),
  ],
  engines: [[-4.55, 0.98, -0.1], [-4.55, -0.98, -0.1], [-4.25, 0.25, 0], [-4.25, -0.25, 0]],
  exhaust: '#6cc4ff',
  windows: Array.from({ length: 54 }, (_, index): V3 => {
    const row = index % 3
    const x = 3 - Math.floor(index / 3) * 0.36
    return [x, (0.5 + (3 - x) * 0.05) * (index % 2 ? 1 : -1), 0.08 + row * 0.07 - 0.1]
  }),
}

/** Destroço rochoso: uma esfera amassada, com crateras no relevo. */
const ROCK: Mesh = {
  faces: (() => {
    const point = (row: number, column: number): V3 => {
      const polar = (row / 7) * Math.PI
      const turn = (column / 10) * TAU
      const dent = 0.8 + Math.sin(turn * 2 + polar * 3) * 0.08 + Math.sin(turn * 3 - polar * 5 + 1) * 0.08 + Math.sin(polar * 7 + turn) * 0.06
      const ring = Math.sin(polar) * dent
      return [Math.cos(polar) * dent * 1.15, Math.cos(turn) * ring * 0.85, Math.sin(turn) * ring * 0.7]
    }
    return Array.from({ length: 70 }, (_, index) => {
      const row = Math.floor(index / 10)
      const column = index % 10
      const corners = [point(row, column), point(row + 1, column), point(row + 1, column + 1), point(row, column + 1)]
      // Nos polos dois cantos coincidem, então a face vira triângulo.
      const points = row === 0 ? corners.slice(0, 3) : row === 6 ? [corners[0], corners[1], corners[3]] : corners
      return face(points, ['#343a4c', '#2b3040', '#3d4458'][(index * 7) % 3], [0, 0, 0])
    })
  })(),
  engines: [],
  exhaust: '#ffffff',
  windows: [],
}

type Basis = { front: V3; right: V3; up: V3 }

function basisFrom(front: V3, bank: number): Basis {
  const side = unit(cross(front, [0, -1, 0]))
  const top = cross(side, front)
  const c = Math.cos(bank)
  const s = Math.sin(bank)
  return { front, right: add([side[0] * c, side[1] * c, side[2] * c], top, -s), up: add([top[0] * c, top[1] * c, top[2] * c], side, s) }
}

const place = (at: V3, { front, right, up }: Basis, [x, y, z]: V3, size: number): V3 => [
  at[0] + (front[0] * x + right[0] * y + up[0] * z) * size,
  at[1] + (front[1] * x + right[1] * y + up[1] * z) * size,
  at[2] + (front[2] * x + right[2] * y + up[2] * z) * size,
]

/** Luz fria da nebulosa vinda do alto e reflexo claro do planeta embaixo à direita. */
const KEY_LIGHT = unit([-0.25, -0.85, -0.5])
const PLANET_LIGHT = unit([0.8, 0.5, -0.1])

type Lens = { cx: number; cy: number; focal: number; halfX: number; halfY: number; size: number }

function lensOf({ width, height }: LivingSceneViewport): Lens {
  const focal = height * 0.9
  return { cx: width / 2, cy: height / 2, focal, halfX: width / 2 / focal, halfY: height / 2 / focal, size: clamp(width / height, 0.62, 1) }
}

function drawMesh(context: Context, lens: Lens, mesh: Mesh, at: V3, basis: Basis, size: number, alpha = 1, seam = 'rgba(8,14,30,0.55)') {
  if (at[2] - size * 1.6 < 0.8 || alpha <= 0) return
  const visible: Array<{ depth: number; points: V3[]; fill: string }> = []
  mesh.faces.forEach((item) => {
    const points = item.points.map((point) => place(at, basis, point, size))
    let normal = place([0, 0, 0], basis, item.normal, 1)
    const facing = dot(normal, points[0])
    if (facing > 0) {
      if (!item.thin) return
      normal = [-normal[0], -normal[1], -normal[2]]
    }
    const key = Math.max(0, dot(normal, KEY_LIGHT))
    const bounce = Math.max(0, dot(normal, PLANET_LIGHT))
    const light = item.glow ? 1 : 0.2 + key * 0.95
    const tone = (channel: 0 | 1 | 2, cool: number) => Math.min(255, Math.round(item.color[channel] * light + bounce * cool + 6))
    visible.push({
      depth: points.reduce((sum, point) => sum + point[2], 0) / points.length,
      points,
      fill: `rgb(${tone(0, 40)}, ${tone(1, 66)}, ${tone(2, 110)})`,
    })
  })
  visible.sort((a, b) => b.depth - a.depth)
  context.save()
  context.globalAlpha *= alpha
  context.lineJoin = 'round'
  context.lineWidth = Math.max(0.6, (lens.focal / at[2]) * size * 0.008)
  visible.forEach(({ points, fill }) => {
    context.fillStyle = fill
    context.strokeStyle = seam || fill
    context.beginPath()
    points.forEach(([x, y, z], index) => {
      const sx = lens.cx + (x / z) * lens.focal
      const sy = lens.cy + (y / z) * lens.focal
      if (index) context.lineTo(sx, sy)
      else context.moveTo(sx, sy)
    })
    context.closePath()
    context.fill()
    context.stroke()
  })
  context.restore()
}

/* ── Combate ──────────────────────────────────────────────────────────────── */

/** Curvas em frações da meia tela, com profundidade: do longe para perto e de lado a lado. */
const FLIGHTS: ReadonlyArray<readonly V3[]> = [
  [[0.05, -0.12, 85], [-0.75, -0.2, 26], [-0.35, 0.75, 9], [1.9, 0.25, 6]],
  [[-1.9, 0.7, 6], [-0.5, 0.75, 8], [0.6, -0.1, 20], [0.12, -0.15, 90]],
  [[1.8, -0.75, 11], [0.6, 0.05, 8.5], [-0.4, -0.65, 9], [-1.9, 0.2, 9]],
  [[0.7, 1.9, 7], [0.75, 0.1, 9], [-0.4, -0.5, 13], [-1.8, -0.75, 12]],
  [[-1.8, -0.55, 10], [-0.5, -0.4, 9], [0.35, 0.8, 8], [1.9, 0.45, 9]],
]

type Ship = {
  flight: readonly V3[]
  flip: number
  age: number
  life: number
  ally: boolean
  spread: V3
  roll: number
  doomed: boolean
  hunter: boolean
  target: Ship | null
  reload: number
  shield: number
}
type Bolt = { at: V3; speed: V3; age: number; life: number; color: string }
type Blast = { at: V3; age: number; size: number; shards: Array<{ angle: number; speed: number; spin: number; size: number }> }

function shipAt(ship: Ship, age: number, lens: Lens): V3 {
  const t = age / ship.life
  const k = 1 - t
  const weights = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t]
  let at: V3 = [0, 0, 0]
  ship.flight.forEach(([x, y, z], index) => {
    at = add(at, [x * ship.flip * z * lens.halfX, y * z * lens.halfY, z], weights[index])
  })
  return add(at, ship.spread)
}

function shipPose(ship: Ship, age: number, lens: Lens) {
  const at = shipAt(ship, age, lens)
  const ahead = shipAt(ship, age + 0.05, lens)
  const behind = shipAt(ship, age - 0.05, lens)
  const front = unit(add(ahead, behind, -1))
  const bend: V3 = [ahead[0] + behind[0] - at[0] * 2, ahead[1] + behind[1] - at[1] * 2, ahead[2] + behind[2] - at[2] * 2]
  const side = unit(cross(front, [0, -1, 0]))
  // Inclina para dentro da curva e mostra o dorso à câmera; o tonneau entra e sai macio.
  const lean = clamp(dot(bend, side) * 34 - side[2] * 0.6, -1.25, 1.25)
  const spin = smoothstep((age / ship.life - 0.4) / 0.24) * TAU * ship.roll
  return { at, basis: basisFrom(front, lean + spin), front }
}

/** Chamas dos motores pintados: [x, y, x do fim, y do fim, largura, cor, cor do miolo]. */
const PAINTED_JETS: ReadonlyArray<readonly [number, number, number, number, number, string, string]> = [
  [222, 700, -40, 792, 30, '#ff8a3c', '#fff0c8'],
  [282, 746, -40, 872, 34, '#ff8a3c', '#fff0c8'],
  [992, 796, 900, 846, 13, '#d868ff', '#ffe6ff'],
  [1020, 806, 926, 862, 13, '#d868ff', '#ffe6ff'],
  [246, 486, 150, 477, 9, '#c78aff', '#ffe9d8'],
  [738, 611, 630, 620, 7, '#5fa8ff', '#e2f2ff'],
  [702, 802, 690, 818, 6, '#b887ff', '#ffffff'],
]

const LIGHTNING: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[538, 0], [552, 90], [596, 168], [584, 250], [628, 306], [676, 372], [700, 410]],
  [[1044, 52], [1034, 130], [1118, 190], [1132, 268], [1086, 340], [1104, 440], [1060, 520]],
  [[1330, 10], [1226, 124], [1140, 190], [1118, 262], [1180, 318]],
  [[566, 262], [660, 330], [790, 346], [868, 412], [962, 434], [1010, 510]],
]

export const renderer: LivingSceneRenderer = {
  create({ viewport: firstViewport, random, emitAudioEvent }) {
    let viewport = firstViewport
    const ships: Ship[] = []
    const bolts: Bolt[] = []
    const blasts: Blast[] = []
    const dust = Array.from({ length: 70 }, () => ({ x: random() * 2 - 1, y: random() * 2 - 1, z: random() }))
    const rocks = Array.from({ length: 9 }, (_, index) => ({
      x: (index / 9) * 2.8 - 1.4, y: random() * 2 - 1, z: 9 + random() * 22, size: 0.4 + random() * 0.6, phase: random() * TAU, speed: 0.022 + random() * 0.02,
    }))
    const ringDust = Array.from({ length: 46 }, () => ({ u: random(), lane: random(), speed: 0.03 + random() * 0.03 }))

    let time = 0
    let nextPair = 0
    let flightIndex = 0
    let nextBroadside = 2.4
    let broadside = 0
    let salvo = 0
    let bolt = { path: 0, age: 9, seed: 0 }
    let nextBolt = 2.5
    let stall = 0
    let glory = 0
    let chain = 0
    let nextChain = 0

    const launch = (options: Partial<Ship> & Pick<Ship, 'flight' | 'flip' | 'ally'>) => {
      const ship: Ship = { age: 0, life: 6.4, spread: [0, 0, 0], roll: 0, doomed: false, hunter: false, target: null, reload: 0.9, shield: 0, ...options }
      ships.push(ship)
      return ship
    }
    const dogfight = (doomed: boolean) => {
      const flight = FLIGHTS[flightIndex % FLIGHTS.length]
      flightIndex += 1
      const flip = random() < 0.5 ? 1 : -1
      const allyHunts = doomed || random() < 0.7
      const prey = launch({ flight, flip, ally: !allyHunts, roll: random() < 0.6 ? (random() < 0.5 ? 1 : -1) : 0, doomed })
      launch({ flight, flip, ally: allyHunts, age: -0.72, hunter: true, target: prey, spread: [0.5, -0.45, 0.6] })
      emitAudioEvent?.({ cue: 'flyby', x: 0.5 + flip * flight[0][0] * 0.25, intensity: 0.4 })
    }
    const parade = (count: number) => {
      const flight: readonly V3[] = [[-0.15, 1.9, 6], [0, 0.75, 9], [0.05, 0.1, 24], [0.12, -0.12, 90]]
      for (let index = 0; index < count; index += 1) {
        const rank = Math.ceil(index / 2)
        const side = index % 2 ? -1 : 1
        launch({ flight, flip: 1, ally: true, age: -rank * 0.17, life: 5.4, roll: side, spread: [side * rank * 1.9, rank * 0.25, 0] })
      }
    }
    const explode = (at: V3, size: number) => {
      blasts.push({ at, size, age: 0, shards: Array.from({ length: 14 }, () => ({ angle: random() * TAU, speed: 0.6 + random() * 1.9, spin: (random() - 0.5) * 12, size: 0.03 + random() * 0.08 })) })
      emitAudioEvent?.({ cue: 'explosion', x: 0.5 + clamp(at[0] / at[2], -0.5, 0.5), intensity: clamp(size * 0.35, 0.3, 0.8) })
    }
    /** Ponto da pintura levado para o espaço 3D, a `z` de distância. */
    const fromArt = (x: number, y: number, z: number): V3 => {
      const lens = lensOf(viewport)
      const art = mapArt(viewport)
      return [((art.x(x / 1672) - lens.cx) / lens.focal) * z, ((art.y(y / 941) - lens.cy) / lens.focal) * z, z]
    }

    dogfight(false)
    ships.forEach((ship) => { ship.age += 0.9 })

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        glory = Math.max(0, glory - delta / 4)
        stall = Math.max(0, stall - delta / 2.4)
        bolt.age += delta
        const lens = lensOf(viewport)

        nextPair -= delta
        if (nextPair <= 0) {
          dogfight(flightIndex % 3 === 1)
          nextPair = 3.3 + random() * 1.2
        }
        nextBolt -= delta
        if (nextBolt <= 0) {
          bolt = { path: Math.floor(random() * LIGHTNING.length), age: 0, seed: random() * 100 }
          nextBolt = 3.5 + random() * 3.5
        }

        for (let index = ships.length - 1; index >= 0; index -= 1) {
          const ship = ships[index]
          ship.age += delta
          ship.shield = Math.max(0, ship.shield - delta * 1.5)
          const { target } = ship
          if (ship.hunter && target && ship.age > 0.3) {
            ship.reload -= delta
            if (ship.reload <= 0 && target.age < target.life * 0.86 && ships.includes(target)) {
              const from = shipPose(ship, ship.age, lens)
              const goal = shipAt(target, target.age + 0.3, lens)
              const speed = add(goal, from.at, -1)
              const color = ship.ally ? '#63c8ff' : '#ff5f6e'
              ;[-1, 1].forEach((side) => bolts.push({ at: place(from.at, from.basis, [0.4, side * 1.1, -0.1], lens.size), speed: [speed[0] / 0.3, speed[1] / 0.3, speed[2] / 0.3], age: 0, life: target.doomed ? 0.34 : 0.75, color }))
              ship.reload = wrap(ship.age, 1.5) < 0.9 ? 0.24 : 0.75
              if (!target.doomed) target.shield = 1
              emitAudioEvent?.({ cue: 'laser', x: 0.5 + clamp(from.at[0] / from.at[2], -0.5, 0.5), intensity: 0.25 })
            }
          }
          const lost = ship.doomed && ship.age > ship.life * 0.56
          if (lost) explode(shipAt(ship, ship.age, lens), 1.6)
          if (lost || ship.age > ship.life) ships.splice(index, 1)
        }

        nextBroadside -= delta
        if (nextBroadside <= 0) {
          broadside = 6
          salvo = 0
          nextBroadside = 7 + random() * 4
          emitAudioEvent?.({ cue: 'broadside', x: 0.75, intensity: 0.45 })
        }
        salvo -= delta
        if (broadside > 0 && salvo <= 0) {
          broadside -= 1
          salvo = 0.26
          const from = fromArt(1290 - broadside * 34, 366 + broadside * 7, 40)
          const goal = fromArt(330 + broadside * 42, 130 + broadside * 46, 44)
          const span = add(goal, from, -1)
          bolts.push({ at: from, speed: [span[0] / 1.5, span[1] / 1.5, span[2] / 1.5], age: 0, life: 1.5, color: '#ffb35c' })
          bolts.push({ at: fromArt(470 - broadside * 20, 250 + broadside * 30, 42), speed: [-span[0] / 1.6, -span[1] / 1.6, 0], age: 0, life: 1.6, color: '#59e0ff' })
        }

        nextChain -= delta
        if (chain > 0 && nextChain <= 0) {
          chain -= 1
          nextChain = 0.42
          explode(fromArt(1330 + random() * 300, 130 + random() * 260, 15), 1.7)
        }

        for (let index = bolts.length - 1; index >= 0; index -= 1) {
          const item = bolts[index]
          item.age += delta
          item.at = add(item.at, item.speed, delta)
          if (item.age > item.life || item.at[2] < 1.5) bolts.splice(index, 1)
        }
        for (let index = blasts.length - 1; index >= 0; index -= 1) {
          blasts[index].age += delta
          if (blasts[index].age > 2.6) blasts.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') nextBolt = 0
        if (moment === 'wrong') stall = 1
        if (moment === 'correct') {
          glory = 1
          parade(5)
          explode(fromArt(1180, 250, 13), 2)
        }
        if (moment === 'game-end') {
          glory = 1.7
          parade(9)
          chain = 7
          nextChain = 0
        }
      },
      render(context, nextViewport) {
        viewport = nextViewport
        const lens = lensOf(viewport)
        const art = mapArt(viewport)
        const scale = viewportScale(viewport)

        drawNebula(context, art, time, bolt, glory)
        drawPlanet(context, art, time, ringDust)
        drawJets(context, art, time, stall, glory)

        // Cruzador aliado deslizando ao fundo.
        const trip = wrap(time * 0.021 + 0.36, 1.5) - 0.25
        const far = 25
        const cruiserAt: V3 = [(trip * 2 - 1) * lens.halfX * far * 1.25, (-0.34 - Math.sin(time * 0.16) * 0.03) * lens.halfY * far, far]
        const cruiserBasis = basisFrom(unit([1, 0.06, -0.42]), 0.16 + Math.sin(time * 0.2) * 0.05)
        const cruiserSize = 1.55 * lens.size
        drawTrail(context, lens, CRUISER, (age) => ({ at: add(cruiserAt, cruiserBasis.front, -age * 9), basis: cruiserBasis }), cruiserSize, 0.6, 0.45)
        drawMesh(context, lens, CRUISER, cruiserAt, cruiserBasis, cruiserSize)
        CRUISER.windows.forEach((point, index) => {
          if (point[1] * cruiserBasis.right[2] > 0) return
          const [x, y, z] = place(cruiserAt, cruiserBasis, point, cruiserSize)
          context.fillStyle = `rgba(255,214,150,${0.72 + Math.sin(time * 0.8 + index * 2.1) * 0.28})`
          context.fillRect(lens.cx + (x / z) * lens.focal, lens.cy + (y / z) * lens.focal, 2.6 * scale, 1.7 * scale)
        })

        rocks.forEach((rock) => {
          const x = wrap(rock.x - time * rock.speed * (12 / rock.z) + 1.5, 3) - 1.5
          const turn = time * 0.4 + rock.phase
          const basis = basisFrom(unit([Math.cos(turn), Math.sin(turn * 0.7) * 0.6, Math.sin(turn)]), turn * 0.6)
          drawMesh(context, lens, ROCK, [x * rock.z * lens.halfX, rock.y * rock.z * lens.halfY, rock.z], basis, rock.size * lens.size, 1, '')
        })

        const flying = ships.filter((ship) => ship.age > 0).map((ship) => ({ ship, ...shipPose(ship, ship.age, lens) }))
        flying.sort((a, b) => b.at[2] - a.at[2])
        flying.forEach(({ ship, at, basis }) => {
          const mesh = ship.ally ? GUARDIAN : RAIDER
          const alpha = clamp((86 - at[2]) / 34) * clamp(ship.age * 5)
          drawTrail(context, lens, mesh, (age) => shipPose(ship, ship.age - age, lens), lens.size, alpha, 0.5)
          drawMesh(context, lens, mesh, at, basis, lens.size, alpha)
          if (ship.shield > 0) drawShield(context, lens, at, ship)
        })

        drawBolts(context, lens, bolts)
        blasts.forEach((blast) => drawBlast(context, lens, blast))

        // Poeira do espaço: riscos que passam mais depressa quanto mais perto.
        context.strokeStyle = 'rgba(190,220,255,0.5)'
        context.lineCap = 'round'
        ;[0, 1].forEach((group) => {
          context.lineWidth = (0.8 + group) * scale
          context.beginPath()
          dust.forEach((speck, index) => {
            if (index % 2 !== group) return
            const speed = 0.05 + speck.z * speck.z * 0.32
            const x = (wrap(speck.x - time * speed + 1.1, 2.2) - 1.1) * lens.cx + lens.cx
            const y = speck.y * lens.cy + lens.cy
            context.moveTo(x, y)
            context.lineTo(x + speed * 110 * scale, y - speed * 16 * scale)
          })
          context.stroke()
        })
      },
    }
  },
}

function drawTrail(context: Context, lens: Lens, mesh: Mesh, poseAt: (age: number) => { at: V3; basis: Basis }, size: number, alpha: number, length: number) {
  if (alpha <= 0) return
  const steps = 11
  const poses = Array.from({ length: steps }, (_, step) => poseAt((step / (steps - 1)) * length))
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'butt'
  mesh.engines.forEach((engine) => {
    const points = poses.map(({ at, basis }) => {
      const [x, y, z] = place(at, basis, engine, size)
      return [lens.cx + (x / z) * lens.focal, lens.cy + (y / z) * lens.focal, z] as const
    })
    for (let step = 0; step < steps - 1; step += 1) {
      const [ax, ay, az] = points[step]
      const [bx, by, bz] = points[step + 1]
      if (Math.min(az, bz) < 1.5) continue
      const fade = 1 - step / (steps - 1)
      const wide = (lens.focal / az) * size * 0.17
      context.strokeStyle = withAlpha(mesh.exhaust, 0.5 * fade * fade * alpha)
      context.lineWidth = wide * (0.35 + fade * 0.65)
      context.beginPath()
      context.moveTo(ax, ay)
      context.lineTo(bx, by)
      context.stroke()
      if (step < 3) {
        context.strokeStyle = `rgba(255,255,255,${0.6 * (1 - step / 3) * alpha})`
        context.lineWidth = wide * 0.42 * fade
        context.stroke()
      }
    }
    const [x, y, z] = points[0]
    if (z > 1.5) drawGlow(context, x, y, (lens.focal / z) * size * 0.42, mesh.exhaust, alpha)
  })
  context.restore()
}

function drawBolts(context: Context, lens: Lens, bolts: Bolt[]) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  bolts.forEach(({ at, speed, age, life, color }) => {
    const back = add(at, unit(speed), -Math.min(at[2] * 0.09, Math.hypot(...speed) * age))
    if (back[2] < 1.2) return
    const x = lens.cx + (at[0] / at[2]) * lens.focal
    const y = lens.cy + (at[1] / at[2]) * lens.focal
    const fade = clamp((life - age) * 8)
    const wide = clamp((lens.focal / at[2]) * 0.06, 1.5, 4.5)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(lens.cx + (back[0] / back[2]) * lens.focal, lens.cy + (back[1] / back[2]) * lens.focal)
    context.strokeStyle = withAlpha(color, 0.55 * fade)
    context.lineWidth = wide * 2.6
    context.stroke()
    context.strokeStyle = `rgba(255,255,255,${0.95 * fade})`
    context.lineWidth = wide
    context.stroke()
    drawGlow(context, x, y, wide * 7, color, 0.5 * fade)
  })
  context.restore()
}

/** Bolha de escudo: a onda nasce no ponto atingido e percorre a casca. */
function drawShield(context: Context, lens: Lens, at: V3, ship: Ship) {
  const x = lens.cx + (at[0] / at[2]) * lens.focal
  const y = lens.cy + (at[1] / at[2]) * lens.focal
  const radius = (lens.focal / at[2]) * 1.6 * lens.size
  if (radius > 420) return
  const color = ship.ally ? '#6fd0ff' : '#ff8a7a'
  const spread = 1 - ship.shield
  context.save()
  context.globalCompositeOperation = 'lighter'
  drawGlow(context, x - radius * 0.35, y + radius * 0.2, radius * 1.5, color, ship.shield * 0.5)
  context.translate(x, y)
  context.rotate(-0.4)
  for (let ring = 0; ring < 3; ring += 1) {
    const u = clamp(spread * 1.3 - ring * 0.14)
    if (u <= 0) continue
    // Um círculo da esfera visto de lado: achata e avança.
    const slice = Math.sin(u * Math.PI)
    context.strokeStyle = withAlpha(color, ship.shield * (0.75 - ring * 0.2))
    context.lineWidth = Math.max(1, radius * 0.05 * ship.shield)
    context.beginPath()
    context.ellipse(-Math.cos(u * Math.PI) * radius, 0, slice * radius * 0.32, slice * radius, 0, 0, TAU)
    context.stroke()
  }
  context.restore()
}

function drawBlast(context: Context, lens: Lens, { at, age, size, shards }: Blast) {
  const x = lens.cx + (at[0] / at[2]) * lens.focal
  const y = lens.cy + (at[1] / at[2]) * lens.focal
  const reach = Math.min(lens.cy * 0.62, (lens.focal / at[2]) * size * lens.size)
  const t = age / 2.6
  const grow = 1 - Math.exp(-age * 3.2)
  const rise = clamp(age * 8)
  shards.forEach((shard, index) => {
    const angle = shard.angle
    const distance = grow * reach * (0.35 + (index % 5) * 0.12)
    drawGlow(context, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, reach * (0.35 + grow * 0.4), '#3a2230', 0.5 * (1 - t) * rise, false)
  })
  shards.forEach((shard, index) => {
    const distance = grow * reach * (0.2 + (index % 4) * 0.13)
    const heat = clamp(1 - age * 0.75)
    drawGlow(context, x + Math.cos(shard.angle) * distance, y + Math.sin(shard.angle) * distance, reach * (0.3 + grow * 0.35), index % 2 ? '#ff7a2c' : '#ffb14a', 0.6 * heat * rise)
  })
  drawGlow(context, x, y, reach * (0.5 + grow * 0.5), '#fff1c4', 0.85 * clamp(1 - age * 1.7) * rise)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  context.rotate(-0.35)
  context.strokeStyle = `rgba(150,205,255,${0.6 * clamp(1 - age * 0.95)})`
  context.lineWidth = Math.max(1, reach * 0.045 * (1 - t))
  context.beginPath()
  context.ellipse(0, 0, reach * (0.2 + grow * 1.8), reach * (0.2 + grow * 1.8) * 0.34, 0, 0, TAU)
  context.stroke()
  context.rotate(0.35)
  context.lineCap = 'round'
  context.lineWidth = Math.max(1, reach * 0.018)
  context.strokeStyle = `rgba(255,214,140,${0.9 * clamp(1 - age * 0.9)})`
  context.beginPath()
  shards.forEach((shard, index) => {
    ;[0, 1].forEach((twin) => {
      const angle = shard.angle + twin * 0.4 + index * 0.13
      const far = reach * grow * (1.1 + shard.speed * 0.5 + twin * 0.25)
      const near = far * (0.72 + grow * 0.2)
      context.moveTo(Math.cos(angle) * near, Math.sin(angle) * near)
      context.lineTo(Math.cos(angle) * far, Math.sin(angle) * far)
    })
  })
  context.stroke()
  context.restore()
  shards.forEach((shard) => {
    const distance = shard.speed * reach * (grow * 0.9 + age * 0.35)
    const sx = x + Math.cos(shard.angle) * distance
    const sy = y + Math.sin(shard.angle) * distance
    const side = shard.size * reach
    context.save()
    context.globalAlpha = clamp((1 - t) * 2)
    context.translate(sx, sy)
    context.rotate(shard.angle + age * shard.spin)
    context.fillStyle = '#39415a'
    context.beginPath()
    context.moveTo(-side, -side * 0.4)
    context.lineTo(side * 0.7, -side * 0.6)
    context.lineTo(side, side * 0.3)
    context.lineTo(-side * 0.4, side * 0.6)
    context.closePath()
    context.fill()
    context.strokeStyle = '#8fb4e6'
    context.lineWidth = Math.max(0.8, side * 0.14)
    context.beginPath()
    context.moveTo(-side, -side * 0.4)
    context.lineTo(side * 0.7, -side * 0.6)
    context.stroke()
    context.restore()
    drawGlow(context, sx, sy, side * 1.8, '#ff8a3c', 0.6 * clamp(1 - age * 0.8))
  })
}

/* ── Pintura viva ─────────────────────────────────────────────────────────── */

function drawNebula(context: Context, art: Art, time: number, bolt: { path: number; age: number; seed: number }, glory: number) {
  const px = art.scale
  const at = (x: number) => art.x(x / 1672)
  const down = (y: number) => art.y(y / 941)
  const clouds: ReadonlyArray<readonly [number, number, number, string]> = [[640, 300, 230, '#2fb4ff'], [940, 420, 250, '#5fd0ff'], [1130, 240, 240, '#a45cff'], [1090, 460, 190, '#c065ff'], [300, 360, 200, '#28c8ff'], [560, 90, 170, '#3f8cff']]
  clouds.forEach(([x, y, radius, color], index) => {
    drawGlow(context, at(x + Math.sin(time * 0.17 + index) * 16), down(y), radius * px * (1 + Math.sin(time * 0.4 + index * 1.7) * 0.12), color, 0.17 + Math.sin(time * 0.55 + index * 2.2) * 0.08 + glory * 0.1)
  })
  if (bolt.age > 1.5) return
  // Relâmpago macio: acende em 0,2 s e apaga devagar, sem piscar.
  const power = smoothstep(bolt.age / 0.2) * (1 - smoothstep((bolt.age - 0.3) / 1.2))
  const path = LIGHTNING[bolt.path]
  const reveal = clamp(bolt.age / 0.3) * (path.length - 1)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(at(path[0][0]), down(path[0][1]))
  for (let part = 0; part < reveal; part += 1) {
    const [ax, ay] = path[part]
    const [bx, by] = path[Math.min(path.length - 1, part + 1)]
    for (let step = 1; step <= 6; step += 1) {
      const u = step / 6
      const jag = Math.sin(bolt.seed + part * 13.7 + step * 5.1) * 11 * Math.sin(u * Math.PI)
      context.lineTo(at(lerp(ax, bx, u) + jag), down(lerp(ay, by, u) - jag * 0.4))
    }
    drawGlow(context, at(bx), down(by), 120 * px, bolt.path % 2 ? '#b06cff' : '#4fc3ff', power * 0.42)
  }
  context.strokeStyle = bolt.path % 2 ? `rgba(190,130,255,${power * 0.35})` : `rgba(96,200,255,${power * 0.35})`
  context.lineWidth = 7 * px
  context.stroke()
  context.strokeStyle = `rgba(235,248,255,${power * 0.8})`
  context.lineWidth = 1.7 * px
  context.stroke()
  context.restore()
}

function drawPlanet(context: Context, art: Art, time: number, ringDust: Array<{ u: number; lane: number; speed: number }>) {
  const px = art.scale
  // Brilho que percorre a atmosfera.
  for (let index = 0; index < 5; index += 1) {
    const u = wrap(time * 0.045 + index / 5)
    const k = 1 - u
    const x = k * k * 1040 + 2 * k * u * 1180 + u * u * 1690
    const y = k * k * 945 + 2 * k * u * 505 + u * u * 446
    drawGlow(context, art.x(x / 1672), art.y(y / 941), 78 * px, '#a9dcff', 0.5 * Math.sin(u * Math.PI))
  }
  context.fillStyle = '#eaf4ff'
  ringDust.forEach((grain) => {
    const u = wrap(grain.u + time * grain.speed)
    const k = 1 - u
    const inner = grain.lane * 190
    const x = k * k * (1360 + inner * 0.2) + 2 * k * u * (690 + inner * 1.9) + u * u * (1000 + inner * 0.7)
    const y = k * k * (520 + inner * 0.12) + 2 * k * u * (548 + inner * 0.35) + u * u * (890 - inner * 0.4)
    context.globalAlpha = Math.sin(u * Math.PI) * 0.85
    const size = (1.4 + grain.lane * 1.8) * px
    context.fillRect(art.x(x / 1672), art.y(y / 941), size * 2.4, size)
  })
  context.globalAlpha = 1
}

function drawJets(context: Context, art: Art, time: number, stall: number, glory: number) {
  const px = art.scale
  const cough = Math.sin(clamp(stall) * Math.PI)
  PAINTED_JETS.forEach(([x, y, endX, endY, wide, color, core], index) => {
    const hero = index < 2
    const power = (0.85 + Math.sin(time * 7 + index * 2) * 0.08 + glory * 0.35) * (hero ? 1 - cough * (0.55 + Math.sin(time * 9 + index) * 0.25) : 1)
    for (let step = 0; step < 11; step += 1) {
      const u = wrap(step / 11 + time * 0.9)
      const fade = (1 - u) ** 1.4 * power
      const spread = u * wide * 0.35
      drawGlow(context, art.x(lerp(x, endX, u) / 1672), art.y((lerp(y, endY, u) + Math.sin(step * 4 + time * 5) * spread * 0.2) / 941), (wide * (1 - u * 0.45) + spread) * px, color, 0.5 * fade)
    }
    drawGlow(context, art.x(x / 1672), art.y(y / 941), wide * 1.5 * px * (0.9 + power * 0.2), core, 0.75 * power)
    if (hero && cough > 0.02) {
      for (let puff = 0; puff < 5; puff += 1) {
        const age = wrap(time * 0.7 + puff / 5 + index * 0.1)
        drawGlow(context, art.x((x - age * 170) / 1672), art.y((y + age * 24) / 941), (18 + age * 62) * px, '#55607c', cough * (1 - age) * 0.7, false)
      }
    }
  })
  drawGlow(context, art.x(630 / 1672), art.y(590 / 941), 34 * px, '#7fd0ff', 0.6 + Math.sin(time * 1.8) * 0.3)
  drawGlow(context, art.x(610 / 1672), art.y(628 / 941), 24 * px, '#7fd0ff', 0.5 + Math.sin(time * 1.8 + 2) * 0.3)
}
