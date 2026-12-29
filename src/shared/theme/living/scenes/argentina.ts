import {
  POSES,
  blendPose,
  createClouds,
  createCrowd,
  createFalling,
  createFireworks,
  createFlag,
  createLayer,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  shade,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, viewportScale } from './scene-utils'

const SKY_BLUE = '#6cb4ee'
const GOLD = '#f6b40e'

/** Festa na avenida: obelisco, bandeirões, papel picado e um casal de tango. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: [SKY_BLUE, '#ffffff', '#8cc8f5', '#ffffff', '#2f6fb0', GOLD], size: 11 })
    const paper = createFalling({
      random,
      count: 130,
      flip: true,
      speed: [0.06, 0.15],
      size: [0.6, 1.5],
      wind: 0.012,
      draw(context, index) {
        context.fillStyle = index % 5 === 0 ? GOLD : index % 2 ? '#ffffff' : SKY_BLUE
        context.fillRect(-6, -3.5, 12, 7)
      },
    })
    const fireworks = createFireworks(random, [SKY_BLUE, '#ffffff', GOLD])
    const clouds = createClouds(random, '#ffffff', 5, 'rgba(96,140,190,0.16)')
    const flag = createFlag(150, 94, (context) => {
      context.fillStyle = SKY_BLUE
      context.fillRect(0, 0, 150, 94)
      context.fillStyle = '#ffffff'
      context.fillRect(0, 31, 150, 32)
      drawSun(context, 75, 47, 8, 0)
    })
    const fans = Array.from({ length: 7 }, (_, index) => ({
      x: (index + 0.5) / 7 + (random() - 0.5) * 0.05,
      phase: random() * TAU,
      skin: ['#e9bd94', '#c98f62', '#8a5836'][index % 3],
      number: String(10 - (index % 4)),
    }))
    const smoke = Array.from({ length: 26 }, (_, index) => ({ side: index % 2, age: random() * 6, drift: random() - 0.5 }))
    const backdrop = createLayer(paintBackdrop, 40)
    const city = createLayer(paintCity, 40)

    let time = 0
    let party = 0
    let nextRocket = 1

    const launch = (viewport: LivingSceneViewport) => {
      fireworks.launch(
        (0.12 + random() * 0.76) * viewport.width,
        viewport.height * 0.7,
        viewport.height * (0.1 + random() * 0.22),
        150 + random() * 90,
      )
    }
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.35 * delta)
        nextRocket -= delta
        if (nextRocket <= 0 && current) {
          launch(current)
          nextRocket = party > 0.3 ? 0.28 : 2.6 + random() * 2.4
          emitAudioEvent?.({ cue: 'flare', x: random(), intensity: 0.3 })
        }
        smoke.forEach((puff) => {
          puff.age += delta
          if (puff.age > 6) puff.age -= 6
        })
        fireworks.update(delta)
        paper.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') paper.gust()
        if (moment === 'correct' || moment === 'game-end') {
          party = 1
          nextRocket = 0
          paper.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const sway = Math.sin(time * 0.12)

        backdrop.draw(context, viewport, sway * 6)
        drawSunburst(context, width * 0.76, height * 0.2, Math.max(width, height) * 0.75, time)
        drawGlow(context, width * 0.76, height * 0.2, 260 * scale, '#ffe9a8', 0.75)
        drawSun(context, width * 0.76, height * 0.2, 44 * scale, time * 0.06)
        clouds.draw(context, viewport, time, height * 0.05, height * 0.34, 0.95, scale)
        city.draw(context, viewport, sway * 14)
        fireworks.draw(context)

        smoke.forEach((puff) => {
          const progress = puff.age / 6
          const x = width * (puff.side ? 0.9 : 0.1) + puff.drift * 170 * progress * scale + Math.sin(puff.age + puff.drift * 9) * 14
          drawGlow(context, x, height * (0.8 - progress * 0.5), (40 + progress * 130) * scale, puff.side ? '#ffffff' : SKY_BLUE, 0.42 * Math.sin(progress * Math.PI), false)
        })

        for (let index = 0; index < 4; index += 1) {
          const x = width * [0.02, 0.27, 0.6, 0.84][index]
          const size = [1.5, 0.95, 1.05, 1.4][index] * scale
          const wave = Math.sin(time * 1.5 + index * 1.7)
          context.save()
          context.translate(x, height * 0.86)
          context.rotate(wave * 0.13)
          context.strokeStyle = '#8b6a45'
          context.lineWidth = 5 * size
          context.beginPath()
          context.moveTo(0, 0)
          context.lineTo(0, -300 * size)
          context.stroke()
          flag(context, 0, -298 * size, size * 1.2, time + index, 1.1)
          context.restore()
        }

        crowd.draw(context, 0, height - 128 * scale, width, time, 0.75 + party * 0.7, scale)

        fans.forEach((fan) => {
          const beat = time * (5.2 + party * 2) + fan.phase
          const jump = Math.max(0, Math.sin(beat))
          const pose: Pose = blendPose(POSES.stand, POSES.cheer, 0.55 + Math.sin(beat * 0.5) * 0.35 + party * 0.3)
          drawFigure(context, fan.x * width, height + 46 * scale - jump * (20 + party * 26) * scale, 190 * scale, pose, {
            skin: fan.skin,
            shirt: '#f4f9ff',
            shorts: '#16202e',
            number: fan.number,
            numberColor: '#17427a',
          }, Math.sin(fan.phase) > 0 ? 1 : -1)
        })

        drawTango(context, width * 0.445, height * 0.8, 150 * scale, time)
        paper.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height, [
    [0, '#3f94d8'],
    [0.42, '#a5d8f8'],
    [0.7, '#fdf1c9'],
    [1, '#f7d98d'],
  ])
  const mountains: Array<[number, number, number, string, string]> = [
    [0.66, 0.36, 2.1, '#8fb4d6', '#f5fbff'],
    [0.7, 0.25, 5.4, '#6d97bf', '#dcebf7'],
  ]
  mountains.forEach(([base, tall, seed, color, snow]) => {
    context.save()
    ridgePath(context, width + 40, height * base, height * tall, seed, 1.5, -40)
    context.fillStyle = color
    context.fill()
    context.clip()
    fillGradient(context, -40, height * (base - tall), width + 80, height * tall * 0.62, [
      [0, snow],
      [0.55, withAlpha(snow, 0.75)],
      [1, withAlpha(snow, 0)],
    ])
    context.restore()
  })
}

function paintCity(context: CanvasRenderingContext2D, { width, height }: LivingSceneViewport) {
  const ground = height * 0.84
  const unit = Math.max(0.7, Math.min(1.4, height / 760))
  let x = -40
  let index = 0
  while (x < width + 40) {
    const wide = (58 + ((index * 37) % 44)) * unit
    const center = Math.abs((x + wide / 2) / width - 0.5)
    const tall = (120 + ((index * 53) % 90) + center * 210) * unit
    if (center > 0.075) {
      const tone = ['#e9d8bd', '#f3e7d2', '#d9c3a4', '#c9d8e6'][index % 4]
      fillGradient(context, x, ground - tall, wide, tall, [[0, tone], [1, shade(tone, -0.18)]])
      context.fillStyle = shade(tone, -0.3)
      context.fillRect(x - 2, ground - tall - 5 * unit, wide + 4, 6 * unit)
      for (let row = 0; row < tall / (26 * unit) - 1; row += 1) {
        for (let column = 0; column < 4; column += 1) {
          context.fillStyle = (row * 7 + column * 3 + index) % 5 ? '#6b89a8' : '#ffe6a3'
          context.fillRect(x + wide * (0.12 + column * 0.22), ground - tall + (14 + row * 26) * unit, wide * 0.12, 14 * unit)
        }
      }
      if (index % 3 === 0) {
        context.fillStyle = SKY_BLUE
        context.fillRect(x + wide * 0.3, ground - tall + 30 * unit, wide * 0.4, 46 * unit)
        context.fillStyle = '#ffffff'
        context.fillRect(x + wide * 0.3, ground - tall + 45 * unit, wide * 0.4, 16 * unit)
      }
    }
    x += wide + 4
    index += 1
  }
  const middle = width / 2
  const tall = height * 0.6
  const base = 30 * unit
  const body = context.createLinearGradient(middle - base, 0, middle + base, 0)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(0.5, '#f1ede4')
  body.addColorStop(0.52, '#cfc7b8')
  body.addColorStop(1, '#b9b0a0')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(middle - base, ground)
  context.lineTo(middle - base * 0.72, ground - tall)
  context.lineTo(middle, ground - tall - 34 * unit)
  context.lineTo(middle + base * 0.72, ground - tall)
  context.lineTo(middle + base, ground)
  context.closePath()
  context.fill()
  context.fillStyle = '#3c4a5c'
  ;[-0.22, 0.22].forEach((side) => context.fillRect(middle + side * base - 2, ground - tall + 16 * unit, 4, 9 * unit))
  fillGradient(context, -40, ground, width + 80, height - ground, [[0, '#7d8794'], [1, '#535c69']])
}

function drawSunburst(context: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(time * 0.025)
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius)
  gradient.addColorStop(0, 'rgba(255,244,200,0.5)')
  gradient.addColorStop(1, 'rgba(255,244,200,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 16; ray += 1) {
    const angle = (ray / 16) * TAU
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    context.lineTo(Math.cos(angle + 0.17) * radius, Math.sin(angle + 0.17) * radius)
  }
  context.fill()
  context.restore()
}

/** Sol de raios retos e ondulados, com rosto sereno. */
function drawSun(context: CanvasRenderingContext2D, x: number, y: number, radius: number, turn: number) {
  context.save()
  context.translate(x, y)
  context.fillStyle = GOLD
  for (let ray = 0; ray < 32; ray += 1) {
    context.save()
    context.rotate((ray / 32) * TAU + turn)
    context.beginPath()
    if (ray % 2) {
      context.moveTo(radius * 0.9, -radius * 0.09)
      context.lineTo(radius * 1.95, 0)
      context.lineTo(radius * 0.9, radius * 0.09)
    } else {
      context.moveTo(radius * 0.9, -radius * 0.09)
      context.quadraticCurveTo(radius * 1.25, radius * 0.16, radius * 1.45, -radius * 0.05)
      context.quadraticCurveTo(radius * 1.6, -radius * 0.14, radius * 1.8, 0)
      context.quadraticCurveTo(radius * 1.35, radius * 0.24, radius * 0.9, radius * 0.09)
    }
    context.fill()
    context.restore()
  }
  const disc = context.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius)
  disc.addColorStop(0, '#ffe387')
  disc.addColorStop(1, '#eea60c')
  context.fillStyle = disc
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.strokeStyle = '#9a5a06'
  context.lineWidth = Math.max(0.6, radius * 0.05)
  context.lineCap = 'round'
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * radius * 0.2, -radius * 0.18)
    context.quadraticCurveTo(side * radius * 0.36, -radius * 0.06, side * radius * 0.52, -radius * 0.18)
  })
  context.moveTo(-radius * 0.3, radius * 0.36)
  context.quadraticCurveTo(0, radius * 0.56, radius * 0.3, radius * 0.36)
  context.moveTo(0, -radius * 0.1)
  context.lineTo(-radius * 0.06, radius * 0.18)
  context.stroke()
  context.restore()
}

/** Um palco pequeno com o casal girando e recuando em compasso. */
function drawTango(context: CanvasRenderingContext2D, x: number, y: number, size: number, time: number) {
  const beat = time * 1.7
  const step = Math.sin(beat)
  const dip = Math.max(0, Math.sin(beat * 0.5)) ** 6
  context.fillStyle = 'rgba(30,20,30,0.28)'
  context.beginPath()
  context.ellipse(x, y + 3, size * 0.55, size * 0.07, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(x + step * size * 0.16, y)
  const lead: Pose = {
    lean: 0.06 + dip * 0.26,
    hip: 0,
    armL: [1.42 + dip * 0.2, 0.3],
    armR: [1.05, 0.7],
    legL: [0.24 + step * 0.34, -0.1 - dip * 0.4],
    legR: [-0.22 + step * 0.26, -0.14],
  }
  const follow: Pose = {
    lean: -0.02 - dip * 0.72,
    hip: 0,
    armL: [1.5, 0.35],
    armR: [1.2, 0.8],
    legL: [0.12 - step * 0.34 + dip * 0.9, -0.12],
    legR: [-0.32 - step * 0.2, -0.2 - dip * 0.5],
  }
  drawFigure(context, size * 0.17, y - y, size * 0.95, follow, { skin: '#e2b18c', hair: '#2a1512', shirt: '#c2202f', shorts: '#c2202f', shoes: '#8f1320', sleeve: 'long' }, -1)
  context.fillStyle = '#a81827'
  context.beginPath()
  context.moveTo(size * 0.08, -size * 0.52)
  context.quadraticCurveTo(size * 0.3 + step * size * 0.05, -size * 0.36, size * 0.36 + step * size * 0.1, -size * 0.2)
  context.quadraticCurveTo(size * 0.2, -size * 0.16, size * 0.07, -size * 0.24)
  context.closePath()
  context.fill()
  drawFigure(context, -size * 0.12, 0, size, lead, { skin: '#d9a47c', hair: '#15100f', shirt: '#20232c', shorts: '#20232c', socks: '#20232c', shoes: '#0c0d12', sleeve: 'long' }, 1)
  context.restore()
}
