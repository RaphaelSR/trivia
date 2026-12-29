import {
  POSES,
  blendPose,
  createClouds,
  createCrowd,
  createFireworks,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  ridgePath,
  runPose,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale } from './scene-utils'
import { drawShadow, drawTumble, handAt, hash, plant, poseAt, span, withArms } from './sports-kit'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>
type Stage = { context: Context; width: number; height: number; scale: number; ball: Sprite }

const GOLD = '#ffc53d'
const kit = (team: 0 | 1, skin: string, number: string, hair = '#1d1410'): FigureStyle => ({
  skin, number, hair,
  shirt: team ? '#1f8f84' : GOLD,
  shorts: team ? '#0f2c3f' : '#1b5a38',
  socks: team ? '#1f8f84' : '#1b5a38',
  numberColor: team ? '#ffffff' : '#14432b',
  shoes: '#14141c',
})
const GOLDS = [kit(0, '#d9a273', '10'), kit(0, '#7b4a2d', '13'), kit(0, '#e9bd94', '7', '#9a5b28'), kit(0, '#5a3724', '4')]
const TEALS = [kit(1, '#e2b18c', '6', '#6b3f1d'), kit(1, '#8f5b3a', '12'), kit(1, '#4f301f', '5')]

const DIVE: Pose = { lean: 0.35, hip: 0, armL: [1.9, 0.2], armR: [1.5, 0.35], legL: [-0.35, -0.4], legR: [-0.05, -0.75] }
const FALL: Pose = { lean: 0.25, hip: 0, armL: [2.1, 0.3], armR: [0.9, 0.9], legL: [0.5, -0.9], legR: [-0.2, -0.6] }
const BIND: Pose = { lean: 1.12, hip: 0, armL: [1.35, 0.25], armR: [1.15, 0.4], legL: [0.75, -0.95], legR: [-0.75, -0.35] }
const LIFT: Pose = { lean: 0.02, hip: 0, armL: [2.75, 0.1], armR: [2.55, 0.15], legL: [0.32, -0.2], legR: [-0.3, -0.15] }
const LIFT_LOW: Pose = { lean: 0.35, hip: 0, armL: [1.1, 0.25], armR: [0.95, 0.3], legL: [0.85, -1.25], legR: [0.1, -0.95] }
const REACH: Pose = { lean: 0.04, hip: 0, armL: [2.95, 0.05], armR: [2.75, 0.1], legL: [0.12, -0.15], legR: [0, -0.22] }
const BACK: Pose = { lean: -0.12, hip: 0, armL: [1.1, 0.3], armR: [-0.9, 0.4], legL: [-1.15, -1.15], legR: [0.22, -0.2] }
const TUCKED: [number, number] = [0.45, 1.75]

/** Fim de tarde na baía australiana: ataque, tackle, ruck, alinhamento e chute entre as traves. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: [GOLD, '#1b7f4c', '#ffffff', '#2ec4b6', '#e08a4a', GOLD], size: 7, rows: 4 })
    const fireworks = createFireworks(random, [GOLD, '#2ec4b6', '#ffffff', '#ff8c5a'])
    const clouds = createClouds(random, '#ffc79a', 6, 'rgba(150,60,80,0.3)')
    const backdrop = createLayer(paintBackdrop, 30)
    const field = createLayer(paintField)
    const branch = createSprite(520, 420, paintEucalyptus)
    const ball = createSprite(60, 40, paintBall, 3)
    const leaves = Array.from({ length: 26 }, () => ({ x: random(), y: random(), speed: 0.03 + random() * 0.05, phase: random() * TAU, size: 0.7 + random() * 0.8 }))
    const birds = Array.from({ length: 7 }, (_, index) => ({ x: index / 7 + random() * 0.08, y: 0.12 + random() * 0.24, size: 0.6 + random() * 0.55, phase: random() * TAU, speed: 0.045 + random() * 0.018 }))

    let time = 0
    let match = 2.4
    let hops = 5
    let party = 0
    let rockets = 0
    let nextRocket = 0
    let oops = 9
    let extraKick = 9
    let viewport: LivingSceneViewport = { width: 1280, height: 720, dpr: 1, density: 1 }

    const attackLength = () => (viewport.width * 1.3) / (300 * viewportScale(viewport)) + 4.5
    // Cada jogada dura até o último jogador sair da tela.
    const lineoutLength = () => 5.1 + (viewport.width * 0.66) / (310 * viewportScale(viewport)) + 0.4
    const conversionLength = () => 4.9 + (viewport.width * 0.33) / (235 * viewportScale(viewport)) + (viewport.width * 0.67) / (352 * viewportScale(viewport))

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.34 * delta)
        oops += delta
        extraKick += delta
        hops += delta
        const before = match
        const tackle = attackLength() * 0.42
        match += delta
        if (before < tackle && match >= tackle) emitAudioEvent?.({ cue: 'impact', x: 0.6, intensity: 0.25 })
        if (match > attackLength() + lineoutLength() + conversionLength()) match = 0
        if (hops > 17) hops = 0
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0) {
          rockets -= 1
          nextRocket = 0.34
          fireworks.launch((0.1 + random() * 0.8) * viewport.width, viewport.height * 0.52, viewport.height * (0.08 + random() * 0.18), 130 + random() * 90)
        }
        fireworks.update(delta)
        birds.forEach((bird) => {
          bird.x -= bird.speed * (1 + party * 0.7) * delta
          if (bird.x < -0.15) bird.x += 1.3
        })
        leaves.forEach((leaf) => {
          leaf.y += leaf.speed * delta
          leaf.x += (0.015 + Math.sin(time + leaf.phase) * 0.012) * delta
          if (leaf.y > 1.05) leaf.y -= 1.1
          if (leaf.x > 1.05) leaf.x -= 1.1
        })
      },
      react(moment) {
        if (moment === 'card-open') birds.forEach((bird) => { bird.phase += 0.8 })
        if (moment === 'wrong') oops = 0
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 1.7 : 1
          rockets = moment === 'game-end' ? 15 : 5
          nextRocket = 0.7
          extraKick = 0
        }
      },
      render(context, view) {
        const { width, height } = view
        const scale = viewportScale(view)
        const drift = Math.sin(time * 0.1)
        const stage: Stage = { context, width, height, scale, ball }

        backdrop.draw(context, view, drift * 6)
        const sunX = width * 0.44 + drift * 6
        const sunY = height * 0.42
        drawGlow(context, sunX, sunY, height * 0.62, '#ff9a4d', 0.5)
        clouds.draw(context, view, time, height * 0.08, height * 0.3, 0.5, scale * 0.9)
        fireworks.draw(context)
        drawWaterGlints(context, 0, height * 0.468, width, height * 0.57, time, '#ffe0a0', 1)
        drawFerry(context, ((time * 0.012 + 0.2) % 1.2 - 0.1) * width, height * 0.515, 62 * scale, time)
        birds.forEach((bird) => drawCockatoo(context, bird.x * width, (bird.y + Math.sin(time * 0.7 + bird.phase) * 0.018) * height, 62 * bird.size * scale, time * 6.2 + bird.phase))

        const standTop = height * 0.55
        crowd.draw(context, 0, standTop, width, time, 0.4 + party * 0.6, Math.max(scale, (height * 0.095) / 70))
        field.draw(context, view)
        drawFlags(context, width, height, scale, time)

        const mob = hops * 175 * scale - 150 * scale
        for (let index = 0; index < 4; index += 1) {
          const size = (index === 2 ? 82 : 128 - index * 7) * scale
          const x = width - mob + index * 146 * scale
          if (x < -size * 2 || x > width + size * 2) continue
          drawKangaroo(context, x, height * (0.705 + index * 0.004), size, hops * 8.4 + index * 1.3, '#a3653a')
        }

        drawPosts(context, width, height, party)
        const phase = match
        const total = attackLength()
        if (phase < total) drawAttack(stage, phase, total)
        else if (phase < total + lineoutLength()) drawLineout(stage, phase - total)
        else drawConversion(stage, phase - total - lineoutLength())
        if (extraKick < 2.4) {
          drawBallFlight(stage, extraKick / 2.1, width * 0.16, height * 1.04)
        }
        if (oops < 5) drawLooseBall(stage, oops)

        const sway = Math.sin(time * 0.6) * 0.02 + Math.sin(time * 1.7) * 0.008
        branch(context, width * 0.035, height * 0.17, 0.96 * scale, sway)
        branch(context, width * 0.975, height * 0.19, 0.9 * scale, -sway, 1, -1)
        leaves.forEach((leaf) => {
          context.save()
          context.translate(leaf.x * width, leaf.y * height)
          context.rotate(Math.sin(time * 1.6 + leaf.phase) * 1.1 + leaf.phase)
          context.fillStyle = 'rgba(150,170,90,0.85)'
          context.beginPath()
          context.ellipse(0, 0, 9 * leaf.size * scale, 2.4 * leaf.size * scale * Math.abs(Math.cos(time * 2 + leaf.phase)) + 0.6, 0, 0, TAU)
          context.fill()
          context.restore()
        })
      },
    }
  },
}

function paintBackdrop(context: Context, view: LivingSceneViewport) {
  const { width, height } = view
  const unit = viewportScale(view)
  const water = height * 0.462
  fillGradient(context, -30, 0, width + 60, water, [[0, '#17375f'], [0.35, '#6d4a77'], [0.65, '#dc7a52'], [1, '#ffd27a']])
  const sunX = width * 0.44
  const sunY = height * 0.42
  context.save()
  context.translate(sunX, sunY)
  for (let ray = 0; ray < 13; ray += 1) {
    const angle = Math.PI + (ray / 12) * Math.PI
    context.fillStyle = 'rgba(255,220,140,0.09)'
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle - 0.06) * width, Math.sin(angle - 0.06) * width)
    context.lineTo(Math.cos(angle + 0.06) * width, Math.sin(angle + 0.06) * width)
    context.fill()
  }
  context.restore()
  context.fillStyle = '#fff0b8'
  context.beginPath()
  context.arc(sunX, sunY, height * 0.062, 0, TAU)
  context.fill()
  ridgePath(context, width + 30, water, height * 0.09, 2.2, 1.3, -30)
  context.fillStyle = '#8c4a62'
  context.fill()
  for (let index = 0; index < 26; index += 1) {
    const x = width * (0.44 + (index / 26) * 0.24)
    const tall = height * (0.03 + hash(index) * 0.08)
    context.fillStyle = index % 2 ? '#5d3459' : '#70405f'
    context.fillRect(x, water - tall, width * 0.0085, tall)
    context.fillStyle = 'rgba(255,214,130,0.85)'
    for (let y = water - tall + 4; y < water - 3; y += 6) if (hash(y + index) > 0.5) context.fillRect(x + 2, y, 2.4, 2.2)
  }
  paintBridge(context, width * 0.12, width * 0.52, water, height * 0.165, unit)
  fillGradient(context, -30, water, width + 60, height * 0.13, [[0, '#ffc06c'], [0.25, '#b7696a'], [1, '#27506d']])
  const path = context.createLinearGradient(sunX - width * 0.1, 0, sunX + width * 0.1, 0)
  path.addColorStop(0, 'rgba(255,236,170,0)')
  path.addColorStop(0.5, 'rgba(255,236,170,0.75)')
  path.addColorStop(1, 'rgba(255,236,170,0)')
  context.fillStyle = path
  context.fillRect(sunX - width * 0.1, water, width * 0.2, height * 0.12)
  paintHall(context, width * (width < 700 ? 0.8 : 0.76), water + height * 0.03, Math.min(height * 0.3, width * 0.34))
}

/** Ponte em arco, com treliça e torres de pedra. */
function paintBridge(context: Context, left: number, right: number, base: number, tall: number, unit: number) {
  const steel = '#3d2947'
  const deck = base - tall * 0.3
  const middle = (left + right) / 2
  const half = (right - left) / 2
  const arc = (u: number, rise: number, foot: number) => ({ x: middle + u * half, y: foot - (1 - u * u) * rise })
  context.strokeStyle = steel
  context.lineWidth = 5 * unit
  ;[[tall * 0.86, base - tall * 0.12], [tall * 0.8, base]].forEach(([rise, foot]) => {
    context.beginPath()
    for (let step = 0; step <= 30; step += 1) {
      const { x, y } = arc(step / 15 - 1, rise, foot)
      context.lineTo(x, y)
    }
    context.stroke()
  })
  context.lineWidth = 2 * unit
  context.beginPath()
  for (let step = 1; step < 30; step += 1) {
    const u = step / 15 - 1
    const upper = arc(u, tall * 0.86, base - tall * 0.12)
    const lower = arc(u, tall * 0.8, base)
    const next = arc(u + 1 / 15, tall * 0.8, base)
    context.moveTo(upper.x, upper.y)
    context.lineTo(lower.x, lower.y)
    context.moveTo(upper.x, upper.y)
    context.lineTo(next.x, next.y)
    if (lower.y < deck) {
      context.moveTo(lower.x, lower.y)
      context.lineTo(lower.x, deck)
    }
  }
  context.stroke()
  context.fillStyle = steel
  context.fillRect(-30, deck, right + half * 0.5 + 30, 6 * unit)
  ;[left, right].forEach((x) => {
    ;[-1, 1].forEach((side) => {
      fillGradient(context, x + side * 9 * unit - 6 * unit, deck - tall * 0.24, 12 * unit, base - deck + tall * 0.24, [[0, '#e0a37c'], [1, '#7a4a5c']])
    })
  })
  for (let x = 0; x < right + half * 0.4; x += 22 * unit) {
    context.fillStyle = '#ffe3a0'
    context.fillRect(x, deck - 3 * unit, 2.4 * unit, 2.4 * unit)
  }
}

/** Sala de concertos de cascas em forma de vela. */
function paintHall(context: Context, x: number, base: number, size: number) {
  context.fillStyle = '#6e4358'
  context.fillRect(x - size * 0.72, base - size * 0.1, size * 1.44, size * 0.12)
  context.fillStyle = '#ffd58a'
  for (let window = 0; window < 24; window += 1) context.fillRect(x - size * 0.68 + window * size * 0.057, base - size * 0.065, size * 0.03, size * 0.04)
  const shell = (foot: number, wide: number, tall: number, dir: number) => {
    const left = x + foot * size
    const w = wide * size * dir
    const y = base - size * 0.1
    const h = tall * size
    const body = context.createLinearGradient(left, 0, left + w, 0)
    body.addColorStop(0, '#fff6e4')
    body.addColorStop(0.55, '#ffd9b0')
    body.addColorStop(1, '#cf8c80')
    context.fillStyle = body
    context.beginPath()
    context.moveTo(left, y)
    context.quadraticCurveTo(left + w * 0.05, y - h * 0.72, left + w * 0.92, y - h)
    context.quadraticCurveTo(left + w * 0.7, y - h * 0.42, left + w * 0.86, y)
    context.closePath()
    context.fill()
    context.strokeStyle = 'rgba(150,80,90,0.35)'
    context.lineWidth = 1
    for (let rib = 1; rib < 5; rib += 1) {
      context.beginPath()
      context.moveTo(left + w * 0.17 * rib, y)
      context.quadraticCurveTo(left + w * (0.1 + 0.14 * rib), y - h * (0.62 - rib * 0.03), left + w * 0.92, y - h)
      context.stroke()
    }
    context.fillStyle = '#7e3f58'
    context.beginPath()
    context.moveTo(left + w * 0.92, y - h)
    context.quadraticCurveTo(left + w * 0.7, y - h * 0.42, left + w * 0.86, y)
    context.lineTo(left + w * 1.02, y)
    context.quadraticCurveTo(left + w * 0.86, y - h * 0.42, left + w * 0.92, y - h)
    context.fill()
  }
  shell(-0.66, 0.26, 0.26, 1)
  shell(-0.5, 0.36, 0.44, 1)
  shell(-0.24, 0.46, 0.66, 1)
  shell(0.66, 0.24, 0.24, -1)
  shell(0.1, 0.36, 0.46, 1)
  shell(0.36, 0.26, 0.3, 1)
}

function paintField(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * 0.655
  context.fillStyle = '#0f3324'
  context.fillRect(0, top - 9, width, 10)
  for (let panel = 0; panel < 14; panel += 1) {
    context.fillStyle = panel % 2 ? '#175a46' : '#1f7f75'
    context.fillRect((panel / 14) * width, top - 16, width / 14, 13)
    context.fillStyle = 'rgba(255,222,140,0.55)'
    context.fillRect((panel / 14 + 0.018) * width, top - 11, width * 0.034, 3)
  }
  fillGradient(context, 0, top, width, height - top, [[0, '#7f9c43'], [0.25, '#4d8a40'], [1, '#1c4f31']])
  const middle = width * 0.5
  for (let stripe = -12; stripe < 12; stripe += 2) {
    context.fillStyle = 'rgba(230,240,120,0.12)'
    context.beginPath()
    context.moveTo(middle + stripe * width * 0.055, top)
    context.lineTo(middle + (stripe + 1) * width * 0.055, top)
    context.lineTo(middle + (stripe + 1) * width * 0.11, height)
    context.lineTo(middle + stripe * width * 0.11, height)
    context.fill()
  }
  context.fillStyle = 'rgba(250,255,240,0.85)'
  context.fillRect(0, height * 0.72, width, 3)
  for (let dash = 0; dash < 16; dash += 1) context.fillRect((dash / 16 + 0.012) * width, height * 0.835, width * 0.032, 4)
  for (let blade = 0; blade < 420; blade += 1) {
    const depth = hash(blade + 40)
    context.fillStyle = blade % 2 ? 'rgba(255,240,150,0.18)' : 'rgba(8,40,24,0.25)'
    context.fillRect(hash(blade) * width, lerp(top + 4, height, depth), 1.6, 3 + depth * 7)
  }
  fillGradient(context, 0, top, width, height * 0.12, [[0, 'rgba(255,190,90,0.3)'], [1, 'rgba(255,190,90,0)']])
}

function paintEucalyptus(context: Context) {
  context.strokeStyle = '#6d4a44'
  context.lineCap = 'round'
  const twigs: Array<[number, number, number, number]> = [[-260, -210, 60, -60], [-120, -140, 160, -160], [-150, -150, -30, 60], [-40, -100, 130, 20], [-230, -120, -140, 90]]
  twigs.forEach(([fromX, fromY, toX, toY], index) => {
    context.lineWidth = 9 - index
    context.beginPath()
    context.moveTo(fromX, fromY)
    context.quadraticCurveTo((fromX + toX) / 2, (fromY + toY) / 2 - 34, toX, toY)
    context.stroke()
  })
  twigs.forEach(([fromX, fromY, toX, toY], twig) => {
    for (let leaf = 0; leaf < 46; leaf += 1) {
      const seed = twig * 60 + leaf
      const u = 0.12 + hash(seed) * 0.92
      const x = lerp(fromX, toX, u) + (hash(seed + 7) - 0.5) * 64
      const y = lerp(fromY, toY, u) - Math.sin(u * Math.PI) * 17 + hash(seed + 13) * 52
      context.save()
      context.translate(x, y)
      context.rotate(1.2 + (hash(seed + 21) - 0.5) * 1.3)
      context.fillStyle = ['#2f5a45', '#487a55', '#7f9a55', '#1f4639', '#c49a4d'][Math.floor(hash(seed + 31) * 5)]
      context.beginPath()
      context.moveTo(-22, 0)
      context.quadraticCurveTo(0, -8, 26, 2)
      context.quadraticCurveTo(0, 8, -22, 0)
      context.fill()
      context.restore()
    }
  })
}

function paintBall(context: Context) {
  const skin = context.createLinearGradient(0, -14, 0, 14)
  skin.addColorStop(0, '#fffaf0')
  skin.addColorStop(1, '#c9b497')
  context.fillStyle = skin
  context.beginPath()
  context.moveTo(-25, 0)
  context.quadraticCurveTo(0, -30, 25, 0)
  context.quadraticCurveTo(0, 30, -25, 0)
  context.fill()
  context.save()
  context.clip()
  context.fillStyle = '#1f8f84'
  context.fillRect(-17, -16, 6, 32)
  context.fillRect(11, -16, 6, 32)
  context.fillStyle = '#e0683c'
  context.fillRect(-7, -2, 14, 3)
  context.restore()
}

function drawFerry(context: Context, x: number, y: number, size: number, time: number) {
  context.save()
  context.translate(x, y + Math.sin(time * 1.3) * 1.5)
  context.fillStyle = '#1d5b48'
  context.beginPath()
  context.moveTo(-size, -size * 0.18)
  context.lineTo(size, -size * 0.18)
  context.lineTo(size * 0.82, size * 0.08)
  context.lineTo(-size * 0.82, size * 0.08)
  context.fill()
  context.fillStyle = '#ffe9bd'
  context.fillRect(-size * 0.72, -size * 0.46, size * 1.44, size * 0.28)
  context.fillRect(-size * 0.3, -size * 0.66, size * 0.6, size * 0.2)
  context.fillStyle = '#5a3a55'
  for (let window = 0; window < 7; window += 1) context.fillRect(-size * 0.64 + window * size * 0.19, -size * 0.39, size * 0.11, size * 0.11)
  context.restore()
}

/** Cacatua branca de crista amarela, com batida de asas em três quadros-chave contínuos. */
function drawCockatoo(context: Context, x: number, y: number, size: number, beat: number) {
  const flap = Math.sin(beat)
  const fold = Math.max(0, -Math.cos(beat)) * 0.3
  context.save()
  context.translate(x, y - flap * size * 0.07)
  context.rotate(0.06)
  const wing = (tone: string, reach: number, back: number) => {
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(-size * 0.16, -size * 0.03)
    context.quadraticCurveTo(-size * 0.12 + back, -flap * size * 0.5 * reach, size * (0.14 + fold) + back, -flap * size * 0.82 * reach)
    context.quadraticCurveTo(size * 0.3 + back, -flap * size * 0.4 * reach, size * 0.22, size * 0.02)
    context.fill()
  }
  wing('#e2c3ae', 0.9, size * 0.08)
  context.fillStyle = '#fff6e8'
  context.beginPath()
  context.moveTo(-size * 0.4, -size * 0.06)
  context.quadraticCurveTo(-size * 0.05, -size * 0.2, size * 0.34, -size * 0.02)
  context.lineTo(size * 0.62, size * 0.02)
  context.lineTo(size * 0.6, size * 0.1)
  context.quadraticCurveTo(0, size * 0.19, -size * 0.36, size * 0.05)
  context.fill()
  context.beginPath()
  context.arc(-size * 0.38, -size * 0.04, size * 0.105, 0, TAU)
  context.fill()
  context.fillStyle = '#ffd23f'
  context.beginPath()
  context.moveTo(-size * 0.42, -size * 0.12)
  context.quadraticCurveTo(-size * 0.32, -size * 0.34, -size * 0.14, -size * 0.3)
  context.quadraticCurveTo(-size * 0.22, -size * 0.2, -size * 0.3, -size * 0.1)
  context.fill()
  context.fillStyle = '#3a2b33'
  context.beginPath()
  context.moveTo(-size * 0.47, -size * 0.07)
  context.quadraticCurveTo(-size * 0.57, -size * 0.03, -size * 0.49, size * 0.04)
  context.lineTo(-size * 0.44, 0)
  context.fill()
  context.fillRect(-size * 0.41, -size * 0.07, size * 0.03, size * 0.03)
  wing('#ffffff', 1, 0)
  context.restore()
}

/** Canguru saltando para a esquerda; a fase controla impulso, voo e pouso. */
function drawKangaroo(context: Context, x: number, ground: number, size: number, beat: number, color: string) {
  const air = Math.max(0, Math.sin(beat))
  const push = Math.max(0, -Math.sin(beat))
  const lean = Math.cos(beat) * 0.13
  drawShadow(context, x, ground, size * (0.42 - air * 0.12), 0.3)
  context.save()
  context.translate(x, ground - size * (0.48 + air * 0.42 - push * 0.08))
  context.scale(-1, 1)
  context.rotate(-lean)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = color
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-size * 0.2, size * 0.06)
  context.quadraticCurveTo(-size * 0.5, size * (0.2 + push * 0.12), -size * 0.92, size * (0.12 - air * 0.12 + push * 0.24))
  context.quadraticCurveTo(-size * 0.5, size * (0.36 + push * 0.08), -size * 0.1, size * 0.22)
  context.fill()
  // Corpo inclinado, pescoço e cabeça.
  context.beginPath()
  context.moveTo(-size * 0.28, size * 0.1)
  context.quadraticCurveTo(-size * 0.2, -size * 0.22, size * 0.18, -size * 0.32)
  context.quadraticCurveTo(size * 0.26, -size * 0.36, size * 0.3, -size * 0.52)
  context.lineTo(size * 0.42, -size * 0.46)
  context.quadraticCurveTo(size * 0.42, -size * 0.2, size * 0.24, -size * 0.06)
  context.quadraticCurveTo(size * 0.08, size * 0.22, -size * 0.12, size * 0.24)
  context.quadraticCurveTo(-size * 0.28, size * 0.24, -size * 0.28, size * 0.1)
  context.fill()
  context.beginPath()
  context.ellipse(size * 0.4, -size * 0.53, size * 0.1, size * 0.075, 0.3, 0, TAU)
  context.ellipse(size * 0.5, -size * 0.48, size * 0.08, size * 0.045, 0.35, 0, TAU)
  context.fill()
  ;[-0.35, 0.05].forEach((angle) => {
    context.beginPath()
    context.ellipse(size * 0.33, -size * 0.67, size * 0.035, size * 0.105, angle, 0, TAU)
    context.fill()
  })
  context.lineWidth = size * 0.055
  context.beginPath()
  context.moveTo(size * 0.24, -size * 0.2)
  context.lineTo(size * 0.36, -size * 0.08)
  context.lineTo(size * 0.42, -size * 0.14)
  context.stroke()
  // Pernas longas: dobradas no impulso, esticadas para trás na saída.
  const knee = { x: size * (0.12 - air * 0.02), y: size * (0.2 + push * 0.02) }
  const ankle = { x: -size * (0.12 + air * 0.22 * Math.max(0, Math.cos(beat)) - air * 0.24 * Math.max(0, -Math.cos(beat))), y: size * (0.4 - push * 0.03) }
  context.lineWidth = size * 0.2
  context.beginPath()
  context.moveTo(-size * 0.1, size * 0.1)
  context.lineTo(knee.x, knee.y)
  context.stroke()
  context.lineWidth = size * 0.075
  context.beginPath()
  context.moveTo(knee.x, knee.y)
  context.lineTo(ankle.x, ankle.y)
  context.lineTo(ankle.x + size * (0.3 - air * 0.06), ankle.y + size * (0.05 + air * 0.1 * Math.cos(beat)))
  context.stroke()
  context.fillStyle = 'rgba(255,214,150,0.55)'
  context.beginPath()
  context.ellipse(size * 0.17, -size * 0.06, size * 0.06, size * 0.2, 0.62, 0, TAU)
  context.fill()
  context.fillStyle = '#1c1014'
  context.beginPath()
  context.arc(size * 0.43, -size * 0.55, size * 0.016, 0, TAU)
  context.arc(size * 0.57, -size * 0.47, size * 0.02, 0, TAU)
  context.fill()
  context.restore()
}

function drawFlags(context: Context, width: number, height: number, scale: number, time: number) {
  for (let index = 0; index < 5; index += 1) {
    const x = width * (0.1 + index * 0.2)
    const y = height * 0.725
    const wave = Math.sin(time * 4 + index) * 4 * scale
    context.strokeStyle = '#fff4dc'
    context.lineWidth = 2.4 * scale
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x, y - 44 * scale)
    context.stroke()
    context.fillStyle = index % 2 ? '#2ec4b6' : GOLD
    context.beginPath()
    context.moveTo(x, y - 44 * scale)
    context.quadraticCurveTo(x + 13 * scale, y - 46 * scale + wave, x + 26 * scale, y - 37 * scale + wave)
    context.lineTo(x, y - 28 * scale)
    context.fill()
  }
}

const postCenter = (width: number) => width * (width < 700 ? 0.7 : 0.66)

/** As traves em H, vistas de frente. */
function drawPosts(context: Context, width: number, height: number, party: number) {
  const middle = postCenter(width)
  const half = Math.min(width * 0.13, height * 0.13)
  const base = height * 0.735
  const thick = Math.max(5, height * 0.011)
  ;[-1, 1].forEach((side) => {
    const x = middle + side * half
    drawShadow(context, x, base, thick * 3)
    const metal = context.createLinearGradient(x - thick / 2, 0, x + thick / 2, 0)
    metal.addColorStop(0, '#fff6df')
    metal.addColorStop(0.5, '#ffe2ae')
    metal.addColorStop(1, '#a9745c')
    context.fillStyle = metal
    context.fillRect(x - thick / 2, height * 0.06, thick, base - height * 0.06)
    fillGradient(context, x - thick * 1.5, base - height * 0.1, thick * 3, height * 0.1, [[0, GOLD], [0.5, '#1f8f84'], [1, '#14564f']])
    if (party > 0.1) drawGlow(context, x, height * 0.2, height * 0.14, GOLD, clamp(party) * 0.4)
  })
  fillGradient(context, middle - half, height * 0.5, half * 2, thick, [[0, '#fff6df'], [1, '#b98568']])
}

/** Corrida, passe para trás, tackle, ruck e nova saída. */
function drawAttack({ context, width, height, scale, ball }: Stage, clock: number, total: number) {
  const size = 188 * scale
  const pace = 300 * scale
  const hit = width * 0.57
  const tackle = (hit + size) / pace
  const row = (index: number) => height * [0.935, 0.885, 0.955, 0.87][index]
  const running = (x: number, seed: number) => plant(runPose((x / (size * 1.7)) * TAU + seed, 1.02), 0.03)
  const after = clock - tackle
  const passAt = tackle * 0.5
  const passing = span(clock, passAt, passAt + 0.5)
  const ruckEnd = 2.7
  const figures: Array<{ y: number; paint: () => void }> = []

  const firstX = clock * pace - size * 0.5 - smoothstep(span(clock, passAt, tackle + 1.2)) * size * 0.5
  const carrierX = clock * pace - size
  const downX = hit + size * 0.42 * Math.sin(span(after, 0, 0.55) * Math.PI * 0.5)
  let ballAt = { x: 0, y: 0, turn: 0 }

  // Quem começa com a bola e passa para trás.
  {
    const settle = smoothstep(span(after, 0.2, 1))
    const x = after < 0.2 ? Math.min(firstX, hit + size * 0.1) : Math.min(firstX, hit - size * 0.55)
    const cruise = running(firstX, 1)
    const holding = 1 - smoothstep(passing * 2)
    const pose = withArms(cruise, [lerp(cruise.armL[0], 0.45, holding), lerp(cruise.armL[1], TUCKED[1], holding)], cruise.armR)
    const swing = Math.sin(span(clock, passAt - 0.25, passAt + 0.35) * Math.PI)
    const shown = blendPose(pose, withArms(pose, [-0.7, 0.3], [-0.5, 0.4]), swing)
    const joined = after > ruckEnd ? plant(blendPose(BIND, POSES.stand, span(after, ruckEnd, ruckEnd + 0.7))) : blendPose(shown, plant({ ...BIND, legL: [0.75 + Math.sin(clock * 9) * 0.18, -0.95] }), settle)
    const away = Math.max(0, after - ruckEnd - 0.6)
    const finalX = x + away * pace * 0.85
    const go = smoothstep(span(after, ruckEnd + 0.4, ruckEnd + 0.9))
    figures.push({ y: row(0), paint: () => drawFigure(context, finalX, row(0), size, blendPose(joined, running(finalX, 1), go), GOLDS[0]) })
    if (clock < passAt) {
      const hand = handAt(finalX, row(0), size, shown)
      ballAt = { x: hand.x + size * 0.02, y: hand.y - size * 0.02, turn: 0.5 }
    } else if (passing < 1) {
      const from = handAt(finalX, row(0), size, shown)
      ballAt = { x: lerp(from.x, carrierX, passing), y: lerp(from.y, row(1) - size * 0.58, passing) - Math.sin(passing * Math.PI) * size * 0.12, turn: clock * 16 }
    }
  }
  // O apoio recebe e é derrubado.
  {
    const y = row(1)
    if (after < 0) {
      const cruise = running(carrierX, 3)
      const ready = smoothstep(span(clock, passAt + 0.2, passAt + 0.55))
      const pose = withArms(cruise, [lerp(cruise.armL[0], 0.45, ready), lerp(cruise.armL[1], TUCKED[1], ready)], cruise.armR)
      figures.push({ y, paint: () => drawFigure(context, carrierX, y, size, pose, GOLDS[1]) })
      if (passing >= 1) {
        const hand = handAt(carrierX, y, size, pose)
        ballAt = { x: hand.x, y: hand.y - size * 0.02, turn: 0.5 }
      }
    } else {
      const down = span(after, 0, 0.55)
      const rise = smoothstep(span(after, ruckEnd, ruckEnd + 0.8))
      const angle = lerp(Math.PI * 0.46 * down * down, 0, rise)
      const bodyY = lerp(y - size * 0.5, y - size * 0.1, down * down * (1 - rise))
      const go = Math.max(0, after - ruckEnd - 0.8)
      const x = downX - size * 0.42 + go * pace * 0.8
      figures.push({ y, paint: () => {
        if (rise < 1) drawTumble(context, x + size * 0.1, bodyY, size, angle, blendPose(FALL, POSES.stand, rise), GOLDS[1])
        else drawFigure(context, x + size * 0.1, y, size, blendPose(POSES.stand, running(x, 3), span(go, 0, 0.35)), GOLDS[1])
      } })
      const free = smoothstep(span(after, 0.25, 0.8))
      ballAt = { x: lerp(x + size * 0.3, hit - size * 0.32, free), y: lerp(bodyY - size * 0.05, y - size * 0.02, free), turn: lerp(0.5, 0.1, free) }
    }
  }
  // Defensor mergulha nas pernas.
  {
    const y = row(1) + 3
    const start = tackle - 0.32
    if (clock < start) {
      const x = hit + size * 0.72 + (start - clock) * pace * 0.82
      figures.push({ y, paint: () => drawFigure(context, x, y, size, running(-x, 2), TEALS[0], -1) })
    } else {
      const fly = span(clock, start, tackle + 0.35)
      const rise = smoothstep(span(after, ruckEnd, ruckEnd + 0.8))
      const angle = -Math.PI * 0.42 * smoothstep(fly * 1.4) * (1 - rise)
      const go = Math.max(0, after - ruckEnd - 0.8)
      const x = lerp(hit + size * 0.72, hit + size * 0.42, fly)
      const bodyY = lerp(y - size * 0.5, y - size * 0.12, fly * fly * (1 - rise))
      figures.push({ y, paint: () => {
        if (rise < 1) drawTumble(context, x, bodyY, size, angle, blendPose(DIVE, POSES.stand, rise), TEALS[0], -1)
        else drawFigure(context, x + go * pace * 0.7, y, size, blendPose(POSES.stand, running(go * pace * 0.7, 2), span(go, 0, 0.35)), TEALS[0], 1)
      } })
    }
  }
  // Ruck: dois de cada lado empurram.
  ;[GOLDS[2], TEALS[1], TEALS[2]].forEach((style, index) => {
    const mine = index === 0
    const dir = mine ? 1 : -1
    const y = row(2) - index * size * 0.045
    const spot = hit + (mine ? -size * 0.2 : size * (0.72 + index * 0.18))
    const arrive = 0.75 + index * 0.12
    const x = after < arrive ? spot - dir * (arrive - after) * pace * 0.95 : spot
    const push = Math.sin(clock * 5 + index) * size * 0.03
    const leave = Math.max(0, after - ruckEnd - 0.35 - index * 0.1)
    const turn = smoothstep(span(after, ruckEnd, ruckEnd + 0.4))
    const engaged = smoothstep(span(after, arrive - 0.25, arrive + 0.1))
    const binding = plant({ ...BIND, legL: [0.75 + Math.sin(clock * 8 + index * 2) * 0.2, -0.95] })
    const moving = leave > 0 ? leave * pace * 0.9 : 0
    const pose = leave > 0 ? blendPose(binding, running(x + moving, index), span(leave, 0, 0.4)) : blendPose(running(x * dir, index), binding, engaged)
    const facing = mine ? 1 : lerp(-1, 1, turn)
    figures.push({ y, paint: () => drawFigure(context, x + (engaged >= 1 ? push : 0) + moving, y, size, pose, style, facing) })
  })
  // O reserva pega a bola do ruck e dispara.
  {
    const y = row(3) + size * 0.05
    const pick = ruckEnd - 0.25
    const wait = hit - size * 0.78
    const x = after < pick ? Math.min(wait, wait - (1.1 - after) * pace) : wait + (after - pick) * pace * 1.12
    const stoop = Math.sin(span(after, pick - 0.55, pick + 0.35) * Math.PI)
    const still = after > 1.1 && after < pick ? 1 : 0
    const run = running(x, 5)
    const held = smoothstep(span(after, pick - 0.1, pick + 0.15))
    const base = still ? plant({ ...POSES.stand, lean: 0.3, legL: [0.4, -0.6], legR: [-0.2, -0.45], armL: [0.7, 0.8] }) : withArms(run, [lerp(run.armL[0], 0.45, held), lerp(run.armL[1], TUCKED[1], held)], run.armR)
    const pose = blendPose(base, plant({ ...BIND, lean: 1.25, armL: [0.5, 0.1] }), stoop)
    figures.push({ y: y + 1, paint: () => drawFigure(context, x, y, size, pose, GOLDS[3]) })
    if (after > pick - 0.1) {
      const hand = handAt(x, y, size, pose)
      ballAt = { x: lerp(ballAt.x, hand.x, held), y: lerp(ballAt.y, hand.y - size * 0.02, held), turn: 0.5 }
    }
  }
  figures.sort((a, b) => a.y - b.y).forEach(({ paint }) => paint())
  if (clock < total) ball(context, ballAt.x, ballAt.y, size * 0.0042, ballAt.turn)
}

/** Alinhamento lateral: dois erguem o saltador, que segura a bola no alto. */
function drawLineout({ context, width, height, scale, ball }: Stage, clock: number) {
  const size = 182 * scale
  const spot = width * 0.34
  const ground = height * 0.93
  const pace = 270 * scale
  const arrive = 1.7
  const leave = 5
  const up = smoothstep(span(clock, 2.35, 2.85)) * (1 - smoothstep(span(clock, 3.9, 4.45)))
  const walkIn = Math.max(0, arrive - clock) * pace
  const walkOut = Math.max(0, clock - leave) * pace * 1.15
  const moving = Math.max(1 - span(clock, arrive - 0.25, arrive + 0.05), span(clock, leave, leave + 0.35))
  const settle = (x: number, seed: number, still: Pose) => blendPose(still, plant(runPose((x / (size * 1.7)) * TAU + seed, 0.95), 0.02), moving)

  ;[0, 1].forEach((team) => {
    const base = spot + team * size * 1.18
    const y = ground - team * size * 0.06
    const lifted = up * (team ? 0.62 : 0.78) * size
    const x = base - walkIn + walkOut
    const styles = team ? TEALS : GOLDS
    const lifting = plant(blendPose(LIFT_LOW, LIFT, up))
    drawShadow(context, x, y + 2, size * 0.55, 0.3)
    drawFigure(context, x + size * 0.32, y - 2, size, settle(x, 2, lifting), styles[2], lerp(-1, 1, smoothstep(Math.max(1 - span(clock, 1.4, 1.7), span(clock, 4.8, 5.1)))))
    const reach = plant(blendPose(LIFT_LOW, REACH, smoothstep(span(clock, 2.2, 2.6)) * (1 - smoothstep(span(clock, 4, 4.5)))))
    const jumper = settle(x, 4, reach)
    drawFigure(context, x, y - lifted, size, jumper, styles[1])
    drawFigure(context, x - size * 0.32, y + 2, size, settle(x, 0, lifting), styles[0])
    if (!team) {
      const hand = handAt(x, y - lifted, size, jumper)
      const thrown = span(clock, 1.95, 2.85)
      const from = { x: -size * 0.3, y: ground - size * 0.8 }
      if (thrown <= 0) return
      const px = lerp(from.x, hand.x, thrown)
      const py = lerp(from.y, hand.y - size * 0.03, thrown) - Math.sin(thrown * Math.PI) * size * 0.55
      ball(context, px, py, size * 0.0042, thrown < 1 ? -0.4 + thrown * 0.6 : 0.3)
    }
  })
}

function drawBallFlight({ context, width, height, scale, ball }: Stage, progress: number, fromX: number, fromY: number) {
  if (progress <= 0 || progress >= 1) return
  const goal = { x: postCenter(width), y: height * 0.27 }
  const at = (u: number) => {
    const eased = 1 - (1 - u) ** 1.7
    return {
      x: lerp(fromX, goal.x + width * 0.03, eased),
      y: lerp(fromY, goal.y + (u > 0.7 ? ((u - 0.7) / 0.3) ** 2 * height * 0.12 : 0), eased) - Math.sin(u * Math.PI) * height * 0.13,
      size: lerp(1.25, 0.26, eased) * scale,
    }
  }
  const alpha = 1 - span(progress, 0.88, 1)
  for (let step = 7; step > 0; step -= 1) {
    const past = at(Math.max(0, progress - step * 0.018))
    context.fillStyle = withAlpha('#fff0c0', (0.2 - step * 0.024) * alpha)
    context.beginPath()
    context.arc(past.x, past.y, 13 * past.size, 0, TAU)
    context.fill()
  }
  const now = at(progress)
  drawGlow(context, now.x, now.y, 46 * now.size, '#ffe39a', 0.5 * alpha)
  ball(context, now.x, now.y, now.size, progress * 26, alpha)
}

/** Chute de conversão: passos, pé de apoio e bola entre as traves. */
function drawConversion({ context, width, height, scale, ball }: Stage, clock: number) {
  const size = 205 * scale
  const ground = height * 0.95
  const tee = width * 0.33
  const pace = 235 * scale
  const setUp = (tee + size * 0.2) / pace
  const wait = setUp + 0.7
  const kick = wait + 0.75
  const style = GOLDS[0]
  const stopX = tee - size * 0.95
  let x = Math.min(stopX, clock * pace - size * 1.15)
  const run = (at: number, effort: number) => plant(runPose((at / (size * 1.6)) * TAU, effort), 0.02)
  let pose = blendPose(run(x, 0.8), plant({ ...POSES.stand, lean: 0.14, armL: [0.4, 0.9], armR: [0.3, 1] }), span(clock, setUp - 0.35, setUp - 0.05))
  if (clock > wait) {
    x = lerp(stopX, tee - size * 0.2, span(clock, wait, kick))
    pose = blendPose(pose, run(x, 0.95), span(clock, wait, wait + 0.15))
    if (clock > kick - 0.24) pose = plant(poseAt(clock, [[kick - 0.24, run(x, 0.95)], [kick - 0.08, BACK], [kick + 0.1, POSES.kick], [kick + 0.5, POSES.kick], [kick + 0.95, POSES.stand], [kick + 1.5, POSES.stand], [kick + 1.8, POSES.cheer]]))
  }
  const away = clock - kick - 2.7
  if (away > 0) {
    x += away * pace * 1.5
    pose = blendPose(pose, withArms(run(x, 0.9), [2.6, 0.2], [2.9, 0.1]), span(away, 0, 0.3))
  }
  if (clock < kick) {
    const shown = smoothstep(span(clock, 0.1, 0.5))
    context.fillStyle = `rgba(224,104,60,${shown})`
    context.fillRect(tee - 9 * scale, ground - 9 * scale, 18 * scale, 9 * scale)
    ball(context, tee, ground - 30 * scale, 0.92 * scale, Math.PI / 2 - 0.15, shown)
  }
  if (x < width + size) {
    drawShadow(context, x, ground + 2, size * 0.26)
    drawFigure(context, x, ground, size, pose, style)
  }
  drawBallFlight({ context, width, height, scale, ball }, (clock - kick) / 2.2, tee, ground - 30 * scale)
}

/** Bola oval escapa e quica torta pelo gramado. */
function drawLooseBall({ context, width, height, scale, ball }: Stage, clock: number) {
  const beat = clock * 1.55
  const bounce = Math.abs(Math.sin(beat * Math.PI)) * (0.55 + 0.45 * Math.sin(Math.floor(beat) * 2.7))
  const x = -60 * scale + clock * width * 0.24
  const y = height * 0.93
  drawShadow(context, x, y + 16 * scale, 34 * scale * (1 - bounce * 0.4))
  ball(context, x, y - Math.max(0.05, bounce) * 130 * scale, 1.5 * scale, clock * 5.2 + Math.sin(beat * 3))
}
