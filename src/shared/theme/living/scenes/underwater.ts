import { createFalling, createSprite, drawGlow, mapArt, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

/** Janelas acesas da pintura: u, v, raio. */
const LAMPS = [[0.094, 0.69, 110], [0.108, 0.24, 90], [0.955, 0.475, 80], [0.6, 0.86, 60], [0.645, 0.56, 44]] as const
/** Faróis dos submarinos pintados: u, v, comprimento do facho. */
const HEADLIGHTS = [[0.246, 0.777, 300], [0.278, 0.775, 320], [0.264, 0.528, 170], [0.277, 0.528, 180], [0.4425, 0.696, 150], [0.4505, 0.696, 160]] as const
const JELLY_COLORS = ['#ff9fe0', '#9fd8ff', '#c7a4ff', '#8ff5e0', '#ffb8a0']
const SCHOOLS = [
  { size: 7, color: '#0b4870', count: 70, center: 0.3, wander: 0.16, speed: 0.17, spread: 0.07 },
  { size: 10, color: '#a8ecff', count: 60, center: 0.56, wander: 0.24, speed: 0.21, spread: 0.075 },
  { size: 15, color: '#ffd37a', count: 32, center: 0.72, wander: 0.16, speed: 0.25, spread: 0.08 },
] as const

/** Cidade submersa: arraia, baleia, tartaruga, mergulhador, cardumes e algas na correnteza. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const schools = SCHOOLS.map((school, index) => ({
      ...school,
      phase: index * 2.1 + 0.6,
      fish: Array.from({ length: school.count }, (_, order) => ({
        lag: random() * 1.9,
        side: (random() + random() - 1) * 1.3,
        ring: order / school.count,
        phase: random() * TAU,
        size: 0.75 + random() * 0.5,
      })),
    }))
    const jellies = JELLY_COLORS.map((color, index) => ({
      color,
      x: [0.07, 0.35, 0.93, 0.7, 0.51][index],
      y: random(),
      size: 34 + random() * 34,
      phase: random() * TAU,
    }))
    const bubbles = Array.from({ length: 64 }, (_, index) => ({
      x: [0.05, 0.2, 0.47, 0.66, 0.95][index % 5] + (random() - 0.5) * 0.06,
      y: random(),
      size: 3 + random() ** 3 * 17,
      phase: random() * TAU,
    }))
    const kelp = Array.from({ length: 15 }, (_, index) => ({
      x: index < 6 ? -0.01 + index * 0.026 : index < 12 ? 1.01 - (index - 6) * 0.026 : 0.3 + (index - 12) * 0.2,
      tall: index < 12 ? 0.62 - (index % 6) * 0.075 + random() * 0.08 : 0.15 + random() * 0.07,
      phase: random() * TAU,
      tone: ['#03222c', '#05323a', '#084248'][index % 3],
    }))
    const snow = createFalling({
      random,
      count: 60,
      speed: [0.006, 0.02],
      size: [0.4, 1.2],
      wind: 0.008,
      draw(context) {
        context.fillStyle = 'rgba(205,245,255,0.5)'
        context.fillRect(-1.5, -1.5, 3, 3)
      },
    })
    const shaft = createSprite(100, 400, (context) => paintBeam(context, '#d9fbff', 0.2), 1)
    const headlight = createSprite(100, 400, (context) => paintBeam(context, '#dff8ff', 0.06), 1)
    const bubble = createSprite(40, 40, paintBubble)

    let time = 0
    let swim = 0
    let sinceCorrect = 99
    let sinceWrong = 99
    let rush = 0
    let grand = 1

    return {
      resize() {},
      update(delta) {
        time += delta
        sinceCorrect += delta
        sinceWrong += delta
        rush *= Math.exp(-0.7 * delta)
        swim += delta * (1 + rush * 0.8)
        bubbles.forEach((item) => {
          item.y = wrap(item.y - delta * (0.07 + item.size * 0.007) * (1 + rush * 3))
        })
        jellies.forEach((jelly) => {
          const push = Math.max(0, Math.sin(time * 1.7 + jelly.phase))
          jelly.y = wrap(jelly.y - delta * (0.004 + push * 0.034))
        })
        snow.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') rush = Math.max(rush, 0.5)
        if (moment === 'wrong') {
          sinceWrong = 0
          rush = Math.max(rush, 0.3)
        }
        if (moment === 'correct' || moment === 'game-end') {
          sinceCorrect = 0
          rush = 1
          grand = moment === 'game-end' ? 1.8 : 1
          emitAudioEvent?.({ cue: 'ocean-accent', x: 0.5, intensity: 0.5 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport)
        const party = envelope(sinceCorrect, 0.9, 1.9 * grand, 1.3)

        drawWhalePass(context, viewport, swim, scale)
        drawShafts(context, viewport, shaft, time, party)

        LAMPS.forEach(([u, v, radius], index) => {
          const breath = 0.3 + Math.sin(time * (1.1 + index * 0.23) + index) * 0.1 + Math.sin(time * 5.3 + index * 3) * 0.03
          drawGlow(context, art.x(u), art.y(v), radius * art.scale * 1.3, '#ffae52', breath + party * 0.25)
        })
        HEADLIGHTS.forEach(([u, v, length], index) => {
          const pair = Math.floor(index / 2)
          const x = art.x(u)
          const y = art.y(v)
          const size = (length * art.scale * 1.25) / 400
          const angle = Math.sin(time * (0.42 + pair * 0.13) + pair * 2) * 0.62 + (index % 2 ? -0.1 : 0.1)
          headlight(context, x - Math.sin(angle) * size * 200, y + Math.cos(angle) * size * 200, size, angle, 0.6, 1.3)
          drawGlow(context, x, y, length * 0.13 * art.scale, '#d6f6ff', 0.8)
        })

        drawSchool(context, viewport, schools[0], swim, party, scale)
        jellies.slice(0, viewport.density < 0.7 ? 3 : 5).forEach((jelly) => {
          drawJelly(context, jelly.x * width + Math.sin(time * 0.23 + jelly.phase) * 34, lerp(-0.16, 1.14, jelly.y) * height, jelly.size * scale, time * 1.7 + jelly.phase, jelly.color, party)
        })
        drawSchool(context, viewport, schools[1], swim, party, scale)
        drawTurtlePass(context, viewport, swim, scale)
        drawMantaPass(context, viewport, swim, sinceCorrect, scale)
        drawMantaBallet(context, viewport, sinceCorrect, scale)
        drawDiverPass(context, viewport, swim, sinceCorrect, sinceWrong, scale, headlight, bubble)
        drawSchool(context, viewport, schools[2], swim, party, scale)

        const visible = Math.round(bubbles.length * viewport.density)
        bubbles.slice(0, visible).forEach((item, index) => {
          const alpha = index % 2 ? party : 1
          if (alpha <= 0) return
          const x = item.x * width + Math.sin(time * 2.1 + item.phase) * (5 + item.size) * scale
          bubble(context, x, lerp(-0.05, 1.05, item.y) * height, (item.size / 18) * scale * (1.25 - item.y * 0.5), 0, 0.85 * alpha, 1 + Math.sin(time * 5 + item.phase) * 0.08)
        })
        snow.draw(context, viewport)
        kelp.forEach((plant) => drawKelp(context, plant.x * width, height + 12, plant.tall * height, plant.phase, plant.tone, time, scale, rush))
      },
    }
  },
}

/** Sobe, mantém e desce entre 0 e 1. */
function envelope(age: number, rise: number, hold: number, fall: number) {
  return smoothstep(age / rise) * (1 - smoothstep((age - rise - hold) / fall))
}

/** Travessia de fora a fora da tela, alternando o sentido a cada volta. */
function crossing(time: number, period: number, share: number, offset: number) {
  const turn = (time + offset) / period
  const cycle = Math.floor(turn)
  return { cycle, direction: cycle % 2 ? -1 : 1, progress: (turn - cycle) / share }
}

/** Facho de 100 × 400 com o topo estreito e as bordas macias. */
function paintBeam(context: Context, color: string, mouth: number) {
  for (let index = 0; index < 12; index += 1) {
    const spread = 1 - index / 12
    const gradient = context.createLinearGradient(0, -200, 0, 200)
    gradient.addColorStop(0, withAlpha(color, 0.12))
    gradient.addColorStop(0.35, withAlpha(color, 0.06))
    gradient.addColorStop(1, withAlpha(color, 0))
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(-50 * mouth * spread, -200)
    context.lineTo(50 * mouth * spread, -200)
    context.lineTo(50 * spread, 200)
    context.lineTo(-50 * spread, 200)
    context.fill()
  }
}

function paintBubble(context: Context) {
  const gradient = context.createRadialGradient(-4, -5, 2, 0, 0, 17)
  gradient.addColorStop(0, 'rgba(230,255,255,0.05)')
  gradient.addColorStop(0.75, 'rgba(150,230,255,0.14)')
  gradient.addColorStop(1, 'rgba(225,252,255,0.75)')
  context.fillStyle = gradient
  context.beginPath()
  context.arc(0, 0, 17, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,0.9)'
  context.lineWidth = 2.6
  context.lineCap = 'round'
  context.beginPath()
  context.arc(0, 0, 12, Math.PI * 1.08, Math.PI * 1.42)
  context.stroke()
}

function drawShafts(context: Context, viewport: LivingSceneViewport, shaft: ReturnType<typeof createSprite>, time: number, party: number) {
  const { width, height } = viewport
  const art = mapArt(viewport)
  const x = art.x(0.57)
  const y = art.y(-0.12)
  const size = (Math.hypot(width, height) * 1.05) / 400
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let index = 0; index < 8; index += 1) {
    const angle = (index - 3.5) * 0.23 + Math.sin(time * 0.17 + index * 1.7) * 0.11
    const alpha = 0.34 + Math.sin(time * (0.4 + (index % 3) * 0.13) + index * 2.2) * 0.28 + party * 0.22
    const thin = 0.45 + ((index * 5) % 4) * 0.2
    shaft(context, x - Math.sin(angle) * size * 200, y + Math.cos(angle) * size * 200, size, angle, alpha, thin)
  }
  context.restore()
}

type School = { size: number; color: string; center: number; wander: number; speed: number; spread: number; phase: number; fish: Array<{ lag: number; side: number; ring: number; phase: number; size: number }> }

/** Cada peixe repete o caminho do líder com atraso, então a curva corre pelo cardume. */
function drawSchool(context: Context, { width, height, density }: LivingSceneViewport, school: School, time: number, party: number, scale: number) {
  const pathX = (at: number) => width * (0.5 + 0.63 * Math.sin(at * school.speed + school.phase))
  const pathY = (at: number) => height * (school.center + school.wander * Math.sin(at * school.speed * 2.3 + school.phase * 1.7))
  const count = Math.round(school.fish.length * (0.4 + density * 0.6))
  context.fillStyle = school.color
  context.beginPath()
  for (let index = 0; index < count; index += 1) {
    const fish = school.fish[index]
    const at = time - fish.lag
    let x = pathX(at)
    let y = pathY(at)
    let headingX = pathX(at + 0.1) - x
    let headingY = pathY(at + 0.1) - y
    const norm = Math.hypot(headingX, headingY) || 1
    headingX /= norm
    headingY /= norm
    const breath = school.spread * height * (1 + Math.sin(time * 0.5 + school.phase) * 0.35)
    x += -headingY * fish.side * breath * 0.7
    y += (Math.abs(headingX) * 0.7 + 0.45) * fish.side * breath + Math.sin(time * 1.4 + fish.phase) * 4 * scale
    if (party > 0) {
      const angle = fish.ring * TAU + time * 0.9 + school.phase
      const radius = 0.8 + fish.side * 0.12
      x = lerp(x, width * 0.5 + Math.cos(angle) * width * 0.52 * radius, party)
      y = lerp(y, height * 0.5 + Math.sin(angle) * height * 0.52 * radius, party)
      headingX = lerp(headingX, -Math.sin(angle), party)
      headingY = lerp(headingY, Math.cos(angle), party)
      const turned = Math.hypot(headingX, headingY) || 1
      headingX /= turned
      headingY /= turned
    }
    const length = school.size * fish.size * scale * (1 + party * 0.5)
    const wag = Math.sin(time * 9 + fish.phase) * 0.28
    const move = (a: number, b: number) => [x + (a * headingX - b * headingY) * length, y + (a * headingY + b * headingX) * length] as const
    const nose = move(1, 0)
    const back = move(0.2, -0.55)
    const waist = move(-0.65, wag * 0.3)
    const finA = move(-1.2, -0.4 + wag)
    const finB = move(-1.2, 0.4 + wag)
    const belly = move(0.2, 0.55)
    context.moveTo(nose[0], nose[1])
    context.quadraticCurveTo(back[0], back[1], waist[0], waist[1])
    context.lineTo(finA[0], finA[1])
    context.lineTo(finB[0], finB[1])
    context.lineTo(waist[0], waist[1])
    context.quadraticCurveTo(belly[0], belly[1], nose[0], nose[1])
  }
  context.fill()
}

function drawWhalePass(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  const { progress, direction, cycle } = crossing(time, 34, 0.86, 21)
  if (progress > 1) return
  const length = 620 * scale
  const phase = time * 1.05
  const x = lerp(-length * 0.7, width + length * 0.7, progress)
  context.save()
  context.translate(direction > 0 ? x : width - x, height * (0.36 + (cycle % 3) * 0.07) + Math.sin(phase) * 9 * scale)
  context.scale(direction * length, length)
  context.rotate(Math.cos(phase) * 0.03 - 0.03)
  const spine = (u: number) => Math.sin(phase - u * 2.4) * 0.06 * u ** 1.6
  const outline = (side: number, from: number, to: number) => {
    for (let step = 0; step <= 16; step += 1) {
      const u = lerp(from, to, step / 16) ** 1.8
      const body = Math.sin(Math.PI * clamp(u * 0.985) ** 0.6) ** 0.62
      context.lineTo(0.5 - u, spine(u) + side * ((side < 0 ? 0.07 : 0.1) * body + 0.009 * Math.min(1, u * 9)))
    }
  }
  context.beginPath()
  outline(-1, 0, 1)
  outline(1, 1, 0)
  context.closePath()
  const skin = context.createLinearGradient(0, -0.09, 0, 0.12)
  skin.addColorStop(0, 'rgba(20,104,152,0.85)')
  skin.addColorStop(0.55, 'rgba(8,66,112,0.82)')
  skin.addColorStop(1, 'rgba(70,160,196,0.7)')
  context.fillStyle = skin
  context.fill()
  context.strokeStyle = 'rgba(140,215,240,0.3)'
  context.lineWidth = 0.003
  for (let groove = 0; groove < 5; groove += 1) {
    context.beginPath()
    context.moveTo(0.46 - groove * 0.012, 0.028 + groove * 0.012)
    context.quadraticCurveTo(0.3, 0.05 + groove * 0.013, 0.13, 0.05 + groove * 0.009)
    context.stroke()
  }
  context.fillStyle = 'rgba(8,62,106,0.9)'
  const tail = spine(1)
  const beat = Math.cos(phase - 2.4)
  context.beginPath()
  context.moveTo(-0.46, tail)
  context.quadraticCurveTo(-0.53, tail - 0.05 - beat * 0.03, -0.62, tail - 0.075 - beat * 0.05)
  context.quadraticCurveTo(-0.575, tail - 0.01, -0.56, tail)
  context.quadraticCurveTo(-0.575, tail + 0.02, -0.6, tail + 0.05 - beat * 0.05)
  context.quadraticCurveTo(-0.52, tail + 0.03, -0.46, tail)
  context.moveTo(-0.13, -0.05)
  context.quadraticCurveTo(-0.2, -0.105, -0.24, -0.095)
  context.lineTo(-0.23, -0.035)
  context.fill()
  context.save()
  context.translate(0.2, 0.06)
  context.rotate(0.5 + Math.sin(phase * 0.8) * 0.28)
  context.beginPath()
  context.moveTo(0.03, 0)
  context.quadraticCurveTo(-0.02, 0.14, -0.13, 0.23)
  context.quadraticCurveTo(-0.11, 0.1, -0.05, -0.01)
  context.fill()
  context.restore()
  context.fillStyle = 'rgba(220,250,255,0.7)'
  context.beginPath()
  context.arc(0.355, 0.012, 0.0055, 0, TAU)
  context.fill()
  context.restore()
}

function drawMantaPass(context: Context, { width, height }: LivingSceneViewport, time: number, sinceCorrect: number, scale: number) {
  const { progress, direction, cycle } = crossing(time, 23, 0.9, 6)
  if (progress > 1) return
  const size = 250 * scale
  const travel = lerp(-size * 1.7, width + size * 1.7, progress)
  // Na comemoração ela dá uma cambalhota, como as arraias fazem de verdade.
  const loop = smoothstep(sinceCorrect / 2.8) * TAU
  const glide = Math.sin(progress * 5.2 + cycle)
  const x = travel + Math.sin(loop) * size * 0.5
  const y = height * (0.36 + (cycle % 3) * 0.13) + glide * height * 0.09 - (1 - Math.cos(loop)) * size * 0.45
  context.save()
  context.translate(direction > 0 ? x : width - x, y)
  context.scale(direction, 1)
  context.rotate(Math.cos(progress * 5.2 + cycle) * 0.16 - loop)
  drawManta(context, size, time * 2.1)
  context.restore()
}

/** Três arraias sobem dançando quando alguém acerta. */
function drawMantaBallet(context: Context, { width, height }: LivingSceneViewport, age: number, scale: number) {
  for (let index = 0; index < 3; index += 1) {
    const rise = (age - index * 0.35) / 4
    if (rise < 0 || rise > 1) continue
    const size = [130, 175, 120][index] * scale
    const turn = rise * 5 + index * 2
    context.save()
    context.translate(width * (0.24 + index * 0.27) + Math.sin(turn) * width * 0.07, lerp(height + size, -size * 1.4, 1 - (1 - rise) ** 1.35))
    context.rotate(-Math.PI / 2 + Math.cos(turn) * 0.5)
    drawManta(context, size, age * 4.4 + index)
    context.restore()
  }
}

const ramp = (from: readonly number[], to: readonly number[]) => Array.from({ length: 24 }, (_, index) => `rgb(${from.map((value, channel) => Math.round(lerp(value, to[channel], index / 23))).join(',')})`)
const MANTA_BACK = ramp([5, 38, 66], [42, 132, 170])
const MANTA_BELLY = ramp([30, 104, 142], [196, 236, 244])

/** Asas em malha: cada faixa bate com atraso em relação ao corpo e mostra o ventre claro ao virar. */
function drawManta(context: Context, size: number, phase: number) {
  const lift = (a: number) => Math.sin(phase - a * 1.25) * 0.46 * a ** 1.35 + 0.05 * a
  const point = (forward: number, span: number, height: number) => [(forward + span * 0.24) * size, (span * 0.5 - height) * size] as const
  const lead = (a: number) => 0.36 - 0.6 * a ** 1.75
  const trail = (a: number) => lerp(-0.42, -0.25, a) + 0.14 * Math.sin(Math.PI * a)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  context.strokeStyle = '#0b2f4a'
  context.lineWidth = size * 0.018
  context.beginPath()
  context.moveTo(-size * 0.38, 0)
  for (let step = 1; step <= 10; step += 1) {
    context.lineTo(-size * (0.38 + step * 0.085), Math.sin(phase * 0.8 - step * 0.55) * size * 0.007 * step)
  }
  context.stroke()

  const strips = 14
  ;[-1, 1].forEach((side) => {
    for (let index = 0; index < strips; index += 1) {
      const a = index / strips
      const b = (index + 1) / strips
      const p1 = point(lead(a), side * a, lift(a))
      const p2 = point(lead(b), side * b, lift(b))
      const p3 = point(trail(b), side * b, lift(b))
      const p4 = point(trail(a), side * a, lift(a))
      const slope = (lift(b) - lift(a)) * strips
      const under = side > 0 ? slope > 0.5 : slope < -0.5
      const light = clamp(0.4 - side * slope * 0.35 + a * 0.12)
      const tone = (under ? MANTA_BELLY : MANTA_BACK)[Math.floor(light * 23)]
      context.fillStyle = tone
      context.strokeStyle = tone
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(p1[0], p1[1])
      context.lineTo(p2[0], p2[1])
      context.lineTo(p3[0], p3[1])
      context.lineTo(p4[0], p4[1])
      context.closePath()
      context.fill()
      context.stroke()
    }
    context.strokeStyle = 'rgba(150,232,255,0.6)'
    context.lineWidth = size * 0.009
    context.beginPath()
    for (let index = 0; index <= strips; index += 1) {
      const a = index / strips
      const [x, y] = point(lead(a), side * a, lift(a))
      if (index) context.lineTo(x, y)
      else context.moveTo(x, y)
    }
    context.stroke()
    context.fillStyle = 'rgba(205,240,250,0.4)'
    context.beginPath()
    const [root, edge, tip, inner] = [[0.2, 0.1], [0.22, 0.3], [0.06, 0.48], [0.06, 0.2]].map(([forward, a]) => point(forward, side * a, lift(a)))
    context.moveTo(root[0], root[1])
    context.quadraticCurveTo(edge[0], edge[1], tip[0], tip[1])
    context.quadraticCurveTo(inner[0], inner[1], root[0], root[1])
    context.fill()
  })

  const body = context.createLinearGradient(0, -size * 0.1, 0, size * 0.1)
  body.addColorStop(0, '#2d7296')
  body.addColorStop(0.45, '#12486a')
  body.addColorStop(1, '#0a3350')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(size * 0.36, -size * 0.07)
  context.quadraticCurveTo(size * 0.4, 0, size * 0.36, size * 0.07)
  context.quadraticCurveTo(0, size * 0.13, -size * 0.42, size * 0.012)
  context.lineTo(-size * 0.42, -size * 0.012)
  context.quadraticCurveTo(0, -size * 0.13, size * 0.36, -size * 0.07)
  context.fill()
  ;[-1, 1].forEach((side) => {
    context.strokeStyle = side < 0 ? '#0a2d48' : '#12476b'
    context.lineWidth = size * 0.042
    context.beginPath()
    context.moveTo(size * 0.32, side * size * 0.055)
    context.quadraticCurveTo(size * 0.46, side * size * 0.085, size * (0.5 + Math.sin(phase * 0.7) * 0.015), side * size * 0.035 + size * 0.03)
    context.stroke()
  })
  context.fillStyle = '#d9f6ff'
  context.beginPath()
  context.arc(size * 0.31, size * 0.066, size * 0.011, 0, TAU)
  context.fill()
}

function drawTurtlePass(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  const { progress, direction, cycle } = crossing(time, 31, 0.92, 15)
  if (progress > 1) return
  const size = 120 * scale
  const stroke = time * 1.5
  const travel = lerp(-size * 1.4, width + size * 1.4, progress + Math.sin(stroke) * 0.004)
  context.save()
  context.translate(direction < 0 ? travel : width - travel, height * (0.68 - progress * 0.3 + (cycle % 2) * 0.1) + Math.sin(stroke) * 8 * scale)
  context.scale(-direction * size, size)
  context.rotate(-0.16 + Math.sin(stroke) * 0.04)
  const flipper = (x: number, y: number, angle: number, length: number, breadth: number, color: string) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-breadth, 0)
    context.quadraticCurveTo(-breadth * 1.5, length * 0.6, -breadth * 2.4, length)
    context.quadraticCurveTo(breadth * 1.2, length * 0.75, breadth, 0)
    context.fill()
    context.restore()
  }
  const beat = Math.sin(stroke)
  flipper(0.33, -0.12, Math.PI + 0.5 - beat * 0.65, 0.58, 0.1, '#2f6b56')
  flipper(-0.42, -0.1, Math.PI * 0.72 + beat * 0.2, 0.26, 0.07, '#2f6b56')
  context.fillStyle = '#7fb77a'
  context.beginPath()
  context.ellipse(0.66, -0.05, 0.17, 0.115, 0.1, 0, TAU)
  context.rect(0.38, -0.1, 0.2, 0.15)
  context.fill()
  context.fillStyle = '#d8c98a'
  context.beginPath()
  context.ellipse(0, 0.07, 0.53, 0.25, 0, 0, TAU)
  context.fill()
  const shell = context.createLinearGradient(0, -0.4, 0, 0.2)
  shell.addColorStop(0, '#b9a25a')
  shell.addColorStop(0.5, '#6d7440')
  shell.addColorStop(1, '#2a4a3c')
  context.fillStyle = shell
  context.beginPath()
  context.moveTo(-0.58, 0.1)
  context.bezierCurveTo(-0.46, -0.36, 0.34, -0.46, 0.52, 0.02)
  context.quadraticCurveTo(0.2, 0.22, -0.58, 0.1)
  context.fill()
  context.strokeStyle = 'rgba(30,48,34,0.65)'
  context.lineWidth = 0.018
  context.beginPath()
  context.moveTo(-0.5, 0)
  context.quadraticCurveTo(0, -0.06, 0.48, -0.06)
  ;[-0.3, -0.06, 0.18, 0.36].forEach((x) => {
    context.moveTo(x, -0.31 + Math.abs(x) * 0.36)
    context.lineTo(x + 0.04, -0.05)
    context.lineTo(x - 0.03, 0.12)
  })
  context.stroke()
  flipper(0.34, 0.06, 0.45 + beat * 0.75, 0.66, 0.11, '#6ba56f')
  flipper(-0.44, 0.08, 0.85 - beat * 0.25, 0.28, 0.07, '#5c9866')
  context.fillStyle = '#0d1f1c'
  context.beginPath()
  context.arc(0.72, -0.08, 0.022, 0, TAU)
  context.fill()
  context.strokeStyle = '#3d6b4c'
  context.beginPath()
  context.moveTo(0.82, -0.01)
  context.quadraticCurveTo(0.76, 0.02, 0.7, 0)
  context.stroke()
  context.restore()
}

function drawJelly(context: Context, x: number, y: number, size: number, phase: number, color: string, party: number) {
  const squeeze = Math.sin(phase)
  const wide = size * (1 - squeeze * 0.17)
  const tall = size * (0.86 + squeeze * 0.14)
  drawGlow(context, x, y, size * 2.3, color, 0.34 + party * 0.35)
  context.lineCap = 'round'
  context.strokeStyle = withAlpha(color, 0.55)
  for (let index = 0; index < 7; index += 1) {
    const root = (index / 6 - 0.5) * 1.5
    const thick = index % 3 === 1
    context.lineWidth = size * (thick ? 0.1 : 0.028)
    context.beginPath()
    context.moveTo(x + root * wide, y + tall * 0.12)
    const reach = size * (thick ? 1.7 : 2.7) * (1 + squeeze * 0.12)
    for (let step = 1; step <= 7; step += 1) {
      const v = step / 7
      context.lineTo(x + root * wide * (1 - v * 0.35) + Math.sin(phase - v * 4.2 + index) * size * 0.2 * v, y + tall * 0.12 + reach * v)
    }
    context.stroke()
  }
  const bell = context.createRadialGradient(x - wide * 0.25, y - tall * 0.55, 0, x, y - tall * 0.2, size * 1.15)
  bell.addColorStop(0, 'rgba(255,255,255,0.9)')
  bell.addColorStop(0.35, withAlpha(color, 0.6))
  bell.addColorStop(1, withAlpha(shade(color, -0.3), 0.42))
  context.fillStyle = bell
  context.beginPath()
  context.moveTo(x - wide, y + tall * 0.12)
  context.bezierCurveTo(x - wide * 1.02, y - tall * 1.18, x + wide * 1.02, y - tall * 1.18, x + wide, y + tall * 0.12)
  for (let scallop = 0; scallop < 6; scallop += 1) {
    const from = 1 - scallop / 3
    context.quadraticCurveTo(x + wide * (from - 1 / 6), y + tall * (0.32 - squeeze * 0.08), x + wide * (from - 1 / 3), y + tall * 0.12)
  }
  context.fill()
}

function drawDiverPass(
  context: Context,
  { width, height }: LivingSceneViewport,
  time: number,
  sinceCorrect: number,
  sinceWrong: number,
  scale: number,
  beam: ReturnType<typeof createSprite>,
  bubble: ReturnType<typeof createSprite>,
) {
  const { progress, direction, cycle } = crossing(time, 27, 0.94, 11)
  if (progress > 1) return
  const size = 125 * scale
  const travel = lerp(-size * 3.4, width + size * 1.8, progress)
  const cheer = envelope(sinceCorrect, 0.4, 2, 0.6)
  const shrug = envelope(sinceWrong, 0.3, 0.9, 0.5)
  const x = direction > 0 ? travel : width - travel
  const y = height * (0.83 - (cycle % 2) * 0.42) + Math.sin(time * 0.9) * 14 * scale - cheer * 34 * scale

  context.save()
  context.translate(x, y)
  context.scale(direction, 1)
  // Na comemoração ele dá um giro completo com os braços abertos.
  context.rotate(-0.08 + Math.sin(time * 0.9) * 0.05 - smoothstep(sinceCorrect / 1.7) * TAU)
  const sweep = Math.sin(time * 0.8) * 0.16
  beam(context, size * (0.98 + 1.35 * Math.cos(sweep)), size * (0.2 + 1.35 * Math.sin(sweep)), (size * 2.7) / 400, sweep - Math.PI / 2, 0.75 * (1 - cheer), 1.4)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const bone = (points: ReadonlyArray<readonly [number, number]>, breadth: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = breadth * size
    context.beginPath()
    points.forEach(([px, py], index) => (index ? context.lineTo(px * size, py * size) : context.moveTo(px * size, py * size)))
    context.stroke()
  }
  const leg = (phase: number, color: string, fin: string) => {
    const kick = Math.sin(phase) * 0.17
    const knee = [-0.42, 0.02 + kick * 0.7] as const
    const ankle = [-0.72, 0.03 + Math.sin(phase - 0.7) * 0.2] as const
    const tip = [-1.12, 0.05 + Math.sin(phase - 1.7) * 0.32] as const
    bone([[-0.14, 0.02], knee, ankle], 0.115, color)
    context.fillStyle = fin
    context.beginPath()
    context.moveTo(ankle[0] * size, (ankle[1] - 0.045) * size)
    context.quadraticCurveTo(-0.92 * size, (ankle[1] - 0.09) * size, tip[0] * size, (tip[1] - 0.09) * size)
    context.lineTo((tip[0] + 0.02) * size, (tip[1] + 0.09) * size)
    context.quadraticCurveTo(-0.9 * size, (ankle[1] + 0.08) * size, ankle[0] * size, (ankle[1] + 0.045) * size)
    context.fill()
  }
  const lift = Math.max(cheer, shrug * 0.8)
  leg(time * 5 + Math.PI, '#0c2733', '#c98a1f')
  bone([[0.34, 0.05], [lerp(0.5, 0.42, lift), lerp(0.18, -0.12, lift)], [lerp(0.76, 0.6, lift), lerp(0.2, -0.36, lift)]], 0.08, '#0c2733')
  leg(time * 5, '#173c4b', '#ffbf3f')
  bone([[-0.12, 0.02], [0.32, 0.01]], 0.24, '#173c4b')
  bone([[-0.1, 0.05], [0.3, 0.06]], 0.05, '#ff7a45')
  bone([[-0.12, -0.17], [0.24, -0.18]], 0.15, '#ffcf52')
  bone([[-0.1, -0.2], [0.22, -0.21]], 0.03, '#fff0b8')
  bone([[0.27, -0.18], [0.42, -0.2], [0.55, -0.02]], 0.03, '#0b1a22')
  context.fillStyle = '#173c4b'
  context.beginPath()
  context.arc(size * 0.5, -size * 0.05, size * 0.135, 0, TAU)
  context.fill()
  context.fillStyle = '#e8b48c'
  context.beginPath()
  context.ellipse(size * 0.555, -size * 0.03, size * 0.075, size * 0.1, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#bff4ff'
  context.strokeStyle = '#ff7a45'
  context.lineWidth = size * 0.03
  context.beginPath()
  context.ellipse(size * 0.6, -size * 0.07, size * 0.05, size * 0.07, 0, 0, TAU)
  context.fill()
  context.stroke()
  const hand = [lerp(0.86, 0.68, lift), lerp(0.18, 0.42, lift)] as const
  bone([[0.3, 0.04], [lerp(0.52, 0.5, lift), lerp(0.24, 0.24, lift)], hand], 0.09, '#1f4c5d')
  bone([hand, [hand[0] + 0.1, hand[1] + 0.01]], 0.07, '#ffcf52')
  context.restore()

  const exhale = wrap(time, 2.6)
  for (let index = 0; index < 9; index += 1) {
    const age = exhale - index * 0.08 + (index > 5 ? 2.6 : 0)
    if (age < 0 || age > 2.6) continue
    const big = 1 + shrug * 1.4
    bubble(context, x + direction * size * 0.55 + Math.sin(age * 5 + index) * 9 * scale, y - size * 0.1 - age * 88 * scale, (0.24 + (index % 3) * 0.12 + age * 0.1) * scale * big, 0, 1 - age / 2.6)
  }
}

function drawKelp(context: Context, x: number, base: number, tall: number, phase: number, tone: string, time: number, scale: number, rush: number) {
  const bend = (v: number) => (Math.sin(time * 0.75 + phase - v * 2.1) * (0.11 + rush * 0.07) + Math.sin(time * 0.31 + phase) * 0.05) * tall * v ** 1.4
  const joints = Math.max(5, Math.round(tall / (30 * scale)))
  context.strokeStyle = tone
  context.lineCap = 'round'
  context.lineWidth = 5 * scale
  context.beginPath()
  context.moveTo(x, base)
  for (let step = 1; step <= joints; step += 1) context.lineTo(x + bend(step / joints), base - (tall * step) / joints)
  context.stroke()
  const leaves = (color: string, slim: number) => {
    context.fillStyle = color
    context.beginPath()
    for (let step = 1; step <= joints; step += 1) {
      const v = step / joints
      const px = x + bend(v)
      const py = base - tall * v
      const side = step % 2 ? 1 : -1
      const length = 66 * scale * (1.15 - v * 0.6)
      const droop = Math.sin(time * 1.3 + phase - v * 4) * 0.28
      const tipX = px + side * length * Math.cos(droop - 0.8)
      const tipY = py + length * Math.sin(droop - 0.8)
      context.moveTo(px, py)
      context.quadraticCurveTo(px + side * length * 0.35, py - length * (0.42 * slim + 0.1), tipX, tipY)
      context.quadraticCurveTo(px + side * length * 0.5, py + length * (0.3 * slim - 0.12), px, py)
    }
    context.fill()
  }
  leaves(tone, 1)
  leaves(withAlpha('#3fc4b4', 0.2), 0.3)
}
