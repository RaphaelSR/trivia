import {
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  ridgePath,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]

const LEAVES = ['#1f5a3c', '#2f7d4a', '#4c9d54', '#78bd5f', '#b2dc7c']
const MOSS = ['#2d5f3b', '#44824a', '#649f55', '#8dbd66', '#c0dc8c']
const HORIZON = 0.6

/** Floresta antiga: guardião de musgo, dragão de água, loba gigante e espíritos de semente. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 40)
    const meadow = createLayer(paintMeadow, 40)
    const trees = createLayer(paintNearTrees, 40)
    const guardian = createGuardian()
    const canopy = [11, 23, 37].map((seed) => createSprite(330, 210, (context) => {
      paintLeaves(context, createNoise(seed), 0, 0, 140, 78, 330, 11, LEAVES)
    }))
    const bush = createSprite(300, 170, (context) => paintLeaves(context, createNoise(71), 0, 20, 125, 55, 260, 9, MOSS))
    const boughs = Array.from({ length: 11 }, (_, index) => ({ x: index / 10, y: random(), size: 0.75 + random() * 0.55, phase: random() * TAU }))
    const blades = Array.from({ length: 520 }, () => ({ x: random(), y: random(), tall: 0.7 + random() * 0.7, lean: random() - 0.5 }))
    const front = Array.from({ length: 210 }, (_, index) => ({ x: (index + random()) / 210, tall: 0.6 + random() * 0.8, lean: random() - 0.5 }))
    const flowers = Array.from({ length: 34 }, (_, index) => ({
      x: random(), y: random(), color: ['#ffffff', '#ff9fb8', '#ffd45e', '#c7a5ff', '#ff8a5c'][index % 5], phase: random() * TAU,
    }))
    const spirits = Array.from({ length: 11 }, (_, index) => ({ phase: random() * TAU, size: 0.8 + random() * 0.45, leaf: index > 5 }))
    const fluffs = Array.from({ length: 13 }, () => ({ x: random(), phase: random() * TAU, size: 0.75 + random() * 0.7, speed: 0.012 + random() * 0.02 }))
    const motes = Array.from({ length: 46 }, () => ({ x: random(), y: random(), phase: random() * TAU, speed: 0.01 + random() * 0.025, size: 3 + random() * 6 }))
    const rain = Array.from({ length: 120 }, () => ({ x: random(), y: random(), speed: 0.75 + random() * 0.5 }))
    const leaves = createFalling({
      random, count: 46, flip: true, speed: [0.03, 0.08], sway: 0.035, size: [0.7, 1.7], wind: 0.025,
      draw(context, index) {
        context.fillStyle = ['#9bcf6a', '#ffb4c8', '#5fae5b', '#ffd0dc', '#e9c65a'][index % 5]
        context.beginPath()
        context.moveTo(-7, 0)
        context.quadraticCurveTo(0, -6, 8, 0)
        context.quadraticCurveTo(0, 5, -7, 0)
        context.fill()
      },
    })

    let time = 0
    let joy = 0
    let shy = 0
    let bloom = 0
    let shower = 0
    let dragon = 2.5
    let rider = 1.2

    return {
      resize() {},
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4.5)
        shy = Math.max(0, shy - delta / 3)
        bloom += ((joy > 0 ? 1 : 0.25) - bloom) * (1 - Math.exp(-1.6 * delta))
        const wet = Math.max(shy > 0 ? 1 : 0, smoothstep((Math.sin(time * 0.16 + 4.2) - 0.45) * 3))
        shower += (wet - shower) * (1 - Math.exp(-1.4 * delta))
        dragon += delta
        if (dragon > 25) dragon = 0
        rider += delta
        if (rider > 13.5) {
          rider = 0
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.2, intensity: 0.18 })
        }
        fluffs.forEach((fluff) => { fluff.x = wrap(fluff.x + fluff.speed * delta * (1 + joy) + 0.05, 1.1) - 0.05 })
        motes.forEach((mote) => { mote.y = wrap(mote.y - mote.speed * delta) })
        rain.forEach((drop) => { drop.y = wrap(drop.y + drop.speed * delta) })
        leaves.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') leaves.gust()
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'game-end' ? 2.4 : 1
          leaves.gust()
          if (dragon > 13) dragon = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.6, intensity: 0.4 })
        }
        if (moment === 'wrong') shy = 1
      },
      render(context, viewport) {
        const { width, height } = viewport
        const portrait = height > width
        const scale = viewportScale(viewport)
        const breeze = Math.sin(time * 0.13)
        const happy = clamp(joy * 2)

        backdrop.draw(context, viewport, breeze * 6)
        drawRays(context, viewport, time, 0.55 + happy * 0.3 - shower * 0.3)
        const stroll = wrap(time * 0.0125 + 0.3, 1.3) - 0.15
        drawWalkingHouse(context, stroll * width, height * (HORIZON + 0.025), (portrait ? 0.62 : 0.92) * scale, time)
        meadow.draw(context, viewport, breeze * 12)
        drawStream(context, viewport, time)
        drawMeadowGrass(context, viewport, blades, time, scale)
        flowers.forEach((flower) => {
          const depth = flower.y
          drawFlower(context, flower.x * width + Math.sin(time * 1.4 + flower.phase) * 3, height * lerp(HORIZON + 0.06, 0.93, depth), (3 + depth * 7) * scale * (0.7 + bloom * 0.6), flower.color)
        })

        guardian(context, width * (portrait ? 0.62 : 0.7), height * (portrait ? 0.8 : 0.86), (portrait ? 0.86 : 1.12) * scale, time, happy, shy, bloom)
        drawWaterDragon(context, viewport, dragon, scale, time)
        trees.draw(context, viewport, breeze * 18)

        // Espíritos nas raízes, nos galhos e no chão; metade leva folha de guarda-chuva.
        const spots: Point[] = portrait
          ? [[0.09, 0.42], [0.2, 0.83], [0.92, 0.36], [0.34, 0.87], [0.93, 0.8], [0.06, 0.88], [0.5, 0.9], [0.68, 0.89], [0.15, 0.93], [0.82, 0.92], [0.42, 0.79]]
          : [[0.052, 0.36], [0.155, 0.8], [0.945, 0.3], [0.21, 0.86], [0.905, 0.79], [0.045, 0.83], [0.31, 0.9], [0.47, 0.88], [0.115, 0.93], [0.86, 0.93], [0.54, 0.94]]
        spirits.forEach((spirit, index) => {
          const [u, v] = spots[index]
          drawSpirit(context, u * width, v * height, 58 * spirit.size * scale, time + spirit.phase * 3, happy, shower, spirit.leaf, index)
        })

        const run = rider / 7.5
        if (run < 1) {
          drawWolfRider(context, lerp(-0.25, 1.25, run) * width, height * (portrait ? 0.86 : 0.87), (portrait ? 0.92 : 1.2) * scale, rider * 8.6)
        }

        const sway = 5 * scale
        ;[0.06, 0.4, 0.62, 0.97].forEach((x, index) => {
          bush(context, x * width, height + 6 * scale, scale * (1.05 + (index % 2) * 0.25), Math.sin(time * 1.2 + index) * 0.02)
        })
        fluffs.forEach((fluff, index) => {
          if (index > 13 * viewport.density) return
          const hop = Math.abs(Math.sin(time * 4.2 + fluff.phase))
          drawFluff(context, fluff.x * width, height * 0.93 - hop * (13 + happy * 30) * scale, 15 * fluff.size * scale, hop, time + fluff.phase, shy)
        })
        drawFrontGrass(context, viewport, front, time, scale)

        boughs.forEach((bough, index) => {
          canopy[index % 3](
            context,
            bough.x * width + Math.sin(time * 0.7 + bough.phase) * sway,
            lerp(-16, 34, bough.y) * scale,
            bough.size * scale * (portrait ? 0.8 : 1.15),
            Math.sin(time * 0.9 + bough.phase) * 0.035,
          )
        })

        motes.forEach((mote, index) => {
          if (index > 46 * viewport.density) return
          const pulse = 0.5 + Math.sin(time * 1.6 + mote.phase) * 0.5
          drawGlow(context, (mote.x + Math.sin(time * 0.4 + mote.phase) * 0.03) * width, mote.y * height, mote.size * scale * (1.4 + happy), '#fff6b0', pulse * 0.9)
        })
        if (shower > 0.02) {
          context.strokeStyle = `rgba(235,250,255,${shower * 0.62})`
          context.lineWidth = 1.5 * scale
          context.lineCap = 'round'
          context.beginPath()
          rain.forEach((drop, index) => {
            if (index > 120 * viewport.density) return
            const x = wrap(drop.x - drop.y * 0.08) * width
            const y = drop.y * height * 1.1 - 30
            context.moveTo(x, y)
            context.lineTo(x - 3 * scale, y + 26 * scale)
          })
          context.stroke()
        }
        leaves.draw(context, viewport)
      },
    }
  },
}

/* ── Pincel ───────────────────────────────────────────────────────────────── */

function createNoise(seed: number) {
  let state = seed * 7919 + 17
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

/** Folhagem em pinceladas: escuras embaixo, claras em cima, do lado do sol. */
function paintLeaves(context: Context, random: () => number, x: number, y: number, radiusX: number, radiusY: number, count: number, size: number, colors: readonly string[]) {
  for (let index = 0; index < count; index += 1) {
    const light = index / count
    const angle = random() * TAU
    const reach = Math.sqrt(random()) * (1 - light * 0.24)
    const px = x + Math.cos(angle) * reach * radiusX - light * radiusX * 0.1
    const py = y + Math.sin(angle) * reach * radiusY - light * radiusY * 0.24
    const tone = clamp(light * 0.9 + (random() - 0.5) * 0.3, 0, 0.999)
    context.fillStyle = colors[Math.floor(tone * colors.length)]
    context.beginPath()
    context.ellipse(px, py, size * (0.7 + random() * 0.6), size * (0.32 + random() * 0.3), (random() - 0.5) * 2.2, 0, TAU)
    context.fill()
  }
}

function paintTrunk(context: Context, random: () => number, x: number, base: number, top: number, wide: number, color: string, detail: number) {
  const outline = () => {
    context.beginPath()
    context.moveTo(x - wide * 1.25, base + wide * 0.16)
    context.bezierCurveTo(x - wide * 0.62, base - wide * 0.1, x - wide * 0.52, base - wide * 0.75, x - wide * 0.44, lerp(base, top, 0.5))
    context.bezierCurveTo(x - wide * 0.38, lerp(base, top, 0.75), x - wide * 0.55, top + wide * 0.3, x - wide * 0.85, top)
    context.lineTo(x + wide * 0.85, top)
    context.bezierCurveTo(x + wide * 0.5, top + wide * 0.3, x + wide * 0.36, lerp(base, top, 0.75), x + wide * 0.44, lerp(base, top, 0.5))
    context.bezierCurveTo(x + wide * 0.5, base - wide * 0.75, x + wide * 0.68, base - wide * 0.12, x + wide * 1.35, base + wide * 0.18)
    context.bezierCurveTo(x + wide * 0.7, base + wide * 0.2, x + wide * 0.5, base + wide * 0.02, x + wide * 0.3, base + wide * 0.24)
    context.bezierCurveTo(x + wide * 0.1, base, x - wide * 0.1, base + wide * 0.02, x - wide * 0.34, base + wide * 0.26)
    context.bezierCurveTo(x - wide * 0.5, base + wide * 0.04, x - wide * 0.8, base + wide * 0.14, x - wide * 1.25, base + wide * 0.16)
    context.closePath()
  }
  context.save()
  outline()
  const body = context.createLinearGradient(x - wide * 0.6, 0, x + wide * 0.6, 0)
  body.addColorStop(0, shade(color, 0.3))
  body.addColorStop(0.35, color)
  body.addColorStop(1, shade(color, -0.42))
  context.fillStyle = body
  context.fill()
  context.clip()
  context.lineCap = 'round'
  for (let index = 0; index < 60 * detail; index += 1) {
    const side = random() * 2 - 1
    const start = random()
    const px = x + side * wide * 0.5
    const py = lerp(top, base, start)
    context.strokeStyle = random() < 0.6 ? withAlpha(shade(color, -0.55), 0.38) : withAlpha(shade(color, 0.45), 0.36)
    context.lineWidth = wide * (0.012 + random() * 0.03)
    context.beginPath()
    context.moveTo(px, py)
    context.bezierCurveTo(px + side * 6, py + wide * 0.4, px - side * 6, py + wide * 0.7, px + side * wide * 0.12 * start, py + wide * (0.8 + random()))
    context.stroke()
  }
  for (let index = 0; index < 5 * detail; index += 1) {
    const py = lerp(top, base, 0.15 + random() * 0.8)
    paintLeaves(context, random, x - wide * (0.42 - random() * 0.5), py, wide * 0.24, wide * 0.3, 70, wide * 0.045, MOSS)
  }
  context.restore()
}

/* ── Fundo ────────────────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  const random = createNoise(5)
  fillGradient(context, -40, 0, width + 80, height, [[0, '#86cfd2'], [0.3, '#c9eedd'], [0.58, '#fbf7cf'], [1, '#b9dd9a']])
  const glow = context.createRadialGradient(width * 0.4, height * 0.24, 0, width * 0.4, height * 0.24, height * 0.7)
  glow.addColorStop(0, 'rgba(255,253,226,0.98)')
  glow.addColorStop(0.35, 'rgba(255,250,205,0.6)')
  glow.addColorStop(1, 'rgba(255,250,205,0)')
  context.fillStyle = glow
  context.fillRect(-40, 0, width + 80, height)
  ;[[0.62, 0.3, 1.2, '#a9d8c4'], [0.63, 0.2, 3.8, '#8cc7a8'], [0.65, 0.13, 6.4, '#74b68c']].forEach(([base, tall, seed, color]) => {
    ridgePath(context, width + 40, height * Number(base), height * Number(tall), Number(seed), 1.2, -40)
    context.fillStyle = String(color)
    context.fill()
  })
  const unit = height / 720
  ;[0.17, 0.27, 0.52, 0.6, 0.83, 0.99, 0.02].forEach((u, index) => {
    const tone = index % 2 ? '#8fc0a4' : '#a5cfb2'
    const x = u * width
    const wide = (34 + (index % 3) * 14) * unit
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(x - wide * 1.1, height * 0.64)
    context.quadraticCurveTo(x - wide * 0.4, height * 0.58, x - wide * 0.4, height * 0.2)
    context.lineTo(x - wide * 0.8, -10)
    context.lineTo(x + wide * 0.8, -10)
    context.lineTo(x + wide * 0.4, height * 0.2)
    context.quadraticCurveTo(x + wide * 0.4, height * 0.58, x + wide * 1.1, height * 0.64)
    context.fill()
    paintLeaves(context, random, x, height * 0.04, 150 * unit, 70 * unit, 130, 13 * unit, ['#86bb9b', '#98cba6', '#b4dcb2', '#d2edc2'])
  })
  for (let index = 0; index < 13; index += 1) {
    paintLeaves(context, random, (index / 12) * width, height * 0.62, 78 * unit, 34 * unit, 90, 9 * unit, ['#5f9f76', '#76b584', '#97cb90', '#c0e3a4'])
  }
}

function paintMeadow(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * HORIZON
  context.save()
  context.beginPath()
  context.moveTo(-40, top + height * 0.02)
  context.bezierCurveTo(width * 0.2, top - height * 0.03, width * 0.35, top + height * 0.05, width * 0.55, top + height * 0.015)
  context.bezierCurveTo(width * 0.75, top - height * 0.03, width * 0.9, top + height * 0.01, width + 40, top - height * 0.01)
  context.lineTo(width + 40, height)
  context.lineTo(-40, height)
  context.clip()
  fillGradient(context, -40, top - 20, width + 80, height - top + 20, [[0, '#cdea8d'], [0.3, '#97cf6d'], [0.7, '#5fa957'], [1, '#377d47']])
  const random = createNoise(19)
  for (let index = 0; index < 260; index += 1) {
    const depth = random()
    context.fillStyle = withAlpha(random() < 0.5 ? '#e3f4a4' : '#3f8f4c', 0.2)
    context.beginPath()
    context.ellipse(random() * width, lerp(top, height, depth ** 1.3), 26 + depth * 80, 3 + depth * 9, 0, 0, TAU)
    context.fill()
  }
  streamPath(context, width, height)
  fillGradient(context, 0, top, width, height - top, [[0, '#eaf9ea'], [0.35, '#8fd6d6'], [1, '#3a96a8']])
  context.restore()
}

function streamPath(context: Context, width: number, height: number) {
  const top = height * (HORIZON + 0.035)
  context.beginPath()
  context.moveTo(width * 0.4, top)
  context.bezierCurveTo(width * 0.56, height * 0.68, width * 0.3, height * 0.7, width * 0.34, height * 0.79)
  context.bezierCurveTo(width * 0.38, height * 0.87, width * 0.3, height * 0.92, width * 0.24, height * 1.01)
  context.lineTo(width * 0.52, height * 1.01)
  context.bezierCurveTo(width * 0.54, height * 0.9, width * 0.47, height * 0.84, width * 0.44, height * 0.78)
  context.bezierCurveTo(width * 0.4, height * 0.71, width * 0.58, height * 0.68, width * 0.415, top)
  context.closePath()
  context.clip()
}

function drawStream(context: Context, { width, height }: LivingSceneViewport, time: number) {
  context.save()
  streamPath(context, width, height)
  context.lineCap = 'round'
  for (let index = 0; index < 30; index += 1) {
    const flow = wrap(time * 0.05 + index / 30)
    const depth = flow ** 1.4
    const y = height * lerp(HORIZON + 0.04, 1, depth)
    const x = width * (0.3 + wrap(index * 0.377) * 0.24)
    context.strokeStyle = `rgba(255,255,255,${0.75 * Math.sin(flow * Math.PI)})`
    context.lineWidth = 1 + depth * 3.4
    const wide = (10 + depth * 44) * (0.7 + Math.sin(time * 2 + index) * 0.3)
    context.beginPath()
    context.moveTo(x - wide, y)
    context.quadraticCurveTo(x, y + 4 * depth, x + wide, y)
    context.stroke()
  }
  context.restore()
}

/** Troncos próximos, raízes e copas que emolduram a clareira. */
function paintNearTrees(context: Context, { width, height }: LivingSceneViewport) {
  const random = createNoise(31)
  const portrait = height > width
  const unit = (portrait ? 0.62 : 1) * viewportScale({ width, height, dpr: 1, density: 1 })
  const branch = (from: Point, bend: Point, to: Point, wide: number) => {
    context.strokeStyle = '#4e3d2c'
    context.lineCap = 'round'
    for (let step = 0; step < 14; step += 1) {
      const point = (t: number): Point => [
        (1 - t) ** 2 * from[0] + 2 * t * (1 - t) * bend[0] + t * t * to[0],
        (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * bend[1] + t * t * to[1],
      ]
      const a = point(step / 14)
      const b = point((step + 1.2) / 14)
      context.lineWidth = wide * (1 - step / 17)
      context.beginPath()
      context.moveTo(a[0], a[1])
      context.lineTo(b[0], b[1])
      context.stroke()
    }
  }
  const left = width * 0.03
  const right = width * 0.975
  branch([left, height * 0.42], [left + 70 * unit, height * 0.38], [left + 200 * unit, height * 0.29], 34 * unit)
  branch([right, height * 0.34], [right - 70 * unit, height * 0.33], [right - 190 * unit, height * 0.22], 30 * unit)
  paintTrunk(context, random, left, height * 0.86, -20, 190 * unit, '#6e573c', 1.5)
  paintTrunk(context, random, right, height * 0.84, -20, 172 * unit, '#65503a', 1.4)
  paintLeaves(context, random, left + 190 * unit, height * 0.27, 74 * unit, 38 * unit, 170, 10 * unit, LEAVES)
  paintLeaves(context, random, right - 186 * unit, height * 0.2, 70 * unit, 36 * unit, 160, 10 * unit, LEAVES)
  ;[[left - 60 * unit, 0.87], [left + 150 * unit, 0.9], [right - 140 * unit, 0.88], [right + 60 * unit, 0.86]].forEach(([x, v]) => {
    paintLeaves(context, random, x, height * v, 90 * unit, 30 * unit, 150, 9 * unit, MOSS)
  })
  // Cogumelos grandes nas raízes.
  ;[[left + 104 * unit, 0.86, 1], [left + 134 * unit, 0.885, 0.7], [right - 108 * unit, 0.85, 0.9]].forEach(([x, v, size]) => {
    const wide = 34 * unit * size
    context.fillStyle = '#f7ecd4'
    context.fillRect(x - wide * 0.17, height * v - wide * 1.1, wide * 0.34, wide * 1.2)
    context.fillStyle = '#e0733a'
    context.beginPath()
    context.ellipse(x, height * v - wide * 1.05, wide, wide * 0.72, 0, Math.PI, TAU)
    context.quadraticCurveTo(x, height * v - wide * 0.8, x - wide, height * v - wide * 1.05)
    context.fill()
    context.fillStyle = '#fff3da'
    ;[[-0.45, -1.3, 0.13], [0.08, -1.55, 0.16], [0.5, -1.25, 0.11]].forEach(([dx, dy, r]) => {
      context.beginPath()
      context.arc(x + dx * wide, height * v + dy * wide, r * wide, 0, TAU)
      context.fill()
    })
  })
}

function drawRays(context: Context, { width, height }: LivingSceneViewport, time: number, strength: number) {
  const light = context.createLinearGradient(width * 0.36, 0, width * 0.62, height)
  light.addColorStop(0, `rgba(255,253,214,${0.8 * strength})`)
  light.addColorStop(1, 'rgba(255,253,214,0)')
  context.fillStyle = light
  for (let ray = 0; ray < 8; ray += 1) {
    const sway = Math.sin(time * 0.22 + ray * 1.7) * 0.02
    const from = width * (0.2 + ray * 0.055)
    const to = width * (-0.08 + ray * 0.17 + sway)
    const wide = width * (0.03 + (0.5 + Math.sin(time * 0.35 + ray * 2.4) * 0.5) * 0.045)
    context.beginPath()
    context.moveTo(from, -20)
    context.lineTo(from + width * 0.018, -20)
    context.lineTo(to + wide, height * 0.96)
    context.lineTo(to, height * 0.96)
    context.fill()
  }
}

/* ── Relva ────────────────────────────────────────────────────────────────── */

type Blade = { x: number; y?: number; tall: number; lean: number }

/** O vento passa em ondas: a lâmina deita e clareia quando a crista chega. */
function windAt(u: number, depth: number, time: number) {
  return Math.sin(u * 9 - time * 1.9 + depth * 2.6) * 0.6 + Math.sin(u * 21 - time * 3.1) * 0.25
}

function drawBlades(context: Context, blades: readonly Blade[], count: number, colors: readonly string[], place: (blade: Blade) => { x: number; y: number; tall: number; wind: number }) {
  colors.forEach((color, tone) => {
    context.fillStyle = color
    context.beginPath()
    for (let index = 0; index < count; index += 1) {
      const blade = blades[index]
      const { x, y, tall, wind } = place(blade)
      if (Math.min(colors.length - 1, Math.floor(clamp(wind * 0.5 + 0.5) * colors.length)) !== tone) continue
      const bend = (wind * 0.55 + 0.25 + blade.lean * 0.4) * tall
      const thick = Math.max(1.2, tall * 0.075)
      context.moveTo(x - thick, y)
      context.quadraticCurveTo(x + bend * 0.2, y - tall * 0.65, x + bend, y - tall * (1 - Math.abs(wind) * 0.12))
      context.quadraticCurveTo(x + bend * 0.2 + thick * 1.4, y - tall * 0.55, x + thick, y)
    }
    context.fill()
  })
}

function drawMeadowGrass(context: Context, viewport: LivingSceneViewport, blades: readonly Blade[], time: number, scale: number) {
  const { width, height, density } = viewport
  drawBlades(context, blades, Math.round(blades.length * density), ['#4f9a50', '#79bb5c', '#a9d873', '#dcf2a0'], (blade) => {
    const depth = blade.y ?? 0
    const stream = Math.abs(blade.x - 0.4) < 0.11
    return {
      x: (stream ? blade.x + (blade.x < 0.4 ? -0.14 : 0.16) : blade.x) * width,
      y: height * lerp(HORIZON + 0.04, 0.95, depth),
      tall: (8 + depth * 25) * blade.tall * scale,
      wind: windAt(blade.x, depth, time),
    }
  })
}

function drawFrontGrass(context: Context, viewport: LivingSceneViewport, blades: readonly Blade[], time: number, scale: number) {
  const { width, height, density } = viewport
  drawBlades(context, blades, Math.round(blades.length * (0.4 + density * 0.6)), ['#23663a', '#357f45', '#55a04e', '#8cc865'], (blade) => ({
    x: wrap(blade.x * 97.3) * width,
    y: height + 6,
    tall: (42 + blade.tall * 34) * scale,
    wind: windAt(wrap(blade.x * 97.3), 1.4, time),
  }))
}

function drawFlower(context: Context, x: number, y: number, size: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  for (let petal = 0; petal < 5; petal += 1) {
    const angle = (petal / 5) * TAU
    context.moveTo(x, y)
    context.arc(x + Math.cos(angle) * size * 0.6, y + Math.sin(angle) * size * 0.5, size * 0.5, 0, TAU)
  }
  context.fill()
  context.fillStyle = '#f2a93b'
  context.beginPath()
  context.arc(x, y, size * 0.34, 0, TAU)
  context.fill()
}

/* ── Guardião ─────────────────────────────────────────────────────────────── */

/** Gigante manso de musgo e casca, com galhada florida. Base em (x, y), 470 de altura. */
function createGuardian() {
  const body = createSprite(500, 400, (context) => {
    const random = createNoise(43)
    context.save()
    context.beginPath()
    context.moveTo(-205, 180)
    context.bezierCurveTo(-250, 60, -170, -130, -60, -160)
    context.bezierCurveTo(-20, -172, 30, -172, 70, -158)
    context.bezierCurveTo(180, -120, 245, 60, 205, 180)
    context.quadraticCurveTo(0, 215, -205, 180)
    const fur = context.createRadialGradient(-80, -90, 20, 0, 30, 270)
    fur.addColorStop(0, '#a9cc77')
    fur.addColorStop(0.5, '#5f9853')
    fur.addColorStop(1, '#2b5d3b')
    context.fillStyle = fur
    context.fill()
    context.clip()
    for (let index = 0; index < 900; index += 1) {
      const row = index / 900
      const x = (random() - 0.5) * 470
      const y = -170 + row * 370
      const lit = clamp(0.62 - (x + 60) / 520 - row * 0.32 + (random() - 0.5) * 0.4, 0, 0.99)
      context.strokeStyle = MOSS[Math.floor(lit * MOSS.length)]
      context.lineWidth = 3 + random() * 4
      context.lineCap = 'round'
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(x + x * 0.03, y + 10, x + x * 0.05, y + 17 + random() * 14)
      context.stroke()
    }
    // Barba de líquen escorrendo do rosto e pedras presas no corpo.
    for (let index = 0; index < 190; index += 1) {
      const row = random()
      const x = (random() - 0.5) * 150 * (1 - row * 0.62)
      const y = -60 + row * 170
      context.strokeStyle = ['#7fae7c', '#a3c795', '#c8deb0', '#eaf2cf'][Math.floor(clamp(0.75 - x / 190 + (random() - 0.5) * 0.7, 0, 0.99) * 4)]
      context.lineWidth = 3 + random() * 3.5
      context.beginPath()
      context.moveTo(x, y)
      context.bezierCurveTo(x + 5, y + 16, x - 6, y + 28, x * 0.86, y + 40 + random() * 22)
      context.stroke()
    }
    ;[[-150, 110, 30], [158, 84, 26], [122, 140, 20], [-120, 150, 18]].forEach(([x, y, r]) => {
      context.fillStyle = '#6d7f7d'
      context.beginPath()
      context.ellipse(x, y, r, r * 0.72, 0.2, 0, TAU)
      context.fill()
      context.fillStyle = '#a7b6b0'
      context.beginPath()
      context.ellipse(x - r * 0.2, y - r * 0.22, r * 0.66, r * 0.4, 0.2, 0, TAU)
      context.fill()
    })
    context.restore()
    ;[[-150, -52], [-118, -98], [148, -50], [116, -96], [-186, 24], [184, 28], [-64, 128], [70, 118]].forEach(([x, y], index) => {
      drawFlower(context, x, y, 12 + (index % 3) * 4, ['#ff9fb8', '#ffffff', '#ffd45e'][index % 3])
    })
  }, 2)
  const arm = createSprite(150, 230, (context) => {
    const random = createNoise(59)
    context.save()
    context.beginPath()
    context.moveTo(-38, -92)
    context.bezierCurveTo(-62, -20, -58, 50, -44, 84)
    context.quadraticCurveTo(0, 122, 44, 84)
    context.bezierCurveTo(56, 40, 48, -30, 34, -92)
    context.quadraticCurveTo(0, -112, -38, -92)
    context.fillStyle = '#4c8649'
    context.fill()
    context.clip()
    context.lineCap = 'round'
    for (let index = 0; index < 330; index += 1) {
      const y = -110 + (index / 330) * 215
      const x = (random() - 0.5) * 112
      const lit = clamp(0.62 - x / 130 - (index / 330) * 0.2 + (random() - 0.5) * 0.4, 0, 0.99)
      context.strokeStyle = MOSS[Math.floor(lit * MOSS.length)]
      context.lineWidth = 3 + random() * 4
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(x + 2, y + 10, x + x * 0.06, y + 18 + random() * 14)
      context.stroke()
    }
    context.restore()
    drawFlower(context, -14, -46, 13, '#ff9fb8')
    drawFlower(context, 12, -22, 9, '#ffffff')
    context.fillStyle = '#7a6047'
    ;[-27, 0, 27].forEach((x) => {
      context.beginPath()
      context.ellipse(x * 0.9, 84, 13, 20, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#a58763'
      context.beginPath()
      context.ellipse(x * 0.9 - 4, 78, 5, 9, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#7a6047'
    })
  }, 2)
  const tips: Point[] = []
  const head = createSprite(480, 380, (context) => {
    const random = createNoise(67)
    context.lineCap = 'round'
    tips.length = 0
    const antler = (x: number, y: number, angle: number, length: number, wide: number, side: number, level: number) => {
      const endX = x + Math.cos(angle) * length
      const endY = y + Math.sin(angle) * length
      const bendX = (x + endX) / 2 + side * length * 0.16
      const bendY = (y + endY) / 2 + length * 0.1
      context.strokeStyle = '#6b4f36'
      context.lineWidth = wide
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(bendX, bendY, endX, endY)
      context.stroke()
      context.strokeStyle = 'rgba(222,190,140,0.65)'
      context.lineWidth = wide * 0.26
      context.beginPath()
      context.moveTo(x - wide * 0.2, y)
      context.quadraticCurveTo(bendX - wide * 0.2, bendY, endX - wide * 0.15, endY)
      context.stroke()
      if (level === 0) {
        tips.push([endX, endY])
        return
      }
      antler(endX, endY, angle - side * 0.18, length * 0.74, wide * 0.66, side, level - 1)
      antler(lerp(x, endX, 0.7), lerp(y, endY, 0.7), angle + side * 0.75, length * 0.62, wide * 0.55, side, level - 1)
    }
    antler(-54, 40, -2.32, 78, 20, -1, 2)
    antler(54, 40, -0.82, 78, 20, 1, 2)
    tips.forEach(([x, y], index) => {
      paintLeaves(context, random, x, y, 25, 17, 34, 6.5, LEAVES)
      drawFlower(context, x + 5, y - 5, 9 + (index % 2) * 4, index % 3 ? '#ffb1c8' : '#ffffff')
    })
    // Orelhas de folha, cabeça de musgo e máscara de casca.
    ;[-1, 1].forEach((side) => {
      context.save()
      context.translate(side * 82, 72)
      context.rotate(side * 0.32)
      context.fillStyle = '#4a8a4a'
      context.beginPath()
      context.moveTo(0, -16)
      context.quadraticCurveTo(side * 44, -26, side * 72, 8)
      context.quadraticCurveTo(side * 34, 26, 0, 16)
      context.fill()
      context.fillStyle = '#b6d786'
      context.beginPath()
      context.moveTo(side * 8, -4)
      context.quadraticCurveTo(side * 38, -10, side * 58, 7)
      context.quadraticCurveTo(side * 30, 12, side * 8, 7)
      context.fill()
      context.restore()
    })
    context.save()
    context.beginPath()
    context.ellipse(0, 92, 98, 84, 0, 0, TAU)
    context.fillStyle = '#4c8649'
    context.fill()
    context.clip()
    paintLeaves(context, random, 0, 84, 104, 92, 420, 9, MOSS)
    context.restore()
    const mask = context.createLinearGradient(-60, 40, 60, 170)
    mask.addColorStop(0, '#e8cda0')
    mask.addColorStop(0.55, '#c99f6c')
    mask.addColorStop(1, '#94683f')
    context.fillStyle = mask
    context.beginPath()
    context.moveTo(0, 38)
    context.bezierCurveTo(60, 34, 80, 74, 62, 112)
    context.bezierCurveTo(50, 146, 36, 168, 0, 170)
    context.bezierCurveTo(-36, 168, -50, 146, -62, 112)
    context.bezierCurveTo(-80, 74, -60, 34, 0, 38)
    context.fill()
    context.strokeStyle = 'rgba(110,70,36,0.35)'
    context.lineWidth = 2.4
    ;[-34, -17, 0, 17, 34].forEach((x) => {
      context.beginPath()
      context.moveTo(x, 48)
      context.quadraticCurveTo(x * 0.7, 66, x * 0.86, 78)
      context.stroke()
    })
    context.fillStyle = '#5c3d2a'
    context.beginPath()
    context.ellipse(0, 128, 21, 13, 0, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(255,240,215,0.6)'
    context.beginPath()
    context.ellipse(-6, 123, 7, 3.4, -0.2, 0, TAU)
    context.fill()
  }, 2)

  return (context: Context, x: number, y: number, scale: number, time: number, happy: number, shy: number, bloom: number) => {
    const breath = Math.sin(time * 1.1)
    const rise = smoothstep(happy)
    context.save()
    context.translate(x, y)
    context.scale(scale, scale)
    context.fillStyle = 'rgba(25,66,40,0.3)'
    context.beginPath()
    context.ellipse(0, 4, 250, 26, 0, 0, TAU)
    context.fill()
    const wave = Math.sin(time * 5) * 0.16 * rise
    const lift = (side: number) => {
      context.save()
      context.translate(side * 158, -232 - breath * 4)
      context.rotate(side * (-0.2 - rise * 2.15 + wave) + Math.sin(time * 0.8) * 0.03)
      arm(context, 0, 84, 1, 0, 1, side)
      context.restore()
    }
    if (rise > 0.35) { lift(-1); lift(1) }
    context.save()
    context.scale(1 - breath * 0.006, 1 + breath * 0.014)
    body(context, 0, -178)
    context.restore()
    if (rise <= 0.35) { lift(-1); lift(1) }
    context.save()
    context.translate(0, -300 - breath * 6 - rise * 12)
    context.rotate(Math.sin(time * 0.42) * 0.07 + shy * Math.sin(time * 7) * 0.03)
    head(context, 0, -62)
    // Olhos de âmbar: piscam devagar e sorriem na festa.
    const blink = clamp(Math.abs(wrap(time, 4.6) - 0.2) * 9)
    const open = Math.max(0.06, Math.min(blink, 1 - shy * 0.9) * (1 - rise))
    ;[-1, 1].forEach((side) => {
      const eyeX = side * 33
      if (open < 0.25) {
        context.strokeStyle = '#4a2f1d'
        context.lineWidth = 5
        context.lineCap = 'round'
        context.beginPath()
        context.arc(eyeX, 34, 12, Math.PI * (rise > 0.5 ? 1.12 : 0.12), Math.PI * (rise > 0.5 ? 1.88 : 0.88))
        context.stroke()
        return
      }
      context.fillStyle = '#3a2618'
      context.beginPath()
      context.ellipse(eyeX, 30, 14, 16 * open, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#ffcf5a'
      context.beginPath()
      context.ellipse(eyeX + Math.sin(time * 0.3) * 3, 31, 9, 11 * open, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#2a1a10'
      context.beginPath()
      context.ellipse(eyeX + Math.sin(time * 0.3) * 4, 32, 4.4, 6.5 * open, 0, 0, TAU)
      context.fill()
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.arc(eyeX - 3, 29, 2.6, 0, TAU)
      context.fill()
      // Pálpebra pesada: olhar manso, nunca vidrado.
      context.fillStyle = '#d0a977'
      context.beginPath()
      context.ellipse(eyeX, 16, 17, 9, side * 0.2, 0, TAU)
      context.fill()
    })
    context.fillStyle = `rgba(255,140,120,${0.18 + rise * 0.3})`
    ;[-46, 46].forEach((cheek) => {
      context.beginPath()
      context.ellipse(cheek, 56, 13, 8, 0, 0, TAU)
      context.fill()
    })
    context.strokeStyle = '#5c3d2a'
    context.lineWidth = 3.6
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(-17, 86)
    context.quadraticCurveTo(0, 96 + rise * 12, 17, 86)
    context.stroke()
    // Flores que abrem na galhada.
    tips.forEach(([fx, fy], index) => {
      drawFlower(context, fx, fy - 66, 25 * smoothstep(bloom * 1.5 - 0.4 - index * 0.03), ['#ff8fb0', '#fff4f7', '#ffd45e'][index % 3])
    })
    context.restore()
    context.restore()
  }
}

/* ── Espíritos e bichos ───────────────────────────────────────────────────── */

/** Espírito de semente: cabeça de bolota branca com broto, que inclina e chacoalha. */
function drawSpirit(context: Context, x: number, y: number, size: number, time: number, happy: number, shower: number, umbrella: boolean, order: number) {
  const cycle = wrap(time * 0.24)
  const tilt = smoothstep((cycle - 0.3) * 7) * (1 - smoothstep((cycle - 0.75) * 7))
  const rattle = Math.max(cycle > 0.5 && cycle < 0.7 ? 1 : 0, happy) * Math.sin(time * 26) * 0.12
  const hop = Math.abs(Math.sin(time * 5.4)) * happy * size * 0.42
  context.save()
  context.translate(x, y - hop)
  drawGlow(context, 0, -size * 0.5, size * (0.95 + happy * 0.4), '#e9ffd0', 0.5, false)
  context.scale(size, size)
  context.fillStyle = 'rgba(30,70,45,0.22)'
  context.beginPath()
  context.ellipse(0, 0.01 + hop / size, 0.26, 0.05, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#f8fdf1'
  context.beginPath()
  context.moveTo(-0.13, -0.44)
  context.bezierCurveTo(-0.24, -0.2, -0.2, 0, -0.11, 0)
  context.lineTo(-0.02, -0.03)
  context.lineTo(0.11, 0)
  context.bezierCurveTo(0.2, 0, 0.24, -0.2, 0.13, -0.44)
  context.fill()
  context.strokeStyle = '#eaf5df'
  context.lineWidth = 0.07
  context.lineCap = 'round'
  const raised = umbrella ? shower : 0
  context.beginPath()
  context.moveTo(-0.13, -0.34)
  context.lineTo(-0.25, -0.2 - happy * 0.36)
  context.moveTo(0.13, -0.34)
  context.lineTo(0.27, lerp(-0.2, -0.46, Math.max(raised, happy)))
  context.stroke()
  context.fillStyle = 'rgba(120,180,120,0.35)'
  context.beginPath()
  context.ellipse(0.08, -0.16, 0.08, 0.15, 0, 0, TAU)
  context.fill()
  context.translate(0, -0.44)
  context.rotate((order % 2 ? -1 : 1) * tilt * 0.72 + rattle)
  context.fillStyle = '#fdfff8'
  context.beginPath()
  context.moveTo(0, 0.05)
  context.bezierCurveTo(-0.32, 0.03, -0.36, -0.28, -0.24, -0.42)
  context.quadraticCurveTo(0, -0.62, 0.24, -0.42)
  context.bezierCurveTo(0.36, -0.28, 0.32, 0.03, 0, 0.05)
  context.fill()
  context.fillStyle = '#6cae5a'
  context.beginPath()
  context.moveTo(-0.285, -0.34)
  context.quadraticCurveTo(0, -0.74, 0.285, -0.34)
  context.quadraticCurveTo(0.2, -0.27, 0.13, -0.35)
  context.quadraticCurveTo(0.04, -0.25, -0.05, -0.35)
  context.quadraticCurveTo(-0.15, -0.26, -0.285, -0.34)
  context.fill()
  context.strokeStyle = '#3f8447'
  context.lineWidth = 0.035
  context.beginPath()
  context.moveTo(0, -0.52)
  context.quadraticCurveTo(0.02, -0.62, 0.01, -0.68)
  context.stroke()
  context.fillStyle = '#8fd06c'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(0.01, -0.67)
    context.quadraticCurveTo(side * 0.12, -0.84, side * 0.23, -0.72)
    context.quadraticCurveTo(side * 0.12, -0.62, 0.01, -0.67)
    context.fill()
  })
  context.strokeStyle = '#31503a'
  context.lineWidth = 0.034
  context.beginPath()
  ;[-0.13, 0.13].forEach((eye) => {
    context.moveTo(eye + 0.055, -0.17)
    context.arc(eye, -0.17, 0.055, 0, Math.PI, happy > 0.2)
  })
  context.stroke()
  context.fillStyle = '#31503a'
  context.beginPath()
  context.ellipse(0, -0.07, 0.026 + happy * 0.02, 0.022 + happy * 0.045, 0, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(255,150,130,0.5)'
  ;[-0.21, 0.21].forEach((cheek) => {
    context.beginPath()
    context.ellipse(cheek, -0.1, 0.045, 0.028, 0, 0, TAU)
    context.fill()
  })
  if (umbrella && raised > 0.02) {
    context.globalAlpha = raised
    context.strokeStyle = '#4b8a44'
    context.lineWidth = 0.05
    context.beginPath()
    context.moveTo(0.27, 0)
    context.quadraticCurveTo(0.3, -0.5, 0.12, -0.92)
    context.stroke()
    context.fillStyle = '#c4e25a'
    context.beginPath()
    context.moveTo(-0.62, -0.74)
    context.quadraticCurveTo(-0.34, -1.16, 0.14, -1.08)
    context.quadraticCurveTo(0.66, -1.02, 0.84, -0.66)
    context.quadraticCurveTo(0.46, -0.86, 0.12, -0.86)
    context.quadraticCurveTo(-0.24, -0.86, -0.62, -0.74)
    context.fill()
    context.strokeStyle = '#6fa838'
    context.lineWidth = 0.025
    context.beginPath()
    ;[-0.46, -0.16, 0.42, 0.68].forEach((end) => {
      context.moveTo(0.13, -1.06)
      context.quadraticCurveTo(lerp(0.13, end, 0.5), -1, end, -0.82)
    })
    context.stroke()
  }
  context.restore()
}

/** Bolinha felpuda com folhinha, sempre aos pulos. */
function drawFluff(context: Context, x: number, y: number, size: number, hop: number, time: number, shy: number) {
  context.save()
  context.translate(x, y)
  context.scale(1.08 - hop * 0.12, 0.9 + hop * 0.14)
  context.strokeStyle = '#4b3a5e'
  context.lineWidth = size * 0.2
  context.lineCap = 'round'
  context.beginPath()
  for (let hair = 0; hair < 22; hair += 1) {
    const angle = (hair / 22) * TAU
    const reach = size * (1.18 + Math.sin(time * 7 + hair * 2.3) * 0.12)
    context.moveTo(Math.cos(angle) * size * 0.7, Math.sin(angle) * size * 0.7)
    context.lineTo(Math.cos(angle + 0.12) * reach, Math.sin(angle + 0.12) * reach)
  }
  context.stroke()
  context.fillStyle = '#5d4a72'
  context.beginPath()
  context.arc(0, 0, size * 0.92, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(190,165,215,0.4)'
  context.beginPath()
  context.arc(-size * 0.28, -size * 0.36, size * 0.42, 0, TAU)
  context.fill()
  context.fillStyle = '#9ad36c'
  context.beginPath()
  context.moveTo(0, -size)
  context.quadraticCurveTo(size * 0.3, -size * 2, size * 0.95, -size * 1.65)
  context.quadraticCurveTo(size * 0.6, -size, 0, -size)
  context.fill()
  const open = Math.sin(time * 0.9) > 0.97 ? 0.1 : 1 - shy * 0.6
  ;[-0.32, 0.36].forEach((eye) => {
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.ellipse(size * eye, -size * 0.06, size * 0.27, size * 0.31 * open, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#1f1730'
    context.beginPath()
    context.ellipse(size * (eye + 0.06), -size * 0.04, size * 0.13, size * 0.17 * open, 0, 0, TAU)
    context.fill()
  })
  context.restore()
}

/** Loba gigante a galope com a menina nas costas. `phase` avança 2π por salto. */
function drawWolfRider(context: Context, x: number, y: number, scale: number, phase: number) {
  const bound = Math.sin(phase)
  const pitch = Math.sin(phase + 0.9) * 0.075
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = 'rgba(25,66,40,0.28)'
  context.beginPath()
  context.ellipse(0, 4, 140 - bound * 14, 13, 0, 0, TAU)
  context.fill()
  for (let puff = 0; puff < 5; puff += 1) {
    const age = wrap(phase / TAU + puff * 0.2)
    drawGlow(context, -90 - age * 110, -6 - age * 24, 14 + age * 24, '#f3f7d2', (1 - age) * 0.55, false)
  }
  context.translate(0, -118 - bound * 13)
  context.rotate(pitch)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const leg = (hipX: number, hipY: number, offset: number, hind: boolean, color: string) => {
    const turn = phase + offset
    const footX = hipX + (hind ? -4 : 12) - Math.cos(turn) * 62
    const footY = 112 + bound * 13 - Math.max(0, Math.sin(turn)) * 42
    const dx = footX - hipX
    const dy = footY - hipY
    const reach = Math.min(Math.hypot(dx, dy), 103)
    const base = Math.atan2(dy, dx)
    const bend = Math.acos(clamp(reach / 104, -1, 1)) * (hind ? -1 : 1)
    const kneeX = hipX + Math.cos(base + bend) * 52
    const kneeY = hipY + Math.sin(base + bend) * 52
    const endX = hipX + Math.cos(base) * reach
    const endY = hipY + Math.sin(base) * reach
    context.strokeStyle = color
    context.lineWidth = hind ? 34 : 28
    context.beginPath()
    context.moveTo(hipX, hipY)
    context.lineTo(kneeX, kneeY)
    context.stroke()
    context.lineWidth = 15
    context.beginPath()
    context.moveTo(kneeX, kneeY)
    context.lineTo(endX, endY)
    context.lineTo(endX + 11, endY + 2)
    context.stroke()
  }
  const far = '#9a7b62'
  const near = '#e9dcc4'
  leg(-74, 12, 2.9, true, far)
  leg(70, 14, 0.2, false, far)
  // Cauda em chamas de pelo.
  const tail = (color: string, wide: number) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-88, -22)
    context.bezierCurveTo(-130, -60 - bound * 12, -172, -34 + bound * 16, -218, -58 + bound * 26)
    context.bezierCurveTo(-190, -10 + bound * 16, -150, 10 + wide, -88, 8)
    context.fill()
  }
  tail('#c9a57e', 12)
  tail(near, -6)
  const fur = context.createLinearGradient(0, -62, 0, 48)
  fur.addColorStop(0, '#fbf3e2')
  fur.addColorStop(0.55, near)
  fur.addColorStop(1, '#b99873')
  context.fillStyle = fur
  context.beginPath()
  context.moveTo(-104, -4)
  context.bezierCurveTo(-104, -48, -60, -48, -20, -42)
  context.bezierCurveTo(30, -48, 60, -64, 96, -58)
  context.bezierCurveTo(118, -30, 108, 26, 78, 38)
  context.bezierCurveTo(40, 50, 20, 26, -20, 24)
  context.bezierCurveTo(-60, 34, -100, 34, -104, -4)
  context.fill()
  leg(-80, 6, 2.4, true, near)
  leg(76, 10, -0.35, false, near)
  // Pescoço, juba de samambaia e cabeça.
  const nod = Math.sin(phase + 1.6) * 0.07
  context.save()
  context.translate(92, -34)
  context.rotate(nod)
  context.fillStyle = '#f5ead6'
  context.beginPath()
  context.moveTo(-30, -22)
  context.quadraticCurveTo(4, -76, 42, -72)
  context.quadraticCurveTo(66, -30, 30, 26)
  context.quadraticCurveTo(-8, 52, -30, 40)
  context.fill()
  ;[['#3f8b4c', 0], ['#7fc067', 10]].forEach(([color, shift]) => {
    context.fillStyle = String(color)
    context.beginPath()
    for (let tuft = 0; tuft < 7; tuft += 1) {
      const px = 34 - tuft * 15 - Number(shift) * 0.3
      const py = -72 + tuft * 9.5 + Number(shift)
      const flow = Math.sin(phase * 0.8 - tuft * 0.7) * 7
      context.moveTo(px + 10, py - 4)
      context.quadraticCurveTo(px - 16, py - 26 + flow, px - 42, py - 14 + flow)
      context.quadraticCurveTo(px - 16, py, px - 6, py + 13)
    }
    context.fill()
  })
  context.fillStyle = '#fbf3e2'
  context.beginPath()
  context.moveTo(22, -70)
  context.quadraticCurveTo(48, -98, 80, -80)
  context.quadraticCurveTo(98, -70, 128, -62)
  context.quadraticCurveTo(136, -52, 124, -46)
  context.quadraticCurveTo(92, -36, 70, -36)
  context.quadraticCurveTo(34, -30, 22, -70)
  context.fill()
  context.fillStyle = '#d9bd98'
  context.beginPath()
  context.moveTo(66, -44)
  context.quadraticCurveTo(98, -44, 126, -50)
  context.quadraticCurveTo(98, -34, 70, -36)
  context.fill()
  ;[[40, '#d9bd98'], [54, '#fbf3e2']].forEach(([ear, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.moveTo(Number(ear) - 10, -80)
    context.quadraticCurveTo(Number(ear) - 22, -112, Number(ear) - 14, -128)
    context.quadraticCurveTo(Number(ear) + 12, -110, Number(ear) + 14, -84)
    context.fill()
  })
  context.fillStyle = '#2b2018'
  context.beginPath()
  context.ellipse(129, -58, 6.5, 5, 0.2, 0, TAU)
  context.ellipse(82, -66, 5.5, 4.2, 0.2, 0, TAU)
  context.fill()
  context.fillStyle = '#ffd76a'
  context.beginPath()
  context.arc(83, -67, 2, 0, TAU)
  context.fill()
  context.strokeStyle = '#4f9a50'
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(66, -82)
  context.quadraticCurveTo(82, -80, 94, -72)
  context.stroke()
  context.restore()
  // Menina de túnica laranja e lenço ao vento.
  const lift = Math.max(0, -bound) * 7
  context.save()
  context.translate(2, -lift)
  const flow = Math.sin(phase * 0.9)
  context.fillStyle = '#ffd45e'
  context.beginPath()
  context.moveTo(16, -118)
  context.bezierCurveTo(-14, -128 + flow * 10, -46, -104 - flow * 12, -86, -122 + flow * 14)
  context.bezierCurveTo(-50, -92 - flow * 8, -16, -106 + flow * 6, 12, -106)
  context.fill()
  drawFigure(context, 0, 12, 140, {
    lean: 0.42, hip: 0, armL: [1.15, 0.5], armR: [1.3, 0.35], legL: [1.05, -1.5], legR: [0.9, -1.3],
  }, { skin: '#b97a4e', hair: '#3a2417', shirt: '#e0733a', shorts: '#3f5f8a', shoes: '#6b4128', sleeve: 'short' })
  context.strokeStyle = '#3a2417'
  context.lineWidth = 8
  context.beginPath()
  context.moveTo(19, -108)
  context.quadraticCurveTo(-6, -112 + flow * 6, -28, -98 + flow * 11)
  context.stroke()
  context.fillStyle = '#ff9fb8'
  context.beginPath()
  context.arc(-29, -97 + flow * 11, 6, 0, TAU)
  context.fill()
  context.restore()
  context.restore()
}

/** Dragão-rio: corpo translúcido com peixes dentro, crista de espuma e pingos. */
function drawWaterDragon(context: Context, { width, height }: LivingSceneViewport, clock: number, scale: number, time: number) {
  const progress = clock / 13
  if (progress > 1.75) return
  const count = 46
  const at = (t: number): Point => [
    lerp(-0.12, 1.2, t) * width,
    height * (0.38 - Math.sin(t * Math.PI) * 0.1) + Math.sin(t * 11 - 0.6) * height * 0.085 + Math.sin(time * 1.3 + t * 18) * 9 * scale,
  ]
  const spine: Point[] = []
  for (let index = 0; index < count; index += 1) spine.push(at(progress - (index / count) * 0.62))
  if (spine[count - 1][0] > width * 1.1) return
  const thick = (index: number) => {
    const u = index / count
    return 47 * scale * Math.min(1, 0.62 + u * 4) * (1 - u) ** 0.65
  }
  const normal = (index: number): Point => {
    const a = spine[Math.max(0, index - 1)]
    const b = spine[Math.min(count - 1, index + 1)]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
  }
  const ribbon = (grow: number, shift: number, color: string | CanvasGradient) => {
    context.fillStyle = color
    context.beginPath()
    for (let index = 0; index < count; index += 1) {
      const [nx, ny] = normal(index)
      const reach = thick(index) * (grow + shift)
      context.lineTo(spine[index][0] + nx * reach, spine[index][1] + ny * reach)
    }
    for (let index = count - 1; index >= 0; index -= 1) {
      const [nx, ny] = normal(index)
      const reach = thick(index) * (grow - shift)
      context.lineTo(spine[index][0] - nx * reach, spine[index][1] - ny * reach)
    }
    context.closePath()
    context.fill()
  }
  const [headX, headY] = spine[0]
  const water = context.createLinearGradient(headX, 0, spine[count - 1][0], 0)
  water.addColorStop(0, 'rgba(70,175,205,0.94)')
  water.addColorStop(0.5, 'rgba(95,200,215,0.86)')
  water.addColorStop(1, 'rgba(175,235,232,0.3)')
  // Crista de espuma por trás do corpo.
  context.fillStyle = 'rgba(245,255,252,0.92)'
  context.beginPath()
  for (let index = 1; index < count - 3; index += 1) {
    const [nx, ny] = normal(index)
    const size = thick(index) * (0.46 + Math.sin(time * 5 + index * 1.3) * 0.12)
    const x = spine[index][0] + nx * thick(index) * 0.98
    const y = spine[index][1] + ny * thick(index) * 0.98
    context.moveTo(x + size, y)
    context.arc(x, y, size, 0, TAU)
  }
  context.fill()
  ribbon(1, 0, 'rgba(31,120,150,0.5)')
  ribbon(0.9, 0, water)
  ribbon(0.3, -0.4, 'rgba(225,252,246,0.72)')
  ribbon(0.1, 0.52, 'rgba(255,255,255,0.7)')
  for (let fish = 0; fish < 5; fish += 1) {
    const index = 5 + Math.floor(wrap(fish * 7.3 + time * 2.2, 30))
    const [fx, fy] = spine[index]
    const next = spine[index - 1]
    context.save()
    context.translate(fx, fy + Math.sin(time * 3 + fish) * 6)
    context.rotate(Math.atan2(next[1] - fy, next[0] - fx))
    context.scale(scale, scale)
    context.fillStyle = fish % 2 ? '#ff8a4c' : '#ffd45e'
    context.beginPath()
    context.ellipse(0, 0, 13, 6, 0, 0, TAU)
    context.moveTo(-10, 0)
    context.lineTo(-21, -7 + Math.sin(time * 12 + fish) * 3)
    context.lineTo(-21, 7 + Math.sin(time * 12 + fish) * 3)
    context.fill()
    context.restore()
  }
  for (let drop = 0; drop < 26; drop += 1) {
    const age = wrap(time * 0.7 + drop * 0.137)
    const from = spine[(drop * 7) % (count - 6)]
    context.fillStyle = `rgba(215,246,250,${(1 - age) * 0.95})`
    context.beginPath()
    context.ellipse(from[0] + Math.sin(drop * 5) * 22 * scale, from[1] + (24 + age * age * 130) * scale, 3.2 * scale, 5.4 * scale, 0, 0, TAU)
    context.fill()
  }
  // Cabeça de rio: focinho longo, barbatanas e bigodes.
  context.save()
  context.translate(headX, headY)
  context.rotate(Math.atan2(spine[0][1] - spine[2][1], spine[0][0] - spine[2][0]) * 0.8)
  context.scale(scale * 1.18, scale * 1.18)
  // Juba de espuma e chifres de coral.
  context.fillStyle = '#f2fffb'
  context.beginPath()
  for (let curl = 0; curl < 9; curl += 1) {
    const angle = 1.5 + curl * 0.4
    const reach = 34 + Math.sin(time * 5 + curl * 1.7) * 4
    const px = -20 + Math.cos(angle) * reach
    const py = Math.sin(angle) * reach
    context.moveTo(px + 15, py)
    context.arc(px, py, 15, 0, TAU)
  }
  context.fill()
  context.strokeStyle = '#ff9a7a'
  context.lineWidth = 6
  context.lineCap = 'round'
  context.beginPath()
  ;[0, 16].forEach((shift) => {
    context.moveTo(2 + shift, -30)
    context.quadraticCurveTo(-8 + shift, -56, -34 + shift, -66)
    context.moveTo(-8 + shift, -50)
    context.lineTo(-6 + shift, -70)
  })
  context.stroke()
  ;[-1, 1].forEach((side) => {
    context.fillStyle = side < 0 ? '#e9fffa' : '#9be2e0'
    context.beginPath()
    context.moveTo(-6, side < 0 ? -20 : 14)
    context.quadraticCurveTo(-44, side * 58, -86, side * 46 + Math.sin(time * 4) * 8)
    context.quadraticCurveTo(-54, side * 22, -26, side * 10)
    context.fill()
  })
  context.fillStyle = '#4ab4cf'
  context.beginPath()
  context.moveTo(-26, -28)
  context.bezierCurveTo(10, -46, 40, -24, 78, -12)
  context.bezierCurveTo(92, -6, 90, 8, 76, 10)
  context.bezierCurveTo(44, 16, 20, 34, -22, 28)
  context.bezierCurveTo(-38, 14, -38, -12, -26, -28)
  context.fill()
  context.fillStyle = '#c9f5ee'
  context.beginPath()
  context.moveTo(78, 8)
  context.bezierCurveTo(44, 14, 20, 32, -20, 27)
  context.quadraticCurveTo(20, 12, 78, 8)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.75)'
  context.beginPath()
  context.ellipse(14, -24, 26, 5, 0.28, 0, TAU)
  context.fill()
  context.strokeStyle = '#eafffb'
  context.lineWidth = 3.4
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(76, -4)
  context.bezierCurveTo(70, 34 + Math.sin(time * 3) * 8, 24, 46, -16, 66 + Math.sin(time * 3 + 1) * 12)
  context.moveTo(78, -8)
  context.bezierCurveTo(60, -56, 12, -58 + Math.sin(time * 3) * 8, -30, -84 + Math.sin(time * 3 + 2) * 10)
  context.stroke()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(24, -11, 9.5, 8, 0.2, 0, TAU)
  context.fill()
  context.fillStyle = '#14384a'
  context.beginPath()
  context.ellipse(27, -11, 4.8, 6, 0.1, 0, TAU)
  context.ellipse(79, -6, 2.6, 2, 0, 0, TAU)
  context.fill()
  context.restore()
}

/** Casa de chá que passeia sobre quatro pernas de tronco, ao longe. */
function drawWalkingHouse(context: Context, x: number, y: number, scale: number, time: number) {
  const pace = time * 1.7
  const bob = Math.abs(Math.sin(pace)) * 5
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const leg = (hipX: number, offset: number, color: string) => {
    const turn = pace + offset
    const footX = hipX + Math.cos(turn) * 24
    const footY = -Math.max(0, Math.sin(turn)) * 24
    const hipY = -92 - bob
    context.strokeStyle = color
    context.lineWidth = 11
    context.beginPath()
    context.moveTo(hipX, hipY)
    context.lineTo((hipX + footX) / 2 + 20, (hipY + footY) / 2 - 4)
    context.lineTo(footX, footY)
    context.stroke()
    context.lineWidth = 9
    context.beginPath()
    context.moveTo(footX - 12, footY + 2)
    context.lineTo(footX + 18, footY + 2)
    context.stroke()
  }
  leg(-54, Math.PI, '#7d8f73')
  leg(46, 0, '#7d8f73')
  leg(-32, 0, '#8d7a5c')
  leg(70, Math.PI, '#8d7a5c')
  context.translate(0, -bob)
  context.rotate(Math.sin(pace) * 0.025)
  for (let puff = 0; puff < 6; puff += 1) {
    const age = wrap(time * 0.16 + puff / 6)
    drawGlow(context, 46 - age * 80, -262 - age * 96, 14 + age * 40, '#ffffff', Math.sin(age * Math.PI) * 0.85, false)
  }
  context.fillStyle = '#9a7551'
  context.fillRect(-96, -106, 196, 20)
  context.fillStyle = '#e7d5ae'
  context.fillRect(-80, -172, 164, 68)
  context.fillStyle = '#c9ae83'
  context.fillRect(28, -172, 56, 68)
  context.strokeStyle = '#8c6846'
  context.lineWidth = 5
  context.beginPath()
  ;[-80, -26, 28, 84].forEach((beam) => {
    context.moveTo(beam, -172)
    context.lineTo(beam, -104)
  })
  context.moveTo(-80, -138)
  context.lineTo(84, -138)
  context.stroke()
  context.fillStyle = '#ffd97a'
  ;[-68, -14, 40].forEach((window, index) => {
    context.fillRect(window, -164, 30, 20)
    drawGlow(context, window + 15, -154, 26, '#ffdf8a', 0.35 + Math.sin(time * 1.3 + index) * 0.1)
  })
  context.fillStyle = '#b8653a'
  context.fillRect(36, -254, 20, 44)
  // Telhado de musgo com uma arvorezinha.
  context.fillStyle = '#4f8a58'
  context.beginPath()
  context.moveTo(-112, -164)
  context.quadraticCurveTo(-64, -182, -42, -234)
  context.lineTo(46, -234)
  context.quadraticCurveTo(68, -182, 116, -164)
  context.closePath()
  context.fill()
  context.fillStyle = '#86b86f'
  context.beginPath()
  context.moveTo(-104, -167)
  context.quadraticCurveTo(-58, -188, -38, -234)
  context.lineTo(4, -234)
  context.quadraticCurveTo(-14, -186, -30, -166)
  context.closePath()
  context.fill()
  context.strokeStyle = '#7d6246'
  context.lineWidth = 7
  context.beginPath()
  context.moveTo(-16, -232)
  context.quadraticCurveTo(-22, -254, -14, -272)
  context.stroke()
  ;[[-32, -280, 24, '#5f9f5c'], [0, -286, 26, '#74b365'], [-18, -300, 25, '#a3d480']].forEach(([cx, cy, r, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.arc(Number(cx) + Math.sin(time * 1.5) * 2, Number(cy), Number(r), 0, TAU)
    context.fill()
  })
  // Roupa no varal, balançando com o passo.
  context.strokeStyle = '#6f5a42'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(100, -98)
  context.lineTo(134, -150)
  context.moveTo(84, -160)
  context.quadraticCurveTo(108, -138, 134, -150)
  context.stroke()
  ;['#e0733a', '#ffe08a', '#e0733a'].forEach((color, index) => {
    const swing = Math.sin(pace * 1.4 + index) * 4
    context.fillStyle = color
    context.beginPath()
    context.moveTo(90 + index * 14, -150)
    context.lineTo(101 + index * 14, -148)
    context.lineTo(101 + index * 14 + swing, -130)
    context.lineTo(90 + index * 14 + swing, -131)
    context.fill()
  })
  context.restore()
}
