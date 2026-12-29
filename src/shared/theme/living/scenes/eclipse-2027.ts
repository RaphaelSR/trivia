import {
  POSES,
  blendPose,
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  ridgePath,
  shade,
  walkPose,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

/** Segundos: a Lua entra, cobre o Sol por completo, sai e descansa. */
const CYCLE = 74
const MIDDLE = 35
const TOTALITY = 9
const PARTIAL = 24
const SUN = { x: 0.69, y: 0.3, radius: 58 }
const WALK = 2.5
const CAMELS = ['#c98d4e', '#b87a40', '#d6a062', '#c08549', '#cf9656', '#b57a43']
const RUGS = ['#c8402f', '#2f7f93', '#d9912b', '#8a3f7d', '#2f8a5b', '#c8402f']

const mix = (from: string, to: string, amount: number) => {
  const a = parseInt(from.slice(1), 16)
  const b = parseInt(to.slice(1), 16)
  const channel = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, amount))
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

const duneY = (x: number, { height }: LivingSceneViewport, scale: number) =>
  height * 0.84 + (Math.sin(x * 0.0042 / scale + 0.6) * 15 + Math.sin(x * 0.0105 / scale) * 5) * scale

/** Eclipse total sobre o Nilo: a Lua cobre o Sol e o dia vira crepúsculo em toda a volta. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const stars = Array.from({ length: 130 }, () => ({ x: random(), y: random() ** 1.3 * 0.62, size: 0.7 + random() * 1.6, phase: random() * TAU }))
    const flock = Array.from({ length: 18 }, () => ({ delay: random() * 0.42, rise: random(), phase: random() * TAU, home: random() - 0.5 }))
    const dust = createFalling({
      random,
      count: 60,
      speed: [0.003, 0.016],
      wind: 0.022,
      size: [0.5, 1.6],
      draw(context) {
        context.fillStyle = 'rgba(255,205,140,0.5)'
        context.beginPath()
        context.arc(0, 0, 1.9, 0, TAU)
        context.fill()
      },
    })
    const streamers = createCorona(random, 120, 0.05, 0.15, 1)
    const filaments = createCorona(random, 170, 0.008, 0.024, 0.72)
    const daySky = createLayer((context, viewport) => paintSky(context, viewport, false))
    const nightSky = createLayer((context, viewport) => paintSky(context, viewport, true))
    const dayLand = createLayer((context, viewport) => paintLand(context, viewport, false), 30)
    const nightLand = createLayer((context, viewport) => paintLand(context, viewport, true), 30)
    const daySand = createLayer((context, viewport) => paintSand(context, viewport, false))
    const nightSand = createLayer((context, viewport) => paintSand(context, viewport, true))
    const palm = createSprite(300, 90, paintFrond)

    let time = 0
    let cycle = MIDDLE - TOTALITY - 1.4
    let celebrate = 0
    let flare = 0
    let gasp = 0
    let wasDark = false
    let gemSide = -1

    const crossfade = (day: ReturnType<typeof createLayer>, night: ReturnType<typeof createLayer>, dark: number, context: Context, viewport: LivingSceneViewport, x = 0) => {
      if (dark < 0.995) day.draw(context, viewport, x)
      if (dark < 0.005) return
      context.globalAlpha = dark
      night.draw(context, viewport, x)
      context.globalAlpha = 1
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        celebrate = Math.max(0, celebrate - delta)
        gasp = Math.max(0, gasp - delta)
        const target = celebrate > 0 ? 1 : 0
        flare += (target - flare) * (1 - Math.exp(-(target ? 2.6 : 0.9) * delta))
        const away = cycle - MIDDLE
        // Num acerto a Lua desliza de volta para a frente do Sol.
        if (celebrate > 0 && Math.abs(away) > TOTALITY * 0.8) cycle -= away * (1 - Math.exp(-1.5 * delta))
        else cycle = (cycle + delta) % CYCLE
        const dark = Math.abs(cycle - MIDDLE) < TOTALITY
        if (dark && !wasDark) emitAudioEvent?.({ cue: 'magic', x: SUN.x, intensity: 0.35 })
        wasDark = dark
        dust.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') dust.gust()
        if (moment === 'wrong') gasp = 2.6
        if (moment === 'correct') celebrate = 3.6
        if (moment === 'game-end') celebrate = 8
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const away = cycle - MIDDLE
        const partial = clamp((Math.abs(away) - TOTALITY) / PARTIAL)
        const offset = Math.sign(away) * partial * 2.25
        const dark = 1 - smoothstep(partial / 0.42)
        const total = 1 - smoothstep(partial / 0.07)
        const sunX = width * SUN.x
        const sunY = height * SUN.y
        const radius = SUN.radius * scale
        const drift = Math.sin(time * 0.09) * 10

        crossfade(daySky, nightSky, dark, context, viewport)
        stars.forEach((star) => {
          const alpha = dark * (0.55 + Math.sin(time * 1.6 + star.phase) * 0.35)
          if (alpha < 0.03) return
          context.fillStyle = `rgba(226,234,255,${alpha})`
          context.fillRect(star.x * width, star.y * height, star.size * scale, star.size * scale)
        })
        ;[[-0.2, 0.08, 1], [0.17, -0.12, 0.7], [-0.42, -0.1, 0.55]].forEach(([x, y, size]) => {
          const pulse = 0.85 + Math.sin(time * 1.3 + x * 20) * 0.15
          drawGlow(context, sunX + x * width, sunY + y * height, 26 * size * scale, '#cfe0ff', dark * pulse)
          drawGlow(context, sunX + x * width, sunY + y * height, 7 * size * scale, '#ffffff', dark)
        })

        drawGlow(context, sunX, sunY, radius * lerp(5.6, 9, total), '#ffb45e', lerp(0.75, 0.16, dark))
        const breath = 1 + Math.sin(time * 0.7) * 0.025 + flare * 0.32
        const corona = total * (0.9 - flare * 0.3)
        if (corona > 0.01) {
          const previous = context.globalCompositeOperation
          context.globalCompositeOperation = 'lighter'
          streamers(context, sunX, sunY, (radius / 60) * breath, Math.sin(time * 0.11) * 0.09, corona)
          filaments(context, sunX, sunY, (radius / 60) * (2.02 - breath + flare * 0.75), -Math.sin(time * 0.08) * 0.12, corona * 0.85)
          context.globalCompositeOperation = previous
        }
        // O anel de diamante brilha nas duas pontas da totalidade e nos acertos.
        const edge = Math.exp(-(((Math.abs(away) - TOTALITY - 0.4) / 1.5) ** 2))
        const diamond = Math.max(edge, flare * total)
        if (diamond < 0.02) gemSide = away < 0 ? -1 : 1
        const angle = gemSide < 0 ? -0.42 : Math.PI + 0.42
        const gemX = sunX + Math.cos(angle) * radius
        const gemY = sunY + Math.sin(angle) * radius
        if (diamond > 0.01) drawDiamond(context, gemX, gemY, radius, diamond, angle, time)
        drawSunAndMoon(context, sunX, sunY, radius, offset, total, time)
        if (diamond > 0.01) {
          drawGlow(context, gemX, gemY, radius * 0.75 * diamond, '#ffe9c4', diamond)
          drawGlow(context, gemX, gemY, radius * 0.4 * diamond, '#ffffff', diamond)
        }

        crossfade(dayLand, nightLand, dark, context, viewport, drift)
        const river = height * 0.655
        const glint = mix('#ffd99a', '#c3d2ff', dark)
        drawGlow(context, sunX, river + 40 * scale, 210 * scale, glint, 0.3 + flare * 0.25)
        drawWaterGlints(context, 0, river, width, height * 0.83, time, glint, viewport.density)
        for (let row = 0; row < 11; row += 1) {
          const wide = (30 + row * 9 + Math.sin(time * 1.7 + row * 1.9) * 16) * scale
          context.fillStyle = withAlpha(glint, (0.42 + flare * 0.3) * (1 - row / 14))
          context.fillRect(sunX - wide / 2 + Math.sin(time * 1.2 + row) * 7 * scale, river + (4 + row * 9) * scale, wide, 2.6 * scale)
        }
        const boats = [[0.05, 0.675, 0.6, 7], [0.47, 0.7, 0.88, 11], [0.8, 0.745, 1.25, 15]]
        boats.forEach(([start, y, size, speed], index) => {
          const span = width + 320 * scale
          const x = wrap(start * span + time * speed * scale * (index % 2 ? -1 : 1), span) - 160 * scale
          drawFelucca(context, x, height * y, size * scale, time + index * 2, dark, index % 2 ? -1 : 1)
        })

        // Na penumbra as aves voltam para as palmeiras; com a luz, saem de novo.
        const roost = 1 - clamp((partial - 0.02) / 0.5)
        const palmX = width * 0.055
        const palmTop = height * 0.43
        flock.forEach((bird) => {
          const progress = smoothstep(clamp((roost - bird.delay) / 0.58))
          const out = away < 0 ? 1.15 : 0.9
          const x = lerp(width * out + bird.home * 260 * scale, palmX + bird.home * 120 * scale, progress)
          const y = lerp(height * (0.06 + bird.rise * 0.22), palmTop + bird.rise * 26 * scale, progress)
            - Math.sin(progress * Math.PI) * height * 0.06 + Math.sin(time * 1.4 + bird.phase) * 7 * scale * (1 - progress)
          const shown = Math.min(1, progress * 8) * (1 - smoothstep((progress - 0.94) / 0.06))
          if (shown > 0.01) drawBird(context, x, y, 15 * scale, time * 9 + bird.phase, `rgba(24,18,34,${shown})`)
        })
        for (let index = 0; index < 7; index += 1) {
          const span = width + 400
          const x = wrap(time * 46 * scale - Math.abs(index - 3) * 30 * scale + 300, span) - 120
          drawBird(context, x, height * 0.56 + (index - 3) * 13 * scale + Math.sin(time * 1.1) * 8, 13 * scale, time * 5.2 + index * 0.5, mix('#fff4dc', '#aab4dd', dark))
        }

        crossfade(daySand, nightSand, dark, context, viewport)
        const camel = 122 * scale
        const pace = (WALK / TAU) * 4 * 0.34 * 0.56 * camel
        const gap = camel * 1.62
        const span = Math.max(width + camel * 2.4, gap * 7)
        for (let index = 0; index < 7; index += 1) {
          const x = wrap(time * pace + width * 0.72 - index * gap, span) - camel * 1.2
          const y = duneY(x, viewport, scale)
          if (index === 0) {
            const tall = camel * 0.86
            const guide = dress('#e8d8bd', '#8a5a38', dark)
            const phase = (time * pace * TAU) / (0.92 * tall)
            drawFigure(context, x + camel * 0.35, y, tall, { ...walkPose(phase), armR: [-0.7, 0.5] }, guide)
            drawRobe(context, x + camel * 0.35, y, tall, Math.sin(phase), guide.shirt)
            drawTurban(context, x + camel * 0.35, y, tall, mix('#c8402f', '#5d2438', dark * 0.7))
            continue
          }
          drawCamel(context, x, y, camel * (index % 2 ? 1 : 0.92), time * WALK + index * 1.7, mix(CAMELS[index % CAMELS.length], '#3a2a3d', dark * 0.62), mix(RUGS[index % RUGS.length], '#3a2142', dark * 0.45), index % 2 === 1, dark)
        }

        drawWatchers(context, viewport, scale, time, dark, total, Math.max(flare, 0), gasp)

        ;[[0.045, 0.43, 1.1, 1], [0.975, 0.53, 1.05, -1], [0.91, 0.66, 0.7, 1]].forEach(([x, top, size, lean], index) => {
          drawPalm(context, width * x, height * 1.02, height * top, size * scale * (width < height ? 0.72 : 1), lean, time + index * 1.4, dark, palm)
        })
        dust.draw(context, viewport)
      },
    }
  },
}

function dress(shirt: string, skin: string, dark: number): FigureStyle {
  return {
    skin: mix(skin, '#2a1c30', dark * 0.5),
    hair: '#17101c',
    shirt: mix(shirt, '#2b2748', dark * 0.55),
    shorts: mix(shirt, '#2b2748', dark * 0.55),
    socks: mix(skin, '#2a1c30', dark * 0.5),
    shoes: '#241a22',
    sleeve: 'long',
  }
}

/** Coroa solar: feixes finos, mais longos na linha do equador do Sol. */
function createCorona(random: () => number, count: number, thin: number, thick: number, reach: number) {
  const rays = Array.from({ length: count }, (_, index) => {
    const angle = ((index + random()) / count) * TAU
    const equator = Math.abs(Math.cos(angle + 0.35)) ** 2.4
    return { angle, length: 60 + (70 + equator * 250) * (0.45 + random() * 0.55) * reach, half: lerp(thin, thick, random()) }
  })
  return createSprite(820, 820, (context) => {
    const light = context.createRadialGradient(0, 0, 52, 0, 0, 390)
    light.addColorStop(0, 'rgba(255,246,230,0.13)')
    light.addColorStop(0.16, 'rgba(220,230,255,0.1)')
    light.addColorStop(0.5, 'rgba(160,186,255,0.055)')
    light.addColorStop(1, 'rgba(120,150,255,0)')
    context.fillStyle = light
    context.globalCompositeOperation = 'lighter'
    rays.forEach(({ angle, length, half }) => {
      context.save()
      context.rotate(angle)
      context.beginPath()
      context.moveTo(50, -50 * half * 1.6)
      context.quadraticCurveTo(length * 0.5, -length * half * 0.35, length, 0)
      context.quadraticCurveTo(length * 0.5, length * half * 0.35, 50, 50 * half * 1.6)
      context.fill()
      context.restore()
    })
    const ring = context.createRadialGradient(0, 0, 54, 0, 0, 120)
    ring.addColorStop(0, 'rgba(255,255,255,0.8)')
    ring.addColorStop(0.14, 'rgba(255,246,228,0.3)')
    ring.addColorStop(1, 'rgba(200,214,255,0)')
    context.fillStyle = ring
    context.fillRect(-120, -120, 240, 240)
  }, 1.4)
}

function drawSunAndMoon(context: Context, x: number, y: number, radius: number, offset: number, total: number, time: number) {
  context.save()
  context.translate(x, y)
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fillStyle = '#fff3cf'
  context.fill()
  context.clip()
  context.fillStyle = '#15132a'
  context.beginPath()
  context.arc(offset * radius, -offset * radius * 0.44, radius * 1.025, 0, TAU)
  context.fill()
  context.restore()
  if (total < 0.01) return
  context.globalAlpha = total
  context.strokeStyle = '#ff7d8f'
  context.lineWidth = radius * 0.035
  context.beginPath()
  context.arc(x, y, radius * 1.01, 0, TAU)
  context.stroke()
  context.fillStyle = '#ff7d8f'
  ;[0.7, 2.5, 3.9, 5.4].forEach((angle, index) => {
    const tall = radius * (0.1 + Math.sin(time * 0.6 + index * 2) * 0.03)
    context.beginPath()
    context.ellipse(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, tall, tall * 0.6, angle, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#04050d'
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
  context.globalAlpha = 1
}

/** Clarão em estrela atrás da Lua, com a ponta maior para fora do disco. */
function drawDiamond(context: Context, x: number, y: number, radius: number, strength: number, angle: number, time: number) {
  drawGlow(context, x, y, radius * 2.6 * strength, '#ffd79a', 0.5 * strength)
  context.save()
  context.translate(x, y)
  context.rotate(angle + Math.sin(time * 0.5) * 0.05)
  context.globalCompositeOperation = 'lighter'
  context.fillStyle = `rgba(255,240,208,${0.8 * strength})`
  for (let ray = 0; ray < 8; ray += 1) {
    const length = radius * (ray % 2 ? 1.1 : ray ? 2.1 : 3.6) * (0.4 + strength * 0.6)
    context.beginPath()
    context.moveTo(0, -radius * 0.09)
    context.quadraticCurveTo(length * 0.2, -radius * 0.02, length, 0)
    context.quadraticCurveTo(length * 0.2, radius * 0.02, 0, radius * 0.09)
    context.fill()
    context.rotate(Math.PI / 4)
  }
  context.restore()
}

function paintSky(context: Context, { width, height }: LivingSceneViewport, night: boolean) {
  fillGradient(context, 0, 0, width, height * 0.7, night
    ? [[0, '#040511'], [0.45, '#0e1434'], [0.68, '#2a2654'], [0.82, '#8a4258'], [0.92, '#e27b41'], [1, '#ffc070']]
    : [[0, '#1c2c5e'], [0.4, '#40507f'], [0.7, '#9a7480'], [0.88, '#dd9a68'], [1, '#ffd08c']])
  const bands = night ? ['#ff9a55', '#c9566a'] : ['#ffe0ae', '#ffd2a0']
  for (let index = 0; index < 11; index += 1) {
    const y = height * (0.4 + ((index * 0.37) % 1) * 0.19)
    const x = width * ((index * 0.618) % 1)
    const wide = width * (0.16 + ((index * 0.29) % 1) * 0.22)
    context.fillStyle = withAlpha(bands[index % 2], night ? 0.2 : 0.17)
    context.beginPath()
    context.ellipse(x, y, wide, height * 0.0065, 0, 0, TAU)
    context.ellipse(x + wide * 0.3, y + height * 0.008, wide * 0.6, height * 0.005, 0, 0, TAU)
    context.fill()
  }
}

/** Montanhas de Tebas, templo na margem e o rio. */
function paintLand(context: Context, viewport: LivingSceneViewport, night: boolean) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const shore = height * 0.655
  const wide = width + 60
  const tones = night ? ['#4b2f50', '#33223f', '#1c1630'] : ['#b98474', '#a06a55', '#7b513f']
  ridgePath(context, wide, shore, height * 0.17, 1.2, 1.1, -30)
  context.fillStyle = tones[0]
  context.fill()
  const peak = width * 0.56
  context.fillStyle = shade(tones[0], -0.1)
  context.beginPath()
  context.moveTo(peak - 330 * scale, shore)
  context.quadraticCurveTo(peak - 120 * scale, shore - 90 * scale, peak, shore - 168 * scale)
  context.quadraticCurveTo(peak + 90 * scale, shore - 92 * scale, peak + 330 * scale, shore)
  context.fill()
  context.fillStyle = withAlpha(night ? '#f0885a' : '#ffd9a8', 0.18)
  context.beginPath()
  context.moveTo(peak, shore - 168 * scale)
  context.quadraticCurveTo(peak + 90 * scale, shore - 92 * scale, peak + 330 * scale, shore)
  context.lineTo(peak + 60 * scale, shore)
  context.fill()
  ridgePath(context, wide, shore, height * 0.075, 4.4, 1.8, -30)
  context.fillStyle = tones[1]
  context.fill()
  for (let x = -20; x < width + 30; x += 24 * scale) {
    const tall = (12 + Math.abs(Math.sin(x * 1.7)) * 15) * scale
    context.fillStyle = tones[2]
    context.beginPath()
    context.ellipse(x, shore - tall * 0.3, 17 * scale, tall * 0.7, 0, 0, TAU)
    context.fill()
  }
  paintTemple(context, width * 0.12, shore + 2, 1.15 * scale, night)
  fillGradient(context, -30, shore, wide, height * 0.22, night
    ? [[0, '#d77a4c'], [0.12, '#7d4a63'], [0.5, '#262b56'], [1, '#121632']]
    : [[0, '#f3c890'], [0.15, '#a08d95'], [0.5, '#4b6b8b'], [1, '#2e4d70']])
}

function paintTemple(context: Context, x: number, ground: number, unit: number, night: boolean) {
  const stone = night ? '#7a4a45' : '#dba66e'
  const lit = night ? '#f2a052' : '#f7d09a'
  const deep = night ? '#241628' : '#80533b'
  context.save()
  context.translate(x, ground)
  context.scale(unit, unit)
  const wall = (points: number[][], top: number) => {
    const light = context.createLinearGradient(0, -top, 0, 0)
    light.addColorStop(0, stone)
    light.addColorStop(1, lit)
    context.fillStyle = light
    context.beginPath()
    points.forEach(([px, py]) => context.lineTo(px, py))
    context.closePath()
    context.fill()
  }
  for (const [left, right] of [[0, 128], [172, 300]]) {
    wall([[left, 0], [left + 13, -128], [right - 13, -128], [right, 0]], 128)
    context.fillStyle = shade(stone, 0.12)
    context.fillRect(left + 7, -137, right - left - 14, 10)
    context.fillStyle = withAlpha(deep, 0.85)
    ;[0.27, 0.68].forEach((at) => context.fillRect(left + (right - left) * at, -120, 6, 116))
    context.fillStyle = withAlpha(deep, 0.26)
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 5; column += 1) {
        context.beginPath()
        context.ellipse(left + 25 + column * 20, -100 + row * 34, 4, 10, 0.12 * (column % 2 ? 1 : -1), 0, TAU)
        context.fill()
      }
    }
  }
  wall([[126, 0], [128, -88], [172, -88], [174, 0]], 88)
  context.fillStyle = deep
  context.fillRect(138, -70, 24, 70)
  // Estátuas sentadas e obelisco diante do portal.
  ;[108, 178].forEach((left) => {
    context.fillStyle = shade(lit, -0.12)
    context.fillRect(left, -34, 15, 34)
    context.fillRect(left + 2, -52, 11, 20)
    context.beginPath()
    context.arc(left + 7.5, -57, 6, 0, TAU)
    context.fill()
  })
  wall([[78, 0], [82, -158], [87, -170], [92, -158], [96, 0]], 170)
  for (let column = 0; column < 8; column += 1) {
    const left = 318 + column * 31
    wall([[left, 0], [left + 2, -76], [left + 15, -76], [left + 17, 0]], 76)
    context.fillStyle = shade(stone, 0.16)
    context.beginPath()
    context.moveTo(left + 2, -74)
    context.quadraticCurveTo(left - 4, -84, left - 5, -90)
    context.lineTo(left + 22, -90)
    context.quadraticCurveTo(left + 21, -84, left + 15, -74)
    context.fill()
  }
  context.fillStyle = stone
  context.fillRect(309, -102, 248, 12)
  context.restore()
}

function paintSand(context: Context, viewport: LivingSceneViewport, night: boolean) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const bank = (lift: number, wave: number, stops: Array<[number, string]>) => {
    context.save()
    context.beginPath()
    context.moveTo(0, height)
    for (let x = 0; x <= width + 8; x += 8) context.lineTo(x, duneY(x + wave, viewport, scale) + lift)
    context.lineTo(width + 8, height)
    context.clip()
    fillGradient(context, 0, height * 0.8, width, height * 0.2, stops)
    context.restore()
  }
  bank(-4 * scale, 0, night ? [[0, '#a0604a'], [0.3, '#5b3a49'], [1, '#221a33']] : [[0, '#f5c98b'], [0.4, '#d99d62'], [1, '#a8683f']])
  bank(48 * scale, 420, night ? [[0.2, '#7b4a4b'], [0.6, '#37253c'], [1, '#150f22']] : [[0.2, '#eab677'], [0.6, '#c3834e'], [1, '#8b5233']])
  context.strokeStyle = night ? 'rgba(255,170,120,0.1)' : 'rgba(255,236,200,0.28)'
  context.lineWidth = 1.6 * scale
  for (let row = 0; row < 7; row += 1) {
    context.beginPath()
    for (let x = 0; x <= width + 10; x += 10) {
      context.lineTo(x, duneY(x + row * 90, viewport, scale) + (16 + row * 15) * scale + Math.sin(x * 0.05 + row) * 1.6)
    }
    context.stroke()
  }
}

function drawFelucca(context: Context, x: number, y: number, size: number, time: number, dark: number, facing: number) {
  const sail = mix('#fff1d8', '#b9a4b8', dark * 0.75)
  context.save()
  context.translate(x, y + Math.sin(time * 0.9) * 1.6 * size)
  context.fillStyle = withAlpha(sail, 0.14)
  context.beginPath()
  context.moveTo(-40 * size, 12 * size)
  context.lineTo(46 * size, 12 * size)
  context.lineTo((22 + Math.sin(time * 1.3) * 6) * size, 74 * size)
  context.fill()
  context.scale(facing, 1)
  context.rotate(Math.sin(time * 0.8) * 0.025)
  const wind = Math.sin(time * 0.7) * 6 * size
  context.fillStyle = sail
  context.beginPath()
  context.moveTo(-48 * size, -14 * size)
  context.quadraticCurveTo(-6 * size + wind, -70 * size, 52 * size, -138 * size)
  context.quadraticCurveTo(48 * size + wind, -66 * size, 34 * size, -12 * size)
  context.quadraticCurveTo(-8 * size, -4 * size, -48 * size, -14 * size)
  context.fill()
  context.strokeStyle = withAlpha('#5b3a35', 0.35)
  context.lineWidth = 1.2 * size
  context.beginPath()
  ;[0.3, 0.55, 0.78].forEach((at) => {
    context.moveTo(lerp(-48, 34, at) * size, -10 * size)
    context.quadraticCurveTo(lerp(-20, 44, at) * size + wind, -60 * size, lerp(-48, 52, at) * size + 10 * size, lerp(-14, -138, at) * size)
  })
  context.stroke()
  context.strokeStyle = '#3d2624'
  context.lineWidth = 3 * size
  context.beginPath()
  context.moveTo(8 * size, 2 * size)
  context.lineTo(8 * size, -98 * size)
  context.moveTo(-52 * size, -15 * size)
  context.lineTo(56 * size, -142 * size)
  context.stroke()
  context.fillStyle = mix('#7d4630', '#2c1c2c', dark * 0.8)
  context.beginPath()
  context.moveTo(-66 * size, -8 * size)
  context.quadraticCurveTo(0, 2 * size, 74 * size, -14 * size)
  context.quadraticCurveTo(56 * size, 14 * size, 30 * size, 14 * size)
  context.lineTo(-44 * size, 14 * size)
  context.quadraticCurveTo(-60 * size, 10 * size, -66 * size, -8 * size)
  context.fill()
  context.fillStyle = mix('#e9e0cc', '#4b4262', dark)
  context.beginPath()
  context.ellipse(-36 * size, -14 * size, 6 * size, 11 * size, 0, 0, TAU)
  context.arc(-36 * size, -29 * size, 5 * size, 0, TAU)
  context.fill()
  context.restore()
  drawGlow(context, x + 58 * size * facing, y - 20 * size, 22 * size, '#ffb35c', dark * 0.85)
}

function drawBird(context: Context, x: number, y: number, size: number, phase: number, color: string) {
  const flap = Math.sin(phase)
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x - size, y - flap * size * 0.6)
  context.quadraticCurveTo(x - size * 0.45, y - size * 0.35 - flap * size * 0.3, x, y - size * 0.06)
  context.quadraticCurveTo(x + size * 0.45, y - size * 0.35 - flap * size * 0.3, x + size, y - flap * size * 0.6)
  context.quadraticCurveTo(x + size * 0.4, y - size * 0.04 - flap * size * 0.2, x, y + size * 0.2)
  context.quadraticCurveTo(x - size * 0.4, y - size * 0.04 - flap * size * 0.2, x - size, y - flap * size * 0.6)
  context.fill()
}

/** Camelo no passo: as duas patas do mesmo lado avançam quase juntas. */
function drawCamel(context: Context, x: number, y: number, size: number, phase: number, fur: string, rug: string, rider: boolean, dark: number) {
  const bob = Math.sin(phase * 2) * size * 0.01
  context.save()
  context.translate(x, y)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const leg = (hip: number, step: number, tone: number) => {
    const angle = Math.sin(step) * 0.34
    const bend = -Math.max(0, Math.cos(step)) * 0.62
    const kneeX = hip + Math.sin(angle) * size * 0.29
    const kneeY = -size * 0.57 + Math.cos(angle) * size * 0.29
    const footX = kneeX + Math.sin(angle + bend) * size * 0.27
    const footY = kneeY + Math.cos(angle + bend) * size * 0.27
    context.strokeStyle = shade(fur, tone)
    context.lineWidth = size * 0.085
    context.beginPath()
    context.moveTo(hip, -size * 0.6)
    context.lineTo(kneeX, kneeY)
    context.stroke()
    context.lineWidth = size * 0.048
    context.beginPath()
    context.moveTo(kneeX, kneeY)
    context.lineTo(footX, footY)
    context.lineTo(footX + size * 0.035, footY)
    context.stroke()
  }
  leg(size * 0.22, phase + Math.PI + 0.5, -0.3)
  leg(-size * 0.27, phase + Math.PI, -0.3)
  context.translate(0, bob)
  context.strokeStyle = shade(fur, -0.2)
  context.lineWidth = size * 0.026
  context.beginPath()
  context.moveTo(-size * 0.37, -size * 0.7)
  context.quadraticCurveTo(-size * 0.45, -size * 0.6, -size * 0.42 + Math.sin(phase * 1.3) * size * 0.04, -size * 0.45)
  context.stroke()
  const nod = Math.sin(phase * 2 + 0.8) * size * 0.016
  context.strokeStyle = fur
  context.lineWidth = size * 0.115
  context.beginPath()
  context.moveTo(size * 0.25, -size * 0.66)
  context.bezierCurveTo(size * 0.5, -size * 0.46, size * 0.53, -size * 0.74, size * 0.545 + nod, -size * 0.99)
  context.stroke()
  context.fillStyle = fur
  context.beginPath()
  context.ellipse(size * 0.6 + nod, -size * 1.03, size * 0.09, size * 0.056, 0.12, 0, TAU)
  context.ellipse(size * 0.68 + nod, -size * 1.005, size * 0.055, size * 0.04, 0.2, 0, TAU)
  context.ellipse(size * 0.53 + nod, -size * 1.09, size * 0.018, size * 0.036, -0.4, 0, TAU)
  context.fill()
  context.beginPath()
  context.moveTo(-size * 0.38, -size * 0.62)
  context.bezierCurveTo(-size * 0.38, -size * 0.84, -size * 0.2, -size * 0.8, -size * 0.12, -size * 0.92)
  context.bezierCurveTo(-size * 0.06, -size * 1.03, size * 0.06, -size * 1.02, size * 0.11, -size * 0.88)
  context.bezierCurveTo(size * 0.17, -size * 0.78, size * 0.32, -size * 0.8, size * 0.33, -size * 0.63)
  context.bezierCurveTo(size * 0.28, -size * 0.48, size * 0.05, -size * 0.45, -size * 0.12, -size * 0.49)
  context.bezierCurveTo(-size * 0.28, -size * 0.5, -size * 0.37, -size * 0.5, -size * 0.38, -size * 0.62)
  context.fill()
  context.strokeStyle = withAlpha(dark > 0.5 ? '#ffb27a' : '#fff0cf', 0.4)
  context.lineWidth = size * 0.014
  context.beginPath()
  context.moveTo(size * 0.1, -size * 0.9)
  context.bezierCurveTo(size * 0.17, -size * 0.79, size * 0.31, -size * 0.81, size * 0.33, -size * 0.65)
  context.stroke()
  context.fillStyle = '#1c1218'
  context.beginPath()
  context.arc(size * 0.605 + nod, -size * 1.045, size * 0.011, 0, TAU)
  context.fill()
  context.fillStyle = rug
  context.beginPath()
  context.moveTo(-size * 0.19, -size * 0.85)
  context.quadraticCurveTo(-size * 0.02, -size * 1.12, size * 0.15, -size * 0.83)
  context.lineTo(size * 0.18, -size * 0.6)
  context.lineTo(-size * 0.21, -size * 0.6)
  context.fill()
  context.fillStyle = shade(rug, 0.45)
  context.fillRect(-size * 0.205, -size * 0.7, size * 0.38, size * 0.025)
  context.fillRect(-size * 0.205, -size * 0.645, size * 0.38, size * 0.014)
  for (let tassel = 0; tassel < 6; tassel += 1) {
    context.fillRect(-size * 0.2 + tassel * size * 0.07 + Math.sin(phase * 2 + tassel) * size * 0.006, -size * 0.6, size * 0.014, size * 0.055)
  }
  if (rider) {
    const tall = size * 0.66
    const style = dress('#dfe7ee', '#8a5a38', dark)
    drawFigure(context, -size * 0.02, -size * 1.0 + tall * 0.47, tall, { lean: 0.05 + Math.sin(phase * 2) * 0.05, hip: 0, armL: [0.9, 0.55], armR: [0.7, 0.6], legL: [0.72, -0.75], legR: [0.5, -0.6] }, style)
    context.restore()
    drawTurban(context, x - size * 0.02, y + bob - size * 1.0 + tall * 0.47, tall, rug)
    context.save()
    context.translate(x, y + bob)
  }
  leg(size * 0.2, phase + 0.5, 0)
  leg(-size * 0.29, phase, 0)
  context.restore()
}

function drawTurban(context: Context, x: number, y: number, size: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.ellipse(x + size * 0.015, y - size * 0.945, size * 0.075, size * 0.045, -0.12, 0, TAU)
  context.fill()
}

function drawRobe(context: Context, x: number, y: number, size: number, swing: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x - size * 0.07, y - size * 0.56)
  context.lineTo(x + size * 0.07, y - size * 0.56)
  context.quadraticCurveTo(x + size * 0.11, y - size * 0.3, x + size * (0.12 + Math.abs(swing) * 0.07), y - size * 0.1)
  context.lineTo(x - size * (0.12 + Math.abs(swing) * 0.07), y - size * 0.1)
  context.quadraticCurveTo(x - size * 0.1, y - size * 0.3, x - size * 0.07, y - size * 0.56)
  context.fill()
}

/** Plateia do eclipse: óculos no rosto durante a parte parcial, festa na totalidade. */
function drawWatchers(context: Context, viewport: LivingSceneViewport, scale: number, time: number, dark: number, total: number, flare: number, gasp: number) {
  const { width, height } = viewport
  const people: Array<[number, number, string, string, boolean]> = [
    [0.14, 150, '#e0593f', '#c98f62', true],
    [0.225, 112, '#f0c04a', '#8a5836', false],
    [0.3, 156, '#4f86c6', '#e9bd94', true],
    [0.43, 148, '#efe6d6', '#7a4a2c', false],
    [0.79, 154, '#58a383', '#d9a273', true],
    [0.865, 116, '#d96a93', '#8a5836', false],
  ]
  const watch: Pose = { lean: -0.12, hip: 0, armL: [1.4, 2.15], armR: [0.1, 0.3], legL: [0.12, -0.03], legR: [-0.12, -0.03] }
  const point: Pose = { lean: -0.1, hip: 0, armL: [2.25, 0.05], armR: [-0.35, 0.5], legL: [0.14, -0.04], legR: [-0.14, -0.04] }
  const joy = clamp(total * 0.55 + flare)
  const base = height + 12 * scale
  people.forEach(([at, tall, shirt, skin, tallHat], index) => {
    const size = tall * scale * 1.15
    const facing = at < SUN.x ? 1 : -1
    const beat = time * 4.6 + index * 1.7
    const awe = blendPose(watch, index % 2 ? point : POSES.cheer, joy * (0.86 + Math.sin(beat * 0.5) * 0.14))
    const shrug = gasp > 0 ? Math.sin(clamp(gasp / 2.6) * Math.PI) : 0
    const pose = blendPose(awe, { ...POSES.stand, armL: [0.7, 1.6], armR: [-0.7, -1.6] }, shrug)
    const y = base - Math.max(0, Math.sin(beat)) * flare * 17 * scale
    const style = { ...dress(shirt, skin, dark), sleeve: 'short' as const, shorts: mix('#3d4a68', '#1c1b38', dark * 0.5) }
    drawFigure(context, at * width, y, size, pose, style, facing)
    const headX = at * width + facing * (Math.sin(pose.lean) * size * 0.4 + size * 0.03)
    const headY = y - size * 0.5 - Math.cos(pose.lean) * size * 0.405
    if (tallHat) {
      context.fillStyle = mix('#f3dfb2', '#6f5a6b', dark * 0.7)
      context.beginPath()
      context.ellipse(headX - facing * size * 0.035, headY - size * 0.045, size * 0.1, size * 0.018, facing * -0.16, 0, TAU)
      context.ellipse(headX - facing * size * 0.04, headY - size * 0.065, size * 0.058, size * 0.042, facing * -0.16, Math.PI, TAU)
      context.fill()
    }
    // Os óculos sobem para a testa quando o Sol some.
    context.save()
    context.translate(headX + facing * size * 0.014, headY - joy * size * 0.05)
    context.rotate(facing * -0.12)
    context.fillStyle = '#f7f3ea'
    context.fillRect(-size * 0.045, -size * 0.02, size * 0.09, size * 0.036)
    context.fillStyle = '#e8902e'
    context.fillRect(-size * 0.036, -size * 0.012, size * 0.032, size * 0.02)
    context.fillRect(size * 0.008, -size * 0.012, size * 0.032, size * 0.02)
    context.restore()
  })

  const x = width * 0.6
  const size = 172 * scale
  context.strokeStyle = '#33262e'
  context.lineCap = 'round'
  context.lineWidth = 5 * scale
  context.beginPath()
  ;[-0.26, 0.02, 0.28].forEach((side) => {
    context.moveTo(x, base - size * 0.62)
    context.lineTo(x + side * size, base)
  })
  context.stroke()
  context.save()
  context.translate(x, base - size * 0.65)
  context.rotate(-0.86 + Math.sin(time * 0.25) * 0.02)
  context.fillStyle = mix('#f5f1e8', '#8e8aa8', dark * 0.7)
  context.fillRect(-size * 0.26, -size * 0.045, size * 0.52, size * 0.09)
  context.fillStyle = mix('#d9912b', '#80552f', dark * 0.5)
  context.fillRect(size * 0.24, -size * 0.056, size * 0.1, size * 0.112)
  context.fillStyle = '#33262e'
  context.fillRect(-size * 0.34, -size * 0.024, size * 0.09, size * 0.048)
  context.restore()
  const bend: Pose = { lean: 0.42 + Math.sin(time * 0.6) * 0.02, hip: 0.02, armL: [1.05, 0.75], armR: [0.5, 0.9], legL: [0.22, -0.2], legR: [-0.2, -0.08] }
  drawFigure(context, x - size * 0.47, base, size * 0.9, blendPose(bend, POSES.cheer, flare), { ...dress('#7d5bb5', '#b87a50', dark), shorts: '#2b2540' })

  ;[0.075, 0.37, 0.52, 0.72, 0.93].forEach((at, index) => {
    const y = height - (20 + (index % 2) * 14) * scale
    const flicker = 0.85 + Math.sin(time * 2.3 + index * 2) * 0.1
    drawGlow(context, at * width, y, 64 * scale, '#ff9d45', dark * 0.75 * flicker)
    context.fillStyle = '#40281f'
    context.fillRect(at * width - 8 * scale, y - 14 * scale, 16 * scale, 26 * scale)
    context.fillStyle = mix('#c99a63', '#ffd98c', dark)
    context.fillRect(at * width - 5 * scale, y - 9 * scale, 10 * scale, 17 * scale)
  })
}

/** Folha de palmeira deitada, com o talo saindo do canto esquerdo. */
function paintFrond(context: Context) {
  context.strokeStyle = '#15241f'
  context.lineCap = 'round'
  for (let index = 0; index < 34; index += 1) {
    const u = index / 33
    const x = -146 + u * 280
    const y = -22 + u * u * 34
    const length = Math.sin(Math.PI * (0.12 + u * 0.8)) * 44
    context.lineWidth = 4.4 - u * 2
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 14, y + length * 0.35, x + 20, y + length)
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 18, y - length * 0.22, x + 32, y - length * 0.3)
    context.stroke()
  }
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(-146, -22)
  context.quadraticCurveTo(0, -22, 134, 12)
  context.stroke()
}

function drawPalm(context: Context, x: number, ground: number, top: number, size: number, lean: number, time: number, dark: number, frond: ReturnType<typeof createSprite>) {
  const sway = Math.sin(time * 0.7) * 7 * size
  const headX = x + lean * 26 * size + sway
  context.strokeStyle = mix('#4a3328', '#1b1420', dark)
  context.lineCap = 'round'
  for (let segment = 0; segment < 16; segment += 1) {
    const u = segment / 16
    const next = (segment + 1.1) / 16
    context.lineWidth = lerp(19, 11, u) * size
    context.beginPath()
    context.moveTo(lerp(x, headX, u * u), lerp(ground, top, u))
    context.lineTo(lerp(x, headX, next * next) + (segment % 2 ? 1 : -1) * size, lerp(ground, top, next))
    context.stroke()
  }
  for (let index = 0; index < 11; index += 1) {
    const spread = (index / 10 - 0.5) * 2
    const angle = -Math.PI / 2 + spread * 2.15 + Math.sin(time * 1.1 + index * 0.9) * 0.05
    const flip = Math.cos(angle) < 0 ? -1 : 1
    const length = size * (0.72 + (index % 3) * 0.09)
    context.save()
    context.translate(headX, top)
    context.scale(flip, 1)
    context.rotate(flip > 0 ? angle : Math.PI - angle)
    frond(context, 146 * length, 22 * length, length)
    context.restore()
  }
}
