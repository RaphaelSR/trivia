import {
  POSES,
  blendPose,
  createFalling,
  createFireworks,
  createSprite,
  drawFigure,
  drawGlow,
  mapArt,
  runPose,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Patch = readonly [number, number, string]

/**
 * Cataventos pintados: [x, y] do eixo, comprimento da pá e as cores do céu em
 * volta de cada pá, que escondem a hélice parada para outra girar no lugar.
 */
const TURBINES: ReadonlyArray<{ hub: readonly [number, number]; blade: number; spin: number; light: string; dark: string; sky: readonly Patch[] }> = [
  {
    hub: [192, 202], blade: 128, spin: 0.62, light: '#c9b3a2', dark: '#7d6656',
    sky: [
      [4, -23, '#fcb57e'], [5, -34, '#f4ae7e'], [7, -45, '#e9a97e'], [9, -56, '#e8ab82'], [11, -67, '#f8c799'], [13, -78, '#facd9f'], [15, -89, '#fcd6a3'], [16, -100, '#e6aa7f'], [18, -111, '#d8a482'], [20, -122, '#d7a485'],
      [-50, -9, '#f6d3a0'], [-62, -12, '#fddda7'], [-75, -14, '#fcdca7'], [-87, -17, '#fcdda6'], [-99, -19, '#fde1ae'], [-111, -21, '#fae6ba'], [-123, -24, '#fce7c2'], [-135, -26, '#fce4b8'],
      [15, 27, '#fdce8d'], [20, 36, '#fccb8a'], [25, 45, '#fec988'], [30, 54, '#fec987'], [35, 62, '#fdc883'], [39, 71, '#fcc681'], [44, 80, '#fcc582'], [49, 89, '#fdc281'], [54, 97, '#fcbf7e'],
    ],
  },
  {
    hub: [1613, 220], blade: 118, spin: -0.78, light: '#d6a884', dark: '#6d5445',
    sky: [
      [8, -21, '#946850'], [12, -31, '#8f664c'], [16, -41, '#845f46'], [20, -51, '#815d47'], [23, -62, '#7d5c46'], [27, -72, '#7b5a45'], [31, -82, '#795a45'], [35, -92, '#7c5b46'], [39, -102, '#7b5d47'], [43, -112, '#785947'],
      [-55, 22, '#986a4b'], [-63, 25, '#9b6a4b'], [-71, 28, '#9f6d4b'], [-78, 31, '#a87350'], [-86, 35, '#a8734e'],
      [18, 21, '#8f664a'], [26, 32, '#9b6c4f'], [32, 40, '#9a6c4e'], [39, 48, '#996b4e'], [45, 56, '#966a4e'], [51, 64, '#94694f'], [58, 71, '#8f684d'],
    ],
  },
]

/** Trajetos de parkour em pontos da pintura; o número final é a altura do salto (0 = correndo). */
type Leg = readonly [number, number, number]
const ROUTES: ReadonlyArray<readonly Leg[]> = [
  [[-70, 512, 0], [372, 512, 0], [476, 706, 70], [560, 749, 0], [660, 776, 0], [770, 787, 0], [890, 779, 0], [1010, 750, 0], [1110, 712, 0], [1192, 668, 0], [1262, 672, 26], [1400, 712, 0], [1560, 752, 40], [1760, 800, 0]],
  [[1750, 492, 0], [1372, 468, 0], [1248, 512, 44], [1178, 668, 40], [1110, 712, 0], [1010, 750, 0], [890, 779, 0], [770, 787, 0], [660, 776, 0], [560, 749, 0], [470, 706, 0], [376, 716, 36], [216, 806, 0], [70, 812, 40], [-80, 812, 0]],
]

const CLOTHS = ['#b4482f', '#d98e3c', '#3f8f86', '#e3c48b', '#7d4d63', '#c96a3a', '#5d7a4a'] as const

const CLOTHES: readonly FigureStyle[] = [
  { skin: '#8f5b3c', hair: '#21150f', shirt: '#2f6f69', shorts: '#3b2c22', socks: '#3b2c22', shoes: '#1c1411', sleeve: 'short' },
  { skin: '#b0764e', hair: '#3a1f14', shirt: '#a4482b', shorts: '#2c2a2b', socks: '#2c2a2b', shoes: '#191312', sleeve: 'long' },
  { skin: '#6f4329', hair: '#17100d', shirt: '#c08a3e', shorts: '#33302b', socks: '#33302b', shoes: '#181210', sleeve: 'short' },
]

/** Fim de tarde nos telhados: parkour, tirolesa, cataventos, asa-delta e a tempestade ao fundo. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const leaves = createFalling({
      random,
      count: 46,
      speed: [0.03, 0.09],
      wind: 0.055,
      sway: 0.03,
      flip: true,
      size: [0.6, 1.7],
      draw(context, index) {
        context.fillStyle = ['#c9772f', '#8a9a45', '#e4b45c', '#a8502c'][index % 4]
        context.beginPath()
        context.moveTo(-7, 0)
        context.quadraticCurveTo(0, -6, 7, 0)
        context.quadraticCurveTo(0, 6, -7, 0)
        context.fill()
      },
    })
    const flares = createFireworks(random, ['#ffb14a', '#ff7a3c', '#59c3b4', '#ffe2a0'])
    const healers = TURBINES.map(({ sky }) => createSprite(330, 330, (context) => {
      sky.forEach(([x, y, color]) => {
        const radius = 19 - Math.hypot(x, y) * 0.05
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
        gradient.addColorStop(0, withAlpha(color, 1))
        gradient.addColorStop(0.55, withAlpha(color, 0.96))
        gradient.addColorStop(1, withAlpha(color, 0))
        context.fillStyle = gradient
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      })
    }))
    const routes = ROUTES.map(measureRoute)
    const runners = [0, 1, 2].map((index) => ({ route: index % 2, at: routes[index % 2].length * [0.42, 0.55, 0.02][index], speed: 205 + random() * 40, wait: index * 0.3, style: CLOTHES[index] }))
    const billows = Array.from({ length: 24 }, (_, index) => ({ u: random(), v: random(), size: 0.7 + random() * 0.9, phase: random() * TAU, dark: index % 3 === 0 }))
    const birds = Array.from({ length: 30 }, () => ({ x: (random() - 0.5) * 2, y: (random() - 0.5) * 2, z: random(), phase: random() * TAU }))
    const grass = Array.from({ length: 96 }, (_, index) => ({ x: (index + random()) / 96, tall: 0.45 + random() * 0.75, lean: (random() - 0.5) * 0.5, phase: random() * 0.9 }))
    const motes = Array.from({ length: 34 }, () => ({ x: random(), y: random(), z: 0.4 + random() * 0.6, phase: random() * TAU }))

    let time = 0
    let party = 0
    let gust = 0
    let nextGust = 5
    let glide = 0.12
    let nextGlide = 17
    let zip = -0.55
    let sputter = 0
    let flush = 0
    let nextFlare = 9
    let volley = 0
    let volleyWait = 0
    let current: LivingSceneViewport | null = null

    const startGlide = () => {
      glide = 0
      nextGlide = 17 + random() * 6
      emitAudioEvent?.({ cue: 'flyby', x: 0.2, intensity: 0.4 })
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta / 4)
        flush = Math.max(0, flush - delta / 5)
        sputter = Math.max(0, sputter - delta / 2.6)
        gust *= Math.exp(-0.7 * delta)
        leaves.update(delta)
        flares.update(delta)

        runners.forEach((runner) => {
          const route = routes[runner.route]
          if (runner.wait > 0) {
            runner.wait -= delta
            return
          }
          runner.at += runner.speed * (1 + party * 0.25) * delta
          if (runner.at > route.length) {
            runner.at = 0
            runner.route = 1 - runner.route
            runner.wait = 0.5 + random() * 2.5
          }
        })

        nextGust -= delta
        if (nextGust <= 0) {
          gust = 1
          leaves.gust()
          nextGust = 11 + random() * 6
        }
        if (glide < 1) glide += delta / 9
        nextGlide -= delta
        if (nextGlide <= 0) startGlide()
        zip += delta / 6
        if (zip > 1.6) zip = -0.25

        nextFlare -= delta
        volleyWait -= delta
        if (current && ((volley > 0 && volleyWait <= 0) || nextFlare <= 0)) {
          const art = mapArt(current)
          const x = [art.x(0.15), art.x(0.9), art.x(0.5), current.width * (0.2 + random() * 0.6)][Math.floor(random() * 4)]
          flares.launch(clamp(x, current.width * 0.08, current.width * 0.92), art.y(0.68), current.height * (0.12 + random() * 0.2), 130 + random() * 70)
          volley = Math.max(0, volley - 1)
          volleyWait = 0.38
          if (nextFlare <= 0) {
            nextFlare = 12 + random() * 7
            emitAudioEvent?.({ cue: 'flare', x: clamp(x / current.width), intensity: 0.4 })
          }
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          gust = Math.max(gust, 0.6)
          leaves.gust()
        }
        if (moment === 'wrong') sputter = 1
        if (moment === 'correct' || moment === 'game-end') {
          const big = moment === 'game-end'
          party = big ? 1.6 : 1
          flush = 1
          volley = big ? 16 : 6
          volleyWait = 0
          if (glide > 1) startGlide()
          emitAudioEvent?.({ cue: 'flare', x: 0.5, intensity: big ? 0.8 : 0.6 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const art = mapArt(viewport)
        const scale = viewportScale(viewport)
        const px = art.scale
        const wind = 1 + gust * 0.9

        drawSunlight(context, viewport, art, time)
        billows.forEach((puff) => {
          const u = wrap(puff.u + time * 0.012)
          const x = 1180 + u * 560 + Math.sin(time * 0.25 + puff.phase) * 26
          const y = 30 + puff.v * 290 - u * 60 + Math.cos(time * 0.31 + puff.phase) * 20
          drawGlow(context, art.x(x / 1672), art.y(y / 941), 130 * puff.size * px, puff.dark ? '#5d4433' : '#d39a66', 0.3 * Math.sin(u * Math.PI), false)
        })
        const charge = Math.max(0, Math.sin(time * 0.55)) ** 12 * (0.7 + Math.sin(time * 3) * 0.3)
        if (charge > 0.02) drawGlow(context, art.x(0.83 + Math.sin(time * 0.1) * 0.06), art.y(0.2), 200 * px, '#ffd9a0', charge * 0.4)

        TURBINES.forEach((turbine, index) => {
          const x = art.x(turbine.hub[0] / 1672)
          const y = art.y(turbine.hub[1] / 941)
          healers[index](context, x, y, px)
          drawRotor(context, x, y, turbine.blade * px, time * turbine.spin * 1.6 + index, turbine.light, turbine.dark)
        })
        ;[[486, 341, 20], [1172, 398, 14], [1241, 388, 15], [1299, 358, 18], [823, 566, 36], [1084, 572, 18]].forEach(([x, y, size], index) => {
          drawRotor(context, art.x(x / 1672), art.y(y / 941), size * px, time * (1.2 + index * 0.13) + index, '#d9b79a', '#8d6f58')
        })

        drawMist(context, art, viewport, time)
        drawFlock(context, viewport, birds, time, flush, scale)
        drawSignals(context, viewport, art, time, party)
        flares.draw(context)
        drawClothesline(context, art, time, wind)

        // Gente que mora aqui.
        const locals: ReadonlyArray<readonly [number, number, number]> = [[262, 516, 1], [204, 518, 1], [1466, 744, -1], [1322, 470, -1]]
        locals.forEach(([x, y, facing], index) => {
          const beat = time * 5.4 + index * 1.7
          const wave = Math.max(party > 0 ? smoothstep(party * 3) : 0, smoothstep(Math.sin(time * 0.35 + index * 1.6) * 3 - 1.9))
          const cheer: Pose = { ...POSES.cheer, armL: [2.65 + Math.sin(beat) * 0.3, 0.25], armR: [party > 0 ? -2.65 - Math.sin(beat) * 0.3 : -0.12, 0.1] }
          const hop = party > 0 ? Math.max(0, Math.sin(beat)) * 9 * px : 0
          drawFigure(context, art.x(x / 1672), art.y(y / 941) - hop, 82 * px, blendPose({ ...POSES.stand, lean: Math.sin(time * 0.9 + index) * 0.03 }, cheer, wave), CLOTHES[(index + 1) % 3], facing)
        })

        runners.forEach((runner) => {
          if (runner.wait <= 0) drawRunner(context, art, routes[runner.route], runner.at, runner.style, time)
        })

        drawDrone(context, viewport, art, time, sputter, scale)
        if (glide < 1) drawGlider(context, viewport, glide, time, scale)
        drawZipline(context, viewport, zip, time, scale)
        drawDustFront(context, viewport, gust)

        motes.forEach((mote) => {
          const x = wrap(mote.x + time * 0.014 * mote.z * wind) * width
          const y = wrap(mote.y - time * 0.009 * mote.z + Math.sin(time * 0.6 + mote.phase) * 0.02) * height
          drawGlow(context, x, y, 7 * mote.z * scale, '#ffd48a', 0.35 + Math.sin(time * 1.4 + mote.phase) * 0.25)
        })
        drawGrass(context, viewport, grass, time, wind, scale)
        leaves.draw(context, viewport)
      },
    }
  },
}

/* ── Céu ──────────────────────────────────────────────────────────────────── */

function drawSunlight(context: Context, { width, height }: LivingSceneViewport, art: Art, time: number) {
  const x = art.x(63 / 1672)
  const y = art.y(216 / 941)
  const reach = Math.hypot(width, height) + Math.max(0, -x)
  drawGlow(context, x, y, 330 * art.scale * (1 + Math.sin(time * 0.6) * 0.05), '#ffb054', 0.5)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, reach)
  gradient.addColorStop(0, 'rgba(255,196,110,0.26)')
  gradient.addColorStop(0.6, 'rgba(255,170,90,0.09)')
  gradient.addColorStop(1, 'rgba(255,160,80,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 7; ray += 1) {
    const angle = -0.25 + ray * 0.2 + Math.sin(time * 0.13 + ray * 1.8) * 0.07
    const half = 0.035 + Math.sin(time * 0.21 + ray * 2.4) * 0.014
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle - half) * reach, Math.sin(angle - half) * reach)
    context.lineTo(Math.cos(angle + half) * reach, Math.sin(angle + half) * reach)
  }
  context.fill()
  context.restore()
}

/** Fumaça colorida de sinalização, solta dos dois lados quando alguém acerta. */
function drawSignals(context: Context, { width, height }: LivingSceneViewport, art: Art, time: number, party: number) {
  if (party <= 0) return
  const strength = smoothstep(party * 2.2) * smoothstep((1.62 - party) * 12)
  ;['#3fb8a6', '#f07a32'].forEach((color, side) => {
    const x = clamp(art.x(side ? 0.86 : 0.16), width * 0.1, width * 0.9)
    for (let puff = 0; puff < 16; puff += 1) {
      const age = wrap(time * 0.42 + puff / 16)
      const drift = age * age * 190 + Math.sin(age * 7 + puff * 2.1) * 26 * age
      drawGlow(context, x + drift * art.scale, art.y(0.56) - age * height * 0.55, (26 + age * 120) * art.scale, color, 0.62 * Math.sin(age * Math.PI) * strength, false)
    }
  })
}

function drawRotor(context: Context, x: number, y: number, size: number, turn: number, light: string, dark: string) {
  context.save()
  context.translate(x, y)
  for (let blade = 0; blade < 3; blade += 1) {
    const angle = turn + (blade / 3) * TAU
    context.save()
    context.rotate(angle)
    // O sol está à esquerda: a pá clareia quando passa por ele.
    context.fillStyle = Math.cos(angle) > 0 ? light : shade(dark, 0.18)
    context.beginPath()
    context.moveTo(-size * 0.02, 0)
    context.quadraticCurveTo(-size * 0.1, -size * 0.2, -size * 0.07, -size * 0.36)
    context.quadraticCurveTo(-size * 0.02, -size * 0.8, size * 0.015, -size)
    context.quadraticCurveTo(size * 0.045, -size * 0.6, size * 0.03, 0)
    context.fill()
    context.fillStyle = dark
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(size * 0.01, -size * 0.5, size * 0.015, -size)
    context.quadraticCurveTo(size * 0.045, -size * 0.6, size * 0.03, 0)
    context.fill()
    context.restore()
  }
  context.fillStyle = dark
  context.beginPath()
  context.arc(0, 0, size * 0.07, 0, TAU)
  context.fill()
  context.fillStyle = light
  context.beginPath()
  context.arc(-size * 0.015, -size * 0.015, size * 0.038, 0, TAU)
  context.fill()
  context.restore()
}

function drawMist(context: Context, art: Art, { width }: LivingSceneViewport, time: number) {
  for (let bank = 0; bank < 6; bank += 1) {
    const x = (wrap(bank * 0.21 + time * (0.006 + (bank % 3) * 0.003), 1.5) - 0.25) * width
    context.save()
    context.translate(x, art.y((470 + (bank % 4) * 62) / 941))
    context.scale(1, 0.24)
    drawGlow(context, 0, 0, 330 * art.scale, '#f3c48f', 0.26, false)
    context.restore()
  }
}

type Bird = { x: number; y: number; z: number; phase: number }

/** Revoada que se dobra sobre si mesma; um acerto a faz abrir. */
function drawFlock(context: Context, { width, height }: LivingSceneViewport, birds: Bird[], time: number, flush: number, scale: number) {
  const trip = wrap(time * 0.034 + 0.12, 1.4) - 0.2
  const open = 1 + Math.sin(Math.min(1, flush) * Math.PI) * 1.5
  const cx = trip * width
  const cy = height * (0.24 + Math.sin(time * 0.23) * 0.09)
  context.strokeStyle = 'rgba(62,38,30,0.82)'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = 2.1 * scale
  context.beginPath()
  birds.forEach((bird) => {
    const twist = time * 0.5 + bird.z * 2.4
    const x = cx + (bird.x * Math.cos(twist * 0.6) * 170 + Math.sin(twist) * 60) * scale * open
    const y = cy + (bird.y * 58 + Math.sin(twist + bird.x * 2) * 34) * scale * open
    const size = (7 + bird.z * 9) * scale
    const beat = Math.sin(time * (7 + bird.z * 3) + bird.phase)
    const lift = beat * size * 0.75
    context.moveTo(x - size, y - lift)
    context.quadraticCurveTo(x - size * 0.4, y - lift * 0.5 - size * 0.25, x, y)
    context.quadraticCurveTo(x + size * 0.4, y - lift * 0.5 - size * 0.25, x + size, y - lift)
  })
  context.stroke()
}

/* ── Telhados ─────────────────────────────────────────────────────────────── */

function measureRoute(points: readonly Leg[]) {
  let total = 0
  const legs = points.slice(1).map((to, index) => {
    const from = points[index]
    const start = total
    const span = Math.hypot(to[0] - from[0], to[1] - from[1])
    total += span
    return { from, to, start, span }
  })
  return { legs, length: total }
}

function drawRunner(context: Context, art: Art, route: ReturnType<typeof measureRoute>, at: number, style: FigureStyle, time: number) {
  const index = Math.max(0, route.legs.findIndex((leg) => at < leg.start + leg.span))
  const { from, to, start, span } = route.legs[index]
  const t = clamp((at - start) / span)
  const jump = to[2]
  const facing = to[0] > from[0] ? 1 : -1
  const size = 88 * art.scale
  const run = runPose(at / 24, 0.95)
  let pose = run
  let turn = 0
  let x = lerp(from[0], to[0], t)
  let y = lerp(from[1], to[1], t)
  if (jump) {
    // Salta para a frente antes de cair: arco balístico, com mortal nos saltos altos.
    const arc = Math.sin(t * Math.PI)
    x = lerp(from[0], to[0], 1 - (1 - t) ** 1.35)
    y = lerp(from[1], to[1], t * t) - arc * jump
    pose = t < 0.8 ? blendPose(run, POSES.jump, t * 5) : blendPose(POSES.jump, run, (t - 0.8) * 5)
    if (jump > 60) turn = smoothstep((t - 0.12) / 0.72) * TAU
  } else {
    y += Math.sin(at / 24) * 1.5
  }
  const sx = art.x(x / 1672)
  const sy = art.y(y / 941)
  context.save()
  context.translate(sx, sy - size * 0.5)
  if (turn) context.rotate(turn * facing)
  drawFigure(context, 0, size * 0.5, size, pose, style, facing)
  // Lenço ao vento, preso no pescoço.
  context.strokeStyle = '#e2603a'
  context.lineWidth = size * 0.05
  context.lineCap = 'round'
  context.beginPath()
  const neckX = (Math.sin(pose.lean) * 0.32 - 0.02) * size * facing
  const neckY = (-0.29 + pose.hip) * size
  context.moveTo(neckX, neckY)
  context.bezierCurveTo(neckX - facing * size * 0.12, neckY - size * 0.05 + Math.sin(time * 9) * size * 0.03, neckX - facing * size * 0.2, neckY + Math.sin(time * 9 - 1) * size * 0.06, neckX - facing * size * 0.32, neckY - size * 0.02 + Math.sin(time * 9 - 2) * size * 0.07)
  context.stroke()
  context.restore()
}

/** Varal de panos entre os dois lados da cidade. */
function drawClothesline(context: Context, art: Art, time: number, wind: number) {
  const place = (u: number) => [art.x(lerp(186, 1238, u) / 1672), art.y((lerp(452, 506, u) + Math.sin(u * Math.PI) * (112 + Math.sin(time * 0.9) * 5)) / 941)] as const
  context.strokeStyle = 'rgba(52,36,26,0.9)'
  context.lineWidth = 2 * art.scale
  context.beginPath()
  for (let step = 0; step <= 28; step += 1) {
    const [x, y] = place(step / 28)
    if (step) context.lineTo(x, y)
    else context.moveTo(x, y)
  }
  context.stroke()
  for (let index = 0; index < 19; index += 1) {
    const u = 0.045 + index * 0.0505
    const [x, y] = place(u)
    const [nextX, nextY] = place(u + 0.032)
    const color = CLOTHS[(index * 3) % CLOTHS.length]
    const long = (index % 3 === 1 ? 62 : 44) * art.scale
    const swing = (Math.sin(time * 2.3 * Math.sqrt(wind) - index * 0.7) * 0.32 + 0.22) * wind
    const curl = Math.sin(time * 3.4 - index * 0.7 - 1) * 0.2 * wind
    const dx = Math.sin(swing) * long
    const dy = Math.cos(swing) * long
    context.fillStyle = shade(color, -0.12 + Math.sin(time * 2.3 - index * 0.7) * 0.1)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(nextX, nextY)
    context.quadraticCurveTo(nextX + dx * 0.3 - curl * long, nextY + dy * 0.6, nextX + dx, nextY + dy)
    context.quadraticCurveTo((x + nextX) / 2 + dx, (y + nextY) / 2 + dy * (1.08 + curl * 0.4), x + dx, y + dy)
    context.quadraticCurveTo(x + dx * 0.3 - curl * long, y + dy * 0.6, x, y)
    context.fill()
    context.fillStyle = 'rgba(255,214,150,0.22)'
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(lerp(x, nextX, 0.36), lerp(y, nextY, 0.36))
    context.lineTo(lerp(x, nextX, 0.3) + dx, lerp(y, nextY, 0.3) + dy)
    context.lineTo(x + dx, y + dy)
    context.quadraticCurveTo(x + dx * 0.3 - curl * long, y + dy * 0.6, x, y)
    context.fill()
  }
}

/* ── Voadores ─────────────────────────────────────────────────────────────── */

function drawDrone(context: Context, { width, height }: LivingSceneViewport, art: Art, time: number, sputter: number, scale: number) {
  const place = (moment: number) => [width * (0.5 + Math.sin(moment * 0.21) * 0.36), Math.min(height * 0.62, art.y(0.5)) + Math.sin(moment * 0.63) * height * 0.07] as const
  const fault = Math.sin(clamp(sputter) * Math.PI)
  const [x, baseY] = place(time)
  const [aheadX] = place(time + 0.1)
  const y = baseY + fault * height * 0.13
  const size = 62 * scale
  const tilt = clamp((aheadX - x) * 0.05, -0.22, 0.22) + fault * Math.sin(time * 11) * 0.3
  for (let puff = 0; puff < 6 && fault > 0.02; puff += 1) {
    const age = wrap(time * 0.9 + puff / 6)
    drawGlow(context, x + Math.sin(puff * 5) * 12 * scale, y - age * 90 * scale, (14 + age * 34) * scale, '#4c4038', fault * (1 - age) * 0.8, false)
  }
  context.save()
  context.translate(x, y)
  // Encomenda balançando embaixo.
  const swing = -tilt * 1.2 + Math.sin(time * 1.9) * 0.08
  context.save()
  context.rotate(swing)
  context.strokeStyle = '#3a2a20'
  context.lineWidth = 1.6 * scale
  context.beginPath()
  context.moveTo(-size * 0.1, size * 0.1)
  context.lineTo(0, size * 0.78)
  context.lineTo(size * 0.1, size * 0.1)
  context.stroke()
  context.fillStyle = '#a8713c'
  context.fillRect(-size * 0.25, size * 0.74, size * 0.5, size * 0.38)
  context.fillStyle = '#cf9656'
  context.fillRect(-size * 0.25, size * 0.74, size * 0.16, size * 0.38)
  context.fillStyle = '#3f8f86'
  context.fillRect(-size * 0.04, size * 0.74, size * 0.09, size * 0.38)
  context.restore()
  context.rotate(tilt)
  context.strokeStyle = '#2f2a28'
  context.lineCap = 'round'
  context.lineWidth = size * 0.07
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * size * 0.16, 0)
    context.lineTo(side * size * 0.66, -size * 0.13)
    context.lineTo(side * size * 0.66, -size * 0.24)
  })
  context.stroke()
  context.fillStyle = '#4a433d'
  context.beginPath()
  context.ellipse(0, 0, size * 0.3, size * 0.17, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#e08a3c'
  context.beginPath()
  context.ellipse(-size * 0.04, -size * 0.05, size * 0.22, size * 0.09, 0, 0, TAU)
  context.fill()
  ;[-1, 1].forEach((side) => {
    const blade = Math.abs(Math.sin(time * (fault > 0.1 && side > 0 ? 6 : 17) + side))
    context.fillStyle = 'rgba(70,52,42,0.28)'
    context.beginPath()
    context.ellipse(side * size * 0.66, -size * 0.27, size * 0.4, size * 0.05, 0, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(48,38,34,0.75)'
    context.fillRect(side * size * 0.66 - size * 0.38 * blade, -size * 0.285, size * 0.76 * blade, size * 0.03)
  })
  context.restore()
  drawGlow(context, x + size * 0.2, y + size * 0.03, size * 0.34, '#59e3cf', 0.7 + Math.sin(time * 2.4) * 0.2)
}

/** Asa-delta remendada, vista de baixo, cruzando a frente do cenário. */
function drawGlider(context: Context, { width, height }: LivingSceneViewport, progress: number, time: number, scale: number) {
  const size = 300 * scale
  const bank = Math.sin(progress * 7 + 0.6)
  const x = lerp(-size, width + size, progress)
  const y = height * (0.66 - progress * 0.36 + Math.sin(progress * 7) * 0.09)
  context.save()
  context.translate(x, y)
  context.rotate(-0.13 - Math.cos(progress * 7) * 0.2)
  context.scale(size, size * (0.86 + bank * 0.12))
  const flap = Math.sin(time * 4) * 0.012
  // Fitas da cauda.
  ;['#59c3b4', '#e8b55b', '#c4502f'].forEach((color, index) => {
    context.strokeStyle = color
    context.lineWidth = 0.018
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(-0.2, 0.02 + index * 0.015)
    for (let step = 1; step <= 8; step += 1) {
      const u = step / 8
      context.lineTo(-0.2 - u * 0.55, 0.02 + index * 0.02 + Math.sin(time * 7 - u * 6 + index) * 0.05 * u)
    }
    context.stroke()
  })
  const sail = (tipX: number, tipY: number, tones: readonly string[]) => {
    // Gomos do bico até a ponta da asa, um remendo de cada cor.
    tones.forEach((tone, index) => {
      const a = index / tones.length
      const b = (index + 1) / tones.length
      const front = (u: number) => [lerp(0.5, tipX, u), lerp(0, tipY, u)] as const
      const rear = (u: number) => [lerp(-0.2, tipX - 0.07, u) + Math.sin(u * Math.PI) * 0.07, lerp(0, tipY, u) + flap * Math.sin(u * 6)] as const
      const points = [front(a), front(b), rear(b), rear(a)]
      context.fillStyle = tone
      context.beginPath()
      points.forEach(([px, py], order) => (order ? context.lineTo(px, py) : context.moveTo(px, py)))
      context.closePath()
      context.fill()
      context.strokeStyle = 'rgba(60,32,20,0.4)'
      context.lineWidth = 0.005
      context.stroke()
    })
    context.strokeStyle = '#4b3022'
    context.lineWidth = 0.014
    context.beginPath()
    context.moveTo(0.5, 0)
    context.lineTo(tipX, tipY)
    context.stroke()
  }
  sail(-0.22, -0.46 - bank * 0.06, ['#a5472c', '#b9793a', '#8a3b2b', '#2f756e'])
  sail(-0.42, 0.36 - bank * 0.08, ['#d9683c', '#e9b564', '#d9683c', '#4aa598'])
  context.strokeStyle = '#3b271c'
  context.lineWidth = 0.013
  context.beginPath()
  context.moveTo(0.5, 0)
  context.lineTo(-0.22, 0)
  context.moveTo(0.1, 0)
  context.lineTo(0.16, 0.22)
  context.lineTo(0.02, 0)
  context.stroke()
  context.restore()

  context.save()
  context.translate(x, y)
  context.rotate(-0.13 - Math.cos(progress * 7) * 0.2)
  const pilot: Pose = { lean: 1.42, hip: 0, armL: [1.15, 0.75], armR: [1.0, 0.7], legL: [-1.38 + Math.sin(time * 1.4) * 0.05, -0.16], legR: [-1.3 + Math.sin(time * 1.4 + 1) * 0.05, -0.2] }
  drawFigure(context, -size * 0.03, size * 0.47, size * 0.52, pilot, { ...CLOTHES[0], shirt: '#8d3f2a', sleeve: 'long' }, 1)
  context.restore()
}

/** Cabo em primeiro plano, que cede sob o peso de quem desce. */
function drawZipline(context: Context, { width, height }: LivingSceneViewport, progress: number, time: number, scale: number) {
  const riding = progress > -0.12 && progress < 1.12
  const sag = 26 * scale
  const load = riding ? 46 * scale : 0
  const cable = (u: number) => {
    const reach = u < progress ? u / Math.max(0.05, progress) : (1 - u) / Math.max(0.05, 1 - progress)
    return lerp(height * 0.2, height * 0.6, u) + Math.sin(clamp(u) * Math.PI) * sag + load * Math.sin(clamp(progress) * Math.PI) * clamp(reach)
  }
  context.strokeStyle = '#2b1d15'
  context.lineWidth = 3.4 * scale
  context.lineJoin = 'round'
  context.beginPath()
  for (let step = -1; step <= 33; step += 1) {
    const y = cable(step / 32) + Math.sin(time * 3 + step * 0.6) * 1.2
    if (step < 0) context.moveTo(-width / 32, y)
    else context.lineTo((step / 32) * width, y)
  }
  context.stroke()
  context.strokeStyle = 'rgba(255,190,120,0.5)'
  context.lineWidth = 1 * scale
  context.stroke()
  if (!riding) return

  const x = progress * width
  const y = cable(progress)
  const size = 172 * scale
  const swing = Math.sin(time * 2.2) * 0.12 - 0.1
  context.save()
  context.translate(x, y)
  context.fillStyle = '#5a4636'
  context.fillRect(-13 * scale, -7 * scale, 26 * scale, 11 * scale)
  context.rotate(swing)
  context.strokeStyle = '#2b1d15'
  context.lineWidth = 3 * scale
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, 20 * scale)
  context.moveTo(-15 * scale, 20 * scale)
  context.lineTo(15 * scale, 20 * scale)
  context.stroke()
  const hang: Pose = { lean: -0.12, hip: 0, armL: [2.78, 0.35], armR: [2.95, 0.2], legL: [0.75 + Math.sin(time * 2.2) * 0.2, -0.75], legR: [0.25 + Math.sin(time * 2.2 + 0.6) * 0.2, -0.95] }
  const satchel = () => {
    context.fillStyle = '#54402d'
    context.beginPath()
    context.ellipse(-size * 0.09, size * 0.5, size * 0.09, size * 0.13, 0.1, 0, TAU)
    context.fill()
    context.fillStyle = '#7b5c3b'
    context.fillRect(-size * 0.17, size * 0.44, size * 0.12, size * 0.03)
  }
  satchel()
  drawFigure(context, -size * 0.03, size * 1.12, size, hang, CLOTHES[2], 1)
  context.restore()
}

/* ── Primeiro plano ───────────────────────────────────────────────────────── */

/** Lufada de poeira que atravessa a tela junto com o vento. */
function drawDustFront(context: Context, { width, height }: LivingSceneViewport, gust: number) {
  if (gust < 0.03) return
  const travel = 1 - gust
  for (let roll = 0; roll < 8; roll += 1) {
    const x = (travel * 1.9 - 0.45 - (roll % 4) * 0.13) * width
    context.save()
    context.translate(x, height * (0.56 + (roll % 3) * 0.16))
    context.scale(1.9, 0.62)
    drawGlow(context, 0, 0, height * 0.32, roll % 2 ? '#d9a067' : '#b87c4a', 0.34 * Math.sin(clamp(gust) * Math.PI), false)
    context.restore()
  }
}

type Blade = { x: number; tall: number; lean: number; phase: number }

function drawGrass(context: Context, { width, height }: LivingSceneViewport, grass: Blade[], time: number, wind: number, scale: number) {
  context.lineCap = 'round'
  ;['#17200f', '#2b3716', '#6d6a2a'].forEach((color, tone) => {
    context.fillStyle = color
    context.beginPath()
    grass.forEach((blade, index) => {
      if (index % 3 !== tone) return
      const x = blade.x * width
      // Mais alto nas pontas da tela, para emoldurar.
      const frame = 0.62 + Math.abs(blade.x - 0.5) * 1.1
      const tall = 118 * blade.tall * frame * scale
      const sway = (blade.lean + Math.sin(time * 1.7 * Math.sqrt(wind) - blade.x * 9 + blade.phase) * 0.2 * wind + 0.12 * wind) * tall
      const half = 4.2 * scale
      const base = height + 6
      context.moveTo(x - half, base)
      context.quadraticCurveTo(x - half * 0.4, base - tall * 0.6, x + sway, base - tall)
      context.quadraticCurveTo(x + half * 1.4 + sway * 0.2, base - tall * 0.5, x + half, base)
    })
    context.fill()
  })
  grass.forEach((blade, index) => {
    if (index % 8) return
    const tall = 128 * blade.tall * (0.62 + Math.abs(blade.x - 0.5) * 1.1) * scale
    const sway = (blade.lean + Math.sin(time * 1.7 * Math.sqrt(wind) - blade.x * 9 + blade.phase) * 0.2 * wind + 0.12 * wind) * tall
    const x = blade.x * width + sway
    const y = height - tall
    context.strokeStyle = '#2b3716'
    context.lineWidth = 2 * scale
    context.beginPath()
    context.moveTo(blade.x * width, height)
    context.quadraticCurveTo(blade.x * width, y + tall * 0.4, x, y)
    context.stroke()
    context.fillStyle = index % 16 ? '#a63f63' : '#c98432'
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * TAU + blade.phase
      context.beginPath()
      context.ellipse(x + Math.cos(angle) * 4 * scale, y + Math.sin(angle) * 3 * scale, 3.4 * scale, 2.6 * scale, angle, 0, TAU)
      context.fill()
    }
    context.fillStyle = '#ffe3a0'
    context.beginPath()
    context.arc(x, y, 1.9 * scale, 0, TAU)
    context.fill()
  })
}
