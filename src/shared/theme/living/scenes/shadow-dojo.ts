import {
  createFalling,
  createSprite,
  drawGlow,
  drawWaterGlints,
  mapArt,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>

/* ── Coreografia ──────────────────────────────────────────────────────────── */

const MOVES = {
  guard: { lean: 0.14, hip: 0, armL: [1.05, 0.62], armR: [0.62, 1.05], legL: [0.62, -0.62], legR: [-0.46, -0.42] },
  ready: { lean: 0.42, hip: 0, armL: [-0.5, 0.5], armR: [0.3, 1.2], legL: [1.05, -1.5], legR: [-0.3, -1.05] },
  dash: { lean: 0.95, hip: 0, armL: [-0.95, 0.15], armR: [-1.15, 0.2], legL: [1.25, -1.05], legR: [-1.05, -0.25] },
  slash: { lean: 0.42, hip: 0, armL: [1.75, 0.05], armR: [1.5, 0.35], legL: [1.02, -0.95], legR: [-0.85, -0.12] },
  chop: { lean: 0.5, hip: 0, armL: [1.0, 0.1], armR: [0.8, 0.4], legL: [1.1, -1.1], legR: [-0.8, -0.2] },
  block: { lean: -0.12, hip: 0, armL: [1.65, 0.75], armR: [1.35, 0.95], legL: [0.5, -0.6], legR: [-0.68, -0.3] },
  kick: { lean: -0.62, hip: 0, armL: [0.4, 1.1], armR: [-0.9, 0.7], legL: [1.72, -0.05], legR: [-0.12, -0.2] },
  hurt: { lean: -0.55, hip: 0, armL: [1.5, 0.2], armR: [1.2, 0.4], legL: [0.75, -0.2], legR: [0.05, -0.75] },
  rise: { lean: 0.2, hip: 0, armL: [2.7, 0.3], armR: [2.4, 0.4], legL: [0.95, -1.5], legR: [-0.4, -0.9] },
  tuck: { lean: 0.6, hip: 0, armL: [1.7, 0.4], armR: [1.3, 0.8], legL: [1.9, -2.1], legR: [1.4, -2.0] },
  land: { lean: 0.62, hip: 0, armL: [-0.8, 0.2], armR: [0.7, 0.3], legL: [1.35, -1.95], legR: [-0.5, -1.35] },
  throw: { lean: 0.2, hip: 0, armL: [-0.6, 0.4], armR: [1.2, -0.3], legL: [0.6, -0.5], legR: [-0.55, -0.3] },
  puzzled: { lean: -0.04, hip: 0, armL: [0.2, 0.15], armR: [2.35, 1.5], legL: [0.12, -0.06], legR: [-0.12, -0.04] },
} satisfies Record<string, Pose>

/** `x` local: -1 é a própria marca, 0 o centro. `face` 1 olha para o centro. */
type Key = { at: number; x: number; move: keyof typeof MOVES; blade: number; lift?: number; turn?: number; face?: number; alpha?: number }
type Hit = { at: number; x: number; y: number; power: number }
type Exchange = { length: number; swap: boolean; attacker: Key[]; defender: Key[]; hits: Hit[]; puffs: Hit[]; log?: [number, number] }

const REST = { move: 'guard', blade: 2.2 } as const

const airClash = (blade: number): Key[] => [
  { at: 0, x: -1, ...REST },
  { at: 0.4, x: -1.1, move: 'ready', blade: -1 },
  { at: 0.62, x: -0.85, move: 'rise', blade: 3, lift: 0.3 },
  { at: 0.98, x: -0.26, move: 'slash', blade, lift: 0.78 },
  { at: 1.1, x: -0.14, move: 'slash', blade: blade - 0.9, lift: 0.8 },
  { at: 1.42, x: 0.62, move: 'tuck', blade: 1, lift: 0.52, turn: TAU },
  { at: 1.68, x: 0.96, move: 'land', blade: -1.2, turn: TAU },
  { at: 2.35, x: 1, move: 'land', blade: -1.2, turn: TAU },
  { at: 2.36, x: 1, move: 'land', blade: -1.2 },
  { at: 2.72, x: 1, move: 'guard', blade: 1.4, face: -1 },
  { at: 3, x: 1, ...REST, face: -1 },
]

const EXCHANGES: Record<'clash' | 'air' | 'vanish' | 'flurry' | 'log', Exchange> = {
  clash: {
    length: 3,
    swap: false,
    attacker: [
      { at: 0, x: -1, ...REST },
      { at: 0.42, x: -1.12, move: 'ready', blade: -1.2 },
      { at: 0.78, x: -0.72, move: 'dash', blade: -1.7 },
      { at: 0.98, x: -0.34, move: 'slash', blade: 2.35 },
      { at: 1.45, x: -0.3, move: 'slash', blade: 2.5 },
      { at: 1.72, x: -0.38, move: 'block', blade: 2.7 },
      { at: 2.15, x: -1.05, move: 'land', blade: -1.1 },
      { at: 3, x: -1, ...REST },
    ],
    defender: [
      { at: 0, x: -1, ...REST },
      { at: 0.5, x: -1.08, move: 'ready', blade: -0.9 },
      { at: 0.8, x: -0.74, move: 'dash', blade: -1.6 },
      { at: 0.98, x: -0.36, move: 'block', blade: 2.45 },
      { at: 1.45, x: -0.4, move: 'block', blade: 2.6 },
      { at: 1.72, x: -0.36, move: 'slash', blade: 1.9 },
      { at: 2.2, x: -1.1, move: 'land', blade: -1.2 },
      { at: 3, x: -1, ...REST },
    ],
    hits: [{ at: 0.98, x: 0, y: 0.72, power: 1 }, { at: 1.7, x: 0, y: 0.8, power: 0.7 }],
    puffs: [],
  },
  air: {
    length: 3,
    swap: true,
    attacker: airClash(1.9),
    defender: airClash(2.3),
    hits: [{ at: 1, x: 0, y: 1.42, power: 1.5 }],
    puffs: [{ at: 1.68, x: -0.96, y: 0.04, power: 0.35 }, { at: 1.7, x: 0.96, y: 0.04, power: 0.35 }],
  },
  vanish: {
    length: 3.7,
    swap: true,
    attacker: [
      { at: 0, x: -1, ...REST },
      { at: 0.35, x: -1.05, move: 'throw', blade: -0.8 },
      { at: 0.5, x: -1.05, move: 'land', blade: -0.8 },
      { at: 0.72, x: -1.05, move: 'land', blade: -0.8, alpha: 0 },
      { at: 0.73, x: 1.6, move: 'rise', blade: 3, lift: 0.8, face: -1, alpha: 0 },
      { at: 1.45, x: 1.6, move: 'rise', blade: 3.1, lift: 0.72, face: -1, alpha: 0 },
      { at: 1.6, x: 1.58, move: 'rise', blade: 3.3, lift: 0.6, face: -1 },
      { at: 1.95, x: 1.52, move: 'chop', blade: 1.7, face: -1 },
      { at: 2.3, x: 1.5, move: 'slash', blade: 1.8, face: -1 },
      { at: 3.1, x: 1.05, move: 'guard', blade: 1.7, face: -1 },
      { at: 3.7, x: 1, ...REST, face: -1 },
    ],
    defender: [
      { at: 0, x: -1, ...REST },
      { at: 0.75, x: -0.96, move: 'block', blade: 2.4 },
      { at: 1.3, x: -0.96, move: 'guard', blade: 1.9 },
      { at: 1.62, x: -0.94, move: 'guard', blade: 2.2, face: -1 },
      { at: 1.93, x: -0.86, move: 'block', blade: 2.5, face: -1 },
      { at: 2.3, x: -0.8, move: 'block', blade: 2.4, face: -1 },
      { at: 2.62, x: 0.1, move: 'tuck', blade: 1, lift: 0.42, turn: -TAU, face: -1 },
      { at: 2.95, x: 0.95, move: 'land', blade: -1.1, turn: -TAU, face: -1 },
      { at: 3.2, x: 1, move: 'land', blade: -1.1, turn: -TAU, face: -1 },
      { at: 3.7, x: 1, ...REST, turn: -TAU, face: -1 },
    ],
    hits: [{ at: 1.95, x: 1.18, y: 0.74, power: 1 }],
    puffs: [{ at: 0.45, x: -1.05, y: 0.3, power: 1 }, { at: 1.4, x: 1.6, y: 0.9, power: 0.9 }],
  },
  flurry: {
    length: 3.8,
    swap: false,
    attacker: [
      { at: 0, x: -1, ...REST },
      { at: 0.4, x: -1.08, move: 'ready', blade: -1 },
      { at: 0.8, x: -0.5, move: 'slash', blade: 2 },
      { at: 1.02, x: -0.42, move: 'ready', blade: 3.4 },
      { at: 1.24, x: -0.26, move: 'chop', blade: 1.2 },
      { at: 1.46, x: -0.2, move: 'rise', blade: 3.3 },
      { at: 1.7, x: -0.08, move: 'slash', blade: 1.8 },
      { at: 1.95, x: -0.06, move: 'block', blade: 2.9 },
      { at: 2.2, x: 0.02, move: 'kick', blade: -0.7 },
      { at: 2.45, x: 0, move: 'kick', blade: -0.6 },
      { at: 2.9, x: -0.6, move: 'guard', blade: 1.5 },
      { at: 3.8, x: -1, ...REST },
    ],
    defender: [
      { at: 0, x: -1, ...REST },
      { at: 0.6, x: -0.95, move: 'guard', blade: 2.3 },
      { at: 0.8, x: -0.3, move: 'block', blade: 2.7 },
      { at: 1.02, x: -0.4, move: 'guard', blade: 1.4 },
      { at: 1.24, x: -0.5, move: 'chop', blade: 1.2 },
      { at: 1.7, x: -0.66, move: 'block', blade: 2.6 },
      { at: 2.1, x: -0.72, move: 'guard', blade: 2 },
      { at: 2.24, x: -0.78, move: 'hurt', blade: 1.6 },
      { at: 2.6, x: -1.35, move: 'land', blade: -1.2 },
      { at: 3.1, x: -1.35, move: 'land', blade: -1.2 },
      { at: 3.8, x: -1, ...REST },
    ],
    hits: [{ at: 0.8, x: -0.06, y: 0.74, power: 0.9 }, { at: 1.24, x: 0.12, y: 0.45, power: 0.6 }, { at: 1.7, x: 0.28, y: 0.74, power: 0.9 }],
    puffs: [{ at: 2.24, x: 0.55, y: 0.5, power: 0.3 }, { at: 2.55, x: 1.3, y: 0.04, power: 0.35 }],
  },
  log: {
    length: 4.4,
    swap: false,
    attacker: [
      { at: 0, x: -1, ...REST },
      { at: 0.35, x: -1.08, move: 'ready', blade: -1.2 },
      { at: 0.8, x: 0.2, move: 'dash', blade: -1.7 },
      { at: 1, x: 0.5, move: 'chop', blade: 1.2 },
      { at: 1.6, x: 0.5, move: 'chop', blade: 1.1 },
      { at: 2.1, x: 0.46, move: 'puzzled', blade: 0.35 },
      { at: 3, x: 0.46, move: 'puzzled', blade: 0.35 },
      { at: 3.5, x: -0.5, move: 'land', blade: -1.1, lift: 0.25 },
      { at: 3.75, x: -1, move: 'land', blade: -1.1 },
      { at: 4.4, x: -1, ...REST },
    ],
    defender: [
      { at: 0, x: -1, ...REST },
      { at: 0.86, x: -1, move: 'block', blade: 2.6 },
      { at: 0.98, x: -1, move: 'block', blade: 2.6, alpha: 0 },
      { at: 2.9, x: -1.1, move: 'rise', blade: 3, lift: 1.1, alpha: 0 },
      { at: 3.05, x: -1.1, move: 'rise', blade: 3, lift: 0.95 },
      { at: 3.4, x: -1.1, move: 'land', blade: -1.2 },
      { at: 4.4, x: -1, ...REST },
    ],
    hits: [],
    puffs: [{ at: 0.86, x: 1, y: 0.45, power: 1 }, { at: 2.85, x: 1.1, y: 1.2, power: 0.8 }],
    log: [0.92, 3.3],
  },
}

function samplePose(keys: Key[], at: number) {
  let index = 0
  while (index < keys.length - 2 && keys[index + 1].at <= at) index += 1
  const from = keys[index]
  const to = keys[index + 1]
  const t = smoothstep((at - from.at) / (to.at - from.at))
  const a: Pose = MOVES[from.move]
  const b: Pose = MOVES[to.move]
  const pair = (one: [number, number], two: [number, number]): [number, number] => [lerp(one[0], two[0], t), lerp(one[1], two[1], t)]
  return {
    x: lerp(from.x, to.x, t),
    lift: lerp(from.lift ?? 0, to.lift ?? 0, t),
    turn: lerp(from.turn ?? 0, to.turn ?? 0, t),
    face: lerp(from.face ?? 1, to.face ?? 1, t),
    alpha: lerp(from.alpha ?? 1, to.alpha ?? 1, t),
    blade: lerp(from.blade, to.blade, t),
    pose: {
      lean: lerp(a.lean, b.lean, t),
      hip: 0,
      armL: pair(a.armL, b.armL),
      armR: pair(a.armR, b.armR),
      legL: pair(a.legL, b.legL),
      legR: pair(a.legR, b.legR),
    } satisfies Pose,
  }
}
type Sample = ReturnType<typeof samplePose>

/* ── Cena ─────────────────────────────────────────────────────────────────── */

const FIGHTERS = [
  { body: '#0b1019', cloth: '#1a2433', scarf: '#e23b3f' },
  { body: '#140d13', cloth: '#2c1d26', scarf: '#edb84e' },
] as const

/** Estandartes pintados: [esquerda, direita, topo, base, desvio da base]. */
const BANNERS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [108, 172, 194, 575, -62], [180, 224, 194, 575, -34],
  [1460, 1506, 200, 580, 34], [1512, 1572, 200, 565, 54],
  [304, 336, 420, 640, -20], [340, 362, 420, 642, -8],
  [1314, 1338, 422, 640, 12], [1342, 1374, 422, 636, 20],
  [446, 480, 546, 690, -8], [1192, 1226, 548, 690, 8],
]
/** Braseiros pintados: [x, y, tamanho]. */
const FIRES: ReadonlyArray<readonly [number, number, number]> = [
  [116, 718, 1], [1568, 718, 1], [306, 730, 0.42], [447, 732, 0.36], [1226, 732, 0.36], [1370, 728, 0.42], [710, 736, 0.22], [962, 736, 0.22],
]
const WINDOWS: ReadonlyArray<readonly [number, number, number]> = [
  [837, 470, 60], [836, 412, 30], [794, 414, 24], [879, 414, 24], [838, 289, 30], [672, 416, 26], [998, 416, 26], [602, 438, 20], [1068, 438, 20], [714, 312, 18], [918, 338, 18], [836, 565, 24], [760, 690, 22], [912, 690, 22],
]
const ARCHERS: ReadonlyArray<readonly [number, number, 1 | -1]> = [[596, 584, 1], [500, 572, 1], [1086, 586, -1], [1180, 574, -1]]

export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const petals = createFalling({
      random,
      count: 58,
      flip: true,
      speed: [0.035, 0.09],
      size: [0.6, 1.7],
      wind: 0.03,
      sway: 0.03,
      draw(context, index) {
        context.fillStyle = index % 3 ? '#f3a9bd' : '#ffd9e2'
        context.beginPath()
        context.moveTo(-6, 0)
        context.quadraticCurveTo(-1, -6, 6, -1)
        context.quadraticCurveTo(3, 5, -6, 0)
        context.fill()
      },
    })
    const cloud = createCloudSprite(random)
    const clouds = Array.from({ length: 5 }, (_, index) => ({ x: index / 5 + random() * 0.1, y: random(), size: 0.8 + random() * 0.8, speed: 0.009 + random() * 0.007 }))
    const lanterns = Array.from({ length: 16 }, () => ({ x: random(), y: random(), size: 0.55 + random() * 0.8, phase: random() * TAU }))
    const lantern = createSprite(40, 56, paintLantern)
    const skyLantern = createSprite(36, 44, paintSkyLantern)
    const sparks: Array<{ x: number; y: number; vx: number; vy: number; age: number; life: number }> = []
    const smoke: Array<{ x: number; y: number; vx: number; vy: number; age: number; size: number }> = []
    const arrows: Array<{ from: number; delay: number; reach: number }> = []

    let time = 0
    let flare = 0
    let exchange: Exchange | null = null
    let pending: keyof typeof EXCHANGES | null = null
    let clock = 0
    let rest = 0.8
    let attacker = 0
    let side: 1 | -1 = 1
    let last = ''
    let nextVolley = 7
    let nextKite = 11
    let kite = 1

    const begin = (name: keyof typeof EXCHANGES) => {
      exchange = EXCHANGES[name]
      clock = 0
      attacker = random() < 0.5 ? 0 : 1
      last = name
      emitAudioEvent?.({ cue: 'combat-strike', x: 0.5 - 0.2 * side * (attacker ? -1 : 1), intensity: 0.5 })
    }
    const direction = (index: number) => (index === 0 ? side : -side)
    const burst = (hit: Hit) => {
      const x = hit.x * direction(attacker)
      const count = Math.round(26 * hit.power)
      for (let index = 0; index < count && sparks.length < 90; index += 1) {
        const angle = random() * TAU
        const speed = (0.5 + random() * 1.9) * hit.power
        sparks.push({ x, y: hit.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed + 0.4, age: 0, life: 0.35 + random() * 0.55 })
      }
    }
    const puff = (hit: Hit) => {
      const count = Math.round(8 + 14 * hit.power)
      for (let index = 0; index < count && smoke.length < 56; index += 1) {
        const angle = random() * TAU
        const speed = random() * 0.75 * hit.power
        smoke.push({
          x: hit.x * direction(attacker), y: hit.y + (random() - 0.5) * 0.5 * hit.power,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6 + 0.08, age: 0, size: (0.14 + random() * 0.2) * (0.4 + hit.power * 0.6),
        })
      }
    }
    const volley = (count: number) => {
      for (let index = 0; index < count; index += 1) arrows.push({ from: index % ARCHERS.length, delay: 0.7 + index * 0.22, reach: 0.7 + random() * 0.45 })
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        flare *= Math.exp(-0.55 * delta)
        petals.update(delta)
        lanterns.forEach((item) => {
          item.y -= (0.011 + flare * 0.05) * (0.6 + item.size * 0.5) * delta
          item.x += Math.sin(time * 0.3 + item.phase) * 0.004 * delta
          if (item.y < -0.12) item.y += 1.1
        })

        if (exchange) {
          const before = clock
          clock += delta * (pending ? 1.5 : 1)
          const passed = (hit: Hit) => before < hit.at && clock >= hit.at
          exchange.hits.filter(passed).forEach(burst)
          exchange.puffs.filter(passed).forEach(puff)
          const first = exchange.hits[0] ?? exchange.puffs[0]
          if (passed(first)) emitAudioEvent?.({ cue: 'impact', x: 0.5 + first.x * 0.2 * direction(attacker), intensity: 0.4 + first.power * 0.25 })
          if (clock >= exchange.length) {
            if (exchange.swap) side = side === 1 ? -1 : 1
            exchange = null
            rest = 1 + random() * 1.8
          }
        } else {
          rest -= delta
          if (pending) {
            begin(pending)
            pending = null
          } else if (rest <= 0) {
            const options = (['clash', 'air', 'vanish', 'flurry'] as const).filter((name) => name !== last)
            begin(options[Math.floor(random() * options.length)])
          }
        }

        nextVolley -= delta
        if (nextVolley <= 0) {
          volley(4)
          nextVolley = 13 + random() * 6
        }
        nextKite -= delta
        if (kite < 1) kite += delta / 11
        else if (nextKite <= 0) {
          kite = 0
          nextKite = 24 + random() * 8
        }

        for (let index = arrows.length - 1; index >= 0; index -= 1) {
          arrows[index].delay -= delta
          if (arrows[index].delay < -2.4) arrows.splice(index, 1)
        }
        for (let index = sparks.length - 1; index >= 0; index -= 1) {
          const spark = sparks[index]
          spark.age += delta
          spark.vy -= 3 * delta
          spark.x += spark.vx * delta
          spark.y += spark.vy * delta
          if (spark.y < 0.01) spark.vy = Math.abs(spark.vy) * 0.4
          if (spark.age > spark.life) sparks.splice(index, 1)
        }
        for (let index = smoke.length - 1; index >= 0; index -= 1) {
          const item = smoke[index]
          item.age += delta
          item.vx *= Math.exp(-2.2 * delta)
          item.x += item.vx * delta
          item.y += item.vy * delta
          if (item.age > 1.6) smoke.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          petals.gust()
          flare = Math.max(flare, 0.3)
        }
        if (moment === 'correct') {
          flare = 1
          pending = 'air'
          petals.gust()
          volley(5)
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.5, intensity: 0.6 })
        }
        if (moment === 'wrong') pending = 'log'
        if (moment === 'game-end') {
          flare = 1.6
          pending = 'air'
          petals.gust()
          volley(14)
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.5, intensity: 0.8 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const art = mapArt(viewport)
        const scale = viewportScale(viewport)
        const px = art.scale
        const at = (x: number) => art.x(x / 1672)
        const down = (y: number) => art.y(y / 941)

        drawGlow(context, at(852), down(150), 330 * px, '#9cc8ff', 0.2 + Math.sin(time * 0.5) * 0.05)
        clouds.forEach((item) => {
          const x = (wrap(item.x + time * item.speed, 1.5) - 0.25) * width
          cloud(context, x, down(60 + item.y * 190), item.size * px * 1.6, 0, 0.75)
        })
        if (kite < 1) drawKite(context, lerp(-0.12, 1.12, kite) * width, down(205 - Math.sin(kite * Math.PI) * 110 + Math.sin(time * 1.3) * 12), 125 * scale, time)

        WINDOWS.forEach(([x, y, size], index) => {
          drawGlow(context, at(x), down(y), size * px * (1.3 + flare * 0.5), '#ff9a3c', 0.3 + Math.sin(time * (1.3 + (index % 4) * 0.5) + index * 2) * 0.13 + flare * 0.2)
        })
        drawFalls(context, art, time)
        drawStands(context, art, time, flare)

        lanterns.forEach((item, index) => {
          if (index >= 7 + 9 * Math.min(1, viewport.density + flare)) return
          const fade = clamp((0.92 - item.y) * 4)
          const x = item.x * width
          const y = item.y * height * 0.85
          drawGlow(context, x, y, 46 * item.size * scale, '#ff8b32', 0.42 * fade)
          skyLantern(context, x, y, item.size * scale, Math.sin(time * 0.7 + item.phase) * 0.12, fade)
        })

        BANNERS.forEach((banner, index) => drawBanner(context, art, banner, time, index, flare))
        ARCHERS.forEach(([x, y, facing], index) => {
          const shot = arrows.find((arrow) => arrow.from === index && arrow.delay > 0)
          drawArcher(context, at(x), down(y), 76 * px, facing, shot ? clamp(1 - shot.delay / 0.7) : 0, time + index)
        })
        arrows.forEach((arrow) => {
          if (arrow.delay < 0) drawFireArrow(context, viewport, at(ARCHERS[arrow.from][0]), down(ARCHERS[arrow.from][1] - 50), ARCHERS[arrow.from][2], arrow.reach, -arrow.delay)
        })

        drawWaterGlints(context, at(560), down(765), 560 * px, down(930), time, '#8fc4ff', 0.7)
        FIRES.forEach(([x, y, size], index) => {
          const pulse = 1 + Math.sin(time * 1.7 + index) * 0.08 + flare * 0.45
          context.save()
          context.translate(at(x), down(y + 92 * (0.4 + size * 0.9)))
          context.scale(1, 0.24)
          drawGlow(context, 0, 0, 260 * size * px * pulse + 30 * px, '#ff7a22', 0.34)
          context.restore()
          drawFire(context, at(x), down(y), 74 * size * px, time, index * 2.7, flare)
        })

        // O duelo: medidas na altura do lutador, com origem no centro do pátio.
        const size = Math.min(300 * scale, width * 0.44)
        const reach = Math.min(size * 0.92, width * 0.265)
        const middle = width * 0.5 + Math.sin(time * 0.11) * width * 0.05
        const ground = height * 0.915
        const current = exchange
        const sampleOf = (index: number, moment: number): Sample => {
          if (current) return samplePose(index === attacker ? current.attacker : current.defender, clamp(moment, 0, current.length))
          const breath = Math.sin(time * 1.9 + index * 1.4)
          const still = samplePose(EXCHANGES.clash.attacker, 0)
          still.x += Math.sin(time * 0.8 + index * 2) * 0.035
          still.blade += breath * 0.09
          still.pose.lean += breath * 0.03
          still.pose.legL[1] -= breath * 0.06
          still.pose.legL[0] += breath * 0.03
          return still
        }

        smoke.forEach((item) => drawSmoke(context, middle + item.x * reach, ground - item.y * size, item, size, 0.5))
        ;[1 - attacker, attacker].forEach((index) => {
          const now = sampleOf(index, clock)
          const flank = direction(index)
          const x = middle + now.x * flank * reach
          const past = sampleOf(index, clock - 0.06)
          const speed = current ? ((now.x - past.x) * reach) / size / 0.06 : 0
          context.fillStyle = `rgba(0,0,0,${0.5 * now.alpha * (1 - now.lift * 0.5)})`
          context.beginPath()
          context.ellipse(x, ground + size * 0.01, size * (0.34 - now.lift * 0.1), size * 0.042, 0, 0, TAU)
          context.fill()
          if (now.alpha < 0.02) return
          if (current) drawSlash(context, (back) => sampleOf(index, clock - back), middle, ground, size, reach, flank)
          drawNinja(context, x, ground, size, now, flank, FIGHTERS[index], time + index * 3, speed)
        })
        if (current?.log && clock > current.log[0] && clock < current.log[1]) {
          const t = clock - current.log[0]
          const x = middle + (1 + Math.max(0, t - 0.5) * 0.12) * direction(attacker) * reach
          drawLog(context, x, ground, size, t, clamp((current.log[1] - clock) * 3))
        }
        smoke.forEach((item, index) => index % 2 && drawSmoke(context, middle + item.x * reach, ground - item.y * size, item, size, 0.38))

        context.globalCompositeOperation = 'lighter'
        context.lineCap = 'round'
        sparks.forEach((spark, index) => {
          const fade = 1 - spark.age / spark.life
          const x = middle + spark.x * size
          const y = ground - spark.y * size
          context.strokeStyle = withAlpha(index % 3 ? '#ffb347' : '#fff3c9', fade)
          context.lineWidth = (1 + fade * 2.2) * scale
          context.beginPath()
          context.moveTo(x, y)
          context.lineTo(x - spark.vx * size * 0.05, y + spark.vy * size * 0.05)
          context.stroke()
          if (index % 9 === 0) drawGlow(context, x, y, size * 0.2 * fade, '#ff9a3c', 0.5 * fade)
        })
        context.globalCompositeOperation = 'source-over'

        drawLanternRope(context, viewport, -0.03, 0.36, scale, time, lantern)
        drawLanternRope(context, viewport, 1.03, 0.64, scale, time + 4, lantern)
        petals.draw(context, viewport)
      },
    }
  },
}

/* ── Lutadores ────────────────────────────────────────────────────────────── */

/** Segmento afunilado; o sentido é sempre o mesmo, então as partes se unem num só preenchimento. */
function capsule(context: Context, x1: number, y1: number, r1: number, x2: number, y2: number, r2: number) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1
  const nx = (y2 - y1) / length
  const ny = -(x2 - x1) / length
  context.moveTo(x1 + nx * r1, y1 + ny * r1)
  context.lineTo(x2 + nx * r2, y2 + ny * r2)
  context.lineTo(x2 - nx * r2, y2 - ny * r2)
  context.lineTo(x1 - nx * r1, y1 - ny * r1)
  context.closePath()
  context.moveTo(x1 + r1, y1)
  context.arc(x1, y1, r1, 0, TAU)
  context.moveTo(x2 + r2, y2)
  context.arc(x2, y2, r2, 0, TAU)
}

/** Juntas em alturas do lutador, com o quadril na origem. `floor` é a distância até o pé mais baixo. */
function skeleton({ pose, blade }: Sample) {
  const reach = (x: number, y: number, angle: number, length: number) => [x + Math.sin(angle) * length, y + Math.cos(angle) * length] as const
  const leg = ([hip, knee]: [number, number]) => {
    const joint = reach(0, 0, hip, 0.25)
    const foot = reach(joint[0], joint[1], hip + knee, 0.245)
    return { joint, foot }
  }
  const neck = [Math.sin(pose.lean) * 0.31, -Math.cos(pose.lean) * 0.31] as const
  const arm = ([shoulder, elbow]: [number, number]) => {
    const joint = reach(neck[0], neck[1] + 0.03, shoulder, 0.155)
    return { joint, hand: reach(joint[0], joint[1], shoulder + elbow, 0.15) }
  }
  const front = leg(pose.legL)
  const back = leg(pose.legR)
  const lead = arm(pose.armL)
  return {
    neck,
    front,
    back,
    lead,
    rear: arm(pose.armR),
    tip: reach(lead.hand[0], lead.hand[1], blade, 0.56),
    floor: Math.max(front.foot[1], back.foot[1]) + 0.025,
  }
}

function drawNinja(
  context: Context,
  x: number,
  ground: number,
  size: number,
  sample: Sample,
  flank: number,
  look: (typeof FIGHTERS)[number],
  time: number,
  speed: number,
) {
  const { neck, front, back, lead, rear, tip, floor } = skeleton(sample)
  const { lean } = sample.pose
  const face = Math.sign(sample.face || 1) * Math.max(0.18, Math.abs(sample.face))
  const head = [neck[0] + Math.sin(lean * 0.6) * 0.085 + 0.012, neck[1] - Math.cos(lean * 0.6) * 0.085] as const
  const flow = clamp(Math.abs(speed) * 0.35)

  context.save()
  context.globalAlpha *= sample.alpha
  context.translate(x, ground - (floor + sample.lift) * size)
  context.scale(size * flank * face, size)
  if (sample.turn) context.rotate(sample.turn)

  // Cachecol: duas fitas que ficam para trás conforme a velocidade.
  context.fillStyle = look.scarf
  for (let ribbon = 0; ribbon < 2; ribbon += 1) {
    const droop = lerp(0.95, 0.12, flow) + ribbon * 0.22
    const top: Array<[number, number]> = []
    for (let step = 0; step <= 8; step += 1) {
      const u = step / 8
      const wave = Math.sin(time * 5.5 - u * 5 + ribbon) * 0.05 * u
      top.push([neck[0] - 0.03 - Math.cos(droop) * u * 0.46 + wave * Math.sin(droop), neck[1] - 0.01 + Math.sin(droop) * u * 0.46 + wave * Math.cos(droop)])
    }
    context.beginPath()
    top.forEach(([px, py], index) => (index ? context.lineTo(px, py) : context.moveTo(px, py)))
    for (let step = 8; step >= 0; step -= 1) context.lineTo(top[step][0] + 0.012, top[step][1] + 0.05 - Math.abs(step - 4) * 0.004)
    context.closePath()
    context.fill()
    context.fillStyle = withAlpha(look.scarf, 0.72)
  }

  const silhouette = () => {
    context.beginPath()
    capsule(context, -0.02, 0, 0.07, back.joint[0], back.joint[1], 0.056)
    capsule(context, back.joint[0], back.joint[1], 0.058, back.foot[0], back.foot[1] - 0.02, 0.03)
    capsule(context, back.foot[0], back.foot[1], 0.024, back.foot[0] + 0.065, back.foot[1] + 0.008, 0.017)
    capsule(context, 0.02, 0, 0.074, front.joint[0], front.joint[1], 0.058)
    capsule(context, front.joint[0], front.joint[1], 0.06, front.foot[0], front.foot[1] - 0.02, 0.031)
    capsule(context, front.foot[0], front.foot[1], 0.025, front.foot[0] + 0.07, front.foot[1] + 0.008, 0.018)
    capsule(context, 0, 0.01, 0.072, neck[0] * 0.9, neck[1] * 0.9, 0.092)
    capsule(context, neck[0], neck[1] + 0.03, 0.05, rear.joint[0], rear.joint[1], 0.038)
    capsule(context, rear.joint[0], rear.joint[1], 0.038, rear.hand[0], rear.hand[1], 0.027)
    capsule(context, neck[0], neck[1], 0.05, head[0], head[1], 0.066)
    capsule(context, head[0] - 0.02, head[1] - 0.012, 0.058, head[0] - 0.075, head[1] - 0.04, 0.012)
    capsule(context, neck[0] - 0.12, neck[1] - 0.03, 0.013, -0.1, 0.0, 0.01)
    context.fill()
  }
  const arm = () => {
    context.beginPath()
    capsule(context, neck[0] + 0.01, neck[1] + 0.035, 0.054, lead.joint[0], lead.joint[1], 0.041)
    capsule(context, lead.joint[0], lead.joint[1], 0.04, lead.hand[0], lead.hand[1], 0.029)
    context.fill()
  }
  const blade = () => {
    const [hx, hy] = lead.hand
    const dx = tip[0] - hx
    const dy = tip[1] - hy
    context.strokeStyle = '#05070b'
    context.lineWidth = 0.026
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(hx - dx * 0.16, hy - dy * 0.16)
    context.lineTo(hx + dx * 0.08, hy + dy * 0.08)
    context.stroke()
    context.strokeStyle = '#c69a4a'
    context.beginPath()
    context.moveTo(hx + dx * 0.09 - dy * 0.05, hy + dy * 0.09 + dx * 0.05)
    context.lineTo(hx + dx * 0.09 + dy * 0.05, hy + dy * 0.09 - dx * 0.05)
    context.stroke()
    context.fillStyle = '#dcecff'
    context.beginPath()
    context.moveTo(hx + dx * 0.1 - dy * 0.022, hy + dy * 0.1 + dx * 0.022)
    context.quadraticCurveTo(hx + dx * 0.6 + dy * 0.03, hy + dy * 0.6 - dx * 0.03, tip[0], tip[1])
    context.quadraticCurveTo(hx + dx * 0.6 + dy * 0.075, hy + dy * 0.6 - dx * 0.075, hx + dx * 0.1 + dy * 0.026, hy + dy * 0.1 - dx * 0.026)
    context.fill()
  }

  // Luz da lua por cima, luz do fogo pelas costas, e o corpo escuro na frente.
  context.fillStyle = '#8fc0f5'
  context.translate(0, -0.009)
  silhouette()
  context.fillStyle = '#ff8d3a'
  context.translate(-0.007, 0.01)
  silhouette()
  context.translate(0.007, -0.001)
  context.fillStyle = look.body
  silhouette()

  // Saia do quimono, faixa e olhos.
  const sway = Math.sin(time * 3.1) * 0.014 - flow * 0.1
  context.fillStyle = look.cloth
  context.beginPath()
  context.moveTo(-0.078, -0.03)
  context.lineTo(0.078, -0.03)
  context.lineTo(0.05 + front.joint[0] * 0.55 + sway * 0.4, 0.2)
  context.lineTo(front.joint[0] * 0.3 + sway, 0.13)
  context.lineTo(back.joint[0] * 0.75 - 0.05 + sway, 0.22)
  context.closePath()
  context.fill()
  context.strokeStyle = look.scarf
  context.lineWidth = 0.032
  context.lineCap = 'butt'
  context.beginPath()
  context.moveTo(-0.078, -0.034)
  context.lineTo(0.08, -0.026)
  context.stroke()
  context.strokeStyle = look.cloth
  context.lineWidth = 0.02
  context.beginPath()
  context.moveTo(neck[0] - 0.075, neck[1] + 0.02)
  context.lineTo(0.06, -0.05)
  context.stroke()
  context.fillStyle = '#d9a67c'
  context.beginPath()
  context.ellipse(head[0] + 0.03, head[1] - 0.004, 0.034, 0.014, 0.08, 0, TAU)
  context.fill()
  context.fillStyle = '#100a0c'
  context.beginPath()
  context.arc(head[0] + 0.043, head[1] - 0.004, 0.008, 0, TAU)
  context.fill()
  context.fillStyle = look.scarf
  context.beginPath()
  capsule(context, neck[0] - 0.05, neck[1] - 0.004, 0.026, neck[0] + 0.055, neck[1] + 0.006, 0.026)
  context.fill()

  blade()
  context.fillStyle = '#7fb0e6'
  context.translate(0, -0.008)
  arm()
  context.translate(0, 0.008)
  context.fillStyle = look.cloth
  arm()
  context.restore()
}

/** Rastro da lâmina, tirado de instantes anteriores da própria coreografia. */
function drawSlash(context: Context, sampleBack: (back: number) => Sample, middle: number, ground: number, size: number, reach: number, flank: number) {
  const edge: Array<[number, number, number, number]> = []
  for (let step = 0; step < 8; step += 1) {
    const sample = sampleBack(step * 0.016)
    if (sample.turn > 0.1 && sample.turn < TAU - 0.1) return
    const { lead, tip, floor } = skeleton(sample)
    const facing = flank * Math.sign(sample.face || 1)
    const x = middle + sample.x * flank * reach
    const y = ground - (floor + sample.lift) * size
    edge.push([x + tip[0] * facing * size, y + tip[1] * size, x + lerp(lead.hand[0], tip[0], 0.45) * facing * size, y + lerp(lead.hand[1], tip[1], 0.45) * size])
  }
  const swing = Math.hypot(edge[0][0] - edge[4][0], edge[0][1] - edge[4][1]) / size
  if (swing < 0.3) return
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let step = 0; step < edge.length - 1; step += 1) {
    const [ax, ay, bx, by] = edge[step]
    const [cx, cy, dx, dy] = edge[step + 1]
    context.fillStyle = `rgba(170,215,255,${0.42 * (1 - step / 7) * clamp(swing * 1.4)})`
    context.beginPath()
    context.moveTo(ax, ay)
    context.lineTo(cx, cy)
    context.lineTo(dx, dy)
    context.lineTo(bx, by)
    context.fill()
  }
  context.restore()
}

function drawSmoke(context: Context, x: number, y: number, item: { age: number; size: number }, size: number, alpha: number) {
  const t = item.age / 1.6
  drawGlow(context, x, y, size * item.size * (0.9 + Math.sqrt(t) * 1.5), '#8493a8', alpha * (1 - t) * Math.min(1, item.age * 12), false)
}

/** O toco que fica no lugar de quem sumiu: cai, quica e rola. */
function drawLog(context: Context, x: number, ground: number, size: number, t: number, alpha: number) {
  const tip = clamp((t - 0.35) / 0.4)
  const bounce = t > 0.75 ? Math.abs(Math.sin((t - 0.75) * 9)) * 0.06 * Math.exp(-(t - 0.75) * 5) : 0
  context.save()
  context.globalAlpha = alpha
  context.translate(x, ground - (0.07 * tip + bounce) * size)
  context.rotate((tip * tip * Math.PI) / 2)
  context.translate(0, -size * 0.25)
  context.fillStyle = '#5a3a22'
  context.fillRect(-size * 0.075, -size * 0.25, size * 0.15, size * 0.5)
  context.fillStyle = '#7c5332'
  context.fillRect(-size * 0.075, -size * 0.25, size * 0.04, size * 0.5)
  context.fillStyle = '#3d2616'
  ;[-0.12, 0.05, 0.16].forEach((y) => context.fillRect(-size * 0.02, y * size, size * 0.07, size * 0.012))
  context.fillStyle = '#d9ac72'
  context.beginPath()
  context.ellipse(0, -size * 0.25, size * 0.075, size * 0.028, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#9a6b3e'
  context.lineWidth = size * 0.006
  context.beginPath()
  context.ellipse(0, -size * 0.25, size * 0.04, size * 0.014, 0, 0, TAU)
  context.stroke()
  context.restore()
}

/* ── Fortaleza ────────────────────────────────────────────────────────────── */

function drawFire(context: Context, x: number, y: number, size: number, time: number, seed: number, flare: number) {
  const tall = size * (1.35 + flare * 0.7)
  drawGlow(context, x, y - size * 0.5, size * (2.9 + flare), '#ff7a1f', 0.42 + Math.sin(time * 2.1 + seed) * 0.06)
  context.save()
  context.globalCompositeOperation = 'lighter'
  const layers: ReadonlyArray<readonly [string, number, number]> = [['#d63a08', 1, 0.5], ['#ff8a1e', 0.74, 0.5], ['#ffe08a', 0.42, 0.55]]
  layers.forEach(([color, amount, alpha]) => {
    context.fillStyle = withAlpha(color, alpha)
    context.beginPath()
    for (let tongue = -2; tongue <= 2; tongue += 1) {
      const lick = 0.72 + Math.sin(time * (3.1 + tongue * 0.37) + seed + tongue * 1.9) * 0.2 + Math.sin(time * 5.3 + tongue * 3 + seed) * 0.08
      const high = tall * amount * lick * (1 - Math.abs(tongue) * 0.2)
      const base = x + tongue * size * 0.27 * amount
      const half = size * 0.26 * amount
      const bend = Math.sin(time * 2.6 + tongue * 2.3 + seed) * size * 0.16
      context.moveTo(base - half, y)
      context.bezierCurveTo(base - half * 1.4, y - high * 0.4, base + bend * 0.2 - half * 0.2, y - high * 0.6, base + bend, y - high)
      context.bezierCurveTo(base + bend * 0.5 + half * 0.7, y - high * 0.55, base + half * 1.5, y - high * 0.35, base + half, y)
      context.closePath()
    }
    context.fill()
  })
  const embers = size > 40 ? 12 : 4
  for (let index = 0; index < embers; index += 1) {
    const age = wrap(time * 0.32 + index * 0.137 + seed)
    const drift = Math.sin(index * 7.3 + seed) * size * age * 1.5 + Math.sin(time * 2 + index) * size * 0.1
    context.fillStyle = withAlpha('#ffb257', (1 - age) * 0.95)
    context.fillRect(x + drift, y - size * 0.6 - age * size * 4.2, 1 + size * 0.035 * (1 - age), 1 + size * 0.035 * (1 - age))
  }
  context.restore()
}

function drawBanner(context: Context, art: Art, [left, right, top, bottom, shift]: readonly [number, number, number, number, number], time: number, index: number, flare: number) {
  const steps = 14
  const px = art.scale
  const wind = 1 + flare * 0.7
  const edge = (u: number) => {
    const wave = Math.sin(time * 1.7 * (1 + flare * 0.2) - u * 4.4 + index * 0.8)
    return { offset: shift * u + (wave * 15 + Math.sin(time * 0.6 + index) * 12) * u * wind * ((bottom - top) / 380), light: Math.cos(time * 1.7 * (1 + flare * 0.2) - u * 4.4 + index * 0.8) }
  }
  const x = (value: number) => art.x(value / 1672)
  const y = (value: number) => art.y(value / 941)
  const high = bottom - top
  for (let step = 0; step < steps; step += 1) {
    const u = step / steps
    const v = (step + 1) / steps
    const a = edge(u)
    const b = edge(v)
    const glow = clamp(0.32 + a.light * 0.24 + u * 0.2)
    context.fillStyle = `rgb(${Math.round(34 + glow * 104)}, ${Math.round(9 + glow * 20)}, ${Math.round(15 + glow * 16)})`
    context.beginPath()
    context.moveTo(x(left + a.offset), y(top + u * high))
    context.lineTo(x(right + a.offset), y(top + u * high))
    if (step === steps - 1) {
      // Barra rasgada.
      const wide = right - left
      ;[1, 0.8, 0.62, 0.4, 0.2, 0].forEach((side, order) => context.lineTo(x(left + side * wide + b.offset), y(bottom + (order % 2 ? -high * 0.05 : high * 0.035))))
    } else {
      context.lineTo(x(right + b.offset), y(top + v * high) + 0.8)
      context.lineTo(x(left + b.offset), y(top + v * high) + 0.8)
    }
    context.fill()
  }
  // Emblema abstrato: um aro com três riscos.
  const { offset } = edge(0.36)
  const radius = (right - left) * 0.3 * px
  const cx = x((left + right) / 2 + offset)
  const cy = y(top + high * 0.36)
  context.strokeStyle = 'rgba(214,150,84,0.4)'
  context.lineWidth = Math.max(1, radius * 0.17)
  context.beginPath()
  context.ellipse(cx, cy, radius, radius * 1.12, 0, 0, TAU)
  for (let ray = 0; ray < 3; ray += 1) {
    const angle = (ray / 3) * TAU - Math.PI / 2
    context.moveTo(cx + Math.cos(angle) * radius * 0.2, cy + Math.sin(angle) * radius * 0.2)
    context.lineTo(cx + Math.cos(angle) * radius * 0.7, cy + Math.sin(angle) * radius * 0.75)
  }
  context.stroke()
}

/** Quedas d'água dos paredões e luzes da arquibancada. */
function drawFalls(context: Context, art: Art, time: number) {
  const falls: ReadonlyArray<readonly [number, number, number, number]> = [[818, 300, 40, 45], [732, 498, 26, 90], [950, 500, 26, 90], [1128, 440, 44, 160], [706, 510, 18, 80]]
  context.lineCap = 'round'
  falls.forEach(([x, y, wide, high], index) => {
    for (let streak = 0; streak < 9; streak += 1) {
      const fall = wrap(time * (0.42 + (streak % 3) * 0.12) + streak * 0.31 + index * 0.2)
      const px = art.x((x + ((streak * 0.37) % 1) * wide) / 1672)
      const from = art.y((y + fall * high) / 941)
      context.strokeStyle = `rgba(176,212,250,${0.42 * Math.sin(fall * Math.PI)})`
      context.lineWidth = 1.6 * art.scale
      context.beginPath()
      context.moveTo(px, from)
      context.lineTo(px, from + high * 0.2 * art.scale)
      context.stroke()
    }
  })
}

function drawStands(context: Context, art: Art, time: number, flare: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let index = 0; index < 84; index += 1) {
    const seed = Math.sin(index * 127.1) * 43758.5
    const place = seed - Math.floor(seed)
    const left = index % 2 === 0
    const spread = place * 520
    const x = left ? 215 + spread : 1457 - spread
    const y = 628 + ((index * 37) % 62) + Math.abs(spread - 260) * 0.02
    // Uma onda de luz corre pela arquibancada.
    const wave = Math.max(0, Math.sin(time * 1.5 - spread * 0.012)) ** 3
    const hop = (wave * 5 + flare * Math.max(0, Math.sin(time * 6 + index)) * 9) * art.scale
    const size = (1.7 + (index % 3) * 0.5) * art.scale
    context.fillStyle = withAlpha(index % 5 ? '#ffae55' : '#9fd0ff', clamp(0.16 + wave * 0.55 + flare * 0.4))
    context.fillRect(art.x(x / 1672), art.y(y / 941) - hop, size, size * 1.5)
  }
  context.restore()
}

function drawArcher(context: Context, x: number, y: number, size: number, facing: 1 | -1, draw: number, time: number) {
  const pull = smoothstep(draw)
  const aim = -0.55 * pull
  context.save()
  context.translate(x, y)
  context.scale(facing * size, size)
  const body = (offset: number) => {
    context.beginPath()
    capsule(context, -0.02 + offset, -0.5, 0.075, -0.14 + offset, -0.02, 0.03)
    capsule(context, 0.02 + offset, -0.5, 0.075, 0.15 + offset, -0.02, 0.03)
    capsule(context, offset, -0.5, 0.08, 0.02 + offset, -0.78, 0.09)
    capsule(context, 0.02 + offset, -0.94 + Math.sin(time) * 0.006, 0.07, -0.06 + offset, -0.98, 0.03)
    capsule(context, 0.02 + offset, -0.78, 0.045, 0.32 + offset, -0.78 + aim * 0.3, 0.028)
    capsule(context, offset, -0.78, 0.045, 0.02 - pull * 0.16 + offset, -0.72 - pull * 0.05, 0.035)
    context.fill()
  }
  context.fillStyle = '#ff9d55'
  body(-0.02)
  context.fillStyle = '#080c13'
  body(0)
  context.translate(0.32, -0.78 + aim * 0.3)
  context.rotate(aim * 0.8)
  context.strokeStyle = '#c08a4e'
  context.lineWidth = 0.032
  context.beginPath()
  context.arc(-0.3, 0, 0.42, -0.95, 0.95)
  context.stroke()
  context.strokeStyle = 'rgba(220,232,255,0.7)'
  context.lineWidth = 0.012
  context.beginPath()
  context.moveTo(-0.055, -0.34)
  context.lineTo(-0.055 - pull * 0.3, 0)
  context.lineTo(-0.055, 0.34)
  context.stroke()
  context.restore()
  if (pull > 0) drawGlow(context, x + facing * size * 0.45, y - size * (0.82 + pull * 0.2), size * 0.34 * pull, '#ff8b2a', 0.9)
}

function drawFireArrow(context: Context, viewport: LivingSceneViewport, x: number, y: number, facing: number, reach: number, t: number) {
  const place = (moment: number) => [x + facing * moment * viewport.width * 0.42 * reach, y - moment * viewport.height * 0.78 + moment * moment * viewport.height * 0.36] as const
  const fade = clamp((2.4 - t) * 2)
  const size = 13 * viewportScale(viewport)
  for (let step = 9; step >= 0; step -= 1) {
    const [px, py] = place(Math.max(0, t - step * 0.032))
    drawGlow(context, px, py, size * (1.5 - step * 0.11), step < 2 ? '#ffd27a' : '#ff6f1e', fade * (0.95 - step * 0.09))
  }
}

/* ── Céu e adereços ───────────────────────────────────────────────────────── */

function createCloudSprite(random: () => number) {
  const lobes = Array.from({ length: 26 }, (_, index) => {
    const u = index / 25
    return { x: (u - 0.5) * 300, y: (random() - 0.5) * 26 * Math.sin(u * Math.PI), r: 14 + Math.sin(u * Math.PI) * 24 * (0.6 + random() * 0.6) }
  })
  return createSprite(400, 120, (context) => {
    lobes.forEach(({ x, y, r }) => drawGlow(context, x, y - 9, r * 1.4, '#a9cbee', 0.2, false))
    lobes.forEach(({ x, y, r }) => drawGlow(context, x, y + 5, r * 1.6, '#101d2e', 0.52, false))
  }, 1)
}

function paintSkyLantern(context: Context) {
  const gradient = context.createLinearGradient(0, -18, 0, 16)
  gradient.addColorStop(0, '#c9471b')
  gradient.addColorStop(0.6, '#ff9d3f')
  gradient.addColorStop(1, '#fff0b8')
  context.fillStyle = gradient
  context.beginPath()
  context.moveTo(-9, 16)
  context.bezierCurveTo(-18, -4, -14, -18, 0, -18)
  context.bezierCurveTo(14, -18, 18, -4, 9, 16)
  context.closePath()
  context.fill()
  context.strokeStyle = 'rgba(110,30,10,0.45)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(-4, 16)
  context.quadraticCurveTo(-7, -6, -3, -18)
  context.moveTo(4, 16)
  context.quadraticCurveTo(7, -6, 3, -18)
  context.stroke()
}

function paintLantern(context: Context) {
  const gradient = context.createRadialGradient(0, 2, 2, 0, 0, 20)
  gradient.addColorStop(0, '#ffd98a')
  gradient.addColorStop(0.45, '#ef5a30')
  gradient.addColorStop(1, '#8e1420')
  context.fillStyle = gradient
  context.beginPath()
  context.ellipse(0, -2, 17, 15, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(80,10,14,0.5)'
  context.lineWidth = 1
  context.beginPath()
  ;[5, 11].forEach((radius) => context.ellipse(0, -2, radius, 15, 0, 0, TAU))
  context.stroke()
  context.fillStyle = '#d5a04a'
  context.fillRect(-7, -19, 14, 4)
  context.fillRect(-7, 11, 14, 3)
  context.strokeStyle = '#e2b04f'
  context.beginPath()
  ;[-3, 0, 3].forEach((x) => {
    context.moveTo(x, 14)
    context.lineTo(x, 26)
  })
  context.stroke()
}

function drawLanternRope(context: Context, { width, height }: LivingSceneViewport, from: number, to: number, scale: number, time: number, lantern: ReturnType<typeof createSprite>) {
  const place = (u: number) => [lerp(from, to, u) * width, (0.17 - 0.2 * u) * height + Math.sin(u * Math.PI) * (62 + Math.sin(time * 0.8) * 5) * scale] as const
  context.strokeStyle = '#1b1012'
  context.lineWidth = 2.4 * scale
  context.beginPath()
  for (let step = 0; step <= 16; step += 1) {
    const [x, y] = place(step / 16)
    if (step) context.lineTo(x, y)
    else context.moveTo(x, y)
  }
  context.stroke()
  for (let index = 0; index < 4; index += 1) {
    const [x, y] = place(0.14 + index * 0.21)
    const swing = Math.sin(time * 1.25 + index * 1.1) * 0.16
    context.save()
    context.translate(x, y)
    context.rotate(swing)
    drawGlow(context, 0, 26 * scale, 62 * scale, '#ff6a2c', 0.45 + Math.sin(time * 1.6 + index * 2) * 0.06)
    lantern(context, 0, 24 * scale, 1.25 * scale)
    context.restore()
  }
}

/** Um vigia atravessa a lua pendurado numa pipa. */
function drawKite(context: Context, x: number, y: number, size: number, time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 1.1) * 0.09 - 0.05)
  context.scale(size, size)
  context.fillStyle = '#7d1f28'
  context.beginPath()
  context.moveTo(-0.95, -0.02)
  context.quadraticCurveTo(-0.4, -0.3, 0.12, -0.42)
  context.quadraticCurveTo(0.5, -0.22, 0.95, 0.02)
  context.quadraticCurveTo(0.35, -0.02, 0, 0.16)
  context.quadraticCurveTo(-0.35, -0.04, -0.95, -0.02)
  context.fill()
  context.strokeStyle = '#18090d'
  context.lineWidth = 0.024
  context.beginPath()
  context.moveTo(0.12, -0.42)
  context.lineTo(0, 0.16)
  context.moveTo(-0.95, -0.02)
  context.quadraticCurveTo(0, -0.3, 0.95, 0.02)
  context.moveTo(-0.3, -0.08)
  context.lineTo(0.02, 0.24)
  context.lineTo(0.34, -0.08)
  context.stroke()
  const swing = Math.sin(time * 1.6) * 0.06
  context.fillStyle = '#0a0f18'
  context.beginPath()
  capsule(context, 0.02, 0.22, 0.02, 0.03, 0.36, 0.026)
  capsule(context, 0.03, 0.34, 0.05, -0.16 + swing, 0.46, 0.042)
  capsule(context, 0.1, 0.33, 0.045, 0.06, 0.3, 0.035)
  capsule(context, -0.16 + swing, 0.46, 0.042, -0.34 + swing * 2, 0.45, 0.028)
  capsule(context, -0.34 + swing * 2, 0.45, 0.028, -0.52 + swing * 3, 0.5, 0.018)
  capsule(context, -0.16 + swing, 0.47, 0.04, -0.33 + swing, 0.55, 0.026)
  context.fill()
  context.strokeStyle = '#e23b3f'
  context.lineWidth = 0.03
  context.beginPath()
  context.moveTo(0.03, 0.34)
  context.bezierCurveTo(-0.15, 0.26 + swing, -0.3, 0.38 - swing, -0.46, 0.28 + swing)
  context.stroke()
  context.restore()
}
