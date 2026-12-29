import {
  POSES,
  blendPose,
  createClouds,
  createFalling,
  createFireworks,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  shade,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]

const INK = '#120d2c'
const GOLD = '#ffd02e'

type HeroStyle = {
  suit: string
  accent: string
  skin: string
  hair: string
  look: 'flame' | 'visor' | 'beard' | 'spikes' | 'bun' | 'goggles'
  build: number
  power: string
}

/** Ângulos a partir de "para baixo"; positivo abre para a direita da tela. */
type HeroPose = {
  lean: number
  armL: [number, number]
  armR: [number, number]
  legL: [number, number]
  legR: [number, number]
}

const HEROES: HeroStyle[] = [
  { suit: '#ff7a2e', accent: '#ffe08a', skin: '#7a4a2c', hair: '#ffb52e', look: 'flame', build: 0.94, power: '#ff9a3c' },
  { suit: '#1fb5a8', accent: '#d5fff2', skin: '#f0c39a', hair: '#1b2b4a', look: 'visor', build: 1, power: '#5ff0e0' },
  { suit: '#5b8f3e', accent: '#e9d9a4', skin: '#c88d5e', hair: '#5a3018', look: 'beard', build: 1.34, power: '#b6e86a' },
  { suit: '#8a4be0', accent: '#fff06a', skin: '#e2b18c', hair: '#fff3b0', look: 'spikes', build: 0.98, power: '#d7a4ff' },
  { suit: '#f4f1ff', accent: '#ff4f9a', skin: '#5a3520', hair: '#1a1020', look: 'bun', build: 0.92, power: '#ff8ac4' },
  { suit: '#2f5fd0', accent: '#b8f04a', skin: '#f3cfae', hair: '#c2502a', look: 'goggles', build: 1.02, power: '#8ac6ff' },
]

/** Quem pousa no telhado não faz parte da formação, para ninguém aparecer duas vezes. */
const LANDER: HeroStyle = { suit: '#d8344f', accent: '#e6ecff', skin: '#8a5836', hair: '#6fd3ff', look: 'flame', build: 1, power: '#9fe0ff' }

const FLY: HeroPose = { lean: 0, armL: [-0.5, 0.2], armR: [2.95, 3.12], legL: [-0.1, 0.1], legR: [0.3, -0.75] }
const LAND: HeroPose = { lean: 0.5, armL: [0.35, 0.1], armR: [2.2, 2.5], legL: [-1.25, 0.5], legR: [1.5, -0.25] }
const PROUD: HeroPose = { lean: 0, armL: [-0.95, 0.7], armR: [2.7, 2.95], legL: [-0.2, -0.12], legR: [0.2, 0.12] }

/** Quadrinho ao pôr do sol: a liga de heróis enfrenta um robô gigante sobre a cidade. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 40)
    const far = createLayer(paintFarCity, 40)
    const middle = createLayer(paintMiddleCity, 60)
    const roofs = createLayer(paintRoofs, 60)
    const clouds = createClouds(random, '#ff9e7a', 5, 'rgba(110,40,130,0.4)')
    const fireworks = createFireworks(random, [GOLD, '#ff4d5a', '#5ff0e0', '#d7a4ff', '#ffffff'])
    const page = createSprite(60, 76, paintPage)
    const pages = createFalling({
      random, count: 17, flip: true, speed: [0.018, 0.055], sway: 0.05, size: [0.5, 1], wind: 0.07,
      draw: (context) => page(context, 0, 0),
    })
    const citizens = Array.from({ length: 17 }, (_, index) => ({
      x: (index + 0.25 + random() * 0.5) / 17,
      phase: random() * TAU,
      size: 98 + random() * 22,
      skin: ['#f0c8a0', '#8a5836', '#c98f62', '#5a3520', '#e2b18c'][index % 5],
      shirt: ['#ff4d5a', '#ffd02e', '#3fc1c9', '#ff8a5c', '#f4f1ff', '#7ea6ff'][index % 6],
      shorts: ['#2b2f63', '#4a3a7a', '#1f2550'][index % 3],
      hair: ['#1a1020', '#5a3018', '#c98a3a'][index % 3],
    }))
    const drones = Array.from({ length: 6 }, (_, index) => ({ portal: index % 2, phase: random() * TAU, speed: 0.1 + random() * 0.05, turn: random() }))

    let time = 0
    let joy = 0
    let scorn = 0
    let finale = 0
    let dizzy = 0
    let flight = 1.6
    let landing = 6
    let landings = 0
    let rocket = 0
    let boomed = true
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4.5)
        scorn = Math.max(0, scorn - delta / 2.8)
        finale = Math.max(0, finale - delta / 9)
        const down = joy > 0.12 || finale > 0.05 ? 1 : 0
        dizzy += (down - dizzy) * (1 - Math.exp(-(down ? 2.6 : 1) * delta))
        flight += delta * (1 + joy * 0.35)
        if (flight > 24) flight -= 24
        landing += delta
        if (landing > 14) {
          landing = 0
          landings += 1
          boomed = false
        }
        if (!boomed && landing > 0.75) {
          boomed = true
          emitAudioEvent?.({ cue: 'impact', x: landings % 2 ? 0.75 : 0.22, intensity: 0.3 })
        }
        rocket -= delta
        if (current && rocket < 0 && (joy > 0.2 || finale > 0.1)) {
          fireworks.launch((0.1 + random() * 0.8) * current.width, current.height * 0.8, current.height * (0.1 + random() * 0.3), 150 + random() * 90)
          rocket = finale > 0.1 ? 0.35 : 0.6
        }
        fireworks.update(delta)
        pages.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') pages.gust()
        if (moment === 'correct' || moment === 'game-end') {
          joy = 1
          rocket = 0.4
          pages.gust()
          if (moment === 'game-end') finale = 1
          emitAudioEvent?.({ cue: 'laser', x: 0.6, intensity: 0.35 })
          if (landing > 4) {
            landing = 0
            landings += 1
            boomed = false
          }
        }
        if (moment === 'wrong') scorn = 1
      },
      render(context, viewport) {
        const { width, height } = viewport
        const portrait = height > width
        const scale = viewportScale(viewport)
        const pan = Math.sin(time * 0.1)
        const quake = Math.max(0, 1 - Math.abs(landing - 0.95) * 4) * Math.sin(time * 40) * 4 * scale

        sky.draw(context, viewport, pan * 6)
        drawBurst(context, viewport, time)
        clouds.draw(context, viewport, time * 1.3, height * 0.1, height * 0.46, 0.7, scale * 1.2)
        ;[[0.2, 0.17, 0], [0.86, 0.13, 3.4]].forEach(([x, y, offset], index) => {
          const open = portalOpening(time + offset)
          drawPortal(context, x * width, y * height, (portrait ? 58 : 96) * scale * open, time, index ? '#ff4f9a' : '#5ff0e0')
        })
        far.draw(context, viewport, pan * 14)
        drawSearchlights(context, viewport, time)

        const robotScale = (portrait ? 0.92 : 1.22) * scale
        const robotX = width * (portrait ? 0.68 : 0.76) + Math.sin(time * 0.17) * width * 0.07
        const robotY = height * 0.93
        drawRobot(context, robotX, robotY, robotScale, time, dizzy, scorn)
        const target: Point = [robotX, robotY - lerp(350, 210, dizzy) * robotScale]

        drones.forEach((drone) => {
          const [px, py, offset] = drone.portal ? [0.86, 0.13, 3.4] : [0.2, 0.17, 0]
          const open = portalOpening(time + offset)
          const age = wrap(time * drone.speed + drone.turn)
          const angle = drone.phase + age * 7
          const reach = age * width * 0.24
          const alpha = Math.min(open, smoothstep(age * 6) * smoothstep((1 - age) * 6)) * (1 - clamp(joy * 1.5))
          drawDrone(context, px * width + Math.cos(angle) * reach, py * height + Math.sin(angle) * reach * 0.42 + age * height * 0.12, scale * (0.5 + age * 0.6), time + drone.phase, alpha)
        })
        middle.draw(context, viewport, pan * 24)

        // Formação em V: ida pela esquerda, volta pela direita, mais perto.
        const leg = flight < 12 ? 0 : 1
        // Vai além de 1 para a última fileira também sair da tela antes da volta.
        const progress = ((flight % 12) / 12) * 1.12
        const size = (portrait ? 0.62 : 0.98) * scale * (leg ? 1.12 : 0.94)
        const facing = leg ? -1 : 1
        const spots: Array<{ x: number; y: number; heading: number; style: HeroStyle; index: number }> = []
        HEROES.forEach((style, index) => {
          const row = Math.ceil(index / 2)
          const side = index % 2 ? -1 : 1
          const at = (moment: number): Point => {
            const u = moment - row * (portrait ? 0.09 : 0.088)
            return [
              (leg ? lerp(1.18, -0.36, u) : lerp(-0.18, 1.36, u)) * width,
              height * ((leg ? 0.46 : 0.42) - Math.sin(u * Math.PI) * 0.17) + side * row * (portrait ? 74 : 62) * size * (index ? 1 : 0) + Math.sin(time * 1.7 + index * 1.4) * 9 * scale,
            ]
          }
          const [x, y] = at(progress)
          const [nextX, nextY] = at(progress + 0.01)
          spots.push({ x, y, heading: Math.atan2(nextY - y, Math.abs(nextX - x)), style, index })
        })
        spots.forEach((spot) => {
          const beat = wrap(time * 0.24 + spot.index * 0.167)
          const firing = joy > 0.25 && spot.x > 0 && spot.x < width ? 1 : smoothstep((0.16 - Math.abs(beat - 0.5)) * 14)
          const inside = spot.x > -40 && spot.x < width + 40
          if (firing > 0.02 && inside && scorn < 0.1 && (spot.index % 2 === 0 || joy > 0.25)) {
            drawBeam(context, spot.x + facing * 74 * size, spot.y, target[0], target[1] + (spot.index - 2.5) * 13 * scale, spot.style.power, firing, time + spot.index, scale)
          }
        })
        for (let index = spots.length - 1; index >= 0; index -= 1) {
          const spot = spots[index]
          const wobble = scorn * Math.sin(time * 16 + index) * 0.32 + finaleRoll(finale, index)
          context.save()
          context.translate(spot.x, spot.y)
          context.scale(facing * size, size)
          context.rotate(spot.heading + wobble)
          drawTrail(context, spot.style, time + index)
          context.rotate(1.22)
          drawHero(context, spot.style, {
            ...FLY,
            armL: [FLY.armL[0] + Math.sin(time * 2 + index) * 0.12, FLY.armL[1]],
            legR: [FLY.legR[0] + Math.sin(time * 2.4 + index) * 0.1, FLY.legR[1] + Math.sin(time * 1.8 + index) * 0.15],
          }, time + index)
          context.restore()
        }
        fireworks.draw(context)

        context.save()
        context.translate(0, quake)
        citizens.forEach((person, index) => {
          if (index % 2 && portrait) return
          const beat = time * (4.6 + joy * 2.4) + person.phase
          const excited = clamp(0.5 + Math.sin(beat * 0.5) * 0.4 + joy * 0.5 - scorn * 1.2)
          const roof = roofAt(person.x, viewport)
          drawFigure(context, person.x * width + pan * 34, roof + 4 - Math.max(0, Math.sin(beat)) * (6 + joy * 18) * (1 - scorn) * scale, person.size * scale * (portrait ? 0.86 : 1), blendPose(POSES.stand, POSES.cheer, excited), {
            skin: person.skin, hair: person.hair, shirt: person.shirt, shorts: person.shorts, socks: person.shorts,
          }, Math.sin(person.phase) > 0 ? 1 : -1)
        })
        roofs.draw(context, viewport, pan * 34)
        const spotX = (landings % 2 ? 0.76 : 0.25) * width + pan * 34
        drawLanding(context, spotX, roofAt(landings % 2 ? 0.76 : 0.25, viewport) + 26 * scale, (portrait ? 0.78 : 1.2) * scale, landing, LANDER, time)
        context.restore()

        pages.draw(context, viewport)
        if (joy > 0.02) drawSpeedLines(context, viewport, time, smoothstep(joy * 1.6) * 0.5)
      },
    }
  },
}

function portalOpening(time: number) {
  const cycle = wrap(time, 17)
  return smoothstep(cycle / 1.4) * (1 - smoothstep((cycle - 13) / 1.6))
}

/** No fim do jogo cada herói dá uma pirueta, um depois do outro. */
function finaleRoll(finale: number, index: number) {
  return smoothstep((1 - finale) * 5 - index * 0.35) * TAU * (finale > 0 ? 1 : 0)
}

/* ── Céu e cidade ─────────────────────────────────────────────────────────── */

const SUN: Point = [0.42, 0.6]

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height, [[0, '#141a52'], [0.26, '#452b8c'], [0.48, '#a83c93'], [0.66, '#ff6a5a'], [0.82, '#ffb45c'], [1, '#ffd98a']])
  const x = SUN[0] * width
  const y = SUN[1] * height
  const radius = Math.min(width * 0.36, height * 0.29)
  const halo = context.createRadialGradient(x, y, radius * 0.6, x, y, radius * 3)
  halo.addColorStop(0, 'rgba(255,220,130,0.85)')
  halo.addColorStop(1, 'rgba(255,120,110,0)')
  context.fillStyle = halo
  context.fillRect(-40, 0, width + 80, height)
  // Retícula de quadrinho: pontos que crescem conforme se afastam do sol.
  const step = Math.max(11, height / 62)
  for (let row = 0; row * step < height; row += 1) {
    for (let px = -40 + (row % 2) * step * 0.5; px < width + 40; px += step) {
      const py = row * step
      const distance = Math.hypot(px - x, py - y) / (radius * 3.1)
      const dot = clamp(distance - 0.25) * step * 0.44
      if (dot < 0.7) continue
      context.fillStyle = py < height * 0.4 ? 'rgba(20,14,70,0.26)' : 'rgba(150,30,110,0.2)'
      context.beginPath()
      context.arc(px, py, dot, 0, TAU)
      context.fill()
    }
  }
  context.fillStyle = '#ffe27a'
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
  context.save()
  context.clip()
  for (let row = 0; row < 26; row += 1) {
    for (let column = 0; column < 40; column += 1) {
      const px = x - radius + column * step + (row % 2) * step * 0.5
      const py = y - radius * 0.1 + row * step
      context.fillStyle = 'rgba(255,120,60,0.55)'
      context.beginPath()
      context.arc(px, py, Math.min(step * 0.56, (row / 13) * step * 0.6), 0, TAU)
      context.fill()
    }
  }
  context.restore()
}

/** Raios largos girando devagar atrás de tudo, como página de abertura. */
function drawBurst(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const reach = Math.max(width, height) * 1.1
  context.save()
  context.translate(SUN[0] * width, SUN[1] * height)
  context.rotate(time * 0.02)
  context.fillStyle = 'rgba(255,214,120,0.12)'
  context.beginPath()
  for (let ray = 0; ray < 18; ray += 1) {
    const angle = (ray / 18) * TAU
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    context.lineTo(Math.cos(angle + 0.15) * reach, Math.sin(angle + 0.15) * reach)
  }
  context.fill()
  context.restore()
}

function paintTower(context: Context, x: number, y: number, wide: number, bottom: number, color: string, light: string, seed: number, line: number) {
  const tall = bottom - y
  context.fillStyle = color
  context.beginPath()
  if (seed % 4 === 0) {
    context.moveTo(x, bottom)
    context.lineTo(x, y + wide * 0.3)
    context.lineTo(x + wide * 0.18, y + wide * 0.3)
    context.lineTo(x + wide * 0.18, y)
    context.lineTo(x + wide * 0.44, y)
    context.lineTo(x + wide * 0.5, y - wide * 0.8)
    context.lineTo(x + wide * 0.56, y)
    context.lineTo(x + wide * 0.82, y)
    context.lineTo(x + wide * 0.82, y + wide * 0.3)
    context.lineTo(x + wide, y + wide * 0.3)
    context.lineTo(x + wide, bottom)
  } else if (seed % 4 === 1) {
    context.moveTo(x, bottom)
    context.lineTo(x, y + wide * 0.4)
    context.lineTo(x + wide, y)
    context.lineTo(x + wide, bottom)
  } else if (seed % 4 === 2) {
    context.moveTo(x, bottom)
    context.lineTo(x, y + wide * 0.42)
    context.quadraticCurveTo(x + wide * 0.5, y - wide * 0.36, x + wide, y + wide * 0.42)
    context.lineTo(x + wide, bottom)
  } else {
    context.rect(x, y, wide, tall)
  }
  context.closePath()
  context.fill()
  if (line) {
    context.strokeStyle = INK
    context.lineWidth = line
    context.stroke()
  }
  context.save()
  context.clip()
  context.fillStyle = 'rgba(12,6,50,0.34)'
  context.fillRect(x + wide * 0.64, y - wide, wide * 0.4, tall + wide)
  const cell = wide / 6
  for (let row = 0; row < tall / (cell * 1.7); row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if ((row * 7 + column * 5 + seed * 3) % 11 > 5) continue
      context.fillStyle = (row + column + seed) % 6 ? light : '#fff6cf'
      context.fillRect(x + cell * (0.7 + column), y + wide * 0.56 + row * cell * 1.7, cell * 0.56, cell * 0.95)
    }
  }
  context.restore()
}

function paintFarCity(context: Context, { width, height }: LivingSceneViewport) {
  const unit = height / 720
  let x = -40
  for (let index = 0; x < width + 40; index += 1) {
    const wide = (42 + ((index * 31) % 34)) * unit
    paintTower(context, x, height * (0.6 - ((index * 47) % 23) / 110), wide, height, index % 2 ? '#7a3a8e' : '#8d4392', '#ffb98a', index * 5 + 1, 0)
    x += wide + 2
  }
  fillGradient(context, -40, height * 0.5, width + 80, height * 0.5, [[0, 'rgba(255,150,100,0)'], [1, 'rgba(255,160,100,0.55)']])
}

function paintMiddleCity(context: Context, { width, height }: LivingSceneViewport) {
  const unit = height / 720
  let x = -60
  for (let index = 0; x < width + 60; index += 1) {
    const wide = (84 + ((index * 41) % 46)) * unit
    const place = (x + wide / 2) / width
    // Abre um vão para o robô aparecer inteiro da cintura para cima.
    const edge = Math.min(1, Math.abs(place - 0.74) * 2)
    const top = height * (0.79 - edge * 0.2 - ((index * 29) % 17) / 150)
    paintTower(context, x, top, wide, height, ['#3a2a78', '#2f2f80', '#4a2c7e'][index % 3], ['#ffd06a', '#ff9e6a', '#8fe6ff'][index % 3], index * 3 + 2, 3 * unit)
    x += wide + 5 * unit
  }
}

function roofAt(u: number, { width, height }: LivingSceneViewport) {
  const portrait = height > width
  const base = portrait ? 0.875 : 0.885
  return height * (base + (u < 0.38 ? 0 : u < 0.64 ? 0.035 : -0.012))
}

function paintRoofs(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  ;[[-0.1, 0.375, 0.2], [0.385, 0.635, 0.5], [0.645, 1.1, 0.8]].forEach(([from, to, probe], index) => {
    const y = roofAt(probe, viewport)
    const x = from * width
    const wide = (to - from) * width
    fillGradient(context, x, y, wide, height - y + 20, [[0, ['#5a2f7a', '#3c2f86', '#512a72'][index]], [1, '#1c1546']])
    for (let row = 0; row < 6; row += 1) {
      for (let brick = 0; brick < wide / (34 * unit); brick += 1) {
        if ((brick * 5 + row * 3) % 7 > 2) continue
        context.fillStyle = 'rgba(255,170,130,0.13)'
        context.fillRect(x + (brick + (row % 2) * 0.5) * 34 * unit, y + (24 + row * 15) * unit, 30 * unit, 11 * unit)
      }
    }
    fillGradient(context, x - 5 * unit, y - 2 * unit, wide + 10 * unit, 18 * unit, [[0, '#ffb27a'], [0.4, '#c25a86'], [1, '#6a3288']])
    context.strokeStyle = INK
    context.lineWidth = 3.5 * unit
    context.strokeRect(x - 5 * unit, y - 2 * unit, wide + 10 * unit, 18 * unit)
    context.strokeRect(x, y + 16 * unit, wide, height)
  })
  // Caixa-d'água e antenas nos cantos.
  const tankX = width * 0.965
  const tankY = roofAt(0.9, viewport)
  context.strokeStyle = INK
  context.lineWidth = 7 * unit
  context.beginPath()
  ;[-34, 0, 34].forEach((leg) => {
    context.moveTo(tankX + leg * unit, tankY)
    context.lineTo(tankX + leg * 0.8 * unit, tankY - 64 * unit)
  })
  context.stroke()
  context.fillStyle = '#a5506e'
  context.lineWidth = 3.5 * unit
  context.beginPath()
  context.rect(tankX - 42 * unit, tankY - 142 * unit, 84 * unit, 82 * unit)
  context.fill()
  context.stroke()
  context.fillStyle = 'rgba(255,190,130,0.55)'
  context.fillRect(tankX - 39 * unit, tankY - 140 * unit, 17 * unit, 78 * unit)
  context.fillStyle = '#5e2c66'
  context.beginPath()
  context.moveTo(tankX - 50 * unit, tankY - 140 * unit)
  context.lineTo(tankX, tankY - 184 * unit)
  context.lineTo(tankX + 50 * unit, tankY - 140 * unit)
  context.closePath()
  context.fill()
  context.stroke()
  const poleX = width * 0.035
  const poleY = roofAt(0.03, viewport)
  context.lineWidth = 5 * unit
  context.beginPath()
  context.moveTo(poleX, poleY)
  context.lineTo(poleX, poleY - 150 * unit)
  ;[-150, -122, -94].forEach((bar, index) => {
    context.moveTo(poleX - (22 + index * 9) * unit, poleY + bar * unit)
    context.lineTo(poleX + (22 + index * 9) * unit, poleY + bar * unit)
  })
  context.stroke()
}

function drawSearchlights(context: Context, { width, height }: LivingSceneViewport, time: number) {
  ;[[0.1, 0.35], [0.5, 1.9], [0.93, 3.6]].forEach(([x, phase]) => {
    const angle = Math.sin(time * 0.33 + phase) * 0.42
    const reach = height * 0.95
    context.save()
    context.translate(x * width, height * 0.86)
    context.rotate(angle)
    const beam = context.createLinearGradient(0, 0, 0, -reach)
    beam.addColorStop(0, 'rgba(255,240,180,0.34)')
    beam.addColorStop(1, 'rgba(255,240,180,0)')
    context.fillStyle = beam
    context.beginPath()
    context.moveTo(-6, 0)
    context.lineTo(-reach * 0.085, -reach)
    context.lineTo(reach * 0.085, -reach)
    context.lineTo(6, 0)
    context.fill()
    context.restore()
  })
}

function drawPortal(context: Context, x: number, y: number, radius: number, time: number, color: string) {
  if (radius < 2) return
  drawGlow(context, x, y, radius * 2.3, color, 0.55)
  context.save()
  context.translate(x, y)
  context.scale(1, 0.6)
  context.fillStyle = '#0c0730'
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.lineCap = 'round'
  for (let arm = 0; arm < 7; arm += 1) {
    context.strokeStyle = arm % 2 ? withAlpha('#ffffff', 0.6) : withAlpha(color, 0.85)
    context.lineWidth = radius * (0.045 + (arm % 3) * 0.018)
    context.beginPath()
    for (let step = 0; step <= 14; step += 1) {
      const u = step / 14
      const angle = (arm / 7) * TAU - time * 1.3 + u * 3.6
      context.lineTo(Math.cos(angle) * radius * u, Math.sin(angle) * radius * u)
    }
    context.stroke()
  }
  context.strokeStyle = color
  context.lineWidth = radius * 0.13
  context.beginPath()
  for (let step = 0; step <= 44; step += 1) {
    const angle = (step / 44) * TAU
    const reach = radius * (1 + Math.sin(angle * 9 + time * 5) * 0.045)
    context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
  }
  context.closePath()
  context.stroke()
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.lineWidth = radius * 0.035
  context.stroke()
  context.restore()
}

/* ── Vilão ────────────────────────────────────────────────────────────────── */

/** Robô-caldeira gigante. Fica tonto e tomba para trás quando os heróis acertam. */
function drawRobot(context: Context, x: number, y: number, scale: number, time: number, dizzy: number, scorn: number) {
  const pace = time * 1.5 * (1 - dizzy * 0.8)
  const stomp = Math.abs(Math.sin(pace)) * 9
  const laugh = scorn * Math.abs(Math.sin(time * 9)) * 13
  context.save()
  context.translate(x, y + dizzy * 105 * scale)
  context.rotate(Math.sin(pace) * 0.035 + dizzy * (0.3 + Math.sin(time * 2.2) * 0.07))
  context.scale(scale, scale)
  context.lineJoin = 'round'
  context.lineCap = 'round'
  const part = (color: string, path: () => void, line = 5) => {
    context.beginPath()
    path()
    context.fillStyle = color
    context.fill()
    context.strokeStyle = INK
    context.lineWidth = line
    context.stroke()
  }
  const steel = '#4d6f8f'
  const dark = '#33446e'
  ;[-1, 1].forEach((side) => {
    const lift = Math.max(0, side * Math.sin(pace)) * 26
    part(dark, () => context.rect(side * 62 - 24, -150 - lift, 48, 112))
    part(steel, () => {
      context.moveTo(side * 62 - 46, -lift)
      context.lineTo(side * 62 - 34, -54 - lift)
      context.lineTo(side * 62 + 34, -54 - lift)
      context.lineTo(side * 62 + 46, -lift)
      context.closePath()
    })
  })
  // Chaminés que soltam fumaça.
  ;[-1, 1].forEach((side) => {
    part(dark, () => context.rect(side * 78 - 13, -386 - stomp, 26, 74))
    part('#e8604f', () => context.rect(side * 78 - 17, -390 - stomp, 34, 14))
    for (let puff = 0; puff < 5; puff += 1) {
      const age = wrap(time * 0.33 + puff * 0.2 + (side > 0 ? 0.1 : 0))
      context.fillStyle = withAlpha(dizzy > 0.4 ? '#d9c9e6' : '#5b3a86', Math.sin(age * Math.PI) * 0.62)
      context.beginPath()
      context.arc(side * 78 + age * 46, -396 - stomp - age * 120, 12 + age * 30, 0, TAU)
      context.fill()
    }
  })
  const arm = (side: number) => {
    const swing = side * 0.16 + Math.sin(pace + (side > 0 ? 0 : Math.PI)) * 0.2 + side * scorn * 0.5 + side * dizzy * 0.65
    context.save()
    context.translate(side * 122, -290 - stomp - laugh * 0.5)
    context.rotate(-swing)
    part(dark, () => context.rect(-17, 6, 34, 92))
    part('#e8604f', () => context.arc(0, 0, 33, 0, TAU))
    context.translate(0, 98)
    context.rotate(-side * 0.35 - side * scorn * 0.7)
    part(steel, () => {
      context.moveTo(-22, -6)
      context.lineTo(22, -6)
      context.lineTo(32, 66)
      context.lineTo(-32, 66)
      context.closePath()
    })
    const grip = 0.3 + Math.sin(time * 1.6 + side) * 0.16
    ;[-1, 1].forEach((claw) => {
      context.save()
      context.translate(claw * 17, 68)
      context.rotate(-claw * grip)
      part('#f0b23c', () => {
        context.moveTo(-9, 0)
        context.quadraticCurveTo(claw * 26, 26, claw * 2, 54)
        context.quadraticCurveTo(claw * 6, 24, 9, 0)
        context.closePath()
      }, 4)
      context.restore()
    })
    context.restore()
  }
  arm(1)
  part(steel, () => {
    context.moveTo(-70, -140 - stomp)
    context.lineTo(-116, -306 - stomp)
    context.quadraticCurveTo(0, -352 - stomp, 116, -306 - stomp)
    context.lineTo(70, -140 - stomp)
    context.quadraticCurveTo(0, -118 - stomp, -70, -140 - stomp)
  })
  context.save()
  context.clip()
  context.fillStyle = 'rgba(255,170,120,0.42)'
  context.beginPath()
  context.moveTo(-130, -330 - stomp)
  context.lineTo(-74, -330 - stomp)
  context.lineTo(-44, -120 - stomp)
  context.lineTo(-90, -120 - stomp)
  context.fill()
  context.fillStyle = 'rgba(18,13,60,0.36)'
  context.beginPath()
  context.moveTo(60, -340 - stomp)
  context.lineTo(140, -340 - stomp)
  context.lineTo(90, -120 - stomp)
  context.lineTo(34, -120 - stomp)
  context.fill()
  context.restore()
  // Fornalha no peito.
  part('#231a4a', () => context.arc(0, -232 - stomp, 43, 0, TAU), 7)
  const heat = 0.65 + Math.sin(time * 3) * 0.2
  context.fillStyle = dizzy > 0.5 ? '#5a4a7a' : '#ff7a3c'
  for (let bar = -2; bar <= 2; bar += 1) context.fillRect(-29, -236 - stomp + bar * 14, 58, 7)
  if (dizzy < 0.6) drawGlow(context, 0, -232 - stomp, 100, '#ff8a4a', heat * (1 - dizzy))
  ;[-84, 84].forEach((bolt) => part('#f0b23c', () => context.arc(bolt, -290 - stomp, 7, 0, TAU), 3))
  arm(-1)

  // Cabeça de cúpula com três olhos.
  context.save()
  context.translate(0, -334 - stomp - laugh)
  context.rotate(Math.sin(time * 0.7) * 0.07 + dizzy * Math.sin(time * 3) * 0.2)
  part(dark, () => context.rect(-22, -12, 44, 30))
  part('#5d86a5', () => {
    context.moveTo(-66, 0)
    context.bezierCurveTo(-74, -100, 74, -100, 66, 0)
    context.quadraticCurveTo(0, 18, -66, 0)
  })
  context.fillStyle = 'rgba(255,190,140,0.55)'
  context.beginPath()
  context.ellipse(-36, -44, 9, 25, 0.35, 0, TAU)
  context.fill()
  part('#231a4a', () => {
    context.moveTo(-54, -38)
    context.quadraticCurveTo(0, -52, 54, -38)
    context.lineTo(50, -12)
    context.quadraticCurveTo(0, -4, -50, -12)
    context.closePath()
  }, 4)
  ;[-29, 0, 29].forEach((eye, index) => {
    if (dizzy > 0.45) {
      context.strokeStyle = '#ffe27a'
      context.lineWidth = 3
      context.beginPath()
      for (let step = 0; step < 16; step += 1) {
        const angle = step * 0.75 + time * 6
        context.lineTo(eye + Math.cos(angle) * step * 0.66, -27 + Math.sin(angle) * step * 0.66)
      }
      context.stroke()
      return
    }
    const look = Math.sin(time * 0.8) * 3
    context.fillStyle = scorn > 0.1 ? '#ff4d5a' : '#ffe27a'
    context.beginPath()
    if (scorn > 0.1) context.arc(eye, -23, 9, Math.PI, 0)
    else context.arc(eye, -27, 8.5, 0, TAU)
    context.fill()
    context.fillStyle = INK
    context.beginPath()
    context.arc(eye + look, -27, 3.4, 0, TAU)
    context.fill()
    drawGlow(context, eye, -27, 26, scorn > 0.1 ? '#ff4d5a' : '#ffd45e', 0.5 + Math.sin(time * 2 + index) * 0.15)
  })
  part('#e8604f', () => context.rect(-5, -104, 10, 30), 4)
  part(GOLD, () => context.arc(0, -110, 10, 0, TAU), 4)
  context.restore()
  if (dizzy > 0.3) {
    for (let star = 0; star < 6; star += 1) {
      const angle = time * 2.4 + (star / 6) * TAU
      context.fillStyle = star % 2 ? GOLD : '#ffffff'
      drawStar(context, Math.cos(angle) * 104, -420 + Math.sin(angle) * 24, 13 * smoothstep((dizzy - 0.3) * 2), 5)
    }
  }
  context.restore()
}

function drawStar(context: Context, x: number, y: number, radius: number, points: number, inner = 0.46) {
  context.beginPath()
  for (let point = 0; point < points * 2; point += 1) {
    const reach = point % 2 ? radius * inner : radius
    const angle = (point / (points * 2)) * TAU - Math.PI / 2
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
  }
  context.closePath()
  context.fill()
}

function drawDrone(context: Context, x: number, y: number, scale: number, time: number, alpha: number) {
  if (alpha < 0.02) return
  context.save()
  context.globalAlpha = clamp(alpha)
  context.translate(x, y)
  context.rotate(Math.sin(time * 2) * 0.2)
  context.scale(scale, scale)
  context.strokeStyle = INK
  context.lineWidth = 4
  context.fillStyle = '#7a4bb8'
  ;[-1, 1].forEach((side) => {
    context.beginPath()
    context.moveTo(side * 16, 0)
    context.lineTo(side * 44, -16 + Math.sin(time * 14) * 5)
    context.lineTo(side * 36, 9)
    context.closePath()
    context.fill()
    context.stroke()
  })
  context.fillStyle = '#4d6f8f'
  context.beginPath()
  context.arc(0, 0, 21, 0, TAU)
  context.fill()
  context.stroke()
  context.fillStyle = '#ff4d5a'
  context.beginPath()
  context.arc(Math.sin(time) * 4, 2, 9, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(Math.sin(time) * 4 - 3, -1, 3, 0, TAU)
  context.fill()
  context.restore()
}

/* ── Heróis ───────────────────────────────────────────────────────────────── */

/** Membro afunilado: contorno fechado entre dois círculos. */
function taper(context: Context, x1: number, y1: number, r1: number, x2: number, y2: number, r2: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  context.arc(x1, y1, r1, angle + Math.PI / 2, angle - Math.PI / 2)
  context.arc(x2, y2, r2, angle - Math.PI / 2, angle + Math.PI / 2)
  context.closePath()
}

/** Herói de frente, com 200 de altura e centro no quadril. Traço de nanquim e duas tintas por volume. */
function drawHero(context: Context, style: HeroStyle, pose: HeroPose, time: number) {
  const { suit, accent, skin, build } = style
  const ink = (path: () => void, color: string) => {
    context.beginPath()
    path()
    context.strokeStyle = INK
    context.lineWidth = 6
    context.stroke()
    context.fillStyle = color
    context.fill()
  }
  context.lineJoin = 'round'
  context.lineCap = 'round'
  const shoulderY = -62
  const leg = (side: number, [thigh, shin]: [number, number]) => {
    const hipX = side * 11 * build
    const kneeX = hipX + Math.sin(thigh) * 44
    const kneeY = 2 + Math.cos(thigh) * 44
    const footX = kneeX + Math.sin(shin) * 42
    const footY = kneeY + Math.cos(shin) * 42
    ink(() => taper(context, kneeX, kneeY, 9.5 * build, footX, footY, 7 * build), accent)
    ink(() => taper(context, footX, footY, 8 * build, footX + side * 7, footY + 7, 5.5 * build), shade(accent, -0.14))
    ink(() => taper(context, hipX, 2, 14 * build, kneeX, kneeY, 10 * build), suit)
    context.strokeStyle = shade(suit, 0.42)
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(hipX - 5 * build, 8)
    context.lineTo(kneeX - 4 * build, kneeY - 6)
    context.stroke()
  }
  const arm = (side: number, [upper, fore]: [number, number]) => {
    const fromX = side * 25 * build
    const elbowX = fromX + Math.sin(upper) * 33
    const elbowY = shoulderY + Math.cos(upper) * 33
    const handX = elbowX + Math.sin(fore) * 31
    const handY = elbowY + Math.cos(fore) * 31
    ink(() => taper(context, fromX, shoulderY, 12 * build, elbowX, elbowY, 8.5 * build), suit)
    ink(() => taper(context, elbowX, elbowY, 9 * build, handX, handY, 7.5 * build), accent)
    ink(() => context.arc(handX, handY, 9.5 * build, 0, TAU), skin)
    drawGlow(context, handX, handY, 25, style.power, 0.5 + Math.sin(time * 5) * 0.2)
  }
  leg(-1, pose.legL)
  leg(1, pose.legR)
  context.save()
  context.rotate(pose.lean)
  arm(-1, pose.armL)
  const torso = () => {
    context.moveTo(-15 * build, 8)
    context.bezierCurveTo(-13 * build, -22, -32 * build, -40, -31 * build, -64)
    context.quadraticCurveTo(0, -84, 31 * build, -64)
    context.bezierCurveTo(32 * build, -40, 13 * build, -22, 15 * build, 8)
    context.closePath()
  }
  ink(torso, suit)
  context.save()
  context.beginPath()
  torso()
  context.clip()
  context.fillStyle = shade(suit, 0.3)
  context.beginPath()
  context.ellipse(-15 * build, -52, 13 * build, 16, 0.3, 0, TAU)
  context.fill()
  context.fillStyle = withAlpha(INK, 0.3)
  context.beginPath()
  context.moveTo(34 * build, -80)
  context.quadraticCurveTo(8 * build, -34, 12 * build, 12)
  context.lineTo(40 * build, 12)
  context.fill()
  // Faixa diagonal e cinto dão a cada uniforme sua leitura.
  context.fillStyle = accent
  context.beginPath()
  if (style.look === 'visor' || style.look === 'goggles') {
    context.moveTo(-32 * build, -70)
    context.lineTo(0, -34)
    context.lineTo(32 * build, -70)
    context.lineTo(32 * build, -54)
    context.lineTo(0, -18)
    context.lineTo(-32 * build, -54)
  } else {
    context.moveTo(-7 * build, -84)
    context.lineTo(7 * build, -84)
    context.lineTo(4 * build, 12)
    context.lineTo(-4 * build, 12)
  }
  context.fill()
  context.fillRect(-20 * build, -4, 40 * build, 8)
  context.restore()
  arm(1, pose.armR)
  drawHeroHead(context, style, time)
  context.restore()
}

function drawHeroHead(context: Context, style: HeroStyle, time: number) {
  const { look, hair, skin, accent } = style
  const outline = (color: string) => {
    context.strokeStyle = INK
    context.lineWidth = 5.5
    context.stroke()
    context.fillStyle = color
    context.fill()
  }
  context.save()
  context.translate(0, -98)
  const wind = Math.sin(time * 6)
  context.beginPath()
  if (look === 'flame') {
    context.moveTo(-19, 2)
    context.quadraticCurveTo(-34, 20 + wind * 3, -25, 44)
    context.quadraticCurveTo(-12, 30, -8, 38 + wind * 5)
    context.quadraticCurveTo(2, 24, 12, 40 - wind * 4)
    context.quadraticCurveTo(18, 28, 27, 38)
    context.quadraticCurveTo(32, 12, 19, 0)
    context.quadraticCurveTo(14, -30, 0, -28)
    context.quadraticCurveTo(-16, -28, -19, 2)
    outline(hair)
  } else if (look === 'bun') {
    context.arc(-13, -23, 11, 0, TAU)
    context.closePath()
    context.moveTo(24, -23)
    context.arc(13, -23, 11, 0, TAU)
    outline(hair)
  }
  context.beginPath()
  context.rect(-7, 12, 14, 16)
  outline(shade(skin, -0.2))
  context.beginPath()
  context.ellipse(0, 0, 17, 20, 0, 0, TAU)
  outline(skin)
  context.fillStyle = withAlpha(INK, 0.2)
  context.beginPath()
  context.ellipse(8, 3, 9, 16, 0, 0, TAU)
  context.fill()
  if (look === 'beard') {
    context.beginPath()
    context.moveTo(-17, 0)
    context.quadraticCurveTo(-14, 30, 0, 31)
    context.quadraticCurveTo(14, 30, 17, 0)
    context.quadraticCurveTo(8, 9, 0, 7)
    context.quadraticCurveTo(-8, 9, -17, 0)
    context.fillStyle = hair
    context.fill()
  } else {
    context.strokeStyle = INK
    context.lineWidth = 2.4
    context.beginPath()
    context.moveTo(-5, 10)
    context.quadraticCurveTo(1, 14, 7, 9)
    context.stroke()
  }
  context.beginPath()
  if (look === 'spikes') {
    context.moveTo(-18, -2)
    ;[[-28, -18], [-15, -16], [-17, -36], [-5, -23], [3, -42], [9, -22], [23, -32], [18, -14], [28, -10]].forEach(([x, y]) => context.lineTo(x + wind * 0.8, y))
    context.lineTo(18, -2)
    context.quadraticCurveTo(0, -16, -18, -2)
  } else if (look !== 'visor') {
    context.moveTo(-18, -2)
    context.quadraticCurveTo(-20, -25, 0, -24)
    context.quadraticCurveTo(20, -25, 18, -2)
    context.quadraticCurveTo(6, -15, -18, -2)
  } else {
    context.ellipse(0, -2, 19, 22, 0, Math.PI, TAU)
    context.closePath()
  }
  outline(look === 'visor' ? style.suit : hair)
  // Máscara, visor ou óculos.
  context.beginPath()
  if (look === 'visor') context.rect(-18, -6, 36, 9)
  else {
    context.moveTo(-17, -6)
    context.quadraticCurveTo(0, -10, 17, -6)
    context.quadraticCurveTo(14, 5, 5, 3)
    context.quadraticCurveTo(0, -1, -5, 3)
    context.quadraticCurveTo(-14, 5, -17, -6)
  }
  context.strokeStyle = INK
  context.lineWidth = 3
  context.stroke()
  context.fillStyle = look === 'visor' ? '#fff3a8' : look === 'goggles' ? accent : shade(style.suit, -0.35)
  context.fill()
  if (look !== 'visor') {
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.ellipse(-8, -2.5, 4.4, 2.6, 0.2, 0, TAU)
    context.ellipse(8, -2.5, 4.4, 2.6, -0.2, 0, TAU)
    context.fill()
  }
  context.restore()
}

/** Rastro de energia atrás do voo; aponta para a esquerda. */
function drawTrail(context: Context, style: HeroStyle, time: number) {
  const glow = context.createLinearGradient(-40, 0, -330, 0)
  glow.addColorStop(0, withAlpha(style.power, 0.75))
  glow.addColorStop(0.4, withAlpha(style.power, 0.32))
  glow.addColorStop(1, withAlpha(style.power, 0))
  context.fillStyle = glow
  context.beginPath()
  context.moveTo(-30, -20)
  context.quadraticCurveTo(-180, -14 + Math.sin(time * 4) * 6, -330, 4 + Math.sin(time * 3) * 12)
  context.quadraticCurveTo(-180, 22 + Math.sin(time * 4) * 6, -30, 24)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.5)'
  context.lineWidth = 2.4
  context.lineCap = 'round'
  context.beginPath()
  ;[-34, -6, 30].forEach((y, index) => {
    const start = -70 - wrap(time * 260 + index * 90, 130)
    context.moveTo(start, y)
    context.lineTo(start - 74, y)
  })
  context.stroke()
  if (style.look === 'bun') {
    // Asas de luz.
    ;[-1, 1].forEach((side) => {
      context.fillStyle = withAlpha(style.power, 0.62)
      context.beginPath()
      context.moveTo(20, side * 14)
      context.quadraticCurveTo(-10, side * (92 + Math.sin(time * 5) * 13), -96, side * (100 + Math.sin(time * 5) * 20))
      context.quadraticCurveTo(-62, side * 74, -84, side * 60)
      context.quadraticCurveTo(-44, side * 50, -62, side * 32)
      context.quadraticCurveTo(-26, side * 28, -26, side * 12)
      context.fill()
    })
  }
}

function drawBeam(context: Context, x: number, y: number, toX: number, toY: number, color: string, power: number, time: number, scale: number) {
  const length = Math.hypot(toX - x, toY - y)
  context.save()
  context.translate(x, y)
  context.rotate(Math.atan2(toY - y, toX - x))
  context.lineCap = 'round'
  ;[[withAlpha(color, 0.3), 24], [withAlpha(color, 0.9), 11], ['#ffffff', 4]].forEach(([stroke, wide]) => {
    context.strokeStyle = String(stroke)
    context.lineWidth = Number(wide) * power * scale
    context.beginPath()
    for (let step = 0; step <= 18; step += 1) {
      const u = step / 18
      context.lineTo(length * u, Math.sin(u * 17 - time * 16) * 5 * scale * Math.sin(u * Math.PI))
    }
    context.stroke()
  })
  context.restore()
  // Estouro de quadrinho no ponto de impacto.
  context.save()
  context.translate(toX, toY)
  context.rotate(Math.sin(time * 5) * 0.2)
  context.fillStyle = INK
  drawStar(context, 0, 0, 47 * power * scale, 9, 0.6)
  context.fillStyle = color
  drawStar(context, 0, 0, 41 * power * scale, 9, 0.6)
  context.fillStyle = '#fffbe0'
  drawStar(context, 0, 0, 23 * power * scale, 9, 0.6)
  context.restore()
}

/** Desce em mergulho, bate no telhado, ergue-se e parte de novo. */
function drawLanding(context: Context, x: number, y: number, scale: number, clock: number, style: HeroStyle, time: number) {
  if (clock > 7.6) return
  const fall = clamp(clock / 0.75)
  const leave = clamp((clock - 5.8) / 1.5)
  const height = (1 - fall ** 2) * 640 + leave ** 2 * 860
  const impact = clock - 0.75
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  if (impact > 0 && impact < 1.5) {
    const u = impact / 1.5
    context.save()
    context.scale(1, 0.24)
    ;[0, 0.16, 0.32].forEach((delay, index) => {
      const ring = clamp((u - delay) / (1 - delay))
      if (ring <= 0) return
      context.strokeStyle = withAlpha(index === 1 ? '#ffffff' : style.power, (1 - ring) * 0.9)
      context.lineWidth = 26 * (1 - ring) + 3
      context.beginPath()
      context.arc(0, 0, 30 + (1 - (1 - ring) ** 3) * 330, 0, TAU)
      context.stroke()
    })
    context.restore()
    for (let chip = 0; chip < 16; chip += 1) {
      const angle = Math.PI + ((chip + 0.5) / 16) * Math.PI
      const reach = u * (130 + ((chip * 37) % 120))
      context.save()
      context.translate(Math.cos(angle) * reach * 1.5, Math.sin(angle) * reach * 1.1 + u * u * 190)
      context.rotate(u * 9 + chip)
      context.fillStyle = withAlpha(chip % 3 ? '#c25a86' : '#ffb27a', 1 - u)
      context.fillRect(-8, -6, 16, 12)
      context.restore()
    }
    for (let puff = 0; puff < 10; puff += 1) {
      const side = puff % 2 ? 1 : -1
      context.fillStyle = `rgba(255,205,170,${(1 - u) * 0.5})`
      context.beginPath()
      context.arc(side * (30 + u * (60 + puff * 22)), -10 - u * 26, 14 + u * 30, 0, TAU)
      context.fill()
    }
  }
  if (impact > 0 && leave < 0.05) {
    context.strokeStyle = withAlpha(INK, 0.75)
    context.lineWidth = 4
    context.beginPath()
    ;[[-60, -5], [-30, 7], [22, 8], [58, -4]].forEach(([cx, cy]) => {
      context.moveTo(0, 0)
      context.lineTo(cx * 0.5, cy)
      context.lineTo(cx, cy * 0.6)
    })
    context.stroke()
  }
  const rise = smoothstep((impact - 1.1) / 0.8)
  const settle = impact > 0 ? Math.exp(-impact * 6) * Math.cos(impact * 18) * 0.12 : 0
  const from = fall < 1 ? PROUD : LAND
  const pose: HeroPose = leave > 0
    ? { ...FLY, armR: [lerp(PROUD.armR[0], FLY.armR[0], leave), FLY.armR[1]] }
    : mixPose(from, PROUD, fall < 1 ? 0 : rise)
  const crouch = fall < 1 || leave > 0 ? 0 : 1 - rise
  context.translate(0, -height - 98 + crouch * 42)
  if (height > 40) {
    context.save()
    context.rotate(leave > 0 ? -Math.PI / 2 : Math.PI / 2)
    drawTrail(context, style, time)
    context.restore()
  }
  context.scale(1 + settle, 1 - settle)
  drawHero(context, style, pose, time)
  context.restore()
}

function mixPose(from: HeroPose, to: HeroPose, amount: number): HeroPose {
  const pair = (a: [number, number], b: [number, number]): [number, number] => [lerp(a[0], b[0], amount), lerp(a[1], b[1], amount)]
  return {
    lean: lerp(from.lean, to.lean, amount),
    armL: pair(from.armL, to.armL),
    armR: pair(from.armR, to.armR),
    legL: pair(from.legL, to.legL),
    legR: pair(from.legR, to.legR),
  }
}

/* ── Primeiro plano ───────────────────────────────────────────────────────── */

/** Folha de jornal com foto e colunas, sem texto legível. */
function paintPage(context: Context) {
  context.fillStyle = '#f3e6cf'
  context.beginPath()
  context.moveTo(-26, -34)
  context.quadraticCurveTo(0, -29, 25, -35)
  context.lineTo(27, 33)
  context.quadraticCurveTo(2, 28, -25, 35)
  context.closePath()
  context.fill()
  context.fillStyle = '#4a3b63'
  context.fillRect(-20, -27, 40, 6)
  context.fillStyle = '#b98a9a'
  context.fillRect(-20, -16, 22, 19)
  context.fillStyle = '#ffd98a'
  context.beginPath()
  context.arc(-9, -4, 6, Math.PI, 0)
  context.fill()
  context.fillStyle = 'rgba(74,59,99,0.5)'
  for (let line = 0; line < 5; line += 1) context.fillRect(6, -16 + line * 4.4, 14, 1.8)
  for (let line = 0; line < 5; line += 1) {
    context.fillRect(-20, 8 + line * 4.4, 18, 1.8)
    context.fillRect(3, 8 + line * 4.4, 17, 1.8)
  }
}

function drawSpeedLines(context: Context, { width, height }: LivingSceneViewport, time: number, alpha: number) {
  const reach = Math.hypot(width, height) * 0.6
  context.fillStyle = `rgba(255,248,214,${alpha})`
  context.beginPath()
  for (let line = 0; line < 46; line += 1) {
    const angle = (line / 46) * TAU + Math.sin(line * 7.7) * 0.05
    const inner = reach * (0.7 + 0.16 * Math.sin(line * 3.1 + time * 5))
    const wide = 0.008 + (line % 3) * 0.004
    context.moveTo(width / 2 + Math.cos(angle) * inner, height / 2 + Math.sin(angle) * inner)
    context.lineTo(width / 2 + Math.cos(angle - wide) * reach * 1.1, height / 2 + Math.sin(angle - wide) * reach * 1.1)
    context.lineTo(width / 2 + Math.cos(angle + wide) * reach * 1.1, height / 2 + Math.sin(angle + wide) * reach * 1.1)
  }
  context.fill()
}
