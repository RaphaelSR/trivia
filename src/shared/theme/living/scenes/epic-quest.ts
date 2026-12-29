import { createClouds, createFalling, createLayer, createSprite, drawGlow, fillGradient, ridgePath, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { bendJoint, createMist, createSparks, drawFire, drawWing, paintShape, reach, sceneScale, stepFoot, traceTaper, type Point } from './adventure-kit'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const SUN = '#ffc873'
const RIM = '#ffb663'
const LAVA = '#ff5a24'
const EMBER = '#ff9a3c'

/** Fogueiras de aviso, da mais próxima à mais distante: posição na tela e tamanho. */
const BEACONS: ReadonlyArray<readonly [number, number, number]> = [
  [0.045, 0.43, 1.25], [0.315, 0.45, 0.95], [0.405, 0.375, 0.8], [0.532, 0.262, 1], [0.598, 0.45, 0.7], [0.722, 0.4, 0.8], [0.965, 0.35, 1.2],
]
const VOLCANO = { x: 0.835, top: 0.27, base: 0.7 }
const FLOWS: ReadonlyArray<ReadonlyArray<Point>> = [
  [[-0.01, 0], [-0.03, 0.2], [-0.012, 0.42], [-0.05, 0.7], [-0.04, 1]],
  [[0.012, 0], [0.018, 0.25], [0.05, 0.45], [0.045, 0.72], [0.09, 1]],
  [[0, 0.02], [0.004, 0.3], [-0.008, 0.55], [0.012, 0.8]],
]

type Traveller = {
  tall: number
  girth: number
  cloak: string
  tunic: string
  skin: string
  hair: string
  gear: 'staff' | 'sword' | 'axe' | 'bow' | 'pack' | 'lantern'
  hood?: boolean
  beard?: boolean
  longHair?: boolean
}
const PONY = 'pony'
const COMPANY: ReadonlyArray<Traveller | typeof PONY> = [
  { tall: 168, girth: 1, cloak: '#4a5560', tunic: '#38404a', skin: '#c99a78', hair: '#cfc8bc', gear: 'staff', hood: true, beard: true },
  { tall: 98, girth: 1.3, cloak: '#5f7038', tunic: '#8a5a2c', skin: '#d9a47c', hair: '#5a3018', gear: 'lantern' },
  { tall: 164, girth: 1.02, cloak: '#2f4a3c', tunic: '#5a3a28', skin: '#a8704a', hair: '#1c120e', gear: 'sword', longHair: true },
  { tall: 94, girth: 1.32, cloak: '#8a3f34', tunic: '#6a5a34', skin: '#8a5636', hair: '#20130e', gear: 'pack' },
  { tall: 116, girth: 1.75, cloak: '#5a2c22', tunic: '#6b6258', skin: '#d9a47c', hair: '#a8481c', gear: 'axe', beard: true },
  { tall: 158, girth: 0.9, cloak: '#3f6058', tunic: '#7a7048', skin: '#e0b48e', hair: '#d8b468', gear: 'bow', longHair: true },
  PONY,
  { tall: 100, girth: 1.28, cloak: '#4f4a78', tunic: '#7a4a34', skin: '#c98f62', hair: '#7a4a20', gear: 'pack' },
]

/** Uma companhia de viajantes na crista da montanha, com fogueiras de aviso acendendo ao longe. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent, viewport: initial }) {
    const sky = createLayer(paintSky, 30)
    const lands = createLayer(paintLands, 40)
    const valley = createLayer(paintValley, 40)
    const clouds = createClouds(random, '#a85a48', 6, 'rgba(60,20,34,0.4)')
    const haze = createMist(random, '#e08a58', 7)
    const lowHaze = createMist(random, '#c46a4a', 6)
    const sparks = createSparks(random, 260)
    const embers = createFalling({
      random, count: 70, speed: [0.02, 0.06], sway: 0.03, wind: -0.02, size: [0.5, 1.5],
      draw(context, index) {
        context.fillStyle = index % 3 ? 'rgba(255,150,70,0.75)' : 'rgba(210,190,180,0.4)'
        context.fillRect(-1.6, -1.6, 3.2, 3.2)
      },
    })
    const torches = Array.from({ length: 170 }, (_, index) => ({ x: random(), row: index % 7, wobble: random() * TAU }))
    const plume = Array.from({ length: 22 }, (_, index) => ({ lag: index / 22, drift: random() - 0.5, size: 0.7 + random() * 0.6 }))
    const props = [paintColumn, paintBoulder, paintTree, paintGrass].map((paint) => createSprite(170, 200, paint))
    const eagles = [
      { lag: 0, period: 26, y: 0.17, size: 158, direction: 1 },
      { lag: 0.45, period: 34, y: 0.3, size: 104, direction: -1 },
      { lag: 0.62, period: 26, y: 0.1, size: 118, direction: 1 },
    ]
    const lit: number[] = BEACONS.map((_, index) => (index < 3 ? 1 : 0))

    let view = initial
    let time = 0
    let party = 0
    let fear = 0
    let chain = 3
    let hold = 0
    let nextSpew = 2
    let dragonAt = -9
    let nextDragon = 13
    let nextSound = 4

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta / 4)
        fear = Math.max(0, fear - delta / 2.6)
        nextSound -= delta
        const unit = sceneScale(view)

        // A chama passa de pico em pico; com tudo aceso, descansa e recomeça.
        chain += delta * (party > 0 ? 6.5 : 0.62)
        if (chain > BEACONS.length + 0.5) {
          hold += delta
          chain = BEACONS.length + 0.5
          if (hold > 7 && party === 0) {
            chain = 0
            hold = 0
          }
        }
        lit.forEach((amount, index) => {
          const target = chain > index + 0.5 ? 1 : 0
          if (target && amount < 0.02) {
            const [x, y, size] = BEACONS[index]
            sparks.emit(x * view.width, y * view.height, { count: party > 0 ? 26 : 12, speed: 150 * unit * size, color: [EMBER, '#ffe08a'], ttl: 1.4, size: 2.6 * unit * size, gravity: -30, angle: -Math.PI / 2, spread: 2 })
            if (nextSound <= 0) {
              emitAudioEvent?.({ cue: 'fire-gust', x, intensity: 0.35 })
              nextSound = 7
            }
          }
          lit[index] = target ? Math.min(1, Math.max(0.03, amount) + delta * 1.4) : Math.max(0, amount - delta * 0.35)
        })

        nextSpew -= delta
        if (nextSpew <= 0) {
          sparks.emit(VOLCANO.x * view.width, VOLCANO.top * view.height, { count: 22, speed: 330 * unit, color: [LAVA, EMBER, '#ffd37a'], ttl: 2.2, size: 3.4 * unit, gravity: 210 * unit, angle: -Math.PI / 2, spread: 0.9 })
          nextSpew = party > 0 ? 1.1 : 4 + random() * 4
        }
        nextDragon -= delta
        if (nextDragon <= 0) {
          dragonAt = time
          nextDragon = 24 + random() * 6
        }
        embers.update(delta)
        sparks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') embers.gust()
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 2.4
          chain = Math.min(chain, 0)
          hold = 0
          lit.fill(0)
          fear = 0
          embers.gust()
        }
        if (moment === 'wrong') {
          fear = 1
          if (time - dragonAt > 7) dragonAt = time - 1.4
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const unit = sceneScale(viewport)
        const sway = Math.sin(time * 0.11)
        const wide = width > height

        sky.draw(context, viewport, sway * 3)
        drawRays(context, width * 0.4, height * 0.43, Math.max(width, height) * 0.8, time)
        clouds.draw(context, viewport, time * 1.4, height * 0.04, height * 0.3, 0.6, unit * 1.3)
        drawPlume(context, viewport, plume, time, unit)
        const flight = (time - dragonAt) / 7.5
        if (flight > 0 && flight < 1) {
          const x = lerp(width + 420 * unit, -420 * unit, flight)
          drawDragon(context, x, height * (0.2 + Math.sin(flight * Math.PI) * 0.09), 330 * unit, time * 3.2)
        }
        lands.draw(context, viewport, sway * 7)
        drawLava(context, viewport, time, sway * 7, unit)
        haze(context, viewport, time, height * 0.5, height * 0.66, 0.75)
        BEACONS.forEach(([x, y, size], index) => {
          if (lit[index] <= 0) return
          const power = smoothstep(lit[index])
          const flicker = 1 + Math.sin(time * 8 + index * 2) * 0.05
          const fire = size * unit * power * (17 + party * 6)
          const px = x * width + sway * 7
          drawGlow(context, px, y * height - fire * 0.5, fire * 7.5 * flicker, EMBER, 0.75)
          drawGlow(context, px, y * height - fire, fire * 2.6, '#ffe6a8', 0.8)
          drawFire(context, px, y * height, fire, time * 7 + index)
          if (party > 0) {
            const beam = clamp(party * 1.4) * power
            drawGlowColumn(context, px, y * height, fire * 1.1, height * 0.34 * power, beam * 0.26)
          }
        })
        valley.draw(context, viewport, sway * 12)
        drawTorches(context, viewport, torches, time, unit)
        lowHaze(context, viewport, time * 1.3 + 20, height * 0.68, height * 0.8, 0.8)

        if (flight > 0 && flight < 1) {
          context.save()
          context.translate(lerp(width * 1.3, -width * 0.3, clamp(flight * 1.05)), height * 0.76)
          context.scale(1, 0.13)
          drawGlow(context, 0, 0, 420 * unit, '#1a0810', 0.6, false)
          context.restore()
        }
        eagles.forEach((eagle, index) => {
          const progress = wrap(time / eagle.period + eagle.lag)
          const run = progress / 0.62
          if (run > 1) return
          const u = eagle.direction > 0 ? run : 1 - run
          const x = lerp(-190 * unit, width + 190 * unit, u)
          const y = height * (eagle.y + Math.sin(run * Math.PI * 2) * 0.05) - party * 20 * unit
          // Bate as asas em séries e plana no intervalo.
          const effort = smoothstep(clamp(Math.sin(time * 0.75 + index * 2) * 2 + 0.6 + party))
          drawEagle(context, x, y, eagle.size * unit, eagle.direction, time * 4.6 + index, 0.12 + effort * 0.75, -Math.cos(run * TAU) * 0.12)
        })

        // Primeiro plano: a crista corre e a companhia caminha sem escorregar.
        const pace = 44 * unit
        const travel = time * pace
        const line = height * (wide ? 0.825 : 0.8)
        const crest = (x: number) => line + crestAt((x + travel) / unit) * unit
        const tile = 230 * unit
        const first = Math.floor(travel / tile) - 1
        for (let index = first; index <= first + Math.ceil(width / tile) + 2; index += 1) {
          const seed = Math.abs(Math.sin(index * 78.23) * 43758.5) % 1
          const x = index * tile + seed * 90 * unit - travel
          const kind = Math.floor(seed * 40) % 4
          props[kind](context, x, crest(x) + (kind === 3 ? -4 : 6) * unit - 70 * unit, unit * (0.8 + seed * 0.4), 0, 1, seed > 0.5 ? 1 : -1)
        }
        drawCrest(context, viewport, crest, travel, unit)

        const spacing = (wide ? 104 : 92) * unit
        const people = wide ? COMPANY.length : 5
        const lead = width * 0.5 + ((people - 1) / 2) * spacing
        const cheer = clamp(party * 1.6)
        const crouch = smoothstep(Math.min(1, fear * 1.8))
        for (let index = people - 1; index >= 0; index -= 1) {
          const member = COMPANY[index]
          const x = lead - index * spacing
          const y = crest(x) + 3 * unit
          if (member === PONY) drawPony(context, x, y, 118 * unit, travel, time)
          else drawTraveller(context, x, y, member, unit, travel, time + index * 1.3, cheer, crouch)
        }
        sparks.draw(context)
        drawGrassFront(context, viewport, travel * 1.7, time, unit)
        embers.draw(context, viewport)
      },
    }
  },
}

/* ── Paisagem ─────────────────────────────────────────────────────────────── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height, [
    [0, '#1d1226'], [0.16, '#4a2034'], [0.32, '#a34632'], [0.46, '#ee9148'], [0.58, '#ffcf82'], [0.7, '#c4684a'], [1, '#3a2226'],
  ])
  const x = width * 0.4
  const y = height * 0.43
  drawGlow(context, x, y, Math.max(width, height) * 0.42, '#ff9a4a', 0.55)
  drawGlow(context, x, y, height * 0.24, SUN, 0.9)
  context.fillStyle = '#fff0c8'
  context.beginPath()
  context.arc(x, y, height * 0.062, 0, TAU)
  context.fill()
  for (let index = 0; index < 16; index += 1) {
    const seed = Math.abs(Math.sin(index * 12.7) * 97) % 1
    const top = height * (0.1 + (index / 16) * 0.36)
    const long = width * (0.22 + seed * 0.34)
    const left = ((seed * 7.3) % 1) * width * 1.2 - width * 0.2
    context.fillStyle = index % 2 ? 'rgba(255,180,110,0.2)' : 'rgba(80,24,40,0.24)'
    context.beginPath()
    context.moveTo(left, top)
    context.quadraticCurveTo(left + long * 0.4, top - 13, left + long, top - 2)
    context.quadraticCurveTo(left + long * 0.5, top + 9, left, top)
    context.fill()
  }
}

function drawRays(context: Context, x: number, y: number, radius: number, time: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, 'rgba(255,214,140,0.3)')
  gradient.addColorStop(1, 'rgba(255,170,90,0)')
  context.fillStyle = gradient
  context.beginPath()
  for (let ray = 0; ray < 13; ray += 1) {
    const angle = Math.PI + (ray / 12) * Math.PI + Math.sin(time * 0.15 + ray * 2.1) * 0.05
    const half = 0.035 + Math.sin(time * 0.3 + ray) * 0.015
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle - half) * radius, y + Math.sin(angle - half) * radius)
    context.lineTo(x + Math.cos(angle + half) * radius, y + Math.sin(angle + half) * radius)
  }
  context.fill()
}

/** Pico rochoso com a face do sol acesa. */
function paintPeak(context: Context, x: number, top: number, half: number, base: number, dark: string, light: string, flat = 0) {
  const step = (base - top) / 6
  const edge = (side: number) => Array.from({ length: 7 }, (_, index): Point => {
    const jag = index % 6 === 0 ? 0 : Math.sin(index * 4.7 + x * 0.05 + side) * half * 0.07
    return [x + side * (flat + (half - flat) * (index / 6) ** 0.86) + jag, top + step * index]
  })
  const left = edge(-1)
  const right = edge(1)
  fillGradientPath(context, [...left, ...right.slice().reverse()], top, base, dark, shade(dark, 0.12))
  // A luz vem do sol, no meio da tela.
  const near = x > context.canvas.width * 0.2 ? left : right
  const spine = near.map(([, y], index): Point => [x + Math.sin(index * 2.6 + x) * half * 0.11, y])
  const face = context.createLinearGradient(0, top, 0, base)
  face.addColorStop(0, withAlpha(light, 0.85))
  face.addColorStop(1, withAlpha(light, 0))
  context.fillStyle = face
  context.beginPath()
  near.forEach(([px, py]) => context.lineTo(px, py))
  spine.slice().reverse().forEach(([px, py]) => context.lineTo(px, py))
  context.fill()
}

function fillGradientPath(context: Context, points: ReadonlyArray<Point>, top: number, base: number, from: string, to: string) {
  const gradient = context.createLinearGradient(0, top, 0, base)
  gradient.addColorStop(0, from)
  gradient.addColorStop(1, to)
  context.fillStyle = gradient
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.closePath()
  context.fill()
}

function paintLands(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const slim = Math.min(1, width / height / 1.3)
  ;[[0.7, 0.3, 1.9, '#b9614a'], [0.71, 0.22, 5.2, '#96483f']].forEach(([base, tall, seed, color]) => {
    ridgePath(context, width + 40, height * Number(base), height * Number(tall), Number(seed), 1.8, -40)
    context.fillStyle = String(color)
    context.fill()
  })
  // Vulcão
  const peak = height * VOLCANO.top
  paintPeak(context, width * VOLCANO.x, peak, height * 0.36 * Math.max(0.7, slim), height * 0.74, '#4a2230', '#b8503a', height * 0.03)
  drawGlow(context, width * VOLCANO.x, peak, height * 0.24, LAVA, 0.8)
  context.fillStyle = '#ffca6a'
  context.beginPath()
  context.ellipse(width * VOLCANO.x, peak + 2, height * 0.03, height * 0.007, 0, 0, TAU)
  context.fill()

  BEACONS.forEach(([x, y, size], index) => {
    if (index === 3) return
    const tone = ['#63303a', '#7a3d3e', '#8f4c44', '#8f4c44', '#94504a', '#7d4040', '#5a2c36'][index]
    paintPeak(context, x * width, y * height + 3, height * (0.13 + size * 0.09), height * 0.76, tone, '#ff9f5c', 6 * size)
    context.fillStyle = shade(tone, -0.45)
    context.fillRect(x * width - 7 * size, y * height, 14 * size, 5 * size)
    context.fillRect(x * width - 9 * size, y * height - 2, 18 * size, 3)
  })
  paintCity(context, width * 0.185, height * 0.71, Math.min(height * 0.3, width * 0.46))
  paintGuardian(context, width * 0.532, height * 0.74, height * 0.47, false)
  if (slim === 1) paintGuardian(context, width * 0.662, height * 0.75, height * 0.42, true)
}

/** Cidade branca em terraços na encosta, com cúpulas e uma cachoeira. */
function paintCity(context: Context, x: number, base: number, size: number) {
  paintPeak(context, x + size * 0.12, base - size * 1.12, size * 0.72, base, '#7a3f40', '#f0a066')
  for (let tier = 0; tier < 5; tier += 1) {
    const wide = size * (0.96 - tier * 0.16)
    const bottom = base - tier * size * 0.165
    const tall = size * 0.13
    const wall = context.createLinearGradient(x - wide / 2, 0, x + wide / 2, 0)
    wall.addColorStop(0, '#a87468')
    wall.addColorStop(0.55, '#f2d6b4')
    wall.addColorStop(1, '#fff0d0')
    // Casas atrás da muralha
    for (let house = 0; house < 7 - tier; house += 1) {
      const seed = Math.abs(Math.sin(house * 7.1 + tier * 3.3))
      const left = x - wide * 0.42 + (house / Math.max(1, 6 - tier)) * wide * 0.8
      const top = bottom - tall - size * (0.05 + seed * 0.08)
      const span = size * (0.05 + seed * 0.03)
      context.fillStyle = seed > 0.5 ? '#ecc9a4' : '#c99a80'
      context.fillRect(left - span / 2, top, span, bottom - tall - top + 2)
      context.fillStyle = seed > 0.6 ? '#4f8a86' : '#b8643f'
      context.beginPath()
      if (seed > 0.6) context.arc(left, top, span * 0.5, Math.PI, TAU)
      else {
        context.moveTo(left - span * 0.6, top)
        context.lineTo(left, top - span * 0.8)
        context.lineTo(left + span * 0.6, top)
      }
      context.fill()
      context.fillStyle = '#ffe9a0'
      context.fillRect(left - span * 0.12, top + span * 0.4, span * 0.22, span * 0.36)
    }
    context.fillStyle = wall
    context.beginPath()
    context.moveTo(x - wide / 2, bottom - tall)
    context.quadraticCurveTo(x, bottom - tall + size * 0.05, x + wide / 2, bottom - tall)
    context.lineTo(x + wide * 0.52, bottom + 2)
    context.quadraticCurveTo(x, bottom + size * 0.05, x - wide * 0.52, bottom + 2)
    context.fill()
    context.fillStyle = 'rgba(110,60,60,0.5)'
    const arches = 10 - tier
    for (let arch = 0; arch < arches; arch += 1) {
      const u = (arch + 0.5) / arches
      const top = bottom - tall * 0.55 + Math.sin(u * Math.PI) * size * 0.025
      context.beginPath()
      context.arc(x + (u - 0.5) * wide * 0.92, top, size * 0.014, Math.PI, TAU)
      context.lineTo(x + (u - 0.5) * wide * 0.92 + size * 0.014, top + tall * 0.34)
      context.lineTo(x + (u - 0.5) * wide * 0.92 - size * 0.014, top + tall * 0.34)
      context.fill()
    }
  }
  const crown = base - size * 0.8
  fillGradient(context, x - size * 0.05, crown - size * 0.26, size * 0.1, size * 0.28, [[0, '#fff3d8'], [1, '#d9a888']])
  context.fillStyle = '#4f8a86'
  context.beginPath()
  context.ellipse(x, crown - size * 0.26, size * 0.075, size * 0.08, 0, Math.PI, TAU)
  context.fill()
  context.fillRect(x - size * 0.006, crown - size * 0.42, size * 0.012, size * 0.1)
  fillGradient(context, x + size * 0.2, base - size * 0.62, size * 0.035, size * 0.64, [[0, 'rgba(255,240,220,0.9)'], [1, 'rgba(255,220,190,0.15)']])
}

/** Colosso de pedra gasta com as mãos no punho da espada; o segundo já perdeu a cabeça. */
function paintGuardian(context: Context, x: number, base: number, size: number, ruined: boolean) {
  const stone = context.createLinearGradient(x - size * 0.2, 0, x + size * 0.2, 0)
  stone.addColorStop(0, '#d98a5a')
  stone.addColorStop(0.35, '#8c4c42')
  stone.addColorStop(1, '#4a262e')
  const light = '#ffc27c'
  const rim = size * 0.012
  const s = (value: number) => value * size
  paintShape(context, () => {
    context.moveTo(x - s(0.27), base)
    context.lineTo(x - s(0.22), base - s(0.13))
    context.lineTo(x + s(0.21), base - s(0.13))
    context.lineTo(x + s(0.28), base)
    context.closePath()
  }, stone, light, rim, -1, -1)
  paintShape(context, () => {
    context.moveTo(x - s(0.16), base - s(0.12))
    context.quadraticCurveTo(x - s(0.11), base - s(0.4), x - s(0.15), base - s(0.66))
    context.quadraticCurveTo(x - s(0.15), base - s(0.76), x - s(0.05), base - s(0.785))
    if (ruined) {
      context.lineTo(x - s(0.01), base - s(0.755))
      context.lineTo(x + s(0.03), base - s(0.8))
      context.lineTo(x + s(0.07), base - s(0.7))
      context.lineTo(x + s(0.12), base - s(0.66))
      context.lineTo(x + s(0.1), base - s(0.56))
    } else {
      context.lineTo(x + s(0.05), base - s(0.785))
      context.quadraticCurveTo(x + s(0.15), base - s(0.76), x + s(0.15), base - s(0.66))
    }
    context.quadraticCurveTo(x + s(0.11), base - s(0.4), x + s(0.17), base - s(0.12))
    context.closePath()
  }, stone, light, rim, -1, -1)
  if (!ruined) {
    paintShape(context, () => {
      context.ellipse(x, base - s(0.855), s(0.052), s(0.068), 0, 0, TAU)
    }, stone, light, rim, -1, -1)
    paintShape(context, () => {
      context.moveTo(x - s(0.07), base - s(0.9))
      context.lineTo(x + s(0.07), base - s(0.9))
      context.lineTo(x + s(0.1), base - s(0.985))
      context.lineTo(x - s(0.1), base - s(0.985))
      context.closePath()
    }, '#6b3a38', light, rim, -1, -1)
    context.fillStyle = 'rgba(50,20,28,0.6)'
    context.fillRect(x - s(0.034), base - s(0.865), s(0.024), s(0.01))
    context.fillRect(x + s(0.012), base - s(0.865), s(0.024), s(0.01))
    context.fillRect(x - s(0.008), base - s(0.86), s(0.014), s(0.03))
  }
  const arm = (side: number) => paintShape(context, () => {
    traceTaper(context, [x + side * s(0.125), base - s(0.7)], [x + side * s(0.13), base - s(0.54)], s(0.035), s(0.03))
    traceTaper(context, [x + side * s(0.13), base - s(0.54)], [x + side * s(0.015), base - s(0.53)], s(0.032), s(0.024))
  }, stone, light, rim, -1, -1)
  arm(-1)
  if (!ruined) arm(1)
  paintShape(context, () => {
    context.rect(x - s(0.012), base - s(0.58), s(0.024), s(0.08))
    context.rect(x - s(0.06), base - s(0.505), s(0.12), s(0.02))
    context.moveTo(x - s(0.02), base - s(0.49))
    context.lineTo(x + s(0.02), base - s(0.49))
    context.lineTo(x + s(0.016), base - s(0.17))
    context.lineTo(x, base - s(0.13))
    context.lineTo(x - s(0.016), base - s(0.17))
    context.closePath()
  }, '#7a4640', light, rim * 0.7, -1, -1)
  context.strokeStyle = 'rgba(40,14,24,0.45)'
  context.lineWidth = s(0.006)
  context.beginPath()
  ;[-0.1, -0.055, 0.055, 0.1].forEach((fold) => {
    context.moveTo(x + s(fold * 0.75), base - s(0.47))
    context.quadraticCurveTo(x + s(fold * 0.8), base - s(0.3), x + s(fold * 1.25), base - s(0.13))
  })
  context.moveTo(x - s(0.08), base - s(0.72))
  context.lineTo(x - s(0.05), base - s(0.66))
  context.lineTo(x - s(0.07), base - s(0.6))
  context.moveTo(x + s(0.06), base - s(0.4))
  context.lineTo(x + s(0.09), base - s(0.34))
  context.lineTo(x + s(0.07), base - s(0.28))
  context.stroke()
}

function paintValley(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, height * 0.735, width + 80, height * 0.27, [[0, '#7a3a38'], [0.3, '#4a2630'], [1, '#22141c']])
  const river = context.createLinearGradient(0, height * 0.72, 0, height * 0.86)
  river.addColorStop(0, 'rgba(255,214,150,0.95)')
  river.addColorStop(1, 'rgba(230,120,70,0.25)')
  context.fillStyle = river
  context.beginPath()
  context.moveTo(width * 0.585, height * 0.735)
  context.bezierCurveTo(width * 0.57, height * 0.755, width * 0.5, height * 0.75, width * 0.47, height * 0.775)
  context.bezierCurveTo(width * 0.44, height * 0.8, width * 0.6, height * 0.81, width * 0.52, height * 0.88)
  context.lineTo(width * 0.64, height * 0.88)
  context.bezierCurveTo(width * 0.68, height * 0.81, width * 0.5, height * 0.8, width * 0.53, height * 0.775)
  context.bezierCurveTo(width * 0.55, height * 0.755, width * 0.6, height * 0.755, width * 0.6, height * 0.735)
  context.fill()
}

function drawPlume(
  context: Context, { width, height }: LivingSceneViewport,
  plume: ReadonlyArray<{ lag: number; drift: number; size: number }>, time: number, unit: number,
) {
  plume.forEach((puff) => {
    const age = wrap(time * 0.055 + puff.lag)
    const x = width * VOLCANO.x + (age * age * 330 + puff.drift * 120 * age + Math.sin(age * 9 + puff.lag * 20) * 9) * unit
    const y = height * VOLCANO.top - age * height * 0.34
    const size = (34 + age * 150) * puff.size * unit
    const alpha = Math.min(1, age * 8) * (1 - age)
    drawGlow(context, x, y, size, '#2a141e', alpha, false)
    drawGlow(context, x - size * 0.2, y + size * 0.3, size * 0.7, LAVA, alpha * 0.6 * (1 - age))
  })
}

function drawLava(context: Context, { width, height }: LivingSceneViewport, time: number, shift: number, unit: number) {
  const x = width * VOLCANO.x + shift
  const top = height * VOLCANO.top
  const tall = height * (VOLCANO.base - VOLCANO.top)
  const pulse = 0.85 + Math.sin(time * 1.4) * 0.15
  drawGlow(context, x, top, height * 0.12, EMBER, 0.6 * pulse)
  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  FLOWS.forEach((flow, index) => {
    const trace = () => {
      context.beginPath()
      flow.forEach(([px, py]) => context.lineTo(x + px * height, top + py * tall))
      context.stroke()
    }
    context.setLineDash([])
    context.strokeStyle = withAlpha(LAVA, 0.34 * pulse)
    context.lineWidth = 13 * unit
    trace()
    context.strokeStyle = LAVA
    context.lineWidth = 5.5 * unit
    trace()
    context.setLineDash([26 * unit, 20 * unit])
    context.lineDashOffset = -time * (15 + index * 4) * unit
    context.strokeStyle = '#ffd070'
    context.lineWidth = 2.8 * unit
    trace()
  })
  context.restore()
}

function drawGlowColumn(context: Context, x: number, y: number, half: number, tall: number, alpha: number) {
  const gradient = context.createLinearGradient(0, y - tall, 0, y)
  gradient.addColorStop(0, 'rgba(255,200,110,0)')
  gradient.addColorStop(1, `rgba(255,200,110,${alpha})`)
  context.fillStyle = gradient
  context.beginPath()
  context.moveTo(x - half * 0.3, y)
  context.lineTo(x - half * 2.4, y - tall)
  context.lineTo(x + half * 2.4, y - tall)
  context.lineTo(x + half * 0.3, y)
  context.fill()
}

/** Exército ao longe: fileiras de tochas que serpenteiam pelo vale. */
function drawTorches(
  context: Context, { width, height, density }: LivingSceneViewport,
  torches: ReadonlyArray<{ x: number; row: number; wobble: number }>, time: number, unit: number,
) {
  const visible = Math.round(torches.length * density)
  for (let index = 0; index < visible; index += 1) {
    const torch = torches[index]
    const depth = torch.row / 6
    const u = wrap(torch.x + time * (0.004 + depth * 0.004))
    const x = u * width * 1.1 - width * 0.05
    const y = height * (0.745 + depth * 0.062 + Math.sin(u * 9 + torch.row) * 0.006) + Math.sin(time * 5 + torch.wobble) * 0.8
    const size = (1.3 + depth * 1.6) * unit
    drawGlow(context, x, y, size * 5.5, EMBER, 0.6 + Math.sin(time * 6 + torch.wobble) * 0.15)
    context.fillStyle = '#ffe2a0'
    context.fillRect(x - size / 2, y - size / 2, size, size)
  }
}

/* ── Criaturas no céu ─────────────────────────────────────────────────────── */

function drawEagle(context: Context, x: number, y: number, size: number, facing: number, flap: number, power: number, tilt: number) {
  context.save()
  context.translate(x, y - Math.sin(flap - 0.7) * power * size * 0.05)
  context.scale(facing, 1)
  context.rotate(tilt)
  const wing = { span: size * 1.25, chord: size * 0.4, color: '#6b3c26', tip: '#2a1518', rim: RIM, feathers: 7 }
  drawWing(context, [size * 0.16, -size * 0.06], -1, flap, power, { ...wing, color: '#43241f' })
  paintShape(context, () => {
    context.moveTo(-size * 0.3, -size * 0.04)
    context.lineTo(-size * 0.74, -size * 0.09)
    context.lineTo(-size * 0.7, size * 0.02)
    context.lineTo(-size * 0.76, size * 0.1)
    context.lineTo(-size * 0.28, size * 0.09)
    context.closePath()
  }, '#e8cfae', '#fff0cc', size * 0.02)
  paintShape(context, () => {
    context.moveTo(size * 0.42, -size * 0.12)
    context.quadraticCurveTo(size * 0.1, -size * 0.17, -size * 0.34, -size * 0.05)
    context.quadraticCurveTo(-size * 0.2, size * 0.14, size * 0.12, size * 0.12)
    context.quadraticCurveTo(size * 0.34, size * 0.08, size * 0.46, 0)
    context.closePath()
  }, '#5a3222', RIM, size * 0.025)
  paintShape(context, () => {
    context.moveTo(size * 0.34, -size * 0.12)
    context.quadraticCurveTo(size * 0.48, -size * 0.2, size * 0.6, -size * 0.1)
    context.quadraticCurveTo(size * 0.6, -size * 0.01, size * 0.4, size * 0.03)
    context.closePath()
  }, '#f0dcc0', '#fff6e0', size * 0.02)
  context.fillStyle = '#f2ae3a'
  context.beginPath()
  context.moveTo(size * 0.58, -size * 0.12)
  context.quadraticCurveTo(size * 0.7, -size * 0.1, size * 0.69, size * 0.01)
  context.quadraticCurveTo(size * 0.63, -size * 0.04, size * 0.57, -size * 0.04)
  context.fill()
  context.fillStyle = '#20100c'
  context.beginPath()
  context.arc(size * 0.53, -size * 0.1, size * 0.017, 0, TAU)
  context.fill()
  context.strokeStyle = '#d99a3a'
  context.lineWidth = size * 0.028
  context.lineCap = 'round'
  context.beginPath()
  ;[-0.02, 0.07].forEach((leg) => {
    context.moveTo(size * leg, size * 0.1)
    context.lineTo(size * (leg - 0.1), size * 0.19)
    context.lineTo(size * (leg - 0.04), size * 0.22)
  })
  context.stroke()
  drawWing(context, [size * 0.16, -size * 0.04], 1, flap, power, wing)
  context.restore()
}

/** Vulto do dragão entre as nuvens, voando para a esquerda. */
function drawDragon(context: Context, x: number, y: number, size: number, flap: number) {
  const beat = Math.sin(flap)
  const color = '#34131f'
  context.save()
  context.globalAlpha = 0.86
  context.translate(x, y - Math.sin(flap - 0.8) * size * 0.04)
  const wing = (side: number) => {
    const lift = beat * 0.75 + 0.25
    const wristX = size * (0.02 + side * 0.03)
    const wristY = -lift * size * 0.42 + side * size * 0.07
    const tipX = size * 0.5
    const tipY = wristY - (lift - 0.35 + Math.sin(flap - 1.2) * 0.3) * size * 0.42
    paintShape(context, () => {
      context.moveTo(-size * 0.1, -size * 0.02)
      context.quadraticCurveTo(-size * 0.14, wristY * 0.6, wristX - size * 0.06, wristY)
      context.quadraticCurveTo(size * 0.2, lerp(wristY, tipY, 0.3) - size * 0.05, tipX, tipY)
      context.quadraticCurveTo(size * 0.38, lerp(tipY, 0, 0.3), size * 0.44, lerp(tipY, 0, 0.55))
      context.quadraticCurveTo(size * 0.31, lerp(tipY, 0, 0.55), size * 0.33, lerp(tipY, 0, 0.82))
      context.quadraticCurveTo(size * 0.2, lerp(tipY, 0, 0.75), size * 0.18, size * 0.02)
      context.closePath()
    }, side < 0 ? '#2a0f1a' : color, '#d9683a', size * 0.008, -0.4, -1)
    context.strokeStyle = 'rgba(220,110,60,0.35)'
    context.lineWidth = size * 0.007
    context.beginPath()
    ;[[tipX, tipY], [size * 0.44, lerp(tipY, 0, 0.55)], [size * 0.33, lerp(tipY, 0, 0.82)]].forEach(([px, py]) => {
      context.moveTo(wristX - size * 0.06, wristY)
      context.lineTo(px, py)
    })
    context.stroke()
  }
  wing(-1)
  const wave = (index: number) => Math.sin(flap * 0.6 - index * 0.55) * size * 0.022
  paintShape(context, () => {
    context.moveTo(-size * 0.58, -size * 0.13 + wave(0))
    context.quadraticCurveTo(-size * 0.36, -size * 0.18, -size * 0.2, -size * 0.06)
    context.quadraticCurveTo(0, -size * 0.09, size * 0.2, -size * 0.02 + wave(2))
    context.quadraticCurveTo(size * 0.5, size * 0.05 + wave(4), size * 0.92, -size * 0.04 + wave(6) * 2)
    context.quadraticCurveTo(size * 0.5, size * 0.13 + wave(4), size * 0.18, size * 0.08 + wave(2))
    context.quadraticCurveTo(-size * 0.04, size * 0.13, -size * 0.22, size * 0.04)
    context.quadraticCurveTo(-size * 0.36, -size * 0.1, -size * 0.56, -size * 0.06 + wave(0))
    context.closePath()
  }, color, '#e8743c', size * 0.01, -0.4, -1)
  const head = wave(0)
  paintShape(context, () => {
    context.moveTo(-size * 0.48, -size * 0.13 + head)
    context.quadraticCurveTo(-size * 0.52, -size * 0.185 + head, -size * 0.62, -size * 0.18 + head)
    context.quadraticCurveTo(-size * 0.7, -size * 0.13 + head, -size * 0.8, -size * 0.13 + head)
    context.lineTo(-size * 0.81, -size * 0.1 + head)
    context.lineTo(-size * 0.67, -size * 0.09 + head)
    context.lineTo(-size * 0.77, -size * 0.055 + head)
    context.quadraticCurveTo(-size * 0.62, -size * 0.03 + head, -size * 0.52, -size * 0.045 + head)
    context.closePath()
    ;[[-0.56, 0.17, 0.15], [-0.52, 0.14, 0.12]].forEach(([root, up, long]) => {
      context.moveTo(size * root, -size * up + head)
      context.quadraticCurveTo(size * (root + long * 0.5), -size * (up + 0.07) + head, size * (root + long), -size * (up + 0.055) + head)
      context.quadraticCurveTo(size * (root + long * 0.5), -size * (up + 0.02) + head, size * (root + 0.02), -size * (up - 0.035) + head)
      context.closePath()
    })
    for (let spike = 0; spike < 9; spike += 1) {
      const u = spike / 8
      const x = -size * 0.4 + u * size * 0.72
      const y = -size * (0.15 - u * 0.12) + wave(spike * 0.4) * 0.6
      context.moveTo(x - size * 0.02, y + size * 0.03)
      context.lineTo(x + size * 0.03, y - size * 0.035)
      context.lineTo(x + size * 0.03, y + size * 0.03)
      context.closePath()
    }
  }, color, '#e8743c', size * 0.008, -0.4, -1)
  drawGlow(context, -size * 0.64, -size * 0.14 + head, size * 0.04, '#ffb040', 1)
  paintShape(context, () => {
    traceTaper(context, [size * 0.08, size * 0.06], [size * 0.18, size * 0.15], size * 0.03, size * 0.014)
    traceTaper(context, [-size * 0.14, size * 0.05], [-size * 0.06, size * 0.13], size * 0.022, size * 0.01)
  }, color)
  wing(1)
  context.restore()
}

/* ── Crista e companhia ───────────────────────────────────────────────────── */

function crestAt(x: number) {
  return Math.sin(x * 0.0043) * 15 + Math.sin(x * 0.0117 + 1) * 6 + Math.sin(x * 0.037) * 1.6
}

/** Crista em três degraus de rocha, cada um com a borda acesa pelo sol. */
function drawCrest(context: Context, { width, height }: LivingSceneViewport, crest: (x: number) => number, travel: number, unit: number) {
  const step = 12 * unit
  const layers: ReadonlyArray<readonly [number, number, number, string, string]> = [
    [0, 0, 1, '#5a3130', '#2c181e'],
    [34, 0.024, 1.18, '#3f2227', '#1d1017'],
    [72, 0.031, 1.4, '#2a161d', '#0f090f'],
  ]
  layers.forEach(([drop, rough, parallax, top, bottom], order) => {
    const line = () => {
      for (let x = -step; x <= width + step; x += step) {
        const world = (x + travel * parallax) / unit
        const bump = order ? (Math.abs(Math.sin(world * rough * 0.43)) * 12 + Math.abs(Math.sin(world * rough * 1.31 + 2)) * 9 + Math.abs(Math.sin(world * rough * 3.1)) * 4) : 0
        context.lineTo(x, crest(x) + (drop - bump) * unit)
      }
    }
    context.beginPath()
    context.moveTo(-step, height)
    line()
    context.lineTo(width + step, height)
    context.closePath()
    const earth = context.createLinearGradient(0, height * 0.79 + drop * unit, 0, height * 0.79 + (drop + 90) * unit)
    earth.addColorStop(0, top)
    earth.addColorStop(1, bottom)
    context.fillStyle = earth
    context.fill()
    context.beginPath()
    line()
    context.strokeStyle = withAlpha(RIM, 0.85 - order * 0.3)
    context.lineWidth = (2.6 - order * 0.5) * unit
    context.stroke()
  })
}

function drawGrassFront(context: Context, { width, height }: LivingSceneViewport, travel: number, time: number, unit: number) {
  const gap = 15 * unit
  const first = Math.floor(travel / gap)
  context.strokeStyle = '#0d080d'
  context.lineCap = 'round'
  context.lineWidth = 3 * unit
  context.beginPath()
  for (let index = first; index < first + width / gap + 3; index += 1) {
    const seed = Math.abs(Math.sin(index * 34.7) * 917.3) % 1
    const x = index * gap - travel
    const tall = (14 + seed * 36) * unit * (0.6 + Math.abs(Math.sin(index * 0.13)))
    const bend = (Math.sin(time * 1.7 + index * 0.3) * 6 - 5) * unit
    context.moveTo(x, height + 4)
    context.quadraticCurveTo(x, height - tall * 0.6, x + bend, height - tall)
  }
  context.stroke()
}

function drawTraveller(
  context: Context, x: number, y: number, member: Traveller, unit: number, travel: number, time: number, cheer: number, crouch: number,
) {
  const { girth, gear } = member
  const size = member.tall * unit * 1.08
  const stride = size * 0.15
  const cycle = travel / (stride * 4)
  const bob = -Math.abs(Math.cos(cycle * TAU)) * size * 0.012 + crouch * size * 0.1
  const lean = 0.09 + crouch * 0.24 - cheer * 0.08
  const rim = RIM
  const edge = Math.max(1.4, size * 0.014)
  const s = (value: number) => value * size
  const hip: Point = [0, -s(0.47) + bob]
  const neck: Point = [hip[0] + Math.sin(lean) * s(0.36), hip[1] - Math.cos(lean) * s(0.33)]
  const wind = Math.sin(time * 2.4) * 0.035 + Math.sin(time * 4.1) * 0.015

  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(10,4,8,0.4)'
  context.beginPath()
  context.ellipse(s(0.05), s(0.01), s(0.22), s(0.025), 0, 0, TAU)
  context.fill()

  const leg = (offset: number, tone: number) => {
    const foot = stepFoot(cycle + offset, stride, s(0.07))
    const ankle: Point = [foot[0], foot[1] - s(0.04)]
    const knee = bendJoint(hip, ankle, s(0.23), s(0.23), 1)
    const cloth = shade(member.tunic, tone - 0.3)
    paintShape(context, () => traceTaper(context, hip, knee, s(0.055) * girth, s(0.042) * girth), cloth, tone ? undefined : rim, edge, -1, -0.4)
    paintShape(context, () => {
      traceTaper(context, knee, ankle, s(0.043) * girth, s(0.032) * girth)
      traceTaper(context, [ankle[0], ankle[1] + s(0.012)], [ankle[0] + s(0.07), ankle[1] + s(0.02)], s(0.026), s(0.02))
    }, shade('#3a2018', tone), tone ? undefined : rim, edge, -1, -0.4)
  }
  const swing = Math.sin(cycle * TAU) * 0.4
  const shoulder: Point = [neck[0] - s(0.005), neck[1] + s(0.05)]
  const arm = (upper: number, lower: number, tone: number, draw?: (hand: Point) => void) => {
    const elbow = reach(shoulder, upper, s(0.16))
    const hand = reach(elbow, lower, s(0.15))
    draw?.(hand)
    paintShape(context, () => {
      traceTaper(context, shoulder, elbow, s(0.042) * girth, s(0.034) * girth)
      traceTaper(context, elbow, hand, s(0.034) * girth, s(0.024) * girth)
    }, shade(member.tunic, tone), tone < -0.3 ? undefined : rim, edge, -0.6, -1)
    context.fillStyle = shade(member.skin, tone - 0.1)
    context.beginPath()
    context.arc(hand[0], hand[1], s(0.026) * Math.sqrt(girth), 0, TAU)
    context.fill()
  }

  leg(0.5, -0.35)
  const farUp = cheer * 2.1
  arm(-swing * 0.8 + farUp, 0.2 - swing * 0.6 + farUp * 1.15, -0.4)

  if (gear === 'bow') {
    context.strokeStyle = '#a8683a'
    context.lineWidth = s(0.018)
    context.beginPath()
    context.arc(neck[0] - s(0.3), neck[1] + s(0.17), s(0.36), -1, 1.05)
    context.stroke()
    context.strokeStyle = 'rgba(255,220,170,0.6)'
    context.lineWidth = s(0.005)
    context.beginPath()
    context.moveTo(neck[0] - s(0.105), neck[1] - s(0.13))
    context.lineTo(neck[0] - s(0.12), neck[1] + s(0.48))
    context.stroke()
  }

  // Capa com o vento batendo atrás.
  const tail = 0.24 + wind + cheer * 0.05
  paintShape(context, () => {
    context.moveTo(neck[0] + s(0.05), neck[1])
    context.quadraticCurveTo(neck[0] - s(0.12) * girth, neck[1] + s(0.05), -s(0.13) * girth, hip[1] + s(0.02))
    context.quadraticCurveTo(-s(0.16) * girth, hip[1] + s(0.2), -s(tail) * girth, -s(0.1) + bob * 0.5 - wind * s(0.8))
    context.quadraticCurveTo(-s(0.1) * girth, -s(0.13 - wind) + bob * 0.5, -s(0.03), -s(0.16) + bob * 0.5)
    context.lineTo(s(0.03), hip[1])
    context.closePath()
  }, shade(member.cloak, -0.24), rim, edge * 1.3, -1, -0.5)
  leg(0, 0)

  // Túnica
  paintShape(context, () => {
    context.moveTo(neck[0] - s(0.07) * girth, neck[1] + s(0.02))
    context.quadraticCurveTo(neck[0], neck[1] - s(0.02), neck[0] + s(0.065) * girth, neck[1] + s(0.03))
    context.quadraticCurveTo(neck[0] + s(0.07) * girth, hip[1] - s(0.12), hip[0] + s(0.075) * girth, hip[1])
    context.lineTo(hip[0] + s(0.1) * girth, hip[1] + s(0.16))
    context.lineTo(hip[0] - s(0.09) * girth, hip[1] + s(0.16))
    context.lineTo(hip[0] - s(0.075) * girth, hip[1])
    context.closePath()
  }, shade(member.tunic, -0.1), rim, edge, -0.6, -1)
  context.strokeStyle = '#1d1010'
  context.lineWidth = s(0.03)
  context.beginPath()
  context.moveTo(hip[0] - s(0.078) * girth, hip[1] - s(0.005))
  context.lineTo(hip[0] + s(0.08) * girth, hip[1] - s(0.005))
  context.stroke()
  context.fillStyle = '#e8b24a'
  context.fillRect(hip[0] + s(0.02) * girth, hip[1] - s(0.02), s(0.03), s(0.03))
  paintShape(context, () => {
    context.moveTo(neck[0] + s(0.055) * girth, neck[1] - s(0.005))
    context.quadraticCurveTo(neck[0] + s(0.06) * girth, neck[1] + s(0.09), neck[0] - s(0.05) * girth, neck[1] + s(0.16))
    context.quadraticCurveTo(neck[0] - s(0.13) * girth, neck[1] + s(0.1), neck[0] - s(0.075) * girth, neck[1])
    context.closePath()
  }, member.cloak, rim, edge, -0.6, -1)

  if (gear === 'pack' || gear === 'lantern') {
    const jolt = Math.sin(cycle * TAU * 2) * s(0.008)
    paintShape(context, () => context.roundRect(neck[0] - s(0.36), neck[1] + s(0.02) + jolt, s(0.25), s(0.29), s(0.07)), '#6b4428', rim, edge, -1, -1)
    paintShape(context, () => context.roundRect(neck[0] - s(0.39), neck[1] - s(0.07) + jolt, s(0.3), s(0.1), s(0.05)), '#8a7048', rim, edge, -1, -1)
    if (gear === 'pack') {
      context.fillStyle = '#8f8a86'
      context.beginPath()
      context.arc(neck[0] - s(0.31), neck[1] + s(0.26) + jolt * 3, s(0.065), 0, TAU)
      context.fill()
    }
  }
  if (gear === 'bow') {
    context.save()
    context.translate(neck[0] - s(0.1), neck[1] + s(0.12))
    context.rotate(-0.4)
    paintShape(context, () => context.roundRect(-s(0.035), -s(0.1), s(0.07), s(0.3), s(0.02)), '#5a3018', rim, edge, -1, -1)
    ;[-0.02, 0, 0.02].forEach((offset) => {
      context.fillStyle = '#f0e0c0'
      context.fillRect(s(offset) - s(0.006), -s(0.19), s(0.013), s(0.09))
    })
    context.restore()
  }
  if (gear === 'sword') {
    context.save()
    context.translate(hip[0] - s(0.02), hip[1])
    context.rotate(0.85 + Math.sin(cycle * TAU * 2) * 0.03)
    paintShape(context, () => context.roundRect(-s(0.018), 0, s(0.036), s(0.42), s(0.01)), '#4a2a1c', rim, edge, -1, 0)
    context.restore()
  }

  // Cabeça
  const head: Point = [neck[0] + s(0.03) + Math.sin(lean) * s(0.05), neck[1] - s(member.tall < 120 ? 0.115 : 0.085)]
  const skull = member.tall < 120 ? 1.4 : 1
  const h = (value: number) => s(value) * skull
  if (member.longHair) {
    paintShape(context, () => {
      context.moveTo(head[0] + h(0.02), head[1] - h(0.065))
      context.quadraticCurveTo(head[0] - h(0.1), head[1] - h(0.05), head[0] - h(0.1), head[1] + h(0.05))
      context.quadraticCurveTo(head[0] - h(0.15), head[1] + h(0.12), head[0] - h(0.17 + wind), head[1] + h(0.17 - wind))
      context.quadraticCurveTo(head[0] - h(0.05), head[1] + h(0.14), head[0], head[1] + h(0.03))
      context.closePath()
    }, member.hair, rim, edge, -0.6, -1)
  }
  paintShape(context, () => {
    context.ellipse(head[0], head[1], h(0.052), h(0.062), 0, 0, TAU)
    context.moveTo(head[0] + h(0.045), head[1] - h(0.012))
    context.lineTo(head[0] + h(0.07), head[1] + h(0.012))
    context.lineTo(head[0] + h(0.04), head[1] + h(0.024))
    context.closePath()
  }, shade(member.skin, -0.16), '#ffd9a0', edge * 0.8, -0.4, -1)
  context.fillStyle = '#1a0e10'
  context.fillRect(head[0] + h(0.024), head[1] - h(0.014), h(0.012), h(0.014))
  if (member.beard) {
    const long = member.hood ? 0.2 : 0.2
    paintShape(context, () => {
      context.moveTo(head[0] + h(0.05), head[1] + h(0.018))
      context.quadraticCurveTo(head[0] + h(0.08), head[1] + h(0.08), head[0] + h(0.03 - wind), head[1] + h(long))
      context.quadraticCurveTo(head[0] - h(0.05), head[1] + h(0.1), head[0] - h(0.04), head[1] + h(0.005))
      context.closePath()
    }, member.hair, rim, edge, -0.4, -1)
  }
  paintShape(context, () => {
    if (member.hood) {
      context.moveTo(head[0] + h(0.055), head[1] - h(0.05))
      context.quadraticCurveTo(head[0] + h(0.01), head[1] - h(0.12), head[0] - h(0.075), head[1] - h(0.05))
      context.quadraticCurveTo(head[0] - h(0.11), head[1] + h(0.05), head[0] - h(0.07), head[1] + h(0.11))
      context.lineTo(head[0] + h(0.01), head[1] + h(0.09))
      context.quadraticCurveTo(head[0] - h(0.03), head[1] + h(0.01), head[0] + h(0.055), head[1] - h(0.05))
    } else {
      context.moveTo(head[0] + h(0.05), head[1] - h(0.028))
      context.quadraticCurveTo(head[0] + h(0.05), head[1] - h(0.085), head[0] - h(0.01), head[1] - h(0.082))
      context.quadraticCurveTo(head[0] - h(0.08), head[1] - h(0.07), head[0] - h(0.066), head[1] + h(0.03))
      context.quadraticCurveTo(head[0] - h(0.03), head[1] + h(0.03), head[0] - h(0.02), head[1] - h(0.02))
    }
    context.closePath()
  }, member.hood ? shade(member.cloak, 0.05) : member.hair, rim, edge, -0.5, -1)

  // Braço da frente com o que cada um carrega.
  if (gear === 'staff') {
    const plant = stepFoot(cycle, stride, s(0.05))
    arm(0.75 + cheer * 1.15, 1.45 + cheer * 1.35, 0, (hand) => {
      const foot: Point = cheer > 0.02
        ? [hand[0] + s(0.03), hand[1] + s(0.62)]
        : [hand[0] * 0.8 + plant[0] * 0.3 + s(0.05), plant[1] * 0.8]
      const angle = Math.atan2(hand[1] - foot[1], hand[0] - foot[0])
      const top: Point = [hand[0] + Math.cos(angle) * s(0.42), hand[1] + Math.sin(angle) * s(0.42)]
      paintShape(context, () => traceTaper(context, foot, top, s(0.012), s(0.017)), '#6b4226', rim, edge, -1, 0)
      context.strokeStyle = '#8a5a34'
      context.lineWidth = s(0.018)
      context.beginPath()
      context.arc(top[0], top[1] - s(0.035), s(0.04), 0.9, 5.4)
      context.stroke()
      drawGlow(context, top[0], top[1] - s(0.035), s(0.32 + cheer * 0.75), '#ffe9b0', 0.8 + Math.sin(time * 3) * 0.1)
      drawGlow(context, top[0], top[1] - s(0.035), s(0.09), '#ffffff', 1)
    })
  } else if (gear === 'lantern') {
    arm(1 - cheer * -0.9, 1.6 + cheer * 1.1, 0, (hand) => {
      const y0 = hand[1] + s(0.12)
      const dangle = Math.sin(time * 3.1) * s(0.02)
      context.strokeStyle = '#2a1a14'
      context.lineWidth = s(0.012)
      context.beginPath()
      context.moveTo(hand[0], hand[1])
      context.lineTo(hand[0] + dangle, y0)
      context.stroke()
      context.fillStyle = '#ffdf8a'
      context.fillRect(hand[0] + dangle - s(0.045), y0, s(0.09), s(0.12))
      context.strokeRect(hand[0] + dangle - s(0.045), y0, s(0.09), s(0.12))
      drawGlow(context, hand[0] + dangle, y0 + s(0.06), s(0.62), EMBER, 0.85)
    })
  } else if (gear === 'axe') {
    arm(0.5 + cheer * 1.9, 2.3 + cheer * 0.7, 0, (hand) => {
      const angle = lerp(-2.45, -3.0, cheer)
      const end = reach(hand, angle, s(0.5))
      const grip = reach(hand, angle + Math.PI, s(0.1))
      paintShape(context, () => traceTaper(context, grip, end, s(0.017), s(0.017)), '#7a4a28', rim, edge, 0, -1)
      context.save()
      context.translate(end[0], end[1])
      context.rotate(-angle)
      ;[-1, 1].forEach((side) => paintShape(context, () => {
        context.moveTo(0, -s(0.075))
        context.quadraticCurveTo(side * s(0.07), -s(0.06), side * s(0.13), -s(0.12))
        context.quadraticCurveTo(side * s(0.19), 0, side * s(0.13), s(0.09))
        context.quadraticCurveTo(side * s(0.07), s(0.01), 0, s(0.02))
        context.closePath()
      }, '#8d8a90', '#ffe2b0', edge, side * 0.6, -0.6))
      context.restore()
    })
  } else if (gear === 'sword' && cheer > 0.02) {
    arm(lerp(swing * 0.8, 2.4, cheer), lerp(0.3 + swing * 0.6, 2.95, cheer), 0, (hand) => {
      const tip = reach(hand, 3.0, s(0.46))
      context.globalAlpha = clamp(cheer * 2)
      paintShape(context, () => traceTaper(context, hand, tip, s(0.018), s(0.006)), '#d8d4dc', '#fff2d0', edge, -1, 0)
      const guard = reach(hand, 3.0, s(0.03))
      context.fillStyle = '#d9a040'
      context.fillRect(guard[0] - s(0.05), guard[1] - s(0.01), s(0.1), s(0.02))
      drawGlow(context, tip[0], tip[1], s(0.16), '#ffe9b0', cheer * 0.9)
      context.globalAlpha = 1
    })
  } else {
    arm(swing * 0.8 + cheer * 2.3, 0.3 + swing * 0.6 + cheer * 2.5, 0)
  }
  context.restore()
}

function drawPony(context: Context, x: number, y: number, size: number, travel: number, time: number) {
  const s = (value: number) => value * size
  const stride = s(0.17)
  const cycle = travel / (stride * 4)
  const coat = '#8a5a38'
  const edge = size * 0.018
  const nod = Math.sin(cycle * TAU * 2) * s(0.018)
  context.save()
  context.translate(x, y)
  const leg = (root: number, offset: number, tone: number, hind: boolean) => {
    const foot = stepFoot(cycle + offset, stride, s(0.08))
    const start: Point = [s(root), -s(0.5)]
    const hoof: Point = [s(root) + foot[0], foot[1] - s(0.03)]
    const knee = bendJoint(start, hoof, s(0.25), s(0.25), hind ? -1 : 1)
    paintShape(context, () => {
      traceTaper(context, start, knee, s(0.075), s(0.036))
      traceTaper(context, knee, hoof, s(0.036), s(0.03))
    }, shade(coat, tone), tone < -0.3 ? undefined : RIM, edge, -1, -0.4)
    context.fillStyle = '#1d1210'
    context.fillRect(hoof[0] - s(0.034), hoof[1] - s(0.01), s(0.08), s(0.04))
  }
  leg(0.24, 0.5, -0.4, false)
  leg(-0.3, 0.25, -0.4, true)
  paintShape(context, () => {
    context.moveTo(-s(0.38), -s(0.7))
    context.quadraticCurveTo(-s(0.62), -s(0.62), -s(0.56 + Math.sin(time * 2) * 0.03), -s(0.26))
    context.quadraticCurveTo(-s(0.46), -s(0.4), -s(0.36), -s(0.52))
    context.closePath()
  }, '#2e1a14', RIM, edge, -1, -0.5)
  paintShape(context, () => {
    context.moveTo(-s(0.4), -s(0.7))
    context.quadraticCurveTo(-s(0.1), -s(0.68), s(0.18), -s(0.76))
    context.quadraticCurveTo(s(0.36), -s(0.86), s(0.42), -s(1.08) + nod)
    context.quadraticCurveTo(s(0.5), -s(1.16) + nod, s(0.58), -s(1.06) + nod)
    context.lineTo(s(0.76), -s(0.88) + nod)
    context.quadraticCurveTo(s(0.78), -s(0.8) + nod, s(0.68), -s(0.8) + nod)
    context.lineTo(s(0.56), -s(0.87) + nod)
    context.quadraticCurveTo(s(0.5), -s(0.6), s(0.36), -s(0.46))
    context.quadraticCurveTo(0, -s(0.34), -s(0.3), -s(0.44))
    context.quadraticCurveTo(-s(0.48), -s(0.5), -s(0.4), -s(0.7))
    context.closePath()
  }, coat, RIM, edge, -0.6, -1)
  paintShape(context, () => {
    context.moveTo(s(0.44), -s(1.1) + nod)
    context.lineTo(s(0.47), -s(1.23) + nod)
    context.lineTo(s(0.53), -s(1.1) + nod)
    context.closePath()
    context.moveTo(s(0.45), -s(1.12) + nod)
    context.quadraticCurveTo(s(0.26), -s(1), s(0.18), -s(0.74))
    context.quadraticCurveTo(s(0.3), -s(0.78), s(0.44), -s(0.98) + nod)
    context.closePath()
  }, '#2e1a14', RIM, edge, -0.6, -1)
  context.fillStyle = '#160c0c'
  context.beginPath()
  context.arc(s(0.59), -s(0.98) + nod, s(0.018), 0, TAU)
  context.fill()
  leg(0.3, 0, 0, false)
  leg(-0.24, 0.75, 0, true)
  const jolt = Math.sin(cycle * TAU * 2 + 0.6) * s(0.012)
  paintShape(context, () => context.roundRect(-s(0.27), -s(0.76) + jolt, s(0.4), s(0.34), s(0.08)), '#7a3f34', RIM, edge, -0.6, -1)
  paintShape(context, () => context.roundRect(-s(0.32), -s(0.93) + jolt, s(0.5), s(0.17), s(0.08)), '#9a8052', RIM, edge, -0.6, -1)
  paintShape(context, () => context.roundRect(-s(0.2), -s(1.05) + jolt, s(0.28), s(0.13), s(0.06)), '#4f6a62', RIM, edge, -0.6, -1)
  context.strokeStyle = '#2e1a14'
  context.lineWidth = s(0.018)
  context.beginPath()
  ;[-0.17, 0.05].forEach((strap) => {
    context.moveTo(s(strap), -s(1.04) + jolt)
    context.lineTo(s(strap), -s(0.44) + jolt)
  })
  context.stroke()
  context.restore()
}

/* ── Beira do caminho ─────────────────────────────────────────────────────── */

function paintColumn(context: Context) {
  paintShape(context, () => {
    context.moveTo(-22, 84)
    context.lineTo(-19, -34)
    context.lineTo(-7, -26)
    context.lineTo(2, -46)
    context.lineTo(18, -30)
    context.lineTo(21, 84)
    context.closePath()
  }, '#4a2b2c', RIM, 3, -1, -0.6)
  paintShape(context, () => context.rect(-29, 62, 58, 24), '#3c2226', RIM, 3, -1, -1)
  context.strokeStyle = 'rgba(16,8,12,0.6)'
  context.lineWidth = 3
  context.beginPath()
  ;[-10, 0, 10].forEach((x) => {
    context.moveTo(x, -20)
    context.lineTo(x, 60)
  })
  context.stroke()
}

function paintBoulder(context: Context) {
  paintShape(context, () => {
    context.moveTo(-62, 86)
    context.lineTo(-54, 50)
    context.lineTo(-26, 26)
    context.lineTo(8, 34)
    context.lineTo(30, 54)
    context.lineTo(58, 60)
    context.lineTo(70, 86)
    context.closePath()
  }, '#3a2125', RIM, 3, -0.8, -1)
  context.fillStyle = 'rgba(16,8,12,0.45)'
  context.beginPath()
  context.moveTo(8, 34)
  context.lineTo(-6, 86)
  context.lineTo(70, 86)
  context.lineTo(30, 54)
  context.fill()
}

function paintTree(context: Context) {
  paintShape(context, () => {
    traceTaper(context, [0, 90], [-6, 10], 11, 7)
    traceTaper(context, [-6, 12], [-38, -44], 7, 3)
    traceTaper(context, [-6, 16], [26, -34], 7, 3)
    traceTaper(context, [-24, -18], [-58, -28], 4, 1.6)
    traceTaper(context, [14, -14], [54, -22], 4, 1.6)
    traceTaper(context, [26, -34], [22, -76], 3, 1.2)
    traceTaper(context, [-38, -44], [-30, -84], 3, 1.2)
  }, '#26151a', RIM, 2.4, -1, -0.5)
}

function paintGrass(context: Context) {
  context.lineCap = 'round'
  context.lineWidth = 3
  for (let index = 0; index < 17; index += 1) {
    const x = -52 + index * 6.4
    const tall = 18 + Math.abs(Math.sin(index * 5.3)) * 30
    context.strokeStyle = index % 3 ? '#4a2a26' : '#c4824a'
    context.beginPath()
    context.moveTo(x, 86)
    context.quadraticCurveTo(x, 86 - tall * 0.6, x - 9 + (index % 4) * 3, 86 - tall)
    context.stroke()
  }
}
