import {
  createFalling,
  createFlag,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]
type Room = { x: number; y: number; focus: number; half: number }

/* Câmera na altura de um brinquedo: piso de z = 4 (perto) até a parede em WALL. */
const EYE = 2.6
const WALL = 13
const RING = { z: 7.1, depth: 2.65 }
const BRIGHT = ['#e8483f', '#2a86d1', '#f6b92f', '#3fae62', '#8a5bd0', '#ff7f3e']

/** Quarto de criança visto do chão: os brinquedos fazem festa e congelam quando alguém erra. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const room = createLayer(paintRoom)
    const light = createLayer(paintLight)
    const bears = [createBear('#c98a4c'), createBear('#8d5a3a'), createBear('#f0d2a4')]
    const robot = createRobot()
    const dino = createDino()
    const rabbit = createRabbit()
    const pennant = createFlag(60, 36, (context) => {
      context.fillStyle = '#e8483f'
      context.fillRect(0, 0, 60, 36)
      context.fillStyle = '#fff1da'
      context.fillRect(0, 13, 60, 10)
    })
    const jumpers = Array.from({ length: 7 }, (_, index) => ({
      x: (index + 0.3 + random() * 0.4) / 7, y: random(), speed: 0.045 + random() * 0.03, phase: random() * TAU, color: BRIGHT[index % 6],
    }))
    const marbles = Array.from({ length: 8 }, (_, index) => ({
      x: random(), z: 3.95 + random() * 0.8, speed: (index % 2 ? 1 : -1) * (0.035 + random() * 0.05), size: 0.13 + random() * 0.09, color: BRIGHT[(index * 5) % 6],
    }))
    const motes = Array.from({ length: 40 }, () => ({ x: random(), y: random(), phase: random() * TAU, size: 2 + random() * 4 }))
    const stars = createFalling({
      random, count: 34, flip: true, speed: [0.03, 0.075], size: [0.6, 1.4], sway: 0.03,
      draw(context, index) {
        context.fillStyle = BRIGHT[index % 6]
        if (index % 3) drawStar(context, 0, 0, 7)
        else context.fillRect(-6, -3.5, 12, 7)
      },
    })

    let time = 0
    let play = 0
    let joy = 0
    let alarm = 9
    let box = 9
    let current: LivingSceneViewport | null = null

    const spring = () => {
      box = 0
      emitAudioEvent?.({ cue: 'jump-in', x: 0.12, intensity: 0.25 })
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        alarm += delta
        joy = Math.max(0, joy - delta / 4)
        const moving = delta * (1 - limpness(alarm))
        play += moving
        box += moving
        if (box > 15) spring()
        jumpers.forEach((jumper) => { jumper.y = wrap(jumper.y + jumper.speed * moving) })
        marbles.forEach((marble) => { marble.x = wrap(marble.x + marble.speed * moving + 0.1, 1.2) - 0.1 })
        stars.update(moving)
      },
      react(moment) {
        if (moment === 'card-open') stars.gust()
        if (moment === 'correct' || moment === 'game-end') {
          alarm = 9
          joy = moment === 'game-end' ? 2.2 : 1
          stars.gust()
          spring()
        }
        if (moment === 'wrong') {
          joy = 0
          alarm = 0
        }
      },
      render(context, viewport) {
        const { width, height, density } = current ?? viewport
        const portrait = height > width
        const scale = viewportScale(viewport)
        const view: Room = { x: width / 2, y: height * (portrait ? 0.46 : 0.39), focus: height * (portrait ? 0.72 : 0.9), half: 0 }
        view.half = (width / 2) * (RING.z / view.focus)
        const limp = limpness(alarm)
        const drop = 1 - (1 - limp) ** 2 + Math.sin(clamp(alarm * 3) * Math.PI * 2) * 0.05 * limp
        const party = clamp(joy * 2)
        const hop = (offset: number) => Math.abs(Math.sin(play * 5.6 + offset)) * party
        const size = portrait ? 0.5 : 0.8

        room.draw(context, viewport)
        drawCurtains(context, viewport, time)
        drawHumanShadow(context, viewport, alarm)
        drawRocket(context, viewport, play, scale, party)
        drawCarLoop(context, view, viewport, play, limp)
        drawCastle(context, view, viewport, play, party, pennant)

        const place = (u: number, z: number) => {
          const ratio = view.focus / z
          return { x: u * width, y: view.y + EYE * ratio, unit: (ratio / 100) * size }
        }
        const shadow = (x: number, y: number, wide: number) => {
          context.fillStyle = 'rgba(80,40,10,0.26)'
          context.beginPath()
          context.ellipse(x, y, wide, wide * 0.17, 0, 0, TAU)
          context.fill()
        }

        const train = createTrain(view, play * (1 + party * 0.5), limp)
        drawTrack(context, view)
        train.filter((wagon) => wagon.z > RING.z).forEach((wagon) => drawWagon(context, view, wagon, play))

        // Banda de ursos no tapete, robô, coelho e dinossauro.
        ;[0.41, 0.53, 0.65].forEach((u, index) => {
          const spot = place(portrait ? 0.44 + index * 0.2 : u, 8.3 - (index === 1 ? 0.5 : 0))
          shadow(spot.x, spot.y, 62 * spot.unit * 1.7)
          bears[index](context, spot.x, spot.y - hop(index) * 34 * spot.unit, spot.unit * 1.5, play + index * 0.4, drop, index, party)
        })
        const march = Math.sin(play * 0.32)
        const robotSpot = place(0.2 + march * 0.055, portrait ? 7 : 6.3)
        shadow(robotSpot.x, robotSpot.y, 80 * robotSpot.unit * 1.5)
        robot(context, robotSpot.x, robotSpot.y - hop(1) * 22 * robotSpot.unit, robotSpot.unit * 1.42, play, drop, party)
        const dinoSpot = place((portrait ? 0.72 : 0.83) - march * 0.045, portrait ? 5.6 : 6.1)
        shadow(dinoSpot.x, dinoSpot.y, 130 * dinoSpot.unit * 1.3)
        dino(context, dinoSpot.x, dinoSpot.y - hop(2) * 30 * dinoSpot.unit, dinoSpot.unit * 1.42, play, drop, party)
        const rabbitSpot = place(portrait ? 0.34 : 0.33, portrait ? 5.35 : 5.8)
        shadow(rabbitSpot.x, rabbitSpot.y, 64 * rabbitSpot.unit * 1.5)
        rabbit(context, rabbitSpot.x, rabbitSpot.y - hop(3) * 26 * rabbitSpot.unit, rabbitSpot.unit * 1.32, play, drop, party)

        jumpers.forEach((jumper, index) => {
          if (index > 7 * density) return
          const landing = height * 0.78
          const y = lerp(-90 * scale, landing, clamp(jumper.y / 0.86))
          const fold = smoothstep((jumper.y - 0.86) * 16)
          const x = (jumper.x + Math.sin(play * 0.7 + jumper.phase) * 0.03 * (1 - fold)) * width
          drawParachutist(context, x, y, scale * (0.95 + (index % 3) * 0.16), Math.sin(play * 1.3 + jumper.phase) * 0.17 * (1 - fold), jumper.color, fold, 1 - smoothstep((jumper.y - 0.95) * 20))
        })

        drawBall(context, viewport, play, scale, limp)
        train.filter((wagon) => wagon.z <= RING.z).forEach((wagon) => drawWagon(context, view, wagon, play))

        marbles.forEach((marble) => {
          const ratio = view.focus / marble.z
          drawMarble(context, marble.x * width, view.y + EYE * ratio - marble.size * ratio, marble.size * ratio, marble.x * width / (marble.size * ratio), marble.color)
        })
        drawSpringBox(context, width * (portrait ? 0.13 : 0.075), height * 1.0, (portrait ? 0.66 : 1.05) * scale, box, play, party, limp)
        drawBlocks(context, width * (portrait ? 0.9 : 0.93), height * 1.01, (portrait ? 0.62 : 1) * scale)

        light.draw(context, viewport)
        motes.forEach((mote, index) => {
          if (index > 40 * density) return
          const x = wrap(mote.x + time * 0.006 + Math.sin(time * 0.3 + mote.phase) * 0.02) * width
          const y = wrap(mote.y - time * 0.008) * height
          drawGlow(context, x, y, mote.size * 2 * scale, '#fff3c4', 0.35 + Math.sin(time + mote.phase) * 0.3)
        })
        stars.draw(context, viewport)
      },
    }
  },
}

/** 0 brincando, 1 caído. Cai depressa, espera o "humano" passar e levanta com calma. */
function limpness(alarm: number) {
  if (alarm > 3.6) return 0
  return smoothstep(alarm / 0.34) * (1 - smoothstep((alarm - 2.5) / 0.9))
}

/* ── Quarto ───────────────────────────────────────────────────────────────── */

function paintRoom(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const portrait = height > width
  const eyeY = height * (portrait ? 0.46 : 0.39)
  const focus = height * (portrait ? 0.72 : 0.9)
  const floor = eyeY + (EYE * focus) / WALL
  const unit = viewportScale(viewport)
  fillGradient(context, 0, 0, width, floor, [[0, '#6fb8e4'], [1, '#c4e6f7']])
  const stripe = 74 * unit
  for (let x = 0; x < width; x += stripe) {
    context.fillStyle = 'rgba(255,255,255,0.2)'
    context.fillRect(x, 0, stripe / 2, floor)
    for (let y = 26 * unit; y < floor; y += 74 * unit) {
      context.fillStyle = 'rgba(255,255,255,0.5)'
      drawStar(context, x + stripe * 0.75, y + ((x / stripe) % 2 ? 37 * unit : 0), 7 * unit)
    }
  }
  // Janela com jardim.
  const windowX = width * (portrait ? 0.08 : 0.1)
  const windowY = height * (portrait ? 0.12 : 0.05)
  const wide = width * (portrait ? 0.42 : 0.24)
  const tall = height * (portrait ? 0.24 : 0.37)
  context.fillStyle = 'rgba(40,80,120,0.2)'
  context.fillRect(windowX - 8, windowY - 4, wide + 34, tall + 34)
  context.fillStyle = '#ffffff'
  context.fillRect(windowX - 14 * unit, windowY - 14 * unit, wide + 28 * unit, tall + 28 * unit)
  context.save()
  context.beginPath()
  context.rect(windowX, windowY, wide, tall)
  context.clip()
  fillGradient(context, windowX, windowY, wide, tall, [[0, '#a6dcfb'], [0.6, '#fdf6d6'], [1, '#fbe7a8']])
  const sun = context.createRadialGradient(windowX + wide * 0.3, windowY + tall * 0.3, 0, windowX + wide * 0.3, windowY + tall * 0.3, tall)
  sun.addColorStop(0, 'rgba(255,255,240,1)')
  sun.addColorStop(0.25, 'rgba(255,247,200,0.85)')
  sun.addColorStop(1, 'rgba(255,247,200,0)')
  context.fillStyle = sun
  context.fillRect(windowX, windowY, wide, tall)
  ;[[0.1, 0.9, 0.3, '#7cbf6d'], [0.45, 1, 0.34, '#5faa5e'], [0.86, 0.86, 0.32, '#8dcb70'], [0.98, 0.98, 0.28, '#4f9b57']].forEach(([u, v, r, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.arc(windowX + wide * Number(u), windowY + tall * Number(v), tall * Number(r), 0, TAU)
    context.fill()
  })
  context.restore()
  context.fillStyle = '#ffffff'
  context.fillRect(windowX + wide / 2 - 4 * unit, windowY, 8 * unit, tall)
  context.fillRect(windowX, windowY + tall * 0.46, wide, 7 * unit)
  context.fillStyle = '#e9eef2'
  context.fillRect(windowX - 26 * unit, windowY + tall + 12 * unit, wide + 52 * unit, 14 * unit)

  // Prateleira com livros.
  const shelfX = width * (portrait ? 0.58 : 0.43)
  const shelfWide = width * (portrait ? 0.4 : 0.33)
  ;[0.17, 0.35].forEach((v, row) => {
    const y = height * (portrait ? v * 0.62 + 0.09 : v)
    let x = shelfX + 12 * unit
    for (let book = 0; x < shelfX + shelfWide - 22 * unit; book += 1) {
      const thick = (13 + ((book * 7 + row * 5) % 13)) * unit
      const high = (50 + ((book * 23 + row * 11) % 28)) * unit
      if ((book + row * 3) % 7 === 5) {
        const ball = 20 * unit
        const shine = context.createRadialGradient(x + ball * 0.7, y - ball * 1.3, 0, x + ball, y - ball, ball)
        shine.addColorStop(0, '#fff3c8')
        shine.addColorStop(1, row ? '#e8483f' : '#f6b92f')
        context.fillStyle = shine
        context.beginPath()
        context.arc(x + ball, y - ball, ball, 0, TAU)
        context.fill()
        x += ball * 2 + 6 * unit
        continue
      }
      const color = BRIGHT[(book * 5 + row * 2) % 6]
      context.fillStyle = shade(color, -0.08)
      context.fillRect(x, y - high, thick, high)
      context.fillStyle = shade(color, 0.32)
      context.fillRect(x, y - high, thick * 0.26, high)
      context.fillStyle = 'rgba(255,255,255,0.7)'
      context.fillRect(x + 2, y - high * 0.78, thick - 4, 4 * unit)
      x += thick + 1.5
    }
    context.fillStyle = 'rgba(40,70,110,0.22)'
    context.fillRect(shelfX + 6, y + 14 * unit, shelfWide, 12 * unit)
    fillGradient(context, shelfX, y, shelfWide, 15 * unit, [[0, '#f1cf9b'], [0.3, '#d9a765'], [1, '#a87339']])
  })

  // Rodapé, piso de tábuas em perspectiva e tapete redondo.
  fillGradient(context, 0, floor - 26 * unit, width, 26 * unit, [[0, '#ffffff'], [0.8, '#e6eef4'], [1, '#b9c8d4']])
  fillGradient(context, 0, floor, width, height - floor, [[0, '#c98f55'], [0.35, '#e0ab6b'], [1, '#c6864a']])
  const project = (x: number, z: number): Point => [width / 2 + (x * focus) / z, eyeY + (EYE * focus) / z]
  for (let plank = -26; plank < 26; plank += 1) {
    const a = project(plank * 0.62, WALL)
    const b = project((plank + 1) * 0.62, WALL)
    const c = project((plank + 1) * 0.62, 3.4)
    const d = project(plank * 0.62, 3.4)
    const tone = wrap(plank * 0.37)
    context.fillStyle = tone < 0.5 ? `rgba(120,64,20,${0.05 + tone * 0.18})` : `rgba(255,226,170,${(tone - 0.5) * 0.36})`
    context.beginPath()
    context.moveTo(a[0], a[1])
    context.lineTo(b[0], b[1])
    context.lineTo(c[0], c[1])
    context.lineTo(d[0], d[1])
    context.fill()
    context.strokeStyle = 'rgba(94,50,16,0.4)'
    context.lineWidth = 1.4
    context.beginPath()
    context.moveTo(a[0], a[1])
    context.lineTo(d[0], d[1])
    const seam = 4.4 + wrap(plank * 0.73) * 7
    const left = project(plank * 0.62, seam)
    const right = project((plank + 1) * 0.62, seam)
    context.moveTo(left[0], left[1])
    context.lineTo(right[0], right[1])
    context.stroke()
  }
  const half = (width / 2) * (RING.z / focus)
  ;[[0.66, '#2a78c8'], [0.6, '#fff3d6'], [0.52, '#e8604f'], [0.4, '#ffd166'], [0.27, '#fff3d6'], [0.15, '#4fb39a']].forEach(([reach, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    for (let step = 0; step < 60; step += 1) {
      const angle = (step / 60) * TAU
      const [px, py] = project(Math.cos(angle) * half * 0.86 * Number(reach) * 1.12, RING.z + Math.sin(angle) * RING.depth * Number(reach) * 1.12)
      context.lineTo(px, py)
    }
    context.fill()
  })

  // Cama à direita, com colcha de retalhos.
  if (!portrait) {
    const bedX = width * 0.8
    const bedY = height * 0.3
    context.fillStyle = 'rgba(80,40,10,0.28)'
    context.beginPath()
    context.moveTo(bedX - 30, floor + 26 * unit)
    context.lineTo(width, floor + 86 * unit)
    context.lineTo(width, floor - 20)
    context.lineTo(bedX, floor - 20)
    context.fill()
    fillGradient(context, bedX - 12 * unit, bedY - 70 * unit, 24 * unit, floor - bedY + 92 * unit, [[0, '#f3cf97'], [1, '#a06a35']])
    context.fillStyle = '#d99b58'
    context.beginPath()
    context.arc(bedX, bedY - 76 * unit, 18 * unit, 0, TAU)
    context.fill()
    context.fillStyle = '#fff6ea'
    context.beginPath()
    context.moveTo(bedX + 6, bedY - 14 * unit)
    context.quadraticCurveTo(width * 0.86, bedY - 74 * unit, width + 10, bedY - 44 * unit)
    context.lineTo(width + 10, bedY + 30 * unit)
    context.lineTo(bedX + 6, bedY + 20 * unit)
    context.fill()
    const patch = 52 * unit
    context.save()
    context.beginPath()
    context.moveTo(bedX + 8 * unit, bedY + 4 * unit)
    context.quadraticCurveTo(width * 0.9, bedY - 14 * unit, width + 10, bedY + 14 * unit)
    context.lineTo(width + 10, floor + 50 * unit)
    for (let wave = 4; wave >= 0; wave -= 1) {
      const from = lerp(bedX + 8 * unit, width + 10, wave / 5)
      context.quadraticCurveTo(from + 24 * unit, floor + (wave * 9 + 34) * unit, from, floor + (wave * 9 - 6) * unit)
    }
    context.clip()
    for (let row = 0; row < 9; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const color = ['#ef6b5d', '#ffd166', '#6fb7e6', '#fff1da', '#7cc58e'][(row * 2 + column * 3) % 5]
        const x = bedX + column * patch
        const y = bedY - 12 * unit + row * patch + column * 3 * unit
        context.fillStyle = color
        context.fillRect(x, y, patch + 1, patch + 4)
        context.strokeStyle = 'rgba(255,255,255,0.6)'
        context.lineWidth = 1.5
        context.setLineDash([5, 4])
        context.strokeRect(x + 4, y + 4, patch - 8, patch - 8)
        context.setLineDash([])
      }
    }
    fillGradient(context, bedX, bedY - 20, width - bedX, floor - bedY + 90 * unit, [[0, 'rgba(255,255,255,0.22)'], [0.3, 'rgba(255,255,255,0)'], [1, 'rgba(70,30,60,0.42)']])
    context.restore()
  }
}

function paintLight(context: Context, { width, height }: LivingSceneViewport) {
  const reach = Math.max(width, height)
  const glow = context.createRadialGradient(width * 0.18, height * 0.16, 0, width * 0.18, height * 0.16, reach)
  glow.addColorStop(0, 'rgba(255,240,190,0.5)')
  glow.addColorStop(0.4, 'rgba(255,224,160,0.14)')
  glow.addColorStop(1, 'rgba(90,40,60,0.26)')
  context.fillStyle = glow
  context.fillRect(0, 0, width, height)
  context.fillStyle = 'rgba(255,248,214,0.13)'
  ;[0, 0.1].forEach((shift) => {
    context.beginPath()
    context.moveTo(width * (0.12 + shift), height * 0.06)
    context.lineTo(width * (0.21 + shift), height * 0.06)
    context.lineTo(width * (0.62 + shift * 2.2), height)
    context.lineTo(width * (0.36 + shift * 2.2), height)
    context.fill()
  })
}

function drawCurtains(context: Context, viewport: LivingSceneViewport, time: number) {
  const { width, height } = viewport
  const portrait = height > width
  const unit = viewportScale(viewport)
  const left = width * (portrait ? 0.08 : 0.1) - 30 * unit
  const right = left + width * (portrait ? 0.42 : 0.24) + 60 * unit
  const top = height * (portrait ? 0.12 : 0.05) - 24 * unit
  const bottom = top + height * (portrait ? 0.29 : 0.47)
  ;[left, right].forEach((x, index) => {
    const inward = index ? -1 : 1
    for (let fold = 0; fold < 4; fold += 1) {
      const sway = Math.sin(time * 0.9 + fold * 0.5 + index) * 9 * unit
      const near = x + inward * fold * 17 * unit
      context.fillStyle = ['#f4655a', '#e8483f', '#f9857a', '#d93d38'][fold]
      context.beginPath()
      context.moveTo(near, top)
      context.lineTo(near + inward * 20 * unit, top)
      context.quadraticCurveTo(near + inward * 24 * unit, (top + bottom) / 2, near + inward * 15 * unit + sway, bottom)
      context.lineTo(near - inward * 4 * unit + sway, bottom)
      context.quadraticCurveTo(near, (top + bottom) / 2, near, top)
      context.fill()
    }
  })
  context.strokeStyle = '#a87339'
  context.lineWidth = 9 * unit
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(left - 14 * unit, top)
  context.lineTo(right + 14 * unit, top)
  context.stroke()
}

/** Sombra suave de alguém passando na porta enquanto os brinquedos fingem. */
function drawHumanShadow(context: Context, { width, height }: LivingSceneViewport, alarm: number) {
  if (alarm > 3.2) return
  const pass = clamp((alarm - 0.2) / 2.6)
  const alpha = Math.sin(pass * Math.PI) * 0.26
  const x = lerp(width * 1.02, width * 0.52, smoothstep(Math.min(1, pass * 1.5))) + smoothstep((pass - 0.62) * 3) * width * 0.6
  const size = height * 0.62
  const y = height * 0.62 - Math.abs(Math.sin(alarm * 5)) * 5
  context.fillStyle = `rgba(40,50,96,${alpha})`
  context.beginPath()
  context.moveTo(x - size * 0.3, y)
  context.bezierCurveTo(x - size * 0.32, y - size * 0.46, x - size * 0.24, y - size * 0.58, x - size * 0.07, y - size * 0.62)
  context.lineTo(x - size * 0.06, y - size * 0.67)
  context.bezierCurveTo(x - size * 0.17, y - size * 0.76, x - size * 0.12, y - size * 0.97, x, y - size * 0.97)
  context.bezierCurveTo(x + size * 0.12, y - size * 0.97, x + size * 0.17, y - size * 0.76, x + size * 0.06, y - size * 0.67)
  context.lineTo(x + size * 0.07, y - size * 0.62)
  context.bezierCurveTo(x + size * 0.24, y - size * 0.58, x + size * 0.32, y - size * 0.46, x + size * 0.3, y)
  context.fill()
}

/* ── Trem e pistas ────────────────────────────────────────────────────────── */

type Wagon = { x: number; z: number; heading: number; kind: number; tilt: number }

function ringPoint(view: Room, angle: number): Point {
  return [Math.cos(angle) * view.half * 0.86, RING.z + Math.sin(angle) * RING.depth]
}

function toScreen(view: Room, x: number, y: number, z: number): Point {
  const ratio = view.focus / z
  return [view.x + x * ratio, view.y + (EYE - y) * ratio]
}

function createTrain(view: Room, play: number, limp: number): Wagon[] {
  const reach = view.half * 0.86
  const gap = 0.92 / Math.max(1.4, Math.sqrt((reach * reach + RING.depth * RING.depth) / 2))
  return Array.from({ length: 6 }, (_, kind) => {
    const angle = -play * 0.3 + kind * gap + 0.4
    const [x, z] = ringPoint(view, angle)
    const heading = Math.atan2(-Math.cos(angle) * RING.depth, Math.sin(angle) * reach)
    return { x, z, heading, kind, tilt: limp * (kind % 2 ? 0.06 : -0.06) }
  }).sort((a, b) => b.z - a.z)
}

function drawTrack(context: Context, view: Room) {
  context.lineCap = 'round'
  const reach = view.half * 0.86
  for (let tie = 0; tie < 64; tie += 1) {
    const angle = (tie / 64) * TAU
    const normalX = Math.cos(angle) * RING.depth
    const normalZ = Math.sin(angle) * reach
    const length = Math.hypot(normalX, normalZ) || 1
    const [x, z] = ringPoint(view, angle)
    const a = toScreen(view, x - (normalX / length) * 0.42, 0.02, z - (normalZ / length) * 0.42)
    const b = toScreen(view, x + (normalX / length) * 0.42, 0.02, z + (normalZ / length) * 0.42)
    context.strokeStyle = '#8a5a2e'
    context.lineWidth = (view.focus / z) * 0.13
    context.beginPath()
    context.moveTo(a[0], a[1])
    context.lineTo(b[0], b[1])
    context.stroke()
  }
  ;[-0.24, 0.24].forEach((side) => {
    ;[['#5f3b1c', 0, 0.09], ['#f0c98c', 0.07, 0.06]].forEach(([color, up, wide]) => {
      context.strokeStyle = String(color)
      for (let piece = 0; piece < 40; piece += 1) {
        const from = (piece / 40) * TAU
        const [x, z] = ringPoint(view, from)
        const [nextX, nextZ] = ringPoint(view, from + TAU / 40)
        const grow = 1 + side / Math.max(1.5, Math.hypot(x, z - RING.z))
        const a = toScreen(view, x * grow, 0.04 + Number(up), RING.z + (z - RING.z) * grow)
        const b = toScreen(view, nextX * grow, 0.04 + Number(up), RING.z + (nextZ - RING.z) * grow)
        context.lineWidth = (view.focus / z) * Number(wide)
        context.beginPath()
        context.moveTo(a[0], a[1])
        context.lineTo(b[0], b[1])
        context.stroke()
      }
    })
  })
}

/** Bloco de madeira girado no plano do chão. */
function drawBlock(context: Context, view: Room, wagon: Wagon, along: number, bottom: number, length: number, width: number, height: number, color: string) {
  const cos = Math.cos(wagon.heading)
  const sin = Math.sin(wagon.heading)
  const corner = (a: number, b: number, up: number) => {
    const u = along + (a * length) / 2
    const v = (b * width) / 2
    return toScreen(view, wagon.x + cos * u - sin * v, up + v * wagon.tilt, wagon.z + sin * u + cos * v)
  }
  const points = [
    corner(-1, -1, bottom), corner(1, -1, bottom), corner(1, 1, bottom), corner(-1, 1, bottom),
    corner(-1, -1, bottom + height), corner(1, -1, bottom + height), corner(1, 1, bottom + height), corner(-1, 1, bottom + height),
  ]
  const face = (order: readonly number[], tone: number) => {
    const [a, b, c, d] = order.map((index) => points[index])
    if ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) >= 0) return
    context.fillStyle = shade(color, tone)
    context.beginPath()
    context.moveTo(a[0], a[1])
    context.lineTo(b[0], b[1])
    context.lineTo(c[0], c[1])
    context.lineTo(d[0], d[1])
    context.fill()
  }
  face([0, 1, 5, 4], 0)
  face([1, 2, 6, 5], -0.16)
  face([2, 3, 7, 6], -0.05)
  face([3, 0, 4, 7], -0.24)
  face([4, 5, 6, 7], 0.34)
}

function drawWagon(context: Context, view: Room, wagon: Wagon, play: number) {
  const ratio = view.focus / wagon.z
  const cos = Math.cos(wagon.heading)
  const sin = Math.sin(wagon.heading)
  // Lado do trem que olha para a câmera.
  const side = cos > 0 ? -1 : 1
  const base = toScreen(view, wagon.x, 0, wagon.z)
  context.fillStyle = 'rgba(80,40,10,0.24)'
  context.beginPath()
  context.ellipse(base[0], base[1] + ratio * 0.06, ratio * 0.56, ratio * 0.15, 0, 0, TAU)
  context.fill()
  drawBlock(context, view, wagon, 0, 0.2, 0.84, 0.5, 0.12, '#b97a3e')
  const loco = wagon.kind === 0
  const color = loco ? '#e8483f' : BRIGHT[wagon.kind]
  if (loco) {
    const cab = () => {
      drawBlock(context, view, wagon, -0.2, 0.32, 0.36, 0.48, 0.52, '#2a86d1')
      drawBlock(context, view, wagon, -0.2, 0.84, 0.5, 0.58, 0.08, '#f6b92f')
    }
    const nose = () => {
      drawBlock(context, view, wagon, 0.18, 0.32, 0.44, 0.38, 0.34, color)
      drawBlock(context, view, wagon, 0.26, 0.66, 0.15, 0.15, 0.24, '#f6b92f')
      drawBlock(context, view, wagon, 0.26, 0.9, 0.22, 0.22, 0.05, '#c0392f')
    }
    if (sin > 0) { nose(); cab() } else { cab(); nose() }
  } else {
    drawBlock(context, view, wagon, 0, 0.32, 0.78, 0.46, 0.26, color)
    const load = BRIGHT[(wagon.kind + 2) % 6]
    if (wagon.kind % 2) {
      drawBlock(context, view, wagon, -0.18, 0.58, 0.28, 0.28, 0.26, load)
      drawBlock(context, view, wagon, 0.18, 0.58, 0.28, 0.28, 0.26, BRIGHT[(wagon.kind + 4) % 6])
    } else {
      ;[-0.2, 0.2].forEach((shift, index) => {
        const [x, y] = toScreen(view, wagon.x + cos * shift, 0.72, wagon.z + sin * shift)
        drawMarble(context, x, y, ratio * 0.17, index, index ? load : '#ffffff')
      })
    }
  }
  // Rodas em elipse conforme o ângulo da curva.
  const flat = Math.max(0.24, Math.abs(cos))
  ;[-0.26, 0.26].forEach((shift) => {
    const [x, y] = toScreen(view, wagon.x + cos * shift - sin * side * 0.28, 0.17, wagon.z + sin * shift + cos * side * 0.28)
    context.save()
    context.translate(x, y)
    context.scale(flat, 1)
    context.fillStyle = '#7b4a22'
    context.beginPath()
    context.arc(0, 0, ratio * 0.17, 0, TAU)
    context.fill()
    context.fillStyle = '#f6d59d'
    context.beginPath()
    context.arc(0, 0, ratio * 0.12, 0, TAU)
    context.fill()
    context.rotate((play * 1.9) * (cos > 0 ? 1 : -1))
    context.fillStyle = '#e8483f'
    ;[0, 1, 2, 3].forEach((spoke) => {
      context.beginPath()
      context.arc(Math.cos((spoke * TAU) / 4) * ratio * 0.065, Math.sin((spoke * TAU) / 4) * ratio * 0.065, ratio * 0.026, 0, TAU)
      context.fill()
    })
    context.restore()
  })
  if (loco) {
    for (let puff = 0; puff < 6; puff += 1) {
      const age = wrap(play * 0.55 + puff / 6)
      const [x, y] = toScreen(view, wagon.x + cos * (0.26 - age * 1.5), 1 + age * 1.1, wagon.z + sin * (0.26 - age * 1.5) * 0.6)
      context.fillStyle = `rgba(255,255,255,${Math.sin(age * Math.PI) * 0.85})`
      context.beginPath()
      context.arc(x, y, ratio * (0.09 + age * 0.22), 0, TAU)
      context.fill()
    }
  }
}

/** Pista com looping: três carrinhos descem, giram e saem pelo tapete. */
function drawCarLoop(context: Context, view: Room, { width, height }: LivingSceneViewport, play: number, limp: number) {
  const portrait = height > width
  const ratio = view.focus / 10.8
  const ground = view.y + EYE * ratio
  const radius = ratio * (portrait ? 0.98 : 1.25)
  const centerX = width * (portrait ? 0.24 : 0.185)
  const start = -60
  const rampX = centerX - radius * 1.7
  const end = centerX + radius * (portrait ? 1.7 : 2.3)
  const ramp = Math.max(60, rampX - start)
  const total = ramp + (centerX - rampX) + TAU * radius + (end - centerX)
  const at = (distance: number): readonly [number, number, number] => {
    if (distance < ramp) {
      const u = distance / ramp
      const y = ground - radius * 1.9 * (1 - smoothstep(u))
      return [start + distance, y, Math.atan2(radius * 1.9 * 6 * u * (1 - u), ramp)]
    }
    const flat = distance - ramp
    if (flat < centerX - rampX) return [rampX + flat, ground, 0]
    const round = flat - (centerX - rampX)
    if (round < TAU * radius) {
      const angle = round / radius
      return [centerX + Math.sin(angle) * radius + (angle / TAU - 0.5) * 16, ground - radius + Math.cos(angle) * radius, -angle]
    }
    return [centerX + round - TAU * radius + 8, ground, 0]
  }
  context.lineJoin = 'round'
  context.lineCap = 'round'
  context.strokeStyle = '#b5793c'
  context.lineWidth = ratio * 0.09
  ;[0.1, 0.45].forEach((u) => {
    const [x, y] = at(ramp * u)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x, ground + 4)
    context.stroke()
  })
  ;[['#4d2f94', ratio * 0.2, 3], ['#9a6cf0', ratio * 0.13, 0], ['#d9c4ff', ratio * 0.03, -2]].forEach(([color, wide, shift]) => {
    context.strokeStyle = String(color)
    context.lineWidth = Number(wide)
    context.beginPath()
    for (let step = 0; step <= 110; step += 1) {
      const [x, y] = at((step / 110) * total)
      context.lineTo(x, y + ratio * 0.09 + Number(shift))
    }
    context.stroke()
  })
  for (let car = 0; car < 4; car += 1) {
    const cycle = wrap(play * 0.17 + car * 0.25)
    const [x, y, angle] = at(total * (cycle < 0.3 ? cycle * 0.6 : lerp(0.18, 1, (cycle - 0.3) / 0.7)))
    context.save()
    context.globalAlpha = smoothstep(cycle * 20) * smoothstep((1 - cycle) * 20)
    context.translate(x, y)
    context.rotate(angle + limp * 0.1)
    drawToyCar(context, ratio * 0.34, BRIGHT[(car * 2 + 1) % 6])
    context.restore()
  }
}

function drawToyCar(context: Context, size: number, color: string) {
  context.save()
  context.scale(size / 20, size / 20)
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-23, -2)
  context.quadraticCurveTo(-23, -11, -12, -12)
  context.quadraticCurveTo(-6, -21, 3, -20)
  context.quadraticCurveTo(10, -19, 13, -11)
  context.quadraticCurveTo(24, -9, 24, -2)
  context.closePath()
  context.fill()
  context.fillStyle = '#d6f0ff'
  context.beginPath()
  context.moveTo(-8, -12)
  context.quadraticCurveTo(-3, -18, 3, -17)
  context.quadraticCurveTo(7, -16, 9, -11)
  context.closePath()
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.65)'
  context.fillRect(-19, -8, 34, 2)
  ;[-13, 14].forEach((wheel) => {
    context.fillStyle = '#2c2730'
    context.beginPath()
    context.arc(wheel, -2, 5.6, 0, TAU)
    context.fill()
    context.fillStyle = '#ffe08a'
    context.beginPath()
    context.arc(wheel, -2, 2.4, 0, TAU)
    context.fill()
  })
  context.restore()
}

/* ── Castelo, foguete e coisas soltas ─────────────────────────────────────── */

function drawCastle(context: Context, view: Room, { width, height }: LivingSceneViewport, play: number, party: number, pennant: ReturnType<typeof createFlag>) {
  const portrait = height > width
  const ratio = view.focus / 11.2
  const unit = (ratio / 58) * (portrait ? 0.66 : 1)
  const x = width * (portrait ? 0.74 : 0.665)
  const y = view.y + EYE * ratio
  context.save()
  context.translate(x, y)
  context.scale(unit, unit)
  context.fillStyle = 'rgba(80,40,10,0.26)'
  context.beginPath()
  context.ellipse(0, 2, 142, 12, 0, 0, TAU)
  context.fill()
  const block = (left: number, top: number, wide: number, tall: number, color: string) => {
    context.fillStyle = color
    context.fillRect(left, top, wide, tall)
    context.fillStyle = 'rgba(255,255,255,0.35)'
    context.fillRect(left, top, wide, 4)
    context.fillRect(left, top, 4, tall)
    context.fillStyle = 'rgba(70,30,20,0.22)'
    context.fillRect(left + wide - 6, top, 6, tall)
    context.fillRect(left, top + tall - 3, wide, 3)
  }
  const tower = (center: number, rows: number, colors: readonly string[], roof: string, shift: number) => {
    for (let row = 0; row < rows; row += 1) {
      const jump = Math.max(0, Math.sin(play * 6 - row * 0.8 + shift)) * party * 9 * row * 0.4
      block(center - 25, -(row + 1) * 32 - jump, 50, 32, colors[row % colors.length])
      if (row === rows - 1) {
        const top = -rows * 32 - jump
        context.fillStyle = roof
        context.beginPath()
        context.moveTo(center - 31, top)
        context.lineTo(center, top - 54)
        context.lineTo(center + 31, top)
        context.fill()
        context.fillStyle = 'rgba(255,255,255,0.3)'
        context.beginPath()
        context.moveTo(center - 31, top)
        context.lineTo(center, top - 54)
        context.lineTo(center - 8, top)
        context.fill()
        context.strokeStyle = '#8a5a2e'
        context.lineWidth = 3
        context.beginPath()
        context.moveTo(center, top - 50)
        context.lineTo(center, top - 88)
        context.stroke()
        pennant(context, center, top - 88, 0.62, play + shift, 1)
      }
    }
  }
  tower(-104, 5, ['#f6b92f', '#e8483f', '#2a86d1'], '#8a5bd0', 0)
  tower(104, 5, ['#3fae62', '#f6b92f', '#ff7f3e'], '#e8483f', 1.2)
  ;[-62, -21, 20].forEach((left, index) => block(left, -128, 41, 38, BRIGHT[(index * 2 + 1) % 6]))
  ;[-62, 20].forEach((left, index) => block(left, -90, 41, 90, index ? '#ff9d5c' : '#5fb0e8'))
  context.fillStyle = '#6b4320'
  context.fillRect(-21, -90, 41, 90)
  context.fillStyle = '#3f2510'
  context.beginPath()
  context.arc(0, -46, 20, Math.PI, 0)
  context.lineTo(20, 0)
  context.lineTo(-20, 0)
  context.fill()
  ;[-62, -34, -6, 22, 48].forEach((left, index) => block(left, -146, 15, 18, BRIGHT[index % 6]))
  tower(0, 7, ['#e8483f', '#fff1da', '#2a86d1', '#fff1da'], '#3fae62', 2.4)
  context.fillStyle = '#3f2510'
  context.beginPath()
  context.arc(0, -46, 20, Math.PI, 0)
  context.lineTo(20, 0)
  context.lineTo(-20, 0)
  context.fill()
  context.restore()
}

/** Foguete de lata preso por um barbante ao teto. */
function drawRocket(context: Context, { width, height }: LivingSceneViewport, play: number, scale: number, party: number) {
  const angle = play * 0.55
  const x = width * (0.53 + Math.cos(angle) * 0.37)
  const y = height * 0.2 + Math.sin(angle * 2) * height * 0.085
  const heading = Math.atan2(Math.cos(angle * 2) * 2 * height * 0.085, -Math.sin(angle) * width * 0.37)
  context.strokeStyle = 'rgba(110,90,80,0.65)'
  context.lineWidth = 1.6
  context.beginPath()
  context.moveTo(width * 0.53, -10)
  context.quadraticCurveTo(lerp(width * 0.53, x, 0.6), y * 0.4, x, y - 12 * scale)
  context.stroke()
  context.save()
  context.translate(x, y)
  context.rotate(heading)
  context.scale(scale * 1.15, scale * 1.15 * (Math.cos(heading) < 0 ? -1 : 1))
  for (let spark = 0; spark < 8; spark += 1) {
    const age = wrap(play * 1.7 + spark / 8)
    context.fillStyle = withAlpha(BRIGHT[[2, 5, 0][spark % 3]], 1 - age)
    drawStar(context, -66 - age * (70 + party * 60), Math.sin(spark * 4 + play * 3) * 14 * age, 10 * (1 - age * 0.5))
  }
  context.fillStyle = '#f6b92f'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(-14, side * 12)
    context.quadraticCurveTo(-42, side * 44, -66, side * 40)
    context.quadraticCurveTo(-54, side * 20, -52, side * 10)
    context.fill()
  })
  const tin = context.createLinearGradient(0, -24, 0, 24)
  tin.addColorStop(0, '#ff9b90')
  tin.addColorStop(0.35, '#e8483f')
  tin.addColorStop(1, '#97231f')
  context.fillStyle = tin
  context.beginPath()
  context.moveTo(-58, -12)
  context.quadraticCurveTo(0, -38, 68, 0)
  context.quadraticCurveTo(0, 38, -58, 12)
  context.fill()
  context.fillStyle = '#fff4dc'
  context.beginPath()
  context.moveTo(34, -15.5)
  context.quadraticCurveTo(54, -8, 68, 0)
  context.quadraticCurveTo(54, 8, 34, 15.5)
  context.quadraticCurveTo(40, 0, 34, -15.5)
  context.fill()
  context.fillStyle = '#2a86d1'
  context.beginPath()
  context.arc(8, -1, 12, 0, TAU)
  context.fill()
  context.fillStyle = '#c9ecff'
  context.beginPath()
  context.arc(6, -3, 8, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.55)'
  context.beginPath()
  context.ellipse(-14, -16, 26, 3.4, -0.1, 0, TAU)
  context.fill()
  context.restore()
}

function drawParachutist(context: Context, x: number, y: number, scale: number, swing: number, color: string, fold: number, alpha: number) {
  context.save()
  context.globalAlpha = clamp(alpha)
  context.translate(x, y)
  context.rotate(swing)
  context.scale(scale, scale)
  const top = lerp(-112, -34, fold)
  const wide = lerp(48, 58, fold)
  const tall = lerp(40, 10, fold)
  context.strokeStyle = 'rgba(90,80,90,0.55)'
  context.lineWidth = 1.2
  context.beginPath()
  ;[-1, -0.35, 0.35, 1].forEach((side) => {
    context.moveTo(side * wide, top)
    context.lineTo(0, -34)
  })
  context.stroke()
  for (let gore = 0; gore < 5; gore += 1) {
    context.fillStyle = gore % 2 ? '#fff8ea' : color
    context.beginPath()
    context.moveTo(-wide + (gore * wide * 2) / 5, top)
    context.quadraticCurveTo(-wide * 0.72 + (gore * wide * 1.44) / 5, top - tall, 0, top - tall)
    context.quadraticCurveTo(-wide * 0.72 + ((gore + 1) * wide * 1.44) / 5, top - tall, -wide + ((gore + 1) * wide * 2) / 5, top)
    context.quadraticCurveTo(-wide + ((gore + 0.5) * wide * 2) / 5, top - 8, -wide + (gore * wide * 2) / 5, top)
    context.fill()
  }
  const plastic = shade(color, -0.12)
  drawFigure(context, 0, 10, 52, { lean: 0, hip: 0, armL: [2.6, 0.2], armR: [-2.6, -0.2], legL: [0.25, -0.3], legR: [-0.2, -0.2] }, {
    skin: color, hair: plastic, shirt: plastic, shorts: plastic, socks: plastic, shoes: plastic, sleeve: 'long',
  })
  context.fillStyle = plastic
  context.beginPath()
  context.ellipse(0, 12, 15, 4, 0, 0, TAU)
  context.fill()
  context.restore()
}

/** Bola de praia que atravessa o quarto quicando, com achatamento no chão. */
function drawBall(context: Context, { width, height }: LivingSceneViewport, play: number, scale: number, limp: number) {
  const travel = wrap(play * 0.075 + 0.35)
  const x = lerp(-0.1, 1.1, travel) * width
  const bounce = wrap(play * 0.62 + 0.3)
  const arc = 4 * bounce * (1 - bounce)
  const radius = 42 * scale
  const floor = height * 0.86
  const y = floor - radius - arc * height * 0.42 * (1 - limp)
  const squash = 1 - Math.max(0, 1 - arc * 7) * 0.24
  context.fillStyle = `rgba(80,40,10,${0.3 - arc * 0.2 * (1 - limp)})`
  context.beginPath()
  context.ellipse(x, floor, radius * (1.1 - arc * 0.4), radius * 0.2, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(x, y + radius * (1 - squash))
  context.scale(2 - squash, squash)
  context.save()
  context.rotate(play * 2.3)
  for (let slice = 0; slice < 6; slice += 1) {
    context.fillStyle = slice % 2 ? '#fffaf0' : BRIGHT[[0, 1, 2][slice / 2]]
    context.beginPath()
    context.moveTo(0, 0)
    context.arc(0, 0, radius, (slice / 6) * TAU, ((slice + 1) / 6) * TAU)
    context.fill()
  }
  context.fillStyle = '#fffaf0'
  context.beginPath()
  context.arc(0, 0, radius * 0.2, 0, TAU)
  context.fill()
  context.restore()
  const shine = context.createRadialGradient(-radius * 0.4, -radius * 0.45, 0, 0, 0, radius)
  shine.addColorStop(0, 'rgba(255,255,255,0.75)')
  shine.addColorStop(0.35, 'rgba(255,255,255,0.05)')
  shine.addColorStop(1, 'rgba(70,20,40,0.42)')
  context.fillStyle = shine
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.restore()
}

function drawMarble(context: Context, x: number, y: number, radius: number, turn: number, color: string) {
  context.save()
  context.translate(x, y)
  context.fillStyle = color
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.save()
  context.rotate(turn)
  context.strokeStyle = 'rgba(255,255,255,0.8)'
  context.lineWidth = radius * 0.26
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-radius * 0.6, -radius * 0.1)
  context.bezierCurveTo(-radius * 0.1, -radius * 0.7, radius * 0.1, radius * 0.7, radius * 0.6, radius * 0.1)
  context.stroke()
  context.restore()
  context.fillStyle = 'rgba(60,20,50,0.24)'
  context.beginPath()
  context.arc(0, 0, radius, 0.3, 2.4)
  context.quadraticCurveTo(0, radius * 0.5, radius * 0.95, radius * 0.3)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.9)'
  context.beginPath()
  context.ellipse(-radius * 0.38, -radius * 0.42, radius * 0.22, radius * 0.15, -0.6, 0, TAU)
  context.fill()
  context.restore()
}

/** Caixa de surpresa: a lua de pano salta, balança na mola e se recolhe. */
function drawSpringBox(context: Context, x: number, bottom: number, scale: number, clock: number, play: number, party: number, limp: number) {
  const out = clock < 5 ? clamp(1 - Math.exp(-clock * 5) * Math.cos(clock * 13), 0, 1.35) * (1 - smoothstep((clock - 3.6) / 1.2)) : 0
  const rise = out * 150 * (1 - limp * 0.75)
  const lean = (Math.sin(play * 3.4) * 0.2 + party * Math.sin(play * 8) * 0.12) * Math.min(1, out) + limp * 0.7 * Math.min(1, out)
  context.save()
  context.translate(x, bottom)
  context.scale(scale, scale)
  const lid = smoothstep(out * 2)
  context.save()
  context.translate(-58, -112)
  context.rotate(-lid * 1.9)
  context.fillStyle = '#c0392f'
  context.fillRect(0, -12, 116, 14)
  context.restore()
  if (out > 0.02) {
    const headX = Math.sin(lean) * rise
    const headY = -112 - Math.cos(lean) * rise
    context.strokeStyle = '#8f9bb0'
    context.lineWidth = 5
    context.beginPath()
    for (let coil = 0; coil <= 40; coil += 1) {
      const u = coil / 40
      context.lineTo(Math.sin(lean * u) * rise * u + Math.sin(u * 44) * 16, -106 - Math.cos(lean * u) * rise * u)
    }
    context.stroke()
    context.save()
    context.beginPath()
    context.rect(-500, -900, 1000, 790)
    context.clip()
    context.translate(headX, headY - 26)
    context.rotate(lean)
    ;[-1, 1].forEach((side) => {
      context.strokeStyle = '#8a5bd0'
      context.lineWidth = 11
      context.lineCap = 'round'
      context.beginPath()
      context.moveTo(side * 22, 26)
      context.quadraticCurveTo(side * 56, 22, side * 68, -14 + Math.sin(play * 7 + side) * 14)
      context.stroke()
      context.fillStyle = '#fff1da'
      context.beginPath()
      context.arc(side * 68, -16 + Math.sin(play * 7 + side) * 14, 9, 0, TAU)
      context.fill()
    })
    context.fillStyle = '#8a5bd0'
    context.beginPath()
    for (let point = 0; point < 9; point += 1) {
      const angle = (point / 8) * Math.PI
      context.lineTo(Math.cos(angle) * 46, 28 + Math.sin(angle) * 22)
      context.lineTo(Math.cos(angle + 0.2) * 28, 24 + Math.sin(angle + 0.2) * 10)
    }
    context.fill()
    const face = context.createRadialGradient(-12, -14, 4, 0, 0, 44)
    face.addColorStop(0, '#fff8d2')
    face.addColorStop(1, '#f6c445')
    context.fillStyle = face
    context.beginPath()
    context.arc(0, 0, 40, 0, TAU)
    context.fill()
    context.fillStyle = '#4a2c1a'
    ;[-14, 14].forEach((eye) => {
      context.beginPath()
      context.ellipse(eye, -6, 4.6, 7, 0, 0, TAU)
      context.fill()
    })
    context.strokeStyle = '#4a2c1a'
    context.lineWidth = 3.4
    context.beginPath()
    context.arc(0, 6, 15, 0.3, Math.PI - 0.3)
    context.stroke()
    context.fillStyle = 'rgba(232,72,63,0.55)'
    ;[-25, 25].forEach((cheek) => {
      context.beginPath()
      context.arc(cheek, 8, 7, 0, TAU)
      context.fill()
    })
    context.fillStyle = '#2a86d1'
    context.beginPath()
    context.moveTo(-34, -22)
    context.quadraticCurveTo(-20, -66, 34 + Math.sin(play * 5) * 8, -82)
    context.quadraticCurveTo(18, -52, 34, -22)
    context.quadraticCurveTo(0, -42, -34, -22)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(36 + Math.sin(play * 5) * 8, -82, 9, 0, TAU)
    context.fill()
    context.restore()
  }
  fillGradient(context, -62, -112, 124, 116, [[0, '#ffcf52'], [1, '#e39a1f']])
  context.fillStyle = 'rgba(255,255,255,0.35)'
  context.fillRect(-62, -112, 8, 116)
  context.fillStyle = 'rgba(120,50,10,0.24)'
  context.fillRect(50, -112, 12, 116)
  context.fillStyle = '#e8483f'
  context.fillRect(-62, -112, 124, 9)
  drawStar(context, 0, -52, 32)
  context.restore()
}

function drawBlocks(context: Context, x: number, bottom: number, scale: number) {
  context.save()
  context.translate(x, bottom)
  context.scale(scale, scale)
  const block = (px: number, py: number, angle: number, color: string, shape: number) => {
    context.save()
    context.translate(px, py)
    context.rotate(angle)
    context.fillStyle = shade(color, -0.32)
    context.beginPath()
    context.moveTo(42, -42)
    context.lineTo(60, -54)
    context.lineTo(60, 30)
    context.lineTo(42, 42)
    context.fill()
    context.fillStyle = shade(color, 0.4)
    context.beginPath()
    context.moveTo(-42, -42)
    context.lineTo(-24, -54)
    context.lineTo(60, -54)
    context.lineTo(42, -42)
    context.fill()
    context.fillStyle = color
    context.fillRect(-42, -42, 84, 84)
    context.fillStyle = '#fff4dc'
    context.fillRect(-33, -33, 66, 66)
    context.fillStyle = color
    if (shape === 0) drawStar(context, 0, 2, 25)
    else {
      context.beginPath()
      if (shape === 1) context.arc(0, 0, 21, 0, TAU)
      else {
        context.moveTo(0, -23)
        context.lineTo(24, 19)
        context.lineTo(-24, 19)
      }
      context.fill()
    }
    context.restore()
  }
  block(-64, -42, 0, '#2a86d1', 1)
  block(34, -42, 0, '#e8483f', 0)
  block(-12, -128, -0.09, '#3fae62', 2)
  context.restore()
}

function drawStar(context: Context, x: number, y: number, radius: number) {
  context.beginPath()
  for (let point = 0; point < 10; point += 1) {
    const reach = point % 2 ? radius * 0.46 : radius
    const angle = (point / 10) * TAU - Math.PI / 2
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
  }
  context.closePath()
  context.fill()
}

/* ── Bichos e robô ────────────────────────────────────────────────────────── */

type Toy = (context: Context, x: number, y: number, scale: number, time: number, limp: number, party: number) => void

/** Volume de pelúcia: luz de cima, sombra embaixo e fiapos curtos. */
function plush(context: Context, x: number, y: number, radiusX: number, radiusY: number, color: string) {
  const volume = context.createRadialGradient(x - radiusX * 0.35, y - radiusY * 0.45, 0, x, y, Math.max(radiusX, radiusY) * 1.15)
  volume.addColorStop(0, shade(color, 0.36))
  volume.addColorStop(0.5, color)
  volume.addColorStop(1, shade(color, -0.34))
  context.fillStyle = volume
  context.beginPath()
  context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU)
  context.fill()
  context.lineWidth = 1.3
  context.lineCap = 'round'
  const count = Math.round((radiusX + radiusY) * 1.1)
  for (let index = 0; index < count; index += 1) {
    const angle = index * 2.4
    const reach = Math.sqrt((index + 0.5) / count) * 1.02
    const px = x + Math.cos(angle) * radiusX * reach
    const py = y + Math.sin(angle) * radiusY * reach
    context.strokeStyle = index % 2 ? withAlpha(shade(color, 0.5), 0.5) : withAlpha(shade(color, -0.4), 0.3)
    context.beginPath()
    context.moveTo(px, py)
    context.lineTo(px + Math.cos(angle) * 4, py + Math.sin(angle) * 4 + 2)
    context.stroke()
  }
}

/** Urso sentado; `role` 0 toca violão, 1 teclado de latas, 2 trompete. */
function createBear(color: string) {
  const light = shade(color, 0.5)
  const body = createSprite(150, 150, (context) => {
    plush(context, 0, 8, 52, 60, color)
    plush(context, 0, 18, 31, 38, light)
  })
  const limb = createSprite(56, 90, (context) => plush(context, 0, 0, 19, 36, color))
  const foot = createSprite(80, 80, (context) => {
    plush(context, 0, 0, 27, 30, color)
    context.fillStyle = light
    context.beginPath()
    context.ellipse(0, 5, 14, 16, 0, 0, TAU)
    context.fill()
  })
  const head = createSprite(150, 140, (context) => {
    ;[-1, 1].forEach((side) => {
      plush(context, side * 38, -34, 19, 19, color)
      context.fillStyle = light
      context.beginPath()
      context.arc(side * 38, -32, 10, 0, TAU)
      context.fill()
    })
    plush(context, 0, 0, 52, 46, color)
    plush(context, 0, 16, 24, 19, light)
    context.fillStyle = '#2b1a14'
    context.beginPath()
    context.ellipse(0, 8, 9, 6.5, 0, 0, TAU)
    context.fill()
    context.strokeStyle = '#2b1a14'
    context.lineWidth = 2.6
    context.beginPath()
    context.moveTo(0, 14)
    context.lineTo(0, 20)
    context.moveTo(-9, 21)
    context.quadraticCurveTo(-4, 28, 0, 20)
    context.quadraticCurveTo(4, 28, 9, 21)
    context.stroke()
    ;[-20, 20].forEach((eye) => {
      context.fillStyle = '#20140f'
      context.beginPath()
      context.arc(eye, -6, 6.4, 0, TAU)
      context.fill()
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.arc(eye - 2, -8.5, 2.2, 0, TAU)
      context.fill()
    })
  })
  return (context: Context, x: number, y: number, scale: number, time: number, limp: number, role: number, party: number) => {
    const beat = time * 6
    context.save()
    context.translate(x, y)
    context.rotate(limp * (role === 1 ? -0.5 : role ? 0.62 : -0.62))
    context.scale(scale, scale)
    context.rotate(Math.sin(beat * 0.5) * 0.05 * (1 - limp))
    foot(context, -36, -18, 0.9, -0.3)
    foot(context, 36, -18, 0.9, 0.3)
    body(context, 0, -64)
    const nod = Math.sin(beat) * 0.09 * (1 - limp) + limp * 0.35
    head(context, Math.sin(beat * 0.5) * 3, -142 + Math.abs(Math.sin(beat)) * 4 * (1 - limp) + limp * 10, 1, nod)
    const arm = (side: number, angle: number) => {
      const swing = lerp(angle, side * 0.15, limp)
      limb(context, side * 44 - Math.sin(swing) * 26, -96 + Math.cos(swing) * 26, 1, swing)
    }
    // Gravata-borboleta.
    context.fillStyle = ['#e8483f', '#2a86d1', '#8a5bd0'][role]
    context.beginPath()
    context.moveTo(0, -103)
    context.lineTo(-22, -114)
    context.lineTo(-22, -92)
    context.closePath()
    context.moveTo(0, -103)
    context.lineTo(22, -114)
    context.lineTo(22, -92)
    context.fill()
    if (role === 0) {
      context.save()
      context.translate(4, -58)
      context.rotate(-0.42)
      context.fillStyle = '#7b4a22'
      context.fillRect(18, -6, 86, 11)
      context.fillStyle = '#e8483f'
      context.beginPath()
      context.ellipse(-20, 0, 32, 28, 0, 0, TAU)
      context.ellipse(16, 0, 22, 20, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#4a2413'
      context.beginPath()
      context.arc(2, 0, 9, 0, TAU)
      context.fill()
      context.strokeStyle = 'rgba(255,250,225,0.85)'
      context.lineWidth = 1.2
      context.beginPath()
      ;[-3, 0, 3].forEach((string) => {
        context.moveTo(-36, string)
        context.lineTo(102, string)
      })
      context.stroke()
      context.restore()
      arm(-1, -0.95 + Math.sin(beat * 2) * 0.28)
      arm(1, -1.3 + Math.sin(beat * 0.5) * 0.12)
    } else if (role === 1) {
      ;['#e8483f', '#f6b92f', '#3fae62', '#2a86d1', '#8a5bd0'].forEach((bar, index) => {
        context.fillStyle = bar
        drawRoundedRect(context, -56 + index * 23, -48 + index * 1.5, 19, 48 - index * 5, 5)
        context.fill()
        context.fillStyle = 'rgba(255,255,255,0.4)'
        context.fillRect(-52 + index * 23, -44 + index * 1.5, 4, 36 - index * 5)
      })
      arm(-1, -0.55 - Math.max(0, Math.sin(beat)) * 0.8)
      arm(1, 0.55 + Math.max(0, -Math.sin(beat)) * 0.8)
      context.strokeStyle = '#a87339'
      context.lineWidth = 4
      context.lineCap = 'round'
      ;[-1, 1].forEach((side) => {
        const down = Math.max(0, side * Math.sin(beat)) * (1 - limp)
        context.beginPath()
        context.moveTo(side * 30, -58 - down * -6)
        context.lineTo(side * 12, -86 + down * 32)
        context.stroke()
        context.fillStyle = '#ffffff'
        context.beginPath()
        context.arc(side * 12, -86 + down * 32, 6, 0, TAU)
        context.fill()
      })
    } else {
      context.save()
      context.translate(0, -122)
      context.rotate(-0.12 + Math.sin(beat * 0.5) * 0.12 + limp * 0.9)
      const brass = context.createLinearGradient(0, -16, 0, 18)
      brass.addColorStop(0, '#fff0b0')
      brass.addColorStop(0.5, '#f0b429')
      brass.addColorStop(1, '#a86d10')
      context.fillStyle = brass
      context.fillRect(6, -5, 64, 9)
      context.beginPath()
      context.moveTo(64, -5)
      context.quadraticCurveTo(84, -8, 96, -25)
      context.lineTo(96, 24)
      context.quadraticCurveTo(84, 6, 64, 4)
      context.fill()
      ;[24, 34, 44].forEach((valve, index) => context.fillRect(valve, -15 + Math.max(0, Math.sin(beat + index * 2)) * 5, 5, 20))
      context.restore()
      arm(-1, -1.5)
      arm(1, -2 + Math.sin(beat * 0.5) * 0.1)
    }
    if (limp < 0.2) {
      for (let note = 0; note < 2; note += 1) {
        const age = wrap(time * 0.38 + note * 0.5 + role * 0.23)
        drawNote(context, 52 + Math.sin(age * 7 + role) * 20, -170 - age * (110 + party * 60), 1.1, BRIGHT[(role * 2 + note) % 6], Math.sin(age * Math.PI))
      }
    }
    context.restore()
  }
}

function drawNote(context: Context, x: number, y: number, scale: number, color: string, alpha: number) {
  context.save()
  context.globalAlpha *= alpha
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = color
  context.strokeStyle = color
  context.lineWidth = 3
  context.beginPath()
  context.ellipse(0, 0, 8, 6, -0.35, 0, TAU)
  context.fill()
  context.beginPath()
  context.moveTo(7, -2)
  context.lineTo(7, -30)
  context.quadraticCurveTo(20, -26, 19, -13)
  context.stroke()
  context.restore()
}

function createRobot(): Toy {
  const tin = (context: Context, x: number, y: number, wide: number, tall: number, color: string, radius: number) => {
    const metal = context.createLinearGradient(x, 0, x + wide, 0)
    metal.addColorStop(0, shade(color, -0.22))
    metal.addColorStop(0.22, shade(color, 0.5))
    metal.addColorStop(0.45, color)
    metal.addColorStop(1, shade(color, -0.42))
    context.fillStyle = metal
    drawRoundedRect(context, x, y, wide, tall, radius)
    context.fill()
    context.strokeStyle = 'rgba(40,30,60,0.35)'
    context.lineWidth = 2
    context.stroke()
  }
  const body = createSprite(150, 130, (context) => {
    tin(context, -50, -56, 100, 112, '#4aa3d8', 14)
    context.fillStyle = '#fff4dc'
    drawRoundedRect(context, -35, -42, 70, 48, 8)
    context.fill()
    context.fillStyle = '#e8483f'
    context.fillRect(-50, 22, 100, 9)
    ;[-38, -19, 0, 19, 38].forEach((bolt, index) => {
      context.fillStyle = index % 2 ? '#f6b92f' : '#fff4dc'
      context.beginPath()
      context.arc(bolt, 43, 5, 0, TAU)
      context.fill()
    })
  })
  const head = createSprite(130, 120, (context) => {
    tin(context, -39, -30, 78, 62, '#e8604f', 12)
    ;[-1, 1].forEach((side) => tin(context, side * 45 - 7, -12, 14, 26, '#f6b92f', 4))
    context.fillStyle = '#3b3050'
    drawRoundedRect(context, -29, 10, 58, 14, 4)
    context.fill()
    context.fillStyle = '#ffe9a8'
    ;[-22, -11, 0, 11].forEach((tooth) => context.fillRect(tooth, 12, 8, 10))
  })
  const arm = createSprite(60, 120, (context) => {
    tin(context, -10, -46, 20, 66, '#b9c6d6', 8)
    tin(context, -14, 12, 28, 20, '#e8483f', 6)
    context.strokeStyle = '#7f8da3'
    context.lineWidth = 9
    context.beginPath()
    context.arc(0, 42, 12, -0.6 - Math.PI * 0.2, Math.PI * 1.35, false)
    context.stroke()
  })
  const leg = createSprite(70, 90, (context) => {
    tin(context, -13, -40, 26, 60, '#b9c6d6', 6)
    tin(context, -23, 14, 50, 24, '#e8483f', 8)
  })
  return (context, x, y, scale, time, limp, party) => {
    const step = time * 4.4
    const sway = Math.sin(step) * (1 - limp)
    context.save()
    context.translate(x, y)
    context.rotate(-limp * 1.42)
    context.scale(scale, scale)
    context.translate(limp * 20, 0)
    context.rotate(sway * 0.06)
    // Chave de corda girando nas costas.
    context.save()
    context.translate(-58, -112)
    context.scale(1, Math.cos(time * 3.2))
    context.fillStyle = '#d99a2b'
    context.fillRect(-14, -4, 18, 8)
    context.beginPath()
    context.arc(-23, -12, 12, 0, TAU)
    context.arc(-23, 12, 12, 0, TAU)
    context.fill()
    context.restore()
    leg(context, -24, -39 - Math.max(0, sway) * 15)
    leg(context, 24, -39 - Math.max(0, -sway) * 15)
    body(context, 0, -126)
    // Mostrador e luzes do peito.
    context.strokeStyle = '#e8483f'
    context.lineWidth = 4
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(-14, -130)
    const needle = -Math.PI / 2 + Math.sin(time * 2.6) * 0.9
    context.lineTo(-14 + Math.cos(needle) * 21, -130 + Math.sin(needle) * 21)
    context.stroke()
    ;[0, 1, 2].forEach((lamp) => {
      const lit = Math.sin(time * 2.4 - lamp * 1.1) > 0 && limp < 0.5
      context.fillStyle = lit ? BRIGHT[[0, 2, 3][lamp]] : '#c9bfae'
      context.beginPath()
      context.arc(23, -158 + lamp * 15, 5.4, 0, TAU)
      context.fill()
    })
    const swing = Math.sin(step) * 0.7 * (1 - limp)
    ;[-1, 1].forEach((side) => {
      context.save()
      context.translate(side * 62, -164)
      context.rotate(side * -0.08 + side * swing * 0.45 - side * party * (2.3 + Math.sin(time * 9) * 0.2))
      arm(context, 0, 40)
      context.restore()
    })
    context.save()
    context.translate(sway * 3, -214 - Math.abs(sway) * 3)
    context.rotate(Math.sin(time * 1.3) * 0.12 * (1 - limp))
    context.strokeStyle = '#7f8da3'
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(0, -28)
    context.lineTo(0, -52)
    context.stroke()
    drawGlow(context, 0, -57, 24, '#ffd24a', limp > 0.5 ? 0 : 0.5 + Math.sin(time * 5) * 0.3)
    context.fillStyle = '#f6b92f'
    context.beginPath()
    context.arc(0, -57, 8, 0, TAU)
    context.fill()
    head(context, 0, 0)
    ;[-17, 17].forEach((eye) => {
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.arc(eye, -8, 13, 0, TAU)
      context.fill()
      context.fillStyle = '#2a86d1'
      context.beginPath()
      context.arc(eye + Math.sin(time * 0.9) * 4 * (1 - limp), -8, 6.5, 0, TAU)
      context.fill()
    })
    context.restore()
    context.restore()
  }
}

/** Coelho de corda que marcha e rufa o tambor. */
function createRabbit(): Toy {
  const body = createSprite(120, 130, (context) => {
    plush(context, 0, 6, 38, 48, '#fdf4ea')
    context.fillStyle = '#2f9e78'
    context.beginPath()
    context.moveTo(-36, -18)
    context.quadraticCurveTo(-46, 28, -32, 42)
    context.quadraticCurveTo(0, 54, 32, 42)
    context.quadraticCurveTo(46, 28, 36, -18)
    context.quadraticCurveTo(0, -34, -36, -18)
    context.fill()
    context.fillStyle = '#ffd45e'
    ;[-12, 6, 24].forEach((button) => {
      context.beginPath()
      context.arc(0, button, 4, 0, TAU)
      context.fill()
    })
  })
  const ear = createSprite(50, 110, (context) => {
    plush(context, 0, 0, 15, 46, '#fdf4ea')
    context.fillStyle = '#ffb3bd'
    context.beginPath()
    context.ellipse(0, 4, 7, 32, 0, 0, TAU)
    context.fill()
  })
  const head = createSprite(110, 100, (context) => {
    plush(context, 0, 0, 38, 35, '#fdf4ea')
    context.fillStyle = '#ff8fa0'
    context.beginPath()
    context.ellipse(0, 5, 6, 4.5, 0, 0, TAU)
    context.fill()
    context.strokeStyle = '#7a4a4a'
    context.lineWidth = 2.2
    context.beginPath()
    context.moveTo(-8, 13)
    context.quadraticCurveTo(-3, 18, 0, 11)
    context.quadraticCurveTo(3, 18, 8, 13)
    context.stroke()
    context.fillStyle = '#ffffff'
    context.fillRect(-4.5, 16, 9, 9)
    ;[-14, 14].forEach((eye) => {
      context.fillStyle = '#33222a'
      context.beginPath()
      context.ellipse(eye, -5, 5, 7, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.arc(eye - 1.5, -8, 2, 0, TAU)
      context.fill()
      context.fillStyle = 'rgba(255,130,140,0.4)'
      context.beginPath()
      context.arc(eye * 1.7, 7, 6, 0, TAU)
      context.fill()
    })
  })
  return (context, x, y, scale, time, limp, party) => {
    const beat = time * 7.5
    context.save()
    context.translate(x, y)
    context.rotate(limp * 1.35)
    context.scale(scale, scale)
    context.rotate(Math.sin(beat * 0.5) * 0.07 * (1 - limp))
    ;[-1, 1].forEach((side) => {
      const lift = Math.max(0, side * Math.sin(beat * 0.5)) * 14 * (1 - limp)
      context.fillStyle = side < 0 ? '#e9dccd' : '#fdf4ea'
      context.beginPath()
      context.ellipse(side * 18 + 4, -9 - lift, 22, 11, 0, 0, TAU)
      context.fill()
    })
    body(context, 0, -58)
    ;[-1, 1].forEach((side) => {
      context.save()
      context.translate(side * 16, -152)
      context.rotate(side * (0.16 + party * 0.1) + Math.sin(beat * 0.5 - 0.8) * 0.13 * (1 - limp) + (side > 0 ? 0.25 : 0) + limp * side * 0.6)
      ear(context, 0, -36)
      context.restore()
    })
    head(context, 0, -130 + Math.abs(Math.sin(beat * 0.5)) * 3)
    // Tambor à frente e baquetas alternadas.
    fillGradient(context, -36, -66, 72, 42, [[0, '#ef5a4e'], [1, '#b32d28']])
    context.strokeStyle = '#ffe08a'
    context.lineWidth = 2.6
    context.beginPath()
    for (let zig = 0; zig < 7; zig += 1) context.lineTo(-36 + zig * 12, zig % 2 ? -28 : -62)
    context.stroke()
    context.fillStyle = '#fff6e2'
    context.beginPath()
    context.ellipse(0, -66, 38, 10, 0, 0, TAU)
    context.fill()
    context.lineWidth = 4
    context.strokeStyle = '#f6b92f'
    context.stroke()
    ;[-1, 1].forEach((side) => {
      const hit = Math.max(0, side * Math.sin(beat)) * (1 - limp)
      const handX = side * 42
      const handY = -84 - hit * 26
      context.strokeStyle = '#f2e6d8'
      context.lineWidth = 15
      context.lineCap = 'round'
      context.beginPath()
      context.moveTo(side * 32, -92)
      context.lineTo(handX, handY)
      context.stroke()
      context.strokeStyle = '#a87339'
      context.lineWidth = 4.5
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(side * 10, -72 - hit * 44)
      context.stroke()
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.arc(side * 10, -72 - hit * 44, 6.5, 0, TAU)
      context.fill()
    })
    context.restore()
  }
}

/** Dinossauro de pelúcia pescoçudo, com placas de feltro e costuras. */
function createDino(): Toy {
  const color = '#58b98a'
  const body = createSprite(290, 190, (context) => {
    context.fillStyle = '#ff9d5c'
    ;[-92, -58, -22, 16, 50].forEach((spike, index) => {
      context.beginPath()
      context.moveTo(spike - 19, -40 - Math.sin((index + 0.6) * 0.6) * 24)
      context.quadraticCurveTo(spike - 3, -92 - Math.sin((index + 0.6) * 0.6) * 18, spike + 20, -42 - Math.sin((index + 1) * 0.6) * 22)
      context.fill()
    })
    context.save()
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-60, -34)
    context.quadraticCurveTo(-112, -26, -142, 34)
    context.quadraticCurveTo(-96, 30, -58, 42)
    context.fill()
    context.restore()
    plush(context, 0, 0, 90, 62, color)
    context.fillStyle = 'rgba(255,248,214,0.75)'
    context.beginPath()
    context.ellipse(8, 32, 64, 26, 0, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(32,120,90,0.4)'
    ;[[-50, -14, 12], [-18, -30, 9], [20, -20, 13], [52, -30, 8], [-68, 14, 8]].forEach(([x, y, r]) => {
      context.beginPath()
      context.arc(x, y, r, 0, TAU)
      context.fill()
    })
    context.strokeStyle = 'rgba(255,255,255,0.75)'
    context.lineWidth = 2
    context.setLineDash([7, 6])
    context.beginPath()
    context.arc(0, 20, 74, 3.4, 5.8)
    context.stroke()
    context.setLineDash([])
  })
  const leg = createSprite(70, 90, (context) => {
    plush(context, 0, 0, 23, 38, color)
    context.fillStyle = '#fff6da'
    ;[-11, 0, 11].forEach((toe) => {
      context.beginPath()
      context.arc(toe, 32, 5, Math.PI, 0)
      context.fill()
    })
  })
  const head = createSprite(150, 110, (context) => {
    plush(context, 0, 0, 46, 33, color)
    plush(context, 28, 9, 32, 22, color)
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(6, -12, 11, 0, TAU)
    context.fill()
    context.fillStyle = '#26303a'
    context.beginPath()
    context.arc(9, -11, 6.4, 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(7, -14, 2.4, 0, TAU)
    context.fill()
    context.fillStyle = '#2f7f60'
    context.beginPath()
    context.arc(50, 1, 2.6, 0, TAU)
    context.fill()
    context.strokeStyle = '#2f7f60'
    context.lineWidth = 3
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(20, 18)
    context.quadraticCurveTo(38, 26, 52, 14)
    context.stroke()
    context.fillStyle = 'rgba(255,130,120,0.5)'
    context.beginPath()
    context.arc(14, 11, 7, 0, TAU)
    context.fill()
  })
  return (context, x, y, scale, time, limp, party) => {
    const step = time * 4
    const bob = Math.abs(Math.sin(step)) * 5 * (1 - limp)
    context.save()
    context.translate(x, y)
    context.scale(-1, 1)
    context.scale(scale, scale)
    // Ao fingir, as patas abrem e ele desaba de barriga.
    const flop = limp * 34
    const pillar = (px: number, offset: number) => {
      context.save()
      context.translate(px, -58 + flop)
      context.rotate(Math.sin(step + offset) * 0.4 * (1 - limp) - Math.sign(px) * limp * 1.25)
      leg(context, 0, 24)
      context.restore()
    }
    pillar(-32, 0)
    pillar(62, Math.PI)
    body(context, 0, -84 - bob + flop, 1, Math.sin(step) * 0.03)
    pillar(-58, Math.PI)
    pillar(36, 0)
    const nod = Math.sin(step * 0.5) * 0.09 * (1 - limp) - party * Math.sin(time * 8) * 0.12 + limp * 1.05
    context.save()
    context.translate(68, -112 - bob + flop)
    context.rotate(nod)
    context.strokeStyle = shade(color, -0.1)
    context.lineCap = 'round'
    context.lineWidth = 45
    context.beginPath()
    context.moveTo(-8, 14)
    context.quadraticCurveTo(38, -20, 34, -78)
    context.stroke()
    context.strokeStyle = shade(color, 0.2)
    context.lineWidth = 16
    context.beginPath()
    context.moveTo(-20, 4)
    context.quadraticCurveTo(24, -26, 23, -78)
    context.stroke()
    context.fillStyle = '#e8483f'
    context.beginPath()
    context.ellipse(34, -46, 27, 8, 0.1, 0, TAU)
    context.fill()
    head(context, 44, -98, 1, Math.sin(step * 0.5 + 0.8) * 0.1)
    context.restore()
    context.restore()
  }
}
