import {
  createCrowd,
  createFalling,
  createFireworks,
  createLayer,
  createSprite,
  drawGlow,
  fillGradient,
  shade,
  withAlpha,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createBeam, drawActor, drawShadow, festiveScale } from './festive-figures'
import { TAU, clamp, lerp, smoothstep } from './scene-utils'

type Context = CanvasRenderingContext2D
type Plume = ReturnType<typeof createSprite>
type Parasol = { x: number; age: number; delay: number; size: number; phase: number }

const GOLD = '#ffd23f'
const PINK = '#ff3d8b'
const PALETTE = [GOLD, PINK, '#2ee6c5', '#8f5bff', '#ff7a3d', '#4cc3ff']
const FREVO = ['#e8283c', '#ffd21f', '#1f6fe0', '#16a34a']
/** Uma batida da bateria a cada ~0,46 s. */
const TEMPO = 13.6
const STREET = 0.655

/** Desfile: carro do pavão, passistas de plumas, bateria, porta-bandeira e sombrinhas de frevo. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: PALETTE, size: 9, rows: 5 })
    const backdrop = createLayer(paintBackdrop, 30)
    const beams = [createBeam('rgba(255,150,220,0.6)'), createBeam('rgba(255,226,140,0.6)')]
    const fireworks = createFireworks(random, [GOLD, PINK, '#5ce1ff', '#b48cff'])
    const feather = createSprite(76, 300, paintPeacockFeather)
    const plumes = PALETTE.map((color) => createSprite(44, 130, (context) => paintPlume(context, color)))
    const streamers = createFalling({
      random,
      count: 90,
      flip: true,
      speed: [0.05, 0.13],
      draw(context, index) {
        context.fillStyle = PALETTE[index % 6]
        if (index % 3) context.fillRect(-6, -3.5, 12, 7)
        else {
          context.beginPath()
          context.arc(0, 0, 4.6, 0, TAU)
          context.fill()
        }
      },
    })
    const coils = Array.from({ length: 11 }, (_, index) => ({ x: (index + random()) / 11, y: random() * 1.4, speed: 0.05 + random() * 0.05, phase: random() * TAU, color: PALETTE[index % 6] }))
    const drummers = Array.from({ length: 4 }, (_, index) => ({ x: [0.135, 0.215, 0.775, 0.855][index], skin: ['#8a5836', '#d9a273', '#5c3a24'][index % 3], phase: random() * 0.3, color: PALETTE[index % 6] }))
    const dancers = [
      { x: 0.045, skin: '#6f4326', color: 0, second: 1 },
      { x: 0.315, skin: '#c98f62', color: 1, second: 4 },
      { x: 0.685, skin: '#8a5836', color: 2, second: 5 },
      { x: 0.955, skin: '#e0ae84', color: 3, second: 1 },
    ]
    const parasols: Parasol[] = []

    let time = 0
    let party = 0
    let shy = 0
    let fan = 0.8
    let opening = 4
    let rocketIn = 2
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.36 * delta)
        shy = Math.max(0, shy - delta)
        opening += delta
        if (opening > 13) {
          opening = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.25 })
        }
        // O leque fecha um pouco, prende a respiração e se abre inteiro.
        const target = shy > 0.6 ? 0.34 : party > 0.2 ? 1.06 : opening < 1.2 ? 0.55 : opening < 7 ? 1.04 : 0.86
        fan += (target - fan) * (1 - Math.exp(-delta * (target > fan ? 3.4 : 2)))
        rocketIn -= delta * (1 + party * 10)
        if (rocketIn <= 0 && current) {
          rocketIn = 3.4
          fireworks.launch((0.06 + random() * 0.88) * current.width, current.height * 0.5, current.height * (0.08 + random() * 0.2), 140 + random() * 90)
        }
        coils.forEach((coil) => {
          coil.y += coil.speed * delta * (1 + party)
          if (coil.y > 1.45) coil.y -= 1.75
        })
        for (let index = parasols.length - 1; index >= 0; index -= 1) {
          parasols[index].age += delta
          if (parasols[index].age > 5.4) parasols.splice(index, 1)
        }
        fireworks.update(delta)
        streamers.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') streamers.gust()
        if (moment === 'wrong') shy = 2.6
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.8
          shy = 0
          rocketIn = 0
          streamers.gust()
          const count = moment === 'correct' ? 6 : 10
          for (let index = 0; index < count && parasols.length < 14; index += 1) {
            parasols.push({ x: (index + 0.2 + random() * 0.6) / count, age: -index * 0.09, delay: random(), size: 0.75 + random() * 0.5, phase: random() * TAU })
          }
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = festiveScale(viewport)
        const joy = clamp(party)
        const quiet = shy > 0 ? 1 - Math.sin(clamp(shy / 2.6) * Math.PI) * 0.75 : 1
        const beat = time * TEMPO
        const sway = Math.sin(time * 0.1) * 8

        backdrop.draw(context, viewport, sway)
        fireworks.draw(context)
        crowd.draw(context, 0, height * 0.475, width, time, clamp(0.45 + party * 0.7) * quiet, height * 0.00158)
        drawBulbs(context, viewport, time)
        drawStreetLights(context, viewport, time)

        const previous = context.globalCompositeOperation
        context.globalCompositeOperation = 'lighter'
        ;[0.04, 0.3, 0.7, 0.96].forEach((place, index) => {
          const turn = (0.5 - place) * 0.9 + Math.sin(time * (0.4 + index * 0.06) + index * 1.7) * 0.3
          beams[index % 2](context, place * width, -10, height / 540, turn, 0.62 + joy * 0.2)
        })
        context.globalCompositeOperation = previous

        const floatX = width * (0.5 + Math.sin(time * 0.17) * (width > height ? 0.035 : 0.02))
        drawFloat(context, viewport, floatX, time, fan * (1 + Math.sin(beat * 0.25) * 0.012), feather, joy, clamp(shy))

        const drumSize = 200 * scale
        drummers.forEach((drummer) => {
          if (width < height && Math.abs(drummer.x - 0.5) < 0.3) return
          drawDrummer(context, drummer.x * width, height * 0.92, drumSize, beat + drummer.phase, quiet, drummer.skin, drummer.color)
        })
        drawFlagBearer(context, width * (0.5 + Math.sin(time * 0.31) * 0.1), height * 0.915, 196 * scale, time)
        dancers.forEach((dancer, index) => {
          drawDancer(context, dancer.x * width, height * 0.965, 222 * scale * (width < height ? 0.86 : 1), beat * 0.5 + index * 0.9, dancer.skin, PALETTE[dancer.color], plumes[dancer.color], plumes[dancer.second], quiet, joy)
        })

        // Sombrinhas gigantes penduradas nos cantos.
        const giant = Math.min(108 * scale, width * 0.2)
        ;[[0.09, 0.2, 1], [0.91, 0.18, -1], [0.3, 0.07, -1], [0.7, 0.075, 1]].forEach(([place, level, way], index) => {
          const x = place * width
          const y = level * height + Math.sin(time * 0.9 + index) * 7 * scale
          const radius = giant * (index < 2 ? 1 : 0.66)
          context.strokeStyle = 'rgba(255,240,210,0.5)'
          context.lineWidth = 1.6
          context.beginPath()
          context.moveTo(x, -5)
          context.lineTo(x, y - radius * 0.5)
          context.stroke()
          drawParasol(context, x, y, radius, time * way * (0.9 + joy * 2.4) + index, Math.sin(time * 0.8 + index * 1.4) * 0.16)
        })

        coils.forEach((coil) => drawCoil(context, coil.x * width, coil.y * height - height * 0.25, coil, time, scale))
        parasols.forEach((parasol) => {
          if (parasol.age < 0) return
          // Sobe com impulso e volta planando.
          const u = parasol.age
          const rise = 1 - Math.exp(-u * 2.6)
          const y = height * (1.12 - rise * (0.86 + parasol.delay * 0.12)) + height * 0.04 * u * u * 0.9
          drawParasol(context, (parasol.x + Math.sin(u * 1.7 + parasol.phase) * 0.035) * width, y, 62 * parasol.size * scale, u * 7 + parasol.phase, Math.sin(u * 2.2 + parasol.phase) * 0.35, true)
        })
        streamers.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.7, [[0, '#1b0636'], [0.5, '#5a1180'], [0.8, '#c2347f'], [1, '#ff7a5f']])
  for (let star = 0; star < 80; star += 1) {
    const u = Math.abs((Math.sin(star * 12.99) * 43758.5) % 1)
    const v = Math.abs((Math.sin(star * 39.42) * 24634.6) % 1)
    context.fillStyle = `rgba(255,235,255,${0.25 + v * 0.55})`
    context.fillRect(u * width, v * height * 0.34, 1.9, 1.9)
  }
  const unit = Math.max(0.7, height / 760)
  // Prédios e morro iluminado ao fundo.
  for (let x = -30, index = 0; x < width + 30; index += 1) {
    const wide = (36 + ((index * 31) % 34)) * unit
    const tall = height * (0.12 + ((index * 47) % 100) / 700)
    context.fillStyle = index % 2 ? '#3a0f63' : '#4a1470'
    context.fillRect(x, height * 0.47 - tall, wide, tall + 20)
    for (let row = 0; row < tall / (13 * unit) - 1; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        if ((row * 5 + column * 3 + index * 7) % 4 === 0) continue
        context.fillStyle = (row + column + index) % 3 ? 'rgba(255,196,110,0.55)' : 'rgba(255,120,190,0.5)'
        context.fillRect(x + wide * (0.14 + column * 0.2), height * 0.47 - tall + (6 + row * 13) * unit, wide * 0.1, 6 * unit)
      }
    }
    x += wide + 2
  }
  // Camarotes com toldos listrados sobre a arquibancada.
  const top = height * 0.418
  fillGradient(context, -30, top, width + 60, height * 0.26, [[0, '#2c0b4d'], [1, '#4a1266']])
  const step = 64 * unit
  for (let x = -30, index = 0; x < width + 30; x += step, index += 1) {
    const color = PALETTE[index % 6]
    for (let stripe = 0; stripe < 4; stripe += 1) {
      context.fillStyle = stripe % 2 ? '#fff3dc' : color
      const left = x + (stripe * step) / 4
      context.beginPath()
      context.moveTo(left, top)
      context.lineTo(left + step / 4 + 0.5, top)
      context.lineTo(left + step / 4 + 0.5, top + height * 0.032)
      context.quadraticCurveTo(left + step / 8, top + height * 0.05, left, top + height * 0.032)
      context.fill()
    }
  }
  context.fillStyle = GOLD
  context.fillRect(-30, top - 4 * unit, width + 60, 5 * unit)
  // Avenida.
  const street = height * STREET
  fillGradient(context, -30, street, width + 60, height - street, [[0, '#7a2f86'], [0.18, '#54206f'], [1, '#2a0d47']])
  fillGradient(context, -30, street - height * 0.022, width + 60, height * 0.026, [[0, '#ffe9a8'], [1, '#e08a2e']])
  for (let index = 0; index < 150; index += 1) {
    const u = Math.abs((Math.sin(index * 17.31) * 43758.5) % 1)
    const v = Math.abs((Math.sin(index * 51.7) * 24634.6) % 1)
    context.fillStyle = withAlpha(PALETTE[index % 6], 0.55)
    context.fillRect(u * width, street + 8 + v * (height - street), 7 * unit, 2.6 * unit)
  }
}

function drawBulbs(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const step = Math.max(24, height * 0.038)
  let index = 0
  for (let x = step / 2; x < width; x += step, index += 1) {
    const chase = 0.45 + 0.55 * Math.max(0, Math.sin(index * 0.9 - time * 3.2))
    drawGlow(context, x, height * 0.415, step * 0.6, '#ffdf8a', chase)
    drawGlow(context, x, height * (STREET - 0.01), step * 0.5, '#fff0b5', 1.1 - chase)
  }
}

/** Reflexos coloridos no asfalto molhado de luz. */
function drawStreetLights(context: Context, { width, height }: LivingSceneViewport, time: number) {
  for (let index = 0; index < 7; index += 1) {
    const x = width * (((index + 0.5) / 7) + Math.sin(time * 0.4 + index * 2) * 0.03)
    context.save()
    context.translate(x, height * 0.83)
    context.scale(1, 0.42)
    drawGlow(context, 0, 0, height * 0.26, PALETTE[(index * 5 + 1) % 6], 0.3 + Math.sin(time * 1.3 + index * 1.9) * 0.1)
    context.restore()
  }
}

/** Pena com a base em (0, 150) e o "olho" na ponta. */
function paintPeacockFeather(context: Context) {
  context.lineCap = 'round'
  for (let barb = 0; barb < 34; barb += 1) {
    const u = barb / 33
    const y = 140 - u * 200
    const reach = 7 + u * 23
    context.strokeStyle = barb % 2 ? '#1fbf8f' : '#0f8f86'
    context.lineWidth = 4.2
    context.beginPath()
    context.moveTo(-reach, y - reach * 0.75)
    context.quadraticCurveTo(-reach * 0.3, y, 0, y + 3)
    context.quadraticCurveTo(reach * 0.3, y, reach, y - reach * 0.75)
    context.stroke()
  }
  context.strokeStyle = GOLD
  context.lineWidth = 3.4
  context.beginPath()
  context.moveTo(0, 150)
  context.lineTo(0, -80)
  context.stroke()
  ;([['#12a37f', 37, 47], [GOLD, 31, 40], ['#ff7a3d', 25, 32], ['#19c9d6', 20, 26], ['#1b2fb5', 13, 17], ['#0c1250', 6, 9]] as const).forEach(([color, half, tall], ring) => {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(0, -96 + ring * 2.4, half, tall, 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = 'rgba(255,255,255,0.75)'
  context.beginPath()
  context.arc(-6, -95, 3, 0, TAU)
  context.fill()
}

/** Pluma de fantasia com a base em (0, 65). */
function paintPlume(context: Context, color: string) {
  context.beginPath()
  context.moveTo(0, 64)
  for (let step = 0; step <= 12; step += 1) {
    const u = step / 12
    context.lineTo(-(4 + Math.sin(u * Math.PI * 0.86) * 15) - (step % 2) * 3, 58 - u * 112)
  }
  context.quadraticCurveTo(2, -68, 12, -46)
  for (let step = 12; step >= 0; step -= 1) {
    const u = step / 12
    context.lineTo(4 + Math.sin(u * Math.PI * 0.86) * 15 + (step % 2) * 3, 58 - u * 112)
  }
  context.closePath()
  fillGradientPath(context, -64, 64, shade(color, 0.4), shade(color, -0.12))
  context.strokeStyle = 'rgba(255,255,255,0.6)'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(0, 64)
  context.quadraticCurveTo(-2, 0, 3, -48)
  context.stroke()
}

function fillGradientPath(context: Context, top: number, bottom: number, light: string, dark: string) {
  const gradient = context.createLinearGradient(0, top, 0, bottom)
  gradient.addColorStop(0, light)
  gradient.addColorStop(1, dark)
  context.fillStyle = gradient
  context.fill()
}

function drawFloat(context: Context, { width, height }: LivingSceneViewport, x: number, time: number, open: number, feather: Plume, joy: number, shy: number) {
  const unit = Math.min(height / 720, width / 640)
  const bob = Math.sin(time * 3.4) * 3 * unit
  const ground = height * 0.87
  drawShadow(context, x, ground + 8 * unit, 300 * unit, 0.45)
  context.save()
  context.translate(x, ground + bob)
  context.scale(unit, unit)
  drawGlow(context, 0, -330, 330, '#2ee6c5', 0.36 + joy * 0.2)
  // Três leques, do fundo para a frente, com uma onda que corre pelas penas.
  ;([[15, 1.3, -0.24, 1.42], [14, 1.04, -0.1, 1.34], [11, 0.76, 0, 1.24]] as const).forEach(([count, size, tone, spread], layer) => {
    for (let index = 0; index < count; index += 1) {
      const u = (index / (count - 1)) * 2 - 1
      const ripple = Math.sin(time * 2.3 + u * 4 + layer) * 0.028 + Math.sin(time * 13 + index) * 0.012 * joy
      context.save()
      context.translate(0, -178)
      context.rotate(u * spread * open + ripple)
      feather(context, 0, -150 * size, size * (0.98 + Math.sin(time * 1.7 + u * 5) * 0.02))
      if (tone && index % 2 === layer % 2) drawGlow(context, 0, -246 * size, 26, '#fff2a8', 0.35 + 0.35 * Math.sin(time * 2.4 + index * 1.3))
      context.restore()
    }
  })
  // Plataformas com lâmpadas e saia de babados.
  const tier = (half: number, top: number, tall: number, light: string, dark: string) => {
    context.beginPath()
    context.moveTo(-half, top)
    context.lineTo(half, top)
    context.quadraticCurveTo(half + 16, top + tall * 0.5, half + 4, top + tall)
    context.lineTo(-half - 4, top + tall)
    context.quadraticCurveTo(-half - 16, top + tall * 0.5, -half, top)
    fillGradientPath(context, top, top + tall, light, dark)
    context.fillStyle = GOLD
    context.fillRect(-half - 6, top - 5, half * 2 + 12, 9)
    const lamps = Math.round(half / 13)
    for (let lamp = 0; lamp <= lamps; lamp += 1) {
      const lit = 0.5 + 0.5 * Math.sin(time * 5 - lamp * 0.8)
      const lampX = -half + (lamp / lamps) * half * 2
      context.fillStyle = `rgba(255,250,215,${0.45 + lit * 0.55})`
      context.beginPath()
      context.arc(lampX, top + tall * 0.42, 4.4, 0, TAU)
      context.fill()
    }
  }
  tier(105, -176, 48, '#ff6fae', '#c2206a')
  tier(180, -128, 54, '#a06bff', '#5b27b8')
  tier(262, -74, 58, '#ff8a4c', '#cf2f5c')
  for (let frill = 0; frill < 22; frill += 1) {
    const left = -272 + frill * 24.8
    context.fillStyle = frill % 2 ? GOLD : '#fff3dc'
    context.beginPath()
    context.moveTo(left, -18)
    context.lineTo(left + 25, -18)
    context.quadraticCurveTo(left + 12 + Math.sin(time * 3 + frill * 0.7) * 5, 22, left, -18)
    context.fill()
  }
  drawPeacock(context, time, joy, shy)
  context.restore()
}

function drawPeacock(context: Context, time: number, joy: number, shy: number) {
  const nod = Math.sin(time * 1.7) * 8 + Math.sin(time * 6.8) * 6 * joy
  const headX = -30 + nod - shy * 12
  const headY = -372 + Math.abs(nod) * 0.6 + shy * 70
  context.lineCap = 'round'
  context.strokeStyle = '#ffb02e'
  context.lineWidth = 8
  context.beginPath()
  ;[-16, 20].forEach((foot) => {
    context.moveTo(foot, -212)
    context.lineTo(foot, -180)
    context.lineTo(foot - 14, -178)
  })
  context.stroke()
  // Corpo e pescoço em S num só traço.
  context.beginPath()
  context.moveTo(74, -238)
  context.bezierCurveTo(50, -186, -44, -188, -62, -244)
  context.bezierCurveTo(-74, -292, headX - 30, headY + 58, headX - 17, headY + 4)
  context.lineTo(headX + 17, headY + 4)
  context.bezierCurveTo(headX + 10, headY + 62, 8, -290, 74, -238)
  const body = context.createLinearGradient(-60, -380, 70, -200)
  body.addColorStop(0, '#27b7ff')
  body.addColorStop(0.5, '#1c5df0')
  body.addColorStop(1, '#4326b8')
  context.fillStyle = body
  context.fill()
  context.strokeStyle = 'rgba(140,240,255,0.55)'
  context.lineWidth = 3
  for (let row = 0; row < 4; row += 1) {
    context.beginPath()
    for (let scale = 0; scale < 4; scale += 1) context.arc(-40 + scale * 20 + (row % 2) * 9, -262 + row * 15, 9, 0.1, Math.PI - 0.1)
    context.stroke()
  }
  // Asa batendo de leve.
  context.save()
  context.translate(14, -250)
  context.rotate(-0.08 + Math.sin(time * 2.6) * 0.08 - joy * (0.35 + Math.sin(time * 11) * 0.25))
  ;['#0f8f86', '#1fbf8f', GOLD].forEach((color, index) => {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(28 - index * 7, 13 - index * 3, 48 - index * 12, 25 - index * 6, 0.25, 0, TAU)
    context.fill()
  })
  context.restore()
  for (let crest = 0; crest < 5; crest += 1) {
    const angle = -0.7 + crest * 0.35 + Math.sin(time * 3 + crest) * 0.07
    const tipX = headX + Math.sin(angle) * 48
    const tipY = headY - 10 - Math.cos(angle) * 48
    context.strokeStyle = '#19c9d6'
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(headX, headY - 10)
    context.lineTo(tipX, tipY)
    context.stroke()
    context.fillStyle = crest % 2 ? PINK : GOLD
    context.beginPath()
    context.arc(tipX, tipY, 7, 0, TAU)
    context.fill()
  }
  context.fillStyle = '#27a8ff'
  context.beginPath()
  context.ellipse(headX, headY, 23, 21, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ffb02e'
  context.beginPath()
  context.moveTo(headX - 19, headY - 8)
  context.quadraticCurveTo(headX - 46, headY - 2, headX - 48, headY + 9)
  context.lineTo(headX - 18, headY + 9)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(headX - 6, headY - 3, 9, 9, 0, 0, TAU)
  context.fill()
  const blink = Math.sin(time * 0.9) > 0.985 || shy > 0.3
  context.strokeStyle = '#0c1250'
  context.fillStyle = '#0c1250'
  context.lineWidth = 3
  context.beginPath()
  if (blink) {
    context.moveTo(headX - 14, headY - 3)
    context.lineTo(headX + 2, headY - 3)
    context.stroke()
  } else {
    context.arc(headX - 8, headY - 3, 4.6, 0, TAU)
    context.fill()
  }
}

function drawDrummer(context: Context, x: number, ground: number, size: number, beat: number, quiet: number, skin: string, color: string) {
  const step = Math.sin(beat * 0.25)
  const strike = Math.sin(beat * 0.5) * quiet
  const pose: Pose = {
    lean: 0.03 + step * 0.03,
    hip: -Math.abs(step) * 0.015,
    armL: [0.75 + Math.max(0, strike) * 0.85, 1.05],
    armR: [0.75 + Math.max(0, -strike) * 0.85, 1.05],
    legL: [0.12 + step * 0.2, -Math.max(0, step) * 0.45],
    legR: [-0.12 - step * 0.2, -Math.max(0, -step) * 0.45],
  }
  const place = x + step * size * 0.05
  drawShadow(context, place, ground + 2, size * 0.2, 0.4)
  const joints = drawActor(context, place, ground, size, pose, { skin, shirt: '#fff6e6', shorts: '#fff6e6', socks: '#fff6e6', shoes: color, sleeve: 'long' })
  const [headX, headY] = joints.head
  // Chapéu de palha com fita.
  context.fillStyle = '#ffe9b8'
  context.beginPath()
  context.ellipse(headX, headY - size * 0.045, size * 0.1, size * 0.022, 0, 0, TAU)
  context.roundRect(headX - size * 0.058, headY - size * 0.105, size * 0.116, size * 0.065, size * 0.015)
  context.fill()
  context.fillStyle = color
  context.fillRect(headX - size * 0.058, headY - size * 0.066, size * 0.116, size * 0.02)
  // Surdo na cintura.
  const drumX = joints.hip[0] + size * 0.14
  const drumY = joints.hip[1] - size * 0.02
  const half = size * 0.13
  const tall = size * 0.19
  context.fillStyle = color
  context.fillRect(drumX - half, drumY, half * 2, tall)
  context.beginPath()
  context.ellipse(drumX, drumY + tall, half, half * 0.3, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#ffffff'
  context.lineWidth = size * 0.012
  context.beginPath()
  for (let lace = 0; lace <= 6; lace += 1) context.lineTo(drumX - half + (lace / 6) * half * 2, drumY + (lace % 2 ? tall * 0.95 : tall * 0.12))
  context.stroke()
  context.fillStyle = '#fff8ea'
  context.beginPath()
  context.ellipse(drumX, drumY, half, half * 0.3, 0, 0, TAU)
  context.fill()
  context.strokeStyle = GOLD
  context.stroke()
  ;[joints.handL, joints.handR].forEach(([handX, handY], index) => {
    context.strokeStyle = '#d9a35c'
    context.lineWidth = size * 0.02
    context.beginPath()
    context.moveTo(handX, handY)
    const tipX = drumX + (index ? -half * 0.3 : half * 0.3)
    const tipY = drumY - size * 0.012 - Math.max(0, index ? -strike : strike) * size * 0.13
    context.lineTo(tipX, tipY)
    context.stroke()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(tipX, tipY, size * 0.024, 0, TAU)
    context.fill()
  })
}

/** Passista: pés rápidos, quadril solto e um costeiro de plumas que treme atrás. */
function drawDancer(
  context: Context, x: number, ground: number, size: number, beat: number, skin: string, color: string,
  main: Plume, accent: Plume, quiet: number, joy: number,
) {
  const swing = Math.sin(beat)
  const quick = Math.sin(beat * 2)
  const wave = Math.sin(beat * 0.5)
  const place = x + swing * size * 0.05
  const pose: Pose = {
    lean: swing * 0.07,
    hip: -Math.abs(quick) * 0.02,
    armL: [1.75 + wave * 0.45 + joy * 0.7, 0.5 - wave * 0.4],
    armR: [-1.75 + wave * 0.45 - joy * 0.7, -0.5 - wave * 0.4],
    legL: [0.16 + Math.max(0, swing) * 0.42, -0.12 - Math.max(0, swing) * 0.75],
    legR: [-0.16 - Math.max(0, -swing) * 0.32, -0.12 - Math.max(0, -swing) * 0.75],
  }
  drawShadow(context, place, ground + 2, size * 0.2, 0.4)
  const shake = Math.sin(beat * 2.4) * 0.05 * quiet
  const backX = place + Math.sin(pose.lean) * size * 0.27
  const backY = ground - size * 0.76
  for (let index = 0; index < 13; index += 1) {
    const u = index / 6 - 1
    context.save()
    context.translate(backX, backY)
    context.rotate(u * 1.95 + swing * 0.09 + shake * Math.cos(index * 1.7) + Math.sin(beat * 0.7 + u * 3) * 0.05)
    const reach = (index % 2 ? 0.0032 : 0.0038) * size
    ;(index % 2 ? accent : main)(context, 0, -65 * reach - size * 0.03, reach)
    context.restore()
  }
  const joints = drawActor(context, place, ground, size, pose, { skin, shirt: color, shorts: color, socks: skin, shoes: GOLD, hair: '#1c100c' })
  const [headX, headY] = joints.head
  // Saia curta de plumas acompanha o quadril.
  for (let index = 0; index < 7; index += 1) {
    const u = index / 3 - 1
    context.save()
    context.translate(joints.hip[0] + u * size * 0.05, joints.hip[1] - size * 0.01)
    context.rotate(Math.PI - u * 0.85 + swing * 0.2 + shake)
    ;(index % 2 ? main : accent)(context, 0, -65 * 0.0015 * size, 0.0015 * size)
    context.restore()
  }
  context.fillStyle = GOLD
  context.beginPath()
  context.ellipse(joints.hip[0], joints.hip[1] - size * 0.015, size * 0.078, size * 0.02, swing * 0.15, 0, TAU)
  context.fill()
  for (let index = 0; index < 5; index += 1) {
    const u = index / 2 - 1
    context.save()
    context.translate(headX, headY - size * 0.045)
    context.rotate(u * 0.75 + pose.lean + shake * 1.4)
    ;(index % 2 ? accent : main)(context, 0, -65 * 0.0019 * size, 0.0019 * size)
    context.restore()
  }
  context.strokeStyle = GOLD
  context.lineWidth = size * 0.022
  context.beginPath()
  context.arc(headX, headY - size * 0.005, size * 0.058, Math.PI * 1.08, Math.PI * 1.92)
  context.stroke()
  ;[joints.handL, joints.handR].forEach(([handX, handY]) => drawGlow(context, handX, handY, size * 0.07, '#fff0a8', 0.7))
}

/** Porta-bandeira: a saia rodada e o pavilhão giram juntos. */
function drawFlagBearer(context: Context, x: number, ground: number, size: number, time: number) {
  const turn = time * 1.9
  const side = Math.cos(turn)
  drawShadow(context, x, ground + 2, size * 0.36, 0.42)
  const flagX = x + side * size * 0.17
  const drawPavilion = () => {
    const reach = Math.sin(turn + 0.7) * size * 0.56
    const top = ground - size * 1.42
    context.strokeStyle = '#ffe9a8'
    context.lineWidth = size * 0.02
    context.beginPath()
    context.moveTo(flagX, ground - size * 0.55)
    context.lineTo(flagX, top - size * 0.03)
    context.stroke()
    const edge = (offset: number) => {
      for (let step = 0; step <= 8; step += 1) {
        const u = offset ? 1 - step / 8 : step / 8
        context.lineTo(flagX + reach * u, top + offset * size * 0.36 + Math.sin(u * 5 - time * 6) * size * 0.022 * u + u * size * 0.03)
      }
    }
    context.fillStyle = reach > 0 ? '#ff3d8b' : '#d92573'
    context.beginPath()
    edge(0)
    edge(1)
    context.fill()
    context.fillStyle = GOLD
    context.beginPath()
    for (let point = 0; point < 10; point += 1) {
      const angle = (point / 10) * TAU - Math.PI / 2
      const radius = size * (point % 2 ? 0.05 : 0.115)
      context.lineTo(flagX + reach * 0.5 + Math.cos(angle) * radius * (reach / (size * 0.56)), top + size * 0.195 + Math.sin(angle) * radius)
    }
    context.fill()
  }
  const behind = Math.sin(turn) < 0
  if (behind) drawPavilion()
  const pose: Pose = { lean: Math.sin(turn) * 0.05, hip: 0, armL: [1.35, 0.85], armR: [-1.5, -0.3], legL: [0.05, 0], legR: [-0.05, 0] }
  const joints = drawActor(context, x, ground, size, pose, { skin: '#6f4326', shirt: '#ffffff', shorts: '#ffffff', sleeve: 'long', hair: '#160c08' }, side >= 0 ? 1 : -1)
  // Gomos da saia deslizam na horizontal para dar a volta completa.
  const waist = joints.hip[1] - size * 0.03
  const panels = 14
  const rim = size * 0.4 * (1 + Math.sin(time * 3) * 0.03)
  for (let panel = 0; panel < panels; panel += 1) {
    const from = (panel / panels) * TAU + turn
    const to = ((panel + 1) / panels) * TAU + turn
    if (Math.sin((from + to) / 2) < -0.12) continue
    context.fillStyle = shade(panel % 2 ? '#ffffff' : PALETTE[(panel / 2) % 6], -0.2 * Math.abs(Math.cos((from + to) / 2)))
    context.beginPath()
    context.moveTo(joints.hip[0] + Math.cos(from) * size * 0.06, waist)
    context.quadraticCurveTo(x + Math.cos(from) * rim * 0.75, waist + size * 0.13, x + Math.cos(from) * rim, ground - size * 0.09 + Math.sin(from) * size * 0.055)
    context.quadraticCurveTo(x + Math.cos((from + to) / 2) * rim * 1.05, ground - size * 0.02 + Math.sin(from) * size * 0.055, x + Math.cos(to) * rim, ground - size * 0.09 + Math.sin(to) * size * 0.055)
    context.quadraticCurveTo(x + Math.cos(to) * rim * 0.75, waist + size * 0.13, joints.hip[0] + Math.cos(to) * size * 0.06, waist)
    context.fill()
  }
  const [headX, headY] = joints.head
  context.fillStyle = GOLD
  context.beginPath()
  for (let point = 0; point <= 6; point += 1) context.lineTo(headX + (point / 6 - 0.5) * size * 0.13, headY - size * (point % 2 ? 0.13 : 0.075))
  context.lineTo(headX + size * 0.06, headY - size * 0.035)
  context.lineTo(headX - size * 0.06, headY - size * 0.035)
  context.fill()
  if (!behind) drawPavilion()
}

/** Sombrinha de frevo em 3D simples: oito gomos girando em volta da ponta. */
function drawParasol(context: Context, x: number, y: number, radius: number, turn: number, lean: number, handle = false) {
  const flat = 0.3
  context.save()
  context.translate(x, y)
  context.rotate(lean)
  context.strokeStyle = '#f7e3b0'
  context.lineWidth = Math.max(2, radius * 0.04)
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(0, -radius * 0.6)
  context.lineTo(0, radius * (handle ? 0.75 : 0.5))
  context.stroke()
  ;[false, true].forEach((front) => {
    for (let slice = 0; slice < 8; slice += 1) {
      const from = (slice / 8) * TAU + turn
      const to = ((slice + 1) / 8) * TAU + turn
      const middle = (from + to) / 2
      if (Math.sin(middle) > 0 !== front) continue
      context.fillStyle = shade(FREVO[slice % 4], front ? 0.1 * Math.cos(middle + 2) : -0.38)
      context.beginPath()
      context.moveTo(0, -radius * 0.55)
      context.quadraticCurveTo(Math.cos(from) * radius * 0.72, -radius * 0.46 + Math.sin(from) * radius * flat * 0.5, Math.cos(from) * radius, Math.sin(from) * radius * flat)
      context.quadraticCurveTo(Math.cos(middle) * radius * 0.92, Math.sin(middle) * radius * flat * 0.9 - radius * 0.07, Math.cos(to) * radius, Math.sin(to) * radius * flat)
      context.quadraticCurveTo(Math.cos(to) * radius * 0.72, -radius * 0.46 + Math.sin(to) * radius * flat * 0.5, 0, -radius * 0.55)
      context.fill()
    }
  })
  for (let tassel = 0; tassel < 8; tassel += 1) {
    const angle = (tassel / 8) * TAU + turn
    context.fillStyle = GOLD
    context.beginPath()
    context.arc(Math.cos(angle) * radius, Math.sin(angle) * radius * flat + radius * 0.03, radius * 0.045, 0, TAU)
    context.fill()
  }
  context.restore()
}

/** Serpentina enrolada em espiral, caindo. */
function drawCoil(context: Context, x: number, y: number, coil: { phase: number; color: string }, time: number, scale: number) {
  context.strokeStyle = coil.color
  context.lineWidth = 5 * scale
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  for (let step = 0; step <= 44; step += 1) {
    const u = step / 44
    const angle = u * 26 + coil.phase + time * 1.6
    const radius = lerp(16, 7, smoothstep(u)) * scale
    context.lineTo(x + Math.cos(angle) * radius + Math.sin(u * 3 + time + coil.phase) * 16 * scale, y + u * 165 * scale + Math.sin(angle) * radius * 0.42)
  }
  context.stroke()
}
