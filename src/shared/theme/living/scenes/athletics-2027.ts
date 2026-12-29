import {
  POSES,
  blendPose,
  createCrowd,
  createFireworks,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  runPose,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale } from './scene-utils'
import { drawShadow, drawTumble, handAt, hash, plant, poseAt, span, withArms } from './sports-kit'

type Context = CanvasRenderingContext2D

const LANES = 5
const FINISH = 0.74
const RUNNERS: FigureStyle[] = [
  { skin: '#7a4a2c', shirt: '#ffd166', shorts: '#1b7f4c', shoes: '#ffffff', number: '4', numberColor: '#1b5a38' },
  { skin: '#e6b48c', shirt: '#4cc3ff', shorts: '#123a73', shoes: '#ffd166', number: '7', hair: '#a8682c' },
  { skin: '#4e2f1e', shirt: '#ffffff', shorts: '#d62f3f', shoes: '#ff6f4d', number: '2', numberColor: '#b01e2f' },
  { skin: '#c98b5e', shirt: '#ff5a48', shorts: '#2a1230', shoes: '#e7ff5e', number: '9' },
]
const HURDLERS: FigureStyle[] = [
  { skin: '#8d5a38', shirt: '#7ee0b5', shorts: '#14503c', shoes: '#ffffff' },
  { skin: '#edc19c', shirt: '#ffb347', shorts: '#4b1c56', shoes: '#ffffff' },
]
const CLEAR_HURDLE: Pose = { lean: 0.62, hip: 0, armL: [-0.7, 0.9], armR: [1.7, 0.25], legL: [1.62, -0.12], legR: [-1.15, -1.45] }
const CARRY_POLE: [number, number] = [0.75, 1.1]
const HANG: Pose = { lean: -0.12, hip: 0, armL: [2.95, 0.05], armR: [2.7, 0.1], legL: [0.5, -0.9], legR: [-0.45, -0.3] }
const TUCK: Pose = { lean: 0.25, hip: 0, armL: [2.85, 0.05], armR: [2.75, 0.1], legL: [0.35, -0.2], legR: [0.25, -0.15] }
const PIKE: Pose = { lean: 0.75, hip: 0, armL: [1.6, 0.1], armR: [2.1, 0.1], legL: [0.75, -0.1], legR: [0.6, -0.15] }
const SPRAWL: Pose = { lean: 0.1, hip: 0, armL: [1.9, 0.2], armR: [-1.7, -0.2], legL: [0.55, -0.6], legR: [0.15, -0.5] }
const DRAW_BACK: Pose = { lean: -0.38, hip: 0, armL: [-1.75, 0.05], armR: [1.5, 0.1], legL: [0.75, -0.15], legR: [-0.4, -0.35] }
const RELEASE: Pose = { lean: 0.42, hip: 0, armL: [2.4, 0.1], armR: [-0.4, 0.5], legL: [0.55, -0.1], legR: [-0.7, -0.35] }
const FOLLOW: Pose = { lean: 0.75, hip: 0, armL: [0.6, 0.2], armR: [-0.9, 0.4], legL: [0.45, -0.55], legR: [-0.8, -0.7] }

/** Atletismo em Pequim: corrida, barreiras, salto com vara e dardo diante do estádio de aço trançado. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: ['#ff6f4d', '#ffd166', '#ffffff', '#c2334f', '#6a3b86', '#f29a4a'], size: 8, rows: 5 })
    const fireworks = createFireworks(random, ['#ffd166', '#ff6f4d', '#ffffff', '#ff9fb2'])
    const backdrop = createLayer(paintBackdrop, 30)
    const stadium = createLayer(paintStadium, 30)
    const ground = createLayer(paintGround)
    const lantern = createSprite(70, 110, paintLantern)
    const flashes = Array.from({ length: 46 }, () => ({ x: random(), y: random(), phase: random() * TAU, rate: 0.6 + random() * 0.8 }))
    const floating = Array.from({ length: 26 }, (_, index) => ({
      x: random(), y: random(), size: 0.22 + random() * 0.36, speed: 0.018 + random() * 0.022, phase: random() * TAU, extra: index > 9,
    }))
    // Distância atrás do líder na entrada e na chegada: a ordem muda e termina apertada.
    const gaps = [[40, 112], [290, 38], [150, 176], [370, 0]]

    let time = 0
    let party = 0
    let race = 0.9
    let hurdles = 1.6
    let field = 0.6
    let photo = 0
    let stumble = 9
    let rockets = 0
    let nextRocket = 0
    let viewport: LivingSceneViewport = { width: 1280, height: 720, dpr: 1, density: 1 }

    const sprintSpeed = () => 430 * viewportScale(viewport)
    const runnerX = (index: number, at: number) => {
      const scale = viewportScale(viewport)
      const [start, end] = gaps[index]
      return at * sprintSpeed() - (100 + lerp(start, end, smoothstep(at / finishTime()))) * scale
    }
    const finishTime = () => (viewport.width * FINISH + 100 * viewportScale(viewport)) / sprintSpeed()
    const raceLength = () => viewport.width / sprintSpeed() + 1.1
    const hurdleLength = () => viewport.width / (300 * viewportScale(viewport)) + 2.4

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.32 * delta)
        photo *= Math.exp(-1.1 * delta)
        stumble += delta
        field += delta
        hurdles += delta
        const before = race
        race += delta
        if (before < finishTime() && race >= finishTime()) {
          photo = 1
          emitAudioEvent?.({ cue: 'race-lap', x: FINISH, intensity: 0.3 })
        }
        if (race > raceLength()) race = 0
        if (hurdles > hurdleLength()) hurdles = 0
        if (field > 18) field = 0
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0) {
          rockets -= 1
          nextRocket = 0.32
          fireworks.launch((0.08 + random() * 0.84) * viewport.width, viewport.height * 0.55, viewport.height * (0.08 + random() * 0.2), 130 + random() * 90)
        }
        fireworks.update(delta)
        floating.forEach((item) => {
          item.y -= item.speed * (1 + party) * delta
          if (item.y < -0.12) item.y += 1.12
        })
      },
      react(moment) {
        if (moment === 'card-open') photo = Math.max(photo, 0.7)
        if (moment === 'wrong') stumble = 0
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 1.6 : 1
          photo = 1
          rockets = moment === 'game-end' ? 16 : 7
          nextRocket = 0
          if (race > finishTime() + 1.6) race = 0
        }
      },
      render(context, view) {
        const { width, height } = view
        const scale = viewportScale(view)
        const drift = Math.sin(time * 0.1)
        const lawn = height * 0.665
        const track = height * 0.735
        const laneY = (lane: number) => track + (height * 1.02 - track) * (lane / LANES) ** 1.22

        backdrop.draw(context, view, drift * 5)
        drawBeams(context, width, height, time, party)
        fireworks.draw(context)
        floating.forEach((item) => {
          const alpha = Math.min(1, item.y * 5, (1.02 - item.y) * 3) * (item.extra ? clamp(party * 1.4) : 0.95)
          if (alpha <= 0.02) return
          const x = (item.x + Math.sin(time * 0.35 + item.phase) * 0.012) * width
          const y = item.y * height * 0.62
          drawGlow(context, x, y, 95 * item.size * scale, '#ff9a4a', 0.75 * alpha)
          lantern(context, x, y, item.size * scale, Math.sin(time * 0.8 + item.phase) * 0.1, alpha)
        })
        stadium.draw(context, view, drift * 11)

        const standTop = height * 0.535
        crowd.draw(context, 0, standTop, width, time, 0.4 + party * 0.6 + photo * 0.2, Math.max(scale, (lawn - standTop) / 105))
        flashes.forEach((flash) => {
          const pulse = Math.max(0, Math.sin(time * flash.rate * (1 + photo) + flash.phase)) ** 14
          if (pulse < 0.04) return
          const x = flash.x * width
          const y = lerp(standTop + 6, lawn - 14 * scale, flash.y)
          drawGlow(context, x, y, (24 + photo * 14) * scale, '#fff3d6', pulse)
        })
        ground.draw(context, view)

        drawVault(context, view, field, 124 * scale)
        drawJavelin(context, view, field - 8.4, 118 * scale)

        // Barreiras na raia do fundo.
        const hurdleSize = 116 * scale
        const hurdleFeet = lerp(laneY(0), laneY(1), 0.6)
        const gap = Math.max(210 * scale, width / 4.6)
        const pass = 300 * scale * hurdles
        for (let x = gap * 0.45, order = 0; x < width + gap; x += gap, order += 1) {
          const fall = smoothstep(span(stumble, order * 0.22, order * 0.22 + 0.45)) * (1 - smoothstep(span(stumble, 3.4, 4.1)))
          drawHurdle(context, x, laneY(0) + 2, laneY(1) - 2, hurdleSize * 0.42, stumble < 5 ? fall : 0)
        }
        HURDLERS.forEach((style, index) => {
          const x = pass - (120 + index * 215) * scale
          const nearest = (Math.round((x - gap * 0.45) / gap) * gap) + gap * 0.45
          const reach = clamp(1 - Math.abs(x - nearest) / (hurdleSize * 0.95))
          const flight = nearest > 0 ? smoothstep(reach * 1.5) : 0
          const lift = nearest > 0 ? 1 - (1 - reach) ** 2 : 0
          const stride = runPose((x / (hurdleSize * 1.75)) * TAU, 1.05)
          const y = hurdleFeet - lift * hurdleSize * 0.2
          drawShadow(context, x, hurdleFeet + 2, hurdleSize * 0.24, 0.32)
          drawFigure(context, x, y, hurdleSize, blendPose(plant(stride, 0.03), CLEAR_HURDLE, flight), style)
        })

        // Linha de chegada, fita e final apertado.
        const finishX = width * FINISH
        drawFinish(context, finishX, laneY(1), height, scale)
        if (photo > 0.05) {
          drawGlow(context, finishX, laneY(2.5), 190 * scale, '#fff0c8', photo * 0.45)
        }
        const taped = race < finishTime() && race > 0.2
        if (taped) drawRibbon(context, finishX, laneY(1) - 88 * scale, finishX - 14 * scale, laneY(LANES) - 110 * scale, scale, time)
        RUNNERS.forEach((style, index) => {
          const size = lerp(134, 192, index / (RUNNERS.length - 1)) * scale
          const x = runnerX(index, race)
          if (x < -size || x > width + size) return
          const y = lerp(laneY(index + 1), laneY(index + 2), 0.62)
          const stride = plant(runPose((x / (size * 1.85)) * TAU + index, 1.12), 0.035)
          const past = (x - finishX) / size
          const dip = clamp(1 - Math.abs(past) / 0.9)
          const joy = index === 3 ? smoothstep((past - 0.5) / 1.2) : 0
          const pose: Pose = { ...stride, lean: stride.lean + dip * 0.42 - joy * 0.22 }
          drawShadow(context, x + size * 0.05, y + 2, size * 0.27, 0.34)
          drawFigure(context, x, y, size, joy > 0 ? blendPose(pose, withArms(pose, [2.6, 0.2], [2.95, 0.15]), joy) : pose, style)
          drawSpeedLines(context, x, y, size, index)
        })
        if (!taped && race < finishTime() + 2.4) {
          const x = runnerX(3, race)
          const size = 192 * scale
          drawTrailingTape(context, x + size * 0.1, laneY(LANES) - size * 0.78, size, time)
        }

        drawGarland(context, width, height, scale, time, lantern)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.72, [
    [0, '#20123e'],
    [0.34, '#5f2456'],
    [0.62, '#c44a4c'],
    [0.84, '#ff9a55'],
    [1, '#ffd08a'],
  ])
  for (let star = 0; star < 60; star += 1) {
    context.fillStyle = `rgba(255,236,220,${0.2 + hash(star) * 0.5})`
    context.fillRect(hash(star + 90) * width, hash(star + 180) * height * 0.24, 1.6, 1.6)
  }
  ;[[0.58, 0.2, 1.4, '#8e3a58'], [0.6, 0.13, 4.2, '#6b2850']].forEach(([base, tall, seed, color]) => {
    ridgePath(context, width + 30, height * Number(base), height * Number(tall), Number(seed), 1.2, -30)
    context.fillStyle = String(color)
    context.fill()
  })
  const unit = viewportScale({ width, height, dpr: 1, density: 1 })
  paintPagoda(context, width * 0.075, height * 0.57, 118 * unit, 6)
  paintPagoda(context, width * 0.935, height * 0.57, 104 * unit, 5)
  if (width > 700) {
    paintPagoda(context, width * 0.17, height * 0.57, 82 * unit, 3)
    paintPagoda(context, width * 0.845, height * 0.57, 78 * unit, 3)
  }
}

function paintPagoda(context: Context, x: number, base: number, size: number, tiers: number) {
  let y = base
  for (let tier = 0; tier < tiers; tier += 1) {
    const half = (size / 2) * (1 - tier * 0.105)
    const wall = size * 0.25
    fillGradient(context, x - half * 0.68, y - wall, half * 1.36, wall, [[0, '#6e1f38'], [1, '#a93a3d']])
    for (let window = -1; window <= 1; window += 1) {
      context.fillStyle = '#ffcf73'
      context.fillRect(x + window * half * 0.4 - half * 0.1, y - wall * 0.72, half * 0.2, wall * 0.5)
    }
    y -= wall
    const eave = half * 0.3
    const tall = size * 0.15
    context.beginPath()
    context.moveTo(x - half - eave * 0.4, y - eave * 0.55)
    context.quadraticCurveTo(x - half * 0.75, y + 3, x, y + 3)
    context.quadraticCurveTo(x + half * 0.75, y + 3, x + half + eave * 0.4, y - eave * 0.55)
    context.quadraticCurveTo(x + half * 0.7, y - tall * 0.5, x + half * 0.55, y - tall)
    context.lineTo(x - half * 0.55, y - tall)
    context.quadraticCurveTo(x - half * 0.7, y - tall * 0.5, x - half - eave * 0.4, y - eave * 0.55)
    context.fillStyle = '#2f1238'
    context.fill()
    context.strokeStyle = '#ff9a55'
    context.lineWidth = 1.4
    context.beginPath()
    context.moveTo(x - half - eave * 0.4, y - eave * 0.55)
    context.quadraticCurveTo(x - half * 0.75, y + 3, x, y + 3)
    context.quadraticCurveTo(x + half * 0.75, y + 3, x + half + eave * 0.4, y - eave * 0.55)
    context.stroke()
    y -= tall * 0.9
  }
  context.fillStyle = '#ffb65c'
  context.beginPath()
  context.moveTo(x - 4, y)
  context.lineTo(x, y - size * 0.3)
  context.lineTo(x + 4, y)
  context.fill()
}

/** A tigela de aço trançado, acesa por dentro. */
function paintStadium(context: Context, { width, height }: LivingSceneViewport) {
  const middle = width / 2
  const half = Math.min(width * 0.46, Math.max(width * 0.37, 230))
  const top = height * 0.215
  const bottom = height * 0.6
  const rim = (side: number) => middle + side * half
  const shape = () => {
    context.beginPath()
    context.moveTo(rim(-1), top + height * 0.02)
    context.bezierCurveTo(middle - half * 0.5, top + height * 0.115, middle + half * 0.5, top + height * 0.115, rim(1), top + height * 0.02)
    context.bezierCurveTo(rim(1.09), top + height * 0.14, rim(0.93), bottom - height * 0.06, rim(0.84), bottom)
    context.lineTo(rim(-0.84), bottom)
    context.bezierCurveTo(rim(-0.93), bottom - height * 0.06, rim(-1.09), top + height * 0.14, rim(-1), top + height * 0.02)
    context.closePath()
  }
  // Borda de trás da abertura.
  context.fillStyle = '#7d2b43'
  context.beginPath()
  context.moveTo(rim(-1), top + height * 0.02)
  context.bezierCurveTo(middle - half * 0.55, top - height * 0.045, middle + half * 0.55, top - height * 0.045, rim(1), top + height * 0.02)
  context.bezierCurveTo(middle + half * 0.5, top + height * 0.115, middle - half * 0.5, top + height * 0.115, rim(-1), top + height * 0.02)
  context.fill()
  context.save()
  context.clip()
  fillGradient(context, 0, top - height * 0.03, width, height * 0.13, [[0, '#35122f'], [0.45, '#a63f45'], [1, '#ffb765']])
  for (let row = 0; row < 7; row += 1) {
    for (let seat = 0; seat < 120; seat += 1) {
      const u = seat / 60 - 1
      const shown = hash(row * 131 + seat)
      if (shown < 0.35) continue
      context.fillStyle = shown > 0.8 ? '#ffe9b8' : shown > 0.6 ? '#ff8d5c' : '#5b1f3c'
      context.fillRect(middle + u * half, top + height * (0.012 * row - 0.024 + (1 - u * u) * 0.012), half * 0.011, height * 0.006)
    }
  }
  context.restore()
  context.save()
  shape()
  context.clip()
  fillGradient(context, 0, top, width, bottom - top, [[0, '#a92f3d'], [0.5, '#ff7a45'], [1, '#ffd27a']])
  const beams = 74
  for (let layer = 0; layer < 2; layer += 1) {
    for (let beam = 0; beam < beams; beam += 1) {
      const from = middle + (hash(beam + layer * 200) * 2.3 - 1.15) * half
      const slant = (hash(beam + layer * 200 + 50) - 0.5) * Math.max(half, height * 0.5) * (beam % 3 ? 0.95 : 2.1)
      const thick = (layer ? 3.4 : 5.2) * (0.7 + hash(beam + 77) * 0.8) * (height / 720)
      context.lineWidth = thick
      context.strokeStyle = layer ? '#d9b3a6' : '#642540'
      context.beginPath()
      context.moveTo(from, top - 10)
      context.lineTo(from + slant, bottom + 10)
      context.stroke()
      if (layer) {
        context.lineWidth = thick * 0.35
        context.strokeStyle = '#fff0dc'
        context.beginPath()
        context.moveTo(from - thick * 0.3, top - 10)
        context.lineTo(from + slant - thick * 0.3, bottom + 10)
        context.stroke()
      }
    }
  }
  fillGradient(context, 0, top, width, bottom - top, [[0, 'rgba(40,12,50,0.5)'], [0.4, 'rgba(40,12,50,0.08)'], [1, 'rgba(255,150,80,0.22)']])
  context.restore()
  context.lineWidth = 7 * (height / 720)
  context.strokeStyle = '#efc7b2'
  context.beginPath()
  context.moveTo(rim(-1), top + height * 0.02)
  context.bezierCurveTo(middle - half * 0.5, top + height * 0.115, middle + half * 0.5, top + height * 0.115, rim(1), top + height * 0.02)
  context.stroke()
  context.lineWidth = 4 * (height / 720)
  context.strokeStyle = '#b77d7c'
  context.beginPath()
  context.moveTo(rim(-1), top + height * 0.02)
  context.bezierCurveTo(middle - half * 0.55, top - height * 0.045, middle + half * 0.55, top - height * 0.045, rim(1), top + height * 0.02)
  context.stroke()
  // Arquibancada escura por trás da torcida.
  fillGradient(context, -30, height * 0.525, width + 60, height * 0.15, [[0, '#4a1a3a'], [1, '#210e25']])
  context.fillStyle = '#ffb65c'
  context.fillRect(-30, height * 0.523, width + 60, 3)
}

function paintGround(context: Context, { width, height }: LivingSceneViewport) {
  const lawn = height * 0.665
  const track = height * 0.735
  context.fillStyle = '#2c1130'
  context.fillRect(0, lawn - 9, width, 11)
  fillGradient(context, 0, lawn, width, track - lawn, [[0, '#2d6b46'], [1, '#4d8b4d']])
  for (let stripe = 0; stripe < 12; stripe += 2) {
    context.fillStyle = 'rgba(255,240,170,0.09)'
    context.fillRect((stripe / 12) * width, lawn, width / 12, track - lawn)
  }
  fillGradient(context, 0, track, width, height - track, [[0, '#a33433'], [0.45, '#c8452f'], [1, '#8e2a2c']])
  const light = context.createRadialGradient(width / 2, track, 0, width / 2, track, width * 0.55)
  light.addColorStop(0, 'rgba(255,190,110,0.36)')
  light.addColorStop(1, 'rgba(255,190,110,0)')
  context.fillStyle = light
  context.fillRect(0, track, width, height - track)
  for (let lane = 0; lane <= LANES; lane += 1) {
    const y = track + (height * 1.02 - track) * (lane / LANES) ** 1.22
    context.fillStyle = 'rgba(255,244,232,0.85)'
    context.fillRect(0, y, width, 1.4 + lane * 0.7)
  }
  for (let speck = 0; speck < 260; speck += 1) {
    context.fillStyle = speck % 2 ? 'rgba(60,8,16,0.2)' : 'rgba(255,190,150,0.16)'
    context.fillRect(hash(speck) * width, lerp(track, height, hash(speck + 400)), 2 + hash(speck + 7) * 5, 1.2)
  }
}

function paintLantern(context: Context) {
  const body = context.createRadialGradient(0, 4, 2, 0, 0, 34)
  body.addColorStop(0, '#ffe08a')
  body.addColorStop(0.45, '#ff6a3a')
  body.addColorStop(1, '#b8182c')
  context.fillStyle = body
  context.beginPath()
  context.ellipse(0, 0, 30, 25, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(120,10,30,0.45)'
  context.lineWidth = 1.4
  ;[10, 21].forEach((rib) => {
    context.beginPath()
    context.ellipse(0, 0, rib, 25, 0, 0, TAU)
    context.stroke()
  })
  context.fillStyle = '#ffd166'
  context.fillRect(-13, -29, 26, 6)
  context.fillRect(-13, 23, 26, 6)
  context.strokeStyle = '#ffd166'
  context.lineWidth = 2
  context.beginPath()
  ;[-6, 0, 6].forEach((x) => {
    context.moveTo(x, 29)
    context.lineTo(x * 1.2, 50)
  })
  context.stroke()
}

function drawBeams(context: Context, width: number, height: number, time: number, party: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let index = 0; index < 4; index += 1) {
    const x = width * (0.2 + index * 0.2)
    const angle = Math.sin(time * (0.22 + index * 0.05) + index * 1.8) * 0.5
    const reach = height * 0.75
    const gradient = context.createLinearGradient(0, height * 0.5, 0, -height * 0.1)
    gradient.addColorStop(0, `rgba(255,205,140,${0.16 + party * 0.12})`)
    gradient.addColorStop(1, 'rgba(255,205,140,0)')
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(x - 5, height * 0.5)
    context.lineTo(x + Math.sin(angle - 0.07) * reach, height * 0.5 - Math.cos(angle - 0.07) * reach)
    context.lineTo(x + Math.sin(angle + 0.07) * reach, height * 0.5 - Math.cos(angle + 0.07) * reach)
    context.lineTo(x + 5, height * 0.5)
    context.fill()
  }
  context.restore()
}

function drawGarland(context: Context, width: number, height: number, scale: number, time: number, lantern: ReturnType<typeof createSprite>) {
  const spans: Array<[number, number, number, number, number]> = [
    [-0.03, 0.05, 0.36, 0.02, 0.17],
    [0.64, 0.02, 1.03, 0.05, 0.17],
  ]
  spans.forEach(([fromX, fromY, toX, toY, sag], order) => {
    const count = width < 700 ? 3 : 5
    const point = (u: number) => ({
      x: lerp(fromX, toX, u) * width + Math.sin(time * 0.7 + order) * 3,
      y: (lerp(fromY, toY, u) + Math.sin(u * Math.PI) * sag * 0.55) * height,
    })
    context.strokeStyle = '#2a0f2a'
    context.lineWidth = 2 * scale
    context.beginPath()
    for (let step = 0; step <= 20; step += 1) {
      const { x, y } = point(step / 20)
      context.lineTo(x, y)
    }
    context.stroke()
    for (let index = 0; index < count; index += 1) {
      const { x, y } = point((index + 0.5) / count)
      const swing = Math.sin(time * 1.2 + index * 1.1 + order) * 0.12
      const size = (0.86 + (index % 2) * 0.22) * scale
      const drop = 30 * size
      drawGlow(context, x - Math.sin(swing) * drop, y + drop, 72 * size, '#ff8a3d', 0.55 + Math.sin(time * 1.7 + index * 2) * 0.1)
      lantern(context, x - Math.sin(swing) * drop, y + drop, size, swing)
    }
  })
}

function drawHurdle(context: Context, x: number, far: number, near: number, tall: number, fall: number) {
  const topX = Math.sin(fall * 1.45) * tall
  const topY = Math.cos(fall * 1.45) * tall
  const lean = -(near - far) * 0.35
  context.lineCap = 'round'
  context.strokeStyle = '#30243c'
  context.lineWidth = Math.max(2, tall * 0.07)
  ;[[x, far], [x + lean, near]].forEach(([postX, postY]) => {
    context.beginPath()
    context.moveTo(postX - tall * 0.42, postY)
    context.lineTo(postX, postY)
    context.lineTo(postX + topX, postY - topY)
    context.stroke()
  })
  const segments = 5
  context.lineCap = 'butt'
  context.lineWidth = tall * 0.24
  for (let index = 0; index < segments; index += 1) {
    context.strokeStyle = index % 2 ? '#ff5a48' : '#ffffff'
    context.beginPath()
    context.moveTo(x + topX + (lean * index) / segments, lerp(far, near, index / segments) - topY)
    context.lineTo(x + topX + (lean * (index + 1)) / segments, lerp(far, near, (index + 1) / segments) - topY)
    context.stroke()
  }
}

function drawFinish(context: Context, x: number, top: number, bottom: number, scale: number) {
  const rows = 12
  for (let row = 0; row < rows; row += 1) {
    const y = lerp(top, bottom, row / rows)
    const tall = (bottom - top) / rows + 0.5
    for (let column = 0; column < 2; column += 1) {
      context.fillStyle = (row + column) % 2 ? 'rgba(38,12,34,0.9)' : '#fff6ea'
      context.fillRect(x + (column * 13 - 13 - row) * scale, y, 13 * scale, tall)
    }
  }
}

function drawRibbon(context: Context, fromX: number, fromY: number, toX: number, toY: number, scale: number, time: number) {
  context.strokeStyle = '#ffd166'
  context.lineWidth = 5 * scale
  context.beginPath()
  context.moveTo(fromX, fromY)
  context.quadraticCurveTo((fromX + toX) / 2 + Math.sin(time * 3) * 7 * scale, (fromY + toY) / 2, toX, toY)
  context.stroke()
}

function drawTrailingTape(context: Context, x: number, y: number, size: number, time: number) {
  context.strokeStyle = '#ffd166'
  context.lineWidth = size * 0.028
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(x, y)
    for (let step = 1; step <= 10; step += 1) {
      const u = step / 10
      context.lineTo(x - u * size * 0.95, y + side * u * size * 0.08 + Math.sin(time * 11 - u * 7 + side) * size * 0.06 * u)
    }
    context.stroke()
  })
}

function drawSpeedLines(context: Context, x: number, y: number, size: number, seed: number) {
  context.fillStyle = 'rgba(255,226,190,0.2)'
  for (let line = 0; line < 4; line += 1) {
    const length = size * (0.35 + hash(seed * 9 + line) * 0.55)
    context.fillRect(x - size * 0.34 - length, y - size * (0.2 + line * 0.19), length, 2)
  }
}

/** Salto com vara: corrida, encaixe, giro de cabeça para baixo e queda no colchão. */
function drawVault(context: Context, { width, height }: LivingSceneViewport, clock: number, size: number) {
  const floor = height * 0.722
  const box = width * 0.25
  const bar = box + size * 0.42
  const barY = floor - size * 2.12
  const style: FigureStyle = { skin: '#dba67c', shirt: '#ffffff', shorts: '#e0334a', shoes: '#ffd166', hair: '#5b2f1a' }
  const mat = floor - size * 0.3

  context.fillStyle = '#3a4fb0'
  context.fillRect(bar + size * 0.02, mat, size * 1.65, size * 0.3)
  context.fillStyle = '#6f86ee'
  context.fillRect(bar + size * 0.02, mat, size * 1.65, size * 0.08)
  context.strokeStyle = '#f1dfe0'
  context.lineWidth = size * 0.035
  ;[[-0.12, 0], [0.12, 0.05]].forEach(([dx, dy]) => {
    context.beginPath()
    context.moveTo(bar + dx * size, floor + dy * size)
    context.lineTo(bar + dx * size, barY - size * 0.2 + dy * size)
    context.stroke()
  })

  const approach = (box + size * 0.9) / (size * 2.3)
  const jump = clock - approach
  const wobble = Math.sin(jump * 22) * Math.exp(-Math.max(0, jump - 1.1) * 2.6) * (jump > 1.1 ? 3 : 0)
  const drawBar = () => {
    context.strokeStyle = '#ffd166'
    context.lineWidth = size * 0.045
    context.beginPath()
    context.moveTo(bar - size * 0.14, barY)
    context.quadraticCurveTo(bar, barY + size * 0.05 + wobble, bar + size * 0.14, barY + size * 0.05)
    context.stroke()
  }
  const drawPole = (fromX: number, fromY: number, toX: number, toY: number, bend: number, alpha = 1) => {
    context.strokeStyle = `rgba(255,236,190,${alpha})`
    context.lineWidth = size * 0.04
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.quadraticCurveTo((fromX + toX) / 2 + bend, (fromY + toY) / 2 - bend * 0.25, toX, toY)
    context.stroke()
  }

  if (jump < 0) {
    drawBar()
    const x = box - size * 0.5 + jump * size * 2.3
    const pose = withArms(plant(runPose((x / (size * 1.6)) * TAU, 0.9), 0.02), CARRY_POLE, [-0.5, 1.5])
    const hand = handAt(x, floor, size, pose)
    const lower = smoothstep(span(jump, -1, 0))
    const angle = lerp(-0.72, 0.36, lower)
    drawPole(hand.x - Math.cos(angle) * size * 0.5, hand.y - Math.sin(angle) * size * 0.5, hand.x + Math.cos(angle) * size * 1.45, hand.y + Math.sin(angle) * size * 1.45, 0)
    drawShadow(context, x, floor + 2, size * 0.25)
    drawFigure(context, x, floor, size, pose, style)
    return
  }
  const rise = smoothstep(span(jump, 0, 1))
  const over = span(jump, 1, 1.35)
  const drop = span(jump, 1.35, 2)
  const crest = barY - size * 0.24
  const away = smoothstep(span(jump, 3.9, 4.2))
  let x = lerp(box - size * 0.5, bar - size * 0.18, rise ** 1.15) + over * size * 0.34 + drop * size * 0.62
  let y = lerp(floor - size * 0.5, crest, Math.sin(rise * Math.PI * 0.5) ** 1.25) + drop * drop * (mat - size * 0.09 - crest)
  let angle = -Math.PI * 0.96 * smoothstep(span(jump, 0.15, 0.95)) + Math.PI * 0.46 * smoothstep(over * 0.5 + drop * 0.5)
  if (drop >= 1) y -= Math.abs(Math.sin(span(jump, 2, 2.6) * Math.PI)) * size * 0.12
  const stand = smoothstep(span(jump, 2.6, 3.2))
  if (stand > 0) {
    angle = lerp(-Math.PI * 0.5, 0, stand)
    y = lerp(mat - size * 0.09, mat - size * 0.5, stand)
  }
  drawPoleRelease()
  if (jump < 3.2) {
    drawTumble(context, x, y, size, angle, poseAt(jump, [[0, HANG], [0.45, HANG], [0.85, TUCK], [1.15, PIKE], [1.6, SPRAWL], [2.6, SPRAWL], [3.2, POSES.stand]]), style)
  } else {
    const jog = Math.max(0, jump - 4.05)
    x += jog * size * 1.7
    const hop = Math.abs(Math.sin((jump - 3.2) * 6)) * (1 - away) * 0.12
    const feet = lerp(mat, floor, smoothstep(span(x, bar + size * 1.5, bar + size * 1.9)))
    if (x < width + size) {
      if (jog > 0.4) drawShadow(context, x, feet + 2, size * 0.22)
      const cheer = blendPose(POSES.stand, plant(POSES.cheer, hop), span(jump, 3.2, 3.45))
      drawFigure(context, x, feet, size, blendPose(cheer, plant(runPose(jog * 7.6, 0.72), 0.01), away), style)
    }
  }
  drawBar()

  function drawPoleRelease() {
    const reach = size * 0.57
    if (jump < 1) {
      drawPole(box, floor, x + Math.sin(angle) * reach, y - Math.cos(angle) * reach, -Math.sin(span(jump, 0, 0.85) * Math.PI) * size * 0.62)
      return
    }
    const fall = span(jump, 1, 2.2)
    if (fall >= 1) return
    const tilt = lerp(0.12, -1.35, fall * fall)
    drawPole(box, floor, box + Math.sin(tilt) * size * 1.75, floor - Math.cos(tilt) * size * 1.75, 0, 1 - span(fall, 0.75, 1))
  }
}

/** Lançamento de dardo da direita para a esquerda, com voo pela tela inteira. */
function drawJavelin(context: Context, { width, height }: LivingSceneViewport, clock: number, size: number) {
  if (clock < 0) return
  const floor = height * 0.722
  const spot = width * 0.86
  const style: FigureStyle = { skin: '#b87950', shirt: '#4cc3ff', shorts: '#1c2b66', shoes: '#ffffff' }
  const run = (width - spot + size) / (size * 1.9)
  const act = clock - run
  const spear = (x: number, y: number, angle: number, alpha = 1) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.globalAlpha *= alpha
    context.strokeStyle = '#fff4d8'
    context.lineWidth = size * 0.036
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(-size * 0.72, 0)
    context.lineTo(size * 0.72, 0)
    context.stroke()
    context.strokeStyle = '#e0334a'
    context.lineWidth = size * 0.055
    context.beginPath()
    context.moveTo(-size * 0.1, 0)
    context.lineTo(size * 0.1, 0)
    context.stroke()
    context.restore()
  }
  const exit = act - 2.1
  if (exit < 6) {
    let x = spot
    let pose: Pose
    let facing = -1
    if (act < 0) {
      x = spot - act * size * 1.9
      pose = withArms(plant(runPose((-x / (size * 1.6)) * TAU, 0.85), 0.02), [2.2, 0.75], [-0.4, 1.2])
    } else if (exit < 0) {
      x = spot - smoothstep(span(act, 0, 0.9)) * size * 0.45
      pose = plant(poseAt(act, [[0, DRAW_BACK], [0.35, DRAW_BACK], [0.55, RELEASE], [0.85, FOLLOW], [1.4, FOLLOW], [2.1, POSES.stand]]))
    } else {
      facing = 1
      x = spot - size * 0.45 + exit * size * 1.2
      pose = plant(runPose(exit * 5.6, 0.6))
    }
    if (x < width + size) {
      drawShadow(context, x, floor + 2, size * 0.24)
      drawFigure(context, x, floor, size, pose, style, facing)
      if (act < 0.52) {
        const hand = handAt(x, floor, size, pose, facing)
        spear(hand.x, hand.y, Math.PI + 0.32)
      }
    }
  }
  const flight = (act - 0.52) / 2.7
  if (flight <= 0 || flight > 2) return
  const u = Math.min(1, flight)
  const fromX = spot - size * 0.8
  const toX = width * 0.1
  const fromY = floor - size * 1.15
  const toY = floor - size * 0.42
  const peak = height * 0.46
  const at = (p: number) => ({ x: lerp(fromX, toX, p), y: lerp(fromY, toY, p) - Math.sin(p * Math.PI) * peak })
  const here = at(u)
  const ahead = at(u + 0.01)
  const heading = Math.atan2(ahead.y - here.y, ahead.x - here.x)
  if (u < 1) {
    context.lineCap = 'round'
    for (let step = 1; step < 12; step += 1) {
      const before = at(Math.max(0, u - step * 0.014))
      const after = at(Math.max(0, u - (step - 1) * 0.014))
      context.strokeStyle = withAlpha(shade('#ffd166', step / 30), (1 - step / 12) * 0.42)
      context.lineWidth = size * 0.03 * (1 - step / 14)
      context.beginPath()
      context.moveTo(before.x, before.y)
      context.lineTo(after.x, after.y)
      context.stroke()
    }
  }
  const quiver = u < 1 ? 0 : Math.sin(act * 30) * Math.exp(-(flight - 1) * 9) * 0.12
  spear(here.x, here.y, heading + quiver, 1 - span(flight, 1.6, 2))
}
