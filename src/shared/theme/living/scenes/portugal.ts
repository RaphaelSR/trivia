import { POSES, createClouds, createFalling, createFireworks, createFlag, createLayer, createSprite, drawFigure, drawGlow, drawWaterGlints, fillGradient, ridgePath, shade, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { figureAnchors, reachArm } from './figure-anchors'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GREEN = '#046a38'
const RED = '#da291c'
const YELLOW = '#ffd32b'
const TILE_BLUE = '#1f5fa8'
const WALLS = ['#f6c74f', '#f3a6a0', '#fff3df', '#8fc7dd', '#ef8354', '#f8e2b0', '#a9d3b5', '#e2725b']
const SHORE = 0.77
const TRAM_TRIP = 15

const streetY = ({ height }: LivingSceneViewport, u: number) => height * lerp(0.93, 0.8, u)
const facadeWidth = ({ width }: LivingSceneViewport) => clamp(width * 0.115, 44, 260)

/** Altura do morro (0 a 1): o do castelo à direita, um menor à esquerda. */
const hill = (u: number) => Math.max(
  smoothstep((u - 0.47) / 0.27) * (1 - 0.22 * smoothstep((u - 0.8) / 0.2)),
  smoothstep((0.31 - u) / 0.27) * 0.72,
)

/** Fim de tarde na colina: bonde, casario de azulejos, rio com veleiros e fado na calçada. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const clouds = createClouds(random, '#fff4e2', 5, 'rgba(226,140,96,0.2)')
    const petals = createFalling({
      random,
      count: 46,
      speed: [0.03, 0.08],
      wind: 0.03,
      flip: true,
      draw(context, index) {
        context.fillStyle = index % 3 ? '#e5383b' : '#ff7b89'
        context.beginPath()
        context.ellipse(0, 0, 6, 3.6, 0.4, 0, TAU)
        context.fill()
      },
    })
    const fireworks = createFireworks(random, ['#ff5a4e', '#3fbf6f', '#ffd84d'])
    const flag = createFlag(150, 100, paintFlag)
    const backdrop = createLayer(paintBackdrop, 30)
    const town = createLayer(paintTown, 30)
    const street = createLayer(paintStreet)
    const facades = createLayer(paintFacades)
    const tram = createSprite(300, 190, paintTram)
    const sardine = createSprite(90, 40, paintSardine)
    const gulls = Array.from({ length: 6 }, (_, index) => ({
      x: random(), y: 0.12 + (index / 6) * 0.42, speed: (0.028 + random() * 0.03) * (index % 2 ? 1 : -1), phase: random() * 9, size: 0.7 + random() * 0.75,
    }))
    const boats = [
      { x: 0.2, y: 0.63, speed: 0.008, size: 0.62, sail: '#fff6e2', cross: true },
      { x: 0.62, y: 0.68, speed: -0.011, size: 0.85, sail: '#e4572e', cross: false },
      { x: 0.42, y: 0.735, speed: 0.014, size: 1.2, sail: '#fff6e2', cross: true },
    ]
    const leaps = Array.from({ length: 11 }, (_, index) => ({ u: 0.17 + (index / 10) * 0.62, delay: random() * 1.5, high: 0.24 + random() * 0.2, way: random() < 0.5 ? -1 : 1 }))

    let time = 0
    let ride = TRAM_TRIP * 0.24
    let joy = 0
    let gust = 0
    let leapAge = 9
    let thief = 9
    let rockets = 0
    let nextRocket = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        const before = ride
        ride = wrap(ride + delta * (1 + joy * 0.35), TRAM_TRIP)
        if (before > ride) emitAudioEvent?.({ cue: 'vehicle-pass', x: 0.2, intensity: 0.25 })
        joy *= Math.exp(-0.4 * delta)
        gust *= Math.exp(-0.7 * delta)
        leapAge += delta
        thief += delta
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0 && current) {
          rockets -= 1
          nextRocket = 0.38
          fireworks.launch((0.15 + random() * 0.7) * current.width, current.height * 0.7, current.height * (0.1 + random() * 0.25), 170 * viewportScale(current))
        }
        petals.update(delta)
        fireworks.update(delta)
      },
      react(moment) {
        gust = 1
        petals.gust()
        if (moment === 'wrong') thief = 0
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          leapAge = 0
          rockets = moment === 'game-end' ? 14 : 3
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const pan = Math.sin(time * 0.11)
        const breeze = 1 + gust * 1.4

        backdrop.draw(context, viewport, pan * 4)
        const pulse = 1 + Math.sin(time * 0.7) * 0.04
        drawGlow(context, width * 0.37, height * 0.37, 300 * scale * pulse, '#ffd27a', 0.75)
        clouds.draw(context, viewport, time, height * 0.06, height * 0.34, 0.92, scale)
        drawCars(context, viewport, time, pan * 4)
        drawWaterGlints(context, 0, height * 0.53, width, height * 0.86, time, '#fff0c0', viewport.density)
        drawWaterGlints(context, width * 0.27, height * 0.53, width * 0.2, height * 0.84, time * 1.3 + 4, '#ffe08a', viewport.density)

        boats.slice(0, 2).forEach((boat, index) => drawBoat(context, viewport, boat, time, index, scale))
        town.draw(context, viewport, pan * 10)
        const castleX = width * 0.76 + pan * 10
        const castleY = height * (SHORE - 0.4) - 60 * scale
        context.fillStyle = '#6d5a4c'
        context.fillRect(castleX - 2 * scale, castleY - 92 * scale, 4 * scale, 96 * scale)
        flag(context, castleX, castleY - 90 * scale, 0.78 * scale, time, breeze * 0.8)
        drawBoat(context, viewport, boats[2], time, 2, scale)

        leaps.forEach((leap) => {
          const age = leapAge - leap.delay
          if (age < 0 || age > 1.5) return
          const t = age / 1.5
          const x = (leap.u + leap.way * (t - 0.5) * 0.1) * width
          const floor = height * 0.8
          const y = floor - Math.sin(t * Math.PI) * leap.high * height
          if (t < 0.2 || t > 0.8) drawSplash(context, (leap.u + leap.way * (t < 0.2 ? -0.05 : 0.05)) * width, floor, t < 0.2 ? t / 0.2 : (t - 0.8) / 0.2, scale)
          sardine(context, x, y, 1.05 * scale, -Math.cos(t * Math.PI) * 0.95 * leap.way, 1, leap.way)
        })

        street.draw(context, viewport)
        drawTram(context, viewport, tram, ride / TRAM_TRIP, time, joy, scale)
        drawFado(context, width * 0.24, streetY(viewport, 0.24) + 50 * scale, 176 * scale, time, joy)
        drawPassers(context, viewport, time, joy, scale)

        const edge = facadeWidth(viewport)
        drawLaundry(context, edge - 6, height * 0.29, width - edge + 6, height * 0.25, height * 0.055, time, breeze, scale, 0)
        if (height > width) drawLaundry(context, edge - 6, height * 0.47, width - edge + 6, height * 0.44, height * 0.03, time, breeze, scale, 3)
        facades.draw(context, viewport)
        flag(context, edge * 0.8, height * 0.42, 0.95 * scale, time + 2, breeze)
        context.fillStyle = '#7a5234'
        context.fillRect(edge * 0.8 - 4 * scale, height * 0.41, 5 * scale, 150 * scale)
        drawGarland(context, viewport, sardine, time, breeze, scale)

        gulls.forEach((gull) => {
          const x = (wrap(gull.x + time * gull.speed + 0.15, 1.3) - 0.15) * width
          const y = gull.y * height + Math.sin(time * 0.6 + gull.phase) * 22 * scale - joy * 18 * scale
          drawGull(context, x, y, gull.size * scale, time + gull.phase, Math.sign(gull.speed), 1 + joy)
        })
        if (thief < 4.2) {
          const t = thief / 4.2
          const x = lerp(-0.1, 1.1, t) * width
          const y = height * (0.62 - Math.sin(t * Math.PI) * 0.22) + Math.sin(thief * 5) * 8
          sardine(context, x + 44 * scale, y + 12 * scale, 0.85 * scale, 1.1 + Math.sin(thief * 14) * 0.3)
          drawGull(context, x, y, 1.9 * scale, time * 1.5, 1, 3)
        }
        fireworks.draw(context)
        petals.draw(context, viewport)
      },
    }
  },
}

/* ── Fundo ────────────────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, { width, height }: LivingSceneViewport) {
  const unit = height / 720
  const water = height * 0.52
  fillGradient(context, -30, 0, width + 60, water, [[0, '#5fb6df'], [0.45, '#aadbe4'], [0.75, '#ffe3b2'], [1, '#ffc083']])
  context.fillStyle = '#fff3c4'
  context.beginPath()
  context.arc(width * 0.37, height * 0.37, 40 * unit, 0, TAU)
  context.fill()
  ridgePath(context, width + 30, water, height * 0.12, 1.2, 1.2, -30)
  context.fillStyle = '#c99a92'
  context.fill()
  ridgePath(context, width + 30, water, height * 0.07, 4, 1.6, -30)
  context.fillStyle = '#a77c80'
  context.fill()
  fillGradient(context, -30, water, width + 60, height - water, [[0, '#ffcf94'], [0.12, '#a9c9c4'], [0.5, '#4d9fb8'], [1, '#2b7798']])

  // Ponte pênsil
  const deck = height * 0.475
  const top = height * 0.29
  const towers = [width * 0.24, width * 0.56]
  context.strokeStyle = '#b8402f'
  context.fillStyle = '#b8402f'
  const cable = (from: number, to: number, startY: number, endY: number, sag: number) => {
    const at = (t: number) => lerp(startY, endY, t) + Math.sin(t * Math.PI) * sag
    context.lineWidth = 3 * unit
    context.beginPath()
    for (let step = 0; step <= 30; step += 1) context.lineTo(lerp(from, to, step / 30), at(step / 30))
    context.stroke()
    context.lineWidth = 1 * unit
    context.beginPath()
    for (let step = 1; step < 26; step += 1) {
      context.moveTo(lerp(from, to, step / 26), at(step / 26))
      context.lineTo(lerp(from, to, step / 26), deck)
    }
    context.stroke()
  }
  cable(towers[0], towers[1], top, top, deck - top - 8 * unit)
  cable(-40, towers[0], deck - 6 * unit, top, 26 * unit)
  cable(towers[1], width * 0.9, top, deck - 6 * unit, 26 * unit)
  context.fillRect(-30, deck, width + 60, 7 * unit)
  context.lineWidth = 1.4 * unit
  context.beginPath()
  for (let x = -30; x < width + 30; x += 14 * unit) {
    context.moveTo(x, deck + 7 * unit)
    context.lineTo(x + 7 * unit, deck + 15 * unit)
    context.lineTo(x + 14 * unit, deck + 7 * unit)
  }
  context.moveTo(-30, deck + 15 * unit)
  context.lineTo(width + 30, deck + 15 * unit)
  context.stroke()
  towers.forEach((x) => {
    ;[-9, 5].forEach((side) => context.fillRect(x + side * unit, top - 6 * unit, 5 * unit, water - top + 22 * unit))
    for (let y = top; y < deck; y += 26 * unit) context.fillRect(x - 8 * unit, y, 16 * unit, 4 * unit)
    context.fillStyle = '#cbb9a4'
    context.fillRect(x - 17 * unit, water + 6 * unit, 34 * unit, 14 * unit)
    context.fillStyle = '#b8402f'
  })
}

function drawCars(context: Context, { width, height }: LivingSceneViewport, time: number, offset: number) {
  const unit = height / 720
  for (let index = 0; index < 9; index += 1) {
    const way = index % 2 ? 1 : -1
    context.fillStyle = ['#ffffff', '#ffd23f', '#2f6690', '#e5383b'][index % 4]
    context.fillRect(wrap(index * 0.137 + time * 0.021 * way) * width + offset, height * 0.475 - 6 * unit, 13 * unit, 6 * unit)
  }
}

function paintTown(context: Context, { width, height }: LivingSceneViewport) {
  const unit = Math.max(0.62, height / 720)
  const shore = height * SHORE
  context.beginPath()
  context.moveTo(-30, shore)
  for (let x = -30; x <= width + 30; x += 6) context.lineTo(x, shore - hill(x / width) * height * 0.4)
  context.lineTo(width + 30, shore)
  context.fillStyle = '#8aa05c'
  context.fill()

  paintCastle(context, width * 0.76, shore - height * 0.39, unit)
  const rows = 7
  for (let row = 0; row < rows; row += 1) {
    const depth = (row + 0.6) / rows
    const size = lerp(0.72, 1.12, depth) * unit
    let index = row * 3
    for (let x = -30 - row * 13; x < width + 30;) {
      const wide = (36 + ((index * 29) % 22)) * size
      const rise = hill((x + wide / 2) / width)
      const tall = (42 + ((index * 41) % 34)) * size
      const base = shore - rise * height * 0.4 * (1 - depth) + 8 * unit
      if (rise > 0.1 && (row > 1 || Math.abs((x + wide / 2) / width - 0.76) > 50 * unit / width)) {
        if ((index * 7 + row) % 9 === 0) paintTree(context, x + wide / 2, base, 20 * size)
        else paintHouse(context, x, base, wide, tall, WALLS[(index * 5 + row * 3) % WALLS.length], index)
      }
      x += wide * 1.02
      index += 1
    }
  }
}

function paintTree(context: Context, x: number, base: number, radius: number) {
  context.fillStyle = '#6b4a32'
  context.fillRect(x - radius * 0.12, base - radius * 1.6, radius * 0.24, radius * 1.6)
  ;[[0, -2.1, 1], [-0.7, -1.6, 0.7], [0.7, -1.65, 0.72]].forEach(([dx, dy, r], index) => {
    context.fillStyle = index ? '#4f7a43' : '#639450'
    context.beginPath()
    context.arc(x + dx * radius, base + dy * radius, r * radius, 0, TAU)
    context.fill()
  })
}

function paintCastle(context: Context, x: number, base: number, unit: number) {
  const block = (left: number, wide: number, tall: number, color: string) => {
    fillGradient(context, x + left * unit, base - tall * unit, wide * unit, (tall + 30) * unit, [[0, color], [1, shade(color, -0.25)]])
    context.fillStyle = color
    for (let step = 0; step < wide; step += 12) context.fillRect(x + (left + step) * unit, base - (tall + 7) * unit, 7 * unit, 8 * unit)
  }
  block(-118, 236, 30, '#d8b98c')
  block(-118, 36, 52, '#e3c79c')
  block(82, 36, 48, '#e3c79c')
  block(-26, 52, 66, '#ecd2a8')
  context.fillStyle = '#7b5d43'
  ;[-104, -6, 96].forEach((left) => context.fillRect(x + left * unit, base - 34 * unit, 8 * unit, 14 * unit))
}

function paintHouse(context: Context, x: number, base: number, wide: number, tall: number, color: string, seed: number) {
  fillGradient(context, x, base - tall, wide, tall, [[0, shade(color, 0.12)], [1, shade(color, -0.16)]])
  if (seed % 4 === 1) {
    context.fillStyle = 'rgba(31,95,168,0.42)'
    const step = wide / 8
    for (let row = 0; row * step < tall; row += 1) {
      for (let column = row % 2; column < 8; column += 2) context.fillRect(x + column * step, base - tall + row * step, step * 0.8, Math.min(step * 0.8, tall - row * step))
    }
  }
  context.fillStyle = 'rgba(80,30,40,0.14)'
  context.fillRect(x + wide * 0.86, base - tall, wide * 0.14, tall)
  const roof = wide * 0.3
  context.fillStyle = seed % 3 ? '#cf5b36' : '#b94a2c'
  context.beginPath()
  context.moveTo(x - wide * 0.06, base - tall + 1)
  context.lineTo(x + wide * 0.16, base - tall - roof)
  context.lineTo(x + wide * 0.84, base - tall - roof)
  context.lineTo(x + wide * 1.06, base - tall + 1)
  context.fill()
  context.fillStyle = 'rgba(255,220,170,0.35)'
  context.fillRect(x + wide * 0.16, base - tall - roof, wide * 0.68, Math.max(1, wide * 0.03))
  const pane = wide * 0.19
  for (let row = 0; row < Math.floor(tall / (pane * 2)); row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const left = x + wide * (0.18 + column * 0.42)
      const top = base - tall + pane * (0.5 + row * 2)
      context.fillStyle = '#fffaf0'
      context.fillRect(left - pane * 0.14, top - pane * 0.14, pane * 1.28, pane * 1.58)
      context.fillStyle = (seed + row + column) % 3 ? '#41647a' : '#ffcf66'
      context.fillRect(left, top, pane, pane * 1.3)
    }
  }
}

function paintStreet(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const left = streetY(viewport, 0)
  const slope = streetY(viewport, 1) - left
  const band = (from: number, to: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, left + from * scale)
    context.lineTo(width, left + slope + from * scale)
    context.lineTo(width, left + slope + to * scale)
    context.lineTo(0, left + to * scale)
    context.fill()
  }
  band(-26, -8, '#e9d3ab')
  band(-10, 0, '#b99a73')
  band(-1, height, '#a58f86')
  context.save()
  context.beginPath()
  context.moveTo(0, left)
  context.lineTo(width, left + slope)
  context.lineTo(width, height)
  context.lineTo(0, height)
  context.clip()
  // Calçada portuguesa: ondas claras e escuras
  context.fillStyle = '#efe4d2'
  context.beginPath()
  context.moveTo(0, left + 26 * scale)
  context.lineTo(width, left + slope + 26 * scale)
  context.lineTo(width, height)
  context.lineTo(0, height)
  context.fill()
  context.strokeStyle = '#4b4750'
  context.lineWidth = 9 * scale
  for (let row = 0; row < 9; row += 1) {
    context.beginPath()
    for (let x = -10; x <= width + 10; x += 8) {
      const y = left + (x / width) * slope + (46 + row * 27) * scale + Math.sin(x / (22 * scale) + row * Math.PI) * 9 * scale
      context.lineTo(x, y)
    }
    context.stroke()
  }
  context.restore()
  band(-201, -199, '#4a4148')
  band(7, 10, '#5b5560')
  band(18, 21, '#5b5560')
  band(25, 29, '#d9c7aa')
}

/** Azulejo de quatro pétalas. */
function paintTile(context: Context, x: number, y: number, size: number) {
  context.fillStyle = '#f7fbff'
  context.fillRect(x, y, size, size)
  context.fillStyle = TILE_BLUE
  const middle = size / 2
  for (let turn = 0; turn < 4; turn += 1) {
    context.save()
    context.translate(x + middle, y + middle)
    context.rotate((turn * Math.PI) / 2)
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(middle * 0.5, -middle * 0.45, 0, -middle * 0.86)
    context.quadraticCurveTo(-middle * 0.5, -middle * 0.45, 0, 0)
    context.fill()
    context.beginPath()
    context.moveTo(middle, middle)
    context.arc(middle, middle, middle * 0.42, Math.PI, Math.PI * 1.5)
    context.fill()
    context.restore()
  }
  context.fillStyle = '#f2b632'
  context.beginPath()
  context.arc(x + middle, y + middle, size * 0.09, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(31,95,168,0.35)'
  context.lineWidth = size * 0.03
  context.strokeRect(x, y, size, size)
}

/** Dois prédios próximos, um em cada lado, que emolduram a rua. */
function paintFacades(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const wide = facadeWidth(viewport)
  ;[0, 1].forEach((side) => {
    const x = side ? width - wide : 0
    const base = streetY(viewport, side) + 4
    const top = height * (side ? 0.13 : 0.07)
    context.save()
    context.beginPath()
    context.rect(x, 0, wide, base)
    context.clip()
    const tile = wide / 5
    for (let y = top; y < base; y += tile) for (let column = 0; column < 5; column += 1) paintTile(context, x + column * tile, y, tile)
    context.fillStyle = side ? 'rgba(255,190,120,0.16)' : 'rgba(40,50,110,0.14)'
    context.fillRect(x, top, wide, base)
    const pane = wide * 0.44
    for (let row = 0; row < 4; row += 1) {
      const y = top + wide * 0.4 + row * wide * 1.35
      const left = x + (wide - pane) / 2
      context.fillStyle = '#fff6e6'
      context.fillRect(left - pane * 0.16, y - pane * 0.16, pane * 1.32, pane * 2)
      fillGradient(context, left, y, pane, pane * 1.7, [[0, '#ffd98a'], [1, '#c9713f']])
      context.fillStyle = GREEN
      ;[-0.42, 1.02].forEach((offset) => context.fillRect(left + offset * pane, y, pane * 0.4, pane * 1.7))
      context.fillStyle = '#fff6e6'
      context.fillRect(left + pane * 0.47, y, pane * 0.06, pane * 1.7)
      context.fillRect(left, y + pane * 0.55, pane, pane * 0.06)
      context.strokeStyle = '#2b2b33'
      context.lineWidth = Math.max(1.2, wide * 0.014)
      const rail = y + pane * 1.12
      context.strokeRect(left - pane * 0.5, rail, pane * 2, pane * 0.66)
      context.beginPath()
      for (let bar = 1; bar < 10; bar += 1) {
        context.moveTo(left - pane * 0.5 + bar * pane * 0.2, rail)
        context.lineTo(left - pane * 0.5 + bar * pane * 0.2, rail + pane * 0.66)
      }
      context.stroke()
      for (let pot = 0; pot < 5; pot += 1) {
        const potX = left - pane * 0.3 + pot * pane * 0.4
        context.fillStyle = '#3f8b4b'
        context.beginPath()
        context.arc(potX, rail - pane * 0.05, pane * 0.17, 0, TAU)
        context.fill()
        context.fillStyle = pot % 2 ? '#ff5d73' : '#e5383b'
        ;[-0.09, 0.02, 0.1].forEach((dx, order) => {
          context.beginPath()
          context.arc(potX + dx * pane, rail - pane * (0.08 + (order % 2) * 0.08), pane * 0.055, 0, TAU)
          context.fill()
        })
      }
    }
    fillGradient(context, side ? x : x + wide * 0.93, top, wide * 0.07, base - top, [[0, '#fff1d8'], [1, '#d9b98f']])
    context.restore()
    context.fillStyle = '#c8522f'
    context.beginPath()
    context.moveTo(x - (side ? wide * 0.1 : 0), top + 2)
    context.lineTo(x + (side ? wide * 0.16 : 0), top - wide * 0.26)
    context.lineTo(x + wide * (side ? 1 : 0.84), top - wide * 0.26)
    context.lineTo(x + wide * (side ? 1 : 1.1), top + 2)
    context.fill()
    context.fillStyle = '#fff1d8'
    context.fillRect(x - (side ? wide * 0.06 : 0), top, wide * 1.06, wide * 0.06)
  })
}

/* ── Bandeira, bonde e barcos ─────────────────────────────────────────────── */

function paintFlag(context: Context) {
  context.fillStyle = GREEN
  context.fillRect(0, 0, 60, 100)
  context.fillStyle = RED
  context.fillRect(60, 0, 90, 100)
  context.save()
  context.translate(60, 50)
  context.strokeStyle = '#ffe000'
  context.lineWidth = 3
  context.beginPath()
  context.arc(0, 0, 24, 0, TAU)
  context.moveTo(24, 0)
  context.ellipse(0, 0, 24, 8, 0, 0, TAU)
  context.moveTo(9, 0)
  context.ellipse(0, 0, 9, 24, 0, 0, TAU)
  context.stroke()
  context.beginPath()
  context.ellipse(0, 0, 25, 7, -0.7, 0, TAU)
  context.stroke()
  const shield = (size: number, color: string, x = 0, y = 0) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x - size, y - size * 1.1)
    context.lineTo(x + size, y - size * 1.1)
    context.lineTo(x + size, y + size * 0.3)
    context.quadraticCurveTo(x + size, y + size * 1.25, x, y + size * 1.3)
    context.quadraticCurveTo(x - size, y + size * 1.25, x - size, y + size * 0.3)
    context.fill()
  }
  shield(16.5, '#ffffff')
  shield(15.5, RED)
  shield(9.6, '#ffffff')
  ;[[0, -6], [-5.4, 0], [0, 0], [5.4, 0], [0, 6]].forEach(([x, y]) => shield(2, '#003399', x, y))
  context.fillStyle = '#ffe000'
  ;[[-12.5, -13], [0, -14], [12.5, -13], [-12.6, -1], [12.6, -1], [-9, 12], [9, 12]].forEach(([x, y]) => context.fillRect(x - 1.8, y - 1.8, 3.6, 3.6))
  context.restore()
}

/** Carroceria com as janelas vazadas; os passageiros passam por trás. */
function paintTram(context: Context) {
  context.translate(0, 95)
  context.fillStyle = '#33343b'
  context.fillRect(-104, -20, 208, 12)
  context.fillStyle = '#fff4d8'
  drawRoundedRect(context, -138, -132, 276, 16, 8)
  context.fill()
  context.fillStyle = '#b98a55'
  context.fillRect(-122, -139, 244, 8)
  context.fillStyle = YELLOW
  context.beginPath()
  context.moveTo(-132, -70)
  context.lineTo(132, -70)
  context.lineTo(126, -16)
  context.lineTo(-126, -16)
  context.fill()
  context.fillStyle = '#f0b310'
  context.fillRect(-127, -28, 254, 12)
  context.fillStyle = '#fffdf4'
  context.fillRect(-131, -74, 262, 7)
  context.fillStyle = '#8a4b22'
  context.fillRect(-122, -50, 244, 2)
  context.fillStyle = '#fff4d8'
  context.fillRect(-130, -118, 260, 9)
  ;[-130, -94, -56, -18, 20, 58, 92, 122].forEach((x) => context.fillRect(x, -118, x === -94 || x === 92 ? 5 : 8, 48))
  context.fillStyle = '#c4312b'
  context.fillRect(96, -62, 24, 44)
  context.fillRect(-120, -62, 24, 44)
  context.fillStyle = '#ffe9b0'
  context.fillRect(100, -58, 16, 22)
  context.fillRect(-116, -58, 16, 22)
}

function drawTram(context: Context, viewport: LivingSceneViewport, body: ReturnType<typeof createSprite>, progress: number, time: number, joy: number, scale: number) {
  const { width } = viewport
  const size = 1.12 * scale
  // Uma parada curta no meio da subida, com arrancada suave
  const eased = progress < 0.45 ? smoothstep(progress / 0.45) * 0.5 : progress < 0.58 ? 0.5 : 0.5 + (1 - Math.cos(((progress - 0.58) / 0.42) * (Math.PI / 2))) * 0.5
  const span = 190 * size
  const x = lerp(-span, width + span, eased)
  const u = x / width
  const angle = Math.atan2(streetY(viewport, 1) - streetY(viewport, 0), width)
  const rattle = Math.sin(time * 17) * 0.6 + Math.abs(Math.sin(time * 7)) * joy * 5
  context.save()
  context.translate(x, streetY(viewport, u) + 15 * scale)
  context.rotate(angle)
  context.fillStyle = 'rgba(50,30,50,0.28)'
  context.beginPath()
  context.ellipse(0, 3 * size, 140 * size, 8 * size, 0, 0, TAU)
  context.fill()
  context.scale(size, size)
  ;[-68, -34, 34, 68].forEach((wheel) => {
    context.save()
    context.translate(wheel, -11)
    context.rotate((x / size) * 0.09)
    context.fillStyle = '#26272d'
    context.beginPath()
    context.arc(0, 0, 13, 0, TAU)
    context.fill()
    context.fillStyle = '#8f9199'
    context.fillRect(-10, -1.5, 20, 3)
    context.fillRect(-1.5, -10, 3, 20)
    context.restore()
  })
  context.translate(0, -rattle)
  context.strokeStyle = '#4a4148'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-10, -138)
  context.lineTo(-62, -196)
  context.stroke()
  context.fillStyle = '#7d5a3c'
  context.fillRect(-128, -118, 256, 52)
  ;[-74, -36, 2, 40, 76, 108].forEach((seat, index) => {
    const bob = Math.sin(time * 3 + index * 1.4) * 1.6
    context.fillStyle = ['#2f6690', '#c4312b', '#2f7d4f', '#f3e3c5', '#6a4c93', '#23303f'][index]
    context.beginPath()
    context.ellipse(seat, -70 + bob, 12, 15, 0, 0, TAU)
    context.fill()
    context.fillStyle = ['#e9bd94', '#8a5836', '#c98f62'][index % 3]
    context.beginPath()
    context.arc(seat, -92 + bob, 8.5, 0, TAU)
    context.fill()
    context.fillStyle = index === 5 ? '#1c2b45' : ['#2a1a14', '#51331f', '#d8d2cc'][index % 3]
    context.beginPath()
    context.arc(seat - 1, -94 + bob, 9, Math.PI * 0.95, TAU)
    context.fill()
  })
  body(context, 0, -95)
  // Aceno para fora da janela
  const wave = Math.sin(time * 6) * 0.35
  context.strokeStyle = '#c98f62'
  context.lineWidth = 6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(40, -74)
  context.lineTo(54, -88)
  context.lineTo(54 + Math.sin(wave) * 20, -108)
  context.stroke()
  drawGlow(context, 131, -44, 34, '#fff0b0', 0.95, false)
  // Tim-tim da campainha durante a parada
  const ring = clamp(1 - Math.abs(progress - 0.52) / 0.09)
  if (ring > 0) {
    context.strokeStyle = `rgba(122,62,34,${ring * 0.8})`
    context.lineWidth = 3.5
    ;[14, 24, 34].forEach((radius, index) => {
      context.beginPath()
      context.arc(122, -146, radius + Math.sin(time * 9 - index) * 2, -1.25, -0.2)
      context.stroke()
    })
    context.fillStyle = '#e0a020'
    context.beginPath()
    context.arc(122 + Math.sin(time * 18) * 2 * ring, -142, 8, Math.PI, TAU)
    context.fill()
  }
  context.restore()
}

function drawBoat(context: Context, { width, height }: LivingSceneViewport, boat: { x: number; y: number; speed: number; size: number; sail: string; cross: boolean }, time: number, index: number, scale: number) {
  const x = (wrap(boat.x + time * boat.speed + 0.15, 1.3) - 0.15) * width
  const y = boat.y * height + Math.sin(time * 1.1 + index * 2) * 3 * scale
  const size = boat.size * scale
  const facing = Math.sign(boat.speed)
  const puff = 1 + Math.sin(time * 1.3 + index) * 0.14
  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(20,60,90,0.28)'
  context.beginPath()
  context.ellipse(0, 7 * size, 78 * size, 8 * size, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.7)'
  context.lineWidth = 2 * size
  context.beginPath()
  context.moveTo(-facing * 62 * size, 7 * size)
  context.quadraticCurveTo(-facing * 100 * size, 6 * size, -facing * (130 + Math.sin(time * 2) * 10) * size, 11 * size)
  context.stroke()
  context.scale(facing * size, size)
  context.rotate(Math.sin(time * 0.9 + index * 1.7) * 0.045)
  context.fillStyle = '#6b4128'
  context.fillRect(-3, -132, 5, 132)
  context.fillStyle = boat.sail
  context.beginPath()
  context.moveTo(-36, -126)
  context.lineTo(38, -118)
  context.quadraticCurveTo(38 + 30 * puff, -70, 44, -24)
  context.quadraticCurveTo(4, -14, -32, -26)
  context.quadraticCurveTo(-36 + 24 * puff, -72, -36, -126)
  context.fill()
  context.fillStyle = 'rgba(150,80,60,0.14)'
  context.beginPath()
  context.moveTo(-36, -126)
  context.quadraticCurveTo(-36 + 24 * puff, -72, -32, -26)
  context.lineTo(-8, -20)
  context.quadraticCurveTo(-4 + 18 * puff, -72, -12, -123)
  context.fill()
  if (boat.cross) {
    context.fillStyle = '#d1352b'
    context.translate(12 + 10 * puff, -72)
    for (let arm = 0; arm < 4; arm += 1) {
      context.rotate(Math.PI / 2)
      context.beginPath()
      context.moveTo(-3, 0)
      context.lineTo(-9, -23)
      context.lineTo(9, -23)
      context.lineTo(3, 0)
      context.fill()
    }
    context.translate(-12 - 10 * puff, 72)
  }
  context.fillStyle = '#7a3e22'
  context.beginPath()
  context.moveTo(-74, -24)
  context.quadraticCurveTo(-46, -6, 0, -7)
  context.quadraticCurveTo(50, -7, 82, -32)
  context.quadraticCurveTo(66, 8, 34, 11)
  context.lineTo(-44, 11)
  context.quadraticCurveTo(-64, 6, -74, -24)
  context.fill()
  context.strokeStyle = YELLOW
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-70, -16)
  context.quadraticCurveTo(-44, 1, 0, 0)
  context.quadraticCurveTo(46, 0, 76, -22)
  context.stroke()
  context.restore()
}

/* ── Gente e bichos ───────────────────────────────────────────────────────── */

/** Guitarrista e fadista de xale na calçada. */
function drawFado(context: Context, x: number, y: number, size: number, time: number, joy: number) {
  const sway = Math.sin(time * 1.5)
  context.fillStyle = 'rgba(50,30,50,0.25)'
  context.beginPath()
  context.ellipse(x + size * 0.2, y + 2, size * 0.55, size * 0.05, 0, 0, TAU)
  context.fill()

  const strum = Math.sin(time * (7 + joy * 3)) * 0.06
  const player: Pose = { ...POSES.stand, lean: 0.03 + sway * 0.03, armL: reachArm(size, size * 0.12, size * (0.17 + strum)), armR: reachArm(size, size * 0.25, size * (0.03 + Math.sin(time * 1.9) * 0.02)), legR: [-0.12, 0], legL: [0.12, 0] }
  context.save()
  context.translate(x, y)
  const body = figureAnchors(size, player)
  drawFigure(context, 0, 0, size, { ...player, armL: [0.3, 0] }, { skin: '#d9a47c', shirt: '#2a2f3d', shorts: '#2a2f3d', socks: '#2a2f3d', sleeve: 'long' })
  context.save()
  context.translate(body.chest[0] + size * 0.09, body.chest[1] + size * 0.08)
  context.rotate(-0.42)
  context.fillStyle = '#5b3018'
  context.fillRect(0, -size * 0.017, size * 0.34, size * 0.034)
  context.beginPath()
  context.arc(size * 0.36, 0, size * 0.035, 0, TAU)
  context.fill()
  context.fillStyle = '#d98b3a'
  context.beginPath()
  context.moveTo(size * 0.13, 0)
  context.bezierCurveTo(size * 0.06, -size * 0.13, -size * 0.13, -size * 0.13, -size * 0.13, 0)
  context.bezierCurveTo(-size * 0.13, size * 0.13, size * 0.06, size * 0.13, size * 0.13, 0)
  context.fill()
  context.fillStyle = '#3d1f10'
  context.beginPath()
  context.arc(0, 0, size * 0.032, 0, TAU)
  context.fill()
  context.restore()
  drawArm(context, size, player, '#2a2f3d', '#d9a47c')
  context.restore()

  const lift = 0.5 + Math.sin(time * 0.8) * 0.5
  const singer: Pose = { ...POSES.stand, lean: -0.05 - lift * 0.08, armL: [0.9 + lift * 0.8 + joy * 0.6, 0.3], armR: [-0.5 - lift * 0.5, -0.2] }
  context.save()
  context.translate(x + size * 0.52, y)
  context.scale(-1, 1)
  const lady = figureAnchors(size, singer)
  drawFigure(context, 0, 0, size * 0.97, singer, { skin: '#e2b18c', hair: '#20120f', shirt: '#191922', shorts: '#191922', sleeve: 'long' })
  context.fillStyle = '#191922'
  context.beginPath()
  context.moveTo(-size * 0.07, lady.hip[1] - size * 0.05)
  context.lineTo(size * 0.07, lady.hip[1] - size * 0.05)
  context.quadraticCurveTo(size * 0.12, -size * 0.2, size * (0.18 + sway * 0.02), -size * 0.02)
  context.lineTo(-size * (0.18 - sway * 0.02), -size * 0.02)
  context.quadraticCurveTo(-size * 0.12, -size * 0.2, -size * 0.07, lady.hip[1] - size * 0.05)
  context.fill()
  // Xale vermelho com franja
  context.fillStyle = '#c4263a'
  context.beginPath()
  context.moveTo(lady.chest[0] - size * 0.09, lady.chest[1] - size * 0.09)
  context.quadraticCurveTo(lady.chest[0], lady.chest[1] - size * 0.14, lady.chest[0] + size * 0.09, lady.chest[1] - size * 0.09)
  context.lineTo(size * 0.1, lady.chest[1] + size * 0.04)
  context.lineTo(-size * (0.04 - sway * 0.03), lady.hip[1] + size * 0.13)
  context.lineTo(-size * 0.13, lady.chest[1] + size * 0.06)
  context.fill()
  context.fillStyle = '#20120f'
  context.beginPath()
  context.arc(lady.head[0] - size * 0.06, lady.head[1] - size * 0.01, size * 0.035, 0, TAU)
  context.fill()
  context.fillStyle = '#ff4d5e'
  context.beginPath()
  context.arc(lady.head[0] - size * 0.035, lady.head[1] - size * 0.045, size * 0.022, 0, TAU)
  context.fill()
  context.restore()
}

/** Braço da frente redesenhado por cima do instrumento. */
function drawArm(context: Context, size: number, pose: Pose, sleeve: string, skin: string) {
  const { chest, handL } = figureAnchors(size, pose)
  const shoulderX = chest[0] * (0.3 / 0.19)
  const shoulderY = -size * 0.77
  const elbowX = shoulderX + Math.sin(pose.armL[0]) * size * 0.15
  const elbowY = shoulderY + Math.cos(pose.armL[0]) * size * 0.15
  context.strokeStyle = shade(sleeve, 0.08)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = size * 0.06
  context.beginPath()
  context.moveTo(shoulderX, shoulderY)
  context.lineTo(elbowX, elbowY)
  context.lineTo(handL[0], handL[1])
  context.stroke()
  context.fillStyle = skin
  context.beginPath()
  context.arc(handL[0], handL[1], size * 0.032, 0, TAU)
  context.fill()
}

/** Plateia do fado, batendo palmas. */
function drawPassers(context: Context, viewport: LivingSceneViewport, time: number, joy: number, scale: number) {
  const looks = [
    { u: 0.7, skin: '#8a5836', shirt: '#2f7d4f', shorts: '#2d3142' },
    { u: 0.775, skin: '#e9bd94', shirt: '#ffb703', shorts: '#34567a' },
    { u: 0.85, skin: '#c98f62', shirt: '#e5383b', shorts: '#4a3b52' },
  ]
  looks.slice(0, viewport.width > viewport.height ? 3 : 1).forEach((look, index) => {
    const clap = Math.abs(Math.sin(time * 4 + index * 0.5)) * 0.32
    const hop = Math.abs(Math.sin(time * 5 + index)) * joy * 22 * scale
    const up = joy * 1.3
    const pose: Pose = { ...POSES.stand, lean: Math.sin(time * 1.5 + index) * 0.05, armL: [0.75 + clap + up, 0.95], armR: [1.05 - clap + up, 0.8] }
    drawFigure(context, look.u * viewport.width, streetY(viewport, look.u) + 62 * scale - hop, 165 * scale, pose, look, -1)
  })
}

function drawGull(context: Context, x: number, y: number, size: number, time: number, facing: number, effort: number) {
  // Bate as asas em rajadas e plana entre elas
  const drive = clamp(0.35 + Math.sin(time * 0.7) * 0.9 + (effort - 1) * 0.6)
  const flap = Math.sin(time * 6.5) * drive * 0.75 + 0.22
  context.save()
  context.translate(x, y - flap * 4 * size)
  context.scale(facing * size, size)
  context.rotate(-0.06)
  const wing = (tone: string, lift: number, lean: number) => {
    context.fillStyle = tone
    context.beginPath()
    context.moveTo(-9, -2)
    context.quadraticCurveTo(-6 + lean, -26 * lift - 4, -26 + lean, -52 * lift)
    context.quadraticCurveTo(8 + lean, -30 * lift - 2, 11, -2)
    context.fill()
    context.fillStyle = '#30323c'
    context.beginPath()
    context.moveTo(-26 + lean, -52 * lift)
    context.quadraticCurveTo(-14 + lean, -40 * lift, -9 + lean, -38 * lift)
    context.lineTo(-13 + lean, -33 * lift)
    context.fill()
  }
  wing('#c3cbd6', flap * 0.9 + 0.1, 12)
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.moveTo(-30, 0)
  context.quadraticCurveTo(-6, -10, 14, -6)
  context.quadraticCurveTo(24, -9, 26, -1)
  context.quadraticCurveTo(12, 10, -12, 6)
  context.lineTo(-31, 5)
  context.fill()
  context.fillStyle = '#ffab2e'
  context.beginPath()
  context.moveTo(25, -4)
  context.lineTo(36, 1)
  context.lineTo(25, 1)
  context.fill()
  context.fillStyle = '#1b1c22'
  context.beginPath()
  context.arc(20, -4, 1.4, 0, TAU)
  context.fill()
  wing('#e3e9f0', flap, 0)
  context.restore()
}

/* ── Varal, sardinhas e respingos ─────────────────────────────────────────── */

function paintSardine(context: Context) {
  context.fillStyle = '#3f6c8f'
  context.beginPath()
  context.moveTo(-26, 0)
  context.lineTo(-42, -11)
  context.lineTo(-38, 0)
  context.lineTo(-42, 11)
  context.fill()
  context.beginPath()
  context.moveTo(-4, -8)
  context.lineTo(6, -16)
  context.lineTo(12, -8)
  context.fill()
  const skin = context.createLinearGradient(0, -11, 0, 11)
  skin.addColorStop(0, '#2f5d86')
  skin.addColorStop(0.42, '#8fc1d8')
  skin.addColorStop(0.6, '#f4fbff')
  skin.addColorStop(1, '#b9d3de')
  context.fillStyle = skin
  context.beginPath()
  context.moveTo(-30, 0)
  context.quadraticCurveTo(0, -17, 38, -1)
  context.quadraticCurveTo(0, 17, -30, 0)
  context.fill()
  context.strokeStyle = '#2f5d86'
  context.lineWidth = 1.4
  for (let mark = 0; mark < 4; mark += 1) {
    context.beginPath()
    context.arc(-14 + mark * 9, 0, 5, -0.9, 0.9)
    context.stroke()
  }
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(28, -2, 3.6, 0, TAU)
  context.fill()
  context.fillStyle = '#14202b'
  context.beginPath()
  context.arc(28.6, -2, 1.9, 0, TAU)
  context.fill()
}

function drawGarland(context: Context, viewport: LivingSceneViewport, sardine: ReturnType<typeof createSprite>, time: number, breeze: number, scale: number) {
  const { width, height } = viewport
  const spans = width > height ? 3 : 2
  const count = 8
  const colors = [RED, YELLOW, '#2a9d5c', '#2f7fc1']
  for (let span = 0; span < spans; span += 1) {
    const from = (span / spans) * width
    const to = ((span + 1) / spans) * width
    const sag = (62 + Math.sin(time * 0.9 + span) * 6 * breeze) * scale
    const top = height * 0.045
    context.strokeStyle = '#7b5a45'
    context.lineWidth = 2 * scale
    context.beginPath()
    context.moveTo(from, top)
    context.quadraticCurveTo((from + to) / 2, top + sag * 2, to, top)
    context.stroke()
    for (let index = 0; index < count; index += 1) {
      const t = (index + 0.5) / count
      const x = lerp(from, to, t)
      const y = top + sag * 4 * t * (1 - t)
      const swing = Math.sin(time * 1.9 + index * 0.9 + span * 2) * 0.17 * breeze
      if (index % 2) {
        sardine(context, x - Math.sin(swing) * 30 * scale, y + 34 * scale, 0.82 * scale, -Math.PI / 2 + swing)
        continue
      }
      context.save()
      context.translate(x, y)
      context.rotate(swing)
      context.scale(scale, scale)
      context.fillStyle = colors[(index / 2 + span) % 4]
      context.beginPath()
      context.moveTo(-17, 0)
      context.lineTo(17, 0)
      context.lineTo(17, 42)
      context.lineTo(0, 31)
      context.lineTo(-17, 42)
      context.fill()
      context.restore()
    }
  }
}

function drawLaundry(context: Context, fromX: number, fromY: number, toX: number, toY: number, sag: number, time: number, breeze: number, scale: number, seed: number) {
  const count = Math.max(4, Math.round((toX - fromX) / (92 * scale)))
  const bounce = Math.sin(time * 1.2 + seed) * 3 * scale
  context.strokeStyle = '#6d5a52'
  context.lineWidth = 1.8 * scale
  context.beginPath()
  context.moveTo(fromX, fromY)
  context.quadraticCurveTo((fromX + toX) / 2, (fromY + toY) / 2 + sag * 2 + bounce * 2, toX, toY)
  context.stroke()
  const colors = ['#ffffff', '#e5383b', '#ffd166', '#6fb7e0', '#ffffff', '#ff9aa2', '#2a9d8f']
  for (let index = 0; index < count; index += 1) {
    const t = (index + 0.5) / count
    const x = lerp(fromX, toX, t)
    const y = lerp(fromY, toY, t) + (sag + bounce) * 4 * t * (1 - t)
    const swing = (Math.sin(time * 2.1 - index * 0.75) * 0.13 + 0.05) * breeze
    drawGarment(context, x, y, scale, swing, (index + seed) % 4, colors[(index * 2 + seed) % colors.length])
  }
}

function drawGarment(context: Context, x: number, y: number, scale: number, swing: number, kind: number, color: string) {
  const flow = swing * 46
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.fillStyle = color
  context.beginPath()
  if (kind === 0) {
    context.moveTo(-14, 0)
    context.quadraticCurveTo(0, 9, 14, 0)
    context.lineTo(35 + flow * 0.3, 20)
    context.lineTo(24 + flow * 0.3, 32)
    context.lineTo(17 + flow * 0.25, 24)
    context.quadraticCurveTo(18 + flow * 0.5, 50, 19 + flow, 72)
    context.quadraticCurveTo(flow, 78, -17 + flow, 71)
    context.quadraticCurveTo(-19 + flow * 0.5, 48, -17 + flow * 0.25, 24)
    context.lineTo(-24 + flow * 0.3, 32)
    context.lineTo(-35 + flow * 0.3, 20)
  } else if (kind === 1) {
    context.moveTo(-36, 0)
    context.lineTo(36, 0)
    context.quadraticCurveTo(36 + flow * 0.4, 44, 34 + flow, 86)
    context.quadraticCurveTo(flow * 1.4, 78, -36 + flow * 0.9, 88)
    context.quadraticCurveTo(-36 + flow * 0.4, 40, -36, 0)
  } else if (kind === 2) {
    context.moveTo(-18, 0)
    context.lineTo(18, 0)
    context.quadraticCurveTo(20 + flow * 0.5, 40, 20 + flow, 82)
    context.lineTo(5 + flow, 83)
    context.lineTo(flow * 0.3, 24)
    context.lineTo(-6 + flow * 0.8, 82)
    context.lineTo(-21 + flow * 0.8, 80)
    context.quadraticCurveTo(-20 + flow * 0.4, 40, -18, 0)
  } else {
    ;[-24, 8].forEach((left, index) => {
      const drift = flow * (0.8 + index * 0.4)
      context.moveTo(left, 0)
      context.lineTo(left + 14, 0)
      context.lineTo(left + 14 + drift, 34)
      context.quadraticCurveTo(left + 32 + drift, 38, left + 28 + drift, 47)
      context.lineTo(left + 2 + drift, 46)
      context.closePath()
    })
  }
  context.fill()
  context.fillStyle = `rgba(70,60,110,${0.08 + Math.abs(swing) * 0.3})`
  context.fillRect(-12 + flow * 0.4, 16, 5, 34)
  if (kind === 1) {
    context.fillStyle = 'rgba(31,95,168,0.55)'
    context.fillRect(-33 + flow * 0.75, 68, 66, 5)
  }
  context.fillStyle = '#b98a55'
  ;[-12, 10].forEach((pin) => context.fillRect(pin, -5, 3.4, 10))
  context.restore()
}

function drawSplash(context: Context, x: number, y: number, progress: number, scale: number) {
  context.fillStyle = `rgba(255,255,255,${0.85 * (1 - progress)})`
  for (let drop = 0; drop < 7; drop += 1) {
    const angle = (drop / 6 - 0.5) * 1.9
    const reach = (18 + (drop % 3) * 9) * scale
    context.beginPath()
    context.arc(x + Math.sin(angle) * reach * progress * 1.6, y - Math.cos(angle) * reach * Math.sin(progress * Math.PI) * 1.8, 3.6 * scale, 0, TAU)
    context.fill()
  }
}
