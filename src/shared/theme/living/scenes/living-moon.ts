import { createFalling, createLayer, createSprite, drawFigure, drawGlow, fillGradient, ridgePath, shade, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createActor, drawBelow, envelope, fillSoft, joint, softPath, taper, tubePath, type ActorLight, type Point } from './film-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>

const CYAN = '#5cf2e0'
const VIOLET = '#b57bff'
const PINK = '#ff7ad0'
const BLUE = '#4aa8ff'
const LIME = '#b4ff8a'
const NIGHT: ActorLight = { rim: '#a8f6ff', dx: 2.4, dy: -2.4, alpha: 0.9, detail: 0.8, tint: [[0, 'rgba(120,190,255,0.12)'], [0.6, 'rgba(10,20,60,0.08)'], [1, 'rgba(10,220,210,0.22)']] }
const FAR_NIGHT: ActorLight = { rim: '#8fdcf4', dx: 1.8, dy: -1.8, alpha: 0.8, detail: 0.7, tint: [[0, 'rgba(160,220,255,0.14)'], [0.6, 'rgba(20,40,110,0.1)'], [1, 'rgba(60,230,220,0.3)']] }

/** Ilhas de pedra no ar: x, altura, tamanho e fase do balanço. */
const ISLANDS = [
  { x: 0.4, y: 0.17, size: 0.5, phase: 0.4, kind: 1 },
  { x: 0.93, y: 0.46, size: 0.72, phase: 2.1, kind: 0 },
  { x: 0.58, y: 0.4, size: 0.62, phase: 4.2, kind: 1 },
  { x: 0.335, y: 0.42, size: 0.86, phase: 1.2, kind: 0 },
  { x: 0.76, y: 0.2, size: 1.02, phase: 3.1, kind: 0 },
]

/** Lua viva: montanhas flutuantes, floresta que acende ao toque e cavaleiros do vento. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 20)
    const forest = createLayer(paintForest, 40)
    const meadow = createLayer(paintMeadow, 60)
    const front = createLayer(paintFront, 80)
    const islands = [0, 1].map((kind) => createSprite(460, 460, (context) => paintIsland(context, kind)))
    const water = createSprite(24, 130, (context) => {
      context.scale(0.15, 1)
      const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 64)
      gradient.addColorStop(0, 'rgba(236,254,255,0.95)')
      gradient.addColorStop(1, 'rgba(120,220,240,0)')
      context.fillStyle = gradient
      context.fillRect(-80, -65, 160, 130)
    })
    const glider = createActor(620, 530, 395, 265)
    const herd = createActor(420, 330, 210, 312)
    const spores = createFalling({
      random, count: 90, speed: [-0.045, -0.01], sway: 0.03, wind: 0.004, size: [0.4, 1.4],
      draw(context, index) {
        context.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(time * (0.9 + (index % 5) * 0.22) + index * 1.7))
        context.fillStyle = [CYAN, '#e8fbff', VIOLET, LIME][index % 4]
        context.beginPath()
        context.arc(0, 0, 2.2, 0, TAU)
        context.fill()
      },
    })
    const spirits = Array.from({ length: 15 }, (_, index) => ({
      x: random(), y: random(), size: 0.5 + random() * 0.8, phase: random() * TAU, speed: 0.012 + random() * 0.014, color: [CYAN, '#d8f8ff', PINK, VIOLET][index % 4],
    }))
    const plants = Array.from({ length: 19 }, (_, index) => ({
      x: (index + 0.5) / 19 + (random() - 0.5) * 0.03, kind: index % 4, size: 0.75 + random() * 0.55, phase: random() * TAU, deep: random(),
    }))
    const strands = Array.from({ length: 34 }, (_, index) => ({ place: index / 33, long: 0.35 + random() * 0.65, phase: random() * TAU }))

    let time = 0
    let joy = 0
    let shy = 0
    let fright = 99
    let pulse = 99
    let ride = 2.6
    let nextPulse = 7

    return {
      resize() {},
      update(delta) {
        time += delta
        pulse += delta
        ride += delta
        joy *= Math.exp(-0.4 * delta)
        fright += delta
        shy = envelope(fright, 0.35, 1.7, 1.2) * Number(fright < 3.3)
        nextPulse -= delta
        if (nextPulse <= 0) {
          pulse = 0
          nextPulse = 11
          emitAudioEvent?.({ cue: 'magic', x: 0.2, intensity: 0.2 })
        }
        if (ride > 17) ride = 0
        spores.update(delta * (1 + joy))
        spirits.forEach((spirit) => {
          spirit.y -= spirit.speed * (1 + joy * 2.4) * delta * (1 + 0.6 * Math.sin(time * 1.6 + spirit.phase))
          spirit.x += Math.sin(time * 0.4 + spirit.phase) * 0.008 * delta
          if (spirit.y < -0.12) {
            spirit.y = 1.1
            spirit.x = random()
          }
        })
      },
      react(moment) {
        if (moment === 'card-open') pulse = Math.min(pulse, 0.25)
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'correct' ? 1 : 1.8
          fright = 99
          pulse = 0
          nextPulse = 2.4
          if (ride > 11) ride = 0
        }
        if (moment === 'wrong') fright = 0
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const pan = Math.sin(time * 0.1)
        const awake = (x: number) => {
          const front = Math.abs(x - 0.16) * 1.6
          return Math.exp(-(((pulse - front) / 0.5) ** 2))
        }

        sky.draw(context, viewport, pan * 3)
        drawAurora(context, viewport, time, joy)
        drawPlanet(context, viewport, time, pan * 5, scale)

        ISLANDS.forEach((island, index) => {
          const size = island.size * scale * (width < height ? 0.72 : 1)
          const x = island.x * width + pan * (6 + island.size * 12)
          const y = island.y * height + Math.sin(time * 0.42 + island.phase) * 9 * scale
          drawFalls(context, water, x, y, size, height * 0.78, time + index * 3, island.kind, joy)
          islands[island.kind](context, x, y, size, Math.sin(time * 0.3 + island.phase) * 0.012)
          if (island.size < 0.7) drawGlow(context, x, y, 210 * size, '#2a6a98', 0.24, false)
        })
        drawFlock(context, viewport, time, scale)

        drawBelow(context, viewport, height * 0.5, () => forest.draw(context, viewport, pan * 10))
        for (let index = 0; index < 5; index += 1) {
          const x = (wrap(index * 0.29 + time * (0.005 + (index % 2) * 0.003), 1.4) - 0.2) * width
          drawGlow(context, x, height * (0.68 + (index % 3) * 0.035), 190 * scale, index % 2 ? '#58b8c8' : '#7a80d8', 0.24, false)
        }
        drawBelow(context, viewport, height * 0.72, () => meadow.draw(context, viewport, pan * 15))

        const span = Math.max(1.36, (1500 * scale) / width)
        for (let index = 0; index < 4; index += 1) {
          const size = [0.62, 0.78, 0.56, 0.7][index] * scale
          const travel = time * 0.012 * (1 + joy * 0.8) + Math.sin(time * 0.3 + index * 1.9) * 0.006
          const x = (1.18 - wrap(travel + ([0.28, 0.46, 0.66, 1.05][index] / 1.36) * span, span)) * width
          const y = height * [0.775, 0.79, 0.77, 0.785][index]
          const stride = (travel * width) / size / 74
          drawGlow(context, x, y, 70 * size, CYAN, 0.3 + 0.12 * Math.sin(stride * TAU))
          herd(context, viewport, x, y, size, -1, FAR_NIGHT, (target) => drawGrazer(target, stride, smoothstep(Math.sin(time * 0.3 + index * 1.9) * 2 - 0.9) * (1 - clamp(joy)), time + index))
        }

        drawTree(context, viewport, strands, time, scale, 0.55 + 0.2 * Math.sin(time * 0.8) + awake(0.16) * 0.6 + joy * 0.3 - shy * 0.35, pan * 18)

        spirits.forEach((spirit, index) => {
          if (index > 15 * viewport.density) return
          const droop = shy * 0.5
          drawSpirit(context, spirit.x * width, (spirit.y + droop * 0.03) * height, spirit.size * scale, spirit.color, time + spirit.phase, 1 - droop)
        })

        drawBelow(context, viewport, height * 0.8, () => front.draw(context, viewport, pan * 24))
        plants.forEach((plant) => {
          const x = plant.x * width + pan * 24
          const y = height * (0.915 + plant.deep * 0.07) + 6 * scale
          const open = clamp(0.66 + 0.12 * Math.sin(time * 0.9 + plant.phase) + awake(plant.x) * 0.5 + joy * 0.35 - shy * 0.85, 0.06, 1.25)
          drawPlant(context, x, y, plant.size * scale, plant.kind, open, time + plant.phase)
        })
        if (pulse < 3) {
          const reach = pulse * 520 * scale
          context.strokeStyle = withAlpha(CYAN, 0.4 * (1 - pulse / 3))
          context.lineWidth = 5 * scale
          context.beginPath()
          context.ellipse(width * 0.16, height * 0.87, reach, reach * 0.13, 0, 0, TAU)
          context.stroke()
        }

        // Cavaleiros: um de perto e outro mais ao fundo.
        for (let index = 0; index < 2; index += 1) {
          const flight = (ride - index * 1.7) / 9.5
          if (flight < 0 || flight > 1) continue
          const side = index ? -1 : 1
          const size = (index ? 0.62 : 1.02) * scale
          const x = lerp(-0.2 - 90 / width, 1.2 + 90 / width, side > 0 ? flight : 1 - flight) * width
          const y = height * ((index ? 0.24 : 0.63) - Math.sin(flight * Math.PI) * (index ? -0.09 : 0.21))
          const tilt = -Math.cos(flight * Math.PI) * 0.16 * side
          context.save()
          context.translate(x, y)
          context.rotate(tilt)
          drawGlow(context, 0, 0, 260 * size, index ? VIOLET : BLUE, 0.25)
          glider(context, viewport, 0, 0, size, side, NIGHT, (target) => drawGlider(target, time + index * 1.3, index, joy))
          context.restore()
          for (let trail = 0; trail < 12; trail += 1) {
            const age = trail / 12
            const sparkle = Math.sin(time * 4 + trail * 2.3) * 14
            drawGlow(context, x - side * (150 + age * 280) * size, y + (sparkle + tilt * -side * age * 280) * size, (13 - age * 7) * size, index ? PINK : CYAN, 0.75 * (1 - age))
          }
        }
        spores.draw(context, viewport)
      },
    }
  },
}

/* ── Céu ── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -20, 0, width + 40, height, [[0, '#060a26'], [0.3, '#12245a'], [0.55, '#1f5a8c'], [0.72, '#2f8c98'], [1, '#0a2a3a']])
  for (let index = 0; index < 220; index += 1) {
    const x = wrap(Math.sin(index * 91.7) * 4375.85) * width
    const y = wrap(Math.sin(index * 37.1) * 9135.4) ** 1.5 * height * 0.6
    const size = index % 17 === 0 ? 2.6 : 1.3
    context.fillStyle = index % 5 ? `rgba(226,240,255,${0.3 + (index % 7) * 0.09})` : 'rgba(255,190,240,0.75)'
    context.fillRect(x, y, size, size)
  }
  for (let index = 0; index < 9; index += 1) {
    drawGlow(context, width * wrap(index * 0.618), height * (0.05 + (index % 4) * 0.12), width * 0.2 + 60, index % 2 ? '#5a3aa8' : '#1f6aa8', 0.22)
  }
}

function drawAurora(context: Context, { width, height }: LivingSceneViewport, time: number, joy: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let ribbon = 0; ribbon < 2; ribbon += 1) {
    const top = height * (0.06 + ribbon * 0.09)
    const tall = height * (0.2 + joy * 0.05)
    const light = context.createLinearGradient(0, top, 0, top + tall * 1.4)
    const color = ribbon ? VIOLET : CYAN
    light.addColorStop(0, withAlpha(color, 0))
    light.addColorStop(0.55, withAlpha(color, 0.13 + Math.min(1, joy) * 0.13))
    light.addColorStop(1, withAlpha(color, 0))
    context.fillStyle = light
    context.beginPath()
    const wave = (x: number) => Math.sin(x * 0.006 + time * 0.35 + ribbon * 2) * 26 + Math.sin(x * 0.015 - time * 0.5) * 11
    for (let x = -20; x <= width + 20; x += 20) context.lineTo(x, top + wave(x))
    for (let x = width + 20; x >= -20; x -= 20) context.lineTo(x, top + tall + wave(x + 60) * 1.3)
    context.fill()
  }
  context.restore()
}

const planet = createSprite(520, 520, (context) => {
  context.save()
  context.beginPath()
  context.arc(0, 0, 170, 0, TAU)
  context.clip()
  context.fillStyle = '#6a6ac8'
  context.fillRect(-180, -180, 360, 360)
  context.rotate(-0.32)
  const bands = ['#3f58b4', '#7c7ad8', '#b79be8', '#5f7cd0', '#e0b4e0', '#8a8ae0', '#4a6cc4', '#a8c4f4', '#6470cc', '#3a4aa4', '#8a7cd4', '#4458b0']
  bands.forEach((color, index) => {
    const y = -190 + index * 32
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-220, y)
    for (let x = -220; x <= 220; x += 10) context.lineTo(x, y + Math.sin(x * 0.028 + index * 1.9) * 7 + Math.sin(x * 0.07 + index) * 2.5)
    for (let x = 220; x >= -220; x -= 10) context.lineTo(x, y + 36 + Math.sin(x * 0.025 + index * 2.6) * 6)
    context.fill()
  })
  context.fillStyle = 'rgba(255,214,240,0.75)'
  context.beginPath()
  context.ellipse(48, 46, 40, 18, 0.05, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(176,120,210,0.85)'
  context.beginPath()
  context.ellipse(50, 47, 26, 10, 0.05, 0, TAU)
  context.fill()
  context.rotate(0.32)
  const night = context.createRadialGradient(66, -76, 40, 20, -20, 235)
  night.addColorStop(0, 'rgba(255,255,255,0.22)')
  night.addColorStop(0.45, 'rgba(20,24,90,0.05)')
  night.addColorStop(1, 'rgba(6,10,42,0.95)')
  context.fillStyle = night
  context.fillRect(-180, -180, 360, 360)
  context.restore()
})

function drawPlanet(context: Context, { width, height }: LivingSceneViewport, time: number, offset: number, scale: number) {
  const x = width * 0.61 + offset
  const y = height * 0.2
  const size = 1.02 * scale
  const ring = (start: number, end: number) => {
    context.save()
    context.translate(x, y)
    context.rotate(-0.32)
    for (const [reach, wide, color] of [[272, 20, 'rgba(190,190,250,0.5)'], [240, 13, 'rgba(255,196,236,0.5)'], [305, 7, 'rgba(130,230,240,0.45)']] as const) {
      context.strokeStyle = color
      context.lineWidth = wide * size * 0.42
      context.beginPath()
      context.ellipse(0, 0, reach * size, reach * size * 0.17, 0, start, end)
      context.stroke()
    }
    context.restore()
  }
  drawGlow(context, x, y, 330 * size, '#7a8cff', 0.42)
  ring(Math.PI, TAU)
  planet(context, x, y, size)
  ring(0, Math.PI)
  const orbit = time * 0.05 + 2.6
  const moonX = x + Math.cos(orbit) * 330 * size
  const moonY = y + Math.sin(orbit) * 70 * size - 20 * size
  const moon = context.createRadialGradient(moonX + 8 * size, moonY - 9 * size, 1, moonX, moonY, 26 * size)
  moon.addColorStop(0, '#f4fbff')
  moon.addColorStop(0.5, '#a4c4dc')
  moon.addColorStop(1, '#2c4470')
  context.fillStyle = moon
  context.beginPath()
  context.arc(moonX, moonY, 24 * size, 0, TAU)
  context.fill()
}

/* ── Montanhas flutuantes ── */

function paintIsland(context: Context, kind: number) {
  const slim = kind ? 0.74 : 1
  const outline: Point[] = [
    [-150, -36], [-120, -62], [-84, -92], [-46, -128], [-4, -150], [36, -126], [66, -98], [104, -76], [146, -52], [156, -24],
    [120, 10], [92, 52], [72, 98], [44, 128], [22, 186], [6, 204], [-14, 172], [-34, 120], [-66, 92], [-84, 44], [-124, 8],
  ].map(([x, y]) => [x * slim, y * (kind ? 1.08 : 1)] as const)
  const stone = context.createLinearGradient(-150, 0, 160, -40)
  stone.addColorStop(0, '#1a2c54')
  stone.addColorStop(0.55, '#34588a')
  stone.addColorStop(1, '#7cb4d0')
  fillSoft(context, stone, outline)
  context.save()
  context.clip()
  for (let facet = 0; facet < 70; facet += 1) {
    const u = wrap(facet * 0.618) * 2 - 1
    const v = wrap(facet * 0.377)
    const x = u * 150 * slim * (1 - v * 0.62)
    const y = -90 + v * 290
    const wide = 15 + (facet % 5) * 6
    const tall = 26 + (facet % 4) * 15
    context.fillStyle = facet % 3 === 0 ? 'rgba(170,228,255,0.2)' : facet % 3 === 1 ? 'rgba(8,16,52,0.3)' : 'rgba(70,120,190,0.24)'
    context.beginPath()
    context.moveTo(x - wide * 0.5, y - tall * 0.5)
    context.lineTo(x + wide * 0.4, y - tall * 0.36)
    context.lineTo(x + wide * 0.5 - u * 9, y + tall * 0.3)
    context.lineTo(x - u * 14, y + tall * 0.62)
    context.lineTo(x - wide * 0.4 - u * 6, y + tall * 0.2)
    context.fill()
  }
  context.lineWidth = 2
  for (let crack = 0; crack < 9; crack += 1) {
    const x = (-120 + crack * 30) * slim
    context.strokeStyle = 'rgba(6,12,44,0.5)'
    context.beginPath()
    context.moveTo(x, -70)
    for (let step = 1; step <= 6; step += 1) context.lineTo(x * (1 - step * 0.11) + Math.sin(step * 2.3 + crack * 1.7) * 9, -70 + step * 38)
    context.stroke()
  }
  const depth = context.createLinearGradient(0, 0, 0, 200)
  depth.addColorStop(0, 'rgba(10,18,60,0)')
  depth.addColorStop(1, 'rgba(40,150,180,0.6)')
  context.fillStyle = depth
  context.fillRect(-170, 0, 340, 210)
  context.restore()
  // Mata no topo e raízes embaixo.
  for (let tree = 0; tree < 110; tree += 1) {
    const u = wrap(tree * 0.618) * 2 - 1
    const top = -34 - (1 - Math.abs(u) ** 1.5) * 112 * (kind ? 1.08 : 1)
    const row = tree / 110
    const y = lerp(top, Math.max(top + 14, -34 + Math.sin(tree * 1.9) * 12), row ** 0.8)
    const size = 8 + (tree % 5) * 3.4
    context.fillStyle = ['#1c6c78', '#13506a', '#0e3e58', '#26888a'][tree % 4]
    context.beginPath()
    context.ellipse(u * 148 * slim, y, size, size * 0.72, 0, 0, TAU)
    context.ellipse(u * 148 * slim + size * 0.7, y + size * 0.3, size * 0.7, size * 0.55, 0, 0, TAU)
    context.fill()
    context.fillStyle = `rgba(160,255,240,${0.42 * (1 - row)})`
    context.beginPath()
    context.ellipse(u * 148 * slim + size * 0.3, y - size * 0.32, size * 0.5, size * 0.2, 0.3, 0, TAU)
    context.fill()
  }
  context.lineCap = 'round'
  for (let root = 0; root < 18; root += 1) {
    const u = (root / 17) * 2 - 1
    const x = u * 118 * slim
    const y = 40 + (1 - Math.abs(u)) * 110
    context.strokeStyle = root % 2 ? '#1c5a6c' : '#2c8a94'
    context.lineWidth = 2.4
    context.beginPath()
    context.moveTo(x, y - 24)
    context.bezierCurveTo(x + 6, y, x - 8, y + 16, x + Math.sin(root * 2) * 9, y + 26 + (root % 4) * 9)
    context.stroke()
  }
  for (let light = 0; light < 16; light += 1) {
    const u = wrap(light * 0.618) * 2 - 1
    drawGlow(context, u * 124 * slim, -40 - (1 - Math.abs(u)) * 84 + (light % 3) * 30, 14, [CYAN, PINK, LIME][light % 3], 0.95)
  }
}

function drawFalls(context: Context, water: Sprite, x: number, y: number, size: number, floor: number, time: number, kind: number, joy: number) {
  const places = kind ? [-58] : [-88, 74]
  places.forEach((offset, order) => {
    const top = y + (order ? 0 : -4) * size
    const fallX = x + offset * size
    const long = Math.min(floor - top, 360 * size)
    const wide = (order ? 9 : 14) * size
    const flow = context.createLinearGradient(0, top, 0, top + long)
    flow.addColorStop(0, 'rgba(206,250,255,0.9)')
    flow.addColorStop(0.5, 'rgba(126,216,240,0.5)')
    flow.addColorStop(1, 'rgba(120,210,240,0)')
    context.fillStyle = flow
    context.beginPath()
    context.moveTo(fallX - wide * 0.6, top - 18 * size)
    context.lineTo(fallX + wide * 0.6, top - 18 * size)
    context.quadraticCurveTo(fallX + wide * 0.9, top + long * 0.5, fallX + wide * 2, top + long)
    context.lineTo(fallX - wide * 2, top + long)
    context.quadraticCurveTo(fallX - wide * 0.9, top + long * 0.5, fallX - wide * 0.6, top - 18 * size)
    context.fill()
    for (let drop = 0; drop < 11; drop += 1) {
      const life = wrap(time * 0.3 + drop / 11 + order * 0.37)
      const spread = wide * (0.4 + life * 1.3)
      water(context, fallX + Math.sin(drop * 5.1) * spread, top + life ** 1.3 * long, size * (0.5 + life * 0.5), 0, 0.85 * Math.sin(Math.min(1, life + 0.08) * Math.PI))
    }
    for (let mist = 0; mist < 4; mist += 1) {
      const life = wrap(time * 0.12 + mist / 4)
      drawGlow(context, fallX + Math.sin(mist * 4) * 34 * life * size, top + long * (0.86 + life * 0.12), (34 + life * 54) * size, joy > 0.3 ? '#a8fff0' : '#9ad8ee', 0.36 * Math.sin(life * Math.PI), false)
    }
  })
}

function drawFlock(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  context.strokeStyle = 'rgba(190,240,255,0.75)'
  context.lineWidth = 2.2 * scale
  context.lineCap = 'round'
  context.beginPath()
  for (let index = 0; index < 11; index += 1) {
    const row = Math.abs(index - 5)
    const x = (wrap(time * 0.017 - row * 0.014 + 0.3, 1.2) - 0.1) * width
    const y = height * 0.31 + (index - 5) * 9 * scale + Math.sin(time * 0.5 + index * 0.4) * 9
    const flap = Math.sin(time * 4.4 + index) * 6 * scale
    context.moveTo(x - 11 * scale, y - flap)
    context.quadraticCurveTo(x - 4 * scale, y - 3 * scale, x, y)
    context.quadraticCurveTo(x + 4 * scale, y - 3 * scale, x + 11 * scale, y - flap)
  }
  context.stroke()
}

/* ── Terreno ── */

function paintForest(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  ;([[0.74, 0.17, 2.2, '#256a8a'], [0.78, 0.13, 5.1, '#174c6e']] as const).forEach(([base, tall, seed, color]) => {
    context.fillStyle = color
    ridgePath(context, width + 40, height * base, height * tall, seed, 1.4, -40)
    context.fill()
  })
  for (let tree = 0; tree < width / (15 * scale); tree += 1) {
    const x = -30 + tree * 16 * scale
    const y = height * (0.735 + 0.012 * Math.sin(tree * 1.7))
    const size = (22 + (tree % 5) * 7) * scale
    context.fillStyle = tree % 2 ? '#10405c' : '#0c344e'
    context.fillRect(x - 2 * scale, y - size, 4 * scale, size * 1.6)
    context.beginPath()
    context.ellipse(x, y - size, size * 0.85, size * 0.42, 0, 0, TAU)
    context.ellipse(x + size * 0.25, y - size * 1.4, size * 0.55, size * 0.3, 0, 0, TAU)
    context.fill()
    if (tree % 3 === 0) drawGlow(context, x, y - size * 1.05, 13 * scale, [CYAN, VIOLET, PINK][(tree / 3) % 3], 0.9)
  }
}

function paintMeadow(context: Context, { width, height }: LivingSceneViewport) {
  const edge = (x: number) => height * (0.752 + 0.012 * Math.sin(x * 0.006 + 1) + 0.005 * Math.sin(x * 0.021))
  context.beginPath()
  for (let x = -60; x <= width + 70; x += 10) context.lineTo(x, edge(x))
  context.lineTo(width + 70, height)
  context.lineTo(-60, height)
  context.closePath()
  const ground = context.createLinearGradient(0, height * 0.74, 0, height)
  ground.addColorStop(0, '#2a8a94')
  ground.addColorStop(0.12, '#17596e')
  ground.addColorStop(0.5, '#0d3450')
  ground.addColorStop(1, '#081a32')
  context.fillStyle = ground
  context.fill()
  // Riacho luminoso.
  const stream = context.createLinearGradient(0, height * 0.79, 0, height * 0.88)
  stream.addColorStop(0, 'rgba(150,250,255,0.75)')
  stream.addColorStop(1, 'rgba(50,130,210,0.55)')
const banks: Point[] = []
  for (let side = 0; side < 2; side += 1) {
    for (let step = 0; step <= 14; step += 1) {
      const t = side ? 1 - step / 14 : step / 14
      banks.push([width * (0.52 + t * 0.6 + Math.sin(t * 7) * 0.035), height * (0.785 + t * 0.075 + (side ? 1 : -1) * (0.003 + t * 0.022))])
    }
  }
  fillSoft(context, stream, banks)
  for (let tuft = 0; tuft < width / 4; tuft += 1) {
    const x = -60 + tuft * 4.6
    const y = edge(x) + wrap(tuft * 0.618) ** 1.6 * height * 0.2
    context.strokeStyle = [withAlpha('#7af4e4', 0.4), withAlpha('#0a2a44', 0.8), withAlpha('#4aa8d8', 0.4)][tuft % 3]
    context.lineWidth = 1.5
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 1, y - 7, x + Math.sin(tuft) * 6, y - 9 - (tuft % 5) * 2)
    context.stroke()
    if (tuft % 19 === 0) drawGlow(context, x, y - 6, 9, [CYAN, PINK, LIME, VIOLET][(tuft / 19) % 4], 0.8)
  }
}

function paintFront(context: Context, { width, height }: LivingSceneViewport) {
  const edge = (x: number) => height * (0.905 - 0.03 * Math.cos((x / width) * TAU) + 0.008 * Math.sin(x * 0.02))
  context.beginPath()
  for (let x = -80; x <= width + 90; x += 10) context.lineTo(x, edge(x))
  context.lineTo(width + 90, height)
  context.lineTo(-80, height)
  context.closePath()
  const ground = context.createLinearGradient(0, height * 0.86, 0, height)
  ground.addColorStop(0, '#12415a')
  ground.addColorStop(0.3, '#0b2740')
  ground.addColorStop(1, '#050f22')
  context.fillStyle = ground
  context.fill()
  context.strokeStyle = withAlpha(CYAN, 0.55)
  context.lineWidth = 2
  context.beginPath()
  for (let x = -80; x <= width + 90; x += 10) context.lineTo(x, edge(x))
  context.stroke()
  for (let blade = 0; blade < width / 6; blade += 1) {
    const x = -80 + blade * 7
    const y = edge(x) + 2
    context.strokeStyle = blade % 4 ? '#0c2c46' : '#3cb4b4'
    context.lineWidth = 2.4
    context.beginPath()
    context.moveTo(x, y + 6)
    context.quadraticCurveTo(x, y - 8, x + Math.sin(blade * 1.3) * 11, y - 13 - (blade % 6) * 3)
    context.stroke()
  }
}

/** Tufo da copa: folhas miúdas, mais claras do lado da luz. */
const foliage = [0, 1].map((variant) => createSprite(230, 180, (context) => {
  const colors = variant ? ['#3a1f78', '#5c2c98', '#9a48c0', '#e886dc'] : ['#241f6c', '#40349a', '#6c58d0', '#b8a4ff']
  for (let leaf = 0; leaf < 620; leaf += 1) {
    const depth = leaf / 620
    const angle = leaf * 2.39996
    const reach = Math.sqrt(wrap(Math.sin(leaf * 12.99) * 4375.5)) * (0.94 + 0.12 * Math.sin(angle * 5 + variant * 2))
    const x = Math.cos(angle) * reach * 98
    const y = Math.sin(angle) * reach * 70
    const bright = clamp(0.42 + x / 420 - y / 170 + (depth - 0.5) * 0.7 + Math.sin(leaf * 7.1) * 0.12)
    context.fillStyle = colors[Math.min(3, Math.floor(bright * 4))]
    context.save()
    context.translate(x, y)
    context.rotate(angle * 1.7)
    context.beginPath()
    context.ellipse(0, 0, 9, 4.2, 0, 0, TAU)
    context.fill()
    context.restore()
  }
}))

/** Árvore-mãe: tronco trançado e cortinas de fios de luz. */
function drawTree(context: Context, { width, height }: LivingSceneViewport, strands: ReadonlyArray<{ place: number; long: number; phase: number }>, time: number, scale: number, glow: number, offset: number) {
  const x = width * 0.16 + offset
  const base = height * 0.895
  const size = scale * (width < height ? 0.86 : 1.06)
  const at = (px: number, py: number): Point => [x + px * size, base + py * size]
  const light = clamp(glow, 0.12, 1.6)
  drawGlow(context, x, base - 370 * size, 330 * size, VIOLET, 0.42 * light)

  const wood = context.createLinearGradient(x - 60 * size, 0, x + 80 * size, 0)
  wood.addColorStop(0, '#1a1848')
  wood.addColorStop(0.55, '#4a3c8c')
  wood.addColorStop(1, '#9a88e0')
  const limb = (points: Point[], thick: number, thin: number) => {
    tubePath(context, points, (index) => lerp(thick, thin, index / (points.length - 1)) * size)
    context.fillStyle = wood
    context.fill()
  }
  limb([at(-120, 14), at(-62, -8), at(-26, -60), at(-22, -150), at(-6, -230)], 15, 22)
  limb([at(128, 16), at(70, -6), at(32, -56), at(20, -140), at(4, -230)], 15, 20)
  limb([at(0, 12), at(4, -80), at(-6, -160), at(2, -240), at(0, -300)], 42, 24)
  const boughs: Point[][] = [
    [at(0, -260), at(-46, -330), at(-120, -372), at(-196, -376)],
    [at(0, -270), at(-24, -360), at(-70, -430), at(-128, -468)],
    [at(0, -280), at(14, -370), at(8, -450), at(-10, -512)],
    [at(0, -270), at(40, -354), at(96, -414), at(156, -444)],
    [at(0, -255), at(60, -316), at(134, -350), at(214, -346)],
  ]
  boughs.forEach((bough) => limb(bough, 20, 4))
  context.strokeStyle = withAlpha('#ffc4f4', 0.35 + 0.45 * Math.min(1, light))
  context.lineWidth = 2.4 * size
  context.beginPath()
  for (let vein = 0; vein < 4; vein += 1) {
    const side = -18 + vein * 13
    context.moveTo(...at(side * 1.6, 6))
    context.bezierCurveTo(...at(side + 14 * Math.sin(vein), -90), ...at(side * 0.4 - 10, -180), ...at(side * 0.7, -286))
  }
  context.stroke()

  // Copa em nuvens de folhas luminosas.
  const crown: Array<[number, number, number]> = [[-190, -392, 62], [-122, -478, 70], [-12, -528, 84], [104, -482, 74], [212, -372, 66], [-62, -420, 78], [58, -420, 78], [148, -426, 60]]
  crown.forEach(([px, py, reach], index) => {
    const [cx, cy] = at(px + Math.sin(time * 0.6 + index) * 4, py + Math.cos(time * 0.5 + index) * 3)
    foliage[index % 2](context, cx, cy, (reach / 80) * size, Math.sin(time * 0.5 + index) * 0.03)
    drawGlow(context, cx + 12 * size, cy - 14 * size, reach * 1.15 * size, index % 2 ? PINK : VIOLET, 0.34 * light)
  })
  context.lineCap = 'round'
  strands.forEach((strand, index) => {
    const u = strand.place * 2 - 1
    const [topX, topY] = at(u * 236, -338 - (1 - u * u) * 92)
    const long = (90 + strand.long * 190) * size
    const sway = Math.sin(time * 0.9 + strand.phase + u * 2) * 15 * size
    const color = ['#ffb4ec', '#c8a0ff', '#a4f4ff'][index % 3]
    context.strokeStyle = withAlpha(color, clamp(0.28 + light * 0.4))
    context.lineWidth = 2 * size
    context.beginPath()
    context.moveTo(topX, topY)
    context.bezierCurveTo(topX + sway * 0.2, topY + long * 0.35, topX + sway * 0.5, topY + long * 0.7, topX + sway, topY + long)
    context.stroke()
    const run = wrap(time * 0.22 + strand.phase)
    drawGlow(context, topX + sway * run * run, topY + long * run, 11 * size, color, Math.sin(run * Math.PI) * light)
    drawGlow(context, topX + sway, topY + long, 14 * size, color, 0.85 * Math.min(1, light))
  })
}

/* ── Vida ── */

function drawSpirit(context: Context, x: number, y: number, scale: number, color: string, time: number, energy: number) {
  const beat = Math.sin(time * 1.9)
  const wide = (25 - beat * 3.4) * scale
  const tall = (20 + beat * 4) * scale
  drawGlow(context, x, y, 62 * scale, color, 0.5 * energy)
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 0.6) * 0.18)
  context.lineCap = 'round'
  for (let thread = 0; thread < 7; thread += 1) {
    const side = (thread - 3) / 3
    const curl = Math.sin(time * 1.9 - 0.9 + thread * 0.8) * 7 * scale
    context.strokeStyle = withAlpha(color, 0.65 * energy)
    context.lineWidth = 1.4 * scale
    context.beginPath()
    context.moveTo(side * wide * 0.7, 0)
    context.bezierCurveTo(side * wide * 0.7 + curl, 18 * scale, side * wide * 0.4 - curl, 34 * scale, side * wide * 0.6 + curl, (44 + (thread % 3) * 12) * scale)
    context.stroke()
  }
  const dome = context.createLinearGradient(0, -tall, 0, 6 * scale)
  dome.addColorStop(0, `rgba(255,255,255,${0.95 * energy})`)
  dome.addColorStop(1, withAlpha(color, 0.32 * energy))
  context.fillStyle = dome
  context.beginPath()
  context.moveTo(-wide, 2 * scale)
  context.bezierCurveTo(-wide, -tall * 1.25, wide, -tall * 1.25, wide, 2 * scale)
  for (let hem = 4; hem > 0; hem -= 1) context.quadraticCurveTo(-wide + (hem - 0.5) * wide * 0.5, 8 * scale, -wide + (hem - 1) * wide * 0.5, 2 * scale)
  context.fill()
  context.restore()
}

/** Plantas que abrem e acendem: cogumelo, broto em espiral, flor e leque. */
function drawPlant(context: Context, x: number, y: number, scale: number, kind: number, open: number, time: number) {
  const sway = Math.sin(time * 0.8) * 0.05
  const color = [CYAN, LIME, PINK, VIOLET][kind]
  context.save()
  context.translate(x, y)
  context.rotate(sway)
  context.scale(scale, scale)
  context.lineCap = 'round'
  if (kind === 0) {
    ;[[0, 92, 46], [-34, 54, 27], [32, 62, 31]].forEach(([px, tall, wide], index) => {
      const height = tall * (0.8 + open * 0.2)
      taper(context, '#3a86a4', px, 6, 7, px + 3, -height, 4.5)
      const cap = context.createLinearGradient(0, -height - wide * 0.6, 0, -height + 6)
      cap.addColorStop(0, '#e2fffb')
      cap.addColorStop(0.4, '#3fc4c4')
      cap.addColorStop(1, '#1d5a86')
      const spread = wide * (0.66 + open * 0.34)
      context.fillStyle = cap
      context.beginPath()
      context.moveTo(px - spread, -height + 5)
      context.bezierCurveTo(px - spread * 0.9, -height - wide * 0.85, px + spread * 0.9, -height - wide * 0.85, px + spread, -height + 5)
      context.quadraticCurveTo(px, -height + 13, px - spread, -height + 5)
      context.fill()
      context.fillStyle = 'rgba(232,255,250,0.85)'
      context.beginPath()
      for (let dot = 0; dot < 4; dot += 1) context.ellipse(px + (dot - 1.5) * spread * 0.4, -height - wide * (0.18 + (dot % 2) * 0.16), 3.4, 2.4, 0, 0, TAU)
      context.fill()
      drawGlow(context, px, -height + 5, wide * 1.7, color, 0.65 * open - index * 0.05)
    })
  } else if (kind === 1) {
    // Broto que desenrola conforme acende.
    for (const side of [-1, 0.5, 1.3]) {
      const tall = 100 - Math.abs(side) * 24
      const points: Point[] = [[side * 6, 6], [side * 14, -tall * 0.5], [side * 20, -tall]]
      const turns = lerp(5.6, 2.2, clamp(open))
      const face = side < 0 ? -1 : 1
      for (let step = 1; step <= 16; step += 1) {
        const angle = (step / 16) * turns
        const reach = 23 * (1 - (step / 16) * 0.8)
        points.push([side * 20 + face * (23 - Math.cos(angle) * reach), -tall - Math.sin(angle) * reach])
      }
      tubePath(context, points, (index) => 6.5 * (1 - index / 21) + 1)
      context.fillStyle = '#2c8a78'
      context.fill()
      context.strokeStyle = withAlpha(color, clamp(0.2 + open * 0.7))
      context.lineWidth = 2
      context.beginPath()
      points.forEach(([px, py]) => context.lineTo(px, py))
      context.stroke()
      const tip = points[points.length - 1]
      drawGlow(context, tip[0], tip[1], 38, color, 0.8 * open)
    }
  } else if (kind === 2) {
    taper(context, '#2a6a80', 0, 6, 5, 4, -66, 3.4)
    context.translate(4, -68)
    for (let petal = 0; petal < 9; petal += 1) {
      const angle = -Math.PI / 2 + ((petal - 4) / 4) * 1.7 * clamp(open, 0.08, 1.2)
      const tipX = Math.cos(angle) * 50
      const tipY = Math.sin(angle) * 50
      fillSoft(context, petal % 2 ? '#e060b8' : '#a848b4', [[0, 0], [tipX * 0.5 - tipY * 0.2, tipY * 0.5 + tipX * 0.2], [tipX, tipY], [tipX * 0.5 + tipY * 0.2, tipY * 0.5 - tipX * 0.2]])
      drawGlow(context, tipX, tipY, 13, '#ffd0f4', 0.8 * open)
    }
    drawGlow(context, 0, -12, 58, color, 0.8 * open)
  } else {
    for (let leaf = 0; leaf < 7; leaf += 1) {
      const angle = -Math.PI / 2 + ((leaf - 3) / 3) * 1.15 * (0.35 + open * 0.65)
      const long = 104 - Math.abs(leaf - 3) * 11
      const tipX = Math.cos(angle) * long
      const tipY = Math.sin(angle) * long
      fillSoft(context, leaf % 2 ? '#2c3f92' : '#4a4ab4', [[0, 6], [tipX * 0.5 - tipY * 0.13, tipY * 0.5 + tipX * 0.13], [tipX, tipY], [tipX * 0.5 + tipY * 0.13, tipY * 0.5 - tipX * 0.13]])
      context.strokeStyle = withAlpha('#d8b8ff', clamp(0.2 + open * 0.65))
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(0, 4)
      context.lineTo(tipX * 0.94, tipY * 0.94)
      context.stroke()
      drawGlow(context, tipX, tipY, 17, color, 0.75 * open)
    }
  }
  context.restore()
}

/** Bicho de seis patas, com galhada de luz. */
function drawGrazer(context: Context, phase: number, feed: number, time: number) {
  const body = '#7fa8dc'
  const leg = (x: number, y: number, offset: number, near: boolean, bend: number) => {
    const place = wrap(phase + offset)
    const stride = 19
    const footX = x + (place < 0.6 ? lerp(stride, -stride, place / 0.6) : lerp(-stride, stride, smoothstep((place - 0.6) / 0.4)))
    const footY = place < 0.6 ? 0 : -Math.sin(((place - 0.6) / 0.4) * Math.PI) * 15
    const color = near ? body : '#3d5c9c'
    const [kneeX, kneeY] = joint(x, y, footX, footY - 6, 52, 58, bend)
    taper(context, color, x, y, 18, kneeX, kneeY, 8)
    taper(context, color, kneeX, kneeY, 8, footX, footY - 6, 5)
    taper(context, '#8ff4ec', footX - 2, footY - 4, 4, footX + 6, footY - 3, 3.4)
  }
  const hips: Array<[number, number, number, number]> = [[-78, -100, 0, -1], [-6, -98, 0.34, 1], [58, -104, 0.67, 1]]
  hips.forEach(([x, y, offset, bend]) => leg(x + 9, y, offset + 0.5, false, bend))
  const headX = lerp(152, 146, feed)
  const headY = lerp(-206, -44, feed) + Math.sin(time * (feed > 0.5 ? 4 : 0.9)) * 2.5
  const tail = Math.sin(time * 1.6) * 14
  const spine: Point[] = [[-158, -86 + tail], [-134, -112 + tail * 0.4], [-104, -120], [-62, -122], [-10, -118], [44, -124], [80, -140], [lerp(114, 122, feed), lerp(-174, -112, feed)], [headX - 12, headY + 4]]
  const radii = [2, 7, 24, 33, 32, 34, 27, 16, 12]
  tubePath(context, spine, (index) => radii[index])
  context.fillStyle = body
  context.fill()
  context.save()
  context.clip()
  tubePath(context, spine, (index) => radii[index], 0.75, 0.5)
  context.fillStyle = '#40589e'
  context.fill()
  tubePath(context, spine, (index) => radii[index], -0.85, 0.35)
  context.fillStyle = '#cfe6f4'
  context.fill()
  for (let mark = 0; mark < 15; mark += 1) {
    const index = 1 + (mark % 7)
    context.fillStyle = `rgba(130,255,240,${0.55 + 0.4 * Math.sin(time * 1.8 - mark)})`
    context.beginPath()
    context.ellipse(spine[index][0] + (mark % 3) * 13, spine[index][1] - 8 + (mark % 4) * 7, 5, 3, 0.4, 0, TAU)
    context.fill()
  }
  context.restore()
  hips.forEach(([x, y, offset, bend]) => leg(x, y, offset, true, bend))
  context.save()
  context.translate(headX, headY)
  context.rotate(lerp(0.2, 1, feed))
  context.strokeStyle = '#a4fff2'
  context.lineCap = 'round'
  for (const side of [0, 1]) {
    context.lineWidth = side ? 5 : 3.6
    context.beginPath()
    context.moveTo(-6, -8)
    context.bezierCurveTo(-24 - side * 8, -34, -14 + side * 14, -60, 6 + side * 16, -78)
    context.moveTo(-16 - side * 3, -34)
    context.quadraticCurveTo(-34, -48, -36 + side * 6, -66)
    context.moveTo(-12 + side * 6, -52)
    context.quadraticCurveTo(12, -56, 22 + side * 8, -48)
    context.stroke()
  }
  fillSoft(context, body, [[-20, -8], [0, -15], [22, -9], [46, 1], [48, 10], [24, 12], [-6, 14], [-20, 8]])
  fillSoft(context, '#40589e', [[-20, -8], [-34, -20], [-26, -4]])
  context.fillStyle = '#eafffb'
  context.beginPath()
  context.arc(12, -2, 3.6, 0, TAU)
  context.fill()
  context.fillStyle = '#0a1430'
  context.beginPath()
  context.arc(13, -2, 2.2, 0, TAU)
  context.fill()
  context.restore()
}

const SADDLE: Pose = { lean: 0.55, hip: 0, armL: [1.25, 0.35], armR: [1.05, 0.4], legL: [1.05, -1.5], legR: [0.95, -1.4] }

/** Planador vivo: asas em folha com nervuras acesas, cauda em fitas e alguém na sela. */
function drawGlider(context: Context, time: number, variant: number, joy: number) {
  const lift = Math.sin(time * 1.9) * (0.42 + Math.min(0.3, joy * 0.2))
  const tone = variant ? '#7a3a9c' : '#1f5fa8'
  const light = variant ? '#f08ad8' : '#4fd4e8'
  const vein = variant ? 'rgba(255,214,250,0.8)' : 'rgba(200,255,250,0.8)'
  const wing = (near: number, shoulder: number, size: number, delay: number) => {
    const beat = near > 0 ? Math.sin(time * 1.9 - delay) * 0.42 : lift
    const wristX = shoulder + (near > 0 ? 6 : 26) * size
    const wristY = near > 0 ? (74 - beat * 118) * size : (-64 - beat * 50) * size
    const tipX = shoulder - (near > 0 ? 176 : 104) * size
    const tipY = near > 0 ? (156 - beat * 250) * size : (-196 - beat * 60) * size
    const membrane = context.createLinearGradient(shoulder, 0, tipX, tipY)
    membrane.addColorStop(0, near > 0 ? tone : shade(tone, -0.4))
    membrane.addColorStop(0.65, near > 0 ? light : shade(light, -0.35))
    membrane.addColorStop(1, near > 0 ? '#f4fffb' : shade(light, 0.1))
    const outline: Point[] = [[shoulder + 22, -4], [wristX + 16, wristY * 0.6], [wristX, wristY], [(wristX + tipX) / 2 + 14 * size, (wristY + tipY) / 2 + near * 10], [tipX, tipY], [tipX + 16 * size, tipY * 0.76], [(tipX + shoulder) / 2 - 38 * size, (wristY + tipY) * 0.3], [shoulder - 70 * size, near * 14], [shoulder - 20, 2]]
    softPath(context, outline)
    context.fillStyle = membrane
    context.fill()
    context.save()
    context.clip()
    context.strokeStyle = vein
    context.lineWidth = 2.6
    context.beginPath()
    for (let rib = 0; rib < 7; rib += 1) {
      const t = rib / 6
      context.moveTo(shoulder + 10, 0)
      context.quadraticCurveTo(wristX * 0.6 + shoulder * 0.4 - t * 40, wristY * (0.9 - t * 0.5), lerp(tipX, shoulder - 90 * size, t), lerp(tipY, near * 16, t))
    }
    context.stroke()
    context.fillStyle = 'rgba(255,255,255,0.75)'
    context.beginPath()
    for (let spot = 1; spot < 6; spot += 1) {
      const t = spot / 6
      context.moveTo(lerp(wristX, tipX, t) + 7, lerp(wristY, tipY, t) * 0.88)
      context.arc(lerp(wristX, tipX, t), lerp(wristY, tipY, t) * 0.88, 5 * size, 0, TAU)
    }
    context.fill()
    context.restore()
  }
  wing(-1, -30, 0.72, 0.5)
  wing(-1, 48, 1, 0)

  for (let ribbon = 0; ribbon < 3; ribbon += 1) {
    const points: Point[] = []
    for (let step = 0; step <= 14; step += 1) {
      const t = step / 14
      points.push([-96 - t * (210 + ribbon * 22), (ribbon - 1) * 9 * (1 + t * 3) + Math.sin(t * 6 - time * 3.2 + ribbon * 0.7) * 24 * t])
    }
    tubePath(context, points, (index) => 6.5 * (1 - index / 15) + 1.2)
    context.fillStyle = ribbon % 2 ? light : tone
    context.fill()
  }
  const spine: Point[] = [[-122, 4], [-80, 2], [-30, -2], [24, -2], [70, -10], [108, -26], [136, -34]]
  const radii = [5, 16, 26, 29, 23, 15, 13]
  tubePath(context, spine, (index) => radii[index])
  context.fillStyle = tone
  context.fill()
  context.save()
  context.clip()
  tubePath(context, spine, (index) => radii[index], -0.75, 0.45)
  context.fillStyle = shade(light, 0.35)
  context.fill()
  context.restore()
  for (const side of [0, 1]) {
    context.strokeStyle = side ? light : shade(light, -0.3)
    context.lineWidth = 4
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(134, -44)
    context.bezierCurveTo(122, -76 - side * 8, 92 - side * 12, -84, 70 - side * 10, -78 + Math.sin(time * 2.4 + side) * 8)
    context.stroke()
  }
  fillSoft(context, tone, [[118, -44], [140, -52], [168, -42], [190, -28], [184, -20], [158, -18], [128, -20]])
  fillSoft(context, shade(light, 0.35), [[150, -22], [186, -24], [178, -17], [156, -15], [132, -18]])
  context.fillStyle = '#fffbe0'
  context.beginPath()
  context.ellipse(153, -36, 6.5, 5, 0.2, 0, TAU)
  context.fill()
  context.fillStyle = '#0a1430'
  context.beginPath()
  context.arc(155, -36, 3, 0, TAU)
  context.fill()

  // Sela, rédeas e a pessoa inclinada para a frente.
  fillSoft(context, '#8a4a2a', [[-18, -26], [6, -34], [40, -30], [46, -20], [10, -20], [-14, -16]])
  const flutter = Math.sin(time * 7) * 6
  fillSoft(context, variant ? '#ffd05a' : '#ff8a3d', [[30, -84], [20, -76], [-18, -84 + flutter * 0.5], [-66, -92 + flutter], [-70, -80 + flutter], [-20, -70 + flutter * 0.4], [22, -66]])
  const cheer = clamp(joy - 0.35)
  const pose: Pose = { ...SADDLE, lean: lerp(0.55, 0.2, cheer), armL: [lerp(1.25, 2.8, cheer) + Math.sin(time * 6) * 0.2 * cheer, 0.3] }
  drawFigure(context, 8, 22, 112, pose, { skin: variant ? '#d9a273' : '#8a5836', hair: variant ? '#c8642c' : '#1c1512', shirt: variant ? '#2f8f8a' : '#e8dcc0', shorts: '#4a3428', socks: '#6a4630', shoes: '#2a1a14', sleeve: 'long' }, 1)
  context.strokeStyle = '#ffe0b0'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(66, -52)
  context.quadraticCurveTo(100, -34, 140, -26)
  context.stroke()
  wing(1, -26, 0.7, 0.5)
  wing(1, 40, 0.94, 0)
}
