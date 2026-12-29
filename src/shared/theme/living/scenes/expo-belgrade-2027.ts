import {
  POSES,
  blendPose,
  createClouds,
  createFalling,
  createFlag,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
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

const PLAY = ['#6d4fe0', '#ff7a59', '#ffc83d', '#35c79a', '#ff8fc0', '#3fa7f0']
const SKINS = ['#e9bd94', '#c98f62', '#8a5836', '#f0c8a0', '#6f4326']
/** Segundos entre passagens da bola gigante. */
const BALL = 16

/** Expo entre dois rios: fortaleza branca, pavilhões que se abrem, fanfarra e brinquedos gigantes. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const clouds = createClouds(random, '#ffffff', 6, 'rgba(120,110,210,0.14)')
    const paper = createFalling({
      random,
      count: 70,
      flip: true,
      speed: [0.03, 0.08],
      wind: 0.02,
      size: [0.6, 1.3],
      draw(context, index) {
        context.fillStyle = PLAY[index % PLAY.length]
        if (index % 3) context.fillRect(-6, -3.5, 12, 7)
        else {
          context.beginPath()
          context.arc(0, 0, 4.5, 0, TAU)
          context.fill()
        }
      },
    })
    const kites = Array.from({ length: 5 }, (_, index) => ({
      x: [0.07, 0.29, 0.5, 0.71, 0.94][index], y: [0.27, 0.13, 0.2, 0.1, 0.3][index], phase: random() * TAU, size: 0.85 + random() * 0.4, color: PLAY[index], other: PLAY[(index + 2) % 6],
    }))
    const balloons = Array.from({ length: 24 }, (_, index) => ({ x: random(), delay: random() * 1.4, speed: 0.2 + random() * 0.14, size: 0.8 + random() * 0.7, phase: random() * TAU, color: PLAY[index % 6] }))
    const flag = createFlag(60, 40, (context) => ['#c6363c', '#0c4076', '#ffffff'].forEach((color, index) => {
      context.fillStyle = color
      context.fillRect(0, (index * 40) / 3, 60, 13.6)
    }))
    const backdrop = createLayer(paintBackdrop, 20)
    const fortress = createLayer(paintFortress, 24)
    const plaza = createLayer(paintPlaza)
    const petal = PLAY.map((color) => createSprite(110, 270, (context) => {
      const light = context.createLinearGradient(-50, 0, 50, 0)
      light.addColorStop(0, shade(color, 0.5))
      light.addColorStop(0.5, color)
      light.addColorStop(1, shade(color, -0.2))
      context.fillStyle = light
      context.beginPath()
      context.moveTo(0, 132)
      context.bezierCurveTo(-66, 40, -46, -80, 0, -132)
      context.bezierCurveTo(46, -80, 66, 40, 0, 132)
      context.fill()
      context.strokeStyle = 'rgba(255,255,255,0.6)'
      context.lineWidth = 2
      context.stroke()
      context.beginPath()
      ;[-22, 0, 22].forEach((bend) => {
        context.moveTo(0, 128)
        context.quadraticCurveTo(bend * 1.5, 0, bend * 0.3, -118)
      })
      context.stroke()
    }))

    let time = 0
    let party = 0
    let rise = 9
    let wobble = 0
    let accent = 0
    let ballSide = 0

    return {
      resize() {},
      update(delta) {
        time += delta
        party *= Math.exp(-0.36 * delta)
        wobble *= Math.exp(-0.8 * delta)
        accent *= Math.exp(-1.3 * delta)
        rise += delta
        const side = Math.floor(time / BALL)
        if (side !== ballSide) emitAudioEvent?.({ cue: 'jump-in', x: 0, intensity: 0.25 })
        ballSide = side
        paper.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') accent = 1
        if (moment === 'wrong') wobble = 1
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 2.2 : 1
          if (rise > 6) rise = 0
          paper.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const joy = Math.min(1, party)
        const drift = Math.sin(time * 0.1)

        backdrop.draw(context, viewport, drift * 5)
        drawGlow(context, width * 0.55, height * 0.2, 330 * scale, '#fff0b8', 0.75)
        clouds.draw(context, viewport, time, height * 0.05, height * 0.3, 0.95, scale)
        drawRibbons(context, viewport, time, scale, joy)
        fortress.draw(context, viewport, drift * 10)
        flag(context, width * 0.155 + drift * 10 + 34 * scale, height * 0.61 - 376 * scale, scale, time, 1)

        const bank = height * 0.6
        const portrait = width < height
        drawGlobe(context, width * (portrait ? 0.93 : 0.945), bank - 84 * scale, 88 * scale, time, joy)
        drawWavePavilion(context, width * (portrait ? 0.7 : 0.74), bank, 250 * scale, time, joy)
        const bloom = smoothstep(0.5 + Math.sin(time * 0.32) * 0.62) * 0.75 + joy * 0.25
        drawLotus(context, width * (portrait ? 0.42 : 0.525), bank, scale * 0.94, bloom, time, petal)

        drawWaterGlints(context, 0, height * 0.61, width, height * 0.735, time, '#ffffff', viewport.density)
        const lanes = [[0.62, 0.8, 13, 1], [0.665, 1.05, 19, -1], [0.71, 1.25, 25, 1]]
        lanes.forEach(([y, size, speed, facing], index) => {
          const span = width + 300 * scale
          const x = wrap(span * (0.16 + index * 0.35) + time * speed * facing * scale, span) - 150 * scale
          drawRiverBoat(context, x, height * y, size * scale, facing, time + index * 2, index)
        })

        plaza.draw(context, viewport)
        kites.forEach((kite) => drawKite(context, kite, viewport, scale, time, joy, wobble))

        drawSwing(context, width * (portrait ? 0.86 : 0.885), height * 0.865, 270 * scale, time, joy, 1)
        if (!portrait) drawSwing(context, width * 0.105, height * 0.85, 220 * scale, time + 1.3, joy, 0)

        drawBall(context, viewport, scale, time % BALL)
        drawTop(context, width * (portrait ? 0.24 : 0.27), height * 0.86, 150 * scale, time, 0, joy, wobble)
        drawTop(context, width * (portrait ? 0.6 : 0.665), height * 0.84, 118 * scale, time, 2, joy, wobble)
        if (!portrait) drawTop(context, width * 0.455, height * 0.8, 84 * scale, time, 4, joy, wobble)
        drawUnicycle(context, viewport, scale, time, joy, wobble)

        // Fanfarra em marcha, da esquerda para a direita.
        const tall = 158 * scale
        const pace = 4.6
        const speed = (pace / TAU) * 0.92 * tall
        const gap = 104 * scale
        const span = Math.max(width + 240 * scale, gap * 9)
        for (let index = 0; index < 8; index += 1) {
          const x = wrap(width * 0.62 + time * speed - index * gap, span) - 120 * scale
          const y = height * 0.935 + (index % 2) * 9 * scale
          drawMusician(context, x, y, tall, time * pace + index * 0.12, index, time, joy, wobble)
        }

        drawDancers(context, viewport, scale, time, joy, accent)
        if (rise < 7) {
          balloons.forEach((balloon, index) => {
            if (index > balloons.length * (viewport.density + 0.1)) return
            const y = height * (1.12 - Math.max(0, rise - balloon.delay) * balloon.speed)
            if (y < -70 * scale || y > height * 1.1) return
            drawBalloon(context, balloon.x * width + Math.sin(time * 1.3 + balloon.phase) * 16 * scale, y, 25 * balloon.size * scale, balloon.color, time + balloon.phase)
          })
        }
        paper.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const wide = width + 40
  fillGradient(context, -20, 0, wide, height * 0.62, [[0, '#7fa9fb'], [0.45, '#c3c9ff'], [0.75, '#f1dcf7'], [1, '#ffdcc4']])
  ;[[0.17, 1.4, '#b9b9ee'], [0.1, 4.2, '#9fb5dd']].forEach(([tall, seed, color]) => {
    ridgePath(context, width + 30, height * 0.6, height * (tall as number), seed as number, 0.9, -20)
    context.fillStyle = color as string
    context.fill()
  })
  // Ponte estaiada ao fundo.
  const deck = height * 0.575
  const mast = width * 0.66
  context.strokeStyle = 'rgba(255,255,255,0.9)'
  context.lineWidth = 1.3 * scale
  context.beginPath()
  for (let cable = 1; cable < 13; cable += 1) {
    ;[-1, 1].forEach((side) => {
      context.moveTo(mast, deck - (190 - cable * 5) * scale)
      context.lineTo(mast + side * cable * 27 * scale, deck)
    })
  }
  context.stroke()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(mast - 13 * scale, height * 0.61)
  context.lineTo(mast, deck - 212 * scale)
  context.lineTo(mast + 13 * scale, height * 0.61)
  context.fill()
  context.fillRect(-20, deck, wide, 7 * scale)
  fillGradient(context, -20, height * 0.6, wide, height * 0.4, [[0, '#bcd6ff'], [0.12, '#82b4f2'], [0.4, '#5d8fe0'], [1, '#5d8fe0']])
}

/** Fortaleza sobre a colina: muralhas em degraus, torres redondas, relógio e coluna. */
function paintFortress(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const base = height * 0.61
  context.save()
  context.translate(width * 0.155, base)
  context.scale(scale, scale)
  const hill = context.createLinearGradient(0, -170, 0, 0)
  hill.addColorStop(0, '#8fd08a')
  hill.addColorStop(1, '#4fa67c')
  context.fillStyle = hill
  context.beginPath()
  context.moveTo(-420, 4)
  context.lineTo(-420, -110)
  context.bezierCurveTo(-240, -170, 60, -170, 170, -100)
  context.bezierCurveTo(250, -52, 300, -14, 380, 4)
  context.fill()
  const block = (x: number, y: number, wide: number, tall: number, tone: string, round = false) => {
    const light = context.createLinearGradient(x, 0, x + wide, 0)
    light.addColorStop(0, shade(tone, round ? 0.4 : 0.15))
    light.addColorStop(round ? 0.35 : 0.8, tone)
    light.addColorStop(1, shade(tone, round ? -0.2 : -0.08))
    context.fillStyle = light
    context.fillRect(x, y - tall, wide, tall)
    const teeth = Math.max(3, Math.round(wide / 17))
    for (let tooth = 0; tooth < teeth; tooth += 1) context.fillRect(x + (tooth / teeth) * wide, y - tall - 9, (wide / teeth) * 0.58, 10)
    context.fillStyle = 'rgba(110,95,160,0.12)'
    for (let row = 0; row < tall / 13 - 1; row += 1) {
      for (let brick = 0; brick < wide / 26; brick += 1) {
        const left = x + brick * 26 + (row % 2) * 12
        if (left + 15 < x + wide) context.fillRect(left, y - tall + 8 + row * 13, 15, 5)
      }
    }
  }
  block(-420, -128, 560, 54, '#f2ecf4')
  block(-330, -84, 430, 40, '#e9e1ee')
  block(-420, -34, 610, 48, '#f6f0f5')
  block(-150, -128, 54, 116, '#fbf6f8', true)
  block(-58, -128, 54, 116, '#fbf6f8', true)
  block(-98, -128, 42, 82, '#eee6f0')
  context.fillStyle = '#5a4a86'
  context.beginPath()
  context.arc(-77, -158, 14, Math.PI, TAU)
  context.rect(-91, -158, 28, 32)
  context.fill()
  block(-30 + 42, -128, 42, 134, '#fffafa')
  context.fillStyle = '#6a57a8'
  context.beginPath()
  context.moveTo(8, -272)
  context.lineTo(33, -318)
  context.lineTo(58, -272)
  context.fill()
  context.fillStyle = '#ffffff'
  context.strokeStyle = '#6a57a8'
  context.lineWidth = 3
  context.beginPath()
  context.arc(33, -238, 14, 0, TAU)
  context.fill()
  context.stroke()
  context.beginPath()
  context.moveTo(33, -247)
  context.lineTo(33, -238)
  context.lineTo(40, -234)
  context.stroke()
  context.fillStyle = '#fbf6f8'
  context.fillRect(112, -238, 11, 126)
  context.fillRect(107, -242, 21, 7)
  context.fillRect(105, -120, 25, 12)
  drawFigure(context, 117, -242, 40, { ...POSES.stand, armL: [1.7, 0.2] }, { skin: '#5fae9c', hair: '#5fae9c', shirt: '#5fae9c', shorts: '#5fae9c', shoes: '#5fae9c' })
  context.fillStyle = '#8d7fb4'
  context.fillRect(31.5, -378, 3, 64)
  for (let tree = 0; tree < 26; tree += 1) {
    const x = -410 + tree * 29 + Math.sin(tree * 4.3) * 9
    const y = x > 170 ? -96 + (x - 170) * 0.44 : -24 - Math.abs(Math.sin(tree * 2.1)) * 9
    context.fillStyle = tree % 3 ? '#4d9f78' : '#6bbf83'
    context.beginPath()
    context.ellipse(x, y, 19, 17 + (tree % 4) * 4, 0, 0, TAU)
    context.fill()
  }
  context.restore()
}

function paintPlaza(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const top = height * 0.735
  context.save()
  context.beginPath()
  context.moveTo(0, height)
  context.lineTo(0, top + 18 * scale)
  context.bezierCurveTo(width * 0.25, top - 16 * scale, width * 0.6, top + 26 * scale, width, top - 4 * scale)
  context.lineTo(width, height)
  context.clip()
  fillGradient(context, 0, top - 20, width, height - top + 20, [[0, '#fff6ee'], [0.45, '#efe4fb'], [1, '#cdbdf0']])
  // Quadra pintada: círculos grandes em perspectiva.
  ;[[0.27, 0.87, 210], [0.7, 0.86, 180], [0.98, 0.95, 230], [0.02, 0.97, 190], [0.5, 1, 170]].forEach(([x, y, size], index) => {
    for (let ring = 0; ring < 4; ring += 1) {
      context.fillStyle = ring % 2 ? '#fff6ee' : withAlpha(PLAY[(index + ring) % 6], 0.5)
      context.beginPath()
      context.ellipse(x * width, y * height, size * scale * (1 - ring * 0.23), size * scale * 0.25 * (1 - ring * 0.23), 0, 0, TAU)
      context.fill()
    }
  })
  context.restore()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 5 * scale
  context.beginPath()
  context.moveTo(0, top + 18 * scale)
  context.bezierCurveTo(width * 0.25, top - 16 * scale, width * 0.6, top + 26 * scale, width, top - 4 * scale)
  context.stroke()
}

/** Fitas largas de luz que atravessam o céu e se torcem. */
function drawRibbons(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number, joy: number) {
  for (let ribbon = 0; ribbon < 4; ribbon += 1) {
    const color = PLAY[[0, 1, 4, 5][ribbon]]
    const base = height * (0.13 + ribbon * 0.085)
    const swell = (46 + joy * 34) * scale
    const at = (u: number) => base
      + Math.sin(u * 5 - time * 0.62 + ribbon * 1.3) * swell
      + Math.sin(u * 9.5 + time * 0.38 + ribbon) * swell * 0.4
    const wide = (u: number) => (8 + Math.abs(Math.sin(u * 4.2 - time * 0.5 + ribbon * 0.9)) * (24 + joy * 16)) * scale
    context.fillStyle = withAlpha(color, 0.44 + joy * 0.14)
    context.beginPath()
    for (let step = 0; step <= 40; step += 1) context.lineTo((step / 40) * width, at(step / 40))
    for (let step = 40; step >= 0; step -= 1) context.lineTo((step / 40) * width, at(step / 40) + wide(step / 40))
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.75)'
    context.lineWidth = 2 * scale
    context.beginPath()
    for (let step = 0; step <= 40; step += 1) context.lineTo((step / 40) * width, at(step / 40))
    context.stroke()
    const spark = wrap(time * 0.09 + ribbon * 0.27)
    drawGlow(context, spark * width, at(spark), 30 * scale, '#ffffff', Math.sin(spark * Math.PI))
  }
}

/** Pavilhão-flor: as pétalas do telhado abrem e fecham devagar. */
function drawLotus(context: Context, x: number, y: number, scale: number, bloom: number, time: number, petal: Array<ReturnType<typeof createSprite>>) {
  context.fillStyle = 'rgba(80,60,150,0.16)'
  context.beginPath()
  context.ellipse(x, y, 190 * scale, 13 * scale, 0, 0, TAU)
  context.fill()
  drawGlow(context, x, y - 80 * scale, 190 * scale * (0.7 + bloom * 0.4), '#ffe7a0', 0.6)
  for (const back of [true, false]) {
    const count = back ? 8 : 7
    for (let order = 0; order < count; order += 1) {
      // Das bordas para o centro, para o miolo ficar na frente.
      const index = order % 2 ? count - 1 - (order >> 1) : order >> 1
      const spread = (index / (count - 1) - 0.5) * 2
      const angle = spread * lerp(0.3, back ? 1.42 : 1.16, bloom) + Math.sin(time * 0.8 + index) * 0.015
      const size = scale * (back ? 0.92 : 0.7)
      const reach = 132 * size
      petal[(index + (back ? 0 : 3)) % 6](context, x + Math.sin(angle) * reach, y - 26 * scale - Math.cos(angle) * reach, size, angle, back ? 0.86 : 0.95)
    }
  }
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(x - 132 * scale, y)
  context.quadraticCurveTo(x - 110 * scale, y - 40 * scale, x, y - 42 * scale)
  context.quadraticCurveTo(x + 110 * scale, y - 40 * scale, x + 132 * scale, y)
  context.fill()
  context.fillStyle = '#7f6be0'
  for (let door = -4; door <= 4; door += 1) context.fillRect(x + door * 23 * scale - 7 * scale, y - (27 - Math.abs(door) * 2.6) * scale, 14 * scale, (27 - Math.abs(door) * 2.6) * scale)
}

/** Pavilhão de lâminas: o telhado ondula como tecla de piano. */
function drawWavePavilion(context: Context, x: number, y: number, wide: number, time: number, joy: number) {
  const fins = 19
  const step = wide / fins
  context.fillStyle = '#f7f2ff'
  context.fillRect(x - wide / 2, y - wide * 0.25, wide, wide * 0.25)
  context.fillStyle = 'rgba(109,79,224,0.35)'
  for (let pane = 0; pane < 9; pane += 1) context.fillRect(x - wide / 2 + (pane + 0.15) * (wide / 9), y - wide * 0.21, (wide / 9) * 0.7, wide * 0.21)
  for (let fin = 0; fin < fins; fin += 1) {
    const u = fin / (fins - 1)
    const lift = Math.sin(time * 1.15 - u * 6.2) * wide * (0.055 + joy * 0.035)
    const crown = Math.sin(u * Math.PI) * wide * 0.17
    const top = y - wide * 0.31 - crown - lift
    const color = PLAY[[0, 5, 3, 2, 1, 4][Math.floor(u * 5.99)]]
    context.fillStyle = color
    context.fillRect(x - wide / 2 + fin * step, top, step * 0.84, y - wide * 0.23 - top)
    context.fillStyle = 'rgba(255,255,255,0.55)'
    context.fillRect(x - wide / 2 + fin * step, top, step * 0.84, wide * 0.018)
    context.fillStyle = 'rgba(40,20,90,0.13)'
    context.fillRect(x - wide / 2 + (fin + 0.55) * step, top, step * 0.29, y - wide * 0.23 - top)
  }
}

function drawGlobe(context: Context, x: number, y: number, radius: number, time: number, joy: number) {
  const body = context.createRadialGradient(x - radius * 0.4, y - radius * 0.4, 0, x, y, radius)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(0.6, '#cfd8ff')
  body.addColorStop(1, '#8f9bea')
  context.fillStyle = body
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
  context.lineWidth = Math.max(1.5, radius * 0.045)
  const spin = time * (0.45 + joy * 0.1)
  for (let meridian = 0; meridian < 8; meridian += 1) {
    const angle = spin + (meridian / 8) * Math.PI
    const turn = Math.cos(angle)
    context.strokeStyle = withAlpha(PLAY[meridian % 6], 0.9)
    context.beginPath()
    context.ellipse(x, y, Math.abs(turn) * radius, radius, 0, turn > 0 ? -Math.PI / 2 : Math.PI / 2, turn > 0 ? Math.PI / 2 : Math.PI * 1.5)
    context.stroke()
  }
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.lineWidth = radius * 0.025
  ;[-0.55, 0, 0.55].forEach((level) => {
    context.beginPath()
    context.ellipse(x, y + level * radius, Math.sqrt(1 - level * level) * radius, radius * 0.1, 0, 0, Math.PI)
    context.stroke()
  })
}

function drawRiverBoat(context: Context, x: number, y: number, size: number, facing: number, time: number, kind: number) {
  context.save()
  context.translate(x, y + Math.sin(time * 1.1) * 1.8 * size)
  context.scale(facing * size, size)
  context.strokeStyle = 'rgba(255,255,255,0.75)'
  context.lineWidth = 2.4
  context.beginPath()
  for (let wake = 0; wake < 3; wake += 1) {
    context.moveTo(-62 - wake * 20, 13 + wake * 2)
    context.quadraticCurveTo(-78 - wake * 20, 9 + Math.sin(time * 3 + wake) * 2, -92 - wake * 20, 14 + wake * 2)
  }
  context.stroke()
  context.fillStyle = '#ffffff'
  context.fillRect(-48, -20, 84, 18)
  context.fillRect(-34, -33, 50, 14)
  context.fillStyle = PLAY[(kind * 2) % 6]
  context.fillRect(-52, -23, 92, 4)
  context.fillRect(-38, -36, 58, 4)
  context.fillStyle = '#6fa3ee'
  for (let pane = 0; pane < 6; pane += 1) context.fillRect(-43 + pane * 13, -16, 9, 8)
  context.fillStyle = PLAY[(kind * 2 + 1) % 6]
  context.beginPath()
  context.moveTo(-64, -4)
  context.lineTo(70, -7)
  context.quadraticCurveTo(58, 14, 44, 14)
  context.lineTo(-54, 14)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.9)'
  context.fillRect(-60, 0, 122, 3)
  context.restore()
}

type Kite = { x: number; y: number; phase: number; size: number; color: string; other: string }

function drawKite(context: Context, kite: Kite, { width, height }: LivingSceneViewport, scale: number, time: number, joy: number, wobble: number) {
  const wind = time * 0.75 + kite.phase
  const x = kite.x * width + Math.sin(wind) * 40 * scale
  const y = kite.y * height + Math.sin(wind * 1.7) * 20 * scale - joy * 22 * scale + wobble * 60 * scale * Math.abs(Math.sin(kite.phase))
  const size = 40 * kite.size * scale
  const turn = 0.32 + Math.cos(wind) * 0.24 + wobble * Math.sin(time * 6 + kite.phase) * 0.35
  context.strokeStyle = 'rgba(90,75,150,0.4)'
  context.lineWidth = 1.3 * scale
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(x + 24 * scale, lerp(y, height, 0.55), kite.x * width - 46 * scale, height * 0.94)
  context.stroke()
  context.save()
  context.translate(x, y)
  context.rotate(turn)
  context.lineCap = 'round'
  context.strokeStyle = kite.other
  context.lineWidth = 3.4 * scale
  context.beginPath()
  for (let step = 0; step <= 14; step += 1) {
    context.lineTo(Math.sin(step * 0.75 - time * 4.5 + kite.phase) * step * 0.09 * size, size * 1.25 + step * size * 0.17)
  }
  context.stroke()
  for (let bow = 1; bow < 4; bow += 1) {
    const step = bow * 4
    const at = Math.sin(step * 0.75 - time * 4.5 + kite.phase) * step * 0.09 * size
    const down = size * 1.25 + step * size * 0.17
    context.fillStyle = kite.color
    context.beginPath()
    context.moveTo(at, down)
    context.lineTo(at - size * 0.24, down - size * 0.13)
    context.lineTo(at - size * 0.24, down + size * 0.13)
    context.lineTo(at + size * 0.24, down - size * 0.13)
    context.lineTo(at + size * 0.24, down + size * 0.13)
    context.fill()
  }
  const corner = [[0, -size], [size * 0.78, 0], [0, size * 1.25], [-size * 0.78, 0]]
  corner.forEach(([toX, toY], index) => {
    const [nextX, nextY] = corner[(index + 1) % 4]
    context.fillStyle = index % 2 ? shade(kite.other, index === 1 ? 0 : 0.2) : shade(kite.color, index ? -0.08 : 0.12)
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(toX, toY)
    context.lineTo(nextX, nextY)
    context.fill()
  })
  context.restore()
}

/** Balanço gigante: quem está nele estica as pernas na ida e dobra na volta. */
function drawSwing(context: Context, x: number, ground: number, size: number, time: number, joy: number, seed: number) {
  const top = ground - size
  const rate = 1.55
  const reach = 0.72 + joy * 0.26
  const angle = Math.sin(time * rate) * reach
  const speed = Math.cos(time * rate)
  context.lineCap = 'round'
  context.fillStyle = 'rgba(70,50,140,0.15)'
  context.beginPath()
  context.ellipse(x + Math.sin(angle) * size * 0.4, ground, size * 0.24, size * 0.022, 0, 0, TAU)
  context.fill()
  const frame = (tone: number) => {
    context.strokeStyle = shade(PLAY[seed ? 1 : 0], tone)
    context.lineWidth = size * 0.036
    context.beginPath()
    context.moveTo(x - size * 0.34, ground)
    context.lineTo(x, top)
    context.lineTo(x + size * 0.34, ground)
    context.stroke()
  }
  context.save()
  context.translate(size * 0.05, -size * 0.018)
  frame(0.38)
  context.restore()
  const rope = size * 0.74
  const seatX = x + Math.sin(angle) * rope
  const seatY = top + Math.cos(angle) * rope
  context.save()
  context.translate(seatX, seatY)
  context.rotate(-angle)
  context.strokeStyle = '#7a68b8'
  context.lineWidth = size * 0.011
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, -rope)
  context.stroke()
  context.fillStyle = '#ffc83d'
  context.fillRect(-size * 0.075, -size * 0.012, size * 0.15, size * 0.026)
  const tall = size * 0.5
  const kick = 0.5 + speed * 0.5
  const pose: Pose = {
    lean: -0.36 * kick + 0.12,
    hip: 0,
    armL: [2.05 + kick * 0.3, 0.8],
    armR: [1.95 + kick * 0.3, 0.85],
    legL: [1.42, -1.5 + kick * 1.4],
    legR: [1.32, -1.4 + kick * 1.3],
  }
  drawFigure(context, -size * 0.01, tall * 0.47, tall, pose, {
    skin: SKINS[seed * 2], hair: seed ? '#5a2f1a' : '#1d1512', shirt: PLAY[seed ? 5 : 4], shorts: PLAY[seed ? 2 : 0], shoes: '#ffffff',
  })
  context.restore()
  frame(0)
  context.fillStyle = '#ffc83d'
  context.beginPath()
  context.arc(x, top, size * 0.035, 0, TAU)
  context.fill()
}

const topWidth = (v: number) => v < 0.5
  ? 0.05 + Math.sin((v / 0.5) * Math.PI * 0.5) ** 1.5 * 0.43
  : v < 0.8 ? 0.48 * Math.cos(((v - 0.5) / 0.3) * 1.36) + 0.02 : 0.055

/** Pião em volume: gomos coloridos dão a volta no eixo enquanto ele oscila. */
function drawTop(context: Context, x: number, ground: number, size: number, time: number, seed: number, joy: number, wobble: number) {
  const orbit = time * 0.5 + seed
  const tilt = Math.sin(time * 1.9 + seed) * (0.12 + wobble * 0.32)
  const hop = Math.abs(Math.sin(time * 3 + seed)) * joy * size * 0.4
  const atX = x + Math.cos(orbit) * size * 0.3
  const atY = ground + Math.sin(orbit) * size * 0.05
  context.fillStyle = 'rgba(70,50,140,0.2)'
  context.beginPath()
  context.ellipse(atX + size * 0.05, atY, size * (0.4 - (hop / size) * 0.3), size * 0.055, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(atX, atY - hop)
  context.rotate(tilt)
  const curve = (turn: number, back: boolean) => {
    for (let step = 0; step <= 16; step += 1) {
      const v = (back ? 16 - step : step) / 16 * 0.8
      context.lineTo(turn * topWidth(v) * size, -v * size + Math.sqrt(1 - turn * turn) * topWidth(v) * size * 0.1)
    }
  }
  const slices = 8
  const spin = wrap(time * 2, TAU / slices * 2)
  for (let slice = -1; slice <= slices; slice += 1) {
    const from = clamp((slice / slices) * TAU + spin - Math.PI, -Math.PI / 2, Math.PI / 2)
    const to = clamp(((slice + 1) / slices) * TAU + spin - Math.PI, -Math.PI / 2, Math.PI / 2)
    if (to - from < 0.001) continue
    context.fillStyle = PLAY[(wrap(slice, 2) * 2 + seed) % 6]
    context.beginPath()
    curve(Math.sin(from), false)
    curve(Math.sin(to), true)
    context.fill()
  }
  context.fillStyle = 'rgba(255,255,255,0.32)'
  context.beginPath()
  curve(-0.72, false)
  curve(-0.4, true)
  context.fill()
  context.fillStyle = 'rgba(40,20,90,0.16)'
  context.beginPath()
  curve(0.6, false)
  curve(1, true)
  context.fill()
  context.fillStyle = '#ffc83d'
  context.fillRect(-size * 0.045, -size * 1.02, size * 0.09, size * 0.25)
  context.beginPath()
  context.ellipse(0, -size * 1.02, size * 0.075, size * 0.04, 0, 0, TAU)
  context.fill()
  context.restore()
  context.strokeStyle = 'rgba(255,255,255,0.8)'
  context.lineWidth = size * 0.018
  context.lineCap = 'round'
  context.beginPath()
  ;[0, 1].forEach((line) => {
    const start = time * 3 + line * Math.PI
    context.moveTo(atX + Math.cos(start) * size * 0.62, atY - size * 0.42 - hop + Math.sin(start) * size * 0.12)
    context.ellipse(atX, atY - size * 0.42 - hop, size * 0.62, size * 0.12, 0, start, start + 0.9)
  })
  context.stroke()
}

/** Bola gigante que cruza a praça quicando e achata no chão. */
function drawBall(context: Context, { width, height }: LivingSceneViewport, scale: number, moment: number) {
  const progress = moment / 7
  if (progress > 1) return
  const radius = 56 * scale
  const x = lerp(-radius * 2, width + radius * 2, progress)
  const bounce = Math.abs(Math.cos(moment * 2.7))
  const press = (1 - clamp(bounce / 0.22)) * 0.24
  const ground = height * 0.84
  const y = ground - radius - bounce * 200 * scale
  context.fillStyle = `rgba(70,50,140,${0.24 - bounce * 0.15})`
  context.beginPath()
  context.ellipse(x, ground, radius * (1 - bounce * 0.3), radius * 0.15, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(x, y + press * radius)
  context.scale(1 + press, 1 - press)
  context.rotate((x / radius) * 0.7)
  for (let slice = 0; slice < 6; slice += 1) {
    context.fillStyle = slice % 2 ? '#ffffff' : PLAY[slice]
    context.beginPath()
    context.moveTo(0, 0)
    context.arc(0, 0, radius, (slice / 6) * TAU, ((slice + 1) / 6) * TAU)
    context.fill()
  }
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(0, 0, radius * 0.2, 0, TAU)
  context.fill()
  context.restore()
  context.fillStyle = 'rgba(255,255,255,0.45)'
  context.beginPath()
  context.ellipse(x - radius * 0.35, y - radius * 0.4, radius * 0.28, radius * 0.17, -0.7, 0, TAU)
  context.fill()
}

/** Ângulos de quadril e joelho para o pé alcançar um ponto (a partir do quadril). */
function reachLeg(x: number, y: number, bone: number): [number, number] {
  const distance = Math.min(Math.hypot(x, y), bone * 1.99)
  const half = Math.acos(distance / (bone * 2))
  return [Math.atan2(x, y) + half, -half * 2]
}

/** Malabarista de monociclo: pedala de verdade e joga as bolas em cascata. */
function drawUnicycle(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, joy: number, wobble: number) {
  const size = 176 * scale
  const wheel = size * 0.17
  const travel = Math.sin(time * 0.21)
  const x = width * (0.5 + travel * 0.3)
  const facing = Math.cos(time * 0.21) > 0 ? 1 : -1
  const turn = clamp(Math.abs(Math.cos(time * 0.21)) * 8, 0.12, 1)
  const roll = (x / wheel) * facing
  const ground = height * 0.8
  const hip = ground - wheel - size * 0.38
  context.fillStyle = 'rgba(70,50,140,0.18)'
  context.beginPath()
  context.ellipse(x, ground, size * 0.2, size * 0.024, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(x, ground)
  context.rotate(Math.sin(time * 1.7) * (0.035 + wobble * 0.12))
  context.translate(-x, -ground)
  context.save()
  context.translate(x, ground - wheel)
  context.scale(turn, 1)
  context.strokeStyle = '#3c2f78'
  context.lineWidth = size * 0.026
  context.beginPath()
  context.arc(0, 0, wheel * 0.94, 0, TAU)
  context.stroke()
  context.strokeStyle = '#ff7a59'
  context.lineWidth = size * 0.009
  context.beginPath()
  for (let spoke = 0; spoke < 6; spoke += 1) {
    const angle = roll * facing + (spoke / 6) * Math.PI
    context.moveTo(-Math.cos(angle) * wheel * 0.9, -Math.sin(angle) * wheel * 0.9)
    context.lineTo(Math.cos(angle) * wheel * 0.9, Math.sin(angle) * wheel * 0.9)
  }
  context.stroke()
  context.restore()
  context.strokeStyle = '#3c2f78'
  context.lineWidth = size * 0.022
  context.beginPath()
  context.moveTo(x, ground - wheel)
  context.lineTo(x, hip + size * 0.02)
  context.stroke()
  const crank = size * 0.075
  const pedal = (offset: number) => reachLeg(Math.cos(roll + offset) * crank, size * 0.36 + Math.sin(roll + offset) * crank, size * 0.24)
  const rate = 1.15
  const toss = time * rate * Math.PI
  const pose: Pose = {
    lean: 0.02,
    hip: 0,
    armL: [0.62 + Math.sin(toss) * 0.14, 1.1 + Math.sin(toss) * 0.3],
    armR: [-0.62 - Math.sin(toss + Math.PI) * 0.14, -1.1 - Math.sin(toss + Math.PI) * 0.3],
    legL: pedal(0),
    legR: pedal(Math.PI),
  }
  drawFigure(context, x, hip + size * 0.5, size, pose, { skin: '#c98f62', hair: '#2a1512', shirt: '#6d4fe0', shorts: '#ffc83d', socks: '#ffffff', shoes: '#ff7a59' }, facing)
  const balls = 5
  const tall = size * (0.62 + joy * 0.3)
  for (let ball = 0; ball < balls; ball += 1) {
    const cycle = wrap(time * rate * 0.4 + ball / balls)
    const side = cycle < 0.5 ? -1 : 1
    const flight = wrap(cycle * 2)
    const ballX = x + side * lerp(-0.25, 0.25, flight) * size
    const drop = wobble > 0.3 && ball === 0 ? wobble * size * 0.3 : 0
    const ballY = hip - size * 0.2 - Math.sin(flight * Math.PI) * tall + drop
    context.fillStyle = PLAY[ball + (ball > 0 ? 1 : 0)]
    context.beginPath()
    context.arc(ballX, ballY, size * 0.043, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.7)'
    context.beginPath()
    context.arc(ballX - size * 0.013, ballY - size * 0.015, size * 0.012, 0, TAU)
    context.fill()
  }
  context.restore()
}

function drawMusician(context: Context, x: number, y: number, size: number, phase: number, index: number, time: number, joy: number, wobble: number) {
  const part = index % 4 === 1 ? 'drum' : index % 4 === 3 ? 'tuba' : 'trumpet'
  const strike = Math.sin(phase * 2)
  const raise = joy * 0.4 + Math.max(0, Math.sin(time * 0.8 + index * 0.4)) * 0.16 - wobble * 0.7
  const walk = walkPose(phase)
  const hold: Pick<Pose, 'armL' | 'armR'> = part === 'drum'
    ? { armL: [0.95 + strike * 0.3, 0.75 + strike * 0.35], armR: [0.95 - strike * 0.3, 0.75 - strike * 0.35] }
    : part === 'tuba' ? { armL: [0.75, 1.5], armR: [0.6, 1.2] } : { armL: [1.1 + raise * 0.6, 1.5], armR: [1 + raise * 0.6, 1.45] }
  const pose: Pose = { ...walk, lean: -0.05 - Math.max(0, raise) * 0.22, ...hold }
  const style: FigureStyle = { skin: SKINS[index % 5], hair: '#2a1b18', shirt: '#ffffff', shorts: '#2f2a55', socks: '#c6363c', shoes: '#3a2430', sleeve: 'long' }
  context.fillStyle = 'rgba(70,50,140,0.16)'
  context.beginPath()
  context.ellipse(x, y, size * 0.2, size * 0.022, 0, 0, TAU)
  context.fill()
  const hipY = y - size * 0.5 + pose.hip * size
  if (part === 'tuba') {
    context.strokeStyle = '#d99a1c'
    context.lineWidth = size * 0.07
    context.beginPath()
    context.ellipse(x - size * 0.02, hipY - size * 0.17, size * 0.2, size * 0.25, 0.5, Math.PI * 0.6, Math.PI * 1.75)
    context.stroke()
  }
  drawFigure(context, x, y, size, pose, style)
  context.save()
  context.translate(x, hipY)
  context.rotate(pose.lean)
  // Colete bordado e gorro.
  context.fillStyle = '#c6363c'
  context.beginPath()
  context.moveTo(-size * 0.088, -size * 0.29)
  context.lineTo(size * 0.02, -size * 0.3)
  context.lineTo(size * 0.012, -size * 0.02)
  context.lineTo(-size * 0.07, -size * 0.02)
  context.fill()
  context.fillStyle = '#ffd36b'
  context.fillRect(size * 0.006, -size * 0.29, size * 0.012, size * 0.27)
  context.fillStyle = '#3d4f77'
  context.beginPath()
  context.moveTo(-size * 0.075, -size * 0.43)
  context.lineTo(-size * 0.055, -size * 0.49)
  context.lineTo(size * 0.055, -size * 0.485)
  context.lineTo(size * 0.066, -size * 0.43)
  context.fill()
  const brass = '#f2b632'
  if (part === 'drum') {
    context.fillStyle = '#c6363c'
    context.beginPath()
    context.ellipse(size * 0.21, -size * 0.12, size * 0.075, size * 0.17, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#fffaf0'
    context.beginPath()
    context.ellipse(size * 0.24, -size * 0.12, size * 0.06, size * 0.155, 0, 0, TAU)
    context.fill()
    context.strokeStyle = '#ffd36b'
    context.lineWidth = size * 0.014
    context.stroke()
  } else if (part === 'tuba') {
    context.translate(size * 0.06, -size * 0.38)
    context.strokeStyle = brass
    context.lineCap = 'round'
    context.lineWidth = size * 0.055
    context.beginPath()
    context.moveTo(size * 0.02, size * 0.02)
    context.quadraticCurveTo(size * 0.2, size * 0.18, size * 0.02, size * 0.33)
    context.moveTo(-size * 0.16, -size * 0.04)
    context.lineTo(-size * 0.05, -size * 0.22)
    context.stroke()
    context.save()
    context.translate(-size * 0.02, -size * 0.27)
    context.rotate(0.5)
    drawBell(context, size * (0.17 + Math.max(0, strike) * 0.012), brass)
    context.restore()
  } else {
    context.translate(size * 0.062, -size * 0.385)
    context.rotate(-0.08 - raise * 0.75)
    context.strokeStyle = brass
    context.lineCap = 'round'
    context.lineWidth = size * 0.022
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(size * 0.32, 0)
    context.stroke()
    context.lineWidth = size * 0.018
    context.beginPath()
    context.ellipse(size * 0.17, size * 0.028, size * 0.085, size * 0.03, 0, 0, TAU)
    context.stroke()
    context.fillStyle = brass
    context.beginPath()
    context.moveTo(size * 0.26, -size * 0.012)
    context.quadraticCurveTo(size * 0.35, -size * 0.02, size * 0.385, -size * 0.075)
    context.lineTo(size * 0.385, size * 0.075)
    context.quadraticCurveTo(size * 0.35, size * 0.02, size * 0.26, size * 0.012)
    context.fill()
    context.fillStyle = '#ffe49a'
    context.beginPath()
    context.ellipse(size * 0.385, 0, size * 0.016, size * 0.075, 0, 0, TAU)
    context.fill()
  }
  context.restore()
  if (part === 'drum') return
  for (let order = 0; order < 2; order += 1) {
    const life = wrap(time * 0.42 + order * 0.5 + index * 0.37)
    const noteX = x + size * (0.45 + life * 0.35) + Math.sin(life * 7 + index) * size * 0.07
    const noteY = hipY - size * (0.42 + life * 0.85)
    const tone = size * 0.05
    context.fillStyle = withAlpha(PLAY[(index + order * 3) % 6], Math.sin(life * Math.PI))
    context.beginPath()
    context.ellipse(noteX, noteY, tone * 0.75, tone * 0.52, -0.35, 0, TAU)
    context.rect(noteX + tone * 0.5, noteY - tone * 2.6, tone * 0.24, tone * 2.6)
    context.moveTo(noteX + tone * 0.5, noteY - tone * 2.6)
    context.quadraticCurveTo(noteX + tone * 1.7, noteY - tone * 2, noteX + tone * 1.3, noteY - tone * 1.1)
    context.quadraticCurveTo(noteX + tone * 1.4, noteY - tone * 1.7, noteX + tone * 0.5, noteY - tone * 1.9)
    context.fill()
  }
}

function drawBell(context: Context, radius: number, brass: string) {
  context.fillStyle = brass
  context.beginPath()
  context.moveTo(-radius * 0.2, radius * 0.8)
  context.quadraticCurveTo(-radius * 0.3, radius * 0.1, -radius, -radius * 0.1)
  context.lineTo(radius, -radius * 0.1)
  context.quadraticCurveTo(radius * 0.3, radius * 0.1, radius * 0.2, radius * 0.8)
  context.fill()
  context.fillStyle = '#ffe49a'
  context.beginPath()
  context.ellipse(0, -radius * 0.1, radius, radius * 0.34, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#c98a17'
  context.beginPath()
  context.ellipse(0, -radius * 0.06, radius * 0.6, radius * 0.18, 0, 0, TAU)
  context.fill()
}

/** Público na beira da tela girando fitas de ginástica. */
function drawDancers(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, joy: number, accent: number) {
  const count = width > height ? 6 : 3
  for (let index = 0; index < count; index += 1) {
    const facing = index % 2 ? -1 : 1
    const x = ((index + 0.5) / count) * width + Math.sin(index * 5) * 18 * scale
    const beat = time * (2.6 + joy) + index * 1.4
    const size = 176 * scale
    const y = height + 66 * scale - Math.max(0, Math.sin(beat * 1.5)) * joy * 34 * scale
    const swing = Math.sin(beat)
    const pose = blendPose({ ...POSES.stand, armL: [1.9 + swing * 0.5, 0.2 + swing * 0.3], armR: [-0.6, -0.5] }, { ...POSES.cheer, armL: [2.5 + swing * 0.4, 0.2] }, joy)
    const elbowX = Math.sin(pose.armL[0]) * size * 0.15
    const elbowY = Math.cos(pose.armL[0]) * size * 0.15
    const handX = x + facing * (Math.sin(pose.lean) * size * 0.3 + elbowX + Math.sin(pose.armL[0] + pose.armL[1]) * size * 0.15)
    const handY = y - size * 0.5 + pose.hip * size - Math.cos(pose.lean) * size * 0.27 + elbowY + Math.cos(pose.armL[0] + pose.armL[1]) * size * 0.15
    drawFigure(context, x, y, size, pose, { skin: SKINS[index % 5], hair: ['#2a1512', '#7a4a24', '#15100f'][index % 3], shirt: PLAY[(index + 3) % 6], shorts: '#4a3f86' }, facing)
    const tipX = handX + facing * size * 0.17
    const tipY = handY - size * (0.2 - swing * 0.08)
    context.strokeStyle = '#ffffff'
    context.lineCap = 'round'
    context.lineWidth = 3 * scale
    context.beginPath()
    context.moveTo(handX, handY)
    context.lineTo(tipX, tipY)
    context.stroke()
    context.strokeStyle = PLAY[index % 6]
    context.lineJoin = 'round'
    context.lineWidth = (6.5 + accent * 3) * scale
    context.beginPath()
    context.moveTo(tipX, tipY)
    for (let step = 1; step <= 30; step += 1) {
      const u = step / 30
      const coil = beat * 2.2 - step * 0.62
      context.lineTo(
        tipX + facing * u * size * 0.62 + Math.cos(coil) * size * 0.11 * u,
        tipY + Math.sin(coil) * size * (0.1 + joy * 0.05) * Math.min(1, u * 2.4) + u * u * size * 0.1,
      )
    }
    context.stroke()
  }
}

function drawBalloon(context: Context, x: number, y: number, size: number, color: string, time: number) {
  context.strokeStyle = 'rgba(90,75,150,0.5)'
  context.lineWidth = Math.max(1, size * 0.05)
  context.beginPath()
  context.moveTo(x, y + size * 1.2)
  context.quadraticCurveTo(x + Math.sin(time * 2) * size * 0.4, y + size * 2, x + Math.sin(time * 2 - 1) * size * 0.3, y + size * 2.8)
  context.stroke()
  context.fillStyle = color
  context.beginPath()
  context.ellipse(x, y, size, size * 1.18, 0, 0, TAU)
  context.moveTo(x - size * 0.16, y + size * 1.34)
  context.lineTo(x, y + size * 1.1)
  context.lineTo(x + size * 0.16, y + size * 1.34)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.5)'
  context.beginPath()
  context.ellipse(x - size * 0.36, y - size * 0.44, size * 0.17, size * 0.3, 0.5, 0, TAU)
  context.fill()
}
