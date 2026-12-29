import {
  POSES,
  blendPose,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  shade,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Kind = 'peony' | 'ring' | 'willow' | 'palm' | 'heart' | 'comet' | 'dud'
type Burst = { born: number; kind: Kind; x: number; y: number; size: number; color: string; second: string; seed: number }

const GOLD = '#ffb84d'
const COLORS = [GOLD, '#ff4f8d', '#4fb2ff', '#a56dff', '#46e3a6', '#ffdca0']
const SEA = 0.54
const SHORE = 0.83
const RISE = 1.05
const WAVE_RATE = 0.155
const WAVES = 3

/** Coreografia de 28 s: [segundo, tipo, x, altura, tamanho, cor]. */
const SHOW: Array<[number, Kind, number, number, number, number]> = [
  [0, 'peony', 0.17, 0.22, 1.2, 1], [0.2, 'peony', 0.83, 0.2, 1.2, 2], [0.6, 'willow', 0.5, 0.17, 1.4, 0], [1.4, 'peony', 0.33, 0.3, 0.8, 3], [1.6, 'peony', 0.67, 0.3, 0.8, 4],
  [2.6, 'ring', 0.08, 0.28, 1, 4], [2.75, 'ring', 0.35, 0.16, 1.15, 3], [2.9, 'ring', 0.65, 0.16, 1.15, 1], [3.05, 'ring', 0.92, 0.28, 1, 2], [3.9, 'peony', 0.5, 0.24, 1.1, 5],
  [5, 'palm', 0.14, 0.18, 1.3, 0], [5.2, 'palm', 0.86, 0.18, 1.3, 0], [6, 'peony', 0.5, 0.2, 1.6, 3], [6.8, 'peony', 0.28, 0.28, 0.9, 1], [7, 'peony', 0.72, 0.28, 0.9, 2],
  [8.2, 'comet', 0.02, 0.34, 1.6, 0], [8.35, 'comet', 0.14, 0.24, 1.6, 1], [8.5, 'comet', 0.27, 0.17, 1.6, 3], [8.65, 'comet', 0.42, 0.12, 1.6, 2],
  [8.8, 'comet', 0.58, 0.12, 1.6, 2], [8.95, 'comet', 0.73, 0.17, 1.6, 3], [9.1, 'comet', 0.86, 0.24, 1.6, 1], [9.25, 'comet', 0.98, 0.34, 1.6, 0],
  [10.2, 'heart', 0.5, 0.2, 1.4, 1], [11, 'peony', 0.15, 0.24, 1.1, 0], [11.2, 'peony', 0.85, 0.24, 1.1, 0], [12.2, 'ring', 0.32, 0.18, 1.1, 2], [12.4, 'ring', 0.68, 0.18, 1.1, 4],
  [16, 'peony', 0.12, 0.12, 0.8, 1], [17.2, 'peony', 0.88, 0.12, 0.8, 3], [18.4, 'peony', 0.36, 0.1, 0.8, 2], [19.6, 'peony', 0.64, 0.1, 0.8, 4],
  [20.8, 'willow', 0.12, 0.2, 1.25, 0], [21, 'willow', 0.88, 0.2, 1.25, 0], [22, 'peony', 0.36, 0.17, 1.25, 2], [22.3, 'peony', 0.64, 0.17, 1.25, 1],
  [23.8, 'ring', 0.5, 0.2, 1.7, 5], [23.9, 'peony', 0.5, 0.2, 1, 1], [25, 'palm', 0.24, 0.2, 1.3, 4], [25.2, 'palm', 0.76, 0.2, 1.3, 3], [26.4, 'heart', 0.1, 0.22, 0.9, 1], [26.5, 'heart', 0.9, 0.22, 0.9, 1],
]
const LOOP = 28
/** Início e duração da cascata de ouro dentro do ciclo. */
const FALLS = 13.6
const FALLS_TIME = 7

/** Virada na praia: fogos em coreografia sobre o mar, sete ondas, abraços e barquinhos com velas. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const bursts: Burst[] = []
    const boats = Array.from({ length: 9 }, (_, index) => ({ x: (index % 2 ? 0.74 : 0.03) + [0, 3, 1, 4, 2][index >> 1] * 0.05 + random() * 0.03, start: (index * 0.382) % 1, sway: random() * TAU, flower: COLORS[1 + (index % 3)] }))
    const bokeh = Array.from({ length: 26 }, () => ({ x: random(), y: random(), size: 0.35 + random() ** 2 * 1.3, speed: 0.008 + random() * 0.016, phase: random() * TAU, warm: random() > 0.25 }))
    const bubble = ['#ffd89a', '#cfdcff'].map((color) => createSprite(120, 120, (context) => {
      const light = context.createRadialGradient(0, 0, 0, 0, 0, 56)
      light.addColorStop(0, withAlpha(color, 0.2))
      light.addColorStop(0.8, withAlpha(color, 0.3))
      light.addColorStop(0.93, withAlpha(color, 0.55))
      light.addColorStop(1, withAlpha(color, 0))
      context.fillStyle = light
      context.fillRect(-60, -60, 120, 120)
    }, 1.5))
    const streaks = new Map(COLORS.map((color) => [color, createSprite(120, 300, (context) => {
      context.scale(1, 2.5)
      const light = context.createRadialGradient(0, 0, 0, 0, 0, 58)
      light.addColorStop(0, withAlpha(color, 0.7))
      light.addColorStop(0.5, withAlpha(color, 0.22))
      light.addColorStop(1, withAlpha(color, 0))
      context.fillStyle = light
      context.fillRect(-60, -60, 120, 120)
    }, 1)]))
    const curtain = createSprite(60, 200, (context) => {
      for (let strip = 0; strip < 30; strip += 1) {
        const light = context.createLinearGradient(0, -100, 0, 100)
        const edge = Math.sin(((strip + 0.5) / 30) * Math.PI)
        light.addColorStop(0, `rgba(255,196,96,${edge * 0.8})`)
        light.addColorStop(0.35, `rgba(255,146,36,${edge * 0.48})`)
        light.addColorStop(1, 'rgba(255,130,40,0)')
        context.fillStyle = light
        context.fillRect(-30 + strip * 2, -100, 2, 200)
      }
    }, 1)
    const backdrop = createLayer(paintBackdrop, 20)
    const beach = createLayer(paintBeach)

    let time = 0
    let cue = 0
    let clock = 0
    let falls = -99
    let joy = 0
    let finale = 0
    let nextShot = 0

    const fire = (kind: Kind, x: number, y: number, size: number, color: number, delay = 0) => {
      bursts.push({ born: time + delay, kind, x, y, size, color: COLORS[color % 6], second: COLORS[(color + 2 + Math.floor(random() * 3)) % 6], seed: random() * TAU })
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        clock += delta
        joy *= Math.exp(-0.34 * delta)
        if (clock >= LOOP) {
          clock -= LOOP
          cue = 0
        }
        while (cue < SHOW.length && SHOW[cue][0] <= clock) {
          const [at, kind, x, y, size, color] = SHOW[cue]
          fire(kind, x, y, size, color)
          if (cue === 0 || at === 10.2) emitAudioEvent?.({ cue: 'flare', x, intensity: 0.3 })
          cue += 1
        }
        if (clock >= FALLS && clock < FALLS + 1 && time - falls > FALLS_TIME) falls = time
        finale = Math.max(0, finale - delta)
        nextShot -= delta
        if (finale > 0 && nextShot <= 0) {
          nextShot = 0.42
          const kinds: Kind[] = ['peony', 'willow', 'palm', 'ring', 'heart']
          fire(kinds[Math.floor(random() * 5)], 0.06 + random() * 0.88, 0.1 + random() * 0.24, 0.9 + random() * 0.6, Math.floor(random() * 6))
        }
        for (let index = bursts.length - 1; index >= 0; index -= 1) if (time - bursts[index].born > RISE + 4.2) bursts.splice(index, 1)
      },
      react(moment) {
        if (moment === 'card-open') fire('comet', 0.1 + random() * 0.8, 0.22, 1, 5)
        if (moment === 'wrong') fire('dud', 0.3 + random() * 0.4, 0.3, 1, 0)
        if (moment === 'correct') {
          joy = 1
          ;[0.1, 0.9, 0.3, 0.7, 0.5].forEach((x, index) => fire(index === 4 ? 'heart' : index % 2 ? 'peony' : 'willow', x, 0.24 - (index >> 1) * 0.04, 1.25, index, (index >> 1) * 0.32 - 0.75))
          if (time - falls > FALLS_TIME) falls = time + 0.9
        }
        if (moment === 'game-end') {
          joy = 2.4
          finale = 8
          nextShot = 0
          if (time - falls > FALLS_TIME) falls = time + 0.6
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const sea = height * SEA
        const party = Math.min(1, joy)

        backdrop.draw(context, viewport, Math.sin(time * 0.08) * 8)
        drawCableCar(context, viewport, scale, time)

        // Fumaça iluminada e reflexo: sobem devagar para nunca piscar.
        bursts.forEach((burst) => {
          const age = time - burst.born - RISE
          if (age < 0 || burst.kind === 'dud' || burst.kind === 'comet') return
          const light = smoothstep(age / 0.45) * Math.exp(-age * 0.95)
          drawGlow(context, burst.x * width, burst.y * height, height * 0.34 * burst.size, burst.color, light * 0.42)
          const previous = context.globalCompositeOperation
          context.globalCompositeOperation = 'lighter'
          streaks.get(burst.color)?.(context, burst.x * width, sea + height * 0.14, (height / 760) * burst.size * 1.05, 0, light, 2.1)
          context.globalCompositeOperation = previous
        })
        bursts.forEach((burst) => drawBurst(context, burst, viewport, scale, time - burst.born))
        const cascade = time - falls
        if (cascade > 0 && cascade < FALLS_TIME) drawCascade(context, viewport, scale, cascade, curtain)

        drawWaterGlints(context, 0, sea, width, height * 0.8, time, '#ffdca0', viewport.density)
        drawWaterGlints(context, 0, sea + 6, width, height * 0.8, time * 0.8 + 40, '#9fc4ff', viewport.density * 0.7)
        boats.forEach((boat, index) => {
          if (index >= boats.length * (viewport.density + 0.1)) return
          const trip = wrap(boat.start + time * 0.017)
          const y = lerp(0.775, 0.575, trip ** 0.8) * height
          const size = lerp(1.15, 0.34, trip ** 0.8) * scale
          const alpha = Math.min(1, trip * 9, (1 - trip) * 7)
          drawPaperBoat(context, (lerp(boat.x, 0.5 + (boat.x - 0.5) * 0.45, trip) + Math.sin(time * 0.3 + boat.sway) * 0.014) * width, y, size, time + boat.sway, boat.flower, alpha)
        })

        beach.draw(context, viewport)
        for (let wave = 0; wave < WAVES; wave += 1) drawWave(context, viewport, scale, wrap(time * WAVE_RATE + wave / WAVES), time, wave)

        drawJumpers(context, viewport, scale, time, party)
        drawRevellers(context, viewport, scale, time, party)

        const visible = Math.round(bokeh.length * viewport.density)
        for (let index = 0; index < visible; index += 1) {
          const dot = bokeh[index]
          const y = wrap(dot.y - time * dot.speed, 1.2) - 0.1
          const alpha = (0.34 + Math.sin(time * 0.7 + dot.phase) * 0.2 + party * 0.22) * Math.min(1, (1.1 - y) * 6)
          bubble[dot.warm ? 0 : 1](context, (dot.x + Math.sin(time * 0.17 + dot.phase) * 0.03) * width, y * height, dot.size * scale, 0, Math.max(0, alpha))
        }
      },
    }
  },
}

/** Céu, morros, a curva de prédios da orla e o mar. */
function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const sea = height * SEA
  const wide = width + 40
  fillGradient(context, -20, 0, wide, sea + 2, [[0, '#040820'], [0.45, '#101b52'], [0.8, '#2f3b86'], [1, '#6a5a9c']])
  for (let index = 0; index < 110; index += 1) {
    const size = (0.7 + ((index * 0.73) % 1.3)) * scale
    context.fillStyle = `rgba(225,232,255,${0.2 + ((index * 0.37) % 0.55)})`
    context.fillRect(wrap(index * 0.61803) * width, wrap(index * 0.4142) * sea * 0.8, size, size)
  }
  const hill = (points: number[][], color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(points[0][0] * width, sea)
    points.forEach(([fromX, fromY, toX, toY, endX, endY]) => context.bezierCurveTo(fromX * width, sea - fromY * height, toX * width, sea - toY * height, endX * width, sea - endY * height))
    context.lineTo(points[points.length - 1][4] * width, sea + 1)
    context.fill()
  }
  hill([[-0.05, 0.16, 0.03, 0.3, 0.09, 0.24], [0.13, 0.2, 0.13, 0.15, 0.17, 0.16], [0.22, 0.17, 0.28, 0.04, 0.4, 0.02], [0.5, 0.01, 0.55, 0, 0.6, 0]], '#1b2560')
  hill([[0.52, 0, 0.58, 0.03, 0.64, 0.07], [0.68, 0.1, 0.7, 0.1, 0.73, 0.07], [0.76, 0.05, 0.78, 0.05, 0.8, 0.06], [0.85, 0.05, 0.94, 0.03, 1.05, 0.03]], '#1a2358')
  hill([[0.77, 0, 0.79, 0.21, 0.845, 0.215], [0.885, 0.215, 0.895, 0.1, 0.925, 0.05], [0.96, 0.02, 1, 0.01, 1.05, 0.01]], '#131a47')
  fillGradient(context, -20, sea, wide, height - sea, [[0, '#4a4c93'], [0.1, '#26317a'], [0.4, '#121c58'], [1, '#0a1138']])
  context.fillStyle = '#1b2560'
  context.beginPath()
  context.moveTo(-20, sea)
  for (let step = 30; step >= 0; step -= 1) context.lineTo((step / 30) * width * 0.64, lerp(height * 0.63, sea + 2, (step / 30) ** 0.55))
  context.lineTo(-20, height * 0.63)
  context.fill()
  // Prédios da orla, menores conforme a baía faz a curva.
  let x = -20
  for (let index = 0; x < width * 0.64; index += 1) {
    const far = clamp(x / (width * 0.64))
    const wideness = lerp(46, 9, far ** 0.7) * scale
    const tall = lerp(150, 13, far ** 0.62) * (0.72 + ((index * 0.37) % 0.42)) * scale
    const base = lerp(height * 0.625, sea + 2, far ** 0.55)
    context.fillStyle = ['#2a3270', '#232a62', '#343a7a'][index % 3]
    context.fillRect(x, base - tall, wideness, tall)
    const cell = lerp(11, 4, far) * scale
    for (let row = 0; row < tall / cell - 1; row += 1) {
      for (let column = 0; column < Math.floor(wideness / cell); column += 1) {
        if ((index * 7 + row * 5 + column * 3) % 7 < 2) continue
        context.fillStyle = (index + row * 2 + column) % 4 ? '#ffd891' : '#fff3d6'
        context.globalAlpha = 0.5 + ((row * 3 + column + index) % 5) * 0.1
        context.fillRect(x + (column + 0.28) * cell, base - tall + (row + 0.4) * cell, cell * 0.5, cell * 0.46)
      }
    }
    context.globalAlpha = 1
    x += wideness + 1.5 * scale
  }
  // Faixa de areia e luzes do calçadão acompanhando a curva.
  context.fillStyle = '#6d6590'
  context.beginPath()
  context.moveTo(-20, height * 0.62)
  for (let step = 0; step <= 30; step += 1) {
    const far = step / 30
    context.lineTo(far * width * 0.64, lerp(height * 0.62, sea + 1, far ** 0.55))
  }
  for (let step = 30; step >= 0; step -= 1) {
    const far = step / 30
    context.lineTo(far * width * 0.64, lerp(height * 0.655, sea + 3, far ** 0.5))
  }
  context.lineTo(-20, height * 0.655)
  context.fill()
  for (let lamp = 0; lamp < 40; lamp += 1) {
    const far = (lamp / 39) ** 1.35
    const lampX = far * width * 0.64
    const lampY = lerp(height * 0.612, sea - 1, far ** 0.55)
    drawGlow(context, lampX, lampY, lerp(17, 5, far) * scale, '#ffcf7e', 0.95)
    context.fillStyle = 'rgba(255,205,125,0.2)'
    context.fillRect(lampX - 1.5 * scale, lampY + 24 * scale * (1 - far), 3 * scale, lerp(60, 12, far) * scale)
  }
}

/** Areia molhada, areia seca e o calçadão de ondas preto e branco. */
function paintBeach(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const top = height * 0.8
  context.save()
  context.beginPath()
  context.moveTo(0, height)
  for (let x = 0; x <= width + 10; x += 10) context.lineTo(x, top + Math.sin((x / width) * 5 + 0.6) * 7 * scale)
  context.lineTo(width + 10, height)
  context.clip()
  fillGradient(context, 0, top - 8, width, height - top + 8, [[0, '#3c3f7d'], [0.25, '#6e648f'], [0.5, '#a08a98'], [1, '#8a7488']])
  for (let index = 0; index < 240; index += 1) {
    context.fillStyle = index % 2 ? 'rgba(255,235,200,0.2)' : 'rgba(40,30,80,0.2)'
    context.fillRect(wrap(index * 0.618) * width, height * (0.86 + wrap(index * 0.414) * 0.14), 3 * scale, 1.5 * scale)
  }
  context.restore()
  const walk = height - 44 * scale
  context.fillStyle = '#e9e5f2'
  context.fillRect(0, walk, width, height - walk)
  context.fillStyle = '#1c1f45'
  for (let row = 0; row < 3; row += 1) {
    const y = walk + (6 + row * 17) * scale
    context.beginPath()
    for (let x = 0; x <= width + 6; x += 6) context.lineTo(x, y + Math.sin(x / (22 * scale) + row * Math.PI) * 6 * scale)
    for (let x = width + 6; x >= 0; x -= 6) context.lineTo(x, y + 9 * scale + Math.sin(x / (22 * scale) + row * Math.PI + 0.7) * 6 * scale)
    context.fill()
  }
}

function drawCableCar(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number) {
  const sea = height * SEA
  const [fromX, fromY, toX, toY] = [width * 0.695, sea - height * 0.094, width * 0.835, sea - height * 0.212]
  context.strokeStyle = 'rgba(190,200,255,0.4)'
  context.lineWidth = scale
  context.beginPath()
  context.moveTo(fromX, fromY)
  context.quadraticCurveTo((fromX + toX) / 2, (fromY + toY) / 2 + 14 * scale, toX, toY)
  context.stroke()
  const ride = 0.5 - Math.cos(time * 0.16) * 0.5
  const x = lerp(fromX, toX, ride)
  const y = lerp(fromY, toY, ride) + Math.sin(ride * Math.PI) * 7 * scale
  drawGlow(context, x, y + 6 * scale, 16 * scale, '#ffe2a0', 0.9)
  context.fillStyle = '#fff3d6'
  context.fillRect(x - 5 * scale, y + 2 * scale, 10 * scale, 7 * scale)
  drawGlow(context, toX, toY, 13 * scale, '#ff7a6a', 0.6 + Math.sin(time * 1.5) * 0.3)
}

/** Uma bomba inteira calculada só pela idade: subida, abertura e queda. */
function drawBurst(context: Context, burst: Burst, { width, height }: LivingSceneViewport, scale: number, age: number) {
  if (age < 0) return
  const centerX = burst.x * width
  const centerY = burst.y * height
  const previous = context.globalCompositeOperation
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  const slow = burst.kind === 'dud' ? 0.7 : 1
  const climb = (value: number) => {
    const t = 1 - (1 - clamp(value)) ** 2
    const wander = burst.kind === 'dud' ? Math.sin(value * 13) * 26 * scale * value : Math.sin(burst.seed) * 40 * scale * (1 - t)
    return [centerX + wander, lerp(height * SEA, centerY, t)] as const
  }
  const up = (age / RISE) * slow
  if (up < 1.25) {
    const fade = 1 - clamp((up - 0.9) / 0.35)
    for (let part = 0; part < 6; part += 1) {
      const [fromX, fromY] = climb(up - part * 0.045)
      const [toX, toY] = climb(up - (part + 1) * 0.045)
      context.strokeStyle = withAlpha(part ? burst.color : '#ffffff', fade * (0.95 - part * 0.15))
      context.lineWidth = (3.4 - part * 0.4) * scale
      context.beginPath()
      context.moveTo(fromX, fromY)
      context.lineTo(toX, toY)
      context.stroke()
    }
  }
  const t = age - RISE / slow
  if (burst.kind === 'dud') {
    // Chocho: uma nuvenzinha e três fagulhas preguiçosas.
    if (t > 0 && t < 2.4) {
      const fade = 1 - t / 2.4
      context.globalCompositeOperation = previous
      ;[-1, 0, 1].forEach((side) => drawGlow(context, centerX + side * (10 + t * 12) * scale, centerY - (t * 16 + side * side * -6) * scale, (22 + t * 20) * scale, '#c3c6e6', fade * 0.55, false))
      ;[-1, 0.3, 1].forEach((side) => drawGlow(context, centerX + side * t * 34 * scale, centerY + (t * t * 46 - t * 26) * scale, 9 * scale, GOLD, fade))
    }
    context.globalCompositeOperation = previous
    return
  }
  const life = burst.kind === 'willow' ? 3.9 : burst.kind === 'comet' ? 1.7 : 3
  if (t <= 0 || t >= life) {
    context.globalCompositeOperation = previous
    return
  }
  const reach = height * 0.225 * burst.size * (burst.kind === 'comet' ? 0.42 : burst.kind === 'willow' ? 1.12 : 1)
  const count = { peony: 110, ring: 52, willow: 58, palm: 13, heart: 54, comet: 22, dud: 0 }[burst.kind]
  const weight = burst.kind === 'willow' ? 0.045 : burst.kind === 'palm' ? 0.05 : 0.022
  const tail = burst.kind === 'willow' ? 0.62 : burst.kind === 'palm' ? 0.5 : 0.3
  const fade = Math.min(1, 0.12 + t * 2.4, (1 - t / life) * 1.7)
  const place = (index: number, moment: number) => {
    const spread = (1 - Math.exp(-2.1 * moment)) * reach
    const drop = weight * height * moment * moment
    let unitX: number
    let unitY: number
    if (burst.kind === 'heart') {
      const angle = (index / count) * TAU
      unitX = Math.sin(angle) ** 3
      unitY = -(13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)) / 16
    } else if (burst.kind === 'ring') {
      const angle = (index / count) * TAU
      const flat = Math.sin(angle) * 0.46
      unitX = Math.cos(angle) * Math.cos(burst.seed) - flat * Math.sin(burst.seed)
      unitY = Math.cos(angle) * Math.sin(burst.seed) + flat * Math.cos(burst.seed)
    } else {
      const angle = burst.kind === 'palm' ? (index / count) * TAU + burst.seed : index * 2.39996 + burst.seed
      const depth = burst.kind === 'palm' ? 0.94 : Math.sqrt(1 - (1 - ((index + 0.5) / count) * 1) ** 2)
      unitX = Math.cos(angle) * depth
      unitY = Math.sin(angle) * depth
    }
    return [centerX + unitX * spread, centerY + unitY * spread + drop] as const
  }
  const core = smoothstep(t / 0.2) * Math.exp(-t * 2.6)
  drawGlow(context, centerX, centerY, reach * (0.4 + t * 0.5), burst.color, core * 0.8)
  const thick = (burst.kind === 'palm' ? 5.2 : 2.7) * scale
  const pass = (part: number, color: string, alpha: number, length: number, wide: number) => {
    context.strokeStyle = withAlpha(color, clamp(alpha))
    context.lineWidth = wide
    context.beginPath()
    for (let index = part; index < count; index += 2) {
      const [x, y] = place(index, t)
      context.moveTo(x, y)
      for (let step = 1; step <= (length > 0.3 ? 4 : 1); step += 1) {
        const [toX, toY] = place(index, Math.max(0, t - (length * step) / (length > 0.3 ? 4 : 1)))
        context.lineTo(toX, toY)
      }
    }
    context.stroke()
  }
  ;[0, 1].forEach((part) => {
    const color = part && burst.kind !== 'willow' && burst.kind !== 'heart' ? burst.second : burst.color
    pass(part, color, fade * 0.72, tail, thick)
    pass(part, shade(color, 0.3), fade, tail * 0.18, thick * 1.5)
  })
  context.globalCompositeOperation = previous
}

/** Cascata de ouro: uma cortina de fagulhas que desce até o mar. */
function drawCascade(context: Context, { width, height }: LivingSceneViewport, scale: number, age: number, curtain: ReturnType<typeof createSprite>) {
  const sea = height * SEA
  const envelope = Math.min(1, age / 0.8, (FALLS_TIME - age) / 1.6)
  const previous = context.globalCompositeOperation
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  const open = smoothstep(age / 1.5) * 0.5
  const reach = clamp(age * 0.5) ** 1.3
  const line = (u: number) => height * (0.17 + (u - 0.5) ** 2 * 0.34)
  const folds = 16
  for (let fold = 0; fold < folds; fold += 1) {
    const u = (fold + 0.5) / folds
    if (Math.abs(u - 0.5) > open) continue
    const tall = (sea - line(u)) * reach
    const wave = 0.75 + Math.sin(age * 1.8 + fold * 1.7) * 0.25
    context.save()
    context.translate(u * width, line(u))
    context.scale((width / folds / 60) * 1.3, tall / 200)
    curtain(context, 0, 100, 1, 0, envelope * wave * 0.62)
    context.restore()
    curtain(context, u * width, sea + height * 0.11, height * 0.0011, 0, envelope * wave * reach * 0.42, (width / folds / 60) * 1.5 / (height * 0.0011))
  }
  const columns = Math.round(width / (5.5 * scale))
  for (let layer = 0; layer < 4; layer += 1) {
    context.strokeStyle = withAlpha(['#ff9f36', '#ffbe58', '#ffe6b0', '#ffb347'][layer], envelope * [0.6, 0.75, 0.9, 0.65][layer])
    context.lineWidth = [3.6, 2.4, 1.7, 2.8][layer] * scale
    context.beginPath()
    for (let column = layer % 2; column < columns; column += 2) {
      const u = column / columns
      if (Math.abs(u - 0.5) > open) continue
      const chance = wrap(Math.sin(column * 91.7 + layer * 47) * 437.5)
      const fall = wrap(age * (0.32 + chance * 0.16) + chance * 3 + layer * 0.27)
      const top = line(u)
      const y = top + fall * (sea - top) * reach
      const x = u * width + Math.sin(fall * 4 + column) * 5 * scale
      context.moveTo(x, y)
      context.lineTo(x - Math.sin(column) * 2 * scale, Math.max(top, y - (0.12 + chance * 0.2) * (sea - top)))
    }
    context.stroke()
  }
  context.globalCompositeOperation = previous
  for (let index = 0; index < 25; index += 1) {
    const u = 0.5 + (index / 12 - 1) * open
    drawGlow(context, u * width, line(u), (26 + Math.sin(age * 5 + index * 2.3) * 5) * scale, '#ffdf9e', envelope)
  }
}

function drawPaperBoat(context: Context, x: number, y: number, size: number, time: number, flower: string, alpha: number) {
  context.save()
  context.globalAlpha = Math.max(0, alpha)
  context.translate(x, y + Math.sin(time * 1.3) * 3 * size)
  drawGlow(context, 0, 26 * size, 46 * size, '#ffb65c', 0.45)
  context.rotate(Math.sin(time * 1.1) * 0.07)
  context.scale(size, size)
  context.fillStyle = '#c7d0f4'
  context.beginPath()
  context.moveTo(-19, 0)
  context.lineTo(0, -40)
  context.lineTo(19, 0)
  context.fill()
  context.fillStyle = '#f7f6ff'
  context.beginPath()
  context.moveTo(0, -40)
  context.lineTo(19, 0)
  context.lineTo(0, 0)
  context.fill()
  context.beginPath()
  context.moveTo(-46, -12)
  context.lineTo(0, 0)
  context.lineTo(46, -12)
  context.lineTo(27, 17)
  context.lineTo(-27, 17)
  context.fill()
  context.fillStyle = '#d3dbf8'
  context.beginPath()
  context.moveTo(-46, -12)
  context.lineTo(0, 0)
  context.lineTo(-27, 17)
  context.fill()
  ;[-31, 30].forEach((at, index) => {
    for (let petal = 0; petal < 6; petal += 1) {
      const angle = (petal / 6) * TAU
      context.fillStyle = index ? '#ffffff' : flower
      context.beginPath()
      context.arc(at + Math.cos(angle) * 5, -14 + Math.sin(angle) * 5, 4.2, 0, TAU)
      context.fill()
    }
    context.fillStyle = GOLD
    context.beginPath()
    context.arc(at, -14, 3.6, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#fff1cf'
  context.fillRect(12, -17, 6, 17)
  const flame = 1 + Math.sin(time * 5.3) * 0.12
  context.fillStyle = '#ffc04d'
  context.beginPath()
  context.moveTo(15 + Math.sin(time * 3.7) * 1.5, -31 * flame)
  context.quadraticCurveTo(20, -20, 15, -17)
  context.quadraticCurveTo(10, -20, 15 + Math.sin(time * 3.7) * 1.5, -31 * flame)
  context.fill()
  drawGlow(context, 15, -23, 30, '#ffc466', 0.9)
  context.restore()
}

/** Onda que chega à areia: cresce, quebra em espuma e some. */
function drawWave(context: Context, { width, height }: LivingSceneViewport, scale: number, progress: number, time: number, seed: number) {
  const y = lerp(0.665, SHORE + 0.012, progress ** 1.15) * height
  const alpha = smoothstep(progress / 0.3) * (1 - smoothstep((progress - 0.9) / 0.1))
  const thick = lerp(3, 17, progress) * scale
  const crest = (x: number) => y + Math.sin(x * 0.009 / scale + seed * 2.1 + time * 0.25) * 8 * scale + Math.sin(x * 0.031 / scale - time * 0.8 + seed) * 2.6 * scale
  context.fillStyle = `rgba(34,48,124,${alpha * 0.5})`
  context.beginPath()
  for (let x = 0; x <= width + 14; x += 14) context.lineTo(x, crest(x) - thick * 1.6)
  for (let x = width + 14; x >= 0; x -= 14) context.lineTo(x, crest(x))
  context.fill()
  context.fillStyle = `rgba(232,240,255,${alpha * 0.88})`
  context.beginPath()
  for (let x = 0; x <= width + 14; x += 14) context.lineTo(x, crest(x) - thick * 0.25)
  for (let x = width + 14; x >= 0; x -= 7) context.lineTo(x, crest(x) + thick * (0.3 + Math.abs(Math.sin(x * 0.045 / scale + seed + time * 0.5)) * 0.5))
  context.fill()
}

function whites(index: number): FigureStyle {
  return {
    skin: ['#e9bd94', '#8a5836', '#c98f62', '#6f4326', '#f0c8a0'][index % 5],
    hair: ['#241613', '#15100f', '#7a4a24', '#1d1512'][index % 4],
    shirt: index % 3 ? '#fbf9ff' : '#fff1cf',
    shorts: '#ece9fb',
    shoes: ['#e9bd94', '#8a5836', '#c98f62', '#6f4326', '#f0c8a0'][index % 5],
  }
}

function skirt(context: Context, x: number, y: number, size: number, flare: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x - size * 0.07, y - size * 0.55)
  context.lineTo(x + size * 0.07, y - size * 0.55)
  context.quadraticCurveTo(x + size * 0.1, y - size * 0.4, x + size * (0.15 + flare), y - size * (0.24 + flare * 0.4))
  context.quadraticCurveTo(x, y - size * 0.2, x - size * (0.15 + flare), y - size * (0.24 + flare * 0.4))
  context.quadraticCurveTo(x - size * 0.1, y - size * 0.4, x - size * 0.07, y - size * 0.55)
  context.fill()
}

/** De mãos dadas, pulam a onda no instante em que ela chega. */
function drawJumpers(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, party: number) {
  const count = width > height ? 7 : 4
  const size = 148 * scale
  const gap = size * 0.46
  const middle = width * (width > height ? 0.5 : 0.52)
  for (let index = 0; index < count; index += 1) {
    const x = middle + (index - (count - 1) / 2) * gap
    const near = wrap(time * WAVE_RATE * WAVES - (index % 3) * 0.022)
    // Agacha antes, salta quando a espuma passa e amortece na volta.
    const crouch = Math.max(Math.sin(clamp((near - 0.42) / 0.2) * Math.PI), Math.sin(clamp((near - 0.93) / 0.07 / 2) * Math.PI) * 0.6)
    const air = Math.sin(clamp((near - 0.58) / 0.34) * Math.PI)
    const squat: Pose = { lean: 0.14, hip: 0.06, armL: [1, 0.2], armR: [-1, -0.2], legL: [0.55, -0.95], legR: [0.25, -0.75] }
    const leap: Pose = { lean: -0.04, hip: 0, armL: [2.35, 0.1], armR: [-2.35, -0.1], legL: [0.75, -1.35], legR: [-0.1, -1.05] }
    const base: Pose = { ...POSES.stand, armL: [1.05, 0.12], armR: [-1.05, -0.12] }
    const pose = blendPose(blendPose(base, squat, crouch), leap, air)
    const y = height * SHORE + (index % 2) * 7 * scale - air * size * (0.24 + party * 0.12)
    context.fillStyle = `rgba(16,20,66,${0.4 - air * 0.22})`
    context.beginPath()
    context.ellipse(x, height * SHORE + (index % 2) * 7 * scale, size * (0.17 - air * 0.05), size * 0.022, 0, 0, TAU)
    context.fill()
    const style = whites(index)
    drawFigure(context, x, y, size, pose, style)
    if (index % 2) skirt(context, x, y + pose.hip * size, size, air * 0.07, style.shirt)
    const splash = clamp((near - 0.9) / 0.1)
    const spray = near < 0.12 ? near / 0.12 * 0.5 + 0.5 : splash * 0.5
    if (spray > 0 && spray < 1) {
      context.fillStyle = `rgba(228,238,255,${(1 - spray) * 0.9})`
      context.beginPath()
      for (let drop = 0; drop < 8; drop += 1) {
        const side = (drop / 3.5 - 1) * size * 0.3
        const dropY = height * SHORE - Math.sin(spray * Math.PI) * size * (0.1 + (drop % 3) * 0.05)
        context.moveTo(x + side * spray + 3 * scale, dropY)
        context.arc(x + side * spray, dropY, 2.6 * scale, 0, TAU)
      }
      context.fill()
    }
  }
}

/** Abraços, brindes e estrelinhas na areia, mais perto da câmera. */
function drawRevellers(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number, party: number) {
  const portrait = width < height
  const size = 196 * scale
  const ground = height + 6 * scale
  const hugs = portrait ? [0.16] : [0.09, 0.71]
  hugs.forEach((at, index) => {
    const x = at * width
    const sway = Math.sin(time * 1.1 + index * 2) * 0.05
    const lift = Math.max(0, Math.sin(time * 2.2 + index)) * party * size * 0.08
    const hug = (side: number): Pose => ({ lean: 0.09 + sway * side, hip: 0, armL: [1.15, 0.35 + Math.sin(time * 1.6) * 0.08], armR: [1.4, 0.35], legL: [0.08, -0.05], legR: [-0.16, -0.08] })
    const left = whites(index * 2 + 1)
    const right = whites(index * 2 + 2)
    drawFigure(context, x + size * 0.12, ground - lift, size * 0.94, hug(-1), right, -1)
    skirt(context, x + size * 0.12, ground - lift, size * 0.94, 0.02, right.shirt)
    drawFigure(context, x - size * 0.1, ground, size, hug(1), left, 1)
  })

  const sparklers = portrait ? [0.88] : [0.24, 0.93]
  sparklers.forEach((at, index) => {
    const small = size * 0.78
    const x = at * width
    const wave = Math.sin(time * 2.1 + index * 2)
    const facing = index || portrait ? -1 : 1
    const pose: Pose = { lean: -0.05, hip: 0, armL: [2.1 + wave * 0.45, 0.35 + wave * 0.2], armR: [-0.5 - party * 1.8, -0.4], legL: [0.13, -0.05], legR: [-0.13, -0.05] }
    const y = ground - Math.abs(Math.sin(time * 4 + index)) * (0.02 + party * 0.1) * small
    drawFigure(context, x, y, small, pose, whites(index + 3), facing)
    const total = pose.armL[0] + pose.armL[1]
    const handX = x + facing * (Math.sin(pose.lean) * small * 0.3 + (Math.sin(pose.armL[0]) + Math.sin(total)) * small * 0.15)
    const handY = y - small * 0.5 - small * 0.27 + (Math.cos(pose.armL[0]) + Math.cos(total)) * small * 0.15
    const tipX = handX + facing * Math.sin(total) * small * 0.2
    const tipY = handY + Math.cos(total) * small * 0.2
    context.strokeStyle = '#d8d3ec'
    context.lineWidth = 2.4 * scale
    context.beginPath()
    context.moveTo(handX, handY)
    context.lineTo(tipX, tipY)
    context.stroke()
    drawGlow(context, tipX, tipY, small * 0.4, '#ffc46a', 0.75)
    context.strokeStyle = '#fff0c8'
    context.lineWidth = 1.8 * scale
    context.beginPath()
    for (let ray = 0; ray < 16; ray += 1) {
      const life = wrap(time * 1.7 + ray * 0.618)
      const angle = ray * 2.4 + Math.floor(time * 1.7 + ray * 0.618) * 1.9
      const far = small * (0.05 + life * 0.17)
      context.moveTo(tipX + Math.cos(angle) * far, tipY + Math.sin(angle) * far + life * life * small * 0.05)
      context.lineTo(tipX + Math.cos(angle) * far * 0.6, tipY + Math.sin(angle) * far * 0.6)
    }
    context.stroke()
  })

  // Brinde: os braços se aproximam, as taças tocam e brilham.
  const x = width * (portrait ? 0.55 : 0.42)
  const cheer = smoothstep(0.5 + Math.sin(time * 0.8) * 1.2)
  ;[-1, 1].forEach((side) => {
    const pose: Pose = { lean: 0.04 + cheer * 0.06, hip: 0, armL: [lerp(0.85, 1.55, cheer), lerp(1.3, 0.55, cheer)], armR: [-0.25 - party * 2, 0.35], legL: [0.12, -0.03], legR: [-0.12, -0.03] }
    const bodyX = x + side * size * 0.36
    const style = whites(side + 3)
    drawFigure(context, bodyX, ground, size * 0.96, pose, style, -side)
    if (side > 0) skirt(context, bodyX, ground, size * 0.96, 0.02, style.shirt)
    const total = pose.armL[0] + pose.armL[1]
    const tall = size * 0.96
    const handX = bodyX - side * (Math.sin(pose.lean) * tall * 0.3 + (Math.sin(pose.armL[0]) + Math.sin(total)) * tall * 0.15)
    const handY = ground - tall * 0.5 - Math.cos(pose.lean) * tall * 0.27 + (Math.cos(pose.armL[0]) + Math.cos(total)) * tall * 0.15
    context.save()
    context.translate(handX, handY)
    context.rotate(-side * cheer * 0.22)
    context.strokeStyle = 'rgba(240,244,255,0.9)'
    context.lineWidth = 2 * scale
    context.beginPath()
    context.moveTo(0, tall * 0.05)
    context.lineTo(0, -tall * 0.03)
    context.stroke()
    context.fillStyle = 'rgba(255,214,120,0.95)'
    context.fillRect(-tall * 0.018, -tall * 0.09, tall * 0.036, tall * 0.062)
    context.strokeRect(-tall * 0.02, -tall * 0.115, tall * 0.04, tall * 0.088)
    context.restore()
  })
  drawGlow(context, x, ground - size * 0.88, size * 0.24, '#ffe3a6', cheer ** 6 * 0.9)
}
