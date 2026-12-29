import {
  createClouds,
  createFalling,
  createFireworks,
  createLayer,
  createSprite,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]

const HOT = '#e8318f'
const HORIZON = 0.45

type Look = {
  skin: string
  hair: string
  style: 'long' | 'afro' | 'bob' | 'bun' | 'short' | 'braids' | 'scarf'
  top: string
  bottom: string
  outfit: 'dress' | 'flare' | 'shorts' | 'skirt'
  build: number
  /** Dança na cadeira de rodas. */
  chair?: boolean
}

/** Ângulos absolutos a partir de "para baixo"; positivo abre para a direita. */
type Pose = {
  lean: number
  sway: number
  armL: [number, number]
  armR: [number, number]
  legL: [number, number]
  legR: [number, number]
  /** 1 sorri, 0 faz boca de susto. */
  smile?: number
}

const PEOPLE: Look[] = [
  { skin: '#8a5434', hair: '#2a1716', style: 'afro', top: '#ffd34d', bottom: '#ffd34d', outfit: 'dress', build: 1 },
  { skin: '#f4c9a8', hair: '#d9652e', style: 'long', top: '#1fb0c4', bottom: '#1fb0c4', outfit: 'dress', build: 1.12 },
  { skin: '#c98a5c', hair: '#2b1a18', style: 'short', top: '#ffffff', bottom: '#e8318f', outfit: 'flare', build: 1.06 },
  { skin: '#5f3822', hair: '#1a1014', style: 'braids', top: '#e8318f', bottom: '#ffffff', outfit: 'skirt', build: 0.96 },
  { skin: '#ecb98e', hair: '#1d1620', style: 'bob', top: '#a86be0', bottom: '#a86be0', outfit: 'dress', build: 0.94, chair: true },
  { skin: '#e0a878', hair: '#7e4fc0', style: 'scarf', top: '#2fbf9b', bottom: '#fff3d0', outfit: 'flare', build: 1 },
  { skin: '#f7d7bf', hair: '#b9803e', style: 'short', top: '#ff8a4c', bottom: '#2f8fd0', outfit: 'shorts', build: 1.24 },
  { skin: '#a86c44', hair: '#4a2618', style: 'bun', top: '#ff9ccf', bottom: '#6b5bd0', outfit: 'skirt', build: 1.2 },
  { skin: '#70452b', hair: '#1a1014', style: 'short', top: '#7fe0d4', bottom: '#ffffff', outfit: 'shorts', build: 1.02 },
]

/** Vizinhos com outras roupas, para ninguém aparecer duas vezes na mesma cena. */
const NEIGHBOURS: Look[] = PEOPLE.map((person, index) => {
  const outfit = PEOPLE[(index + 4) % PEOPLE.length]
  return {
    ...person,
    hair: PEOPLE[(index + 2) % PEOPLE.length].hair,
    style: (['bun', 'bob', 'afro', 'long', 'short', 'braids', 'scarf', 'short', 'afro'] as const)[index],
    top: outfit.top,
    bottom: outfit.bottom,
    outfit: outfit.outfit,
    chair: index === 1,
  }
})

const STAND: Pose = { lean: 0, sway: 0, armL: [-0.25, -0.1], armR: [0.25, 0.1], legL: [-0.07, -0.02], legR: [0.07, 0.02] }
const HOORAY: Pose = { lean: 0, sway: 0, armL: [-2.75, -3.0], armR: [2.75, 3.0], legL: [-0.22, -0.08], legR: [0.22, 0.08] }

/** Cidade de bonecas à beira-mar: casas abertas, coreografia, patins e conversível. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 40)
    const town = createLayer(paintTown)
    const glasses = createSprite(460, 230, paintGlasses)
    const clouds = createClouds(random, '#fff4fa', 6, 'rgba(255,120,185,0.26)')
    const fireworks = createFireworks(random, [HOT, '#ffd34d', '#1fb0c4', '#a86be0'])
    const glitter = createFalling({
      random, count: 70, flip: true, speed: [0.03, 0.09], size: [0.5, 1.3], sway: 0.03,
      draw(context, index) {
        context.fillStyle = ['#ff4fa6', '#ffffff', '#ffd34d', '#7fe0ee', '#ffb3da'][index % 5]
        if (index % 5 === 0) heartPath(context, 0, 0, 8)
        else {
          context.beginPath()
          context.moveTo(0, -7)
          context.quadraticCurveTo(1, -1, 5, 0)
          context.quadraticCurveTo(1, 1, 0, 7)
          context.quadraticCurveTo(-1, 1, -5, 0)
          context.quadraticCurveTo(-1, -1, 0, -7)
        }
        context.fill()
      },
    })
    const balloons = Array.from({ length: 13 }, (_, index) => ({ x: random(), delay: random() * 0.35, speed: 0.85 + random() * 0.4, size: 0.7 + random() * 0.7, color: [HOT, '#ff9ccf', '#1fb0c4', '#ffd34d', '#a86be0'][index % 5] }))
    const spots = Array.from({ length: 16 }, () => ({ angle: random() * TAU, reach: 0.25 + random() * 0.75, size: 14 + random() * 20 }))

    let time = 0
    let beat = 0
    let joy = 0
    let oops = 0
    let party = 0
    let lift = 9
    let rocket = 11
    let nextShot = 0
    let current: LivingSceneViewport | null = null

    const launch = () => {
      rocket = 0
      emitAudioEvent?.({ cue: 'flyby', x: 0.4, intensity: 0.25 })
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4.5)
        oops = Math.max(0, oops - delta / 2.8)
        party = Math.max(0, party - delta / 9)
        beat += delta * 3.9 * (1 - smoothstep(oops * 4)) * (1 + joy * 0.15)
        lift += delta
        rocket += delta
        if (rocket > 24) launch()
        nextShot -= delta
        if (current && party > 0.05 && nextShot < 0) {
          fireworks.launch((0.12 + random() * 0.76) * current.width, current.height * 0.7, current.height * (0.1 + random() * 0.25), 160 + random() * 80)
          nextShot = 0.45
        }
        fireworks.update(delta)
        glitter.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') glitter.gust()
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'game-end' ? 2 : 1
          oops = 0
          lift = 0
          glitter.gust()
          if (rocket > 7) launch()
          if (moment === 'game-end') party = 1
        }
        if (moment === 'wrong') oops = 1
      },
      render(context, viewport) {
        const { width, height, density } = viewport
        const portrait = height > width
        const scale = viewportScale(viewport)
        const plan = layout(viewport)
        const happy = clamp(joy * 2)
        const stop = smoothstep(oops * 4)

        backdrop.draw(context, viewport, Math.sin(time * 0.1) * 6)
        drawSunRays(context, viewport, time)
        clouds.draw(context, viewport, time * 1.4, height * 0.05, height * 0.34, 0.95, scale)
        const slip = stop * 34 * scale
        glasses(
          context, width * (portrait ? 0.5 : 0.47) + Math.sin(time * 0.24) * 26 * scale,
          height * (portrait ? 0.2 : 0.165) + Math.sin(time * 0.6) * 7 * scale + slip,
          (portrait ? 0.68 : 0.98) * scale, Math.sin(time * 0.35) * 0.04 + stop * 0.2 + Math.sin(time * 6) * happy * 0.04,
        )
        drawRocket(context, width * (portrait ? 0.34 : 0.335), height, scale * (portrait ? 0.8 : 1), rocket)
        drawSea(context, viewport, time)
        drawBoat(context, lerp(0.2, 0.8, wrap(time * 0.012 + 0.45)) * width, height * (HORIZON + 0.035), 0.9 * scale, time)
        ;[0, 1, 2].forEach((index) => {
          const leap = wrap((time + index * 0.42) / (happy > 0 ? 2.6 : 5.6)) * (happy > 0 ? 1.5 : 3)
          if (leap < 1) drawDolphin(context, width * (portrait ? 0.38 : 0.4) + (index * 0.05 + leap * 0.15) * width, height * (HORIZON + 0.085), 0.82 * scale, leap)
        })

        town.draw(context, viewport)
        drawResidents(context, plan, time, happy, stop)
        drawPool(context, plan, time, scale)
        drawStage(context, plan, time, happy, stop)

        // Coreografia: quatro passos de oito tempos, em fileiras.
        const order = portrait ? [3, 6, 5, 1, 2, 0, 4] : [3, 6, 8, 5, 1, 7, 2, 0, 4]
        order.map((person, slot) => {
          const back = slot < order.length / 2 ? 0 : 1
          const inRow = back ? slot - Math.ceil(order.length / 2) : slot
          const total = back ? Math.floor(order.length / 2) : Math.ceil(order.length / 2)
          return { person, slot, row: back, u: total > 1 ? inRow / (total - 1) - 0.5 : 0 }
        }).forEach(({ person, slot, row, u }) => {
          const size = plan.dancer * (row ? 1.12 : 0.94)
          const { pose, jump, turn } = dance(beat - slot * 0.07, happy)
          const tumble = stop * (slot === order.length - 2 ? 1 : 0)
          const x = plan.stageX + u * plan.stageWide * (row ? 0.74 : 0.86)
          const y = plan.stageY + (row ? 13 : -9) * plan.unit
          drawPerson(context, x, y - jump * size * 0.2 + tumble * size * 0.3, size, mixPose(pose, tumble ? SIT : SHRUG, stop), PEOPLE[person], tumble ? 1 : turn, beat)
        })
        drawDiscoLight(context, plan, spots, time, happy, stop, density)

        if (!portrait) {
          drawPalm(context, width * 0.262, height * 0.795, 0.66 * scale, time, 2)
          drawPalm(context, width * 0.735, height * 0.79, 0.6 * scale, time, 3)
        }

        // Conversível cruza a orla; patinadores desenham oitos na frente.
        const trip = wrap(time / 12 + 0.32)
        const way = Math.floor(time / 12 + 0.32) % 2 ? -1 : 1
        const carX = lerp(-0.3, 1.3, way > 0 ? trip : 1 - trip) * width
        drawConvertible(context, carX, plan.roadY, plan.car, way, time, happy)
        const skaters = [0, 7, 2, 6]
        skaters.map((person, index) => {
          const angle = time * (0.62 + happy * 0.2) + index * (TAU / 4)
          return { person, index, angle, depth: Math.sin(angle * 2), x: 0.5 + Math.sin(angle) * (portrait ? 0.4 : 0.42) }
        }).sort((a, b) => a.depth - b.depth).forEach(({ person, index, angle, depth, x }) => {
          if (portrait && index === 3) return
          drawSkater(context, x * width, plan.skateY + depth * 20 * plan.unit, plan.skater * (1 + depth * 0.1), angle, NEIGHBOURS[person], time + index, happy, stop)
        })

        ;[-0.005, 1.005].forEach((u, index) => {
          drawPalm(context, u * width, height * 1.03, (1.05 + index * 0.07) * scale * (portrait ? 0.8 : 1), time, index)
        })
        fireworks.draw(context)
        if (lift < 5) {
          balloons.forEach((balloon) => {
            const age = clamp((lift - balloon.delay) * 0.29 * balloon.speed)
            if (age <= 0 || age >= 1) return
            drawBalloon(context, balloon.x * width + Math.sin(time * 1.8 + balloon.delay * 20) * 16 * scale, lerp(height * 1.12, -height * 0.2, age), 34 * balloon.size * scale, balloon.color)
          })
        }
        glitter.draw(context, viewport)
      },
    }
  },
}

type Plan = {
  unit: number
  houseWide: number
  houseTall: number
  houseBase: number
  stageX: number
  stageY: number
  stageWide: number
  dancer: number
  roadY: number
  car: number
  skateY: number
  skater: number
  poolX: number
  poolY: number
  width: number
  portrait: boolean
}

function layout({ width, height }: LivingSceneViewport): Plan {
  const portrait = height > width
  const unit = Math.min(width / (portrait ? 520 : 1280), height / 720)
  const houseWide = width * (portrait ? 0.4 : 0.245)
  return {
    unit,
    width,
    portrait,
    houseWide,
    houseTall: Math.min(height * 0.55, houseWide * 1.42),
    houseBase: height * (portrait ? 0.665 : 0.775),
    stageX: width * 0.5,
    stageY: height * (portrait ? 0.755 : 0.745),
    stageWide: width * (portrait ? 0.86 : 0.35),
    dancer: (portrait ? 128 : 142) * unit,
    roadY: height * (portrait ? 0.87 : 0.875),
    car: (portrait ? 0.92 : 1.12) * unit,
    skateY: height * (portrait ? 0.945 : 0.955),
    skater: (portrait ? 142 : 168) * unit,
    poolX: width * (portrait ? 0.64 : 0.695),
    poolY: height * (portrait ? 0.665 : 0.775),
  }
}

/* ── Céu, mar e chão ──────────────────────────────────────────────────────── */

function heartPath(context: Context, x: number, y: number, size: number) {
  context.beginPath()
  context.moveTo(x, y + size * 0.86)
  context.bezierCurveTo(x - size * 1.5, y - size * 0.1, x - size * 0.92, y - size * 1.16, x, y - size * 0.42)
  context.bezierCurveTo(x + size * 0.92, y - size * 1.16, x + size * 1.5, y - size * 0.1, x, y + size * 0.86)
  context.closePath()
}

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height * 0.5, [[0, '#5cc9f0'], [0.45, '#a9e2f7'], [0.75, '#ffd9ea'], [1, '#ffb6d6']])
  const unit = height / 720
  // Morros de algodão-doce atrás do mar.
  ;[[0.1, 0.12, '#f7a3cf'], [0.27, 0.085, '#ffbbdc'], [0.74, 0.1, '#ffbbdc'], [0.92, 0.14, '#f7a3cf']].forEach(([x, tall, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.ellipse(Number(x) * width, height * HORIZON, width * 0.16, height * Number(tall), 0, Math.PI, TAU)
    context.fill()
  })
  fillGradient(context, -40, height * HORIZON, width + 80, height * 0.16, [[0, '#8fe6ee'], [0.35, '#3cc4d8'], [1, '#26a9c6']])
  // Areia, calçada quadriculada e rua.
  fillGradient(context, -40, height * 0.585, width + 80, height * 0.42, [[0, '#ffe9cf'], [0.5, '#ffd3c6'], [1, '#ffb9cf']])
  context.fillStyle = 'rgba(255,255,255,0.8)'
  context.beginPath()
  context.moveTo(-40, height * 0.58)
  for (let x = -40; x <= width + 40; x += 20) context.lineTo(x, height * (0.585 + Math.sin(x * 0.02) * 0.004))
  for (let x = width + 40; x >= -40; x -= 20) context.lineTo(x, height * (0.594 + Math.sin(x * 0.02 + 1) * 0.005))
  context.fill()
  // Guarda-sóis na areia.
  ;[[0.33, '#1fb0c4'], [0.415, '#ffd34d'], [0.6, '#e8318f'], [0.665, '#a86be0']].forEach(([u, color], index) => {
    const x = Number(u) * width
    const y = height * (0.64 + (index % 2) * 0.012)
    const wide = 34 * unit
    context.fillStyle = 'rgba(190,90,110,0.22)'
    context.beginPath()
    context.ellipse(x + 10 * unit, y, wide, 5 * unit, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.fillRect(x - 1.5 * unit, y - 62 * unit, 3 * unit, 62 * unit)
    for (let panel = 0; panel < 5; panel += 1) {
      context.fillStyle = panel % 2 ? '#ffffff' : String(color)
      context.beginPath()
      context.moveTo(x, y - 74 * unit)
      context.quadraticCurveTo(x + (panel - 2.5) * wide * 0.36, y - 70 * unit, x + (panel - 2.5) * wide * 0.4, y - 48 * unit)
      context.lineTo(x + (panel - 1.5) * wide * 0.4, y - 48 * unit)
      context.quadraticCurveTo(x + (panel - 1.5) * wide * 0.36, y - 70 * unit, x, y - 74 * unit)
      context.fill()
    }
  })
  const road = height * 0.82
  fillGradient(context, -40, road - 24 * unit, width + 80, 26 * unit, [[0, '#ffffff'], [1, '#ffd3e6']])
  fillGradient(context, -40, road, width + 80, height * 0.09, [[0, '#c9b2f2'], [1, '#ad92e2']])
  context.fillStyle = '#fff3d0'
  for (let x = -40; x < width + 40; x += 92 * unit) context.fillRect(x, road + height * 0.042, 50 * unit, 5 * unit)
  const walk = road + height * 0.09
  fillGradient(context, -40, walk, width + 80, height - walk + 10, [[0, '#fff0f8'], [1, '#ffc4e0']])
  for (let row = 0; row < 4; row += 1) {
    for (let x = -8; x < 9; x += 1) {
      if ((row + x) % 2) continue
      const near = [0, 0.18, 0.44, 0.78, 1.2]
      const y1 = lerp(walk, height, near[row])
      const y2 = lerp(walk, height, near[row + 1])
      const spread = (y: number) => (width / 9) * (1 + (y - walk) / (height * 0.18))
      context.fillStyle = 'rgba(255,111,181,0.32)'
      context.beginPath()
      context.moveTo(width / 2 + x * spread(y1), y1)
      context.lineTo(width / 2 + (x + 1) * spread(y1), y1)
      context.lineTo(width / 2 + (x + 1) * spread(y2), y2)
      context.lineTo(width / 2 + x * spread(y2), y2)
      context.fill()
    }
  }
  context.fillStyle = '#ffffff'
  context.fillRect(-40, walk - 4 * unit, width + 80, 9 * unit)
}

function drawSunRays(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const x = width * 0.5
  const y = height * HORIZON
  const reach = Math.max(width, height) * 0.8
  context.save()
  context.beginPath()
  context.rect(0, 0, width, y)
  context.clip()
  context.translate(x, y)
  context.rotate(time * 0.018)
  context.fillStyle = 'rgba(255,255,255,0.2)'
  context.beginPath()
  for (let ray = 0; ray < 20; ray += 1) {
    const angle = (ray / 20) * TAU
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    context.lineTo(Math.cos(angle + 0.14) * reach, Math.sin(angle + 0.14) * reach)
  }
  context.fill()
  context.restore()
  drawGlow(context, x, y, height * 0.3, '#fff0b8', 0.7)
}

function drawSea(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const top = height * HORIZON
  fillGradient(context, 0, top, width, height * 0.14, [[0, '#9ceaf0'], [0.35, '#45c9dc'], [1, '#2bb0cc']])
  drawWaterGlints(context, 0, top, width, height * 0.585, time, '#ffffff', 0.8)
  context.fillStyle = 'rgba(255,255,255,0.75)'
  context.beginPath()
  const swell = Math.sin(time * 0.8) * height * 0.006
  context.moveTo(0, height * 0.6)
  for (let x = 0; x <= width + 16; x += 16) context.lineTo(x, height * 0.578 + swell + Math.sin(x * 0.018 + time * 0.7) * 4)
  for (let x = width + 16; x >= 0; x -= 16) context.lineTo(x, height * 0.589 + swell * 1.5 + Math.sin(x * 0.024 + time) * 4)
  context.fill()
}

/** Óculos de coração feitos de nuvem, com lentes de vitral. */
function paintGlasses(context: Context) {
  const puff = (points: readonly Point[], radius: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    points.forEach(([x, y], index) => {
      const size = radius * (0.82 + ((index * 37) % 10) / 26)
      context.moveTo(x + size, y)
      context.arc(x, y, size, 0, TAU)
    })
    context.fill()
  }
  const outline = (center: number, count = 24): Point[] => Array.from({ length: count }, (_, index) => {
    const t = (index / count) * TAU
    return [center + 5.6 * 16 * Math.sin(t) ** 3, -5 - 5.4 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]
  })
  const bridge: Point[] = [[-20, -22], [-7, -28], [7, -28], [20, -22], [-196, -46], [-210, -40], [196, -46], [210, -40]]
  ;[[7, 'rgba(226,90,160,0.4)'], [0, '#ffffff']].forEach(([shift, color]) => {
    ;[-102, 102].forEach((center) => puff(outline(center).map(([x, y]): Point => [x, y + Number(shift)]), 19, String(color)))
    puff(bridge.map(([x, y]): Point => [x, y + Number(shift)]), 15, String(color))
  })
  ;[-102, 102].forEach((center) => {
    context.save()
    context.beginPath()
    outline(center, 90).forEach(([x, y]) => context.lineTo(center + (x - center) * 0.86, -2 + (y + 5) * 0.86))
    context.closePath()
    context.clip()
    const lens = context.createLinearGradient(center - 80, -90, center + 60, 90)
    lens.addColorStop(0, '#ff9ccf')
    lens.addColorStop(0.5, '#f2459c')
    lens.addColorStop(1, '#a93fc4')
    context.fillStyle = lens
    context.fillRect(center - 110, -110, 220, 220)
    context.fillStyle = 'rgba(255,255,255,0.4)'
    ;[[-66, 26], [-26, 10]].forEach(([shift, wide]) => {
      context.beginPath()
      context.moveTo(center + shift, -110)
      context.lineTo(center + shift + wide, -110)
      context.lineTo(center + shift + wide - 70, 110)
      context.lineTo(center + shift - 70, 110)
      context.fill()
    })
    context.restore()
  })
}

function drawRocket(context: Context, x: number, height: number, scale: number, clock: number) {
  if (clock > 8) return
  const climb = (clock / 6) ** 2
  const base = height * (HORIZON + 0.03)
  const y = base - climb * height * 0.9
  for (let puff = 0; puff < 20; puff += 1) {
    const at = (puff / 20) * Math.min(climb, 0.55)
    const age = clamp(clock / 8 - puff * 0.008)
    context.fillStyle = withAlpha(puff % 2 ? '#ffffff' : '#ffd0e6', clamp((8 - clock) / 2.5) * 0.85 * smoothstep(clock * 2))
    context.beginPath()
    context.arc(x + Math.sin(puff * 2.4) * (5 + age * 16) * scale, base - at * height * 0.9 + 28 * scale, (10 + age * 26) * scale, 0, TAU)
    context.fill()
  }
  if (y < -120) return
  context.save()
  context.translate(x + Math.sin(clock * 9) * 1.5, y)
  context.scale(scale, scale)
  context.fillStyle = '#ffd34d'
  context.beginPath()
  context.moveTo(-9, 30)
  context.quadraticCurveTo(0, 66 + Math.sin(clock * 30) * 8, 9, 30)
  context.fill()
  context.fillStyle = HOT
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(side * 12, 2)
    context.quadraticCurveTo(side * 34, 16, side * 28, 38)
    context.quadraticCurveTo(side * 20, 26, side * 11, 28)
    context.fill()
  })
  const body = context.createLinearGradient(-18, 0, 18, 0)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(0.6, '#ffc3df')
  body.addColorStop(1, '#e873ae')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(0, -58)
  context.quadraticCurveTo(26, -20, 13, 30)
  context.lineTo(-13, 30)
  context.quadraticCurveTo(-26, -20, 0, -58)
  context.fill()
  context.fillStyle = HOT
  heartPath(context, 0, -12, 9)
  context.fill()
  context.restore()
}

function drawBoat(context: Context, x: number, y: number, scale: number, time: number) {
  context.save()
  context.translate(x, y + Math.sin(time * 1.3) * 3 * scale)
  context.rotate(Math.sin(time * 1.1) * 0.05)
  context.scale(scale, scale)
  context.fillStyle = '#ffffff'
  context.fillRect(-2, -86, 4, 80)
  ;[[-6, -58, '#ff6fb5'], [6, 46, '#ffd34d']].forEach(([from, to, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.moveTo(Number(from), -84)
    context.quadraticCurveTo(Number(to) * 0.85, -52, Number(to), -14)
    context.lineTo(Number(from), -14)
    context.fill()
    context.fillStyle = 'rgba(255,255,255,0.55)'
    context.beginPath()
    context.moveTo(lerp(Number(from), Number(to), 0.36), -50)
    context.lineTo(Number(from), -50)
    context.lineTo(Number(from), -34)
    context.lineTo(lerp(Number(from), Number(to), 0.62), -34)
    context.fill()
  })
  context.fillStyle = '#e8318f'
  context.beginPath()
  context.moveTo(-58, -10)
  context.lineTo(60, -10)
  context.quadraticCurveTo(46, 14, 26, 14)
  context.lineTo(-34, 14)
  context.quadraticCurveTo(-50, 10, -58, -10)
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillRect(-54, -10, 110, 5)
  context.restore()
}

function drawDolphin(context: Context, x: number, waterY: number, scale: number, leap: number) {
  const arc = Math.sin(leap * Math.PI)
  const angle = lerp(-0.95, 0.95, leap)
  ;[[0.06, -0.07], [0.94, 0.07]].forEach(([when, side]) => {
    const near = clamp(1 - Math.abs(leap - when) * 7)
    for (let drop = 0; drop < 7; drop += 1) {
      context.fillStyle = `rgba(255,255,255,${near * 0.95})`
      context.beginPath()
      context.arc(x + (side * 260 + (drop - 3) * 13) * scale, waterY - near * (26 - Math.abs(drop - 3) * 6) * scale, (5 - Math.abs(drop - 3) * 0.7) * scale, 0, TAU)
      context.fill()
    }
  })
  context.save()
  context.beginPath()
  context.rect(x - 400 * scale, waterY - 500 * scale, 800 * scale, 502 * scale)
  context.clip()
  context.translate(x, waterY + (44 - arc * 128) * scale)
  context.rotate(angle)
  context.scale(scale, scale)
  context.fillStyle = '#4a8fc7'
  context.beginPath()
  context.moveTo(-58, 2)
  context.quadraticCurveTo(-82, -4, -92, -20)
  context.quadraticCurveTo(-74, -20, -62, -8)
  context.moveTo(-58, 2)
  context.quadraticCurveTo(-82, 10, -94, 24)
  context.quadraticCurveTo(-72, 20, -58, 8)
  context.moveTo(-14, -18)
  context.quadraticCurveTo(-16, -40, -34, -44)
  context.quadraticCurveTo(-24, -24, -32, -14)
  context.fill()
  context.fillStyle = '#5aa6da'
  context.beginPath()
  context.moveTo(-66, 2)
  context.quadraticCurveTo(-26, -30, 26, -20)
  context.quadraticCurveTo(48, -16, 54, -4)
  context.quadraticCurveTo(66, -2, 76, 4)
  context.quadraticCurveTo(66, 9, 50, 8)
  context.quadraticCurveTo(4, 26, -66, 2)
  context.fill()
  context.fillStyle = '#e6f6ff'
  context.beginPath()
  context.moveTo(70, 6)
  context.quadraticCurveTo(28, 6, -34, 9)
  context.quadraticCurveTo(12, 23, 50, 8)
  context.fill()
  context.fillStyle = '#4a8fc7'
  context.beginPath()
  context.moveTo(18, 8)
  context.quadraticCurveTo(10, 30, -8, 32)
  context.quadraticCurveTo(-2, 18, 2, 8)
  context.fill()
  context.fillStyle = '#1c3550'
  context.beginPath()
  context.arc(44, -5, 3, 0, TAU)
  context.fill()
  context.restore()
}

/* ── Casas de boneca ──────────────────────────────────────────────────────── */

const ROOMS = [
  { wall: '#ffe3f0', side: '#f5b7d6', floor: '#e8a7b8', kind: 'bed' },
  { wall: '#c9f1f2', side: '#93d7dd', floor: '#f2c9a4', kind: 'bath' },
  { wall: '#fff1c4', side: '#f3d383', floor: '#e6a9b4', kind: 'closet' },
  { wall: '#e9d8ff', side: '#c5a8ee', floor: '#dba3bd', kind: 'sofa' },
  { wall: '#ffd0e4', side: '#f096c2', floor: '#efc79e', kind: 'kitchen' },
  { wall: '#d6f5dd', side: '#9fdcb4', floor: '#e2a6bb', kind: 'music' },
] as const

/** Centro do piso de cada cômodo, para os moradores. */
function roomSpot(plan: Plan, house: number, room: number) {
  const left = house ? plan.width - plan.houseWide : 0
  const wide = plan.houseWide
  const tall = plan.houseTall
  const column = room % 2
  const row = Math.floor(room / 2)
  return { x: left + wide * (0.27 + column * 0.46), y: plan.houseBase - tall * (0.035 + (2 - row) * 0.32), tall: tall * 0.3 }
}

function paintTown(context: Context, viewport: LivingSceneViewport) {
  const plan = layout(viewport)
  const { width } = viewport
  context.fillStyle = 'rgba(190,60,120,0.2)'
  ;[0, width - plan.houseWide].forEach((left) => {
    context.beginPath()
    context.ellipse(left + plan.houseWide / 2, plan.houseBase + 4, plan.houseWide * 0.58, plan.houseTall * 0.035, 0, 0, TAU)
    context.fill()
  })
  paintHouse(context, 0, plan, 0)
  paintHouse(context, width - plan.houseWide, plan, 3)
}

function paintHouse(context: Context, left: number, plan: Plan, shift: number) {
  const { houseWide: wide, houseTall: tall, houseBase: base } = plan
  const top = base - tall
  const unit = wide / 310
  // Telhado de escamas com janelinha de coração.
  const peak = top - wide * 0.34
  context.save()
  context.beginPath()
  context.moveTo(left - 14 * unit, top + 4 * unit)
  context.quadraticCurveTo(left + wide * 0.26, top - wide * 0.1, left + wide * 0.5, peak)
  context.quadraticCurveTo(left + wide * 0.74, top - wide * 0.1, left + wide + 14 * unit, top + 4 * unit)
  context.closePath()
  context.fillStyle = '#e8318f'
  context.fill()
  context.clip()
  for (let row = 0; row < 9; row += 1) {
    for (let tile = -1; tile < 15; tile += 1) {
      const x = left + (tile + (row % 2) * 0.5) * 24 * unit
      const y = peak + row * 15 * unit
      context.fillStyle = (tile + row) % 3 ? (row % 2 ? '#f0479d' : '#e2358f') : '#ff74b8'
      context.beginPath()
      context.arc(x, y, 14 * unit, 0, Math.PI)
      context.fill()
    }
  }
  context.restore()
  context.fillStyle = '#ffffff'
  heartPath(context, left + wide / 2, top - wide * 0.115, 27 * unit)
  context.fill()
  context.fillStyle = '#9be6f2'
  heartPath(context, left + wide / 2, top - wide * 0.115, 19 * unit)
  context.fill()
  // Estrutura branca e rosa.
  const body = context.createLinearGradient(left, 0, left + wide, 0)
  body.addColorStop(0, '#ff9acb')
  body.addColorStop(0.5, '#ffb7da')
  body.addColorStop(1, '#f07fb8')
  context.fillStyle = body
  context.fillRect(left, top, wide, tall)
  const roomWide = wide * 0.44
  const roomTall = tall * 0.285
  for (let index = 0; index < 6; index += 1) {
    const look = ROOMS[(index + shift) % 6]
    const x = left + wide * (0.05 + (index % 2) * 0.46)
    const y = top + tall * (0.035 + Math.floor(index / 2) * 0.32)
    paintRoom(context, x, y, roomWide, roomTall, look, unit)
  }
  context.fillStyle = '#ffffff'
  ;[0, 1, 2, 3].forEach((floor) => context.fillRect(left - 5 * unit, top + tall * (0.32 * floor) - (floor ? 0 : 5 * unit), wide + 10 * unit, tall * 0.03))
  ;[0, 0.4875, 0.975].forEach((column) => context.fillRect(left + wide * column, top, wide * 0.027, tall))
  context.fillStyle = '#ffd3e8'
  for (let scallop = 0; scallop < 16; scallop += 1) {
    context.beginPath()
    context.arc(left + (scallop + 0.5) * (wide / 16), top + 5 * unit, wide / 32, 0, Math.PI)
    context.fill()
  }
}

function paintRoom(context: Context, x: number, y: number, wide: number, tall: number, look: (typeof ROOMS)[number], unit: number) {
  const inset = wide * 0.13
  const quad = (points: readonly Point[], color: string) => {
    context.fillStyle = color
    context.beginPath()
    points.forEach(([px, py]) => context.lineTo(px, py))
    context.fill()
  }
  const right = x + wide
  const bottom = y + tall
  const back = { left: x + inset, right: right - inset, top: y + inset * 0.5, bottom: bottom - inset * 0.8 }
  quad([[x, y], [right, y], [right, bottom], [x, bottom]], look.side)
  quad([[right, y], [back.right, back.top], [back.right, back.bottom], [right, bottom]], shade(look.side, -0.14))
  quad([[x, y], [right, y], [back.right, back.top], [back.left, back.top]], '#fffafd')
  quad([[x, bottom], [right, bottom], [back.right, back.bottom], [back.left, back.bottom]], look.floor)
  context.fillStyle = look.wall
  context.fillRect(back.left, back.top, back.right - back.left, back.bottom - back.top)
  context.fillStyle = 'rgba(255,255,255,0.6)'
  for (let stripe = 0; stripe < 5; stripe += 1) context.fillRect(back.left + ((stripe + 0.2) * (back.right - back.left)) / 5, back.top, (back.right - back.left) / 13, back.bottom - back.top)
  const floor = bottom - inset * 0.42
  const box = (px: number, py: number, w: number, h: number, color: string, radius = 4) => {
    context.fillStyle = color
    drawRoundedRect(context, x + px * wide, floor - (py + h) * tall, w * wide, h * tall, radius * unit)
    context.fill()
  }
  const { kind } = look
  if (kind === 'bed') {
    box(0.1, 0, 0.09, 0.56, '#e8318f', 6)
    box(0.13, 0.06, 0.56, 0.2, '#ff8cc6', 6)
    box(0.15, 0.22, 0.2, 0.12, '#ffffff', 6)
    box(0.36, 0.05, 0.36, 0.24, '#8fdde6', 7)
  } else if (kind === 'bath') {
    box(0.12, 0.05, 0.56, 0.26, '#ffffff', 14)
    context.fillStyle = 'rgba(255,255,255,0.95)'
    ;[0.2, 0.29, 0.38, 0.48, 0.58].forEach((bubble, index) => {
      context.beginPath()
      context.arc(x + bubble * wide, floor - tall * (0.32 + (index % 2) * 0.04), 9 * unit, 0, TAU)
      context.fill()
    })
    box(0.72, 0.3, 0.14, 0.36, '#ffd34d', 20)
    box(0.74, 0.33, 0.1, 0.3, '#eafcff', 20)
  } else if (kind === 'closet') {
    box(0.13, 0, 0.5, 0.72, '#ffffff', 5)
    ;['#e8318f', '#1fb0c4', '#ffd34d', '#a86be0', '#ff8a4c', '#2fbf9b'].forEach((dress, index) => box(0.17 + index * 0.073, 0.18, 0.055, 0.4, dress, 4))
    ;[0.18, 0.34, 0.5].forEach((shoe) => box(shoe, 0.04, 0.09, 0.06, '#ff6fb5', 4))
  } else if (kind === 'sofa') {
    box(0.12, 0.16, 0.6, 0.3, '#e8318f', 12)
    box(0.1, 0.04, 0.64, 0.2, '#ff74b8', 10)
    box(0.79, 0, 0.03, 0.56, '#ffffff', 2)
    quad([[x + 0.73 * wide, floor - 0.5 * tall], [x + 0.88 * wide, floor - 0.5 * tall], [x + 0.84 * wide, floor - 0.68 * tall], [x + 0.77 * wide, floor - 0.68 * tall]], '#ffd34d')
  } else if (kind === 'kitchen') {
    box(0.12, 0, 0.22, 0.64, '#7fdde4', 7)
    box(0.15, 0.3, 0.03, 0.2, '#ffffff', 2)
    box(0.36, 0, 0.5, 0.28, '#ffffff', 4)
    box(0.34, 0.27, 0.54, 0.05, '#e8318f', 3)
    box(0.66, 0.32, 0.14, 0.1, '#ffd34d', 6)
    box(0.44, 0.52, 0.4, 0.14, '#ff9acb', 4)
  } else {
    box(0.12, 0.02, 0.4, 0.42, '#ffffff', 5)
    box(0.12, 0.2, 0.44, 0.07, '#4a2440', 2)
    box(0.13, 0.21, 0.42, 0.05, '#fff7ea', 1)
    box(0.76, 0.04, 0.1, 0.46, '#ff8a4c', 12)
  }
  const shadow = context.createLinearGradient(0, y, 0, y + tall)
  shadow.addColorStop(0, 'rgba(160,30,100,0.2)')
  shadow.addColorStop(0.35, 'rgba(160,30,100,0)')
  context.fillStyle = shadow
  context.fillRect(x, y, wide, tall)
}

function drawResidents(context: Context, plan: Plan, time: number, happy: number, stop: number) {
  for (let house = 0; house < 2; house += 1) {
    for (let room = 0; room < 6; room += 1) {
      if ((room + house * 5) % 5 === 4) continue
      const spot = roomSpot(plan, house, room)
      const index = (room * 2 + house * 5) % PEOPLE.length
      const phase = time * 1.1 + room * 1.7 + house
      const wander = Math.sin(phase * 0.35) * plan.houseWide * 0.07
      const wave = Math.sin(time * 7 + room) * 0.28
      const waving: Pose = {
        ...STAND,
        sway: Math.sin(phase * 1.6) * 0.03,
        armR: [2.5, 2.75 + wave],
        armL: room % 2 ? [-2.4, -2.8 - wave] : [-0.7, 0.9],
      }
      const pose = mixPose(mixPose(waving, HOORAY, happy), SHRUG, stop)
      const jump = Math.abs(Math.sin(time * 5.5 + room)) * happy
      drawPerson(context, spot.x + wander, spot.y - jump * spot.tall * 0.1, spot.tall * 0.8, pose, NEIGHBOURS[index], 1, time + room)
    }
  }
}

/** Escorregador da casa até a piscina, com gente descendo e boia de flamingo. */
function drawPool(context: Context, plan: Plan, time: number, scale: number) {
  const { poolX, poolY, houseWide, houseTall, houseBase, unit } = plan
  const wide = plan.portrait ? 92 * unit : 128 * unit
  const tall = wide * 0.24
  const water = context.createLinearGradient(0, poolY - tall, 0, poolY + tall)
  water.addColorStop(0, '#3fc6dc')
  water.addColorStop(1, '#8feaf2')
  ;[['#ffffff', 1.12, 5], ['#ff9acb', 1.06, 2]].forEach(([color, grow, drop]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.ellipse(poolX, poolY + Number(drop) * unit, wide * Number(grow), tall * Number(grow) * 1.05, 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = water
  context.beginPath()
  context.ellipse(poolX, poolY, wide * 0.96, tall * 0.92, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.75)'
  context.lineWidth = 2 * unit
  const ride = wrap(time / 5.5)
  const splash = clamp((ride - 0.6) / 0.3)
  ;[0, 0.5].forEach((offset) => {
    const ring = wrap(time * 0.35 + offset)
    context.globalAlpha = 1 - ring
    context.beginPath()
    context.ellipse(poolX - wide * 0.25, poolY, wide * ring * 0.62, tall * ring * 0.62, 0, 0, TAU)
    context.stroke()
  })
  context.globalAlpha = 1
  drawFlamingo(context, poolX + wide * 0.42 + Math.sin(time * 0.6) * 9 * unit, poolY + tall * 0.12 + Math.sin(time * 1.6) * 2, unit * (plan.portrait ? 0.62 : 0.8), time)

  const from: Point = [plan.width - houseWide + 4, houseBase - houseTall * 0.66]
  const to: Point = [poolX - wide * 0.3, poolY - tall * 0.5]
  const at = (t: number): Point => {
    const u = 1 - t
    const c1: Point = [lerp(from[0], to[0], 0.42), from[1] - 6 * unit]
    const c2: Point = [lerp(from[0], to[0], 0.4), to[1] + 4 * unit]
    return [
      u ** 3 * from[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * to[0],
      u ** 3 * from[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * to[1],
    ]
  }
  context.lineCap = 'round'
  context.strokeStyle = '#ffffff'
  context.lineWidth = 6 * unit
  ;[0.3, 0.52].forEach((t) => {
    const [x, y] = at(t)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x, plan.houseBase + 2)
    context.stroke()
  })
  ;[['#d9287f', 27, 5], ['#ff86c3', 23, 0], ['#ffc4e0', 9, -2]].forEach(([color, thick, drop]) => {
    context.strokeStyle = String(color)
    context.lineWidth = Number(thick) * unit
    context.beginPath()
    for (let step = 0; step <= 22; step += 1) {
      const [x, y] = at(step / 22)
      context.lineTo(x, y + Number(drop) * unit)
    }
    context.stroke()
  })
  const person = NEIGHBOURS[Math.floor(time / 5.5) % PEOPLE.length]
  if (ride < 0.6 && !person.chair) {
    const t = smoothstep(ride / 0.6 * 0.94 + 0.03) ** 1.2
    const [x, y] = at(t)
    const [nextX, nextY] = at(Math.min(1, t + 0.03))
    const size = plan.dancer * 0.72
    context.save()
    context.globalAlpha = smoothstep(ride * 14) * smoothstep((0.6 - ride) * 30)
    context.translate(x, y - 7 * unit)
    context.rotate(Math.atan2(nextY - y, nextX - x) + Math.PI)
    drawPerson(context, 0, size * 0.42, size, { lean: 0.35, sway: 0, armL: [-2.6, -2.9], armR: [2.7, 3], legL: [-1.35, -1.45], legR: [-1.2, -1.4] }, person, 1, time)
    context.restore()
  }
  if (splash > 0 && splash < 1) {
    for (let drop = 0; drop < 15; drop += 1) {
      const angle = -Math.PI * ((drop + 0.5) / 15)
      const reach = splash * (34 + ((drop * 29) % 38)) * unit
      context.fillStyle = `rgba(235,253,255,${1 - splash})`
      context.beginPath()
      context.ellipse(to[0] + Math.cos(angle) * reach, to[1] + Math.sin(angle) * reach * 2 + splash * splash * 90 * unit, 5 * unit, 7.5 * unit, 0, 0, TAU)
      context.fill()
    }
    drawGlow(context, to[0], to[1], 50 * scale, '#ffffff', (1 - splash) * 0.6)
  }
}

function drawFlamingo(context: Context, x: number, y: number, scale: number, time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 1.3) * 0.06)
  context.scale(scale, scale)
  context.fillStyle = '#ff5fae'
  context.beginPath()
  context.ellipse(0, -5, 45, 17, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ff9dcd'
  context.beginPath()
  context.ellipse(0, -10, 42, 13, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#52cbe0'
  context.beginPath()
  context.ellipse(4, -10, 21, 6, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#ff74b9'
  context.lineWidth = 12
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-34, -13)
  context.bezierCurveTo(-60, -44, -18, -56, -36, -80)
  context.quadraticCurveTo(-46, -92, -56, -78)
  context.stroke()
  context.fillStyle = '#4a2440'
  context.beginPath()
  context.moveTo(-60, -83)
  context.quadraticCurveTo(-76, -76, -68, -60)
  context.quadraticCurveTo(-60, -64, -53, -72)
  context.fill()
  context.beginPath()
  context.arc(-47, -84, 2.4, 0, TAU)
  context.fill()
  context.restore()
}

/* ── Palco ────────────────────────────────────────────────────────────────── */

function drawStage(context: Context, plan: Plan, time: number, happy: number, stop: number) {
  const { stageX: x, stageY: y, stageWide: wide, unit } = plan
  // Arco de coração com lâmpadas.
  const radius = plan.portrait ? 138 * unit : 176 * unit
  const arch = y - radius * 0.98
  context.lineJoin = 'round'
  ;[['#d9287f', 24], ['#ff8cc6', 17], ['#ffd6ea', 5]].forEach(([color, thick]) => {
    context.strokeStyle = String(color)
    context.lineWidth = Number(thick) * unit
    heartPath(context, x, arch, radius)
    context.stroke()
  })
  for (let lamp = 0; lamp < 26; lamp += 1) {
    // Mesma curva de heartPath, meia volta para cada lado.
    const t = ((lamp % 13) + 0.5) / 13
    const u = 1 - t
    const side = lamp < 13 ? 1 : -1
    const px = x + side * radius * (3 * u * u * t * 0.92 + 3 * u * t * t * 1.5)
    const py = arch + radius * (u ** 3 * -0.42 + 3 * u * u * t * -1.16 + 3 * u * t * t * -0.1 + t ** 3 * 0.86)
    const lit = 0.5 + Math.sin(time * 3 - lamp * 0.8) * 0.5
    context.fillStyle = lit > 0.5 ? '#fff6c2' : '#ffe0a0'
    context.beginPath()
    context.arc(px, py, 5 * unit, 0, TAU)
    context.fill()
    drawGlow(context, px, py, 17 * unit, '#ffe48a', lit * (0.7 + happy * 0.3) * (1 - stop * 0.8))
  }
  // Piso luminoso em perspectiva.
  const deep = 30 * unit
  context.fillStyle = '#c92a7f'
  context.beginPath()
  context.ellipse(x, y + 14 * unit, wide * 0.55, deep * 1.05, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.ellipse(x, y + 4 * unit, wide * 0.55, deep, 0, 0, TAU)
  context.fill()
  context.save()
  context.beginPath()
  context.ellipse(x, y + 2 * unit, wide * 0.53, deep * 0.88, 0, 0, TAU)
  context.clip()
  const colors = ['#ff8cc6', '#8fe3ec', '#ffe08a', '#c9a6f2', '#ffffff']
  const cell = wide / 10
  for (let row = 0; row < 5; row += 1) {
    for (let column = -6; column < 6; column += 1) {
      const step = Math.floor(time * 1.1 * (1 - stop))
      const color = colors[wrap(row * 2 + column * 3 + step, 5)]
      const y1 = y - deep + row * deep * 0.42
      const spread = 0.86 + row * 0.07
      context.fillStyle = color
      context.beginPath()
      context.moveTo(x + column * cell * spread, y1)
      context.lineTo(x + (column + 0.94) * cell * spread, y1)
      context.lineTo(x + (column + 0.94) * cell * (spread + 0.07), y1 + deep * 0.39)
      context.lineTo(x + column * cell * (spread + 0.07), y1 + deep * 0.39)
      context.fill()
    }
  }
  context.restore()
}

function drawDiscoLight(context: Context, plan: Plan, spots: ReadonlyArray<{ angle: number; reach: number; size: number }>, time: number, happy: number, stop: number, density: number) {
  const { stageX: x, stageY, unit } = plan
  const y = stageY - (plan.portrait ? 236 : 300) * unit
  const power = (0.5 + happy * 0.5) * (1 - stop * 0.85)
  ;['#ff4fa6', '#35c9de', '#ffd34d', '#a86be0', '#ff8a4c', '#ffffff'].forEach((color, index) => {
    const angle = Math.sin(time * 0.6 + index * 1.05) * 1.05
    const reach = (plan.portrait ? 270 : 330) * unit
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    const beam = context.createLinearGradient(0, 0, 0, reach)
    beam.addColorStop(0, withAlpha(color, 0.5 * power))
    beam.addColorStop(1, withAlpha(color, 0))
    context.fillStyle = beam
    context.beginPath()
    context.moveTo(-3, 0)
    context.lineTo(-34 * unit, reach)
    context.lineTo(34 * unit, reach)
    context.lineTo(3, 0)
    context.fill()
    context.restore()
  })
  spots.forEach((spot, index) => {
    if (index > 16 * density) return
    const angle = spot.angle + time * 0.35
    const px = x + Math.cos(angle) * spot.reach * plan.width * 0.5
    const py = y + 120 * unit + Math.sin(angle) * spot.reach * 260 * unit
    context.fillStyle = `rgba(255,255,255,${0.42 * power})`
    context.beginPath()
    context.ellipse(px, py, spot.size * unit, spot.size * 0.7 * unit, angle, 0, TAU)
    context.fill()
  })
  // Globo espelhado: gomos que passam da esquerda para a direita.
  const radius = 33 * unit
  context.strokeStyle = '#ffffff'
  context.lineWidth = 3 * unit
  context.beginPath()
  context.moveTo(x, y - radius)
  context.lineTo(x, y - radius - 22 * unit)
  context.stroke()
  context.save()
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fillStyle = '#d77fb4'
  context.fill()
  context.clip()
  const turn = wrap(time * 0.5)
  for (let row = -4; row < 4; row += 1) {
    const y1 = Math.sin((row / 8) * Math.PI) * radius
    const y2 = Math.sin(((row + 0.86) / 8) * Math.PI) * radius
    const wide = Math.sqrt(Math.max(0, radius * radius - ((y1 + y2) / 2) ** 2)) + 2
    for (let column = 0; column < 9; column += 1) {
      const from = Math.sin(((column + turn) / 9 - 0.5) * Math.PI) * wide
      const to = Math.sin(((column + turn + 0.84) / 9 - 0.5) * Math.PI) * wide
      const shine = Math.sin(column * 2.3 + row * 1.7 + Math.floor(time * 0.5) * 1.3) * 0.5 + 0.5
      context.fillStyle = shine > 0.8 ? '#ffffff' : shine > 0.5 ? '#ffc6e2' : shine > 0.25 ? '#a9e6f0' : '#f59ccb'
      context.fillRect(x + from, y + y1, to - from, y2 - y1)
    }
  }
  const gloss = context.createRadialGradient(x - radius * 0.4, y - radius * 0.4, 0, x, y, radius)
  gloss.addColorStop(0, 'rgba(255,255,255,0.85)')
  gloss.addColorStop(0.4, 'rgba(255,255,255,0)')
  gloss.addColorStop(1, 'rgba(110,20,90,0.42)')
  context.fillStyle = gloss
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  context.restore()
  drawGlow(context, x - radius * 0.35, y - radius * 0.4, 62 * unit, '#fff4fb', 0.6 * power + 0.2)
}

const SHRUG: Pose = { lean: 0.03, sway: 0, armL: [-0.65, -2.3], armR: [0.65, 2.3], legL: [-0.08, 0], legR: [0.08, 0], smile: 0 }
const SIT: Pose = { lean: -0.12, sway: 0, armL: [-0.75, -0.3], armR: [0.75, 0.3], legL: [-1.35, -1.25], legR: [1.35, 1.25], smile: 0 }

function mixPose(from: Pose, to: Pose, amount: number): Pose {
  if (amount <= 0) return from
  const t = Math.min(1, amount)
  const pair = (a: [number, number], b: [number, number]): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
  return {
    lean: lerp(from.lean, to.lean, t),
    sway: lerp(from.sway, to.sway, t),
    armL: pair(from.armL, to.armL),
    armR: pair(from.armR, to.armR),
    legL: pair(from.legL, to.legL),
    legR: pair(from.legR, to.legR),
    smile: lerp(from.smile ?? 1, to.smile ?? 1, t),
  }
}

/** Um compasso de oito tempos para cada passo; a troca é suave. */
function dance(beat: number, happy: number) {
  const s = Math.sin(beat)
  const half = Math.sin(beat * 0.5)
  const bounce = Math.abs(Math.sin(beat))
  const moves: Pose[] = [
    // Ondas com os braços no alto.
    { lean: s * 0.1, sway: s * 0.07, armL: [-2.7 + s * 0.45, -2.9 + s * 0.6], armR: [2.7 + s * 0.45, 2.9 + s * 0.6], legL: [-0.2 + s * 0.12, -0.05], legR: [0.2 + s * 0.12, 0.05] },
    // Aponta para o céu e para o chão.
    { lean: half * 0.13, sway: half * 0.08, armL: [-1.4 + half * 1.25, -1.5 + half * 1.4], armR: [1.4 + half * 1.25, 1.5 + half * 1.4], legL: [-0.3, 0.02 - bounce * 0.2], legR: [0.3, 0.02 + bounce * 0.2] },
    // Mão na cintura e passo cruzado.
    { lean: -s * 0.08, sway: s * 0.1, armL: [-0.85, 0.95], armR: [1.7 + s * 0.7, 2.4 + s * 0.5], legL: [-0.12 + Math.max(0, s) * 0.55, -0.04 + Math.max(0, s) * 0.25], legR: [0.12 - Math.max(0, -s) * 0.55, 0.04 - Math.max(0, -s) * 0.25] },
    // Palmas acima da cabeça.
    { lean: 0, sway: half * 0.06, armL: [-2.2 - bounce * 0.4, -3.2 + bounce * 0.6], armR: [2.2 + bounce * 0.4, 3.2 - bounce * 0.6], legL: [-0.18 - bounce * 0.12, 0.12], legR: [0.18 + bounce * 0.12, -0.12] },
  ]
  const phrase = beat / (Math.PI * 4)
  const index = wrap(Math.floor(phrase), 4)
  const change = smoothstep((wrap(phrase) - 0.88) / 0.12)
  const pose = mixPose(moves[index], moves[(index + 1) % 4], change)
  const spin = wrap(phrase * 0.5) > 0.86 ? (wrap(phrase * 0.5) - 0.86) / 0.14 : 0
  return { pose: mixPose(pose, HOORAY, happy * 0.75), jump: bounce * (0.16 + happy * 0.7), turn: Math.cos(smoothstep(spin) * TAU) }
}

/* ── Pessoas ──────────────────────────────────────────────────────────────── */

/** Pessoa de frente com os pés em (x, y). `turn` de 1 a -1 gira o corpo no eixo. */
function drawPerson(context: Context, x: number, y: number, size: number, pose: Pose, look: Look, turn: number, time: number, skates = false) {
  const { skin, hair, style, top, bottom, outfit, build } = look
  context.save()
  context.translate(x, y)
  const flat = Math.abs(turn) < 0.18 ? 0.18 * (turn < 0 ? -1 : 1) : turn
  context.scale((size / 100) * flat, size / 100)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const limb = (points: readonly Point[], thick: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = thick
    context.beginPath()
    points.forEach(([px, py]) => context.lineTo(px, py))
    context.stroke()
  }
  if (look.chair) {
    context.translate(0, 0)
    context.rotate(pose.sway * 0.5)
    context.strokeStyle = '#ffffff'
    context.lineWidth = 3
    ;[-15, 15].forEach((wheel) => {
      context.strokeStyle = HOT
      context.beginPath()
      context.ellipse(wheel, -13, 5.5, 13, 0, 0, TAU)
      context.stroke()
      context.fillStyle = '#ffd34d'
      context.beginPath()
      context.arc(wheel, -13, 2.2, 0, TAU)
      context.fill()
    })
    context.fillStyle = '#7a4fc0'
    drawRoundedRect(context, -13, -52, 26, 32, 4)
    context.fill()
  }
  const hipX = pose.sway * 60
  const hipY = look.chair ? -26 : -49
  const legs = look.chair
    ? [{ side: -1, angles: [-0.18, -0.06] as const }, { side: 1, angles: [0.18, 0.06] as const }]
    : [{ side: -1, angles: pose.legL }, { side: 1, angles: pose.legR }]
  const reach = look.chair ? 11 : 24
  legs.forEach(({ side, angles }) => {
    const fromX = hipX + side * 5 * build
    const kneeX = fromX + Math.sin(angles[0]) * reach
    const kneeY = hipY + Math.cos(angles[0]) * reach
    const footX = kneeX + Math.sin(angles[1]) * (reach - 2)
    const footY = kneeY + Math.cos(angles[1]) * (reach - 2)
    limb([[fromX, hipY], [kneeX, kneeY], [footX, footY]], 7.4 * build, skin)
    if (outfit === 'flare') {
      context.fillStyle = side < 0 ? shade(bottom, -0.07) : bottom
      context.beginPath()
      context.moveTo(fromX - 5.5 * build, hipY)
      context.lineTo(fromX + 5.5 * build, hipY)
      context.lineTo(kneeX + 4.4 * build, kneeY)
      context.lineTo(footX + 8.5, footY - 1)
      context.lineTo(footX - 8.5, footY - 1)
      context.lineTo(kneeX - 4.4 * build, kneeY)
      context.fill()
    } else if (outfit === 'shorts') limb([[fromX, hipY], [lerp(fromX, kneeX, 0.6), lerp(hipY, kneeY, 0.6)]], 11 * build, bottom)
    if (skates) {
      limb([[footX, footY - 5], [footX, footY - 1]], 8, '#ffffff')
      limb([[footX - 2, footY], [footX + side * 4, footY]], 6, HOT)
      context.fillStyle = '#ffd34d'
      ;[-4, 1, 6].forEach((wheel) => {
        context.beginPath()
        context.arc(footX + wheel * side, footY + 4.4, 2.3, 0, TAU)
        context.fill()
      })
    } else limb([[footX, footY], [footX + side * 3.6, footY + 1]], 5.6, outfit === 'flare' ? '#ffffff' : shade(top, -0.25))
  })

  context.translate(hipX, hipY)
  context.rotate(pose.lean)
  const shoulder = -29
  const headY = -44
  const flow = Math.sin(time * 1.1) * 3 - pose.sway * 50
  // Cabelo que fica atrás do corpo.
  context.fillStyle = hair
  if (style === 'long') {
    context.beginPath()
    context.moveTo(-9, headY - 4)
    context.quadraticCurveTo(-17 + flow, headY + 14, -13 + flow * 1.6, headY + 28)
    context.quadraticCurveTo(flow, headY + 32, 13 + flow * 1.6, headY + 28)
    context.quadraticCurveTo(17 + flow, headY + 14, 9, headY - 4)
    context.fill()
  } else if (style === 'afro') {
    context.beginPath()
    context.arc(0, headY - 4, 15.5, 0, TAU)
    context.fill()
  } else if (style === 'braids') {
    ;[-1, 1].forEach((side) => {
      for (let bead = 0; bead < 6; bead += 1) {
        context.fillStyle = bead === 5 ? '#ffd34d' : hair
        context.beginPath()
        context.arc(side * (9.5 + bead * 0.9) + (flow * bead) / 6, headY + bead * 5, 3.6 - bead * 0.2, 0, TAU)
        context.fill()
      }
    })
  } else if (style === 'scarf') {
    context.beginPath()
    context.moveTo(-12, headY - 6)
    context.quadraticCurveTo(-15, headY + 14, -12 * build, shoulder + 8)
    context.lineTo(12 * build, shoulder + 8)
    context.quadraticCurveTo(15, headY + 14, 12, headY - 6)
    context.fill()
  }
  // Tronco, vestido ou saia que balança com o quadril.
  context.fillStyle = top
  context.beginPath()
  context.moveTo(-10 * build, shoulder)
  context.quadraticCurveTo(-7 * build, -14, -7.5 * build, 2)
  context.lineTo(7.5 * build, 2)
  context.quadraticCurveTo(7 * build, -14, 10 * build, shoulder)
  context.quadraticCurveTo(0, shoulder - 4, -10 * build, shoulder)
  context.fill()
  context.fillStyle = 'rgba(120,20,80,0.12)'
  context.beginPath()
  context.moveTo(3 * build, shoulder - 1)
  context.quadraticCurveTo(2, -14, 3 * build, 2)
  context.lineTo(7.5 * build, 2)
  context.quadraticCurveTo(7 * build, -14, 10 * build, shoulder)
  context.fill()
  if (outfit === 'dress' || outfit === 'skirt') {
    const swing = -pose.sway * 70
    const long = look.chair ? 14 : outfit === 'dress' ? 21 : 16
    context.fillStyle = bottom
    context.beginPath()
    context.moveTo(-7 * build, -5)
    context.quadraticCurveTo(-11 * build, 6, -17 * build + swing, long)
    for (let fold = 0; fold < 4; fold += 1) {
      const from = -17 * build + swing + fold * 8.5 * build
      context.quadraticCurveTo(from + 4.2 * build, long + 5, from + 8.5 * build, long)
    }
    context.quadraticCurveTo(11 * build, 6, 7 * build, -5)
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.55)'
    context.lineWidth = 1.6
    context.beginPath()
    context.moveTo(-15 * build + swing * 0.9, long - 2.5)
    context.quadraticCurveTo(swing, long + 3, 15 * build + swing * 0.9, long - 2.5)
    context.stroke()
  }
  limb([[-6.5 * build, -3], [6.5 * build, -3]], 2.6, '#ffffff')
  ;[{ side: -1, angles: pose.armL }, { side: 1, angles: pose.armR }].forEach(({ side, angles }) => {
    const fromX = side * 9.5 * build
    const fromY = shoulder + 2.5
    const elbowX = fromX + Math.sin(angles[0]) * 15
    const elbowY = fromY + Math.cos(angles[0]) * 15
    const handX = elbowX + Math.sin(angles[1]) * 14.5
    const handY = elbowY + Math.cos(angles[1]) * 14.5
    limb([[fromX, fromY], [elbowX, elbowY], [handX, handY]], 5.4 * Math.sqrt(build), skin)
    limb([[fromX, fromY], [lerp(fromX, elbowX, 0.45), lerp(fromY, elbowY, 0.45)]], 7.2 * Math.sqrt(build), top)
    context.fillStyle = skin
    context.beginPath()
    context.arc(handX, handY, 3.3, 0, TAU)
    context.fill()
  })
  // Cabeça com sorriso.
  limb([[0, shoulder], [0, headY + 6]], 5.4, shade(skin, -0.14))
  context.fillStyle = skin
  context.beginPath()
  context.ellipse(0, headY, 9.2, 10.4, 0, 0, TAU)
  context.fill()
  context.fillStyle = hair
  context.beginPath()
  if (style === 'scarf') {
    context.arc(0, headY - 1, 11.6, Math.PI * 0.86, Math.PI * 2.14)
    context.quadraticCurveTo(6, headY - 8, 0, headY - 7.4)
    context.quadraticCurveTo(-6, headY - 8, -10, headY + 3)
  } else {
    context.moveTo(-9.6, headY + (style === 'bob' ? 9 : 0))
    context.quadraticCurveTo(-12.5, headY - 13, 0, headY - 12.4)
    context.quadraticCurveTo(12.5, headY - 13, 9.6, headY + (style === 'bob' ? 9 : 0))
    context.quadraticCurveTo(8, headY - 5, 3, headY - 7)
    context.quadraticCurveTo(-6, headY - 7, -9.6, headY + (style === 'bob' ? 9 : 0))
  }
  context.fill()
  if (style === 'bun') {
    context.beginPath()
    context.arc(0, headY - 15, 6, 0, TAU)
    context.fill()
  }
  context.fillStyle = '#3a1c2c'
  ;[-3.6, 3.6].forEach((eye) => {
    context.beginPath()
    context.ellipse(eye, headY - 0.5, 1.15, 1.6, 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = 'rgba(255,90,130,0.36)'
  ;[-5.7, 5.7].forEach((cheek) => {
    context.beginPath()
    context.arc(cheek, headY + 3, 1.9, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#ffffff'
  context.strokeStyle = '#b02a5c'
  context.lineWidth = 1
  context.beginPath()
  if ((pose.smile ?? 1) > 0.5) context.arc(0, headY + 3, 3.5, 0.1, Math.PI - 0.1)
  else context.ellipse(0, headY + 5, 1.7, 2.1, 0, 0, TAU)
  context.closePath()
  context.fill()
  context.stroke()
  context.restore()
}

function drawSkater(context: Context, x: number, y: number, size: number, angle: number, look: Look, time: number, happy: number, stop: number) {
  const glide = Math.sin(time * 2.1)
  const heading = Math.cos(angle)
  const spin = wrap(angle / TAU) > 0.86 ? (wrap(angle / TAU) - 0.86) / 0.14 : 0
  const pose: Pose = {
    lean: heading * 0.2,
    sway: glide * 0.03,
    armL: [-1.5 + glide * 0.3, -1.75 + glide * 0.35],
    armR: [1.5 + glide * 0.3, 1.75 + glide * 0.35],
    legL: [-0.12 - Math.max(0, glide) * 0.75, 0.02 - Math.max(0, glide) * 0.95],
    legR: [0.12 + Math.max(0, -glide) * 0.75, -0.02 + Math.max(0, -glide) * 0.95],
  }
  context.fillStyle = 'rgba(190,40,110,0.24)'
  context.beginPath()
  context.ellipse(x, y + size * 0.045, size * 0.21, size * 0.035, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.7)'
  context.lineWidth = Math.max(1.4, size * 0.014)
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(x - Math.sign(heading) * size * 0.16, y + size * 0.04)
  context.quadraticCurveTo(x - heading * size * 0.6, y + size * (0.05 - Math.cos(angle * 2) * 0.05), x - heading * size, y + size * (0.04 - Math.cos(angle * 2) * 0.13))
  context.stroke()
  drawPerson(context, x, y - happy * Math.abs(Math.sin(time * 4.5)) * size * 0.13, size, mixPose(mixPose(pose, HOORAY, happy * 0.7), SHRUG, stop * 0.8), look, spin ? Math.cos(smoothstep(spin) * TAU * 2) : 1, time * 3, true)
}

/* ── Carro, palmeiras e balões ────────────────────────────────────────────── */

function drawConvertible(context: Context, x: number, y: number, scale: number, way: number, time: number, happy: number) {
  const bounce = Math.sin(time * 9) * 1.3
  context.save()
  context.translate(x, y)
  context.scale(scale * way, scale)
  context.fillStyle = 'rgba(150,20,90,0.3)'
  context.beginPath()
  context.ellipse(0, 4, 168, 13, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(0, bounce)
  // Banco, passageiras e acenos antes da lataria.
  context.fillStyle = '#fff3e6'
  drawRoundedRect(context, -74, -86, 30, 46, 10)
  context.fill()
  drawRoundedRect(context, -16, -82, 26, 42, 10)
  context.fill()
  const wave = Math.sin(time * 7) * 0.3
  context.save()
  context.beginPath()
  context.rect(-140, -260, 280, 214)
  context.clip()
  drawPerson(context, -44, -2, 122, { ...STAND, armL: [-2.5, -2.8 + wave], armR: [2.4, 2.9 - wave], lean: -0.05 }, NEIGHBOURS[3], 1, time * 4)
  drawPerson(context, 16, 0, 122, happy > 0.3 ? HOORAY : { ...STAND, armL: [-2.6, -2.9 - wave], armR: [1.05, 1.5] }, NEIGHBOURS[5], 1, time * 4)
  context.restore()
  const paint = context.createLinearGradient(0, -66, 0, 0)
  paint.addColorStop(0, '#ff9dcf')
  paint.addColorStop(0.35, '#ff5fae')
  paint.addColorStop(1, '#cf2380')
  context.fillStyle = paint
  context.beginPath()
  context.moveTo(-162, -18)
  context.quadraticCurveTo(-170, -56, -146, -62)
  context.quadraticCurveTo(-112, -58, -84, -52)
  context.lineTo(46, -52)
  context.quadraticCurveTo(116, -54, 150, -40)
  context.quadraticCurveTo(168, -30, 163, -14)
  context.quadraticCurveTo(0, -6, -162, -18)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(-154, -32)
  context.quadraticCurveTo(-20, -42, 120, -34)
  context.quadraticCurveTo(-10, -24, -154, -24)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.75)'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-140, -56)
  context.quadraticCurveTo(-112, -52, -84, -47)
  context.moveTo(56, -47)
  context.quadraticCurveTo(110, -48, 138, -38)
  context.stroke()
  // Para-brisa, farol e para-choque cromado.
  context.fillStyle = 'rgba(200,244,255,0.62)'
  context.beginPath()
  context.moveTo(48, -52)
  context.lineTo(34, -92)
  context.lineTo(42, -92)
  context.quadraticCurveTo(64, -74, 72, -52)
  context.fill()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 3.5
  context.stroke()
  drawGlow(context, 158, -32, 32, '#fff4c0', 0.75)
  context.fillStyle = '#fff9dc'
  context.beginPath()
  context.ellipse(154, -32, 6, 9, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ffd34d'
  context.beginPath()
  context.ellipse(-161, -40, 5, 9, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#eef6fb'
  drawRoundedRect(context, 118, -16, 52, 9, 4)
  context.fill()
  drawRoundedRect(context, -172, -18, 48, 9, 4)
  context.fill()
  context.restore()
  ;[-102, 98].forEach((wheel) => {
    context.fillStyle = '#5a2442'
    context.beginPath()
    context.arc(wheel, -14, 25, 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(wheel, -14, 18, 0, TAU)
    context.fill()
    context.save()
    context.translate(wheel, -14)
    context.rotate(time * 7)
    context.fillStyle = HOT
    for (let spoke = 0; spoke < 5; spoke += 1) {
      context.rotate(TAU / 5)
      heartPath(context, 0, -8.5, 4.6)
      context.fill()
    }
    context.restore()
  })
  context.restore()
}

function drawPalm(context: Context, x: number, y: number, scale: number, time: number, seed: number) {
  const breeze = Math.sin(time * 0.8 + seed * 1.7)
  const lean = seed % 2 ? -1 : 1
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  const topX = lean * 46 + breeze * 8
  const topY = -372
  const at = (t: number): Point => [2 * t * (1 - t) * lean * -14 + t * t * topX, t * topY]
  for (let ring = 0; ring < 18; ring += 1) {
    const [x1, y1] = at(ring / 18)
    const [x2, y2] = at((ring + 1) / 18)
    const wide = lerp(17, 9, ring / 18)
    context.fillStyle = ring % 2 ? '#d58f77' : '#c27a68'
    context.beginPath()
    context.moveTo(x1 - wide, y1)
    context.lineTo(x1 + wide, y1)
    context.lineTo(x2 + wide * 1.12, y2)
    context.lineTo(x2 - wide * 1.12, y2)
    context.fill()
    context.fillStyle = 'rgba(255,220,200,0.4)'
    context.fillRect(x1 - wide, y1 - 18, wide * 0.6, 17)
  }
  context.translate(topX, topY)
  for (let index = 0; index < 11; index += 1) {
    const back = index < 5
    const angle = back ? -Math.PI + 0.35 + index * 0.61 : -Math.PI - 0.15 + (index - 5) * 0.69
    const reach = back ? 138 : 162
    const sway = Math.sin(time * 1.2 + index * 0.9 + seed) * 7 + breeze * 6
    const endX = Math.cos(angle) * reach + sway
    const endY = Math.sin(angle) * reach * 0.62 + 58 + Math.abs(Math.cos(angle)) * 34
    const midX = Math.cos(angle) * reach * 0.6
    const midY = Math.sin(angle) * reach * 0.92 - 34
    context.fillStyle = back ? '#1f9d86' : index % 2 ? '#35c29a' : '#5bd8a6'
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(midX, midY - 14, endX, endY)
    // Recortes da folha na volta.
    for (let cut = 8; cut >= 0; cut -= 1) {
      const t = cut / 9
      const px = 2 * t * (1 - t) * midX + t * t * endX
      const py = 2 * t * (1 - t) * midY + t * t * endY
      const deep = 32 * Math.sin((t + 0.1) * 2.7)
      context.lineTo(px + Math.cos(angle) * 11, py + Math.max(3, deep))
      context.lineTo(px, py + 5)
    }
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.4)'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(midX, midY - 6, endX, endY)
    context.stroke()
  }
  context.fillStyle = '#e8318f'
  ;[[-10, 8], [9, 10], [0, 18]].forEach(([px, py]) => {
    context.beginPath()
    context.arc(px, py, 10, 0, TAU)
    context.fill()
  })
  context.restore()
}

function drawBalloon(context: Context, x: number, y: number, size: number, color: string) {
  context.strokeStyle = 'rgba(160,60,110,0.55)'
  context.lineWidth = 1.5
  context.beginPath()
  context.moveTo(x, y + size * 0.86)
  context.quadraticCurveTo(x + size * 0.3, y + size * 1.6, x, y + size * 2.4)
  context.stroke()
  context.fillStyle = color
  heartPath(context, x, y, size)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.6)'
  context.beginPath()
  context.ellipse(x - size * 0.5, y - size * 0.36, size * 0.2, size * 0.13, -0.6, 0, TAU)
  context.fill()
}
