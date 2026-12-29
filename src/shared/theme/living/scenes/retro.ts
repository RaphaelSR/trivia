import { createLayer, createSprite, drawGlow, fillGradient, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const PINK = '#ff2d95'
const CYAN = '#22f0ff'
const VIOLET = '#8b3dff'
const SUN = '#ffb13d'
const HORIZON = 0.54
const FAR = 13
const LANES = [-0.46, 0, 0.46]
const COLUMNS = 9
const ROWS = 3
const PIXEL = 5

// Criaturas originais: corpo fixo e dois passos de pernas.
const CREATURES = [
  { color: CYAN, body: ['.....#.....', '...#####...', '.#########.', '.#..###..#.', '###########'], legs: [['.#..#.#..#.', '#..#...#..#'], ['..##...##..', '.#..#.#..#.']] },
  { color: PINK, body: ['#.........#', '.#..###..#.', '..#######..', '.##.###.##.', '.#########.'], legs: [['...#...#...', '..##...##..'], ['..#.....#..', '.##.....##.']] },
  { color: '#7dffa8', body: ['..##...##..', '.#########.', '##.#####.##', '###.....###', '.#########.'], legs: [['..#.#.#.#..', '.#..#.#..#.'], ['.#..#.#..#.', '..#.#.#.#..']] },
]

type Bit = { x: number; y: number; vx: number; vy: number; age: number; color: string }
type Shot = { target: number; age: number }

/** Estrada synthwave: sol listrado, grade, esportivo, palmeiras e criaturas de pixel. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky)
    const farHills = createLayer((context, viewport) => paintWireRange(context, viewport, 0.24, 5, VIOLET, '#1b0a45', 0.3), 40)
    const nearHills = createLayer((context, viewport) => paintWireRange(context, viewport, 0.17, 11, CYAN, '#120632', 0.4), 40)
    const sun = createSprite(320, 320, paintSun)
    const car = createSprite(330, 190, (context) => paintCar(context, '#ff2d95'))
    const rival = createSprite(330, 190, (context) => paintCar(context, '#1fb8ff'))
    const roadside = [createSprite(340, 480, paintPalm), createSprite(200, 340, paintCabinet), createSprite(340, 480, paintPalm), createSprite(320, 330, paintCassette)]
    const creatures = CREATURES.map(({ color, body, legs }) => legs.map((step) => createSprite(11 * PIXEL + 4, 7 * PIXEL + 4, (context) => {
      ;[...body, ...step].forEach((line, row) => [...line].forEach((cell, column) => {
        if (cell !== '#') return
        context.fillStyle = shade(color, row < 2 ? 0.35 : 0)
        context.fillRect((column - 5.5) * PIXEL, (row - 3.5) * PIXEL, PIXEL + 0.3, PIXEL + 0.3)
      }))
    })))
    const saucer = createSprite(130, 70, paintSaucer)
    const stars = Array.from({ length: 60 }, () => ({ x: random(), y: random(), phase: random() * TAU, size: 1 + random() * 1.8 }))
    const bars = Array.from({ length: 44 }, () => random() * TAU)
    const squad = Array.from({ length: COLUMNS * ROWS }, () => ({ alive: 1, back: 0 }))
    let bits: Bit[] = []
    let shots: Shot[] = []

    let time = 0
    let distance = 0
    let boost = 0
    let brake = 0
    let laugh = 0
    let volley = 0
    let nextShot = 0
    let nextTurbo = 9
    let trip = -1
    let view: LivingSceneViewport | null = null

    const laneAt = (at: number, shift: number) => {
      const leg = Math.floor(at / 4.4)
      const pick = (index: number) => LANES[wrap([1, 2, 0, 1, 0, 2, 1, 0][wrap(index, 8)] + shift, 3)]
      return lerp(pick(leg - 1), pick(leg), smoothstep((at - leg * 4.4) / 1.25))
    }
    // A tropa anda aos passos, como nas máquinas antigas, mas com cada passo suavizado.
    const spot = (index: number, viewport: LivingSceneViewport) => {
      const scale = viewportScale(viewport)
      const beat = time * 1.5
      const steps = Math.floor(beat) + smoothstep((beat % 1) * 2.6)
      const swing = Math.abs(wrap(steps, 20) - 10) / 5 - 1
      const gapX = Math.min(92 * scale, (viewport.width * 0.86) / COLUMNS)
      const row = Math.floor(index / COLUMNS)
      const free = Math.max(10, (viewport.width - gapX * COLUMNS) / 2)
      return {
        x: viewport.width / 2 + (index % COLUMNS - (COLUMNS - 1) / 2) * gapX + swing * free * 0.86,
        y: viewport.height * 0.15 + row * 58 * scale + (1 - Math.cos(time * 0.13)) * 16 * scale - Math.abs(Math.sin(time * 9 + index)) * laugh * 15 * scale,
        size: Math.min(scale, gapX / 68),
      }
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        boost *= Math.exp(-0.55 * delta)
        brake *= Math.exp(-0.95 * delta)
        laugh *= Math.exp(-0.8 * delta)
        distance += delta * 2.1 * (1 + boost * 1.5) * (1 - Math.min(0.75, brake))
        nextTurbo -= delta
        if (nextTurbo <= 0) {
          nextTurbo = 15 + random() * 5
          boost = Math.max(boost, 0.6)
          trip = 0
          emitAudioEvent?.({ cue: 'race-boost', x: 0.5, intensity: 0.3 })
        }
        if (trip >= 0) trip = trip > 7 ? -1 : trip + delta
        nextShot -= delta
        if (volley > 0 && nextShot <= 0) {
          nextShot = 0.2
          volley -= 1
          const target = Math.floor(random() * squad.length)
          if (squad[target].alive > 0.9 && !shots.some((shot) => shot.target === target)) shots.push({ target, age: 0 })
        }
        shots.forEach((shot) => {
          shot.age += delta
          if (shot.age < 0.32 || !view) return
          const at = spot(shot.target, view)
          squad[shot.target] = { alive: 0, back: 3.5 + random() * 2 }
          for (let index = 0; index < 22; index += 1) {
            const angle = random() * TAU
            const speed = 60 + random() * 190
            bits.push({ x: at.x, y: at.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 50, age: 0, color: CREATURES[Math.floor(shot.target / COLUMNS)].color })
          }
        })
        shots = shots.filter((shot) => shot.age < 0.32)
        squad.forEach((creature) => {
          creature.back -= delta
          if (creature.back <= 0) creature.alive = Math.min(1, creature.alive + delta * 0.8)
        })
        bits.forEach((bit) => {
          bit.age += delta
          bit.vy += 210 * delta
          bit.x += bit.vx * delta
          bit.y += bit.vy * delta
        })
        bits = bits.filter((bit) => bit.age < 1.3)
      },
      react(moment) {
        if (moment === 'card-open') {
          volley = 1
          nextShot = 0
        }
        if (moment === 'wrong') {
          brake = 1
          laugh = 1
        }
        if (moment === 'correct' || moment === 'game-end') {
          boost = moment === 'correct' ? 1 : 1.6
          volley = moment === 'correct' ? 12 : 30
          nextShot = 0
          emitAudioEvent?.({ cue: 'laser', x: 0.5, intensity: 0.35 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const horizon = height * HORIZON
        const middle = width / 2
        const reach = roadReach(width, height)
        const steer = laneAt(time, 0)
        const sway = Math.sin(time * 0.1) * 8 - steer * 14

        sky.draw(context, viewport)
        stars.forEach((star) => {
          context.fillStyle = `rgba(255,220,255,${0.45 + Math.sin(time * 1.3 + star.phase) * 0.35})`
          context.fillRect(star.x * width, star.y * horizon * 0.85, star.size * scale, star.size * scale)
        })
        const { radius, y: sunY } = sunPlace(viewport)
        drawStripedSun(context, sun, middle + sway * 0.3, sunY, radius, time)
        farHills.draw(context, viewport, sway * 0.7)
        drawEqualizer(context, width, horizon, bars, time, boost, scale)
        nearHills.draw(context, viewport, sway * 1.4)

        drawFloor(context, viewport, horizon, reach, distance)

        const stride = Math.floor(time * 1.5) % 2
        squad.forEach((creature, index) => {
          if (creature.alive <= 0) return
          const at = spot(index, viewport)
          const row = Math.floor(index / COLUMNS)
          creatures[row][stride](context, at.x, at.y, at.size * lerp(1.5, 1, creature.alive), 0, creature.alive)
        })
        if (trip >= 0) {
          const x = lerp(-0.12, 1.12, trip / 7) * width
          const y = height * 0.44 + Math.sin(trip * 3) * 9 * scale
          drawGlow(context, x, y + 8 * scale, 90 * scale, CYAN, 0.5)
          saucer(context, x, y, scale * 1.15, Math.sin(trip * 2.4) * 0.12)
        }

        // Beira da estrada, do fundo para a frente.
        const spacing = FAR / 8
        const passed = Math.floor(distance / spacing)
        for (let order = 7; order >= 0; order -= 1) {
          const z = (order + 1) * spacing - (distance - passed * spacing) + 0.42
          const index = passed + order
          const near = 1 / z
          const y = horizon + (height - horizon) * near
          const fade = smoothstep((FAR + 0.4 - z) / 3) * smoothstep((z - 0.42) / 0.3)
          ;[-1, 1].forEach((side) => {
            const kind = wrap(index + (side > 0 ? 2 : 0) + (side > 0 && index % 2 ? 1 : 0), roadside.length)
            const tall = [470, 330, 470, 320][kind]
            const size = near * scale * 1.18
            const x = middle + side * reach * 1.22 * near
            roadside[kind](context, x, y - (tall / 2 - 8) * size, size, kind % 2 ? 0 : Math.sin(time * 1.1 + index) * 0.018, fade, side)
          })
        }

        const drive = (z: number, lane: number, sprite: typeof car, shift: number, hue: string) => {
          const near = 1 / z
          const size = near * scale * (width > height ? 1.22 : 1.3)
          const wobble = Math.sin(time * 11) * brake * 0.05
          const x = middle + (lane + wobble) * reach * near
          const y = horizon + (height - horizon) * near
          const turn = (laneAt(time + 0.12, shift) - laneAt(time - 0.12, shift)) * 0.28
          context.save()
          context.globalCompositeOperation = 'lighter'
          context.lineCap = 'round'
          ;[-1, 1].forEach((side) => {
            for (let pass = 0; pass < 2; pass += 1) {
              context.strokeStyle = withAlpha(pass ? '#ffd0ea' : hue, pass ? 0.5 : 0.3 + boost * 0.12)
              context.lineWidth = (pass ? 3 : 13) * size
              context.beginPath()
              for (let step = 0; step <= 8; step += 1) {
                const back = z - step * (0.055 + Math.min(1, boost) * 0.02) * z
                const depth = 1 / Math.max(0.35, back)
                const px = middle + (laneAt(time - step * 0.055, shift) * reach + side * 106 * scale * 1.22) * depth
                const py = horizon + (height - horizon) * depth - 62 * scale * depth
                if (step) context.lineTo(px, py)
                else context.moveTo(px, py)
              }
              context.stroke()
            }
          })
          context.restore()
          context.fillStyle = 'rgba(4,0,18,0.62)'
          context.beginPath()
          context.ellipse(x, y - 4 * size, 158 * size, 15 * size, 0, 0, TAU)
          context.fill()
          drawGlow(context, x, y - 2 * size, 190 * size, hue, 0.4)
          sprite(context, x, y - 88 * size + Math.sin(time * 17 + shift) * 0.7 * size, size, turn)
          if (brake > 0.15 || boost > 0.15) {
            ;[-1, 1].forEach((side) => drawGlow(context, x + side * 106 * size, y - 80 * size, (40 + brake * 60 + boost * 22) * size, brake > boost ? '#ff3b3b' : hue, 0.75))
          }
          return { x, y, size }
        }
        drive(2.35, laneAt(time, 1), rival, 1, CYAN)
        const player = drive(1.22, steer, car, 0, PINK)

        context.save()
        context.globalCompositeOperation = 'lighter'
        context.lineCap = 'round'
        shots.forEach((shot) => {
          const at = spot(shot.target, viewport)
          const head = clamp(shot.age / 0.3)
          const tail = Math.max(0, head - 0.24)
          const fromY = player.y - 120 * player.size
          ;[[9, 0.35], [3, 0.95]].forEach(([thick, alpha]) => {
            context.strokeStyle = withAlpha(thick > 5 ? CYAN : '#e8ffff', alpha)
            context.lineWidth = thick * scale * (1.4 - head * 0.6)
            context.beginPath()
            context.moveTo(lerp(player.x, at.x, tail), lerp(fromY, at.y, tail))
            context.lineTo(lerp(player.x, at.x, head), lerp(fromY, at.y, head))
            context.stroke()
          })
        })
        context.restore()
        bits.forEach((bit) => {
          const size = (8 - bit.age * 3) * scale
          context.fillStyle = withAlpha(bit.color, clamp(1.5 - bit.age * 1.2))
          context.fillRect(bit.x - size / 2, bit.y - size / 2, size, size)
        })
      },
    }
  },
}

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  const horizon = height * HORIZON
  fillGradient(context, 0, 0, width, horizon + 2, [[0, '#0d0229'], [0.45, '#35096b'], [0.8, '#8d1586'], [1, '#ff4f8f']])
  const { radius, y } = sunPlace({ width, height })
  drawGlow(context, width / 2, y, radius * 2.5, PINK, 0.62)
  fillGradient(context, 0, horizon, width, height - horizon, [[0, '#5a0e74'], [0.22, '#230650'], [1, '#0b0222']])
  paintRoad(context, width, height)
}

function sunPlace({ width, height }: Pick<LivingSceneViewport, 'width' | 'height'>) {
  const radius = Math.min(width * 0.36, height * 0.3)
  return { radius, y: height * HORIZON - radius * 0.62 }
}

const roadReach = (width: number, height: number) => Math.max(width * 0.5, height * 0.37)
const ROAD_EDGE = 0.78

/** Tudo que não anda no chão: brilho do poente, raias da grade, asfalto e bordas. */
function paintRoad(context: Context, width: number, height: number) {
  const horizon = height * HORIZON
  const floor = height - horizon
  const middle = width / 2
  const reach = roadReach(width, height)
  drawGlow(context, middle, horizon + floor * 0.05, width * 0.42, '#ff4f8f', 0.5)
  context.lineWidth = 1.6
  context.beginPath()
  for (let line = -26; line <= 26; line += 1) {
    if (Math.abs(line) < 3) continue
    context.moveTo(middle + line * reach * 0.03, horizon + floor / 12)
    context.lineTo(middle + line * reach * 0.36, height)
  }
  context.strokeStyle = 'rgba(255,45,149,0.62)'
  context.stroke()
  const edge = reach * ROAD_EDGE
  context.fillStyle = '#12032e'
  context.beginPath()
  context.moveTo(middle - edge * 0.02, horizon)
  context.lineTo(middle + edge * 0.02, horizon)
  context.lineTo(middle + edge, height)
  context.lineTo(middle - edge, height)
  context.fill()
  // Reflexo do sol no asfalto.
  context.save()
  context.translate(middle, horizon + floor * 0.3)
  context.scale(0.42, 1)
  drawGlow(context, 0, 0, floor * 0.62, '#ff5a8a', 0.42)
  context.restore()
  for (let pass = 0; pass < 2; pass += 1) {
    context.fillStyle = withAlpha(CYAN, pass ? 0.95 : 0.24)
    const thick = pass ? 0.012 : 0.045
    ;[-1, 1].forEach((side) => {
      context.beginPath()
      context.moveTo(middle + side * edge * 0.02, horizon)
      context.lineTo(middle + side * edge * (1 + thick), height)
      context.lineTo(middle + side * edge * (1 - thick), height)
      context.fill()
    })
  }
}

function paintSun(context: Context) {
  const gradient = context.createLinearGradient(0, -150, 0, 150)
  gradient.addColorStop(0, '#fff07a')
  gradient.addColorStop(0.4, SUN)
  gradient.addColorStop(0.75, '#ff4f7b')
  gradient.addColorStop(1, '#e0218a')
  context.fillStyle = gradient
  context.beginPath()
  context.arc(0, 0, 158, 0, TAU)
  context.fill()
}

/** As faixas descem e se abrem devagar, recortadas do disco. */
function drawStripedSun(context: Context, sun: ReturnType<typeof createSprite>, x: number, y: number, radius: number, time: number) {
  context.save()
  context.beginPath()
  context.rect(x - radius, y - radius, radius * 2, radius * 0.86)
  const count = 8
  const shift = wrap(time * 0.14)
  let top = y - radius * 0.14
  for (let index = 0; index <= count; index += 1) {
    const place = clamp((index + shift) / count)
    const cut = y - radius * 0.14 + radius * 1.14 * place
    const gap = radius * 0.088 * place
    // O que passa do horizonte (0,62 do raio) fica escondido atrás do chão.
    context.rect(x - radius, top, radius * 2, Math.max(0, Math.min(cut - gap, y + radius * 0.62) - top))
    top = cut
  }
  context.clip()
  sun(context, x, y, radius / 158)
  context.restore()
}

/** Montanhas em malha: faces escuras e arestas de néon. */
function paintWireRange(context: Context, viewport: LivingSceneViewport, tall: number, seed: number, color: string, fill: string, valley: number) {
  const { width, height } = viewport
  const horizon = height * HORIZON
  const step = 46 * viewportScale(viewport)
  const count = Math.ceil((width + 80) / step) + 1
  const ridge = (column: number, row: number) => {
    const u = (column * step - 40) / width
    const side = smoothstep((Math.abs(u - 0.5) - valley * 0.32) / 0.3)
    const noise = 0.45 + 0.35 * Math.sin(column * 1.9 + seed) + 0.25 * Math.sin(column * 0.83 + seed * 2)
    return {
      x: -40 + column * step + (row % 2 ? step / 2 : 0),
      y: horizon - height * tall * (0.02 + side * Math.max(0.12, noise)) * [1, 0.52, 0][row] * (row ? 1 + Math.sin(column * 2.7 + row) * 0.2 : 1),
    }
  }
  context.lineJoin = 'round'
  context.lineWidth = 1.5
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < count; column += 1) {
      const a = ridge(column, row)
      const b = ridge(column + 1, row)
      const c = ridge(column + (row ? 1 : 0), row + 1)
      const d = ridge(column + 1 + (row ? 1 : 0), row + 1)
      ;[[a, b, c, 0.1], [b, d, c, 0]].forEach((face) => {
        const [first, second, third, light] = face as [typeof a, typeof a, typeof a, number]
        context.beginPath()
        context.moveTo(first.x, first.y)
        context.lineTo(second.x, second.y)
        context.lineTo(third.x, third.y)
        context.closePath()
        context.fillStyle = shade(fill, light)
        context.fill()
        context.strokeStyle = withAlpha(color, row ? 0.45 : 0.8)
        context.stroke()
      })
    }
  }
}

function drawEqualizer(context: Context, width: number, horizon: number, bars: number[], time: number, boost: number, scale: number) {
  const wide = width / bars.length
  bars.forEach((phase, index) => {
    const level = 0.35 + 0.3 * Math.sin(time * 2.1 + phase) + 0.25 * Math.sin(time * 1.3 + index * 0.5)
    const blocks = Math.max(1, Math.round((level + boost * 0.35) * 8))
    for (let block = 0; block < blocks; block += 1) {
      context.fillStyle = withAlpha(block > 5 ? CYAN : block > 2 ? '#ff6ad5' : PINK, 0.62)
      context.fillRect(index * wide + wide * 0.14, horizon - (block + 1) * 9 * scale, wide * 0.72, 6 * scale)
    }
  })
}

/** O que corre no chão: linhas da grade e faixas da pista. */
function drawFloor(context: Context, { width, height }: LivingSceneViewport, horizon: number, reach: number, distance: number) {
  const floor = height - horizon
  const middle = width / 2
  const shift = wrap(distance, 1)
  for (let line = 0; line < FAR; line += 1) {
    const depth = 1 / (line + 1.001 - shift + 0.02)
    if (depth > 1.02) continue
    context.strokeStyle = withAlpha(PINK, clamp(depth * 2.6, 0.12, 0.8))
    context.lineWidth = 1 + depth * 2
    context.beginPath()
    const edge = reach * ROAD_EDGE * (0.02 + depth * 0.98) * 1.02
    context.moveTo(0, horizon + floor * depth)
    context.lineTo(middle - edge, horizon + floor * depth)
    context.moveTo(middle + edge, horizon + floor * depth)
    context.lineTo(width, horizon + floor * depth)
    context.stroke()
  }

  context.fillStyle = 'rgba(255,214,255,0.8)'
  for (let dash = 0; dash < FAR; dash += 1) {
    const from = dash + 1 - shift
    const near = 1 / Math.max(0.62, from - 0.24)
    const far = 1 / Math.max(0.62, from + 0.24)
    if (far > 1.3) continue
    ;[-0.23, 0.23].forEach((lane) => {
      context.beginPath()
      context.moveTo(middle + reach * (lane - 0.008) * far, horizon + floor * far)
      context.lineTo(middle + reach * (lane + 0.008) * far, horizon + floor * far)
      context.lineTo(middle + reach * (lane + 0.008) * near, horizon + floor * near)
      context.lineTo(middle + reach * (lane - 0.008) * near, horizon + floor * near)
      context.fill()
    })
  }
}

function polygon(context: Context, color: string | CanvasGradient, points: ReadonlyArray<readonly [number, number]>) {
  context.fillStyle = color
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.closePath()
  context.fill()
}

/** Esportivo em cunha visto por trás; os pneus tocam o chão em y = 88. */
function paintCar(context: Context, color: string) {
  context.fillStyle = '#07010f'
  ;[-1, 1].forEach((side) => {
    drawRoundedRect(context, side * 116 - 27, 28, 54, 60, 9)
    context.fill()
  })
  const roof = context.createLinearGradient(0, -74, 0, -8)
  roof.addColorStop(0, shade(color, 0.4))
  roof.addColorStop(1, shade(color, -0.25))
  polygon(context, roof, [[-70, -70], [70, -70], [112, -12], [-112, -12]])
  const glass = context.createLinearGradient(0, -62, 0, -14)
  glass.addColorStop(0, '#3d1670')
  glass.addColorStop(0.55, '#ff7ac0')
  glass.addColorStop(1, '#ffc06a')
  polygon(context, glass, [[-60, -62], [60, -62], [88, -16], [-88, -16]])
  context.fillStyle = shade(color, -0.55)
  for (let slat = 0; slat < 4; slat += 1) context.fillRect(-66 - slat * 6.6, -55 + slat * 11, 132 + slat * 13.2, 5)
  const body = context.createLinearGradient(0, -14, 0, 62)
  body.addColorStop(0, shade(color, 0.45))
  body.addColorStop(0.3, color)
  body.addColorStop(1, shade(color, -0.62))
  polygon(context, body, [[-116, -14], [116, -14], [146, 8], [150, 46], [134, 64], [-134, 64], [-150, 46], [-146, 8]])
  polygon(context, shade(color, -0.35), [[-140, -30], [140, -30], [148, -20], [-148, -20]])
  polygon(context, shade(color, 0.3), [[-140, -32], [140, -32], [141, -28], [-141, -28]])
  context.fillStyle = shade(color, -0.6)
  ;[-104, 96].forEach((x) => context.fillRect(x, -22, 8, 12))
  context.fillStyle = '#16031f'
  drawRoundedRect(context, -136, 8, 272, 26, 7)
  context.fill()
  ;[-1, 1].forEach((side) => {
    for (let lamp = 0; lamp < 4; lamp += 1) {
      const x = side * (122 - lamp * 19)
      drawGlow(context, x, 21, 17, '#ff3355', 0.75)
      context.fillStyle = lamp === 1 ? '#ffb13d' : '#ff5470'
      context.fillRect(x - 8, 14, 16, 14)
    }
  })
  context.fillStyle = '#ffe9f6'
  context.fillRect(-26, 13, 52, 16)
  context.fillStyle = '#0b0118'
  context.fillRect(-120, 46, 240, 17)
  ;[-62, -46, 46, 62].forEach((x) => {
    context.fillStyle = '#d6b8e8'
    context.beginPath()
    context.arc(x, 57, 6.5, 0, TAU)
    context.fill()
    context.fillStyle = '#0b0118'
    context.beginPath()
    context.arc(x, 57, 4, 0, TAU)
    context.fill()
  })
}

function paintPalm(context: Context) {
  const trunk = (color: string, thick: number, shift: number) => {
    context.strokeStyle = color
    context.lineWidth = thick
    context.beginPath()
    context.moveTo(14 + shift, 236)
    context.quadraticCurveTo(-4 + shift, 60, 26 + shift, -112)
    context.stroke()
  }
  context.lineCap = 'round'
  trunk('#ff2d95', 17, 1.5)
  trunk('#17052f', 14, -1)
  context.strokeStyle = 'rgba(255,45,149,0.4)'
  context.lineWidth = 2
  for (let ring = 0; ring < 15; ring += 1) {
    const y = 214 - ring * 21
    const t = (236 - y) / 348
    const x = (1 - t) ** 2 * 14 + 2 * t * (1 - t) * -4 + t * t * 26
    context.beginPath()
    context.moveTo(x - 6, y)
    context.lineTo(x + 6, y - 5)
    context.stroke()
  }
  ;[[-2.95, 128], [-2.5, 142], [-2, 118], [-1.45, 108], [-0.95, 128], [-0.5, 138], [-0.08, 122], [0.42, 96], [2.75, 96]].forEach(([angle, length], index) => {
    const endX = 26 + Math.cos(angle) * length
    const endY = -114 + Math.sin(angle) * length * 0.72 + 58
    const midX = 26 + Math.cos(angle) * length * 0.55
    const midY = -114 + Math.sin(angle) * length * 0.85 - 12
    context.fillStyle = index % 2 ? '#1d0a45' : '#140530'
    context.beginPath()
    context.moveTo(26, -114)
    context.quadraticCurveTo(midX, midY - 13, endX, endY)
    for (let tooth = 5; tooth >= 1; tooth -= 1) {
      const t = tooth / 6
      const x = (1 - t) ** 2 * 26 + 2 * t * (1 - t) * midX + t * t * endX
      const y = (1 - t) ** 2 * -114 + 2 * t * (1 - t) * midY + t * t * endY
      context.lineTo(x + 5, y + 27)
      context.lineTo(x - 3, y + 7)
    }
    context.closePath()
    context.fill()
    context.strokeStyle = index % 2 ? CYAN : '#ff5ab4'
    context.lineWidth = 2.6
    context.beginPath()
    context.moveTo(26, -114)
    context.quadraticCurveTo(midX, midY - 13, endX, endY)
    context.stroke()
  })
}

function paintCabinet(context: Context) {
  polygon(context, '#1a0840', [[-66, -158], [66, -158], [70, 162], [-70, 162]])
  polygon(context, '#2c0f63', [[66, -158], [88, -142], [92, 156], [70, 162]])
  context.strokeStyle = CYAN
  context.lineWidth = 3.5
  context.strokeRect(-67, -157, 134, 316)
  drawGlow(context, 0, -132, 90, PINK, 0.65)
  fillGradient(context, -58, -150, 116, 36, [[0, '#ff7ac0'], [1, PINK]])
  polygon(context, '#fff2a8', [[-30, -124], [-18, -142], [-6, -124]])
  polygon(context, CYAN, [[2, -142], [22, -142], [22, -124], [2, -124]])
  polygon(context, '#07010f', [[-56, -102], [56, -102], [50, 2], [-50, 2]])
  fillGradient(context, -44, -94, 88, 86, [[0, '#0b2a6a'], [1, '#3b0a6e']])
  ;[[0, 0, CYAN], [1, 1, PINK], [2, 0, '#ffe14d'], [3, 1, CYAN]].forEach(([column, row, color]) => {
    context.fillStyle = String(color)
    const x = -36 + Number(column) * 20
    const y = -84 + Number(row) * 16
    context.fillRect(x, y, 12, 6)
    context.fillRect(x - 3, y + 6, 18, 4)
  })
  context.fillStyle = '#ffffff'
  context.fillRect(-2, -44, 3, 12)
  polygon(context, '#7dff9b', [[-10, -16], [0, -28], [10, -16]])
  drawGlow(context, 0, -50, 84, CYAN, 0.4)
  polygon(context, '#4a1a8a', [[-54, 6], [54, 6], [74, 38], [-74, 38]])
  context.strokeStyle = '#d9c2ff'
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(-34, 26)
  context.lineTo(-38, 4)
  context.stroke()
  ;[[-38, 2, 8, PINK], [6, 22, 6, '#ffe14d'], [26, 20, 6, CYAN], [46, 24, 6, PINK]].forEach(([x, y, radius, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.arc(Number(x), Number(y), Number(radius), 0, TAU)
    context.fill()
  })
  context.fillStyle = '#0d0322'
  context.fillRect(-34, 66, 68, 66)
  context.fillStyle = '#ffb13d'
  ;[-18, 10].forEach((x) => context.fillRect(x, 78, 8, 17))
}

/** Letreiro em forma de fita cassete, sobre dois postes. */
function paintCassette(context: Context) {
  context.fillStyle = '#1c0845'
  ;[-92, 80].forEach((x) => context.fillRect(x, 40, 12, 124))
  drawGlow(context, 0, -44, 160, PINK, 0.45)
  context.fillStyle = '#1a0840'
  drawRoundedRect(context, -148, -138, 296, 184, 16)
  context.fill()
  context.strokeStyle = CYAN
  context.lineWidth = 5
  context.stroke()
  fillGradient(context, -126, -118, 252, 104, [[0, '#ffe14d'], [0.45, '#ff7a5c'], [1, PINK]])
  context.fillStyle = '#fff3fb'
  context.fillRect(-112, -108, 224, 22)
  context.fillStyle = '#0d0322'
  drawRoundedRect(context, -84, -74, 168, 48, 24)
  context.fill()
  ;[-52, 52].forEach((x) => {
    context.fillStyle = '#fff3fb'
    context.beginPath()
    context.arc(x, -50, 18, 0, TAU)
    context.fill()
    context.fillStyle = '#0d0322'
    for (let tooth = 0; tooth < 6; tooth += 1) {
      const angle = (tooth / 6) * TAU
      context.fillRect(x + Math.cos(angle) * 11 - 3, -50 + Math.sin(angle) * 11 - 3, 6, 6)
    }
  })
  polygon(context, '#36127a', [[-86, 42], [-72, 0], [72, 0], [86, 42]])
}

function paintSaucer(context: Context) {
  context.fillStyle = withAlpha('#bdf9ff', 0.85)
  context.beginPath()
  context.arc(0, -4, 22, Math.PI, 0)
  context.fill()
  const hull = context.createLinearGradient(0, -8, 0, 18)
  hull.addColorStop(0, '#f3c9ff')
  hull.addColorStop(1, '#7a1fae')
  context.fillStyle = hull
  context.beginPath()
  context.ellipse(0, 4, 56, 13, 0, 0, TAU)
  context.fill()
  ;[-36, -18, 0, 18, 36].forEach((x, index) => {
    context.fillStyle = index % 2 ? '#ffe14d' : CYAN
    context.beginPath()
    context.arc(x, 6, 4, 0, TAU)
    context.fill()
  })
}
