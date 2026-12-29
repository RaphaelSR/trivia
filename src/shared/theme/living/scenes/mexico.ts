import { createFalling, createFireworks, createLayer, createSprite, drawGlow, fillGradient, ridgePath, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { drawPerson, type PersonLook } from './folk-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GREEN = '#0b8f5c'
const RED = '#ce1126'
const CREAM = '#fff3da'
const GROUND = 0.79
const PAPER = ['#ff3f8e', '#ffb01f', '#19c3a6', '#a445e0', '#ff6a2b', '#37a7f0']
const PINATA_BACK = 5.5

const suit = (top: string, hatColor: string, scarf: string): PersonLook => ({
  skin: CREAM, skull: CREAM, top, bottom: top, vest: shade(top, 0.16), studs: '#ffd76a', scarf, hat: 'sombrero', hatColor, hatBand: '#ffd76a', shoes: '#120a18',
})
const BAND = [suit('#2a1a4e', '#3b2470', RED), suit('#8f1533', '#b01c40', GREEN), suit('#0d5f55', '#127a6c', '#ff8a2a')]
const CHARRO = suit('#1d1b2e', '#e9b949', RED)
const DANCER: PersonLook = { skin: '#c98f62', top: '#fffaf0', bottom: '#c98f62', hair: '#1c1010', hairStyle: 'braids', hat: 'flowers', hatColor: '#ffb01f', hatBand: '#ff3f8e', scarf: RED, shoes: RED }

/** Fiesta na praça: caveiras mariachis, papel picado, pirâmide, oferenda e saia rodada. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const stars = Array.from({ length: 70 }, () => ({ x: random(), y: random() ** 1.3 * 0.42, size: 0.8 + random() * 1.4, phase: random() * TAU }))
    const petals = createFalling({
      random,
      count: 90,
      speed: [0.05, 0.12],
      wind: 0.012,
      flip: true,
      size: [0.7, 1.5],
      draw(context, index) {
        context.fillStyle = ['#ff9a1f', '#ffc12e', '#ff6f1f', '#ff4f97'][index % 4]
        context.beginPath()
        context.moveTo(-6, 0)
        context.quadraticCurveTo(-3, -6, 5, -4)
        context.quadraticCurveTo(8, 0, 5, 4)
        context.quadraticCurveTo(-3, 5, -6, 0)
        context.fill()
      },
    })
    const fireworks = createFireworks(random, ['#ff5fa8', '#ffc83a', '#35d6b8', '#ffffff'])
    const papers = PAPER.map((color, index) => createSprite(92, 78, (context) => paintPaper(context, color, index % 3)))
    const marigold = createSprite(64, 64, paintMarigold)
    const pinata = createSprite(200, 200, paintPinata)
    const backdrop = createLayer(paintBackdrop, 24)
    const pyramid = createLayer(paintPyramid, 24)
    const plaza = createLayer(paintPlaza)
    const butterflies = Array.from({ length: 12 }, (_, index) => ({ x: random(), y: 0.2 + random() * 0.55, speed: 0.016 + random() * 0.022, size: 0.75 + random() * 0.65, phase: random() * TAU, way: index % 3 ? 1 : -1 }))
    const flowers = Array.from({ length: 30 }, (_, index) => ({ u: (index + random() * 0.7) / 30, lift: random(), size: 0.75 + random() * 0.5, phase: random() * TAU }))
    const candies: Array<{ x: number; y: number; vx: number; vy: number; turn: number; life: number; color: string }> = []

    let time = 0
    let joy = 0
    let scare = 9
    let serpent = 9
    let hit = 0
    let burst = 99
    let rockets = 0
    let nextRocket = 0
    let current: LivingSceneViewport | null = null

    const pinataSpot = (viewport: LivingSceneViewport) => {
      const scale = viewportScale(viewport)
      const back = smoothstep((burst - PINATA_BACK + 1.5) / 1.5)
      const length = viewport.height * 0.36 * back - 90 * scale * (1 - back)
      const swing = Math.sin(time * 1.55) * (0.13 + hit * 0.42)
      const anchor = viewport.width * (viewport.width > viewport.height ? 0.795 : 0.77)
      return { anchor, swing, x: anchor + Math.sin(swing) * length, y: Math.cos(swing) * length }
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        joy *= Math.exp(-0.34 * delta)
        hit *= Math.exp(-0.5 * delta)
        scare += delta
        burst += delta
        serpent += delta
        if (serpent > 16) {
          serpent = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.45, intensity: 0.16 })
        }
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0 && current) {
          rockets -= 1
          nextRocket = 0.38
          fireworks.launch((0.08 + random() * 0.84) * current.width, current.height * 0.76, current.height * (0.1 + random() * 0.24), 190 * viewportScale(current))
        }
        for (let index = candies.length - 1; index >= 0; index -= 1) {
          const candy = candies[index]
          candy.vy += 520 * delta
          candy.x += candy.vx * delta
          candy.y += candy.vy * delta
          candy.turn += candy.vx * 0.03 * delta
          candy.life -= delta
          if (candy.life <= 0) candies.splice(index, 1)
        }
        petals.update(delta)
        fireworks.update(delta)
      },
      react(moment) {
        petals.gust()
        if (moment === 'card-open') hit = Math.max(hit, 0.45)
        if (moment === 'wrong') {
          scare = 0
          hit = 1
        }
        if ((moment === 'correct' || moment === 'game-end') && current) {
          joy = 1
          rockets = moment === 'game-end' ? 18 : 4
          nextRocket = 0.3
          if (burst > PINATA_BACK) {
            const spot = pinataSpot(current)
            const scale = viewportScale(current)
            for (let index = 0; index < 64; index += 1) {
              const angle = random() * TAU
              const speed = (120 + random() * 330) * scale
              candies.push({ x: spot.x, y: spot.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 190 * scale, turn: angle, life: 1.8 + random(), color: PAPER[index % PAPER.length] })
            }
            burst = 0
          }
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const portrait = height > width
        const pan = Math.sin(time * 0.1)
        const spot = pyramidSpot(viewport)

        backdrop.draw(context, viewport, pan * 3)
        context.fillStyle = '#ffe9d0'
        stars.forEach((star) => {
          context.globalAlpha = 0.4 + Math.sin(time * 1.2 + star.phase) * 0.3
          context.fillRect(star.x * width, star.y * height, star.size * scale * 1.2, star.size * scale * 1.2)
        })
        context.globalAlpha = 1
        drawGlow(context, spot.x, spot.top + spot.tall * 0.16, spot.tall * (1.02 + Math.sin(time * 0.7) * 0.03), '#ff9a4a', 0.6)
        fireworks.draw(context)
        pyramid.draw(context, viewport, pan * 7)
        drawPyramidLights(context, spot, pan * 7, time, serpent, joy, scale)

        plaza.draw(context, viewport)
        const altarX = width * (portrait ? 0.84 : 0.915)
        const altarY = height * (portrait ? 0.86 : 0.9)
        drawAltar(context, altarX, altarY, scale * (portrait ? 0.92 : 1.12), time, marigold)
        ;[0.02, 0.38, 0.445, 0.51, 0.575].forEach((u, index) => drawCandle(context, u * width, height * (0.835 + (index % 2) * 0.012), scale * (0.95 + (index % 3) * 0.16), time + index * 1.9))

        const rope = pinataSpot(viewport)
        if (burst > PINATA_BACK - 1.5) {
          context.strokeStyle = '#ffd9a0'
          context.lineWidth = 2.4 * scale
          context.beginPath()
          context.moveTo(rope.anchor, -4)
          context.lineTo(rope.x, rope.y)
          context.stroke()
          drawGlow(context, rope.x, rope.y, 120 * scale, '#ff7ab0', 0.3)
          pinata(context, rope.x, rope.y, 0.86 * scale, -rope.swing * 1.3 + Math.sin(time * 0.6) * 0.16)
        }
        butterflies.forEach((butterfly) => {
          const x = (wrap(butterfly.x + time * butterfly.speed * butterfly.way + 0.08, 1.16) - 0.08) * width
          const y = butterfly.y * height + Math.sin(time * 1.1 + butterfly.phase) * 26 * scale - joy * 20
          drawButterfly(context, x, y, butterfly.size * scale, time * 8 + butterfly.phase * 3, butterfly.way * 0.5 + Math.sin(time * 0.9 + butterfly.phase) * 0.3)
        })

        // Roda da festa
        const floor = height * (portrait ? 0.935 : 0.955)
        const size = 205 * scale
        const stage = portrait ? [0.12, 0.365, 0.61] : [0.07, 0.175, 0.28]
        stage.forEach((u, index) => drawMusician(context, u * width, floor + (index === 1 ? 7 : 0) * scale, size, index, time, joy, scare))
        const danceX = portrait ? width * 0.79 : width * (0.655 + Math.sin(time * 0.55) * 0.025)
        const danceY = height * (portrait ? 0.98 : 0.965)
        if (!portrait) drawCharro(context, danceX + 150 * scale, danceY - 14 * scale, size * 0.97, time, joy, scare)
        drawDancer(context, danceX, danceY, size, time, joy)

        flowers.forEach((flower) => {
          const x = flower.u * width + Math.sin(time * 1.3 + flower.phase) * 4 * scale
          marigold(context, x, height * 1.005 - flower.lift * 17 * scale, flower.size * scale * 0.82, Math.sin(time * 1.1 + flower.phase) * 0.12)
        })
        drawPapers(context, viewport, papers, time, joy + hit * 0.6, scale)
        candies.forEach((candy) => drawCandy(context, candy.x, candy.y, candy.turn, scale * 1.15, candy.color, clamp(candy.life * 2)))
        petals.draw(context, viewport)
      },
    }
  },
}

/* ── Céu e pirâmide ───────────────────────────────────────────────────────── */

function pyramidSpot({ width, height }: Pick<LivingSceneViewport, 'width' | 'height'>) {
  const portrait = height > width
  const tall = height * (portrait ? 0.36 : 0.5)
  const base = height * (GROUND + 0.01)
  return { x: width * (portrait ? 0.5 : 0.475), base, tall, top: base - tall, half: portrait ? width * 0.56 : Math.min(width * 0.33, tall * 1.2) }
}

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  fillGradient(context, -24, 0, width + 48, height, [[0, '#250b45'], [0.22, '#571758'], [0.44, '#b02a68'], [0.62, '#ee5f45'], [0.78, '#ffb04d'], [1, '#ffb04d']])
  const spot = pyramidSpot(viewport)
  // Sol enorme atrás do templo
  const radius = spot.tall * 0.42
  context.fillStyle = '#ffcb5e'
  context.beginPath()
  context.arc(spot.x, spot.top + spot.tall * 0.16, radius, 0, TAU)
  context.fill()
  context.fillStyle = '#ffe08c'
  context.beginPath()
  context.arc(spot.x, spot.top + spot.tall * 0.16, radius * 0.84, 0, TAU)
  context.fill()
  for (let band = 0; band < 8; band += 1) {
    context.fillStyle = band % 2 ? 'rgba(255,140,110,0.24)' : 'rgba(110,25,95,0.3)'
    context.beginPath()
    context.ellipse(width * ((band * 0.37 + 0.06) % 1), height * (0.27 + band * 0.045), width * (0.13 + (band % 3) * 0.06), height * 0.012, 0, 0, TAU)
    context.fill()
  }
  // Vulcões com neve
  const volcano = (u: number, wide: number, tall: number, color: string) => {
    const x = u * width
    const base = height * GROUND
    const reach = wide * Math.max(width, height * 0.7)
    const path = (from: number) => {
      context.beginPath()
      context.moveTo(x - reach * from, base - height * tall * (1 - from))
      context.quadraticCurveTo(x - reach * 0.16, base - height * tall * 0.78, x - reach * 0.06, base - height * tall)
      context.lineTo(x + reach * 0.05, base - height * tall * 0.98)
      context.quadraticCurveTo(x + reach * 0.16, base - height * tall * 0.78, x + reach * from, base - height * tall * (1 - from))
    }
    path(1)
    context.fillStyle = color
    context.fill()
    context.save()
    context.clip()
    context.fillStyle = '#ffc6b0'
    context.beginPath()
    const snow = base - height * tall * 0.74
    context.moveTo(x - reach * 0.3, 0)
    for (let step = 0; step <= 12; step += 1) context.lineTo(x + reach * (-0.3 + step * 0.05), snow + (step % 2 ? 1 : -1) * height * 0.018)
    context.lineTo(x + reach * 0.3, 0)
    context.fill()
    context.restore()
  }
  volcano(0.12, 0.3, 0.36, '#7a2a6b')
  volcano(0.87, 0.34, 0.41, '#6d2468')
  ridgePath(context, width + 24, height * (GROUND + 0.01), height * 0.12, 2.2, 1.3, -24)
  context.fillStyle = '#4d1757'
  context.fill()
}

function paintPyramid(context: Context, viewport: LivingSceneViewport) {
  const { x, base, tall, half } = pyramidSpot(viewport)
  const steps = 9
  const body = tall * 0.82
  const at = (t: number) => half * (1 - t * 0.68)
  for (let step = 0; step < steps; step += 1) {
    const low = base - (step / steps) * body
    const high = body / steps
    const wide = at(step / steps)
    const top = wide * 0.965
    const face = context.createLinearGradient(x - wide, 0, x + wide, 0)
    const tone = shade('#94406a', -0.18 + (step / steps) * 0.24)
    face.addColorStop(0, shade(tone, -0.3))
    face.addColorStop(0.5, tone)
    face.addColorStop(1, shade(tone, -0.3))
    context.fillStyle = face
    context.beginPath()
    context.moveTo(x - wide, low)
    context.lineTo(x - top, low - high)
    context.lineTo(x + top, low - high)
    context.lineTo(x + wide, low)
    context.fill()
    context.fillStyle = '#ffa56b'
    context.fillRect(x - top, low - high, top * 2, Math.max(1.5, high * 0.07))
    context.fillStyle = 'rgba(40,8,50,0.35)'
    context.fillRect(x - wide, low - high * 0.12, wide * 2, high * 0.12)
    const panels = 14
    for (let panel = 0; panel < panels; panel += 1) {
      context.fillStyle = panel % 2 ? 'rgba(255,170,110,0.16)' : 'rgba(40,8,50,0.24)'
      context.fillRect(x - top + (panel + 0.18) * ((top * 2) / panels), low - high * 0.76, (top * 2) / panels * 0.64, high * 0.46)
    }
  }
  // Escadaria e templo
  const crown = base - body
  const footHalf = half * 0.2
  const topHalf = half * 0.13
  context.fillStyle = '#c46a6a'
  context.beginPath()
  context.moveTo(x - footHalf, base)
  context.lineTo(x - topHalf, crown)
  context.lineTo(x + topHalf, crown)
  context.lineTo(x + footHalf, base)
  context.fill()
  context.fillStyle = 'rgba(70,15,65,0.45)'
  for (let line = 0; line < 34; line += 1) {
    const t = line / 34
    const reach = lerp(footHalf, topHalf, t) * 0.8
    context.fillRect(x - reach, base - t * body - 2, reach * 2, Math.max(1, body * 0.009))
  }
  ;[-1, 1].forEach((side) => {
    context.fillStyle = '#e99073'
    context.beginPath()
    context.moveTo(x + side * footHalf, base)
    context.lineTo(x + side * topHalf, crown)
    context.lineTo(x + side * topHalf * 0.84, crown)
    context.lineTo(x + side * footHalf * 0.84, base)
    context.fill()
  })
  const temple = tall * 0.18
  const room = half * 0.23
  context.fillStyle = '#a14a70'
  context.fillRect(x - room, crown - temple * 0.78, room * 2, temple * 0.78)
  context.fillStyle = '#c9676f'
  context.fillRect(x - room * 1.14, crown - temple, room * 2.28, temple * 0.26)
  context.fillStyle = '#ffa56b'
  context.fillRect(x - room * 1.14, crown - temple, room * 2.28, temple * 0.05)
  context.fillStyle = '#3a0f45'
  ;[-0.62, -0.2, 0.22].forEach((left) => context.fillRect(x + left * room, crown - temple * 0.6, room * 0.4, temple * 0.6))
}

function drawPyramidLights(context: Context, spot: ReturnType<typeof pyramidSpot>, offset: number, time: number, serpent: number, joy: number, scale: number) {
  const { x, base, tall, half } = spot
  const body = tall * 0.82
  ;[-1, 1].forEach((side) => {
    ;[0, 3, 6].forEach((step, index) => {
      const torchX = x + offset + side * half * (1 - (step / 9) * 0.68) * 0.9
      const torchY = base - (step / 9 + 1 / 9) * body
      drawFlame(context, torchX, torchY, (1.25 - index * 0.17 + joy * 0.3) * scale, time + index * 2.3 + side)
    })
  })
  drawGlow(context, x + offset, base - body - tall * 0.05, 74 * scale, '#ff9a3c', 0.8 + Math.sin(time * 3.1) * 0.1)
  // Serpente de luz desce a escadaria
  if (serpent > 6) return
  for (let segment = 0; segment < 22; segment += 1) {
    const t = serpent / 5 - segment * 0.017
    if (t < 0 || t > 1) continue
    const reach = lerp(half * 0.13, half * 0.2, t) * 0.92
    const wave = Math.sin(t * 26 - serpent * 1.5) * 8 * scale
    const glow = Math.sin(clamp(t) * Math.PI) ** 0.5 * (1 - segment / 26)
    ;[-1, 1].forEach((side) => drawGlow(context, x + offset + side * reach + wave * side, base - body * (1 - t), (segment ? 17 : 32) * scale, segment ? '#4fe3c1' : '#fff2b0', glow * 0.85))
  }
}

function drawFlame(context: Context, x: number, y: number, size: number, time: number) {
  const lean = Math.sin(time * 3.3) * 3
  const tall = 25 + Math.sin(time * 6.1) * 4 + Math.sin(time * 9.7) * 2
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.fillStyle = '#3a1232'
  context.beginPath()
  context.moveTo(-9, -8)
  context.lineTo(9, -8)
  context.lineTo(5, 1)
  context.lineTo(-5, 1)
  context.fill()
  drawGlow(context, 0, -18, 52, '#ff8a3c', 0.7)
  ;[[8, tall, '#ff7a1f'], [4.8, tall * 0.62, '#ffd95e']].forEach(([wide, high, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.moveTo(-Number(wide), -10)
    context.quadraticCurveTo(-Number(wide), -10 - Number(high) * 0.5, lean, -10 - Number(high))
    context.quadraticCurveTo(Number(wide), -10 - Number(high) * 0.5, Number(wide), -10)
    context.quadraticCurveTo(0, -5, -Number(wide), -10)
    context.fill()
  })
  context.restore()
}

/* ── Praça ────────────────────────────────────────────────────────────────── */

function paintPlaza(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const top = height * GROUND
  fillGradient(context, 0, top, width, height - top, [[0, '#a83c5a'], [0.25, '#7a2659'], [1, '#3a1048']])
  // Lajotas em perspectiva
  const middle = width * 0.475
  context.strokeStyle = 'rgba(255,170,120,0.16)'
  context.lineWidth = 1.6 * scale
  context.beginPath()
  for (let line = -16; line <= 16; line += 1) {
    context.moveTo(middle + line * width * 0.045, top)
    context.lineTo(middle + line * width * 0.13, height)
  }
  for (let row = 1; row < 7; row += 1) {
    const y = top + (height - top) * (row / 7) ** 1.5
    context.moveTo(0, y)
    context.lineTo(width, y)
  }
  context.stroke()
  // Tapete de pétalas até a pirâmide
  for (let petal = 0; petal < 760; petal += 1) {
    const t = wrap(Math.sin(petal * 12.9898) * 43758.5) ** 0.8
    const side = wrap(Math.sin(petal * 78.233) * 24634.6) * 2 - 1
    const y = lerp(top + 3, height, t)
    context.fillStyle = ['#ff9a1f', '#ffc12e', '#ff7424'][petal % 3]
    context.beginPath()
    context.ellipse(middle + side * lerp(width * 0.055, width * 0.13, t), y, (2.4 + t * 4) * scale, (1.4 + t * 2) * scale, petal, 0, TAU)
    context.fill()
  }
  paintSaguaro(context, width * 0.355, height * 0.83, 1.02 * scale)
  if (width > height) paintSaguaro(context, width * 0.79, height * 0.82, 1.2 * scale)
  paintAgave(context, width * 0.225, height * 0.84, 0.95 * scale)
  paintNopal(context, width * 0.015, height * 0.86, 1.25 * scale)
  if (width > height) paintAgave(context, width * 0.72, height * 0.835, 0.8 * scale)
}

function paintSaguaro(context: Context, x: number, y: number, size: number) {
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const branches = () => {
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -148)
    context.moveTo(0, -58)
    context.quadraticCurveTo(-37, -56, -37, -80)
    context.lineTo(-37, -108)
    context.moveTo(0, -44)
    context.quadraticCurveTo(35, -42, 35, -70)
    context.lineTo(35, -124)
  }
  ;[[32, '#0f4a4a', 0], [26, '#1b7a62', 0], [7, '#49b583', 5]].forEach(([wide, color, shift]) => {
    context.save()
    context.translate(Number(shift), 0)
    context.strokeStyle = String(color)
    context.lineWidth = Number(wide)
    branches()
    context.stroke()
    context.restore()
  })
  ;[[0, -165], [-37, -124], [35, -140]].forEach(([dx, dy]) => {
    context.fillStyle = '#ff4f97'
    for (let petal = 0; petal < 5; petal += 1) {
      context.beginPath()
      context.arc(dx + Math.cos(petal * 1.257) * 6, dy + Math.sin(petal * 1.257) * 5, 5, 0, TAU)
      context.fill()
    }
    context.fillStyle = '#ffd95e'
    context.beginPath()
    context.arc(dx, dy, 4, 0, TAU)
    context.fill()
  })
  context.restore()
}

function paintAgave(context: Context, x: number, y: number, size: number) {
  for (let leaf = 0; leaf < 11; leaf += 1) {
    const order = leaf % 2 ? leaf : 10 - leaf
    const angle = -Math.PI * (0.06 + (order / 10) * 0.88)
    const reach = (62 + Math.sin((order / 10) * Math.PI) * 26) * size
    const tipX = x + Math.cos(angle) * reach
    const tipY = y + Math.sin(angle) * reach
    const sideX = -Math.sin(angle) * 11 * size
    const sideY = Math.cos(angle) * 11 * size
    context.fillStyle = leaf % 2 ? '#2a8f86' : '#1c6b70'
    context.beginPath()
    context.moveTo(x - sideX * 0.6, y - sideY * 0.6)
    context.quadraticCurveTo(lerp(x, tipX, 0.45) - sideX, lerp(y, tipY, 0.45) - sideY, tipX, tipY)
    context.quadraticCurveTo(lerp(x, tipX, 0.45) + sideX, lerp(y, tipY, 0.45) + sideY, x + sideX * 0.6, y + sideY * 0.6)
    context.fill()
  }
}

function paintNopal(context: Context, x: number, y: number, size: number) {
  const pads = [[0, -30, 26, 0], [-26, -72, 21, -0.5], [27, -76, 23, 0.45], [2, -88, 20, 0.05], [40, -118, 17, 0.35], [-36, -110, 16, -0.3]]
  pads.forEach(([dx, dy, radius, angle], index) => {
    context.save()
    context.translate(x + dx * size, y + dy * size)
    context.rotate(angle)
    context.fillStyle = index % 2 ? '#1b7a62' : '#238f6b'
    context.beginPath()
    context.ellipse(0, 0, radius * 0.78 * size, radius * 1.15 * size, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#ffe9b0'
    for (let thorn = 0; thorn < 7; thorn += 1) context.fillRect(Math.cos(thorn * 2.4) * radius * 0.48 * size, Math.sin(thorn * 2.4) * radius * 0.8 * size, 1.8 * size, 1.8 * size)
    if (index > 2) {
      context.fillStyle = '#ff3f6e'
      ;[-0.42, 0, 0.42].forEach((lean) => {
        context.beginPath()
        context.ellipse(Math.sin(lean) * radius * 1.15 * size, -Math.cos(lean) * radius * 1.26 * size, 4.6 * size, 6.6 * size, lean, 0, TAU)
        context.fill()
      })
    }
    context.restore()
  })
}

function drawCandle(context: Context, x: number, y: number, size: number, time: number) {
  const flick = Math.sin(time * 5.2) * 1.6 + Math.sin(time * 8.3)
  drawGlow(context, x, y - 32 * size, (44 + flick * 2) * size, '#ffb04d', 0.75)
  context.fillStyle = '#fff0cf'
  context.fillRect(x - 6 * size, y - 24 * size, 12 * size, 26 * size)
  context.fillStyle = 'rgba(160,60,80,0.3)'
  context.fillRect(x - 6 * size, y - 24 * size, 3.5 * size, 26 * size)
  context.fillStyle = '#ffd35a'
  context.beginPath()
  context.moveTo(x - 4 * size, y - 27 * size)
  context.quadraticCurveTo(x - 4 * size, y - 34 * size, x + flick * 0.6 * size, y - (43 + flick) * size)
  context.quadraticCurveTo(x + 4 * size, y - 34 * size, x + 4 * size, y - 27 * size)
  context.fill()
}

/** Oferenda em degraus sob um arco de cempasúchil. */
function drawAltar(context: Context, x: number, y: number, size: number, time: number, marigold: ReturnType<typeof createSprite>) {
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  drawGlow(context, 0, -110, 190, '#ff8a3c', 0.42)
  drawShadow(context, 0, 1, 124)
  ;[[104, 0, '#c2246f'], [80, -46, '#e8742a'], [56, -90, '#7d2fb0']].forEach(([half, base, color]) => {
    const wide = Number(half)
    const bottom = Number(base)
    context.fillStyle = String(color)
    context.fillRect(-wide, bottom - 46, wide * 2, 46)
    context.fillStyle = CREAM
    const teeth = Math.round(wide / 8)
    context.beginPath()
    for (let tooth = 0; tooth < teeth; tooth += 1) {
      const left = -wide + (tooth / teeth) * wide * 2
      context.moveTo(left, bottom - 46)
      context.lineTo(left + (wide * 2) / teeth, bottom - 46)
      context.lineTo(left + wide / teeth, bottom - 31)
    }
    context.fill()
  })
  for (let bloom = 0; bloom < 21; bloom += 1) {
    const angle = Math.PI * (1 + bloom / 20)
    marigold(context, Math.cos(angle) * 96, -120 + Math.sin(angle) * 98 + (bloom === 0 || bloom === 20 ? 8 : 0), 0.52, bloom + Math.sin(time * 0.9 + bloom) * 0.06)
  }
  ;[-1, 1].forEach((side) => [0, 1, 2].forEach((drop) => marigold(context, side * 97, -92 + drop * 22, 0.5, drop)))
  // Retratos, caveirinha e pão
  ;[[-26, -138], [26, -138]].forEach(([dx, dy], index) => {
    context.fillStyle = '#ffd76a'
    context.fillRect(dx - 19, dy - 44, 38, 46)
    context.fillStyle = '#5a2a6b'
    context.fillRect(dx - 14, dy - 39, 28, 36)
    context.fillStyle = index ? '#e9bd94' : '#c98f62'
    context.beginPath()
    context.arc(dx, dy - 23, 7.5, 0, TAU)
    context.fill()
    context.fillStyle = index ? '#37a7f0' : '#ff5fa2'
    context.beginPath()
    context.ellipse(dx, dy - 4, 12, 10, 0, Math.PI, TAU)
    context.fill()
    context.fillStyle = index ? '#e8e2da' : '#2a1a14'
    context.beginPath()
    context.arc(dx, dy - 25, 8, Math.PI, TAU)
    context.fill()
  })
  context.fillStyle = CREAM
  context.beginPath()
  context.arc(0, -106, 13, 0, TAU)
  context.fill()
  context.fillRect(-7, -100, 14, 10)
  context.fillStyle = '#2a1230'
  ;[-5, 5].forEach((eye) => {
    context.beginPath()
    context.arc(eye, -107, 3.6, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#ff5fa2'
  context.fillRect(-1.5, -117, 3, 5)
  context.fillStyle = '#d98a3f'
  ;[-44, 42].forEach((dx) => {
    context.beginPath()
    context.ellipse(dx, -93, 18, 12, 0, Math.PI, TAU)
    context.fill()
  })
  ;[-68, 68, -92, -34, 32, 92].forEach((dx, index) => drawCandle(context, dx, index < 2 ? -92 : -46, 0.8 + (index % 2) * 0.12, time * 1.05 + index * 1.7))
  context.restore()
}

/* ── Papel picado, piñata e borboletas ────────────────────────────────────── */

function paintPaper(context: Context, color: string, pattern: number) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-43, -39)
  context.lineTo(43, -39)
  context.lineTo(43, 26)
  for (let scallop = 5; scallop >= 0; scallop -= 1) {
    const right = -43 + ((scallop + 1) * 86) / 6
    context.quadraticCurveTo(right - 7.2, 46, right - 86 / 6, 26)
  }
  context.fill()
  context.globalCompositeOperation = 'destination-out'
  const hole = (x: number, y: number, rx: number, ry = rx, turn = 0) => {
    context.beginPath()
    context.ellipse(x, y, rx, ry, turn, 0, TAU)
    context.fill()
  }
  for (let edge = -36; edge <= 36; edge += 9) hole(edge, -33, 2)
  for (let scallop = 0; scallop < 6; scallop += 1) hole(-36 + scallop * 14.3, 25, 3)
  if (pattern === 0) {
    // Caveirinha
    hole(0, -8, 18, 16)
    context.fillRect(-9, 4, 18, 11)
    context.globalCompositeOperation = 'source-over'
    context.fillStyle = color
    hole(-7, -8, 5, 5.6)
    hole(7, -8, 5, 5.6)
    context.fillRect(-1.5, -2, 3, 5)
    ;[-5, 0, 5].forEach((tooth) => context.fillRect(tooth - 0.8, 7, 1.6, 8))
    context.globalCompositeOperation = 'destination-out'
  } else for (let petal = 0; petal < 8; petal += 1) {
    const angle = (petal / 8) * TAU
    hole(Math.cos(angle) * 13, Math.sin(angle) * 13 - 4, 7, pattern === 1 ? 3.2 : 2, angle)
  }
  if (pattern) hole(0, -4, 4)
  ;[-1, 1].forEach((side) => {
    hole(side * 32, -18, 4, 7, side * 0.6)
    hole(side * 32, 4, 4, 7, -side * 0.6)
    hole(side * 32, -7, 2.6)
  })
  context.globalCompositeOperation = 'source-over'
}

function drawPapers(context: Context, { width, height }: LivingSceneViewport, papers: ReadonlyArray<ReturnType<typeof createSprite>>, time: number, energy: number, scale: number) {
  const portrait = height > width
  const rows = portrait ? [0.012, 0.135, 0.42] : [0.012, 0.185]
  rows.forEach((top, row) => {
    const spans = portrait ? 1 + (row % 2) : 2 + (row % 2)
    const size = scale * (1.12 - row * 0.12)
    for (let span = 0; span < spans; span += 1) {
      const from = (span / spans) * width
      const reach = width / spans
      const count = Math.max(3, Math.round(reach / (92 * size)))
      const sag = (30 + Math.sin(time * 0.8 + span + row) * 6 * (1 + energy)) * scale
      const y = (t: number) => top * height + sag * 4 * t * (1 - t)
      context.strokeStyle = '#ffe3b8'
      context.lineWidth = 1.8 * scale
      context.beginPath()
      for (let step = 0; step <= 16; step += 1) context.lineTo(from + (step / 16) * reach, y(step / 16))
      context.stroke()
      for (let index = 0; index < count; index += 1) {
        const t = (index + 0.5) / count
        const wind = Math.sin(time * 1.9 - index * 0.65 + row * 2 + span) * (0.16 + energy * 0.22) + 0.05
        context.save()
        context.translate(from + t * reach, y(t))
        context.rotate(sag * 4 * (1 - 2 * t) / reach)
        context.transform(1, 0, -wind, 1 - Math.abs(wind) * 0.35, 0, 0)
        papers[(index + row * 2 + span * 3) % papers.length](context, 0, 39 * size, size)
        context.restore()
      }
    }
  })
}

function paintMarigold(context: Context) {
  ;[[27, '#e8650f', 13], [21, '#ff8a1a', 11], [14, '#ffad2b', 9], [7.5, '#ffd257', 6]].forEach(([radius, color, count]) => {
    context.fillStyle = String(color)
    for (let petal = 0; petal < Number(count); petal += 1) {
      const angle = (petal / Number(count)) * TAU + Number(radius)
      context.beginPath()
      context.arc(Math.cos(angle) * Number(radius) * 0.78, Math.sin(angle) * Number(radius) * 0.78, Number(radius) * 0.32, 0, TAU)
      context.fill()
    }
    context.beginPath()
    context.arc(0, 0, Number(radius) * 0.8, 0, TAU)
    context.fill()
  })
}

/** Piñata de estrela com sete pontas e fitas. */
function paintPinata(context: Context) {
  for (let point = 0; point < 7; point += 1) {
    context.save()
    context.rotate((point / 7) * TAU)
    const color = PAPER[point % PAPER.length]
    ;[0, 1, 2, 3].forEach((band) => {
      const low = 24 + band * 12.5
      const wide = 17 * (1 - band / 4)
      context.fillStyle = band % 2 ? CREAM : color
      context.beginPath()
      context.moveTo(-wide, -low)
      context.lineTo(-wide + 4.5, -low - 13)
      context.lineTo(wide - 4.5, -low - 13)
      context.lineTo(wide, -low)
      context.fill()
    })
    context.strokeStyle = color
    context.lineWidth = 2.4
    context.lineCap = 'round'
    context.beginPath()
    ;[-7, -2, 3, 8].forEach((sway) => {
      context.moveTo(0, -72)
      context.quadraticCurveTo(sway, -82, sway * 1.4, -91)
    })
    context.stroke()
    context.restore()
  }
  ;[[30, '#ff3f8e'], [24, '#ffb01f'], [17, '#19c3a6'], [10, '#a445e0'], [4.5, CREAM]].forEach(([radius, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    for (let step = 0; step <= 40; step += 1) {
      const angle = (step / 40) * TAU
      const reach = Number(radius) * (step % 2 ? 1.06 : 0.94)
      context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    }
    context.fill()
  })
}

function drawCandy(context: Context, x: number, y: number, turn: number, size: number, color: string, alpha: number) {
  context.save()
  context.globalAlpha = alpha
  context.translate(x, y)
  context.rotate(turn)
  context.scale(size, size)
  context.fillStyle = shade(color, 0.35)
  context.beginPath()
  context.moveTo(-6, 0)
  context.lineTo(-15, -6)
  context.lineTo(-15, 6)
  context.closePath()
  context.moveTo(6, 0)
  context.lineTo(15, -6)
  context.lineTo(15, 6)
  context.fill()
  context.fillStyle = color
  context.beginPath()
  context.ellipse(0, 0, 8.5, 6.4, 0, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.7)'
  context.fillRect(-3.5, -3.4, 5, 2)
  context.restore()
}

function drawButterfly(context: Context, x: number, y: number, size: number, beat: number, heading: number) {
  const open = 0.28 + Math.abs(Math.sin(beat)) * 0.72
  context.save()
  context.translate(x, y - Math.abs(Math.sin(beat)) * 4 * size)
  context.rotate(heading)
  context.scale(size, size)
  ;[-1, 1].forEach((side) => {
    context.save()
    context.scale(side * open, 1)
    ;[['#2a0f2b', 1, 0], ['#ff8a1f', 0.82, 1.5]].forEach(([color, grow, shift]) => {
      context.fillStyle = String(color)
      context.beginPath()
      context.ellipse(14 + Number(shift), -9, 15 * Number(grow), 11 * Number(grow), -0.55, 0, TAU)
      context.ellipse(10 + Number(shift), 9, 10.5 * Number(grow), 9 * Number(grow), 0.5, 0, TAU)
      context.fill()
    })
    context.strokeStyle = '#2a0f2b'
    context.lineWidth = 1.4
    context.beginPath()
    ;[[27, -17], [28, -8], [20, 14], [11, 18]].forEach(([toX, toY]) => {
      context.moveTo(2, 0)
      context.lineTo(toX, toY)
    })
    context.stroke()
    context.restore()
  })
  context.fillStyle = '#2a0f2b'
  context.beginPath()
  context.ellipse(0, 0, 2.6, 11, 0, 0, TAU)
  context.fill()
  context.restore()
}

/* ── Músicos e dança ──────────────────────────────────────────────────────── */

function drawShadow(context: Context, x: number, y: number, radius: number) {
  context.fillStyle = 'rgba(25,4,35,0.42)'
  context.beginPath()
  context.ellipse(x, y, radius, radius * 0.13, 0, 0, TAU)
  context.fill()
}

/** Pulo da caveira no susto: sobe, para no ar e encaixa de volta. */
const popHead = (scare: number, delay: number) => {
  const t = clamp((scare - delay) / 1.5)
  return Math.sin(t * Math.PI) * 15 + (t > 0.86 && t < 1 ? Math.sin((t - 0.86) * 45) * 1.4 : 0)
}

function drawMusician(context: Context, x: number, y: number, size: number, index: number, time: number, joy: number, scare: number) {
  const beat = time * (4.1 + joy * 1.6) + index * 0.35
  const bob = Math.abs(Math.sin(beat)) * (2.2 + joy * 2.5)
  const common = {
    crouch: 1 + bob,
    feet: [[-7, 0], [7, -Math.max(0, Math.sin(beat)) * 3.6]] as const,
    lean: Math.sin(beat * 0.5) * (0.07 + joy * 0.05),
    tilt: Math.sin(beat * 0.5 + 0.7) * 0.1,
    headLift: popHead(scare, index * 0.16),
  }
  drawShadow(context, x, y + 2, size * 0.24)
  const drop = common.crouch
  if (index === 0) {
    // Guitarrão: dedilha embaixo e troca de acorde no braço
    const strum = Math.sin(time * (8 + joy * 4)) * 5
    const chord = Math.sin(time * 1.3) * 2.5
    drawPerson(context, x, y, size, BAND[0], {
      ...common,
      look: 0.4,
      sing: 0.2 + Math.max(0, Math.sin(time * 3.4)) * 0.6,
      hands: [[-1, -53 + drop + strum], [22 + chord, -68 + drop - chord * 0.4]],
      prop: (target) => paintGuitar(target, drop, 1.16),
    })
    return
  }
  if (index === 1) {
    // Violino sob o queixo; o arco vai e volta por inteiro
    const bow = Math.sin(time * (3.6 + joy * 2.4))
    const hand = [-9 + bow * 7, -66 + drop + bow * 2.6] as const
    drawPerson(context, x, y, size, BAND[1], {
      ...common,
      look: 0.75,
      tilt: 0.12 + common.tilt * 0.4,
      hands: [hand, [27, -70 + drop]],
      prop(target) {
        target.save()
        target.translate(13, -72 + drop)
        target.rotate(0.12)
        target.fillStyle = '#3a1a10'
        target.fillRect(4, -1.2, 18, 2.4)
        target.fillStyle = '#c8642a'
        ;[[-3, 5.4], [5, 4.6]].forEach(([at, radius]) => {
          target.beginPath()
          target.ellipse(at, 0, radius, radius * 0.86, 0, 0, TAU)
          target.fill()
        })
        target.restore()
        const angle = Math.atan2(-75 + drop - hand[1], 12 - hand[0])
        target.strokeStyle = '#ffe9c4'
        target.lineWidth = 1.3
        target.beginPath()
        target.moveTo(hand[0], hand[1])
        target.lineTo(hand[0] + Math.cos(angle) * 40, hand[1] + Math.sin(angle) * 40)
        target.stroke()
      },
    })
    return
  }
  // Trompete: ergue a campana nas frases longas
  const phrase = smoothstep(Math.sin(time * 0.9) * 1.6 + 0.2 + joy)
  const mouth = -79 + drop - common.headLift
  const angle = -0.1 - phrase * 0.35
  const at = (reach: number, side = 0) => [5 + Math.cos(angle) * reach - Math.sin(angle) * side, mouth + Math.sin(angle) * reach + Math.cos(angle) * side] as const
  drawPerson(context, x, y, size, BAND[2], {
    ...common,
    look: 0.85,
    tilt: -phrase * 0.12,
    hands: [at(11, 3), at(17, 2)],
    prop(target) {
      target.save()
      target.translate(5, mouth)
      target.rotate(angle)
      target.strokeStyle = '#ffd057'
      target.lineWidth = 2.2
      target.beginPath()
      target.moveTo(0, 0)
      target.lineTo(30, 0)
      target.moveTo(8, 0)
      target.quadraticCurveTo(5, 6, 10, 6)
      target.lineTo(21, 6)
      target.quadraticCurveTo(26, 6, 23, 0)
      target.stroke()
      target.fillStyle = '#ffe08c'
      target.beginPath()
      target.moveTo(27, -1.2)
      target.quadraticCurveTo(35, -2, 38, -8)
      target.lineTo(38, 8)
      target.quadraticCurveTo(35, 2, 27, 1.2)
      target.fill()
      ;[12, 15.5, 19].forEach((valve, order) => target.fillRect(valve, -5 + Math.max(0, Math.sin(time * 9 + order * 2)) * 2, 1.8, 5))
      target.restore()
    },
  })
  const [bellX, bellY] = at(42)
  for (let note = 0; note < 3; note += 1) {
    const t = wrap(time * 0.42 + note / 3, 1)
    const reach = (size / 100) * (6 + t * 44)
    context.fillStyle = withAlpha(PAPER[note], Math.sin(t * Math.PI) * (0.35 + phrase * 0.6))
    const noteX = x + (size / 100) * bellX + reach * 0.8
    const noteY = y + (size / 100) * bellY - reach * 0.9 + Math.sin(t * 8) * 5
    context.beginPath()
    context.ellipse(noteX, noteY, size * 0.03, size * 0.022, -0.35, 0, TAU)
    context.fill()
    context.fillRect(noteX + size * 0.02, noteY - size * 0.11, size * 0.01, size * 0.11)
    context.fillRect(noteX + size * 0.02, noteY - size * 0.11, size * 0.045, size * 0.018)
  }
}

function paintGuitar(context: Context, drop: number, grow: number) {
  context.save()
  context.translate(0, -54 + drop)
  context.rotate(-0.56)
  context.scale(grow, grow)
  context.fillStyle = '#5b2a16'
  context.fillRect(4, -1.6, 27, 3.2)
  context.fillRect(29, -2.8, 6, 5.6)
  ;[[1, '#7d3a1a'], [0.88, '#e8923a']].forEach(([size, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.ellipse(-7, 0, 11 * Number(size), 11.5 * Number(size), 0, 0, TAU)
    context.ellipse(5, 0, 8 * Number(size), 8.8 * Number(size), 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#3a160c'
  context.beginPath()
  context.arc(2, 0, 3.4, 0, TAU)
  context.fill()
  context.fillRect(-12, -3.4, 1.8, 6.8)
  context.strokeStyle = 'rgba(255,245,220,0.8)'
  context.lineWidth = 0.4
  context.beginPath()
  ;[-1, 0, 1].forEach((string) => {
    context.moveTo(-11, string)
    context.lineTo(31, string)
  })
  context.stroke()
  context.restore()
}

function drawCharro(context: Context, x: number, y: number, size: number, time: number, joy: number, scare: number) {
  // Sapateado com as mãos nas costas; tira o chapéu do caminho e saúda no fim de cada volta
  const beat = time * (6.4 + joy * 2)
  const salute = smoothstep(Math.sin(time * 0.7) * 3 - 1.8)
  const hop = Math.abs(Math.sin(beat)) * (2.4 + joy * 4)
  drawShadow(context, x, y + 2, size * 0.22)
  drawPerson(context, x, y - hop * (size / 100), size, CHARRO, {
    feet: [[-6 - Math.max(0, Math.sin(beat * 0.5)) * 7, hop - Math.max(0, Math.sin(beat)) * 5], [6 + Math.max(0, -Math.sin(beat * 0.5)) * 7, hop - Math.max(0, -Math.sin(beat)) * 5]],
    crouch: 2 + Math.sin(beat) * 1.2,
    hands: [[-14, -49], [lerp(14, 27, salute), lerp(-49, -92, salute) + Math.sin(time * 8) * salute * 3]],
    lean: Math.sin(beat * 0.25) * 0.08,
    tilt: Math.sin(beat * 0.25 + 1) * 0.1,
    look: -0.7,
    headLift: popHead(scare, 0.5),
  }, 1)
}

/** Bailarina de saia tricolor: abana a saia e gira com os babados no ar. */
function drawDancer(context: Context, x: number, y: number, size: number, time: number, joy: number) {
  const tempo = time * (2.7 + joy * 1.2)
  const loop = wrap(time / 5.2, 1)
  const spin = smoothstep((loop - 0.6) / 0.36)
  const air = Math.sin(clamp((loop - 0.55) / 0.43) * Math.PI)
  const flourish = clamp(air + joy * 0.6)
  const facing = Math.cos(spin * TAU * 2)
  const sway = Math.sin(tempo)
  const liftL = 0.5 + Math.sin(tempo) * 0.5
  const liftR = 0.5 - Math.sin(tempo) * 0.5
  const hands = [
    [-(27 + flourish * 6), -48 - liftL * 24 - flourish * 10],
    [27 + flourish * 6, -48 - liftR * 24 - flourish * 10],
  ] as const
  const flare = 30 + flourish * 13
  const crouch = 1.5 + Math.abs(Math.cos(tempo)) * 1.8
  drawShadow(context, x, y + 2, size * (0.34 + flourish * 0.1))
  drawPerson(context, x, y, size, DANCER, {
    hands,
    crouch,
    feet: [[-5 + sway * 2, -Math.max(0, sway) * 3], [5 + sway * 2, -Math.max(0, -sway) * 3]],
    lean: sway * 0.07,
    tilt: -sway * 0.12,
    look: sway * 0.6,
    blink: wrap(time, 3.6) < 0.13,
    skirt: { colors: [RED, CREAM, GREEN, '#ffb01f', RED], length: 41 - flourish * 7, flare, turn: time * 2 + spin * TAU * 5, swing: -sway * 5 },
    prop(target) {
      // Abas da saia presas nas mãos, com as fitas acompanhando
      hands.forEach(([handX, handY], index) => {
        const side = index ? 1 : -1
        const waistY = -45 + crouch
        const hemX = side * flare - sway * 5
        const hemY = -8 - flourish * 7
        ;[1, 0.87, 0.74, 0.61, 0.46].forEach((reach, band) => {
          const px = (value: number) => side * 4 + (value - side * 4) * reach
          const py = (value: number) => waistY + (value - waistY) * reach
          target.fillStyle = [RED, CREAM, GREEN, '#ffb01f', RED][band]
          target.beginPath()
          target.moveTo(side * 4, waistY)
          target.quadraticCurveTo(px(handX * 0.6), py(handY + 6), px(handX), py(handY))
          for (let step = 1; step <= 8; step += 1) {
            const t = step / 8
            const bulge = Math.sin(t * Math.PI) * (15 + flourish * 5) * side
            const ripple = Math.sin(t * 16 - time * 6 + index) * 1.6
            target.lineTo(px(lerp(handX, hemX, t) + bulge + ripple), py(lerp(handY, hemY, t) + ripple))
          }
          target.quadraticCurveTo(px(side * 12), py(-14), side * 4, waistY)
          target.fill()
        })
      })
    },
  }, Math.abs(facing) < 0.3 ? Math.sign(facing || 1) * 0.3 : facing)
}
