import {
  POSES,
  blendPose,
  createClouds,
  createFalling,
  createFlag,
  createLayer,
  createSprite,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  ridgePath,
  shade,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { drawActor, drawBall, drawPonytail, drawShadow, festiveScale, paintBrazil } from './festive-figures'
import { TAU, clamp, lerp, smoothstep } from './scene-utils'

type Context = CanvasRenderingContext2D
type Bird = { x: number; y: number; speed: number; size: number; phase: number; scarlet: boolean }

const GREEN = '#009739'
const YELLOW = '#ffdf00'
const BLUE = '#1f4fc4'
const HORIZON = 0.6
const SHORE = 0.755
const WALK = 0.905
const STANCE: Pose = { lean: 0.1, hip: 0.02, armL: [0.5, 0.7], armR: [-0.5, 0.9], legL: [0.28, -0.3], legR: [-0.22, -0.2] }
const HEADER: Pose = { lean: 0.22, hip: 0, armL: [1.1, 0.9], armR: [-1, 0.6], legL: [0.2, -0.7], legR: [-0.35, -0.6] }
const BEACHGOERS = [
  { skin: '#8a5836', shirt: YELLOW, shorts: BLUE, number: '10', numberColor: '#0b7a37' },
  { skin: '#d9a273', shirt: '#ff6f61', shorts: '#173a6b', hair: '#3a2417', ponytail: true },
  { skin: '#5c3a24', shirt: '#ffffff', shorts: GREEN, number: '7', numberColor: GREEN },
  { skin: '#b97a4e', shirt: GREEN, shorts: '#ffffff', hair: '#1c1512', ponytail: true },
]

/** Baía ensolarada: bondinho, altinha na areia, araras, pipas e o calçadão de ondas. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const clouds = createClouds(random, '#ffffff', 5, 'rgba(90,150,190,0.16)')
    const backdrop = createLayer(paintBackdrop, 30)
    const hills = createLayer(paintHills, 40)
    const beach = createLayer(paintBeach)
    const flag = createFlag(160, 112, (context) => paintBrazil(context, 160, 112))
    const petals = createFalling({
      random,
      count: 46,
      flip: true,
      speed: [0.03, 0.08],
      wind: 0.02,
      draw(context, index) {
        context.fillStyle = [YELLOW, GREEN, '#ffffff', '#ffb400'][index % 4]
        context.beginPath()
        context.ellipse(0, 0, 7, 3.6, 0, 0, TAU)
        context.fill()
      },
    })
    const kites = [
      { x: 0.2, y: 0.2, size: 1.25, colors: [YELLOW, GREEN], phase: 0 },
      { x: 0.5, y: 0.13, size: 0.95, colors: ['#ff5d5d', '#ffffff'], phase: 2.1 },
      { x: 0.8, y: 0.26, size: 1.15, colors: [BLUE, YELLOW], phase: 4.4 },
    ]
    const frond = createSprite(240, 130, paintFrond)
    const birds: Bird[] = []
    const addBird = (x: number, y: number, size: number, speed: number) => {
      birds.push({ x, y, size, speed, phase: random() * TAU, scarlet: random() < 0.4 })
    }
    addBird(0.16, 0.42, 1, 0.075)
    addBird(0.07, 0.36, 0.8, 0.075)
    addBird(0.72, 0.09, 0.72, 0.055)

    let time = 0
    let party = 0
    let oops = 0
    let flockIn = 6
    let kicker = 0
    let target = 1
    let flight = 0
    let duration = 1.3
    let header = false

    const flock = (count: number) => {
      const y = 0.16 + random() * 0.24
      for (let index = 0; index < count; index += 1) {
        const rank = Math.ceil(index / 2)
        addBird(-0.12 - rank * 0.075, y + (index % 2 ? 1 : -1) * rank * 0.06, 0.85 + random() * 0.35, 0.115)
      }
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        party *= Math.exp(-0.4 * delta)
        oops = Math.max(0, oops - delta)
        flight += delta
        if (flight >= duration) {
          flight -= duration
          kicker = target
          target = (target + 1 + Math.floor(random() * 3)) % 4
          header = random() < 0.35
          duration = 1.15 + Math.abs(target - kicker) * 0.16 + party * 0.3
        }
        flockIn -= delta
        if (flockIn <= 0) {
          flock(3 + Math.floor(random() * 3))
          flockIn = 10 + random() * 6
          emitAudioEvent?.({ cue: 'ocean-accent', x: 0.5, intensity: 0.25 })
        }
        for (let index = birds.length - 1; index >= 0; index -= 1) {
          birds[index].x += birds[index].speed * delta
          if (birds[index].x > 1.18) birds.splice(index, 1)
        }
        petals.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') petals.gust()
        if (moment === 'wrong') oops = 2.4
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.8
          petals.gust()
          flock(moment === 'correct' ? 7 : 11)
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = festiveScale(viewport)
        const sway = Math.sin(time * 0.11)
        const joy = clamp(party)

        backdrop.draw(context, viewport, sway * 5)
        drawRays(context, width * 0.31, height * 0.16, Math.max(width, height) * 0.8, time, 0.32 + joy * 0.25)
        drawGlow(context, width * 0.31, height * 0.16, 240 * scale, '#fff0a0', 0.9)
        context.fillStyle = '#fff6c4'
        context.beginPath()
        context.arc(width * 0.31, height * 0.16, 42 * scale, 0, TAU)
        context.fill()
        clouds.draw(context, viewport, time, height * 0.05, height * 0.32, 0.95, scale)
        hills.draw(context, viewport, sway * 10)
        drawCableCars(context, viewport, sway * 10, time, scale)
        beach.draw(context, viewport)
        drawWaterGlints(context, 0, height * (HORIZON + 0.01), width, height * SHORE, time, '#ffffff', 0.9)
        drawBoats(context, viewport, time, scale)
        drawSurf(context, viewport, time)

        kites.forEach((kite) => drawKite(context, viewport, kite, time, joy, scale))
        birds.forEach((bird) => drawMacaw(context, bird.x * width, bird.y * height + Math.sin(time * 1.3 + bird.phase) * 10 * scale, bird.size * scale * 1.15, time * 6.5 + bird.phase, bird.scarlet))

        drawParasol(context, width * 0.29, height * 0.835, scale * 1.05, ['#ff5d5d', '#ffffff'], time)
        drawParasol(context, width * 0.72, height * 0.83, scale, [YELLOW, GREEN], time + 2)

        context.save()
        context.translate(width * (width > height ? 0.095 : 0.14), height * 0.93)
        context.rotate(Math.sin(time * 1.1) * 0.05 - 0.02)
        context.fillStyle = '#e9eef0'
        context.fillRect(-3 * scale, -430 * scale, 6 * scale, 430 * scale)
        context.fillStyle = YELLOW
        context.beginPath()
        context.arc(0, -432 * scale, 7 * scale, 0, TAU)
        context.fill()
        flag(context, 3 * scale, -422 * scale, scale * 1.45, time, 1 + joy * 0.4)
        context.restore()

        ;[0.51, 0.7, 0.92].forEach((place, index) => {
          drawFeather(context, place * width, height * 0.85, scale * [0.9, 0.8, 1.15][index], index % 2 ? [YELLOW, GREEN] : [GREEN, YELLOW], time + index * 1.8)
        })

        // Altinha: a bola descreve uma parábola de um jogador ao outro.
        const size = 196 * scale
        const ground = height * 0.89
        const spot = (index: number) => width * [0.2, 0.41, 0.61, 0.81][index]
        const towards = (index: number, other: number) => (spot(other) >= spot(index) ? 1 : -1)
        const progress = clamp(flight / duration)
        const contact = (index: number, facing: number, head: boolean) => (
          head ? [spot(index) + facing * size * 0.13, ground - size * 1.08] : [spot(index) + facing * size * 0.45, ground - size * 0.4]
        )
        const face = towards(kicker, target)
        const [fromX, fromY] = contact(kicker, face, false)
        const [toX, toY] = contact(target, -face, header)
        const arc = height * (0.2 + 0.05 * Math.abs(target - kicker) + joy * 0.08)
        const ballX = lerp(fromX, toX, progress)
        const ballY = lerp(fromY, toY, progress) - arc * 4 * progress * (1 - progress)

        BEACHGOERS.forEach((person, index) => {
          const x = spot(index)
          const beat = time * 4 + index * 1.7
          let facing = ballX >= x ? 1 : -1
          let pose = blendPose(STANCE, POSES.stand, 0.5 + Math.sin(beat * 0.7) * 0.5)
          let lift = 0
          if (index === kicker) {
            facing = face
            pose = blendPose(POSES.kick, STANCE, clamp((flight - 0.12) / 0.45))
          } else if (index === target) {
            facing = -face
            const ready = clamp((progress - 0.45) / 0.4)
            const strike = clamp((progress - 0.88) / 0.12)
            pose = blendPose(blendPose(STANCE, header ? HEADER : POSES.windup, ready), header ? HEADER : POSES.kick, strike)
            if (header) lift = Math.sin(clamp((progress - 0.75) / 0.25) * Math.PI * 0.5) * size * 0.14
          } else if (joy > 0.05) {
            pose = blendPose(pose, POSES.cheer, joy * 1.4)
            lift = Math.max(0, Math.sin(beat * 1.7)) * size * 0.16 * joy
          }
          if (oops > 0 && index !== kicker && index !== target) {
            // Mãos na cabeça depois de um erro.
            pose = blendPose(pose, { ...POSES.stand, lean: 0.14, armL: [2.2, 1.5], armR: [-2.2, -1.5] }, Math.sin((oops / 2.4) * Math.PI) * 1.4)
          }
          drawShadow(context, x, ground + 3, size * 0.2 - lift * 0.2)
          const joints = drawActor(context, x, ground, size, pose, { ...person, socks: person.skin, shoes: person.skin }, facing, lift)
          if (person.ponytail) drawPonytail(context, joints.head, size, facing, Math.sin(beat), 0.1, person.hair)
        })
        drawShadow(context, ballX, ground + 4, 13 * scale, 0.2)
        drawBall(context, ballX, ballY, scale * 0.68, time * 5 * face)

        drawPalm(context, -width * 0.005, height * 0.97, height * 0.62, scale, time, 1, frond)
        drawPalm(context, width * 1.005, height * 0.97, height * 0.52, scale, time + 2, -1, frond)
        drawCoconut(context, width * 0.045, height * 0.38, height * 0.95, oops, scale)
        drawBunting(context, width, height, scale, time)
        drawToucan(context, width - 128 * scale, height * 0.205, scale * 1.25, time, oops, joy)
        petals.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.75, [[0, '#2ea3e6'], [0.45, '#8fdcf7'], [0.85, '#fff3c4'], [1, '#fff3c4']])
  ;([[0.3, 1.2, '#a5d3d8'], [0.21, 4.4, '#7dbdb4']] as const).forEach(([tall, seed, color]) => {
    ridgePath(context, width + 60, height * (HORIZON + 0.02), height * tall, seed, 1.1, -30)
    context.fillStyle = color
    context.fill()
  })
}

/** Medidas do morro grande e do pequeno, usadas também pelo bondinho. */
function hillSpots({ width, height }: LivingSceneViewport) {
  const reach = Math.min(width * 0.36, height * 0.52)
  return {
    reach,
    loaf: { x: width * 0.69, top: height * (HORIZON - 0.41), half: reach * 0.28 },
    small: { x: width * 0.69 - reach * 0.98, top: height * (HORIZON - 0.15), half: reach * 0.36 },
  }
}

function paintHills(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const base = height * (HORIZON + 0.02)
  const { loaf, small, reach } = hillSpots(viewport)
  const dome = (x: number, top: number, half: number, blunt: number, light: string, dark: string) => {
    const tall = base - top
    context.save()
    context.beginPath()
    context.moveTo(x - half * 1.5, base)
    context.bezierCurveTo(x - half * 0.95, base - tall * 0.1, x - half * 1.02, top + tall * 0.08, x - half * blunt * 0.35, top)
    context.bezierCurveTo(x + half * blunt * 0.6, top - tall * 0.02, x + half * 0.9, top + tall * 0.3, x + half * 1.02, base - tall * 0.2)
    context.quadraticCurveTo(x + half * 1.15, base - tall * 0.05, x + half * 1.6, base)
    context.closePath()
    const body = context.createLinearGradient(x - half, 0, x + half * 1.2, 0)
    body.addColorStop(0, light)
    body.addColorStop(0.5, shade(dark, 0.12))
    body.addColorStop(1, dark)
    context.fillStyle = body
    context.fill()
    context.clip()
    // Veios da pedra e mata na base.
    context.lineCap = 'round'
    for (let vein = 0; vein < 9; vein += 1) {
      const place = x - half * 0.75 + vein * half * 0.2
      context.strokeStyle = vein % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(20,50,45,0.13)'
      context.lineWidth = half * 0.05
      context.beginPath()
      context.moveTo(place + half * 0.15, top + tall * (0.12 + (vein % 3) * 0.07))
      context.quadraticCurveTo(place - half * 0.05, top + tall * 0.45, place + half * 0.06, base)
      context.stroke()
    }
    paintForest(context, x - half * 1.7, x + half * 1.7, base, tall * 0.34)
    context.restore()
  }
  // Serra da esquerda, coberta de mata.
  const peaks: Array<[number, number, string]> = [[-0.3, 0.27, '#3f9b62'], [0.1, 0.34, '#2d8a52'], [-0.08, 0.22, '#1f7544']]
  peaks.forEach(([place, tall, color], index) => {
    const x = width * 0.12 + place * reach
    const top = base - height * tall
    const half = reach * 0.52
    context.save()
    context.beginPath()
    context.moveTo(x - half * 1.8, base)
    context.bezierCurveTo(x - half * 0.7, base - height * tall * 0.35, x - half * 0.36, top, x, top)
    context.bezierCurveTo(x + half * 0.32, top, x + half * 0.5, base - height * tall * 0.4, x + half * 1.7, base)
    context.closePath()
    fillShape(context, top, base, shade(color, 0.2), color)
    context.clip()
    for (let bush = 0; bush < 70; bush += 1) {
      const u = (Math.sin(bush * 12.9 + index) * 43758.5) % 1
      const v = Math.abs((Math.sin(bush * 78.2 + index) * 12543.1) % 1)
      context.fillStyle = bush % 2 ? 'rgba(255,255,170,0.09)' : 'rgba(0,50,30,0.1)'
      context.beginPath()
      context.arc(x + u * half * 1.5, top + v * (base - top), half * 0.1, 0, TAU)
      context.fill()
    }
    context.restore()
  })
  dome(small.x, small.top, small.half, 1.3, '#a9b98f', '#4f8a62')
  dome(loaf.x, loaf.top, loaf.half, 1.15, '#dcc7a2', '#667f72')
  // Prédios à beira-mar.
  const unit = Math.max(0.6, height / 760)
  for (let x = -40, index = 0; x < width + 40; index += 1) {
    const wide = (15 + ((index * 7) % 13)) * unit
    const near = Math.abs(x - loaf.x) < loaf.half * 1.15
    const tall = (18 + ((index * 23) % 40)) * unit * (near ? 0.35 : 1)
    context.fillStyle = ['#fffaf0', '#ffe3c0', '#f3f7f7', '#ffd0b8'][index % 4]
    context.fillRect(x, base - tall, wide, tall)
    context.fillStyle = 'rgba(60,110,140,0.4)'
    for (let y = base - tall + 5 * unit; y < base - 5 * unit; y += 7 * unit) context.fillRect(x + wide * 0.2, y, wide * 0.6, 2.6 * unit)
    x += wide + 2 * unit
  }
  paintForest(context, -40, width + 40, base + 4, 13 * unit)
}

function fillShape(context: Context, top: number, bottom: number, light: string, dark: string) {
  const gradient = context.createLinearGradient(0, top, 0, bottom)
  gradient.addColorStop(0, light)
  gradient.addColorStop(1, dark)
  context.fillStyle = gradient
  context.fill()
}

function paintForest(context: Context, left: number, right: number, base: number, tall: number) {
  const radius = tall * 0.34
  for (let row = 0; row < 3; row += 1) {
    context.fillStyle = ['#4aa35c', '#33904f', '#1f7a43'][row]
    context.beginPath()
    for (let x = left, index = row; x < right + radius; x += radius * 1.1, index += 1) {
      const y = base - tall * (0.75 - row * 0.3) + Math.sin(index * 2.3) * radius * 0.5
      context.moveTo(x + radius, y)
      context.arc(x, y, radius, 0, TAU)
      context.rect(x - radius, y, radius * 2, base - y)
    }
    context.fill()
  }
}

function paintBeach(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, 0, height * HORIZON, width, height * (SHORE - HORIZON) + 2, [[0, '#1597c4'], [0.5, '#19b5cf'], [1, '#7fe3d8']])
  fillGradient(context, 0, height * SHORE, width, height * (WALK - SHORE) + 2, [[0, '#e3c389'], [0.18, '#f7dfa6'], [1, '#fbe8b8']])
  for (let index = 0; index < 90; index += 1) {
    const u = Math.abs((Math.sin(index * 12.99) * 43758.5) % 1)
    const v = Math.abs((Math.sin(index * 39.42) * 24634.6) % 1)
    context.fillStyle = index % 2 ? 'rgba(170,120,60,0.16)' : 'rgba(255,255,255,0.4)'
    context.beginPath()
    context.ellipse(u * width, height * (SHORE + 0.03 + v * 0.115), 12, 2.4, 0, 0, TAU)
    context.fill()
  }
  // Calçadão de ondas pretas e brancas.
  const top = height * WALK
  context.fillStyle = '#f8f6ee'
  context.fillRect(0, top, width, height - top)
  context.save()
  context.beginPath()
  context.rect(0, top, width, height - top)
  context.clip()
  const unit = (height - top) / 4.2
  const length = unit * 5.2
  context.fillStyle = '#22262b'
  for (let row = -1; row < 6; row += 1) {
    const y = top + row * unit * 1.12
    context.beginPath()
    for (let x = 0; x <= width + 8; x += 8) context.lineTo(x, y + Math.sin((x / length) * TAU) * unit * 0.55)
    for (let x = width + 8; x >= 0; x -= 8) context.lineTo(x, y + unit * 0.56 + Math.sin((x / length) * TAU + 0.35) * unit * 0.55)
    context.fill()
  }
  context.restore()
  context.fillStyle = '#d9d3c3'
  context.fillRect(0, top - 5, width, 6)
}

function drawRays(context: Context, x: number, y: number, radius: number, time: number, alpha: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `rgba(255,246,190,${alpha})`)
  gradient.addColorStop(1, 'rgba(255,246,190,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 14; ray += 1) {
    const angle = (ray / 14) * TAU + time * 0.03
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    context.lineTo(x + Math.cos(angle + 0.2) * radius, y + Math.sin(angle + 0.2) * radius)
  }
  context.fill()
}

function drawCableCars(context: Context, viewport: LivingSceneViewport, offset: number, time: number, scale: number) {
  const { loaf, small, reach } = hillSpots(viewport)
  const spans = [
    [small.x, small.top, loaf.x - loaf.half * 0.3, loaf.top + 2],
    [small.x - reach * 0.95, viewport.height * (HORIZON - 0.015), small.x - small.half * 0.3, small.top + 4],
  ]
  spans.forEach(([x1, y1, x2, y2], index) => {
    const sag = 26 * scale
    context.strokeStyle = 'rgba(35,50,60,0.75)'
    context.lineWidth = 1.6 * scale
    context.beginPath()
    context.moveTo(x1 + offset, y1)
    context.quadraticCurveTo((x1 + x2) / 2 + offset, (y1 + y2) / 2 + sag * 2, x2 + offset, y2)
    context.stroke()
    // Sobe, espera na estação e desce.
    const trip = smoothstep(0.5 + Math.sin(time * 0.22 + index * 2 + 0.4) * 0.62)
    const x = lerp(x1, x2, trip) + offset
    const y = lerp(y1, y2, trip) + sag * 4 * trip * (1 - trip)
    const swing = Math.sin(time * 1.6 + index) * 0.07
    context.save()
    context.translate(x, y)
    context.rotate(swing)
    context.scale(scale, scale)
    context.strokeStyle = '#33424d'
    context.lineWidth = 2.5
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, 12)
    context.stroke()
    context.fillStyle = index ? '#ff6f3c' : '#ffd400'
    context.beginPath()
    context.roundRect(-21, 11, 42, 24, 9)
    context.fill()
    context.fillStyle = '#c9f0ff'
    context.beginPath()
    context.roundRect(-17, 15, 34, 10, 4)
    context.fill()
    context.fillStyle = '#33424d'
    ;[-6, 5].forEach((bar) => context.fillRect(bar, 15, 2, 10))
    context.restore()
  })
}

function drawBoats(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  ;[[0.1, 0.635, 0.8, 0.006], [0.52, 0.65, 1, -0.008], [0.86, 0.68, 1.35, 0.01]].forEach(([start, level, size, speed], index) => {
    const x = ((((start + time * speed) % 1.2) + 1.2) % 1.2 - 0.1) * width
    context.save()
    context.translate(x, height * level + Math.sin(time * 1.4 + index) * 2)
    context.rotate(Math.sin(time * 1.1 + index * 2) * 0.05)
    context.scale(size * scale * Math.sign(speed), size * scale)
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.moveTo(-1, -52)
    context.quadraticCurveTo(24, -28, 25, -8)
    context.lineTo(-1, -8)
    context.fill()
    context.fillStyle = [YELLOW, '#ff6f61', GREEN][index]
    context.beginPath()
    context.moveTo(-4, -46)
    context.quadraticCurveTo(-18, -26, -20, -8)
    context.lineTo(-4, -8)
    context.fill()
    context.fillStyle = '#8a4b2a'
    context.beginPath()
    context.moveTo(-26, -5)
    context.lineTo(30, -5)
    context.quadraticCurveTo(22, 6, 14, 6)
    context.lineTo(-18, 6)
    context.fill()
    context.restore()
  })
}

/** Ondas que nascem ao longe, engordam e lambem a areia. */
function drawSurf(context: Context, { width, height }: LivingSceneViewport, time: number) {
  for (let wave = 0; wave < 4; wave += 1) {
    const life = (time * 0.13 + wave / 4) % 1
    const y = height * lerp(0.672, SHORE + 0.022, 1 - (1 - life) ** 1.4)
    const alpha = Math.sin(life * Math.PI) ** 0.7
    const thick = (2 + life * 12) * (height / 760)
    const edge = (x: number) => Math.sin(x * 0.011 + wave * 2.4) * 7 + Math.sin(x * 0.031 + time * 0.8 + wave) * 3
    context.fillStyle = `rgba(255,255,255,${alpha * 0.9})`
    context.beginPath()
    for (let x = 0; x <= width + 14; x += 14) context.lineTo(x, y + edge(x))
    for (let x = width + 14; x >= 0; x -= 14) context.lineTo(x, y + edge(x) - thick * (0.6 + Math.sin(x * 0.05 + wave) * 0.35))
    context.fill()
  }
}

function drawKite(
  context: Context,
  { width, height }: LivingSceneViewport,
  kite: { x: number; y: number; size: number; colors: string[]; phase: number },
  time: number,
  joy: number,
  scale: number,
) {
  const spin = time * 0.7 + kite.phase
  const x = kite.x * width + Math.sin(spin) * 46 * scale + Math.sin(time * 4 + kite.phase) * 60 * scale * joy
  const y = kite.y * height + Math.sin(spin * 1.7) * 20 * scale - Math.cos(time * 4 + kite.phase) * 34 * scale * joy
  const size = 46 * kite.size * scale
  const tilt = Math.cos(spin) * 0.3
  context.strokeStyle = 'rgba(255,255,255,0.75)'
  context.lineWidth = 1.2
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(x + 30 * scale, height * 0.55, (kite.x + 0.06) * width, height * 0.81)
  context.stroke()
  context.save()
  context.translate(x, y)
  context.rotate(tilt)
  context.strokeStyle = kite.colors[0]
  context.lineWidth = 3.4 * scale
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(0, size)
  for (let knot = 1; knot <= 12; knot += 1) context.lineTo(Math.sin(time * 4 - knot * 0.7) * knot * 1.7 * scale, size + knot * 9 * scale)
  context.stroke()
  ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sideX, sideY], index) => {
    context.fillStyle = kite.colors[index % 2]
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(sideX * size * 0.74, -size * 0.12)
    context.lineTo(0, sideY * size)
    context.fill()
  })
  context.restore()
}

function drawMacaw(context: Context, x: number, y: number, scale: number, beat: number, scarlet: boolean) {
  const [body, belly, middle, tip] = scarlet ? ['#e0262d', '#e0262d', '#ffcf1f', '#1667c9'] : ['#1583dc', '#ffc81a', '#1583dc', '#0d4fae']
  const flap = Math.sin(beat)
  context.save()
  context.translate(x, y - flap * 5 * scale)
  context.rotate(-0.08 + flap * 0.03)
  context.scale(scale, scale)
  const wing = (lift: number, tone: number) => {
    ;([[tip, 1, 0], [middle, 0.7, 5], [body, 0.42, 9]] as const).forEach(([color, reach, inset]) => {
      context.fillStyle = shade(color, tone)
      context.beginPath()
      context.moveTo(18, -2)
      context.quadraticCurveTo(14 - 6 * reach, -lift * 46 * reach, -18 * reach, -lift * 72 * reach)
      context.quadraticCurveTo(-34 * reach + inset, -lift * 34 * reach, -14 + inset, 2)
      context.closePath()
      context.fill()
    })
  }
  wing(flap * 0.85 + 0.2, -0.28)
  // Cauda longa, em camadas.
  ;([[body, 74, 4], [tip, 60, 1]] as const).forEach(([color, reach, drop]) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-14, -4)
    context.lineTo(-reach, drop + flap * 4)
    context.lineTo(-14, 7)
    context.fill()
  })
  context.fillStyle = belly
  context.beginPath()
  context.ellipse(4, 2, 25, 10, -0.06, 0, TAU)
  context.fill()
  context.fillStyle = body
  context.beginPath()
  context.ellipse(3, -2, 25, 8, -0.06, 0, TAU)
  context.ellipse(28, -4, 11, 10, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#fff8ee'
  context.beginPath()
  context.ellipse(32, -4, 6, 6, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#20222a'
  context.beginPath()
  context.arc(31, -6, 1.8, 0, TAU)
  context.moveTo(36, -9)
  context.quadraticCurveTo(48, -7, 43, 5)
  context.quadraticCurveTo(40, 1, 35, 1)
  context.fill()
  wing(flap, 0)
  context.restore()
}

function drawParasol(context: Context, x: number, y: number, scale: number, colors: string[], time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(0.12 + Math.sin(time * 1.2) * 0.02)
  context.scale(scale, scale)
  context.fillStyle = '#f7f2e8'
  context.fillRect(-2, -88, 4, 90)
  for (let slice = 0; slice < 6; slice += 1) {
    context.fillStyle = colors[slice % 2]
    context.beginPath()
    context.moveTo(0, -112)
    const left = -66 + slice * 22
    context.quadraticCurveTo(left * 0.85, -106, left, -70)
    context.quadraticCurveTo(left + 11, -64 + Math.sin(time * 3 + slice) * 2, left + 22, -70)
    context.quadraticCurveTo((left + 22) * 0.85, -106, 0, -112)
    context.fill()
  }
  context.restore()
}

/** Bandeira de praia, alta e curva, que se dobra com o vento. */
function drawFeather(context: Context, x: number, y: number, scale: number, colors: string[], time: number) {
  const wind = Math.sin(time * 1.9) * 9
  const tip = 58 + wind
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  const sail = () => {
    context.beginPath()
    context.moveTo(0, -58)
    context.lineTo(0, -190)
    context.quadraticCurveTo(4 + wind * 0.3, -258, tip, -250)
    context.bezierCurveTo(tip + 8, -190, 34 + Math.sin(time * 3) * 7, -130, 40 + Math.sin(time * 3 + 1) * 8, -66)
    context.closePath()
  }
  sail()
  context.fillStyle = colors[0]
  context.fill()
  context.save()
  context.clip()
  context.fillStyle = colors[1]
  context.beginPath()
  for (let step = 0; step <= 8; step += 1) context.lineTo(step * 12, -165 + Math.sin(step * 0.8 - time * 3) * 7)
  for (let step = 8; step >= 0; step -= 1) context.lineTo(step * 12, -118 + Math.sin(step * 0.8 - time * 3) * 7)
  context.fill()
  context.restore()
  context.strokeStyle = '#f4f4f0'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, -190)
  context.quadraticCurveTo(4 + wind * 0.3, -258, tip, -250)
  context.stroke()
  context.restore()
}

function paintFrond(context: Context) {
  // Folha com a base em (-110, 0), arqueada para baixo.
  context.lineCap = 'round'
  for (let leaf = 0; leaf < 22; leaf += 1) {
    const u = leaf / 21
    const x = -106 + u * 205
    const y = -34 * Math.sin(u * 2.5) + u * u * 34
    const length = 46 * Math.sin(Math.min(1, u + 0.16) * Math.PI * 0.86) + 9
    ;[-1, 1].forEach((side) => {
      context.strokeStyle = side < 0 ? '#2f9a47' : '#14703a'
      context.lineWidth = 6.5 - u * 3
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(x + length * 0.4, y + side * length * 0.3, x + length * 0.62, y + side * length * 0.5 + length * 0.34)
      context.stroke()
    })
  }
  context.strokeStyle = '#8fc247'
  context.lineWidth = 4
  context.beginPath()
  for (let step = 0; step <= 20; step += 1) {
    const u = step / 20
    context.lineTo(-110 + u * 210, -34 * Math.sin(u * 2.5) + u * u * 34)
  }
  context.stroke()
}

function drawPalm(
  context: Context, x: number, base: number, tall: number, scale: number, time: number, side: number,
  frond: ReturnType<typeof createSprite>,
) {
  const bend = Math.sin(time * 0.8) * 9 * scale
  const topX = x + side * 58 * scale + bend
  const topY = base - tall
  context.lineCap = 'round'
  context.strokeStyle = '#8b5e3a'
  context.lineWidth = 19 * scale
  context.beginPath()
  context.moveTo(x, base + 40)
  context.quadraticCurveTo(x - side * 6 * scale, base - tall * 0.5, topX, topY)
  context.stroke()
  context.strokeStyle = 'rgba(255,220,160,0.32)'
  context.lineWidth = 4 * scale
  context.setLineDash([4 * scale, 13 * scale])
  context.stroke()
  context.setLineDash([])
  for (let leaf = 0; leaf < 8; leaf += 1) {
    const angle = -Math.PI * 0.5 + ((leaf * 3) % 8 - 3.5) * 0.5
    const wave = Math.sin(time * 1.5 + leaf * 1.3) * 0.07
    const flip = Math.cos(angle) < 0
    context.save()
    context.translate(topX, topY)
    context.scale(flip ? -1 : 1, 1)
    context.rotate((flip ? Math.PI - angle - TAU : angle) + wave)
    frond(context, 104 * scale, 0, scale * 0.98)
    context.restore()
  }
  context.fillStyle = '#6b3f22'
  ;[-11, 4, 16].forEach((nut, index) => {
    context.beginPath()
    context.arc(topX + nut * scale, topY + (9 + (index % 2) * 7) * scale, 10 * scale, 0, TAU)
    context.fill()
  })
}

/** Um coco cai e quica quando a resposta está errada. */
function drawCoconut(context: Context, x: number, top: number, ground: number, oops: number, scale: number) {
  if (oops <= 0) return
  const age = 2.4 - oops
  const fall = clamp(age / 0.7)
  const bounce = age > 0.7 ? Math.abs(Math.sin((age - 0.7) * 5)) * Math.exp(-(age - 0.7) * 1.9) * 120 * scale : 0
  context.save()
  context.globalAlpha = clamp(oops * 2.5)
  context.translate(x + Math.max(0, age - 0.7) * 95 * scale, lerp(top, ground, fall * fall) - bounce)
  context.rotate(age * 6)
  context.fillStyle = '#6b3f22'
  context.beginPath()
  context.arc(0, 0, 14 * scale, 0, TAU)
  context.fill()
  context.fillStyle = '#3c2110'
  ;[[-4, -4], [4, -4], [0, 3]].forEach(([dotX, dotY]) => context.fillRect(dotX * scale - 1.5, dotY * scale - 1.5, 3, 3))
  context.restore()
}

function drawBunting(context: Context, width: number, height: number, scale: number, time: number) {
  const span = Math.max(260 * scale, width / 4)
  const colors = [GREEN, YELLOW, BLUE, '#ffffff']
  ;[[0.012, 0, 0.07], [0.055, span * 0.5, 0.055]].forEach(([level, shift, depth], line) => {
    const count = Math.round(span / (30 * scale))
    for (let start = -shift, group = 0; start < width; start += span, group += 1) {
      const curve = (u: number) => height * level + Math.sin(u * Math.PI) * height * depth + Math.sin(time * 1.3 + group + line) * 3
      context.strokeStyle = 'rgba(40,70,60,0.6)'
      context.lineWidth = 1.5
      context.beginPath()
      for (let step = 0; step <= 12; step += 1) context.lineTo(start + (step / 12) * span, curve(step / 12))
      context.stroke()
      for (let index = 0; index < count; index += 1) {
        const u = (index + 0.5) / count
        const flutter = Math.sin(time * 3.2 + index * 0.8 + group * 2 + line) * 5 * scale
        const x = start + u * span
        const y = curve(u)
        const half = 11 * scale
        context.fillStyle = colors[(index + group * count + line) % 4]
        context.beginPath()
        context.moveTo(x - half, y)
        context.lineTo(x + half, y)
        context.lineTo(x + half + flutter, y + 30 * scale)
        context.lineTo(x + flutter, y + 21 * scale)
        context.lineTo(x - half + flutter, y + 30 * scale)
        context.fill()
      }
    }
  })
}

/** Tucano no galho: olha em volta, bica e abre as asas quando alguém acerta. */
function drawToucan(context: Context, x: number, y: number, scale: number, time: number, oops: number, joy: number) {
  const look = smoothstep(Math.sin(time * 0.6) * 1.6 + 0.5) * 0.35 - 0.15 + Math.sin(time * 9) * 0.06 * clamp(oops)
  const hop = Math.max(0, Math.sin(time * 9)) * 9 * joy
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.rotate(Math.sin(time * 0.9) * 0.02)
  context.strokeStyle = '#7a4d2b'
  context.lineCap = 'round'
  context.lineWidth = 9
  context.beginPath()
  context.moveTo(130, 14)
  context.quadraticCurveTo(50, 38, -46, 30)
  context.stroke()
  ;[[-46, 28, 2.8], [-20, 34, 2], [34, 34, 1.2], [62, 26, -1.2], [84, 26, 1.7]].forEach(([leafX, leafY, angle], index) => {
    context.save()
    context.translate(leafX, leafY)
    context.rotate(angle + Math.sin(time * 1.7 + index) * 0.08)
    context.fillStyle = index % 2 ? '#2f9a47' : '#14703a'
    context.beginPath()
    context.ellipse(20, 0, 22, 9, 0, 0, TAU)
    context.fill()
    context.restore()
  })
  context.translate(6, -hop)
  context.fillStyle = '#17181f'
  context.beginPath()
  context.moveTo(16, 6)
  context.lineTo(42, 58)
  context.lineTo(26, 60)
  context.lineTo(4, 18)
  context.fill()
  context.beginPath()
  context.ellipse(4, 0, 21, 31, -0.35, 0, TAU)
  context.fill()
  context.fillStyle = '#e4343c'
  context.beginPath()
  context.ellipse(12, 26, 8, 5, -0.4, 0, TAU)
  context.fill()
  context.fillStyle = '#2a2d3a'
  context.save()
  context.translate(6, -10)
  context.rotate(-joy * (1 + Math.sin(time * 14) * 0.5))
  context.beginPath()
  context.ellipse(6, 14, 12, 23, -0.4, 0, TAU)
  context.fill()
  context.restore()
  context.save()
  context.translate(-9, -30)
  context.rotate(look)
  context.fillStyle = '#17181f'
  context.beginPath()
  context.arc(0, 0, 17, 0, TAU)
  context.fill()
  context.fillStyle = '#fffbe9'
  context.beginPath()
  context.ellipse(-5, 9, 12, 13, 0.3, 0, TAU)
  context.fill()
  const beak = context.createLinearGradient(-14, -10, -66, 10)
  beak.addColorStop(0, '#ffd21f')
  beak.addColorStop(0.75, '#ff8a12')
  beak.addColorStop(1, '#1b1b20')
  context.fillStyle = beak
  context.beginPath()
  context.moveTo(-13, -10)
  context.bezierCurveTo(-40, -21, -66, -10, -67, 12)
  context.quadraticCurveTo(-50, 5, -13, 8)
  context.fill()
  context.fillStyle = '#2f8fe0'
  context.beginPath()
  context.arc(-5, -4, 6, 0, TAU)
  context.fill()
  context.fillStyle = '#0c0d12'
  context.beginPath()
  context.arc(-5, -4, 3, 0, TAU)
  context.fill()
  context.restore()
  context.restore()
}
