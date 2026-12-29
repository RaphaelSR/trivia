import { createFireworks, createLayer, createSprite, drawGlow, fillGradient, ridgePath, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { accordionPose, bellows, drawPerson, type PersonLook } from './folk-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Hand = readonly [number, number]

const PAPER = ['#ff4d5e', '#ffd23f', '#3fc7f4', '#4fd27a', '#ff8a2b', '#ff6fb5', '#fff3d6']
const STRAW = '#f0c667'
const RAIN = 4.4
const TURN = 7.5

const COUPLES: ReadonlyArray<readonly [PersonLook, PersonLook]> = [
  [
    { skin: '#a86d43', top: '#d8323f', plaid: '#2a1030', bottom: '#33508c', patches: '#ffd23f', scarf: '#ffd23f', hat: 'straw', hatColor: STRAW, moustache: true, shoes: '#4a2a1a' },
    { skin: '#e9bd94', top: '#ff6fb5', plaid: '#ffffff', bottom: '#e9bd94', hair: '#5a2f1a', hairStyle: 'braids', hat: 'straw', hatColor: STRAW, hatBand: '#ff4d5e', shortSleeves: true, shoes: '#c4263a' },
  ],
  [
    { skin: '#e3b48f', top: '#2f9e62', plaid: '#fff3d6', bottom: '#6b4a2f', patches: '#ff4d5e', scarf: '#ff4d5e', hat: 'straw', hatColor: '#e0b14f', hatBand: '#2f7fc1', shoes: '#3a2418' },
    { skin: '#7a4a2c', top: '#ffb52e', plaid: '#d8323f', bottom: '#7a4a2c', hair: '#1c1010', hairStyle: 'braids', hat: 'flowers', hatColor: '#ffd23f', hatBand: '#ff4d5e', shortSleeves: true, shoes: '#7a2f8f' },
  ],
  [
    { skin: '#6f4326', top: '#3f8fd8', plaid: '#ffffff', bottom: '#3d3a5c', patches: '#4fd27a', scarf: '#ff8a2b', hat: 'straw', hatColor: STRAW, hatBand: '#2f9e62', shoes: '#241a1a' },
    { skin: '#d9a273', top: '#36c2a8', plaid: '#fff3d6', bottom: '#d9a273', hair: '#2a1512', hairStyle: 'braids', hat: 'straw', hatColor: '#f7d98a', hatBand: '#ff6fb5', shortSleeves: true, shoes: '#c4263a' },
  ],
]
const SKIRTS = [['#ff6fb5', '#fff3d6', '#ff4d5e', '#ffd23f'], ['#ffb52e', '#d8323f', '#fff3d6', '#2f9e62'], ['#36c2a8', '#ffd23f', '#3f7fd8', '#fff3d6']]
const TRIO: PersonLook[] = [
  { skin: '#a86d43', top: '#fff3d6', vest: '#8a4a24', bottom: '#5b3a26', scarf: '#d8323f', hat: 'leather', hatColor: '#a8642f', hatBand: '#ffe0a0', shoes: '#3a2418', moustache: true },
  { skin: '#e3b48f', top: '#3f8fd8', plaid: '#0f2a55', bottom: '#4a3428', scarf: '#ffd23f', hat: 'leather', hatColor: '#8f5226', hatBand: '#ffe0a0', shoes: '#2a1a14' },
  { skin: '#6f4326', top: '#e8742a', plaid: '#5a1a10', bottom: '#33406b', scarf: '#4fd27a', hat: 'leather', hatColor: '#b8743a', hatBand: '#ffe0a0', shoes: '#2a1a14' },
]
const VENDOR: PersonLook = { skin: '#c98f62', top: '#4fae6a', bottom: '#33406b', apron: '#fff3d6', hair: '#d8d2cc', hairStyle: 'bun', scarf: '#ff4d5e' }

const layout = ({ width, height }: LivingSceneViewport) => (height > width
  ? { fire: [0.76, 0.855], couples: [[0.27, 0.975], [0.73, 0.985]], trio: [0.1, 0.27, 0.44], stage: 0.85, mast: 0.6 }
  : { fire: [0.385, 0.9], couples: [[0.512, 0.945], [0.632, 0.965], [0.752, 0.945]], trio: [0.065, 0.158, 0.25], stage: 0.905, mast: 0.5 })

/** Noite de arraial: fogueira viva, bandeirinhas, balões, quadrilha e trio de forró. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const stars = Array.from({ length: 105 }, () => ({ x: random(), y: random() ** 1.2 * 0.62, size: 0.8 + random() * 1.7, phase: random() * TAU }))
    const fireworks = createFireworks(random, ['#ffd23f', '#ff6f6f', '#5fd0ff', '#7dea9a', '#ffffff'])
    const balloonArt = [['#ff4d5e', '#ffd23f'], ['#3fc7f4', '#fff3d6'], ['#ff8a2b', '#a24be0'], ['#4fd27a', '#ffd23f'], ['#ff6fb5', '#fff3d6']].map((colors) => createSprite(130, 170, (context) => paintBalloon(context, colors)))
    const balloons = Array.from({ length: 8 }, (_, index) => ({
      x: (index * 0.618 + 0.09) % 1, rise: (index * 0.381 + 0.15) % 1, speed: 0.012 + random() * 0.009, size: 0.5 + random() * 0.62, phase: random() * TAU, art: index % 5,
    }))
    const embers = Array.from({ length: 64 }, () => ({ age: random(), speed: 0.16 + random() * 0.24, drift: random() * 2 - 1, phase: random() * TAU, size: 1.2 + random() * 2.2 }))
    const backdrop = createLayer(paintBackdrop, 24)
    const village = createLayer(paintVillage, 24)
    const ground = createLayer(paintGround)

    let time = 0
    let joy = 0
    let rain = 99
    let turn = TURN * 0.35
    let turns = 0
    let nextRocket = 1.2
    let rockets = 0
    let blaze = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        joy *= Math.exp(-0.34 * delta)
        blaze *= Math.exp(-0.6 * delta)
        rain += delta
        turn += delta * (1 + joy * 0.8)
        if (turn >= TURN) {
          turn -= TURN
          turns += 1
        }
        nextRocket -= delta
        if (nextRocket <= 0 && current) {
          const party = rockets > 0
          rockets = Math.max(0, rockets - 1)
          nextRocket = party ? 0.36 : 4.5 + random() * 4
          fireworks.launch((0.06 + random() * 0.88) * current.width, current.height * 0.7, current.height * (0.1 + random() * 0.27), (party ? 180 : 120) * viewportScale(current))
          if (!party) emitAudioEvent?.({ cue: 'flare', x: random(), intensity: 0.2 })
        }
        const lively = 1 + joy * 0.9
        embers.forEach((ember) => {
          ember.age = wrap(ember.age + ember.speed * lively * delta)
        })
        balloons.forEach((balloon) => {
          balloon.rise = wrap(balloon.rise + balloon.speed * (1 + joy * 3) * delta)
        })
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') blaze = Math.max(blaze, 0.5)
        if (moment === 'wrong') rain = 0
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          blaze = 1
          rockets = moment === 'game-end' ? 20 : 6
          nextRocket = 0
          rain = 99
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.4, intensity: 0.35 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const portrait = height > width
        const plan = layout(viewport)
        const pan = Math.sin(time * 0.1)
        const wet = rain < RAIN ? Math.sin(clamp(rain / RAIN) * Math.PI) ** 0.6 : 0
        const fireX = plan.fire[0] * width
        const fireY = plan.fire[1] * height
        const heat = 1 + blaze * 0.3 - wet * 0.34

        backdrop.draw(context, viewport, pan * 3)
        context.fillStyle = '#fff4dc'
        stars.forEach((star) => {
          context.globalAlpha = 0.5 + Math.sin(time * 1.3 + star.phase) * 0.36
          context.fillRect(star.x * width, star.y * height, star.size * scale * 1.15, star.size * scale * 1.15)
        })
        context.globalAlpha = 1
        fireworks.draw(context)
        drawFlags(context, viewport, -0.02, 0.3, 1.02, 0.27, 0.05, 0.56, time, joy, scale, 4)
        balloons.slice(0, portrait ? 6 : 8).forEach((balloon) => {
          const y = lerp(0.8, -0.16, balloon.rise) * height
          const size = balloon.size * scale * lerp(0.55, 1.2, balloon.rise)
          const x = balloon.x * width + Math.sin(time * 0.3 + balloon.phase) * 26 * scale + (balloon.rise - 0.5) * 60 * scale
          const flicker = 0.62 + Math.sin(time * 2.3 + balloon.phase) * 0.12
          drawGlow(context, x, y + 8 * size, 112 * size, '#ff9a3c', 0.5 * flicker)
          balloonArt[balloon.art](context, x, y, size, Math.sin(time * 0.7 + balloon.phase) * 0.07)
          drawGlow(context, x, y + 30 * size, 66 * size, '#ffd067', flicker)
        })
        village.draw(context, viewport, pan * 7)
        ground.draw(context, viewport)

        const breath = 1 + Math.sin(time * 2.1) * 0.025 + Math.sin(time * 3.7) * 0.02
        drawGlow(context, fireX, fireY - 120 * scale, 380 * scale * breath * heat, '#ff7a2b', 0.56)
        context.save()
        context.translate(fireX, fireY + 6 * scale)
        context.scale(1, 0.2)
        drawGlow(context, 0, 0, 560 * scale * breath * heat, '#ffa23f', 0.62)
        context.restore()

        const mastX = plan.mast * width
        const mastTop = height * (portrait ? 0.2 : 0.205)
        drawMast(context, mastX, mastTop, height * 0.8, time, scale)
        drawFlags(context, viewport, -0.02, portrait ? 0.36 : 0.36, plan.mast, mastTop / height + 0.03, 0.075, 0.86, time + 2, joy, scale, 1)
        drawFlags(context, viewport, plan.mast, mastTop / height + 0.03, 1.02, portrait ? 0.38 : 0.35, 0.075, 0.86, time + 4, joy, scale, 3)

        if (!portrait) drawStand(context, width - 128 * scale, height * 0.92, 1.12 * scale, time, joy)
        const duck = wet > 0 ? smoothstep(rain / 0.35) * (1 - smoothstep((rain - 3.2) / 0.5)) : 0
        const trioSize = (portrait ? 172 : 196) * scale
        plan.trio.forEach((u, index) => drawForro(context, u * width, plan.stage * height - 14 * scale, trioSize, index, time, joy))
        drawBonfire(context, fireX, fireY, scale * (portrait ? 0.86 : 1.18), time, heat)

        embers.slice(0, Math.round(embers.length * viewport.density)).forEach((ember) => {
          const fade = Math.sin(ember.age * Math.PI)
          const x = fireX + (ember.drift * (26 + ember.age * 130) + Math.sin(time * 1.7 + ember.phase) * 20 * ember.age) * scale
          const y = fireY - (90 + ember.age * 430 * heat) * scale
          context.fillStyle = withAlpha(ember.age < 0.45 ? '#ffe08a' : '#ff9140', fade * 0.95)
          context.fillRect(x, y, ember.size * scale * 1.5, ember.size * scale * 1.5)
        })
        plan.couples.forEach(([u, v], index) => drawCouple(context, u * width, v * height, 192 * scale, index, time, turn, turns, joy, duck, fireX))

        if (wet > 0) drawRainCloud(context, fireX, height * (portrait ? 0.53 : 0.4), scale, time, wet, fireY)
        drawFlags(context, viewport, -0.03, 0.02, portrait ? 1.03 : 0.52, 0.025, 0.055, 1.2, time + 1, joy, scale, 0)
        if (!portrait) drawFlags(context, viewport, 0.48, 0.025, 1.03, 0.02, 0.055, 1.2, time + 3, joy, scale, 5)
      },
    }
  },
}

/* ── Cenário ──────────────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -24, 0, width + 48, height, [[0, '#070a28'], [0.32, '#171b55'], [0.56, '#3b2f78'], [0.72, '#8a4468'], [0.82, '#c9623c'], [1, '#c9623c']])
  // Via Láctea discreta
  const puffs = Math.max(4, Math.round(width / 85))
  for (let puff = 0; puff < puffs; puff += 1) drawGlow(context, (puff / (puffs - 1)) * width, height * (0.42 - (puff / puffs) * 0.33), height * 0.17, puff % 2 ? '#5a55c8' : '#7a4fb0', 0.13)
  const moon = Math.min(width, height) * 0.046
  const moonX = width * 0.66
  const moonY = height * 0.16
  drawGlow(context, moonX, moonY, moon * 4.4, '#ffe6b0', 0.42)
  context.fillStyle = '#fff0c8'
  context.beginPath()
  context.arc(moonX, moonY, moon, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(220,170,110,0.35)'
  ;[[-0.3, -0.2, 0.22], [0.32, 0.1, 0.16], [-0.05, 0.42, 0.2]].forEach(([dx, dy, radius]) => {
    context.beginPath()
    context.arc(moonX + dx * moon, moonY + dy * moon, radius * moon, 0, TAU)
    context.fill()
  })
}

function paintVillage(context: Context, { width, height }: LivingSceneViewport) {
  const unit = Math.max(0.68, height / 760)
  const base = height * 0.8
  ridgePath(context, width + 24, base, height * 0.21, 1.1, 0.9, -24)
  context.fillStyle = '#3a2a66'
  context.fill()
  ridgePath(context, width + 24, base, height * 0.12, 4.4, 1.2, -24)
  context.fillStyle = '#2b1f52'
  context.fill()
  const house = (u: number, wide: number, tall: number, color: string, door: string) => {
    const x = u * width
    context.fillStyle = color
    context.fillRect(x, base - tall * unit, wide * unit, tall * unit)
    context.fillStyle = '#7a3a34'
    context.beginPath()
    context.moveTo(x - 9 * unit, base - tall * unit + 2)
    context.lineTo(x + 16 * unit, base - (tall + 30) * unit)
    context.lineTo(x + (wide - 16) * unit, base - (tall + 30) * unit)
    context.lineTo(x + (wide + 9) * unit, base - tall * unit + 2)
    context.fill()
    context.fillStyle = door
    context.fillRect(x + wide * 0.42 * unit, base - tall * 0.66 * unit, wide * 0.17 * unit, tall * 0.66 * unit)
    ;[0.12, 0.72].forEach((at) => {
      context.fillStyle = '#ffcf6e'
      context.fillRect(x + wide * at * unit, base - tall * 0.66 * unit, wide * 0.17 * unit, tall * 0.32 * unit)
      context.fillStyle = door
      context.fillRect(x + wide * (at + 0.075) * unit, base - tall * 0.66 * unit, wide * 0.02 * unit, tall * 0.32 * unit)
    })
  }
  house(0.02, 116, 62, '#7b5fa0', '#3f8fd8')
  house(0.17, 98, 56, '#a86a86', '#4fae6a')
  house(0.68, 112, 60, '#8f6aa0', '#ff8a2b')
  house(0.86, 120, 66, '#b0707a', '#3fc7f4')
  // Igrejinha
  const church = width * 0.56
  context.fillStyle = '#c9a3b4'
  context.beginPath()
  context.moveTo(church - 40 * unit, base)
  context.lineTo(church - 40 * unit, base - 84 * unit)
  context.quadraticCurveTo(church - 24 * unit, base - 88 * unit, church - 20 * unit, base - 104 * unit)
  context.quadraticCurveTo(church, base - 128 * unit, church + 20 * unit, base - 104 * unit)
  context.quadraticCurveTo(church + 24 * unit, base - 88 * unit, church + 40 * unit, base - 84 * unit)
  context.lineTo(church + 40 * unit, base)
  context.fill()
  context.fillStyle = '#ffcf6e'
  context.fillRect(church - 2 * unit, base - 146 * unit, 4 * unit, 26 * unit)
  context.fillRect(church - 9 * unit, base - 139 * unit, 18 * unit, 4 * unit)
  ;[[-10, 0, 20, 40], [-28, -50, 11, 18], [17, -50, 11, 18]].forEach(([left, low, wide, tall], index) => {
    context.fillStyle = index ? '#ffcf6e' : '#3a5fb0'
    context.beginPath()
    context.moveTo(church + left * unit, base + low * unit)
    context.lineTo(church + left * unit, base + (low - tall) * unit)
    context.arc(church + (left + wide / 2) * unit, base + (low - tall) * unit, (wide / 2) * unit, Math.PI, TAU)
    context.lineTo(church + (left + wide) * unit, base + low * unit)
    context.fill()
  })
  for (let tree = 0; tree < 15; tree += 1) {
    const x = ((tree * 0.618 + 0.08) % 1) * width
    const radius = (17 + (tree % 4) * 7) * unit
    context.fillStyle = tree % 2 ? '#1f1c48' : '#282257'
    context.beginPath()
    context.arc(x, base - radius * 0.9, radius, 0, TAU)
    context.arc(x + radius * 0.9, base - radius * 0.5, radius * 0.72, 0, TAU)
    context.fill()
  }
}

function paintGround(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const top = height * 0.79
  fillGradient(context, 0, top, width, height - top, [[0, '#7a4340'], [0.25, '#623445'], [1, '#2c1a3f']])
  for (let speck = 0; speck < 170; speck += 1) {
    const t = wrap(Math.sin(speck * 12.9898) * 43758.5)
    context.fillStyle = speck % 3 ? 'rgba(255,190,120,0.13)' : 'rgba(25,8,35,0.22)'
    context.beginPath()
    context.ellipse(wrap(Math.sin(speck * 78.233) * 24634.6) * width, lerp(top + 5, height, t), (6 + t * 18) * scale, (1.5 + t * 3) * scale, 0, 0, TAU)
    context.fill()
  }
  // Cerca de madeira
  context.fillStyle = '#8f5a40'
  for (let x = 0; x < width; x += 54 * scale) context.fillRect(x, top - 34 * scale, 8 * scale, 40 * scale)
  context.fillRect(0, top - 27 * scale, width, 6 * scale)
  context.fillRect(0, top - 12 * scale, width, 6 * scale)
  // Tablado do trio e fardos de palha
  const plan = layout(viewport)
  const left = plan.trio[0] * width - 62 * scale
  const right = plan.trio[2] * width + 58 * scale
  const stage = plan.stage * height - 18 * scale
  context.fillStyle = '#c98548'
  context.beginPath()
  context.moveTo(left + 14 * scale, stage - 6 * scale)
  context.lineTo(right - 14 * scale, stage - 6 * scale)
  context.lineTo(right, stage + 14 * scale)
  context.lineTo(left, stage + 14 * scale)
  context.fill()
  context.fillStyle = '#7d4a2c'
  context.fillRect(left, stage + 14 * scale, right - left, 24 * scale)
  context.fillStyle = 'rgba(40,14,24,0.4)'
  for (let x = left; x < right; x += 30 * scale) context.fillRect(x, stage + 14 * scale, 2.4 * scale, 24 * scale)
  if (width > height) {
    ;[[0.445, 0.845, 0.82], [0.725, 0.84, 0.8]].forEach(([u, v, size]) => paintHay(context, u * width, v * height, size * scale))
  }
}

function paintHay(context: Context, x: number, y: number, size: number) {
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.fillStyle = '#b8822f'
  context.fillRect(-46, -44, 92, 46)
  context.fillStyle = '#e8b64c'
  context.fillRect(-46, -44, 92, 12)
  context.strokeStyle = '#f7d683'
  context.lineWidth = 1.6
  context.beginPath()
  for (let straw = 0; straw < 26; straw += 1) {
    const at = -44 + straw * 3.5
    const low = -28 + ((straw * 17) % 24)
    context.moveTo(at, low)
    context.lineTo(at + 6, low - 5 + (straw % 3) * 3)
  }
  context.stroke()
  context.fillStyle = '#8a4a24'
  ;[-26, 20].forEach((band) => context.fillRect(band, -44, 4, 46))
  context.restore()
}

/** Balão de papel de seda, em gomos. */
function paintBalloon(context: Context, [first, second]: readonly string[]) {
  const gore = (from: number, to: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, -74)
    context.lineTo(from * 54, -14)
    context.lineTo(from * 17, 48)
    context.lineTo(to * 17, 48)
    context.lineTo(to * 54, -14)
    context.fill()
  }
  const edges = [-1, -0.62, -0.2, 0.2, 0.62, 1]
  for (let index = 0; index < 5; index += 1) gore(edges[index], edges[index + 1], shade(index % 2 ? second : first, index === 0 || index === 4 ? -0.24 : 0))
  context.fillStyle = 'rgba(255,246,210,0.45)'
  context.beginPath()
  context.moveTo(-54, -14)
  context.lineTo(54, -14)
  context.lineTo(46, -1)
  context.lineTo(-46, -1)
  context.fill()
  context.fillStyle = shade(first, -0.4)
  context.fillRect(-17, 46, 34, 5)
  context.fillStyle = '#fff2b0'
  context.beginPath()
  context.moveTo(-7, 60)
  context.quadraticCurveTo(-8, 50, 0, 41)
  context.quadraticCurveTo(8, 50, 7, 60)
  context.fill()
  context.strokeStyle = shade(second, -0.1)
  context.lineWidth = 2
  context.beginPath()
  ;[-14, 14].forEach((x) => {
    context.moveTo(x, 51)
    context.quadraticCurveTo(x * 1.3, 66, x, 80)
  })
  context.stroke()
}

/** Varal de bandeirinhas entre dois pontos (frações da tela). */
function drawFlags(context: Context, { width, height }: LivingSceneViewport, fromU: number, fromV: number, toU: number, toV: number, sagV: number, size: number, time: number, joy: number, scale: number, tint: number) {
  const reach = (toU - fromU) * width
  const step = 37 * size * scale
  const count = Math.max(4, Math.round(reach / step))
  const sag = sagV * height * (1 + Math.sin(time * 0.7) * 0.09)
  const at = (t: number) => lerp(fromV, toV, t) * height + sag * 4 * t * (1 - t)
  context.save()
  if (size < 0.7) context.globalAlpha = 0.72
  context.strokeStyle = '#e8cfa0'
  context.lineWidth = Math.max(0.8, 1.7 * size * scale)
  context.beginPath()
  for (let point = 0; point <= 20; point += 1) context.lineTo(fromU * width + (point / 20) * reach, at(point / 20))
  context.stroke()
  const slope = (toV - fromV) * height
  for (let index = 0; index < count; index += 1) {
    const t = (index + 0.5) / count
    const wind = Math.sin(time * 2.1 - index * 0.55) * (0.2 + joy * 0.24) + Math.sin(time * 3.7 + index) * 0.05
    const curl = Math.sin(time * 3 - index * 0.8) * 2.4
    context.save()
    context.translate(fromU * width + t * reach, at(t))
    context.rotate(Math.atan2(slope + sag * 4 * (1 - 2 * t), reach))
    context.transform(size * scale, 0, -wind * size * scale, (1 - Math.abs(wind) * 0.4) * size * scale, 0, 0)
    context.fillStyle = PAPER[(index + tint) % PAPER.length]
    context.beginPath()
    context.moveTo(-14, 0)
    context.lineTo(14, 0)
    context.quadraticCurveTo(14 + curl, 20, 14, 40)
    context.lineTo(0, 27)
    context.lineTo(-14, 40)
    context.quadraticCurveTo(-14 + curl, 20, -14, 0)
    context.fill()
    if (size > 0.7) {
      context.fillStyle = `rgba(255,255,255,${Math.max(0, 0.12 + wind * 0.4)})`
      context.fillRect(-14, 0, 9, 26)
    }
    context.restore()
  }
  context.restore()
}

/** Mastro com a bandeira da festa e fitas. */
function drawMast(context: Context, x: number, top: number, bottom: number, time: number, scale: number) {
  const wide = 8 * scale
  context.fillStyle = '#f3e2c0'
  context.fillRect(x - wide / 2, top, wide, bottom - top)
  context.fillStyle = '#d8323f'
  for (let y = top; y < bottom - 12 * scale; y += 34 * scale) {
    context.beginPath()
    context.moveTo(x - wide / 2, y + 12 * scale)
    context.lineTo(x + wide / 2, y)
    context.lineTo(x + wide / 2, y + 13 * scale)
    context.lineTo(x - wide / 2, y + 25 * scale)
    context.fill()
  }
  const flip = Math.cos(time * 0.8) * 0.28 + 0.72
  context.save()
  context.translate(x, top - 30 * scale)
  context.scale(scale * flip, scale)
  context.fillStyle = '#ffd23f'
  context.fillRect(-31, -34, 62, 66)
  context.fillStyle = '#2f5fc0'
  context.fillRect(-26, -29, 52, 56)
  context.fillStyle = '#fff3d6'
  context.beginPath()
  for (let point = 0; point < 10; point += 1) {
    const reach = point % 2 ? 8 : 19
    context.lineTo(Math.sin((point / 10) * TAU) * reach, -1 - Math.cos((point / 10) * TAU) * reach)
  }
  context.fill()
  context.restore()
  ;['#ff4d5e', '#4fd27a', '#3fc7f4'].forEach((color, index) => {
    context.strokeStyle = color
    context.lineWidth = 4 * scale
    context.beginPath()
    context.moveTo(x, top + 4 * scale)
    for (let step = 1; step <= 8; step += 1) context.lineTo(x + (index - 1) * step * 4 * scale + Math.sin(time * 3 - step * 0.7 + index) * step * 1.5 * scale, top + (4 + step * 9) * scale)
    context.stroke()
  })
}

/* ── Fogueira ─────────────────────────────────────────────────────────────── */

/** Uma camada de labaredas: cada ponta sobe, torce e se recolhe no próprio tempo. */
function flameLayer(context: Context, half: number, tall: number, tips: number, time: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-half, 0)
  let lastX = -half
  let lastY = 0
  for (let tip = 0; tip < tips; tip += 1) {
    const u = (tip + 0.5) / tips
    const envelope = Math.sin(u * Math.PI) ** 0.8
    const life = 0.72 + Math.sin(time * (2.3 + tip * 0.37) + tip * 2.1) * 0.17 + Math.sin(time * (4.9 - tip * 0.23) + tip * 4.7) * 0.11
    const tipX = lerp(-half, half, u) * 0.72 + Math.sin(time * 2.6 + tip * 1.7) * half * 0.13
    const tipY = -tall * envelope * life
    const nextX = lerp(-half, half, (tip + 1) / tips)
    const valley = tip === tips - 1 ? 0 : -tall * Math.sin(((tip + 1) / tips) * Math.PI) * (0.36 + Math.sin(time * 3.1 + tip * 2.9) * 0.07)
    const bend = Math.sin(time * 3.4 + tip * 2.3) * half * 0.12
    context.bezierCurveTo(lastX - half * 0.1, lerp(lastY, tipY, 0.45), tipX - bend - half * 0.17, lerp(lastY, tipY, 0.62), tipX, tipY)
    context.bezierCurveTo(tipX + bend + half * 0.19, lerp(tipY, valley, 0.38), nextX + half * 0.1, lerp(tipY, valley, 0.55), nextX, valley)
    lastX = nextX
    lastY = valley
  }
  context.quadraticCurveTo(0, tall * 0.1, -half, 0)
  context.fill()
}

function drawBonfire(context: Context, x: number, y: number, scale: number, time: number, heat: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = 'rgba(20,6,20,0.5)'
  context.beginPath()
  context.ellipse(0, 4, 122, 15, 0, 0, TAU)
  context.fill()
  const log = (left: number, low: number, wide: number, tone: string) => {
    context.fillStyle = tone
    context.fillRect(left, low - 17, wide, 17)
    context.fillStyle = 'rgba(255,170,80,0.55)'
    context.fillRect(left, low - 17, wide, 3.4)
    ;[left, left + wide].forEach((end) => {
      context.fillStyle = '#e0a060'
      context.beginPath()
      context.ellipse(end, low - 8.5, 5, 8.5, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#9c5a30'
      context.beginPath()
      context.ellipse(end, low - 8.5, 2.4, 4.4, 0, 0, TAU)
      context.fill()
    })
  }
  const stub = (at: number, low: number) => {
    context.fillStyle = '#d3925a'
    context.beginPath()
    context.arc(at, low - 9, 9, 0, TAU)
    context.fill()
    context.fillStyle = '#8a4a28'
    context.beginPath()
    context.arc(at, low - 9, 4.6, 0, TAU)
    context.fill()
  }
  // Troncos de trás, chama, troncos da frente: o fogo nasce de dentro da pilha
  ;[0, 1, 2].forEach((level) => log(-70 + level * 9, -20 - level * 34, 140 - level * 18, '#54281f'))
  drawGlow(context, 0, -70, 150 * heat, '#ffb03a', 0.75)
  context.save()
  context.translate(0, -22)
  flameLayer(context, 74, 268 * heat, 6, time, '#e23a1c')
  flameLayer(context, 60, 212 * heat, 5, time * 1.12 + 3, '#ff7a1c')
  flameLayer(context, 48, 150 * heat, 4, time * 1.25 + 7, '#ffb52b')
  flameLayer(context, 29, 92 * heat, 3, time * 1.4 + 1, '#fff0a0')
  context.restore()
  // Línguas soltas que se desprendem
  for (let lick = 0; lick < 5; lick += 1) {
    const age = wrap(time * 0.62 + lick * 0.2)
    const size = (1 - age) * Math.min(1, age * 5) * 15
    const at = Math.sin(lick * 2.4 + Math.floor(time * 0.62 + lick * 0.2) * 1.9) * 34 + Math.sin(time * 3 + lick) * 7
    const high = -(190 + age * 170) * heat
    context.fillStyle = age < 0.5 ? '#ff8a24' : '#e8481f'
    context.beginPath()
    context.moveTo(at, high - size * 1.8)
    context.quadraticCurveTo(at + size, high, at, high + size * 0.8)
    context.quadraticCurveTo(at - size, high, at, high - size * 1.8)
    context.fill()
  }
  ;[0, 1, 2].forEach((level) => {
    const low = -level * 34
    log(-84 + level * 10, low, 168 - level * 20, level % 2 ? '#7a3f26' : '#8a4a2b')
    ;[-1, 1].forEach((side) => stub(side * (62 - level * 9), low - 17))
  })
  drawGlow(context, 0, -34, 95 + Math.sin(time * 4.4) * 5, '#ff8a2b', 0.5)
  context.restore()
}

/** Nuvenzinha da "olha a chuva": chega, pinga em cima da fogueira e desiste. */
function drawRainCloud(context: Context, x: number, y: number, scale: number, time: number, amount: number, floor: number) {
  context.save()
  context.globalAlpha = amount
  context.strokeStyle = '#9fd8ff'
  context.lineWidth = 2.4 * scale
  context.lineCap = 'round'
  context.beginPath()
  for (let drop = 0; drop < 26; drop += 1) {
    const t = wrap(time * 1.25 + drop * 0.618)
    const dropX = x + (((drop * 0.7548) % 1) - 0.5) * 210 * scale - t * 10 * scale
    const dropY = lerp(y + 22 * scale, floor - 40 * scale, t)
    context.moveTo(dropX, dropY)
    context.lineTo(dropX - 2 * scale, dropY + 15 * scale)
  }
  context.stroke()
  const bob = Math.sin(time * 1.8) * 5 * scale
  ;[['#5d6aa8', 7], ['#8d9bd4', 0]].forEach(([color, shift]) => {
    context.fillStyle = String(color)
    context.beginPath()
    ;[[-84, 6, 32], [-44, -16, 43], [8, -28, 52], [56, -10, 41], [90, 8, 29]].forEach(([dx, dy, radius]) => {
      context.moveTo(x + (dx + radius) * scale, y + bob + (dy + Number(shift)) * scale)
      context.arc(x + dx * scale, y + bob + (dy + Number(shift)) * scale, radius * scale, 0, TAU)
    })
    context.fill()
  })
  context.restore()
}

/* ── Gente ────────────────────────────────────────────────────────────────── */

function drawShadow(context: Context, x: number, y: number, radius: number, lean = 0) {
  context.fillStyle = 'rgba(16,5,28,0.42)'
  context.beginPath()
  context.ellipse(x + lean * radius * 0.5, y, radius * (1 + Math.abs(lean) * 0.3), radius * 0.14, 0, 0, TAU)
  context.fill()
}

function drawCouple(context: Context, x: number, y: number, size: number, index: number, time: number, turn: number, turns: number, joy: number, duck: number, fireX: number) {
  const unit = size / 100
  const beat = time * (4.6 + joy * 1.8) + index * 0.5
  // Balancê de mãos dadas e, no fim do ciclo, uma volta completa trocando de lado
  const local = clamp((turn - 3.6 - index * 0.35) / 2.9)
  const spin = (turns + smoothstep(local)) * Math.PI + Math.sin(beat * 0.5) * 0.13 * (1 - duck)
  const whirl = Math.sin(local * Math.PI)
  const swing = Math.sin(beat * 0.5) * 7 * unit * (1 - duck)
  const apart = 23 - whirl * 3 - duck * 2
  const partners = [0, 1].map((who) => {
    const angle = spin + who * Math.PI
    return { who, across: -Math.cos(angle), depth: Math.sin(angle) }
  }).sort((a, b) => a.depth - b.depth)

  partners.forEach(({ who, across, depth }) => {
    const px = x + swing + across * apart * unit
    const py = y + depth * 7 * unit
    const toward = -across
    const lift = Math.max(0, Math.sin(beat + who * Math.PI))
    const hop = Math.abs(Math.sin(beat)) * (1.6 + joy * 4) * (1 - duck)
    const link: Hand = [toward * apart, -58 - whirl * 20 - joy * 14 + Math.sin(beat) * 2.5]
    const free = (side: number): Hand => (who
      ? [side * (20 + whirl * 5), -43 - whirl * 9 - Math.max(0, Math.sin(beat * 0.5)) * 7]
      : [side * (15 + joy * 9), lerp(-49, -95 + Math.sin(beat * 2) * 3, joy)])
    const cover = (side: number): Hand => [side * 9, -91 + Math.sin(time * 9 + side) * 1.2]
    const hand = (side: number): Hand => {
      const joined = smoothstep(0.5 + toward * side * 1.5)
      const from = free(side)
      const shield = cover(side)
      return [lerp(lerp(from[0], link[0], joined), shield[0], duck), lerp(lerp(from[1], link[1], joined), shield[1], duck)]
    }
    drawShadow(context, px, py + 2, size * (who ? 0.21 : 0.16), Math.sign(px - fireX) * 0.6)
    drawPerson(context, px, py - hop * unit, size * (who ? 0.94 : 1), COUPLES[index][who], {
      hands: [hand(-1), hand(1)],
      feet: [[-5.5 + Math.sin(beat * 0.5) * 2, hop - lift * 4.5], [5.5 + Math.sin(beat * 0.5) * 2, hop - Math.max(0, -Math.sin(beat + who * Math.PI)) * 4.5]],
      crouch: 1.5 + Math.abs(Math.cos(beat)) * 1.5 + duck * 12,
      lean: Math.sin(beat * 0.5) * 0.09 * (1 - duck) - across * joy * 0.06,
      tilt: Math.sin(beat * 0.5 + 0.8) * 0.12,
      look: toward * 0.85,
      sing: duck > 0.3 ? 0.9 : joy > 0.25 ? 0.5 : 0,
      blink: wrap(time + index * 1.3 + who * 0.9, 3.5) < 0.13,
      skirt: who ? { colors: SKIRTS[index], length: 34 - whirl * 3, flare: 21 + whirl * 9 + joy * 5, turn: beat * 0.6 + spin * 6, swing: -Math.sin(beat * 0.5) * 5 } : undefined,
    })
  })
}

function drawForro(context: Context, x: number, y: number, size: number, index: number, time: number, joy: number) {
  const beat = time * (4.6 + joy * 1.8) + index * 0.4
  const crouch = 1.5 + Math.abs(Math.sin(beat)) * (2 + joy * 2)
  const base = {
    crouch,
    feet: [[-7, 0], [7, -Math.max(0, Math.sin(beat)) * 4]] as const,
    lean: Math.sin(beat * 0.5) * 0.08,
    tilt: Math.sin(beat * 0.5 + 0.8) * 0.12,
    blink: wrap(time + index * 1.2, 3.8) < 0.13,
  }
  drawShadow(context, x, y + 2, size * 0.2)
  if (index === 1) {
    drawPerson(context, x, y, size, TRIO[1], { ...base, ...accordionPose(bellows(time, 2.6 + joy), '#d8323f', crouch), look: 0.3, sing: 0.25 + Math.max(0, Math.sin(time * 3.1)) * 0.6 })
    return
  }
  if (index === 0) {
    // Zabumba: maceta por cima no tempo forte, bacalhau por baixo no contratempo
    const strike = Math.max(0, Math.sin(beat)) ** 3
    const answer = Math.max(0, Math.sin(beat * 2 + 1.6)) ** 3
    const mallet: Hand = [12, -76 + crouch + strike * 13]
    const stick: Hand = [-17, -52 + crouch + answer * 4]
    drawPerson(context, x, y, size, TRIO[0], {
      ...base,
      look: 0.7,
      hands: [stick, mallet],
      prop(target) {
        const middle = -46 + crouch
        target.strokeStyle = '#5b3018'
        target.lineWidth = 2
        target.beginPath()
        target.moveTo(-7, -76 + crouch)
        target.lineTo(13, middle)
        target.stroke()
        target.fillStyle = '#2f7fc1'
        target.fillRect(-15, middle - 6, 30, 16)
        target.fillStyle = '#ffd23f'
        for (let mark = -12; mark < 14; mark += 7) {
          target.beginPath()
          target.moveTo(mark - 3, middle + 2)
          target.lineTo(mark, middle - 4)
          target.lineTo(mark + 3, middle + 2)
          target.lineTo(mark, middle + 8)
          target.fill()
        }
        ;[[middle + 10, '#d8323f', 5], [middle - 6, '#d8323f', 5.4], [middle - 6.6 + strike * 0.8, '#fff3d6', 4.2]].forEach(([at, color, thick]) => {
          target.fillStyle = String(color)
          target.beginPath()
          target.ellipse(0, Number(at), 15.6, Number(thick), 0, 0, TAU)
          target.fill()
        })
        target.strokeStyle = '#e8c07a'
        target.lineWidth = 1.6
        target.beginPath()
        target.moveTo(mallet[0], mallet[1])
        target.lineTo(3, -65 + crouch + strike * 12)
        target.moveTo(stick[0], stick[1])
        target.lineTo(-6, middle + 13 - answer * 2)
        target.stroke()
        target.fillStyle = '#fff3d6'
        target.beginPath()
        target.arc(3, -65 + crouch + strike * 12, 3, 0, TAU)
        target.fill()
      },
    })
    return
  }
  // Triângulo pendurado na mão, batido por dentro
  const tap = Math.sin(time * (9.2 + joy * 3.6))
  const hold: Hand = [-13, -78 + crouch]
  const beater: Hand = [6 + tap * 2.4, -66 + crouch + tap * 2]
  drawPerson(context, x, y, size, TRIO[2], {
    ...base,
    look: -0.6,
    sing: Math.max(0, Math.sin(time * 3.1 + 0.5)) * 0.6,
    hands: [hold, beater],
    prop(target) {
      const shake = tap * 0.05
      target.save()
      target.translate(hold[0], hold[1] + 1)
      target.rotate(shake)
      target.strokeStyle = '#eef3ff'
      target.lineWidth = 1.9
      target.beginPath()
      target.moveTo(1, 3)
      target.lineTo(10, 20)
      target.lineTo(-10, 20)
      target.lineTo(-1, 3)
      target.stroke()
      target.restore()
      target.strokeStyle = '#d6def2'
      target.lineWidth = 1.4
      target.beginPath()
      target.moveTo(beater[0], beater[1])
      target.lineTo(-7 + tap * 1.6, -61 + crouch)
      target.stroke()
    },
  })
  const unit = size / 100
  const ring = Math.max(0, tap)
  context.strokeStyle = `rgba(255,240,190,${ring * 0.75})`
  context.lineWidth = 2
  ;[15, 20].forEach((radius) => {
    context.beginPath()
    context.arc(x - 13 * unit, y - (64 - crouch) * unit, radius * unit, Math.PI * 0.85, Math.PI * 1.15)
    context.stroke()
  })
}

/** Barraca de milho e quitutes, com o tacho fumegando. */
function drawStand(context: Context, x: number, y: number, size: number, time: number, joy: number) {
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  drawGlow(context, 0, -120, 190, '#ff9a3c', 0.4)
  context.fillStyle = '#5b2f3a'
  context.fillRect(-104, -190, 208, 190)
  context.fillStyle = '#8f5230'
  ;[-108, 100].forEach((post) => context.fillRect(post, -206, 9, 208))
  drawPerson(context, -20, 6, 172, VENDOR, {
    hands: [[-14, -52], [24, -88 - joy * 6 + Math.sin(time * (3.4 + joy * 4)) * 5]],
    tilt: Math.sin(time * 1.7) * 0.09,
    lean: Math.sin(time * 1.7) * 0.04,
    look: -0.5,
    sing: Math.max(0, Math.sin(time * 1.3)) * 0.6,
    blink: wrap(time, 4.2) < 0.14,
    prop(target) {
      paintCorn(target, 24, -96 - joy * 6 + Math.sin(time * (3.4 + joy * 4)) * 5, 0.36, 0.1)
    },
  })
  // Tacho com vapor
  for (let puff = 0; puff < 4; puff += 1) {
    const age = wrap(time * 0.32 + puff / 4)
    drawGlow(context, 58 + Math.sin(time + puff * 2) * 9, -100 - age * 78, 13 + age * 24, '#ffe9d0', Math.sin(age * Math.PI) * 0.36, false)
  }
  context.fillStyle = '#c9773a'
  context.beginPath()
  context.ellipse(58, -92, 32, 21, 0, 0, Math.PI)
  context.fill()
  context.fillStyle = '#ffe08a'
  context.beginPath()
  context.ellipse(58, -92, 32, 7, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#b8703c'
  context.fillRect(-114, -76, 228, 12)
  for (let stripe = 0; stripe < 12; stripe += 1) {
    context.fillStyle = stripe % 2 ? '#fff3d6' : '#d8323f'
    context.fillRect(-108 + stripe * 18, -64, 18, 66)
  }
  ;[[-88, -86, 0.2], [-68, -86, -0.15], [-78, -102, 0.05], [8, -86, 0.25]].forEach(([dx, dy, angle]) => paintCorn(context, dx, dy, 0.92, angle + Math.PI / 2))
  // Cobertura de palha
  ;[[-206, '#a86f2c', 126], [-222, '#cf9440', 116], [-238, '#efc067', 100]].forEach(([base, color, half]) => {
    const low = Number(base)
    const wide = Number(half)
    context.fillStyle = String(color)
    context.beginPath()
    context.moveTo(-wide * 0.72, low - 28)
    context.lineTo(wide * 0.72, low - 28)
    context.lineTo(wide, low + 6)
    for (let tuft = 15; tuft >= 0; tuft -= 1) context.lineTo(-wide + (tuft / 15) * wide * 2 + Math.sin(time * 1.6 + tuft) * 1.2, low + (tuft % 2 ? 17 : 6))
    context.fill()
  })
  for (let lamp = 0; lamp < 6; lamp += 1) {
    const at = -92 + lamp * 37
    const swing = Math.sin(time * 1.5 + lamp) * 2
    drawGlow(context, at + swing, -178, 26, PAPER[lamp], 0.65)
    context.fillStyle = PAPER[lamp]
    context.beginPath()
    context.ellipse(at + swing, -178, 7, 8.5, 0, 0, TAU)
    context.fill()
  }
  context.restore()
}

function paintCorn(context: Context, x: number, y: number, size: number, angle: number) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.scale(size, size)
  context.fillStyle = '#ffd23f'
  context.beginPath()
  context.ellipse(0, -4, 8.5, 23, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#e8a01f'
  for (let row = -20; row < 14; row += 5) for (let grain = -4; grain <= 4; grain += 4) context.fillRect(grain - 0.8, row, 1.6, 2.6)
  context.fillStyle = '#5fae4c'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(0, 23)
    context.quadraticCurveTo(side * 19, 12, side * 11, -12)
    context.quadraticCurveTo(side * 4, 4, 0, 23)
    context.fill()
  })
  context.restore()
}
