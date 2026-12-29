import {
  blendPose,
  createClouds,
  createFalling,
  createFireworks,
  createFlag,
  createLayer,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  runPose,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createBeam, drawActor, drawPonytail, drawShadow, festiveScale, paintStripes } from './festive-figures'
import { TAU, clamp, lerp, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const HORIZON = 0.56
const SHORE = 0.79
const WEAVE = ['#d7263d', '#ffb02e', '#1fa39a', '#fff3e2', '#7b2d8b']
const SUN = { x: 0.24, y: 0.485 }

/** Jogos em Lima: falésia ao pôr do sol, parapentes, corrida, ciclismo, surfe, fita e uma lhama na torcida. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const clouds = createClouds(random, '#f58a72', 5, 'rgba(110,30,90,0.32)')
    const backdrop = createLayer(paintBackdrop, 30)
    const coast = createLayer(paintCoast, 30)
    const promenade = createLayer(paintPromenade)
    const beam = createBeam('rgba(255,236,180,0.55)')
    const fireworks = createFireworks(random, ['#ffb02e', '#ff5470', '#ffffff', '#5fd6cf'])
    const peru = createFlag(150, 100, (context) => paintStripes(context, 150, 100, [['#d91023', 1], ['#ffffff', 1], ['#d91023', 1]], true))
    const petals = createFalling({
      random,
      count: 60,
      flip: true,
      speed: [0.03, 0.09],
      wind: 0.025,
      draw(context, index) {
        context.fillStyle = ['#ffb02e', '#ff5470', '#ffe3b0', '#5fd6cf'][index % 4]
        context.beginPath()
        context.moveTo(-6, 0)
        context.lineTo(0, -4)
        context.lineTo(6, 0)
        context.lineTo(0, 4)
        context.fill()
      },
    })
    const gliders = [
      { x: 0.24, y: 0.21, size: 1.15, colors: ['#ff5470', '#fff3e2'], phase: 0.4 },
      { x: 0.55, y: 0.14, size: 0.85, colors: ['#ffb02e', '#1fa39a'], phase: 2.7 },
      { x: 0.8, y: 0.25, size: 1.3, colors: ['#4cc3ff', '#ffd76a'], phase: 4.6 },
    ]
    const runners: Array<{ start: number; speed: number; row: number; style: FigureStyle & { hair: string }; long: boolean }> = [
      { start: 0.3, speed: 0.118, row: 0.952, style: { skin: '#6f4326', shirt: '#ffb02e', shorts: '#7b2d8b', hair: '#1a100c', number: '27' }, long: true },
      { start: 0.12, speed: 0.118, row: 0.925, style: { skin: '#d9a273', shirt: '#4cc3ff', shorts: '#ffffff', hair: '#3a2417', number: '14', numberColor: '#1c3b6b' }, long: false },
    ]

    let time = 0
    let party = 0
    let spit = 0
    let condor = -5
    let rocketIn = 1
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.36 * delta)
        spit = Math.max(0, spit - delta)
        condor += delta
        if (condor > 16) {
          condor = 0
          emitAudioEvent?.({ cue: 'ocean-accent', x: 0.25, intensity: 0.3 })
        }
        rocketIn -= delta
        if (rocketIn <= 0 && current && party > 0.14) {
          rocketIn = 0.32
          fireworks.launch((0.06 + random() * 0.88) * current.width, current.height * 0.6, current.height * (0.08 + random() * 0.2), 140 + random() * 90)
        }
        fireworks.update(delta)
        petals.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') petals.gust()
        if (moment === 'wrong') spit = 2.2
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.8
          rocketIn = 0
          petals.gust()
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.12, intensity: 0.35 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = festiveScale(viewport)
        const joy = clamp(party)
        const sway = Math.sin(time * 0.1) * 8
        const sunX = width * SUN.x
        const sunY = height * SUN.y

        backdrop.draw(context, viewport, sway * 0.5)
        drawSun(context, sunX, sunY, Math.min(92 * scale, width * 0.17), Math.max(width, height) * 0.85, time)
        clouds.draw(context, viewport, time, height * 0.06, height * 0.36, 0.75, scale)
        fireworks.draw(context)
        drawSea(context, viewport, time, sunX)
        coast.draw(context, viewport, sway)
        drawLighthouseBeam(context, viewport, sway, time, beam)
        // A onda entra pela esquerda e se desfaz perto da falésia.
        const ride = wrap(time * 0.052 + 0.42)
        context.save()
        context.globalAlpha = clamp((1 - ride) * 9)
        drawSurfer(context, lerp(-0.1 * width - 200 * scale, width * 0.62, ride), height * 0.715, 128 * scale, time, joy)
        context.restore()
        const lane = wrap(0.6 + time * 0.022)
        context.save()
        context.globalAlpha = clamp((1 - lane) * 9)
        drawSwimmer(context, lerp(-120 * scale, width * 0.84, lane), height * 0.757, 104 * scale, time)
        context.restore()
        if (condor > 0 && condor < 11) drawCondor(context, width * (condor * 0.125 - 0.15), height * (0.34 - Math.sin(condor * 0.35) * 0.14), scale * 1.15, time)
        gliders.forEach((glider) => {
          const drift = time * 0.19 + glider.phase
          drawGlider(
            context,
            width * (glider.x + Math.sin(drift) * 0.15),
            height * (glider.y + Math.sin(drift * 2) * 0.035) - joy * 16 * scale,
            glider.size * scale, glider.colors, Math.cos(drift), time + glider.phase,
          )
        })

        promenade.draw(context, viewport)
        ;(width > height ? [0.3, 0.68] : [0.36]).forEach((place, index) => {
          context.save()
          context.translate(place * width, height * 0.86)
          context.rotate(Math.sin(time * 1.1 + index) * 0.03)
          context.fillStyle = '#f0dcc0'
          context.fillRect(-3 * scale, -372 * scale, 6 * scale, 372 * scale)
          peru(context, 3 * scale, -368 * scale, scale * 1.05, time + index * 1.6, 1.05 + joy * 0.3)
          context.restore()
        })
        drawCauldron(context, width * 0.115, height * 0.9, scale * 1.2, time, joy)

        // Ciclista na faixa do fundo, corredores na da frente.
        const lap = wrap(time * 0.165 + 0.52, 1.7) - 0.25
        drawCyclist(context, lap * width, height * 0.882, 190 * scale, lap * width, { skin: '#c98f62', shirt: '#ff5470', shorts: '#2b1a47', socks: '#ffffff', hair: '#ffd76a' }, time)
        const second = lap - 0.19
        drawCyclist(context, second * width, height * 0.888, 190 * scale, second * width, { skin: '#8a5836', shirt: '#1fa39a', shorts: '#2b1a47', socks: '#ffffff', hair: '#ffffff' }, time + 1)

        drawGymnast(context, width * 0.5, height * 0.93, 206 * scale, time, joy)
        drawLlama(context, width * (width > height ? 0.885 : 0.82), height * 0.955, scale * (width > height ? 1.25 : 1.1), time, joy, spit)
        runners.forEach((runner) => {
          const x = (wrap(runner.start + time * runner.speed, 1.5) - 0.2) * width
          const size = 206 * scale
          const phase = (x / (size * 1.25)) * TAU
          let pose = runPose(phase)
          if (joy > 0.05) pose = blendPose(pose, { ...pose, armL: [2.6, 0.3], armR: [-2.6, -0.3] }, joy * 1.5)
          drawShadow(context, x, height * runner.row + 2, size * 0.2, 0.35)
          const joints = drawActor(context, x, height * runner.row, size, pose, runner.style, 1, Math.abs(Math.cos(phase)) * size * 0.035)
          if (runner.long) drawPonytail(context, joints.head, size, 1, Math.sin(phase * 2), 0.9, runner.style.hair)
        })
        petals.draw(context, viewport)
      },
    }
  },
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.6, [[0, '#23104a'], [0.34, '#6d2563'], [0.62, '#c9476a'], [0.84, '#ff8a52'], [1, '#ffd07a']])
  for (let star = 0; star < 60; star += 1) {
    const u = Math.abs((Math.sin(star * 12.99) * 43758.5) % 1)
    const v = Math.abs((Math.sin(star * 39.42) * 24634.6) % 1)
    context.fillStyle = `rgba(255,235,220,${(1 - v) * 0.7})`
    context.fillRect(u * width, v * height * 0.22, 1.8, 1.8)
  }
  // Andes: face da esquerda acesa pelo sol, neve rosada nos picos.
  const range = (peaks: Array<[number, number, number]>, light: string, dark: string, snow: string) => {
    peaks.forEach(([place, tall, half]) => {
      const base = height * (HORIZON + 0.02)
      const x = place * width
      const top = base - tall * height
      const reach = half * Math.max(width, height * 0.75)
      const face = (points: Array<[number, number]>, color: string) => {
        context.fillStyle = color
        context.beginPath()
        points.forEach(([px, py]) => context.lineTo(x + px * reach, top + py * (base - top)))
        context.fill()
      }
      face([[0, 0], [-0.12, 0.13], [-0.28, 0.24], [-0.46, 0.5], [-0.72, 0.7], [-1, 1], [0.1, 1], [0.04, 0.4]], light)
      face([[0, 0], [0.16, 0.18], [0.3, 0.27], [0.52, 0.55], [0.74, 0.7], [1, 1], [0.08, 1], [-0.05, 0.66], [0.05, 0.38], [-0.03, 0.2]], dark)
      face([[0, 0], [-0.12, 0.13], [-0.25, 0.22], [-0.17, 0.3], [-0.11, 0.24], [-0.05, 0.36], [0, 0.26], [-0.03, 0.2]], snow)
      face([[0, 0], [0.16, 0.18], [0.27, 0.25], [0.2, 0.33], [0.13, 0.27], [0.06, 0.36], [0, 0.26], [-0.03, 0.2]], shade(snow, -0.24))
    })
  }
  range([[0.52, 0.2, 0.15], [0.68, 0.29, 0.19], [0.98, 0.33, 0.2]], '#b9507a', '#7d3372', '#ffd9c9')
  range([[0.6, 0.15, 0.13], [0.83, 0.25, 0.2]], '#93406f', '#5b2763', '#ffc4b4')
}

function drawSun(context: Context, x: number, y: number, radius: number, reach: number, time: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, reach)
  gradient.addColorStop(0, 'rgba(255,214,130,0.34)')
  gradient.addColorStop(1, 'rgba(255,150,90,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 14; ray += 1) {
    const angle = (ray / 14) * TAU + time * 0.022
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
    context.lineTo(x + Math.cos(angle + 0.2) * reach, y + Math.sin(angle + 0.2) * reach)
  }
  context.fill()
  drawGlow(context, x, y, radius * 3.4, '#ff9b52', 0.75)
  context.fillStyle = '#ffe39a'
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
}

function drawSea(context: Context, { width, height }: LivingSceneViewport, time: number, sunX: number) {
  const top = height * HORIZON
  const bottom = height * SHORE + 4
  fillGradient(context, 0, top, width, bottom - top, [[0, '#ff9d62'], [0.16, '#c9507a'], [0.55, '#5d2f7d'], [1, '#2b2463']])
  // Reflexo do sol quebrado em faixas.
  for (let row = 0; row < 15; row += 1) {
    const depth = row / 15
    const y = top + 3 + (bottom - top) * depth ** 1.25
    const half = (44 + depth * 95) * (height / 760) * (0.75 + Math.sin(time * 1.7 + row * 1.9) * 0.25)
    context.fillStyle = `rgba(255,214,130,${0.75 - depth * 0.5})`
    context.beginPath()
    context.ellipse(sunX + Math.sin(time * 1.1 + row * 2.4) * 9, y, half, 2 + depth * 3.2, 0, 0, TAU)
    context.fill()
  }
  drawWaterGlints(context, 0, top + 6, width, bottom, time, '#ffd2b0', 0.8)
  for (let wave = 0; wave < 4; wave += 1) {
    const life = wrap(time * 0.085 + wave / 4)
    const y = lerp(top + (bottom - top) * 0.22, bottom, life ** 1.3)
    const thick = (2 + life * 11) * (height / 760)
    context.fillStyle = `rgba(255,232,220,${Math.sin(life * Math.PI) * 0.75})`
    context.beginPath()
    const crest = (x: number) => y + Math.sin(x * 0.009 + wave * 2.3) * 7 + Math.sin(x * 0.027 + time * 0.9) * 3
    for (let x = 0; x <= width + 16; x += 16) context.lineTo(x, crest(x))
    for (let x = width + 16; x >= 0; x -= 16) context.lineTo(x, crest(x) - thick * clamp(Math.sin(x * 0.006 + wave * 1.7 + time * 0.12) + 0.35))
    context.fill()
  }
}

const cliffTop = (u: number) => 0.6 - clamp((u - 0.5) / 0.16) * 0.12 - clamp((u - 0.66) / 0.34) * 0.1 + Math.sin(u * 40) * 0.004

function paintCoast(context: Context, { width, height }: LivingSceneViewport) {
  const unit = Math.max(0.65, height / 760)
  const left = width * 0.47
  const foot = (x: number) => height * lerp(0.625, 0.775, clamp((x - left) / (width - left)) ** 0.8)
  const top = (x: number) => Math.min(foot(x), height * cliffTop(x / width))
  // Cidade no alto da falésia.
  for (let x = width * 0.6, index = 0; x < width + 30; index += 1) {
    const wide = (24 + ((index * 17) % 20)) * unit
    const tall = (34 + ((index * 41) % 66)) * unit
    const base = top(x) + 12
    context.fillStyle = ['#59295f', '#6e3268', '#4a2258'][index % 3]
    context.fillRect(x, base - tall, wide, tall)
    for (let row = 0; row < tall / (11 * unit) - 1; row += 1) {
      for (let column = 0; column < 3; column += 1) {
        if ((row * 5 + column * 3 + index) % 3 === 0) continue
        context.fillStyle = 'rgba(255,205,120,0.8)'
        context.fillRect(x + wide * (0.16 + column * 0.27), base - tall + (5 + row * 11) * unit, wide * 0.15, 5 * unit)
      }
    }
    x += wide + 5 * unit
  }
  context.save()
  context.beginPath()
  for (let x = left; x <= width + 40; x += 8) context.lineTo(x, top(x))
  for (let x = width + 40; x >= left; x -= 8) context.lineTo(x, foot(x))
  context.closePath()
  const rock = context.createLinearGradient(left, 0, width, 0)
  rock.addColorStop(0, '#e58a5c')
  rock.addColorStop(0.5, '#b95f5a')
  rock.addColorStop(1, '#84405a')
  context.fillStyle = rock
  context.fill()
  context.clip()
  for (let x = left, index = 0; x < width + 40; x += 15 * unit, index += 1) {
    const start = top(x)
    const end = foot(x)
    context.fillStyle = index % 2 ? 'rgba(60,20,60,0.2)' : 'rgba(255,200,140,0.16)'
    context.beginPath()
    context.moveTo(x, start)
    context.lineTo(x + 9 * unit, start)
    context.lineTo(x + (16 + (index % 4) * 6) * unit, end)
    context.lineTo(x - 5 * unit, end)
    context.fill()
  }
  context.fillStyle = '#4f7a45'
  for (let x = left + 20, index = 0; x < width + 40; x += 13 * unit, index += 1) {
    context.beginPath()
    context.ellipse(x, top(x) + 3, 13 * unit, (6 + (index % 3) * 6) * unit, 0, 0, TAU)
    context.fill()
  }
  context.restore()
  // Farol.
  const { x, y } = lighthouse({ width, height })
  const tall = 96 * unit
  for (let stripe = 0; stripe < 5; stripe += 1) {
    const upper = stripe / 5
    const lower = (stripe + 1) / 5
    const half = (share: number) => (7 + share * 6) * unit
    context.fillStyle = stripe % 2 ? '#2b1a47' : '#fff3e2'
    context.beginPath()
    context.moveTo(x - half(upper), y + 10 * unit + upper * tall)
    context.lineTo(x + half(upper), y + 10 * unit + upper * tall)
    context.lineTo(x + half(lower), y + 10 * unit + lower * tall)
    context.lineTo(x - half(lower), y + 10 * unit + lower * tall)
    context.fill()
  }
  context.fillStyle = '#ffe9a8'
  context.fillRect(x - 6 * unit, y - 7 * unit, 12 * unit, 15 * unit)
  context.fillStyle = '#d7263d'
  context.beginPath()
  context.moveTo(x - 10 * unit, y - 7 * unit)
  context.lineTo(x, y - 19 * unit)
  context.lineTo(x + 10 * unit, y - 7 * unit)
  context.fill()
  context.fillRect(x - 11 * unit, y + 7 * unit, 22 * unit, 4 * unit)
}

function lighthouse({ width, height }: { width: number; height: number }) {
  const unit = Math.max(0.65, height / 760)
  return { x: width * 0.635, y: height * cliffTop(0.635) - 92 * unit }
}

function drawLighthouseBeam(context: Context, viewport: LivingSceneViewport, sway: number, time: number, beam: ReturnType<typeof createBeam>) {
  const { x, y } = lighthouse(viewport)
  const turn = time * 0.55
  const previous = context.globalCompositeOperation
  context.globalCompositeOperation = 'lighter'
  ;[0, Math.PI].forEach((side) => {
    // O facho encurta quando aponta para nós, como numa volta completa.
    const reach = Math.cos(turn + side)
    context.save()
    context.translate(x + sway, y)
    context.rotate(-Math.PI / 2)
    context.scale(0.34, reach * viewport.width / 1300)
    beam(context, 0, 0, 1, 0, 0.75 * Math.abs(reach))
    context.restore()
  })
  context.globalCompositeOperation = previous
  drawGlow(context, x + sway, y, 60 * festiveScale(viewport), '#ffe9a8', 0.6 + Math.abs(Math.sin(turn)) * 0.4)
}

/** Tecido andino: losangos em degraus entre duas barras. */
function paintWeave(context: Context, width: number, top: number, tall: number, shift = 0) {
  context.fillStyle = WEAVE[0]
  context.fillRect(0, top, width, tall)
  const cell = tall / 11
  const step = cell * 13
  for (let x = -step + shift, index = 0; x < width + step; x += step, index += 1) {
    ;[[4, WEAVE[1 + (index % 2)]], [3, WEAVE[3]], [2, WEAVE[4]], [1, WEAVE[1]]].forEach(([size, color]) => {
      context.fillStyle = color as string
      const reach = size as number
      for (let row = -reach; row <= reach; row += 1) {
        const half = reach - Math.abs(row) + 0.5
        context.fillRect(x + (6.5 - half * 1.25) * cell, top + (5 + row) * cell, half * 2.5 * cell, cell + 0.5)
      }
    })
    context.fillStyle = WEAVE[3]
    context.fillRect(x - cell * 0.5, top + cell * 4.5, cell, cell * 2)
  }
  context.fillStyle = WEAVE[1]
  context.fillRect(0, top, width, cell)
  context.fillRect(0, top + tall - cell, width, cell)
}

function paintPromenade(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * SHORE
  fillGradient(context, 0, top, width, height - top, [[0, '#d96a4a'], [0.35, '#c2503f'], [1, '#8d3040']])
  paintWeave(context, width, top - height * 0.012, height * 0.052)
  context.fillStyle = 'rgba(255,240,220,0.75)'
  ;[0.868, 0.9, 0.936].forEach((line, index) => context.fillRect(0, height * line, width, 2 + index * 0.8))
  const weave = height * 0.042
  paintWeave(context, width, height - weave, weave)
}

function drawGlider(context: Context, x: number, y: number, scale: number, colors: string[], heading: number, time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(heading * 0.12 + Math.sin(time * 0.9) * 0.05)
  context.scale(scale, scale)
  const cells = 11
  const edge = (u: number, drop: number) => {
    const angle = (u - 0.5) * 2
    return [angle * 92, -Math.cos(angle * 1.25) * 44 + 14 + drop * (1 - Math.abs(angle) * 0.45)] as const
  }
  context.strokeStyle = 'rgba(255,240,225,0.6)'
  context.lineWidth = 1
  context.beginPath()
  for (let line = 0; line <= 6; line += 1) {
    const [lineX, lineY] = edge(line / 6, 20)
    context.moveTo(lineX, lineY)
    context.lineTo(line < 3 ? -5 : 5, 84)
  }
  context.stroke()
  for (let cell = 0; cell < cells; cell += 1) {
    const [leftX, leftY] = edge(cell / cells, 0)
    const [rightX, rightY] = edge((cell + 1) / cells, 0)
    const [leftX2, leftY2] = edge(cell / cells, 25)
    const [rightX2, rightY2] = edge((cell + 1) / cells, 25)
    context.fillStyle = shade(colors[cell % 2], -0.16 + (1 - cell / cells) * 0.2)
    context.beginPath()
    context.moveTo(leftX, leftY)
    context.quadraticCurveTo((leftX + rightX) / 2, (leftY + rightY) / 2 - 5, rightX, rightY)
    context.lineTo(rightX2, rightY2)
    context.quadraticCurveTo((leftX2 + rightX2) / 2, (leftY2 + rightY2) / 2 - 4 + Math.sin(time * 5 + cell) * 1.5, leftX2, leftY2)
    context.fill()
  }
  const facing = heading >= 0 ? 1 : -1
  const swing = Math.sin(time * 1.1) * 0.15
  drawFigure(context, 0, 128, 66, { lean: -0.22, hip: 0, armL: [2.7, 0.2], armR: [2.9, 0.1], legL: [1.25 + swing, -0.5], legR: [1.05 + swing, -0.4] }, { skin: '#c98f62', shirt: colors[0], shorts: '#2b1a47', socks: '#2b1a47', hair: colors[1], sleeve: 'long' }, facing)
  context.restore()
}

function drawCondor(context: Context, x: number, y: number, scale: number, time: number) {
  const flap = Math.sin(time * 2.1) * clamp(Math.sin(time * 0.5) + 0.45)
  context.save()
  context.translate(x, y)
  context.rotate(-0.06 + Math.sin(time * 0.6) * 0.05)
  context.scale(scale, scale)
  const wing = (side: number, tone: string) => {
    const tip = -30 - flap * 34
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(16, -3)
    context.quadraticCurveTo(side * 34 + 8, -26 - flap * 16, side * 92, tip)
    for (let finger = 0; finger < 5; finger += 1) {
      context.lineTo(side * (114 - finger * 9), tip - 9 + finger * 8)
      context.lineTo(side * (92 - finger * 8), tip + 6 + finger * 5)
    }
    context.quadraticCurveTo(side * 30, 6, -14, 9)
    context.fill()
    context.fillStyle = 'rgba(255,243,226,0.85)'
    context.beginPath()
    context.moveTo(side * 24, -9 - flap * 9)
    context.lineTo(side * 74, tip * 0.75)
    context.lineTo(side * 58, tip * 0.4 + 6)
    context.lineTo(side * 20, 2)
    context.fill()
  }
  wing(-1, '#241036')
  context.fillStyle = '#1a0b29'
  context.beginPath()
  context.ellipse(0, 2, 28, 9, 0, 0, TAU)
  context.moveTo(-20, -4)
  context.lineTo(-48, -5)
  context.lineTo(-46, 11)
  context.lineTo(-18, 8)
  context.fill()
  wing(1, '#311848')
  context.fillStyle = '#fff3e2'
  context.beginPath()
  context.ellipse(25, 0, 7, 7.5, 0.3, 0, TAU)
  context.fill()
  context.fillStyle = '#d9705c'
  context.beginPath()
  context.arc(33, 1, 5.5, 0, TAU)
  context.fill()
  context.fillStyle = '#ffe3b0'
  context.beginPath()
  context.moveTo(36, -2)
  context.quadraticCurveTo(46, 0, 44, 7)
  context.lineTo(36, 4)
  context.fill()
  context.restore()
}

/** Onda com a crista enrolada e a surfista equilibrando. */
function drawSurfer(context: Context, x: number, y: number, size: number, time: number, joy: number) {
  const rise = Math.sin(time * 1.3) * size * 0.05
  context.save()
  context.translate(x, y + rise)
  const wall = context.createLinearGradient(0, -size * 0.5, 0, size * 0.32)
  wall.addColorStop(0, '#5fd6cf')
  wall.addColorStop(0.55, '#3a6fb0')
  wall.addColorStop(1, 'rgba(58,60,130,0)')
  context.fillStyle = wall
  context.beginPath()
  context.moveTo(-size * 2.1, size * 0.3)
  context.bezierCurveTo(-size * 1.4, size * 0.1, -size * 1.1, -size * 0.52, -size * 0.42, -size * 0.5)
  context.bezierCurveTo(-size * 0.12, -size * 0.48, -size * 0.1, -size * 0.2, -size * 0.3, -size * 0.17)
  context.bezierCurveTo(-size * 0.16, size * 0.12, size * 0.6, size * 0.12, size * 1.5, size * 0.3)
  context.fill()
  context.fillStyle = '#fff3ea'
  for (let puff = 0; puff < 15; puff += 1) {
    const u = puff / 14
    const wobble = Math.sin(time * 5 + puff * 1.7) * size * 0.02
    context.beginPath()
    context.arc(lerp(-1.02, -0.2, u) * size, (-0.28 - Math.sin(u * 2.7) * 0.24) * size + wobble, (0.045 + Math.sin(u * Math.PI) * 0.055) * size, 0, TAU)
    context.fill()
  }
  const tilt = Math.sin(time * 1.3 + 0.8) * 0.09 - 0.04
  context.translate(size * 0.26, size * 0.03)
  context.rotate(tilt)
  context.fillStyle = 'rgba(255,243,234,0.85)'
  for (let drop = 0; drop < 9; drop += 1) {
    const age = wrap(time * 1.5 + drop / 9)
    context.beginPath()
    context.arc(-size * (0.4 + age * 0.55), -Math.sin(age * Math.PI) * size * (0.1 + (drop % 3) * 0.07), size * 0.026 * (1 - age * 0.6), 0, TAU)
    context.fill()
  }
  context.fillStyle = '#ffd76a'
  context.beginPath()
  context.moveTo(-size * 0.44, -size * 0.02)
  context.quadraticCurveTo(size * 0.2, size * 0.07, size * 0.54, -size * 0.06)
  context.quadraticCurveTo(size * 0.1, -size * 0.04, -size * 0.44, -size * 0.02)
  context.fill()
  const balance = Math.sin(time * 2.1)
  const pose: Pose = {
    lean: 0.3 + balance * 0.08, hip: 0,
    armL: [1.65 + balance * 0.25 + joy, 0.15], armR: [-1.5 + balance * 0.25 - joy, -0.2],
    legL: [0.85, -0.95], legR: [-0.25, -0.75],
  }
  const joints = drawActor(context, 0, 0, size, pose, { skin: '#c98f62', shirt: '#ff5470', shorts: '#ff5470', socks: '#c98f62', shoes: '#c98f62', hair: '#2a1712' })
  drawPonytail(context, joints.head, size, 1, balance, 0.8, '#2a1712')
  context.restore()
}

/** Nado crawl: um braço sai enquanto o outro entra. */
function drawSwimmer(context: Context, x: number, y: number, size: number, time: number) {
  const stroke = time * 3.4
  context.save()
  context.translate(x, y + Math.sin(stroke) * size * 0.015)
  context.beginPath()
  context.rect(-size * 1.2, -size, size * 2.4, size)
  context.clip()
  context.lineCap = 'round'
  context.strokeStyle = '#d9a273'
  context.fillStyle = '#d9a273'
  context.lineWidth = size * 0.085
  ;[0, Math.PI].forEach((offset) => {
    const angle = stroke + offset
    const reach = size * 0.42
    const handX = size * 0.02 + Math.cos(angle) * reach
    const handY = -Math.sin(angle) * reach * 0.8
    if (handY > size * 0.02) return
    context.beginPath()
    context.moveTo(size * 0.02, -size * 0.02)
    context.quadraticCurveTo(size * 0.02 + Math.cos(angle) * reach * 0.35, handY * 1.15 - size * 0.05, handX, handY)
    context.stroke()
  })
  context.beginPath()
  context.ellipse(-size * 0.22, size * 0.02, size * 0.34, size * 0.08, -0.04, 0, TAU)
  context.fill()
  context.beginPath()
  context.arc(size * 0.2, -size * 0.05, size * 0.1, 0, TAU)
  context.fill()
  context.fillStyle = '#ffb02e'
  context.beginPath()
  context.arc(size * 0.19, -size * 0.06, size * 0.108, Math.PI * 0.85, TAU * 0.98)
  context.fill()
  context.fillStyle = 'rgba(255,240,230,0.9)'
  for (let drop = 0; drop < 9; drop += 1) {
    const age = wrap(time * 1.9 + drop / 9)
    context.beginPath()
    context.arc(-size * (0.52 + age * 0.3) + (drop % 3) * size * 0.05, -Math.sin(age * Math.PI) * size * (0.1 + (drop % 4) * 0.05), size * 0.03, 0, TAU)
    context.fill()
  }
  context.restore()
  context.strokeStyle = 'rgba(255,240,230,0.8)'
  context.lineWidth = size * 0.03
  context.beginPath()
  context.moveTo(x - size * 0.75, y + size * 0.03)
  context.quadraticCurveTo(x, y - size * 0.01, x + size * 0.42, y + size * 0.03)
  context.stroke()
}

/** Pira dos jogos: a chama cresce quando alguém acerta. */
function drawCauldron(context: Context, x: number, ground: number, scale: number, time: number, joy: number) {
  const tall = 1 + joy * 0.75
  context.save()
  context.translate(x, ground)
  context.scale(scale, scale)
  drawShadow(context, 0, 2, 58, 0.4)
  context.fillStyle = '#e8b56a'
  context.beginPath()
  context.moveTo(-34, 0)
  context.lineTo(-13, -112)
  context.lineTo(13, -112)
  context.lineTo(34, 0)
  context.fill()
  context.fillStyle = 'rgba(80,30,50,0.3)'
  context.beginPath()
  context.moveTo(6, -112)
  context.lineTo(13, -112)
  context.lineTo(34, 0)
  context.lineTo(14, 0)
  context.fill()
  WEAVE.slice(0, 3).forEach((color, band) => {
    context.fillStyle = color
    const half = 29 - band * 5
    context.fillRect(-half, -30 - band * 25, half * 2, 9)
  })
  drawGlow(context, 0, -175, 190 + joy * 130 + Math.sin(time * 7) * 6, '#ff8a3d', 0.75)
  const flame = (half: number, height: number, color: string, phase: number) => {
    const lick = (speed: number, reach: number) => Math.sin(time * speed + phase) * reach
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-half, -128)
    context.bezierCurveTo(-half * 1.35, -128 - height * 0.42, -half * 0.2 + lick(5.3, 9), -128 - height * 0.5, lick(4.1, 15), -128 - height)
    context.bezierCurveTo(half * 0.35 + lick(6.1, 7), -128 - height * 0.62, half * 1.4, -128 - height * 0.4, half, -128)
    context.fill()
  }
  flame(44, 118 * tall, '#ff5a36', 0)
  flame(32, 90 * tall, '#ff9b2f', 1.4)
  flame(20, 60 * tall, '#ffe28a', 2.6)
  context.fillStyle = '#f6cf8a'
  context.beginPath()
  context.moveTo(-54, -136)
  context.quadraticCurveTo(-42, -102, 0, -102)
  context.quadraticCurveTo(42, -102, 54, -136)
  context.closePath()
  context.fill()
  context.fillStyle = '#b9743c'
  context.fillRect(-56, -140, 112, 7)
  for (let spark = 0; spark < 10; spark += 1) {
    const age = wrap(time * 0.6 + spark / 10)
    context.fillStyle = withAlpha('#ffd76a', (1 - age) * 0.95)
    context.beginPath()
    context.arc(Math.sin(spark * 2.4 + age * 5) * (14 + age * 30), -170 - age * 170 * tall, 3.4 * (1 - age * 0.6), 0, TAU)
    context.fill()
  }
  context.restore()
}

function drawCyclist(context: Context, x: number, ground: number, size: number, travel: number, style: FigureStyle & { hair: string }, time: number) {
  const wheel = size * 0.185
  const roll = travel / wheel
  const crank = roll * 0.42
  const rear = x - size * 0.27
  const front = x + size * 0.31
  const axle = ground - wheel
  const pedal = [x - size * 0.02, axle + size * 0.01] as const
  const hipX = x - size * 0.13
  const hipY = ground - size * 0.56 + Math.sin(crank * 2) * size * 0.006
  drawShadow(context, x, ground + 2, size * 0.42, 0.35)

  /** Dobra dois segmentos iguais até o alvo; `bend` escolhe o lado do joelho ou cotovelo. */
  const bendTo = (dx: number, dy: number, length: number, bend: number): [number, number] => {
    const inner = Math.acos(clamp(Math.hypot(dx, dy) / (2 * length)))
    return [Math.atan2(dx, dy) + bend * inner, -2 * bend * inner]
  }
  const legTo = (turn: number) => bendTo(pedal[0] + Math.cos(turn) * size * 0.075 - hipX - size * 0.02, pedal[1] + Math.sin(turn) * size * 0.075 - hipY - size * 0.03, size * 0.24, 1)
  const lean = 0.8 + Math.sin(time * 1.4) * 0.03
  const bar = [front - size * 0.045, axle - size * 0.26] as const
  const arm = bendTo(bar[0] - (hipX + Math.sin(lean) * size * 0.3), bar[1] - (hipY - Math.cos(lean) * size * 0.3 + size * 0.03), size * 0.15, -1)

  ;[rear, front].forEach((center) => {
    context.strokeStyle = '#1d1230'
    context.lineWidth = size * 0.026
    context.beginPath()
    context.arc(center, axle, wheel, 0, TAU)
    context.stroke()
    context.strokeStyle = 'rgba(255,240,220,0.75)'
    context.lineWidth = size * 0.007
    context.beginPath()
    for (let spoke = 0; spoke < 8; spoke += 1) {
      const angle = roll + (spoke / 8) * TAU
      context.moveTo(center, axle)
      context.lineTo(center + Math.cos(angle) * wheel, axle + Math.sin(angle) * wheel)
    }
    context.stroke()
  })
  const tubes = () => {
    context.strokeStyle = '#ffd76a'
    context.lineWidth = size * 0.028
    context.lineJoin = 'round'
    context.lineCap = 'round'
    const seat = [hipX - size * 0.005, hipY + size * 0.07] as const
    const head = [front - size * 0.07, axle - size * 0.22] as const
    context.beginPath()
    context.moveTo(rear, axle)
    context.lineTo(...pedal)
    context.lineTo(...head)
    context.lineTo(seat[0] + size * 0.02, seat[1] + size * 0.05)
    context.lineTo(rear, axle)
    context.moveTo(...pedal)
    context.lineTo(...seat)
    context.moveTo(front, axle)
    context.lineTo(...head)
    context.lineTo(...bar)
    context.stroke()
    context.strokeStyle = '#1d1230'
    context.lineWidth = size * 0.034
    context.beginPath()
    context.moveTo(seat[0] - size * 0.05, seat[1])
    context.lineTo(seat[0] + size * 0.05, seat[1])
    context.stroke()
    context.lineWidth = size * 0.018
    context.beginPath()
    context.moveTo(pedal[0] - Math.cos(crank) * size * 0.075, pedal[1] - Math.sin(crank) * size * 0.075)
    context.lineTo(pedal[0] + Math.cos(crank) * size * 0.075, pedal[1] + Math.sin(crank) * size * 0.075)
    context.stroke()
  }
  tubes()
  drawFigure(context, hipX, hipY + size * 0.5, size, { lean, hip: 0, armL: arm, armR: [arm[0] + 0.06, arm[1]], legL: legTo(crank), legR: legTo(crank + Math.PI) }, style)
  // Capacete.
  const headX = hipX + Math.sin(lean) * size * 0.41
  const headY = hipY - Math.cos(lean) * size * 0.41
  context.save()
  context.translate(headX, headY)
  context.rotate(lean * 0.45)
  context.fillStyle = style.hair
  context.beginPath()
  context.moveTo(size * 0.075, -size * 0.01)
  context.quadraticCurveTo(size * 0.05, -size * 0.1, -size * 0.03, -size * 0.085)
  context.quadraticCurveTo(-size * 0.11, -size * 0.06, -size * 0.12, size * 0.015)
  context.closePath()
  context.fill()
  context.fillStyle = 'rgba(40,20,60,0.4)'
  ;[-0.05, 0].forEach((vent) => context.fillRect(vent * size, -size * 0.062, size * 0.035, size * 0.014))
  context.restore()
}

/** Ginástica rítmica: a ponta da fita repete o caminho da mão, atrasada. */
function drawGymnast(context: Context, x: number, ground: number, size: number, time: number, joy: number) {
  const cycle = wrap(time, 7)
  const leap = Math.sin(clamp((cycle - 4.6) / 1.1) * Math.PI)
  const kneel = Math.sin(clamp(cycle / 2.2) * Math.PI)
  const glide = Math.sin((time / 7) * TAU)
  const place = x + glide * size * 0.45
  const lift = leap * size * 0.34 + Math.max(0, Math.sin(time * 7)) * size * 0.08 * joy
  const wand = (moment: number) => {
    const turn = moment * 3.5
    return [Math.sin(turn) * 0.42 + 0.32, -1.02 + Math.cos(turn) * 0.24 + Math.sin(turn * 0.5) * 0.12] as const
  }
  const [wandX, wandY] = wand(time)
  const reach = Math.atan2(wandX, wandY + 0.76)
  const base: Pose = { lean: 0.03 + glide * 0.05, hip: 0, armL: [reach, 0.12], armR: [-1.65 + glide * 0.4, -0.35], legL: [0.12, -0.08], legR: [-0.2, -0.1] }
  const arabesque: Pose = { ...base, lean: 0.34, legL: [0.02, 0], legR: [-1.55, -0.12] }
  const split: Pose = { ...base, lean: -0.05, legL: [1.45, -0.05], legR: [-1.4, -0.1] }
  const pose = blendPose(blendPose(base, arabesque, kneel * 1.3), split, leap * 1.5)
  drawShadow(context, place, ground + 2, size * (0.22 - leap * 0.05), 0.35)
  const joints = drawActor(context, place, ground, size, { ...pose, armL: base.armL }, { skin: '#e0ae84', shirt: '#7b2d8b', shorts: '#7b2d8b', hair: '#2a1712', sleeve: 'long', shoes: '#ffe3b0' }, 1, lift)
  context.fillStyle = '#2a1712'
  context.beginPath()
  context.arc(joints.head[0] - size * 0.035, joints.head[1] - size * 0.075, size * 0.036, 0, TAU)
  context.fill()
  context.fillStyle = '#ff5470'
  context.beginPath()
  context.ellipse(joints.hip[0], joints.hip[1] + size * 0.01, size * 0.11, size * 0.045, Math.sin(time * 4) * 0.12, 0, TAU)
  context.fill()

  const [handX, handY] = joints.handL
  const originX = place + wandX * size
  const originY = ground - lift + wandY * size
  context.strokeStyle = '#fff3e2'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = size * 0.014
  context.beginPath()
  context.moveTo(handX, handY)
  context.lineTo(originX, originY)
  context.stroke()
  const points = 54
  const ribbon = (index: number) => {
    const lag = index / points
    const [pastX, pastY] = wand(time - lag * 2.4)
    const curl = Math.sin(time * 5 - lag * 17) * 0.055 * lag
    return [
      place + (pastX - lag * 1.05 - glide * 0.1 * lag) * size,
      ground - lift * (1 - lag) + (pastY + lag * lag * 0.5 + curl) * size,
    ] as const
  }
  ;([['#ffb02e', 0.05], ['#ff5470', 0.032]] as const).forEach(([color, thick]) => {
    context.strokeStyle = color
    context.lineWidth = size * thick
    context.beginPath()
    context.moveTo(originX, originY)
    for (let index = 1; index <= points; index += 1) context.lineTo(...ribbon(index))
    context.stroke()
  })
}

/** Lhama de manta andina: mastiga, olha em volta, pula com o acerto e cospe no erro. */
function drawLlama(context: Context, x: number, ground: number, scale: number, time: number, joy: number, spit: number) {
  const hop = Math.max(0, Math.sin(time * 8)) * 22 * joy
  const breathe = Math.sin(time * 1.8) * 1.6
  const look = Math.sin(time * 0.55) * 0.09 - Math.sin(clamp(spit / 2.2) * Math.PI) * 0.16
  const chew = Math.sin(time * 6) * 2.4
  const wool = '#fff0dc'
  const shadow = '#dcb9a6'
  context.save()
  context.translate(x, ground)
  drawShadow(context, 6 * scale, 2, 78 * scale, 0.4)
  context.translate(0, -hop * scale)
  context.scale(-scale, scale)
  context.lineCap = 'round'
  ;[[-46, shadow, 0.5], [34, shadow, 1.7], [-32, wool, 0], [46, wool, 2.4]].forEach(([leg, color, phase]) => {
    const kick = Math.sin(time * 8 + (phase as number)) * 7 * joy
    context.strokeStyle = color as string
    context.lineWidth = 15
    context.beginPath()
    context.moveTo(leg as number, -66)
    context.lineTo((leg as number) + kick, -10)
    context.stroke()
    context.strokeStyle = '#5b3a34'
    context.lineWidth = 13
    context.beginPath()
    context.moveTo((leg as number) + kick, -7)
    context.lineTo((leg as number) + kick + 4, -7)
    context.stroke()
  })
  context.fillStyle = wool
  // Rabo.
  context.beginPath()
  context.ellipse(-70, -104 + Math.sin(time * 5) * 3, 13, 18, 0.5 + Math.sin(time * 5) * 0.25, 0, TAU)
  context.fill()
  context.beginPath()
  context.ellipse(0, -88 + breathe, 66, 35, 0, 0, TAU)
  for (let curl = 0; curl < 9; curl += 1) {
    const angle = Math.PI * (0.05 + curl * 0.115)
    context.moveTo(Math.cos(angle) * 54 + 13, -82 + Math.sin(angle) * 27)
    context.arc(Math.cos(angle) * 54, -82 + Math.sin(angle) * 27, 13, 0, TAU)
  }
  context.fill()
  // Manta listrada com franjas.
  context.save()
  context.beginPath()
  context.moveTo(-40, -124 + breathe)
  context.quadraticCurveTo(0, -130 + breathe, 34, -123 + breathe)
  context.lineTo(38, -70)
  context.lineTo(-42, -70)
  context.closePath()
  context.clip()
  ;[0, 1, 2, 3, 4, 0, 1].forEach((color, band) => {
    context.fillStyle = WEAVE[color]
    context.fillRect(-46, -128 + band * 8.4, 90, 8.8)
  })
  context.fillStyle = '#fff3e2'
  for (let mark = 0; mark < 7; mark += 1) {
    context.beginPath()
    context.moveTo(-40 + mark * 12, -99)
    context.lineTo(-34 + mark * 12, -107)
    context.lineTo(-28 + mark * 12, -99)
    context.lineTo(-34 + mark * 12, -91)
    context.fill()
  }
  context.restore()
  context.lineWidth = 3
  for (let fringe = 0; fringe < 14; fringe += 1) {
    context.strokeStyle = WEAVE[fringe % 3]
    context.beginPath()
    context.moveTo(-40 + fringe * 5.9, -70)
    context.lineTo(-40 + fringe * 5.9 + Math.sin(time * 3 + fringe) * 2, -60)
    context.stroke()
  }
  // Pescoço e cabeça giram a partir do ombro.
  context.translate(48, -96)
  context.rotate(look)
  context.fillStyle = wool
  context.beginPath()
  context.moveTo(-20, 12)
  context.bezierCurveTo(-8, -30, -8, -70, -2, -106)
  context.lineTo(27, -104)
  context.bezierCurveTo(26, -60, 30, -24, 18, 18)
  context.fill()
  ;[-20, -48, -76].forEach((curl, index) => {
    context.beginPath()
    context.arc(-6 + index * 2, curl, 12, 0, TAU)
    context.fill()
  })
  context.strokeStyle = WEAVE[0]
  context.lineWidth = 7
  context.beginPath()
  context.moveTo(-8, -62)
  context.quadraticCurveTo(10, -54, 28, -62)
  context.stroke()
  ;[-2, 10, 22].forEach((tassel, index) => {
    context.fillStyle = WEAVE[1 + index]
    context.beginPath()
    context.arc(tassel + Math.sin(time * 3 + index) * 2, -50, 6, 0, TAU)
    context.fill()
  })
  ;[0, 13].forEach((ear, index) => {
    context.save()
    context.translate(2 + ear, -122)
    context.rotate(-0.12 + index * 0.2 + Math.sin(time * 1.3 + index) ** 9 * 0.35)
    context.fillStyle = index ? wool : shadow
    context.beginPath()
    context.moveTo(-6, 6)
    context.quadraticCurveTo(-10, -22, 3, -32)
    context.quadraticCurveTo(8, -14, 6, 6)
    context.fill()
    context.fillStyle = '#ff5470'
    context.beginPath()
    context.arc(-3, -2, 5, 0, TAU)
    context.fill()
    context.restore()
  })
  context.fillStyle = wool
  context.beginPath()
  context.ellipse(13, -110, 20, 18, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#f3d3bd'
  context.beginPath()
  context.ellipse(35, -101 + chew * 0.5, 14, 9 + chew * 0.35, 0.1, 0, TAU)
  context.fill()
  context.fillStyle = '#3a1f2b'
  context.beginPath()
  context.arc(44, -105, 2, 0, TAU)
  context.fill()
  context.strokeStyle = '#3a1f2b'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(47, -98 + chew * 0.6)
  context.quadraticCurveTo(38, -94 + chew, 30, -98)
  context.stroke()
  if (Math.sin(time * 0.8) > 0.985) {
    context.beginPath()
    context.moveTo(16, -113)
    context.lineTo(25, -113)
    context.stroke()
  } else {
    context.beginPath()
    context.ellipse(21, -113, 4.4, 5.2, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(22.4, -115, 1.6, 0, TAU)
    context.fill()
  }
  if (spit > 0) {
    const age = clamp((1.7 - spit) / 0.9)
    if (age > 0 && age < 1) {
      context.fillStyle = `rgba(214,240,190,${1 - age * 0.6})`
      for (let drop = 0; drop < 5; drop += 1) {
        const flight = Math.max(0, age - drop * 0.05)
        context.beginPath()
        context.arc(50 + flight * (190 - drop * 16), -99 - Math.sin(flight * 2.4) * 34 + flight * flight * 75, 6 - drop * 0.8, 0, TAU)
        context.fill()
      }
    }
  }
  context.restore()
}
