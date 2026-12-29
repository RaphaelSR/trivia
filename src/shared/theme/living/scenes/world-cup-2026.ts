import {
  POSES,
  blendPose,
  createClouds,
  createCrowd,
  createFalling,
  createFireworks,
  createFlag,
  createLayer,
  drawGlow,
  fillGradient,
  runPose,
  shade,
  walkPose,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { drawActor, drawBall, festiveScale, follow, paintArgentina, paintPitch, paintStripes } from './festive-figures'
import { TAU, clamp, lerp } from './scene-utils'

type Context = CanvasRenderingContext2D
type Name = 's10' | 's9' | 'keeper' | 'a5' | 'a2' | 'a10' | 'referee'
type Player = { ground: number; track: ReadonlyArray<readonly [number, number]>; style: FigureStyle }
/** Trecho da bola: no pé de alguém, ou voando até o próximo. Alturas em estaturas. */
type Leg = { until: number; from: Name; to?: Name; heights?: [number, number]; arc?: number }

const SPAIN_RED = '#c8202f'
const SPAIN_GOLD = '#ffc400'
const SKY = '#74acdf'
const FIELD = 0.67
const LOOP = 13

const SPAIN = { shirt: SPAIN_RED, shorts: '#1c2f5c', socks: '#1c2f5c', numberColor: SPAIN_GOLD }
const ARGENTINA = { shirt: SKY, shorts: '#17191f', socks: '#ffffff', numberColor: '#14171d' }
const PLAYERS: Record<Name, Player> = {
  referee: { ground: 0.745, track: [[0, 0.52], [3.5, 0.62], [6, 0.68], [9.5, 0.46], [13, 0.52]], style: { skin: '#c98f62', shirt: '#23262e', shorts: '#23262e', socks: '#23262e' } },
  a2: { ground: 0.79, track: [[0, 0.88], [3.8, 0.92], [5.2, 0.9], [6.5, 0.88], [9, 0.8], [13, 0.88]], style: { ...ARGENTINA, skin: '#e9bd94', hair: '#4a2c1a', number: '2' } },
  s9: { ground: 0.81, track: [[0, 0.72], [2.5, 0.7], [5.1, 0.835], [6.5, 0.83], [9, 0.7], [13, 0.72]], style: { ...SPAIN, skin: '#6f4326', number: '9' } },
  a10: { ground: 0.86, track: [[0, 0.3], [2.6, 0.26], [5.6, 0.62], [6.4, 0.62], [8.6, 0.38], [9.4, 0.37], [10.6, 0.36], [13, 0.3]], style: { ...ARGENTINA, skin: '#d9a273', hair: '#20150f', number: '10' } },
  keeper: { ground: 0.88, track: [[0, 0.06], [9, 0.06], [10.1, 0.085], [13, 0.06]], style: { skin: '#e9bd94', hair: '#6b4526', shirt: '#36b37e', shorts: '#1f7f58', socks: '#36b37e', sleeve: 'long', number: '1' } },
  a5: { ground: 0.9, track: [[0, 0.66], [2, 0.53], [3.3, 0.49], [4.2, 0.47], [6, 0.52], [10, 0.58], [13, 0.66]], style: { ...ARGENTINA, skin: '#a86d43', hair: '#16100d', number: '5' } },
  s10: { ground: 0.94, track: [[0, 0.15], [2.3, 0.4], [3, 0.42], [4, 0.58], [4.8, 0.6], [7, 0.57], [9.7, 0.47], [11.7, 0.18], [13, 0.15]], style: { ...SPAIN, skin: '#d9a273', hair: '#3a2417', number: '10' } },
}
const ORDER: Name[] = ['referee', 'a2', 's9', 'a10', 'keeper', 'a5', 's10']
const FEET = 0.062
const LEGS: Leg[] = [
  { until: 3.05, from: 's10' },
  { until: 3.75, from: 's10', to: 's10', heights: [FEET, FEET], arc: 0.55 },
  { until: 4.25, from: 's10' },
  { until: 5.25, from: 's10', to: 'a2', heights: [0.3, 1.26], arc: 0.55 },
  { until: 6.3, from: 'a2', to: 'a10', heights: [1.26, 0.3], arc: 0.35 },
  { until: 8.55, from: 'a10' },
  { until: 9.4, from: 'a10', to: 'a10', heights: [FEET, 1.02], arc: 0.62 },
  { until: 10.1, from: 'a10', to: 'keeper', heights: [1.02, 0.74], arc: 0.1 },
  { until: 11.5, from: 'keeper', to: 'keeper', heights: [0.7, 0.7], arc: 0 },
  { until: 12.4, from: 'keeper', to: 's10', heights: [0.4, FEET], arc: 0.3 },
  { until: LOOP, from: 's10' },
]
const BICYCLE = 9.4

const READY: Pose = { lean: 0.14, hip: 0, armL: [0.6, 0.8], armR: [-0.5, 0.9], legL: [0.32, -0.4], legR: [-0.26, -0.3] }
const LEAP: Pose = { lean: 0.12, hip: 0, armL: [1.5, 0.7], armR: [-1.2, 0.5], legL: [0.3, -0.9], legR: [-0.35, -0.8] }
const TACKLE: Pose = { lean: -0.55, hip: 0, armL: [1.2, 0.4], armR: [-1.4, 0.2], legL: [1.35, 0.05], legR: [0.9, -1.6] }
const CATCH: Pose = { lean: 0.08, hip: 0, armL: [1.35, 0.5], armR: [1.15, 0.6], legL: [0.24, -0.2], legR: [-0.2, -0.15] }

/** Final ao entardecer: torcida dividida, bandeirões e uma jogada inteira com chapéu, duelo no alto e bicicleta. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const spanish = createCrowd({ random, colors: [SPAIN_RED, SPAIN_RED, SPAIN_GOLD, '#e23b45', '#a5152a'], size: 10, rows: 6 })
    const argentine = createCrowd({ random, colors: [SKY, '#ffffff', '#9fcdf0', '#ffffff', '#4c8fce'], size: 10, rows: 6 })
    const clouds = createClouds(random, '#fff3df', 5, 'rgba(226,140,90,0.2)')
    const backdrop = createLayer(paintBackdrop, 30)
    const stands = createLayer(paintStands, 30)
    const pitch = createLayer(paintField)
    const paintSpain = (context: Context, width: number, height: number) => paintStripes(context, width, height, [['#aa151b', 1], ['#f1bf00', 2], ['#aa151b', 1]])
    const flagSpain = createFlag(150, 100, (context) => paintSpain(context, 150, 100))
    const flagArgentina = createFlag(150, 94, (context) => paintArgentina(context, 150, 94))
    const fireworks = createFireworks(random, [SPAIN_RED, SPAIN_GOLD, '#ffffff', '#4c9be0'])
    const paper = createFalling({
      random,
      count: 120,
      flip: true,
      speed: [0.05, 0.13],
      wind: 0.01,
      draw(context, index) {
        context.fillStyle = [SPAIN_RED, SKY, SPAIN_GOLD, '#ffffff'][index % 4]
        context.fillRect(-6, -3.5, 12, 7)
      },
    })
    const waving = Array.from({ length: 6 }, (_, index) => ({
      x: 0.25 + ((index + 0.3 + random() * 0.4) / 6) * 0.5,
      low: index % 2 === 0,
      phase: random() * TAU,
    }))
    const smoke = Array.from({ length: 12 }, (_, index) => ({ side: index % 2, age: random() * 5, drift: random() - 0.5 }))

    let time = 0
    let play = 0.4
    let party = 0
    let booking = 0
    let jets = -3
    let rocketIn = 3
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        play = (play + delta * 1.2) % LOOP
        party *= Math.exp(-0.36 * delta)
        booking = Math.max(0, booking - delta)
        jets += delta
        if (jets > 17) {
          jets = 0
          emitAudioEvent?.({ cue: 'flyby', x: 0.2, intensity: 0.25 })
        }
        rocketIn -= delta * (1 + party * 10)
        if (rocketIn <= 0 && current) {
          rocketIn = 3.4
          if (party > 0.12) fireworks.launch((0.08 + random() * 0.84) * current.width, current.height * 0.4, current.height * (0.09 + random() * 0.15), 150 + random() * 90)
        }
        smoke.forEach((puff) => {
          puff.age = (puff.age + delta) % 5
        })
        fireworks.update(delta)
        paper.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') paper.gust()
        if (moment === 'wrong') booking = 2.8
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.8
          rocketIn = 0
          paper.gust()
          if (jets > 7) jets = 0
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = festiveScale(viewport)
        const sway = Math.sin(time * 0.1) * 9
        const energy = clamp(0.42 + party * 0.75, 0, 1.3)

        backdrop.draw(context, viewport, sway * 0.4)
        drawSunRays(context, width * 0.5, height * 0.3, Math.max(width, height) * 0.8, time)
        clouds.draw(context, viewport, time, height * 0.03, height * 0.2, 0.9, scale)
        drawJets(context, viewport, jets, scale)
        drawGlow(context, width * 0.5, height * 0.3, 300 * scale, '#ffc766', 0.7)
        fireworks.draw(context)
        stands.draw(context, viewport, sway)

        // Bandeirões estendidos sobre a arquibancada de cima.
        const cloth = Math.min(width * 0.27, height * 0.56) / 150
        const roll = Math.sin(time * 0.7) * 6
        flagSpain(context, width * 0.22 - cloth * 75 + sway, height * 0.255 + roll, cloth, time * 0.45, 0.62)
        flagArgentina(context, width * 0.78 - cloth * 75 + sway, height * 0.255 - roll, cloth, time * 0.45 + 2, 0.62)

        const seats = height * 0.00142
        ;([[spanish, 0], [argentine, 0.5]] as const).forEach(([crowd, half]) => {
          context.save()
          context.beginPath()
          context.rect(width * half, 0, width / 2, height)
          context.clip()
          crowd.draw(context, width * half, height * 0.435, width / 2, time + half * 3, energy, seats)
          context.restore()
        })
        drawTunnel(context, width * 0.5, height * 0.44, height * 0.232, scale)

        smoke.forEach((puff) => {
          const progress = puff.age / 5
          const x = width * (puff.side ? 0.92 : 0.08) + puff.drift * 200 * progress * scale
          drawGlow(context, x, height * (0.6 - progress * 0.42), (34 + progress * 110) * scale, puff.side ? '#8cc4f2' : '#f2505a', (0.34 + party * 0.25) * Math.sin(progress * Math.PI), false)
        })
        waving.forEach((flag, index) => {
          const spain = flag.x < 0.5
          const size = scale * (flag.low ? 0.86 : 0.7)
          context.save()
          context.translate(flag.x * width, height * (flag.low ? 0.63 : 0.545) - Math.max(0, Math.sin(time * 3.2 + flag.phase)) * 11 * energy * scale)
          context.rotate(Math.sin(time * 1.8 + flag.phase) * (0.16 + party * 0.1))
          context.fillStyle = '#f0e4c8'
          context.fillRect(-2, -128 * size, 4 * scale, 150 * size)
          ;(spain ? flagSpain : flagArgentina)(context, 1, -126 * size, size, time + index, 1.1)
          context.restore()
        })

        pitch.draw(context, viewport)

        // Dois bandeirões na beira do campo, um de cada lado.
        const pole = Math.min(1.5 * scale, (width * 0.3) / 150)
        ;[1, -1].forEach((side) => {
          context.save()
          context.translate(side > 0 ? width * 0.012 : width * 0.988, height * 0.71)
          context.scale(side, 1)
          context.rotate(0.05 + Math.sin(time * 1.2 + side) * (0.05 + party * 0.05))
          context.fillStyle = '#8b6a45'
          context.fillRect(-3 * scale, -height * 0.325, 6 * scale, height * 0.325)
          ;(side > 0 ? flagSpain : flagArgentina)(context, 2, -height * 0.32, pole, time + side, 1.15)
          context.restore()
        })
        drawMatch(context, viewport, play, time, party, booking)

        paper.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.72, [[0, '#5fa9e2'], [0.24, '#a9d6f0'], [0.42, '#ffe7b3'], [0.6, '#ffc36b'], [1, '#f49a52']])
}

function paintStands(context: Context, { width, height }: LivingSceneViewport) {
  const curve = (x: number) => ((x / width - 0.5) * 2) ** 2
  const band = (top: number, bottom: number, bowTop: number, bowBottom: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    for (let x = -30; x <= width + 50; x += 20) context.lineTo(x, height * (top - curve(x) * bowTop))
    for (let x = width + 50; x >= -30; x -= 20) context.lineTo(x, height * (bottom - curve(x) * bowBottom))
    context.fill()
  }
  band(0.285, 0.72, 0.095, 0, '#6b5a68')
  const unit = Math.max(0.7, height / 760)
  const sides = [[SPAIN_RED, SPAIN_GOLD, '#e23b45', '#a5152a'], [SKY, '#ffffff', '#cfe6f7', '#4c8fce']]
  for (let row = 0; row < 12; row += 1) {
    for (let x = -30, seat = row * 13; x < width + 30; x += 8.4 * unit, seat += 1) {
      const pick = Math.abs((Math.sin(seat * 12.99 + row * 7.7) * 43758.5) % 1)
      if (pick < 0.14) continue
      const y = height * (0.298 + row * 0.0118 - curve(x) * (0.092 - row * 0.0068))
      context.fillStyle = shade(sides[x < width / 2 ? 0 : 1][Math.floor(pick * 97) % 4], -0.34 + row * 0.022)
      context.beginPath()
      context.roundRect(x, y, 6 * unit, 9 * unit, 3 * unit)
      context.fill()
      context.fillStyle = shade(['#e8bd94', '#c08a5c', '#6f4326'][seat % 3], -0.12)
      context.beginPath()
      context.arc(x + 3.2 * unit, y - 1.6 * unit, 2.9 * unit, 0, TAU)
      context.fill()
    }
  }
  band(0.434, 0.458, 0.012, 0.012, '#f7efe4')
  band(0.452, 0.462, 0.012, 0.012, '#b59f98')
  // Cobertura branca nas duas pontas, com a borda dourada pelo sol.
  ;[-1, 1].forEach((side) => {
    const edge = side < 0 ? -30 : width + 30
    const tip = width * (0.5 + side * 0.17)
    const roof = context.createLinearGradient(edge, 0, tip, 0)
    roof.addColorStop(0, '#dfe7ef')
    roof.addColorStop(1, '#fff7e6')
    context.fillStyle = roof
    context.beginPath()
    context.moveTo(edge, height * 0.07)
    context.quadraticCurveTo(width * (0.5 + side * 0.36), height * 0.12, tip, height * 0.232)
    context.quadraticCurveTo(width * (0.5 + side * 0.36), height * 0.175, edge, height * 0.158)
    context.fill()
    context.strokeStyle = '#ffcf7a'
    context.lineWidth = 3 * unit
    context.beginPath()
    context.moveTo(tip, height * 0.232)
    context.quadraticCurveTo(width * (0.5 + side * 0.36), height * 0.175, edge, height * 0.158)
    context.stroke()
    context.strokeStyle = 'rgba(100,120,150,0.4)'
    context.lineWidth = 1.6
    for (let rib = 1; rib < 7; rib += 1) {
      const u = rib / 7
      const x = lerp(tip, edge, u)
      context.beginPath()
      context.moveTo(x, height * (0.232 - 0.112 * u ** 0.6 - 0.05 * u))
      context.lineTo(x + side * 8, height * (0.232 - 0.09 * u ** 0.62))
      context.stroke()
    }
  })
}

function paintField(context: Context, { width, height }: LivingSceneViewport) {
  paintPitch(context, width, height * FIELD, height, '#63b84f', '#4c9a44')
  fillGradient(context, 0, height * FIELD, width, height * 0.12, [[0, 'rgba(255,214,120,0.55)'], [1, 'rgba(255,214,120,0)']])
  context.strokeStyle = 'rgba(255,255,255,0.8)'
  context.lineWidth = Math.max(2, height * 0.005)
  context.beginPath()
  context.moveTo(0, height * 0.715)
  context.lineTo(width, height * 0.715)
  context.moveTo(width / 2, height * 0.715)
  context.lineTo(width / 2, height)
  context.stroke()
  context.beginPath()
  context.ellipse(width / 2, height * 0.88, Math.max(150, width * 0.19), height * 0.085, 0, 0, TAU)
  context.stroke()
  // Placas da lateral nas cores das duas torcidas.
  const top = height * (FIELD - 0.02)
  const tall = height * 0.034
  const step = tall * 2.4
  for (let x = 0, index = 0; x < width; x += step, index += 1) {
    context.fillStyle = x + step / 2 < width / 2 ? [SPAIN_RED, SPAIN_GOLD][index % 2] : ['#ffffff', SKY][index % 2]
    context.fillRect(x, top, step + 1, tall)
  }
  context.fillStyle = 'rgba(60,40,40,0.25)'
  context.fillRect(0, top + tall - 3, width, 3)
}

/** Escada com o túnel de acesso, que separa as duas torcidas. */
function drawTunnel(context: Context, x: number, top: number, tall: number, scale: number) {
  const half = 22 * scale
  fillGradient(context, x - half, top, half * 2, tall, [[0, '#e9dccb'], [1, '#b7a596']])
  context.fillStyle = 'rgba(90,70,70,0.25)'
  for (let step = 1; step < 15; step += 1) context.fillRect(x - half, top + (step / 15) * tall, half * 2, 2)
  context.fillStyle = '#3b3340'
  context.beginPath()
  context.roundRect(x - half * 0.8, top + tall * 0.62, half * 1.6, tall * 0.4, [half * 0.7, half * 0.7, 0, 0])
  context.fill()
  context.fillStyle = '#fff6e4'
  ;[-1, 1].forEach((side) => context.fillRect(x + side * half - 2, top, 4, tall))
}

function drawSunRays(context: Context, x: number, y: number, radius: number, time: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, 'rgba(255,226,150,0.5)')
  gradient.addColorStop(1, 'rgba(255,238,180,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 18; ray += 1) {
    const angle = (ray / 18) * TAU + time * 0.02
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    context.lineTo(x + Math.cos(angle + 0.15) * radius, y + Math.sin(angle + 0.15) * radius)
  }
  context.fill()
}

/** Duas esquadrilhas cruzam o céu com fumaça nas cores de cada seleção. */
function drawJets(context: Context, { width, height }: LivingSceneViewport, age: number, scale: number) {
  if (age < 0 || age > 10) return
  ;[
    { side: 1, y: 0.075, colors: ['#d7263d', '#ffc400', '#d7263d'], delay: 0 },
    { side: -1, y: 0.15, colors: [SKY, '#ffffff', SKY], delay: 0.8 },
  ].forEach(({ side, y, colors, delay }) => {
    const travel = (age - delay) * 0.3
    if (travel <= 0) return
    const headX = side > 0 ? (travel - 0.05) * width : (1.05 - travel) * width
    const fade = clamp((10 - age) / 4)
    colors.forEach((color, lane) => {
      const laneX = headX - side * Math.abs(lane - 1) * 34 * scale
      const laneY = height * y + (lane - 1) * 17 * scale
      const reach = Math.min(travel * width, width * 1.4)
      const trail = context.createLinearGradient(laneX, 0, laneX - side * reach, 0)
      trail.addColorStop(0, withAlpha(color, 0.95 * fade))
      trail.addColorStop(1, withAlpha(color, 0.15 * fade))
      context.fillStyle = trail
      context.beginPath()
      context.moveTo(laneX, laneY)
      for (let step = 0; step <= 12; step += 1) context.lineTo(laneX - side * (step / 12) * reach, laneY - (3 + step * 0.65) * scale + Math.sin(step * 1.3 + age) * 2)
      for (let step = 12; step >= 0; step -= 1) context.lineTo(laneX - side * (step / 12) * reach, laneY + (3 + step * 0.65) * scale + Math.sin(step * 1.3 + age) * 2)
      context.fill()
      context.save()
      context.translate(laneX, laneY)
      context.scale(side * scale, scale)
      context.fillStyle = '#42506a'
      context.beginPath()
      context.moveTo(30, 0)
      context.quadraticCurveTo(14, -5, -4, -4)
      context.lineTo(-10, -13)
      context.lineTo(-14, -3)
      context.lineTo(-14, 4)
      context.quadraticCurveTo(14, 5, 30, 0)
      context.fill()
      context.fillStyle = '#6d7d9a'
      context.beginPath()
      context.moveTo(12, 1)
      context.lineTo(-9, 13)
      context.lineTo(-3, 1)
      context.fill()
      context.restore()
    })
  })
}

function drawMatch(context: Context, viewport: LivingSceneViewport, play: number, time: number, party: number, booking: number) {
  const { width, height } = viewport
  const size = 208 * festiveScale(viewport) * (width < height ? 0.86 : 1)
  const radius = size * FEET
  const place = (name: Name, moment: number) => follow(PLAYERS[name].track, moment) * width
  const speedOf = (name: Name, moment: number) => (place(name, moment + 0.05) - place(name, moment - 0.05)) * 10
  /** Quanto falta (negativo) ou passou desde o instante, dentro de uma janela. */
  const around = (moment: number, before: number, after: number) => (
    play < moment - before || play > moment + after ? 0 : play < moment ? (play - moment + before) / before : 1 - (play - moment) / after
  )

  const index = LEGS.findIndex((leg) => play < leg.until)
  const leg = LEGS[index]
  const start = index ? LEGS[index - 1].until : 0
  const facingOf = (name: Name) => (name === 'a10' || name === 'a2' || name === 'a5' ? -1 : 1)
  const reach = (height01: number) => (height01 > 1.1 ? 0.07 : height01 > 0.9 ? 0.02 : 0.24) * size
  let ballX: number
  let ballY: number
  if (leg.to && leg.heights) {
    const progress = clamp((play - start) / (leg.until - start))
    const fromX = place(leg.from, start) + facingOf(leg.from) * reach(leg.heights[0])
    const toX = place(leg.to, leg.until) + facingOf(leg.to) * reach(leg.heights[1])
    const fromY = PLAYERS[leg.from].ground * height - leg.heights[0] * size
    const toY = PLAYERS[leg.to].ground * height - leg.heights[1] * size
    ballX = lerp(fromX, toX, progress)
    ballY = lerp(fromY, toY, progress) - (leg.arc ?? 0) * size * 4 * progress * (1 - progress)
  } else {
    ballX = place(leg.from, play) + facingOf(leg.from) * size * (0.24 + Math.sin((play - start) * 8.5) * 0.06)
    ballY = PLAYERS[leg.from].ground * height - radius
  }
  const carrier = PLAYERS[leg.from].ground * height
  const ballGround = leg.to ? lerp(carrier, PLAYERS[leg.to].ground * height, clamp((play - start) / (leg.until - start))) : carrier

  let ballDrawn = false
  const paintBall = () => {
    ballDrawn = true
    longShadow(context, ballX, ballGround, radius * 1.1)
    drawBall(context, ballX, ballY, radius / 20, ballX / radius * 0.6)
  }

  ORDER.forEach((name) => {
    const player = PLAYERS[name]
    const ground = player.ground * height
    if (!ballDrawn && ballGround < ground - 1) paintBall()
    const x = place(name, play)
    const speed = speedOf(name, play)
    const pace = clamp(Math.abs(speed) / (size * 1.2))
    const stride = (x / (size * 1.15)) * TAU
    const direction = Math.sign(speed) || 1
    let facing = pace > 0.35 ? direction : ballX >= x ? 1 : -1
    let pose = blendPose(blendPose(READY, POSES.stand, 0.5 + Math.sin(time * 3 + x) * 0.5), pace > 0.5 ? runPose(stride * direction, clamp(pace, 0.6, 1)) : walkPose(stride * direction), clamp(pace * 3))
    let lift = 0
    let tilt = 0

    if (name === 's10') {
      facing = play > 9.7 && play < 11.8 ? facing : play > 4.6 && play < 9.7 ? facing : 1
      pose = blendPose(pose, { ...LEAP, lean: 0.25 }, around(3.35, 0.35, 0.45) * 1.3)
      lift = around(3.35, 0.35, 0.45) * size * 0.2
      pose = kick(pose, play, 4.25)
    }
    if (name === 'a5') {
      const slide = around(3.3, 0.45, 1)
      facing = slide > 0 ? -1 : facing
      pose = blendPose(pose, TACKLE, slide * 1.8)
    }
    if (name === 'a2' || name === 's9') {
      const jump = around(5.25, 0.42, 0.42)
      if (play > 4.4 && play < 5.9) facing = name === 'a2' ? -1 : 1
      pose = blendPose(pose, LEAP, jump * 1.6)
      lift = Math.sin(jump * Math.PI * 0.5) * size * (name === 'a2' ? 0.32 : 0.24)
    }
    if (name === 'a10') {
      if (play > 6 && play < 10.4) facing = -1
      if (play < BICYCLE - 0.6) pose = kick(pose, play, 8.55)
      // Bicicleta: gira para trás no ar e volta a ficar de pé.
      const flip = clamp((play - BICYCLE + 0.42) / 0.42)
      const recover = clamp((play - BICYCLE - 0.12) / 0.6)
      const air = flip * (1 - recover)
      if (flip > 0 && recover < 1) {
        tilt = air * 1.75
        pose = blendPose(pose, { lean: 0.2, hip: 0, armL: [-0.9, 0.3], armR: [-1.4, 0.4], legL: [lerp(0.3, 1.75, clamp(flip * 2 - 1)), -0.15], legR: [lerp(1.3, 0.5, clamp(flip * 2 - 1)), -1.1] }, clamp(air * 2))
        lift = Math.sin(air * Math.PI * 0.5) * size * 0.2
      }
    }
    if (name === 'keeper') {
      const hold = clamp((play - 9.6) / 0.4) * clamp((11.75 - play) / 0.25)
      facing = 1
      pose = blendPose(pose, CATCH, hold)
      lift = around(10, 0.3, 0.35) * size * 0.1
      pose = kick(pose, play, 11.6)
    }
    if (name === 'referee' && booking > 0) {
      pose = blendPose(pose, { ...POSES.stand, armL: [2.95, 0.05] }, Math.sin((booking / 2.8) * Math.PI) * 2.2)
    } else if (party > 0.12 && pace < 0.3 && name !== leg.from && name !== leg.to) {
      pose = blendPose(pose, POSES.cheer, party * 1.5)
      lift = Math.max(lift, Math.max(0, Math.sin(time * 8 + x)) * size * 0.15 * clamp(party))
    }

    longShadow(context, x, ground, size * 0.19)
    context.save()
    if (tilt) {
      const pivot = ground - size * 0.5
      context.translate(x, pivot - lift)
      context.rotate(-facing * tilt)
      context.translate(-x, -pivot + lift)
    }
    const joints = drawActor(context, x, ground, size * (name === 'referee' ? 0.94 : 1), pose, player.style, facing, lift)
    context.restore()
    if (name === 'referee' && booking > 0) {
      context.save()
      context.translate(joints.handL[0], joints.handL[1])
      context.rotate(Math.sin(time * 5) * 0.08)
      context.globalAlpha = clamp(Math.sin((booking / 2.8) * Math.PI) * 3)
      context.fillStyle = '#ffd400'
      context.fillRect(-size * 0.04, -size * 0.13, size * 0.08, size * 0.12)
      context.restore()
    }
  })
  if (!ballDrawn) paintBall()
}

/** Sombra comprida para a frente: o sol está baixo, atrás do estádio. */
function longShadow(context: Context, x: number, ground: number, half: number) {
  context.fillStyle = 'rgba(30,60,40,0.26)'
  context.beginPath()
  context.ellipse(x, ground + half * 0.3, half, half * 0.42, 0, 0, TAU)
  context.fill()
}

function kick(pose: Pose, play: number, moment: number) {
  if (play < moment - 0.34 || play > moment + 0.5) return pose
  const windup = blendPose(pose, POSES.windup, clamp((play - moment + 0.34) / 0.22))
  const strike = blendPose(windup, POSES.kick, clamp((play - moment + 0.1) / 0.12))
  return blendPose(strike, pose, clamp((play - moment - 0.12) / 0.38))
}
