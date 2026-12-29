import {
  POSES,
  blendPose,
  createClouds,
  createCrowd,
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  runPose,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'
import { drawShadow, drawTumble, handAt, hash, plant, poseAt, span, withArms } from './sports-kit'

type Context = CanvasRenderingContext2D
type Outcome = 'six' | 'dive' | 'huge' | 'bowled'

const GREEN = '#1b7f4c'
const RED = '#c0392b'
const BATTER: FigureStyle = { skin: '#7b4a2d', shirt: GREEN, shorts: GREEN, socks: '#fbf7ea', shoes: '#ffffff', number: '8', numberColor: '#ffd166' }
const bowling = (skin: string, number: string, hair = '#20140f'): FigureStyle => ({ skin, hair, number, shirt: '#e8573f', shorts: '#23386b', socks: '#23386b', shoes: '#ffffff', numberColor: '#fff3d6' })
const BOWLER = bowling('#d9a273', '11', '#6d3f1f')
const KEEPER = bowling('#5a3724', '1')
const FIELDERS = [bowling('#8f5b3a', '5'), bowling('#eac09a', '14', '#a4662f')]
const UMPIRE: FigureStyle = { skin: '#6f4326', shirt: '#fffaf0', shorts: '#2c2a33', socks: '#2c2a33', hair: '#fffaf0' }

const CROUCH: Pose = { lean: 0.5, hip: 0, armL: [0.95, 0.55], armR: [0.8, 0.6], legL: [1.15, -1.85], legR: [0.75, -1.75] }
const ALERT: Pose = { lean: 0.34, hip: 0, armL: [0.75, 0.6], armR: [0.55, 0.7], legL: [0.55, -0.8], legR: [-0.15, -0.6] }
const TAP: Pose = { lean: 0.32, hip: 0, armL: [0.22, 0.35], armR: [0.3, 0.3], legL: [0.42, -0.5], legR: [-0.24, -0.3] }
const BACKLIFT: Pose = { lean: 0.12, hip: 0, armL: [-0.75, 1.1], armR: [-0.4, 1], legL: [0.7, -0.7], legR: [-0.2, -0.45] }
const STRIKE: Pose = { lean: 0.02, hip: 0, armL: [0.85, 0.15], armR: [0.75, 0.2], legL: [0.62, -0.35], legR: [-0.5, -0.45] }
const FINISH: Pose = { lean: -0.24, hip: 0, armL: [2.5, 0.55], armR: [2.3, 0.7], legL: [0.5, -0.12], legR: [-0.5, -0.6] }
const BOUND: Pose = { lean: -0.16, hip: 0, armL: [-0.3, 0.6], armR: [2.6, 0.2], legL: [0.9, -1.3], legR: [-0.35, -0.75] }
const LAND: Pose = { lean: 0.02, hip: 0, armL: [0, 0], armR: [1.9, 0.2], legL: [0.72, -0.1], legR: [-0.5, -0.5] }
const FOLLOW: Pose = { lean: 0.75, hip: 0, armL: [0.4, 0.2], armR: [-0.9, 0.4], legL: [0.3, -0.45], legR: [-0.95, -0.7] }
const DIVE: Pose = { lean: 0.1, hip: 0, armL: [2.85, 0.1], armR: [2.6, 0.15], legL: [-0.12, -0.35], legR: [0.2, -0.6] }
const SLUMP: Pose = { lean: 0.38, hip: 0, armL: [0.25, 0.1], armR: [0.1, 0.1], legL: [0.08, -0.05], legR: [-0.08, -0.05] }

/** Críquete na savana: arremesso, rebatida, voo até a torcida do piquenique e bichos passeando atrás. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: [GREEN, '#ffd166', '#e8573f', '#ffffff', '#3f86c9', '#ff9f5a'], size: 8, rows: 3 })
    const clouds = createClouds(random, '#ffffff', 6, 'rgba(120,150,180,0.18)')
    const petals = createFalling({
      random, count: 46, speed: [0.03, 0.08], size: [0.6, 1.3], sway: 0.04, wind: 0.03,
      draw(context, index) {
        context.fillStyle = index % 3 ? '#e3b95a' : '#8fae52'
        context.beginPath()
        context.ellipse(0, 0, 7, 2.6, 0, 0, TAU)
        context.fill()
      },
    })
    const backdrop = createLayer(paintBackdrop, 30)
    const plain = createLayer(paintPlain, 40)
    const field = createLayer(paintField)
    const canopy = createSprite(620, 300, paintCanopy)
    const balloonPaints = [[RED, '#ffd166'], ['#2f7fc4', '#ffffff'], [GREEN, '#ffb347']].map(([a, b]) => createSprite(150, 210, (context) => paintBalloon(context, a, b)))
    const balloons = balloonPaints.map((sprite, index) => ({ sprite, x: [0.13, 0.52, 0.86][index], y: [0.2, 0.15, 0.27][index], size: [0.92, 0.6, 0.78][index], phase: random() * TAU }))
    const herd = [
      { kind: 'giraffe', at: 0, size: 218 }, { kind: 'giraffe', at: 0.13, size: 188 }, { kind: 'giraffe', at: 0.23, size: 128 },
      { kind: 'elephant', at: 0.5, size: 142 }, { kind: 'elephant', at: 0.64, size: 122 }, { kind: 'elephant', at: 0.735, size: 70 },
    ].map((animal) => ({ ...animal, phase: random() * TAU }))
    const party = { level: 0, balloons: 9 }
    const toys = Array.from({ length: 22 }, () => ({ x: random(), delay: random() * 0.9, speed: 0.3 + random() * 0.16, phase: random() * TAU, color: ['#e8573f', '#ffd166', GREEN, '#3f86c9'][Math.floor(random() * 4)] }))

    let time = 0
    let clock = 1.1
    let round = 0
    let outcome: Outcome = 'six'
    let wanted: Outcome | null = null
    let meerkats = 13
    let viewport: LivingSceneViewport = { width: 1280, height: 720, dpr: 1, density: 1 }

    const playerSize = () => 184 * viewportScale(viewport)
    const runTime = () => (viewport.width * 0.27 + playerSize() * 0.6) / (playerSize() * 1.85)
    const hitTime = () => runTime() + 0.36 + 0.82
    const roundLength = () => hitTime() + Math.max(4, 1.3 + (viewport.width * 0.36 + playerSize()) / (playerSize() * 1.5))

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        meerkats += delta
        if (meerkats > 19) meerkats = 0
        party.level *= Math.exp(-0.3 * delta)
        party.balloons += delta
        const before = clock
        clock += delta
        const hit = hitTime()
        if (before < hit && clock >= hit) {
          emitAudioEvent?.({ cue: 'impact', x: 0.72, intensity: 0.22 })
        }
        if (before < hit + 2.2 && clock >= hit + 2.2 && outcome === 'six') party.level = Math.max(party.level, 0.55)
        if (clock > roundLength()) {
          clock = 0
          round += 1
          outcome = wanted ?? (['six', 'dive', 'huge'] as const)[round % 3]
          wanted = null
        }
        petals.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') petals.gust()
        if (moment === 'wrong') {
          meerkats = 0
          if (clock < runTime()) outcome = 'bowled'
          else wanted = 'bowled'
        }
        if (moment === 'correct' || moment === 'game-end') {
          party.level = moment === 'game-end' ? 1.8 : 1.15
          party.balloons = 0
          petals.gust()
          if (clock < runTime()) outcome = 'six'
          else wanted = 'six'
        }
      },
      render(context, view) {
        const { width, height } = view
        const scale = viewportScale(view)
        const size = playerSize()
        const drift = Math.sin(time * 0.09)

        backdrop.draw(context, view, drift * 5)
        drawGlow(context, width * 0.7, height * 0.17, 150 * scale, '#fff0b0', 0.42)
        clouds.draw(context, view, time, height * 0.05, height * 0.15, 0.92, scale * 0.85)
        balloons.forEach((item) => {
          const x = (wrap(item.x + time * 0.0035 + 0.1, 1.2) - 0.1) * width
          item.sprite(context, x, (item.y + Math.sin(time * 0.4 + item.phase) * 0.014) * height, item.size * scale, Math.sin(time * 0.5 + item.phase) * 0.04)
        })
        drawBirds(context, width, height, scale, time)
        plain.draw(context, view, drift * 12)
        if (party.level > 0.12) drawRainbow(context, width, height, clamp(party.level * 0.6))

        const walkway = height * 0.625
        const span2 = width + 520 * scale
        herd.forEach((animal) => {
          const s = animal.size * scale
          const x = wrap(animal.at * Math.max(span2, 1500 * scale) + time * 25 * scale, Math.max(span2, 1500 * scale)) - 230 * scale
          if (x > width + s || x < -s * 1.2) return
          const step = (time * 25 * scale) / (s * 0.1) * 0.62 + animal.phase
          if (animal.kind === 'giraffe') drawGiraffe(context, x, walkway, s, step, time + animal.phase)
          else drawElephant(context, x, walkway + 2, s, step, time + animal.phase, clamp(party.level * 1.4 - 0.12))
        })

        crowd.draw(context, 0, height * 0.6, width, time, 0.35 + party.level * 0.6, Math.max(scale, (height * 0.09) / 66))
        field.draw(context, view)
        drawPicnic(context, view, time, party.level)
        if (party.balloons < 5) drawToyBalloons(context, width, height, scale, party.balloons, toys)

        drawMatch(context, view, size, clock, runTime(), hitTime(), outcome, time, party.level)

        const sway = Math.sin(time * 0.7) * 0.012
        const treeX = width * (width < 700 ? 0.98 : 0.965)
        drawTrunk(context, treeX, height * 0.8, height * 0.46, scale)
        canopy(context, treeX - 30 * scale, height * 0.33, 0.98 * scale, sway)
        canopy(context, treeX + 60 * scale, height * 0.4, 0.62 * scale, -sway * 1.3)
        drawMeerkats(context, width, height, scale, meerkats, time)
        petals.draw(context, view)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.62, [[0, '#58b0e6'], [0.5, '#a9dcf5'], [0.85, '#fdeec4'], [1, '#fbdc9a']])
  context.fillStyle = '#fffbe6'
  context.beginPath()
  context.arc(width * 0.7, height * 0.17, height * 0.05, 0, TAU)
  context.fill()
  // Montanha de topo plano, com paredões e toalha de nuvem.
  const base = height * 0.53
  const top = height * 0.255
  const left = width * 0.14
  const right = width * 0.62
  const mesa = () => {
    context.beginPath()
    context.moveTo(left - width * 0.2, base)
    context.quadraticCurveTo(left - width * 0.05, base - height * 0.05, left, top + height * 0.05)
    context.lineTo(left + width * 0.02, top + height * 0.004)
    for (let step = 0; step <= 12; step += 1) context.lineTo(lerp(left + width * 0.02, right - width * 0.02, step / 12), top + (hash(step) - 0.5) * height * 0.012)
    context.lineTo(right, top + height * 0.055)
    context.quadraticCurveTo(right + width * 0.03, base - height * 0.09, right + width * 0.05, base - height * 0.12)
    context.lineTo(right + width * 0.085, base - height * 0.19)
    context.quadraticCurveTo(right + width * 0.12, base - height * 0.06, right + width * 0.24, base)
    context.closePath()
  }
  mesa()
  context.save()
  context.clip()
  fillGradient(context, 0, top - 10, width * 1.1, base - top + 10, [[0, '#8f9fc0'], [0.45, '#a3a5b2'], [0.75, '#98ad8d'], [1, '#b9bd7c']])
  for (let cliff = 0; cliff < 52; cliff += 1) {
    const x = lerp(left - 10, right + width * 0.08, cliff / 52) + hash(cliff) * 9
    const deep = height * (0.05 + hash(cliff + 60) * 0.1)
    context.fillStyle = cliff % 2 ? 'rgba(70,82,122,0.32)' : 'rgba(255,240,215,0.3)'
    context.beginPath()
    context.moveTo(x, top - 6)
    context.lineTo(x + width * 0.009, top - 6)
    context.lineTo(x + width * 0.013 * (hash(cliff + 9) - 0.2), top + deep)
    context.fill()
  }
  context.restore()
  context.fillStyle = 'rgba(255,255,255,0.6)'
  for (let puff = 0; puff < 22; puff += 1) {
    const u = puff / 21
    context.beginPath()
    context.ellipse(lerp(left + width * 0.03, right - width * 0.03, u), top - height * 0.004 + hash(puff + 3) * height * 0.018, width * 0.026, height * (0.012 + hash(puff) * 0.014), 0, 0, TAU)
    context.fill()
  }
  context.fillStyle = '#c3c98c'
  context.beginPath()
  context.moveTo(-30, base + 4)
  for (let x = -30; x <= width + 30; x += 24) context.lineTo(x, base - height * 0.022 - Math.sin(x / width * 9 + 1) * height * 0.014)
  context.lineTo(width + 30, base + 4)
  context.fill()
}

function paintAcacia(context: Context, x: number, ground: number, size: number, tone: string) {
  context.strokeStyle = '#7a5637'
  context.lineCap = 'round'
  ;[[-0.34, -0.72], [-0.1, -0.82], [0.16, -0.8], [0.38, -0.7]].forEach(([dx, dy], index) => {
    context.lineWidth = size * (index % 2 ? 0.045 : 0.034)
    context.beginPath()
    context.moveTo(x, ground)
    context.quadraticCurveTo(x + dx * size * 0.1, ground - size * 0.44, x + dx * size, ground + dy * size)
    context.stroke()
  })
  for (let layer = 0; layer < 3; layer += 1) {
    context.fillStyle = shade(tone, -0.16 + layer * 0.13)
    context.beginPath()
    for (let lobe = 0; lobe < 9; lobe += 1) {
      const u = lobe / 8 - 0.5
      const cx = x + u * size * (1.36 - layer * 0.24) + layer * size * 0.03
      const cy = ground - size * (0.8 + layer * 0.055) - (0.25 - u * u) * size * 0.2
      context.moveTo(cx, cy)
      context.ellipse(cx, cy, size * 0.13, size * 0.062, 0, 0, TAU)
    }
    context.fill()
  }
}

function paintPlain(context: Context, { width, height }: LivingSceneViewport) {
  const unit = viewportScale({ width, height, dpr: 1, density: 1 })
  const top = height * 0.522
  fillGradient(context, -40, top, width + 80, height * 0.17, [[0, '#d9cc82'], [0.5, '#e6c670'], [1, '#c9a552']])
  ;[[0.05, 0.55, 58], [0.3, 0.545, 46], [0.43, 0.555, 66], [0.63, 0.545, 50], [0.78, 0.56, 82], [0.2, 0.57, 92]].forEach(([x, y, size], index) => paintAcacia(context, x * width, y * height, size * unit * 1.25, index % 2 ? '#7f9a4a' : '#6f8d44'))
  for (let tuft = 0; tuft < 150; tuft += 1) {
    const x = hash(tuft) * width
    const y = lerp(height * 0.55, height * 0.65, hash(tuft + 200))
    context.strokeStyle = tuft % 2 ? 'rgba(150,112,45,0.5)' : 'rgba(255,240,180,0.7)'
    context.lineWidth = 1.6
    context.beginPath()
    context.moveTo(x - 3, y - 6 * unit)
    context.lineTo(x, y)
    context.lineTo(x + 3, y - 8 * unit)
    context.stroke()
  }
}

function paintField(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * 0.69
  fillGradient(context, 0, top, width, height - top, [[0, '#a5c96b'], [0.4, '#83b957'], [1, '#5d9c48']])
  for (let stripe = 0; stripe < 7; stripe += 1) {
    const from = top + (height - top) * (stripe / 7) ** 1.4
    const to = top + (height - top) * ((stripe + 1) / 7) ** 1.4
    context.fillStyle = stripe % 2 ? 'rgba(255,255,190,0.15)' : 'rgba(20,90,40,0.06)'
    context.fillRect(0, from, width, to - from)
  }
  // Corda do limite do campo.
  const rope = Math.max(5, height * 0.009)
  for (let x = -10; x < width + 10; x += rope * 1.8) {
    context.fillStyle = Math.round(x / (rope * 1.8)) % 2 ? '#ffffff' : '#ffd166'
    context.beginPath()
    context.ellipse(x, top + 2, rope * 1.05, rope * 0.55, 0.35, 0, TAU)
    context.fill()
  }
  // Faixa de terra batida entre os dois postes.
  const back = height * 0.862
  const front = height * 0.945
  context.beginPath()
  context.moveTo(width * 0.145, back)
  context.lineTo(width * 0.855, back)
  context.lineTo(width * 0.9, front)
  context.lineTo(width * 0.1, front)
  context.closePath()
  context.fillStyle = '#dcbf83'
  context.fill()
  context.save()
  context.clip()
  for (let speck = 0; speck < 170; speck += 1) {
    context.fillStyle = speck % 2 ? 'rgba(140,95,45,0.22)' : 'rgba(255,248,215,0.42)'
    context.fillRect(width * (0.1 + hash(speck) * 0.8), lerp(back, front, hash(speck + 90)), 5 + hash(speck + 5) * 16, 1.6)
  }
  context.restore()
  context.strokeStyle = 'rgba(255,255,255,0.95)'
  context.lineWidth = Math.max(2.5, height * 0.0045)
  context.beginPath()
  ;[[0.235, 0.215], [0.725, 0.745]].forEach(([from, to]) => {
    context.moveTo(width * from, back)
    context.lineTo(width * to, front)
  })
  context.stroke()
}

function paintCanopy(context: Context) {
  for (let layer = 0; layer < 4; layer += 1) {
    context.fillStyle = ['#48692f', '#5b7f38', '#77994a', '#9ab75c'][layer]
    context.beginPath()
    for (let lobe = 0; lobe < 15; lobe += 1) {
      const u = lobe / 14 - 0.5
      const x = u * (560 - layer * 90) + hash(lobe + layer * 20) * 16
      const y = 26 - layer * 24 - (0.25 - u * u) * 130 + hash(lobe + layer * 31) * 14
      context.moveTo(x, y)
      context.ellipse(x, y, 42 - layer * 4, 24 - layer * 3, 0, 0, TAU)
    }
    context.fill()
  }
}

function drawTrunk(context: Context, x: number, ground: number, tall: number, scale: number) {
  drawShadow(context, x, ground, 120 * scale, 0.22)
  context.strokeStyle = '#6b4a30'
  context.lineCap = 'round'
  ;[[-190, 0.95, 13], [-80, 0.98, 18], [90, 0.9, 15]].forEach(([dx, rise, wide]) => {
    context.lineWidth = wide * scale
    context.beginPath()
    context.moveTo(x, ground)
    context.quadraticCurveTo(x + dx * 0.06 * scale, ground - tall * 0.55, x + dx * scale, ground - tall * rise)
    context.stroke()
  })
}

function paintBalloon(context: Context, main: string, other: string) {
  const outline = (narrow: number) => {
    context.beginPath()
    context.moveTo(0, 52)
    context.bezierCurveTo(-22 * narrow, 40, -68 * narrow, 0, -66 * narrow, -36)
    context.bezierCurveTo(-62 * narrow, -84, -30 * narrow, -100, 0, -100)
    context.bezierCurveTo(30 * narrow, -100, 62 * narrow, -84, 66 * narrow, -36)
    context.bezierCurveTo(68 * narrow, 0, 22 * narrow, 40, 0, 52)
  }
  ;[1, 0.76, 0.48, 0.18].forEach((narrow, index) => {
    outline(narrow)
    context.fillStyle = index % 2 ? other : main
    context.fill()
  })
  outline(1)
  const light = context.createRadialGradient(-22, -58, 6, 0, -30, 84)
  light.addColorStop(0, 'rgba(255,255,255,0.5)')
  light.addColorStop(0.5, 'rgba(255,255,255,0)')
  light.addColorStop(1, 'rgba(60,30,40,0.3)')
  context.fillStyle = light
  context.fill()
  context.strokeStyle = '#7a5637'
  context.lineWidth = 1.4
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * 16, 38)
    context.lineTo(side * 10, 74)
  })
  context.stroke()
  context.fillStyle = '#9a6a3c'
  context.fillRect(-12, 73, 24, 17)
  context.fillStyle = '#c9925a'
  context.fillRect(-13, 72, 26, 5)
}

function drawBirds(context: Context, width: number, height: number, scale: number, time: number) {
  context.strokeStyle = '#4c4a55'
  context.lineCap = 'round'
  context.lineWidth = 2.2 * scale
  const lead = (wrap(time * 0.03 + 0.4, 1.4) - 0.2) * width
  context.beginPath()
  for (let index = 0; index < 9; index += 1) {
    const arm = Math.ceil(index / 2)
    const x = lead - arm * 25 * scale
    const y = height * 0.125 + (index % 2 ? 1 : -1) * arm * 10 * scale + Math.sin(time + index) * 2
    const wing = Math.sin(time * 5.4 - arm * 0.7) * 6 * scale
    context.moveTo(x - 10 * scale, y - wing)
    context.quadraticCurveTo(x - 4 * scale, y - 2 * scale, x, y)
    context.quadraticCurveTo(x + 4 * scale, y - 2 * scale, x + 10 * scale, y - wing)
  }
  context.stroke()
}

/** Perna de quadrúpede com joelho; o pé acompanha o passo. */
function drawPaw(context: Context, x: number, y: number, length: number, beat: number, width: number, color: string) {
  const hip = Math.sin(beat) * 0.3
  const knee = Math.max(0, Math.cos(beat)) * 0.5
  const midX = x + Math.sin(hip) * length * 0.5
  const midY = y + Math.cos(hip) * length * 0.5
  context.strokeStyle = color
  context.lineWidth = width
  context.beginPath()
  context.moveTo(x, y)
  context.lineTo(midX, midY)
  context.lineTo(midX + Math.sin(hip - knee) * length * 0.5, midY + Math.cos(hip - knee) * length * 0.5)
  context.stroke()
}

function drawGiraffe(context: Context, x: number, ground: number, size: number, step: number, time: number) {
  const coat = '#e9b45c'
  const patch = '#a5622c'
  context.save()
  context.translate(x, ground - size * 0.44 - Math.abs(Math.sin(step)) * size * 0.008)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const legs = size * 0.44
  drawPaw(context, -size * 0.15, 0, legs, step + 2.6, size * 0.034, '#c08f45')
  drawPaw(context, size * 0.13, 0, legs, step + 0.6, size * 0.034, '#c08f45')
  const nod = Math.sin(time * 0.8) * 0.035 + Math.sin(step * 2) * 0.015
  // Cauda.
  context.strokeStyle = patch
  context.lineWidth = size * 0.012
  context.beginPath()
  context.moveTo(-size * 0.2, -size * 0.1)
  context.quadraticCurveTo(-size * 0.26, 0, -size * (0.23 + Math.sin(time * 2.4) * 0.025), size * 0.1)
  context.stroke()
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(-size * 0.21, -size * 0.08)
  context.quadraticCurveTo(-size * 0.1, -size * 0.18, size * 0.12, -size * 0.19)
  context.quadraticCurveTo(size * 0.2, -size * 0.12, size * 0.18, size * 0.0)
  context.quadraticCurveTo(0, size * 0.08, -size * 0.17, size * 0.02)
  context.quadraticCurveTo(-size * 0.22, 0, -size * 0.21, -size * 0.08)
  context.fill()
  const headX = size * (0.29 + nod)
  const headY = -size * (0.52 - nod * 0.3)
  context.beginPath()
  context.moveTo(size * 0.04, -size * 0.17)
  context.quadraticCurveTo(size * 0.17, -size * 0.32, headX - size * 0.035, headY)
  context.lineTo(headX + size * 0.03, headY + size * 0.02)
  context.quadraticCurveTo(size * 0.25, -size * 0.24, size * 0.185, -size * 0.06)
  context.fill()
  context.fillStyle = patch
  context.beginPath()
  ;[[-0.14, -0.07, 0.04], [-0.06, -0.12, 0.034], [-0.05, -0.035, 0.038], [0.04, -0.09, 0.042], [0.11, -0.03, 0.03], [0.12, -0.15, 0.034], [0.165, -0.23, 0.027], [0.2, -0.31, 0.023], [0.235, -0.39, 0.02], [0.262, -0.455, 0.015]].forEach(([dx, dy, radius], index) => {
    const px = (dx + nod * Math.max(0, -dy - 0.2) * 2) * size
    context.moveTo(px, dy * size)
    context.ellipse(px, dy * size, radius * size, radius * size * 0.8, index, 0, TAU)
  })
  context.fill()
  context.fillStyle = coat
  context.save()
  context.translate(headX, headY)
  context.rotate(0.42 + nod * 3)
  context.beginPath()
  context.ellipse(size * 0.03, 0, size * 0.066, size * 0.032, 0, 0, TAU)
  context.fill()
  context.strokeStyle = patch
  context.lineWidth = size * 0.012
  context.beginPath()
  ;[-0.02, 0.008].forEach((dx) => {
    context.moveTo(dx * size, -size * 0.025)
    context.lineTo((dx - 0.012) * size, -size * 0.07)
  })
  context.stroke()
  context.fillStyle = patch
  context.beginPath()
  context.ellipse(-size * 0.05, -size * 0.01, size * 0.03, size * 0.012, -0.5 + Math.sin(time * 1.9) * 0.3, 0, TAU)
  context.fill()
  context.fillStyle = '#2a1a14'
  context.beginPath()
  context.arc(size * 0.018, -size * 0.012, size * 0.0075, 0, TAU)
  context.fill()
  context.restore()
  drawPaw(context, -size * 0.18, 0, legs, step, size * 0.038, coat)
  drawPaw(context, size * 0.155, 0, legs, step + 3.6, size * 0.038, coat)
  context.restore()
}

/** Elefante caminhando; `joy` ergue a tromba e solta um chafariz. */
function drawElephant(context: Context, x: number, ground: number, size: number, step: number, time: number, joy: number) {
  const skin = '#8d8a96'
  const dark = '#6f6c7a'
  context.save()
  context.translate(x, ground - size * 0.42 - Math.abs(Math.sin(step)) * size * 0.012)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  drawPaw(context, -size * 0.27, 0, size * 0.36, step + 2.6, size * 0.15, dark)
  drawPaw(context, size * 0.17, 0, size * 0.36, step + 0.6, size * 0.15, dark)
  context.strokeStyle = dark
  context.lineWidth = size * 0.025
  context.beginPath()
  context.moveTo(-size * 0.47, -size * 0.2)
  context.quadraticCurveTo(-size * 0.56, 0, -size * (0.52 + Math.sin(time * 2) * 0.03), size * 0.12)
  context.stroke()
  context.fillStyle = skin
  context.beginPath()
  context.moveTo(-size * 0.48, -size * 0.12)
  context.bezierCurveTo(-size * 0.46, -size * 0.52, size * 0.02, -size * 0.52, size * 0.3, -size * 0.34)
  context.lineTo(size * 0.32, size * 0.03)
  context.quadraticCurveTo(-size * 0.08, size * 0.17, -size * 0.42, size * 0.06)
  context.closePath()
  context.fill()
  // Cabeça e tromba.
  const lift = joy
  context.beginPath()
  context.ellipse(size * 0.4, -size * 0.27, size * 0.2, size * 0.215, 0.2 - lift * 0.3, 0, TAU)
  context.fill()
  const swing = Math.sin(time * 1.3) * 0.06
  const tip = { x: size * lerp(0.64 + swing, 0.84, lift), y: size * lerp(0.26, -0.68 + swing * 0.5, lift) }
  context.strokeStyle = skin
  context.lineWidth = size * 0.1
  context.beginPath()
  context.moveTo(size * 0.53, -size * 0.2)
  context.quadraticCurveTo(size * lerp(0.68, 0.84, lift), size * lerp(-0.02, -0.12, lift), size * lerp(0.6 + swing, 0.82, lift), size * lerp(0.13, -0.42, lift))
  context.stroke()
  context.lineWidth = size * 0.065
  context.beginPath()
  context.moveTo(size * lerp(0.6 + swing, 0.82, lift), size * lerp(0.1, -0.4, lift))
  context.lineTo(tip.x, tip.y)
  context.stroke()
  context.strokeStyle = '#fff6de'
  context.lineWidth = size * 0.035
  context.beginPath()
  context.moveTo(size * 0.5, -size * 0.12)
  context.quadraticCurveTo(size * 0.58, size * 0.02, size * 0.7, -size * 0.03)
  context.stroke()
  const flap = 1 + Math.sin(time * 2.2) * 0.12
  context.fillStyle = '#7b7886'
  context.beginPath()
  context.moveTo(size * 0.34, -size * 0.44)
  context.quadraticCurveTo(size * (0.34 - 0.36 * flap), -size * 0.52, size * (0.34 - 0.32 * flap), -size * 0.2)
  context.quadraticCurveTo(size * (0.34 - 0.2 * flap), size * 0.04, size * 0.34, -size * 0.12)
  context.closePath()
  context.fill()
  context.strokeStyle = 'rgba(255,220,200,0.35)'
  context.lineWidth = size * 0.018
  context.stroke()
  context.fillStyle = '#241d22'
  context.beginPath()
  context.arc(size * 0.47, -size * 0.3, size * 0.018, 0, TAU)
  context.fill()
  drawPaw(context, -size * 0.33, 0, size * 0.38, step, size * 0.165, skin)
  drawPaw(context, size * 0.22, 0, size * 0.38, step + 3.6, size * 0.165, skin)
  if (joy > 0.35) {
    for (let drop = 0; drop < 30; drop += 1) {
      const life = (time * 0.85 + hash(drop)) % 1
      const side = (hash(drop + 40) - 0.35) * size * 1.6
      context.fillStyle = withAlpha(drop % 3 ? '#8fd4f5' : '#ffffff', Math.min(1, (joy - 0.35) * 3) * (1 - life) * 0.95)
      context.beginPath()
      context.arc(tip.x + side * life, tip.y - Math.sin(life * 2.4) * size * 0.62 + life * life * size * 0.62, size * 0.024 * (1.4 - life * 0.5), 0, TAU)
      context.fill()
    }
  }
  context.restore()
}

function drawRainbow(context: Context, width: number, height: number, alpha: number) {
  const colors = ['#e8573f', '#ff9f43', '#ffe066', '#6fc46b', '#4fa8e0', '#8f6fd0']
  const wide = height * 0.013
  context.lineWidth = wide + 0.6
  colors.forEach((color, index) => {
    context.strokeStyle = withAlpha(color, alpha * 0.55)
    context.beginPath()
    context.ellipse(width * 0.5, height * 0.62, width * 0.47 - index * wide, height * 0.5 - index * wide, 0, Math.PI, TAU)
    context.stroke()
  })
}

/** Guarda-sóis, toalhas e gente sentada junto à corda. */
function drawPicnic(context: Context, { width, height }: LivingSceneViewport, time: number, party: number) {
  const scale = viewportScale({ width, height, dpr: 1, density: 1 })
  const ground = height * 0.698
  const count = width < 700 ? 4 : 8
  for (let index = 0; index < count; index += 1) {
    const x = ((index + 0.4 + hash(index) * 0.3) / count) * width
    const tone = ['#e8573f', '#ffd166', '#3f86c9', GREEN][index % 4]
    context.fillStyle = shade(tone, 0.25)
    context.beginPath()
    context.moveTo(x - 46 * scale, ground)
    context.lineTo(x - 34 * scale, ground - 11 * scale)
    context.lineTo(x + 44 * scale, ground - 11 * scale)
    context.lineTo(x + 54 * scale, ground)
    context.fill()
    ;[-24, 26].forEach((dx, order) => {
      const beat = Math.sin(time * (3 + party * 3) + index * 2 + order)
      const raise = clamp(0.25 + beat * 0.3 + party * 0.7)
      const seated: Pose = { lean: -0.1, hip: 0, armL: [lerp(0.5, 2.7, raise), 0.3], armR: [lerp(0.4, -2.7, raise), 0.2], legL: [1.5, -0.7], legR: [1.35, -0.5] }
      const size = 78 * scale
      drawFigure(context, x + dx * scale, ground + size * 0.35 - Math.max(0, beat) * party * 9 * scale, size, seated, {
        skin: ['#7b4a2d', '#e9bd94', '#a86d43'][(index + order) % 3], shirt: order ? '#ffffff' : shade(tone, -0.15), shorts: '#3b4a6b', hair: order ? '#f2d28a' : '#20140f',
      }, order ? -1 : 1)
    })
    if (index % 2 === 0) {
      const tilt = Math.sin(time * 0.9 + index) * 0.05
      context.save()
      context.translate(x, ground - 4 * scale)
      context.rotate(0.12 + tilt)
      context.strokeStyle = '#fffaf0'
      context.lineWidth = 3.4 * scale
      context.beginPath()
      context.moveTo(0, 0)
      context.lineTo(0, -92 * scale)
      context.stroke()
      for (let slice = 0; slice < 6; slice += 1) {
        const from = lerp(-54, 54, slice / 6) * scale
        const to = lerp(-54, 54, (slice + 1) / 6) * scale
        context.fillStyle = slice % 2 ? '#fffaf0' : tone
        context.beginPath()
        context.moveTo(0, -102 * scale)
        context.quadraticCurveTo(from * 0.86, -94 * scale, from, -66 * scale)
        context.quadraticCurveTo((from + to) / 2, -60 * scale, to, -66 * scale)
        context.quadraticCurveTo(to * 0.86, -94 * scale, 0, -102 * scale)
        context.fill()
      }
      context.restore()
    }
  }
}

function drawToyBalloons(context: Context, width: number, height: number, scale: number, clock: number, toys: ReadonlyArray<{ x: number; delay: number; speed: number; phase: number; color: string }>) {
  toys.forEach((toy) => {
    const life = clock - toy.delay
    if (life <= 0) return
    const x = toy.x * width + Math.sin(life * 2 + toy.phase) * 15 * scale
    const y = height * (0.68 - life * toy.speed)
    if (y < -60 * scale) return
    const grow = smoothstep(life * 3) * 20 * scale
    context.strokeStyle = 'rgba(90,70,60,0.6)'
    context.lineWidth = 1.2
    context.beginPath()
    context.moveTo(x, y + grow)
    context.quadraticCurveTo(x + Math.sin(life * 4) * 6, y + grow * 2, x, y + grow * 3)
    context.stroke()
    context.fillStyle = toy.color
    context.beginPath()
    context.ellipse(x, y, grow * 0.86, grow, 0, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.5)'
    context.beginPath()
    context.ellipse(x - grow * 0.3, y - grow * 0.4, grow * 0.16, grow * 0.26, 0.5, 0, TAU)
    context.fill()
  })
}

function drawStumps(context: Context, x: number, ground: number, size: number, broken: number) {
  const tall = size * 0.4
  context.lineCap = 'round'
  context.lineWidth = size * 0.028
  ;[-1, 0, 1].forEach((stump) => {
    const fall = broken < 0 ? 0 : (1 - Math.exp(-broken * 5)) * [0.35, 1.15, 0.75][stump + 1]
    const baseX = x + stump * size * 0.052
    context.strokeStyle = '#8a4b0f'
    context.beginPath()
    context.moveTo(baseX, ground + stump * 2)
    context.lineTo(baseX + Math.sin(fall) * tall, ground + stump * 2 - Math.cos(fall) * tall)
    context.stroke()
    context.strokeStyle = '#ffd9a0'
    context.lineWidth = size * 0.012
    context.beginPath()
    context.moveTo(baseX - 1, ground + stump * 2)
    context.lineTo(baseX - 1 + Math.sin(fall) * tall, ground + stump * 2 - Math.cos(fall) * tall)
    context.stroke()
    context.lineWidth = size * 0.028
  })
  context.strokeStyle = RED
  context.lineWidth = size * 0.026
  ;[-1, 1].forEach((side) => {
    const t = Math.max(0, broken)
    const landed = Math.min(t, 1.1)
    const bx = x + side * size * 0.027 + landed * size * (0.4 + side * 0.35)
    const by = Math.min(ground, ground - tall - size * 0.012 - landed * size * 1.5 + landed * landed * size * 1.75)
    const turn = landed * 9 * side
    context.beginPath()
    context.moveTo(bx - Math.cos(turn) * size * 0.03, by - Math.sin(turn) * size * 0.03)
    context.lineTo(bx + Math.cos(turn) * size * 0.03, by + Math.sin(turn) * size * 0.03)
    context.stroke()
  })
}

function drawBall(context: Context, at: (u: number) => { x: number; y: number }, progress: number, radius: number, alpha = 1) {
  const now = at(progress)
  for (let step = 9; step > 0; step -= 1) {
    const past = at(Math.max(0, progress - step * 0.014))
    context.fillStyle = withAlpha('#ffffff', (0.6 - step * 0.055) * alpha)
    context.beginPath()
    context.arc(past.x, past.y, radius * (1 - step * 0.07), 0, TAU)
    context.fill()
  }
  context.fillStyle = withAlpha(RED, alpha)
  context.beginPath()
  context.arc(now.x, now.y, radius, 0, TAU)
  context.fill()
  context.strokeStyle = withAlpha('#ffe9d0', alpha)
  context.lineWidth = radius * 0.2
  context.beginPath()
  context.ellipse(now.x, now.y, radius * 0.4, radius * 0.95, progress * 24, 0, TAU)
  context.stroke()
}

function drawMatch(
  context: Context,
  { width, height }: LivingSceneViewport,
  size: number,
  clock: number,
  runTime: number,
  hit: number,
  outcome: Outcome,
  time: number,
  party: number,
) {
  const ground = height * 0.915
  const crease = width * 0.27
  const release = runTime + 0.36
  const after = clock - hit
  const batX = width * 0.75
  const contact = { x: batX - size * 0.42, y: ground - size * 0.36 }
  const ballSize = size * 0.052
  const joy = (offset: number) => plant(POSES.cheer, Math.abs(Math.sin(time * 6 + offset)) * 0.08)
  const cheering = smoothstep(clamp(party * 1.6 - 0.35))

  // Árbitro: ergue os braços quando a bola voa para fora.
  const far = height * 0.775
  const farSize = size * 0.72
  const signal = outcome === 'six' || outcome === 'huge' ? smoothstep(span(after, 1.5, 2)) * (1 - smoothstep(span(after, 3.3, 3.8))) : 0
  const umpireX = width * 0.2
  drawShadow(context, umpireX, far, farSize * 0.24, 0.22)
  drawFigure(context, umpireX, far, farSize, blendPose(plant({ ...POSES.stand, armL: [0.35, 0.9], armR: [0.2, 0.9] }), plant({ ...POSES.stand, armL: [3, 0.05], armR: [-3, -0.05] }), signal), UMPIRE)
  context.fillStyle = '#fffaf0'
  context.beginPath()
  context.ellipse(umpireX, far - farSize * 0.945, farSize * 0.12, farSize * 0.03, 0, 0, TAU)
  context.fill()

  // Defensores do fundo; um deles mergulha na bola rasante.
  const catchAt = { x: width * 0.4, y: far - farSize * 0.3 }
  FIELDERS.forEach((style, index) => {
    const homeX = width * [0.53, 0.65][index]
    const y = far + index * height * 0.012
    const sway = Math.sin(time * 2.4 + index * 2) * 0.05
    const ready = plant({ ...ALERT, lean: ALERT.lean + sway, armL: [0.75 + sway * 2, 0.6] })
    if (index === 0 && outcome === 'dive' && after > 0) {
      const dash = span(after, 0.05, 0.5)
      const fly = span(after, 0.5, 0.95)
      const rise = smoothstep(span(after, 1.5, 2.1))
      const back = span(after, 3, 3.9)
      const startX = lerp(homeX, catchAt.x + farSize * 1.05, dash)
      const flyX = lerp(startX, catchAt.x + farSize * 0.5, fly)
      if (fly <= 0) {
        drawShadow(context, startX, y, farSize * 0.24, 0.22)
        drawFigure(context, startX, y, farSize, blendPose(ready, plant(runPose(after * 13, 1), 0.02), span(after, 0.05, 0.2)), style, -1)
      } else if (rise < 1) {
        const lift = Math.sin(fly * Math.PI) * farSize * 0.24
        drawShadow(context, flyX, y, farSize * 0.4, 0.22)
        drawTumble(context, flyX, y - lerp(farSize * 0.5, farSize * 0.12, fly * fly * (1 - rise)) - lift * (1 - rise), farSize, -Math.PI * 0.47 * smoothstep(fly * 1.5) * (1 - rise), blendPose(DIVE, POSES.cheer, rise), style, -1)
      } else {
        const x = lerp(flyX, homeX, smoothstep(back))
        drawShadow(context, x, y, farSize * 0.24, 0.22)
        const settled = blendPose(plant(runPose(back * 9, 0.6)), ready, span(back, 0.8, 1))
        drawFigure(context, x, y, farSize, back > 0 ? blendPose(joy(0), settled, span(back, 0, 0.2)) : joy(0), style, back > 0 && back < 0.9 ? 1 : -1)
      }
      return
    }
    drawShadow(context, homeX, y, farSize * 0.24, 0.22)
    drawFigure(context, homeX, y, farSize, blendPose(ready, joy(index), cheering), style, -1)
  })

  const bowled = outcome === 'bowled'
  drawStumps(context, width * 0.215, ground - size * 0.06, size, -1)
  drawStumps(context, width * 0.82, ground - size * 0.06, size, bowled ? after - 0.1 : -1)

  // Goleiro agachado atrás dos postes.
  const keeperX = width * 0.915
  const up = smoothstep(span(clock, release - 0.1, hit)) * (1 - smoothstep(span(after, 2.6, 3.4)))
  const watch = plant(blendPose({ ...CROUCH, lean: CROUCH.lean + Math.sin(time * 1.8) * 0.03 }, bowled && after > 0.3 ? POSES.cheer : ALERT, up), bowled && after > 0.3 && after < 2.8 ? Math.abs(Math.sin(after * 6)) * 0.12 : 0)
  drawShadow(context, keeperX, ground, size * 0.26, 0.24)
  drawFigure(context, keeperX, ground, size, watch, KEEPER, -1)

  // Lançador: corrida, salto, braço em círculo e volta a pé.
  {
    const pace = size * 1.85
    const x0 = clock * pace - size * 0.6
    const run = plant(runPose((x0 / (size * 1.65)) * TAU, 0.95), 0.03)
    let x = x0
    let pose = run
    let facing = 1
    if (clock > runTime - 0.3) {
      const local = clock - runTime + 0.3
      const slide = span(local, 0.3, 1.5)
      x = crease - 0.3 * pace + pace * Math.min(local, 0.3) + size * 0.75 * (1 - (1 - slide) ** 2)
      pose = poseAt(local, [[0, run], [0.26, BOUND], [0.36, BOUND], [0.56, LAND], [0.7, LAND], [0.98, FOLLOW], [1.35, FOLLOW], [1.9, POSES.stand]])
      const wheel = span(local, 0.3, 0.98)
      if (wheel > 0 && wheel < 1) pose = withArms(pose, [lerp(-0.3, 0.4 - TAU, wheel), lerp(0.6, 0.05, Math.min(1, wheel * 3))], pose.armR)
      pose = plant(pose, Math.sin(span(local, 0.05, 0.52) * Math.PI) * 0.13)
      const back = local - 2.1
      if (back > 0) {
        facing = lerp(1, -1, smoothstep(back / 0.25))
        x -= back * size * 1.5
        pose = blendPose(pose, plant(runPose(back * 6.2, 0.62)), span(back, 0, 0.3))
      }
    }
    if (x > -size) {
      drawShadow(context, x, ground, size * 0.26, 0.24)
      drawFigure(context, x, ground, size, pose, BOWLER, facing)
      if (clock < release) {
        const hand = handAt(x, ground, size, pose, facing)
        drawBall(context, () => hand, 1, ballSize)
      }
    }
  }

  // Batedor com taco, capacete e giro completo.
  {
    const tap = Math.sin(time * 5) * 0.06 * (clock < release ? 1 : 0)
    const swingEnd = bowled ? hit + 0.12 : hit
    const keys: Array<[number, Pose]> = [[release - 0.25, TAP], [release + 0.35, BACKLIFT], [swingEnd - 0.16, BACKLIFT], [swingEnd + 0.02, STRIKE], [swingEnd + 0.28, FINISH], [swingEnd + 1.1, FINISH], [swingEnd + 1.7, bowled ? SLUMP : POSES.stand], [swingEnd + 2.9, bowled ? SLUMP : POSES.stand], [swingEnd + 3.5, TAP]]
    const angles: Array<[number, number]> = [[release - 0.25, -0.35], [release + 0.35, -2.5], [swingEnd - 0.16, -2.6], [swingEnd + 0.02, 0.35], [swingEnd + 0.28, 3.5], [swingEnd + 1.1, 3.6], [swingEnd + 1.7, bowled ? 0.3 : 2.9], [swingEnd + 2.9, bowled ? 0.3 : 2.9], [swingEnd + 3.5, -0.35]]
    const next = angles.findIndex(([at]) => at > clock)
    const angle = next === 0 ? angles[0][1] : next < 0 ? angles[angles.length - 1][1] : lerp(angles[next - 1][1], angles[next][1], smoothstep(span(clock, angles[next - 1][0], angles[next][0])))
    let pose = poseAt(clock, keys)
    if (!bowled && after > 1.3) pose = blendPose(pose, withArms(POSES.stand, [2.75, 0.1], [-0.4, 0.5]), smoothstep(span(after, 1.3, 1.7)) * (1 - smoothstep(span(after, 2.9, 3.4))))
    pose = plant({ ...pose, armL: [pose.armL[0] + tap, pose.armL[1]] })
    drawShadow(context, batX, ground, size * 0.27, 0.24)
    const hand = handAt(batX, ground, size, pose, -1)
    drawFigure(context, batX, ground, size, pose, BATTER, -1)
    if (after > -0.14 && after < 0.26) {
      context.strokeStyle = 'rgba(255,255,255,0.5)'
      context.lineWidth = size * 0.05
      context.beginPath()
      context.arc(hand.x, hand.y, size * 0.42, Math.PI / 2 + Math.max(-2.4, angle - 1.3), Math.PI / 2 + angle)
      context.stroke()
    }
    context.save()
    context.translate(hand.x, hand.y)
    context.rotate(angle + tap)
    context.fillStyle = '#4a2f1c'
    context.fillRect(-size * 0.016, -size * 0.06, size * 0.032, size * 0.17)
    context.fillStyle = '#e8c48a'
    context.beginPath()
    context.roundRect(-size * 0.044, size * 0.1, size * 0.088, size * 0.36, size * 0.024)
    context.fill()
    context.fillStyle = '#b98a4e'
    context.fillRect(size * 0.012, size * 0.13, size * 0.02, size * 0.3)
    context.restore()
    const hipY = ground - size * 0.5 + pose.hip * size
    const headX = batX - Math.sin(pose.lean) * size * 0.41
    const headY = hipY - Math.cos(pose.lean) * size * 0.41
    context.fillStyle = '#14603a'
    context.beginPath()
    context.arc(headX, headY, size * 0.075, Math.PI, TAU)
    context.fill()
    context.fillRect(headX - size * 0.125, headY - size * 0.018, size * 0.2, size * 0.022)
  }

  // Bola: quique na faixa e depois o destino da jogada.
  if (clock >= release && after < 0) {
    const from = { x: crease + size * 0.2, y: ground - size * 1.02 }
    const bounce = { x: lerp(from.x, contact.x, 0.68), y: ground - ballSize }
    drawBall(context, (u) => u < 0.62
      ? { x: lerp(from.x, bounce.x, u / 0.62), y: lerp(from.y, bounce.y, (u / 0.62) ** 1.6) }
      : { x: lerp(bounce.x, contact.x, (u - 0.62) / 0.38), y: lerp(bounce.y, contact.y, Math.sin(((u - 0.62) / 0.38) * Math.PI * 0.5)) }, clock > hit ? 1 : (clock - release) / (hit - release), ballSize)
    const puff = (clock - release) / (hit - release) - 0.62
    if (puff > 0) drawDust(context, bounce.x, ground, size, puff * 2)
    return
  }
  if (after < 0) return
  if (after < 0.35 && !bowled) drawGlow(context, contact.x, contact.y, size * 0.5, '#fff3b0', 1 - after / 0.35)
  if (outcome === 'six') {
    const u = after / 2.5
    if (u < 1) drawBall(context, (p) => ({ x: lerp(contact.x, width * 0.17, p), y: lerp(contact.y, height * 0.645, p) - Math.sin(p * Math.PI) * height * 0.62 }), u, ballSize * lerp(1.15, 0.8, u))
    else if (after < 3.5) {
      const burst = after - 2.5
      for (let ray = 0; ray < 12; ray += 1) {
        const angle = Math.PI + (ray / 11) * Math.PI
        const reach = (1 - Math.exp(-burst * 4)) * size * 0.75
        context.fillStyle = withAlpha(['#e8573f', '#ffd166', GREEN][ray % 3], 1 - burst)
        context.fillRect(width * 0.17 + Math.cos(angle) * reach - 4, height * 0.64 + Math.sin(angle) * reach + burst * burst * size * 0.4 - 3, 9, 6)
      }
    }
  } else if (outcome === 'huge') {
    // Vem na direção de quem assiste e sai por cima.
    const u = after / 1.5
    if (u < 1) drawBall(context, (p) => ({ x: lerp(contact.x, width * 0.3, p), y: lerp(contact.y, -height * 0.2, p ** 0.86) }), u, ballSize * lerp(1, 5.2, u * u))
  } else if (outcome === 'dive') {
    const u = after / 0.9
    if (u < 1) drawBall(context, (p) => ({ x: lerp(contact.x, catchAt.x - farSize * 0.02, p), y: lerp(contact.y, catchAt.y, p) - Math.sin(p * Math.PI) * height * 0.07 }), u, ballSize * lerp(1, 0.75, u))
  } else {
    const u = Math.min(1, after / 0.12)
    const roll = Math.max(0, after - 0.12)
    const x = lerp(contact.x, width * 0.815, u) + (1 - Math.exp(-roll * 2)) * size * 0.35
    if (after < 2.6) drawBall(context, () => ({ x, y: ground - size * 0.2 * Math.exp(-roll * 4) * Math.abs(Math.cos(roll * 9)) - ballSize }), 1, ballSize, 1 - span(after, 2.1, 2.6))
  }
}

function drawDust(context: Context, x: number, y: number, size: number, life: number) {
  context.fillStyle = `rgba(205,170,110,${Math.max(0, 0.6 * (1 - life))})`
  context.beginPath()
  ;[-0.12, 0, 0.13].forEach((dx, index) => {
    const radius = size * (0.03 + life * 0.07) * (1 + index * 0.15)
    context.moveTo(x + dx * size * (1 + life) + radius, y - life * size * 0.08)
    context.arc(x + dx * size * (1 + life), y - life * size * 0.08, radius, 0, TAU)
  })
  context.fill()
}

/** Suricatos espiam na beira da tela, olham para os lados e se escondem. */
function drawMeerkats(context: Context, width: number, height: number, scale: number, clock: number, time: number) {
  if (clock > 4.6) return
  const count = width < 700 ? 2 : 3
  for (let index = 0; index < count; index += 1) {
    const shown = smoothstep(span(clock, index * 0.18, index * 0.18 + 0.4)) * (1 - smoothstep(span(clock, 3.6 + index * 0.12, 4)))
    if (shown <= 0) continue
    const size = (118 - index * 13) * scale
    const x = width * (width < 700 ? 0.42 : 0.37) + index * 74 * scale
    const look = Math.sin(clock * 3.6 + index * 0.7)
    context.save()
    context.translate(x, height + size * lerp(0.6, -0.08, shown))
    context.fillStyle = '#c49a63'
    context.beginPath()
    context.moveTo(-size * 0.19, size * 0.4)
    context.quadraticCurveTo(-size * 0.24, -size * 0.3, 0, -size * 0.54)
    context.quadraticCurveTo(size * 0.24, -size * 0.3, size * 0.19, size * 0.4)
    context.fill()
    context.fillStyle = '#ecd2a2'
    context.beginPath()
    context.ellipse(look * size * 0.03, -size * 0.05, size * 0.11, size * 0.3, 0, 0, TAU)
    context.fill()
    context.translate(0, -size * 0.6)
    context.rotate(look * 0.12)
    context.fillStyle = '#a47b48'
    context.beginPath()
    context.arc(-size * 0.15, -size * 0.04, size * 0.05, 0, TAU)
    context.arc(size * 0.15, -size * 0.04, size * 0.05, 0, TAU)
    context.fill()
    context.fillStyle = '#d2a970'
    context.beginPath()
    context.ellipse(0, 0, size * 0.165, size * 0.155, 0, 0, TAU)
    context.fill()
    const gaze = look * size * 0.055
    context.fillStyle = '#5a3b24'
    context.beginPath()
    context.ellipse(gaze - size * 0.065, -size * 0.015, size * 0.045, size * 0.05, 0.3, 0, TAU)
    context.ellipse(gaze + size * 0.065, -size * 0.015, size * 0.045, size * 0.05, -0.3, 0, TAU)
    context.fill()
    context.fillStyle = '#ecd2a2'
    context.beginPath()
    context.ellipse(gaze * 1.4, size * 0.07, size * 0.06, size * 0.05, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#1b1210'
    const blink = Math.sin(time * 1.4 + index * 2) > 0.97 ? 0.2 : 1
    context.beginPath()
    context.ellipse(gaze - size * 0.06, -size * 0.015, size * 0.02, size * 0.022 * blink, 0, 0, TAU)
    context.ellipse(gaze + size * 0.06, -size * 0.015, size * 0.02, size * 0.022 * blink, 0, 0, TAU)
    context.ellipse(gaze * 1.5, size * 0.05, size * 0.022, size * 0.016, 0, 0, TAU)
    context.fill()
    context.restore()
  }
}
