import { createSprite, drawGlow, mapArt, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Point = readonly [number, number]

const VIOLET = '#a78bfa'
const CYAN = '#4cc9ff'
const GOLD = '#ffc861'

/** Portal pintado, de onde saem as rotas e tudo o que vem na nossa direção. */
const GATE: Point = [735, 421]

/** Rotas de energia da pintura, do portal até a borda, e quantas naves passam por elas. */
const LANES: ReadonlyArray<{ color: string; points: readonly Point[] }> = [
  { color: '#c77dff', points: [[728, 424], [740, 486], [692, 565], [592, 640], [446, 736], [300, 826], [150, 915]] },
  { color: '#5b9dff', points: [[688, 424], [697, 474], [658, 542], [562, 602], [400, 682], [214, 750], [40, 800]] },
  { color: '#8f6dff', points: [[616, 392], [635, 432], [588, 500], [478, 556], [280, 592], [0, 606], [-90, 607]] },
  { color: GOLD, points: [[768, 446], [840, 512], [916, 575], [1040, 660], [1180, 746], [1336, 832], [1480, 905]] },
  { color: CYAN, points: [[776, 440], [900, 500], [1080, 570], [1300, 621], [1540, 659], [1700, 676]] },
  { color: '#7f8cff', points: [[430, 326], [510, 344], [590, 366], [660, 396], [716, 416]] },
]

/** Curva suave pelos pontos, com distância acumulada para andar em velocidade constante. */
function traceLane(points: readonly Point[]) {
  const trail: Array<{ x: number; y: number; at: number }> = [{ x: points[0][0], y: points[0][1], at: 0 }]
  for (let index = 0; index < points.length - 1; index += 1) {
    const before = points[Math.max(0, index - 1)]
    const from = points[index]
    const to = points[index + 1]
    const after = points[Math.min(points.length - 1, index + 2)]
    for (let step = 1; step <= 10; step += 1) {
      const t = step / 10
      const mix = (axis: 0 | 1) => 0.5 * (2 * from[axis] + (to[axis] - before[axis]) * t + (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * t * t + (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * t ** 3)
      const last = trail[trail.length - 1]
      const x = mix(0)
      const y = mix(1)
      trail.push({ x, y, at: last.at + Math.hypot(x - last.x, y - last.y) })
    }
  }
  const length = trail[trail.length - 1].at
  return (u: number): Point => {
    const goal = clamp(u) * length
    let index = 1
    while (index < trail.length - 1 && trail[index].at < goal) index += 1
    const a = trail[index - 1]
    const b = trail[index]
    const t = (goal - a.at) / (b.at - a.at)
    return [lerp(a.x, b.x, t), lerp(a.y, b.y, t)]
  }
}
type Lane = { color: string; place: (u: number) => Point }

type Traffic = { lane: number; at: number; speed: number; inbound: boolean; kind: number }
type Rock = { angle: number; reach: number; at: number; speed: number; size: number; spin: number; shape: number[] }

/** Viagem pela cabine: rotas de luz, baleias cósmicas, cometas e os instrumentos acesos. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const lanes: Lane[] = LANES.map(({ color, points }) => ({ color, place: traceLane(points) }))
    const craft = [createSprite(150, 190, (context) => paintCraft(context, '#8f7bff', '#ffb84d')), createSprite(150, 190, (context) => paintCraft(context, '#35b6e8', '#7fe3ff'))]
    const pulses = Array.from({ length: 34 }, (_, index) => ({ lane: index % 6, at: random(), speed: 0.13 + random() * 0.09, size: 0.7 + random() * 0.6 }))
    const traffic: Traffic[] = Array.from({ length: 6 }, (_, index) => ({ lane: index % 5, at: (index * 0.29 + random() * 0.1) % 1, speed: 0.085 + random() * 0.03, inbound: index % 3 === 1, kind: index % 2 }))
    const rocks: Rock[] = Array.from({ length: 15 }, (_, index) => ({
      angle: (index / 15) * TAU + random() * 0.35, reach: 0.5 + random() * 0.8, at: random(), speed: 0.045 + random() * 0.03,
      size: 0.6 + random() * 0.8, spin: (random() - 0.5) * 1.3, shape: Array.from({ length: 10 }, () => 0.72 + random() * 0.34),
    }))
    const stars = Array.from({ length: 110 }, () => ({ angle: random() * TAU, at: random(), speed: 0.1 + random() * 0.16, tint: random() }))
    const spots = Array.from({ length: 30 }, () => ({ s: 0.06 + random() * 0.72, v: random() * 1.5 - 0.85, phase: random() * TAU, size: 0.5 + random() }))
    const ringGrains = Array.from({ length: 70 }, () => ({ at: random(), lane: random(), speed: 0.012 + random() * 0.01 }))

    let time = 0
    let warp = 0
    let warpGoal = 0
    let warpHold = 0
    let joy = 0
    let song = 9
    let bump = 9
    let comet = 0.15
    let nextComet = 9
    let astronaut = -1
    let nextAstronaut = 5
    let whale = 0.17
    let whaleFacing: 1 | -1 = 1

    return {
      resize() {},
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4)
        song += delta
        bump += delta
        warpHold -= delta
        if (warpHold <= 0) warpGoal = 0
        // Entra e sai devagar: nada de clarão.
        warp += (warpGoal - warp) * (1 - Math.exp(-(warpGoal > warp ? 1.5 : 0.8) * delta))
        const rush = 1 + warp * 2.4 + joy * 0.8

        pulses.forEach((pulse) => { pulse.at = wrap(pulse.at + pulse.speed * rush * delta) })
        traffic.forEach((ship) => {
          ship.at += ship.speed * (1 + joy * 0.7) * delta
          if (ship.at > 1.08) {
            ship.at = -0.04
            ship.lane = Math.floor(random() * 5)
            ship.inbound = random() < 0.35
          }
        })
        rocks.forEach((rock) => {
          rock.at += rock.speed * rush * delta
          if (rock.at > 1) {
            rock.at -= 1
            rock.angle = random() * TAU
          }
        })
        stars.forEach((star) => { star.at = wrap(star.at + star.speed * (0.55 + warp * 1.6 + joy * 0.5) * delta) })

        whale += delta / 34
        if (whale > 1) {
          whale = 0
          whaleFacing = whaleFacing === 1 ? -1 : 1
          emitAudioEvent?.({ cue: 'ocean-accent', x: whaleFacing > 0 ? 0.1 : 0.9, intensity: 0.4 })
        }
        if (comet < 1) comet += delta / 5.5
        nextComet -= delta
        if (nextComet <= 0) {
          comet = 0
          nextComet = 12 + random() * 6
          emitAudioEvent?.({ cue: 'flyby', x: 0.7, intensity: 0.35 })
        }
        if (astronaut >= 0) {
          astronaut += delta / 15
          if (astronaut > 1) {
            astronaut = -1
            nextAstronaut = 9 + random() * 6
          }
        } else {
          nextAstronaut -= delta
          if (nextAstronaut <= 0) astronaut = 0
        }
      },
      react(moment) {
        if (moment === 'card-open') song = 0
        if (moment === 'wrong') {
          bump = 0
          emitAudioEvent?.({ cue: 'impact', x: 0.55, intensity: 0.3 })
        }
        if (moment === 'correct') {
          joy = 1
          song = 0
          comet = 0
          nextComet = 12
          emitAudioEvent?.({ cue: 'magic', x: 0.45, intensity: 0.6 })
        }
        if (moment === 'game-end') {
          joy = 1.6
          song = 0
          warpGoal = 1
          warpHold = 4.5
          emitAudioEvent?.({ cue: 'jump-in', x: 0.45, intensity: 0.8 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const art = mapArt(viewport)
        const scale = viewportScale(viewport)
        const gateX = art.x(GATE[0] / 1672)
        const gateY = art.y(GATE[1] / 941)

        drawHeavens(context, art, time)
        drawStars(context, viewport, stars, gateX, gateY, warp, scale)
        if (comet < 1) drawComet(context, viewport, comet, scale)
        drawPlanet(context, art, time, ringGrains)
        rocks.forEach((rock) => rock.at < 0.45 && drawRock(context, viewport, rock, gateX, gateY, time, scale))

        const size = Math.min(620 * scale, height * 0.62)
        const along = whaleFacing > 0 ? whale : 1 - whale
        const whaleX = lerp(-size * 0.45, width + size * 0.45, along)
        const whaleY = height * (0.34 + Math.sin(whale * 7) * 0.07)
        drawWhale(context, whaleX - whaleFacing * size * 0.52, whaleY + size * 0.24, size * 0.4, whaleFacing, time * 1.35 + 2, spots, joy, song)
        drawWhale(context, whaleX + whaleFacing * size * 0.4, whaleY, size, whaleFacing, time, spots, joy, song)

        drawLanes(context, art, lanes, time, joy + warp)
        drawGate(context, gateX, gateY, 47 * art.scale, time, joy + warp)
        pulses.forEach((pulse) => {
          const lane = lanes[pulse.lane]
          for (let step = 0; step < 5; step += 1) {
            const u = pulse.at - step * 0.011
            if (u < 0) return
            const [x, y] = lane.place(u)
            // A última rota chega ao portal em vez de sair dele.
            const near = (0.35 + (pulse.lane === 5 ? (1 - u) * 0.3 : u * 1.25)) * pulse.size
            drawGlow(context, art.x(x / 1672), art.y(y / 941), (13 - step * 1.6) * near * art.scale * 1.7, step ? lane.color : '#ffffff', (step ? 0.55 : 0.95) * (1 - step * 0.17) * Math.min(1, pulse.at * 9, (1 - pulse.at) * 9))
          }
        })
        traffic.forEach((ship) => drawTraffic(context, art, lanes[ship.lane], ship, craft[ship.kind], time))

        rocks.forEach((rock) => rock.at >= 0.45 && drawRock(context, viewport, rock, gateX, gateY, time, scale))
        if (astronaut >= 0) drawAstronaut(context, viewport, astronaut, time, joy, scale)
        if (bump < 2.6) drawBump(context, viewport, bump, scale, rocks[0].shape)
        drawReticle(context, whaleX, whaleY, size * 0.3, time, joy)
        drawCockpit(context, art, viewport, time, joy, warp, bump)
      },
    }
  },
}

/* ── Espaço ───────────────────────────────────────────────────────────────── */

function drawHeavens(context: Context, art: Art, time: number) {
  const px = art.scale
  const mist: ReadonlyArray<readonly [number, number, number, string]> = [[240, 110, 190, '#a03cff'], [470, 165, 200, '#7b5cff'], [560, 210, 150, '#4f8bff'], [760, 250, 190, '#a968ff'], [850, 320, 170, '#e08aa8'], [950, 130, 170, '#6b4dff']]
  mist.forEach(([x, y, radius, color], index) => {
    drawGlow(context, art.x((x + Math.sin(time * 0.13 + index) * 22) / 1672), art.y(y / 941), radius * px * (1 + Math.sin(time * 0.31 + index * 2) * 0.12), color, 0.2 + Math.sin(time * 0.47 + index * 1.9) * 0.1)
  })
  // Torres habitadas: luzes subindo e farol no topo.
  const towers: ReadonlyArray<readonly [number, number, number, number]> = [[276, 214, 302, 70], [348, 392, 372, 300], [382, 392, 393, 318]]
  towers.forEach(([x, y, topX, topY], index) => {
    for (let light = 0; light < 4; light += 1) {
      const u = wrap(time * 0.16 + light / 4 + index * 0.13)
      drawGlow(context, art.x(lerp(x, topX, u) / 1672), art.y(lerp(y, topY, u) / 941), 11 * px, '#ffce96', Math.sin(u * Math.PI) * 0.9)
    }
    drawGlow(context, art.x((topX + 6) / 1672), art.y((topY - 34) / 941), 34 * px, '#ff7ad9', 0.4 + Math.sin(time * 1.5 + index * 2) * 0.35)
  })
}

function drawStars(context: Context, { width, height }: LivingSceneViewport, stars: Array<{ angle: number; at: number; speed: number; tint: number }>, x: number, y: number, warp: number, scale: number) {
  const reach = Math.hypot(width, height) * 0.72
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  ;['#dfe6ff', '#9fc8ff', '#c9a8ff'].forEach((color, group) => {
    ;[0, 1].forEach((near) => {
      context.strokeStyle = withAlpha(color, near ? 0.8 : 0.45)
      context.lineWidth = (near ? 2.1 : 1.1) * scale * (1 + warp * 0.6)
      context.beginPath()
      stars.forEach((star) => {
        if (Math.floor(star.tint * 3) !== group || (star.at > 0.55 ? 1 : 0) !== near) return
        const far = star.at * star.at * reach + 26 * scale
        const tail = far * (1 - (0.02 + warp * 0.42) * star.at)
        const dx = Math.cos(star.angle)
        const dy = Math.sin(star.angle)
        context.moveTo(x + dx * tail, y + dy * tail)
        context.lineTo(x + dx * far, y + dy * far)
      })
      context.stroke()
    })
  })
  context.restore()
}

function drawComet(context: Context, { width, height }: LivingSceneViewport, progress: number, scale: number) {
  const place = (u: number): Point => [lerp(1.12, -0.35, u) * width, height * (0.05 + u * 0.3 - Math.sin(u * Math.PI) * 0.05)]
  const fade = Math.sin(clamp(progress) * Math.PI) ** 0.5
  for (let step = 22; step >= 0; step -= 1) {
    const [x, y] = place(progress - step * 0.0105)
    const age = step / 22
    drawGlow(context, x, y + age * age * 26 * scale, (34 - age * 6 + age * 26) * scale, step % 3 ? '#5fb4ff' : '#b79bff', 0.6 * (1 - age) ** 1.2 * fade)
  }
  const [x, y] = place(progress)
  drawGlow(context, x, y, 44 * scale, '#bfe6ff', fade)
  drawGlow(context, x, y, 17 * scale, '#ffffff', fade)
}

/** Borda acesa, auroras, uma lua em trânsito e o anel de poeira que passa na frente. */
function drawPlanet(context: Context, art: Art, time: number, grains: Array<{ at: number; lane: number; speed: number }>) {
  const px = art.scale
  for (let index = 0; index < 5; index += 1) {
    const u = wrap(time * 0.05 + index / 5)
    const k = 1 - u
    drawGlow(context, art.x((k * k * 1026 + 2 * k * u * 1040 + u * u * 1330) / 1672), art.y((k * k * 470 + 2 * k * u * 190 + u * u * -10) / 941), 84 * px, '#8fa6ff', 0.5 * Math.sin(u * Math.PI))
  }
  for (let index = 0; index < 4; index += 1) {
    drawGlow(context, art.x((1190 + index * 120 + Math.sin(time * 0.2 + index) * 34) / 1672), art.y((330 - index * 78) / 941), 105 * px, index % 2 ? '#3fd8c8' : '#6d6bff', 0.13 + Math.sin(time * 0.6 + index * 1.7) * 0.08)
  }

  const orbit = (angle: number, lane: number): Point => {
    const x = Math.cos(angle) * (640 + lane * 130)
    const y = Math.sin(angle) * (96 + lane * 26)
    return [1520 + x * 0.955 + y * 0.296, 262 - x * 0.296 + y * 0.955]
  }
  const trace = (lane: number) => {
    context.beginPath()
    for (let step = 0; step <= 30; step += 1) {
      const [x, y] = orbit(0.25 + (step / 30) * (Math.PI - 0.27), lane)
      if (step) context.lineTo(art.x(x / 1672), art.y(y / 941))
      else context.moveTo(art.x(x / 1672), art.y(y / 941))
    }
    context.stroke()
  }
  context.save()
  context.globalCompositeOperation = 'lighter'
  ;[0.05, 0.3, 0.5, 0.92].forEach((lane, index) => {
    context.strokeStyle = withAlpha(index % 2 ? '#8f9dff' : '#c7b6ff', 0.15 + Math.sin(time * 0.8 + index * 1.4) * 0.05)
    context.lineWidth = [15, 6, 20, 8][index] * px
    trace(lane)
  })
  grains.forEach((grain) => {
    const u = wrap(grain.at + time * grain.speed)
    const [x, y] = orbit(0.2 + u * (Math.PI - 0.2), grain.lane)
    context.fillStyle = `rgba(232,228,255,${Math.sin(u * Math.PI) * 0.9})`
    const side = (1.6 + grain.lane * 1.8) * px
    context.fillRect(art.x(x / 1672), art.y(y / 941), side * 1.6, side)
  })
  context.restore()

  const [moonX, moonY] = orbit(wrap(time * 0.045 + 1.1, Math.PI), 1.5)
  const x = art.x(moonX / 1672)
  const y = art.y(moonY / 941)
  const radius = 30 * px
  const glow = Math.sin(wrap(time * 0.045 + 1.1, Math.PI))
  context.save()
  context.globalAlpha = clamp(glow * 6)
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fillStyle = '#c9c4ea'
  context.fill()
  context.clip()
  context.fillStyle = '#9f98cb'
  ;[[-0.4, -0.2, 0.22], [0.1, 0.35, 0.3], [-0.1, -0.6, 0.15]].forEach(([dx, dy, r]) => {
    context.beginPath()
    context.arc(x + dx * radius, y + dy * radius, r * radius, 0, TAU)
    context.fill()
  })
  context.fillStyle = 'rgba(12,10,42,0.78)'
  context.beginPath()
  context.arc(x + radius * 0.62, y + radius * 0.35, radius * 1.05, 0, TAU)
  context.fill()
  context.restore()
}

/** Pedra facetada: cada face clareia conforme aponta para a luz, então gira de verdade. */
function drawRock(context: Context, { width, height }: LivingSceneViewport, rock: Rock, gateX: number, gateY: number, time: number, scale: number) {
  const depth = rock.at * rock.at
  const reach = Math.hypot(width, height) * 0.8 * depth * rock.reach + 30 * scale
  const x = gateX + Math.cos(rock.angle) * reach
  const y = gateY + Math.sin(rock.angle) * reach
  const radius = (5 + depth * 92) * rock.size * scale
  if (x < -radius * 1.3 || x > width + radius * 1.3 || y < -radius * 1.3 || y > height + radius * 1.3) return
  paintRock(context, x, y, radius, rock.shape, rock.angle + time * rock.spin, clamp(rock.at * 7) * clamp((1 - rock.at) * 8))
}

function paintRock(context: Context, x: number, y: number, radius: number, shape: number[], turn: number, alpha: number) {
  context.save()
  context.globalAlpha = alpha
  context.translate(x, y)
  const count = shape.length
  const corner = (index: number, amount: number): Point => {
    const angle = turn + ((index % count) / count) * TAU
    const length = shape[index % count] * radius * amount
    return [Math.cos(angle) * length, Math.sin(angle) * length]
  }
  for (let index = 0; index < count; index += 1) {
    const angle = turn + ((index + 0.5) / count) * TAU
    const light = clamp(0.32 - Math.cos(angle + 0.9) * 0.4 + shape[(index * 3) % count] * 0.2 - 0.12)
    const inner = clamp(0.24 - Math.cos(angle + 0.9) * 0.16 + shape[(index * 7) % count] * 0.2 - 0.1)
    const tone = (value: number) => `rgb(${Math.round(12 + value * 92)}, ${Math.round(12 + value * 90)}, ${Math.round(28 + value * 134)})`
    const a = corner(index, 1)
    const b = corner(index + 1, 1)
    const c = corner(index + 1, 0.56)
    const d = corner(index, 0.56)
    context.fillStyle = tone(light)
    context.strokeStyle = context.fillStyle
    context.lineWidth = 0.8
    context.beginPath()
    context.moveTo(...a)
    context.lineTo(...b)
    context.lineTo(...c)
    context.lineTo(...d)
    context.closePath()
    context.fill()
    context.stroke()
    context.fillStyle = tone(inner)
    context.strokeStyle = context.fillStyle
    context.beginPath()
    context.moveTo(...d)
    context.lineTo(...c)
    context.lineTo(radius * 0.08, radius * 0.05)
    context.closePath()
    context.fill()
    context.stroke()
  }
  if (radius > 16) {
    context.fillStyle = 'rgba(8,7,26,0.42)'
    ;[[1, 0.42, 0.17], [4, 0.5, 0.12], [7, 0.3, 0.2]].forEach(([index, amount, size]) => {
      const [cx, cy] = corner(index, amount)
      context.beginPath()
      context.ellipse(cx, cy, radius * size, radius * size * 0.72, turn, 0, TAU)
      context.fill()
    })
  }
  context.restore()
}

/* ── Baleia cósmica ───────────────────────────────────────────────────────── */

const GIRTH: ReadonlyArray<readonly [number, number, number]> = [
  // [posição, dorso, ventre]
  [0, 0.012, 0.02], [0.03, 0.05, 0.062], [0.09, 0.082, 0.1], [0.18, 0.1, 0.128], [0.28, 0.104, 0.134], [0.4, 0.096, 0.112], [0.52, 0.077, 0.078], [0.64, 0.056, 0.049], [0.76, 0.036, 0.03], [0.88, 0.02, 0.018], [0.96, 0.013, 0.013],
]

function drawWhale(context: Context, x: number, y: number, size: number, facing: number, time: number, spots: Array<{ s: number; v: number; phase: number; size: number }>, joy: number, song: number) {
  const speed = 1.15 + joy * 0.5
  const spine = (s: number): Point => [-s, Math.sin(time * speed - s * 3.4) * 0.075 * s ** 1.25 - Math.sin(time * speed) * 0.012]
  const slope = (s: number) => {
    const a = spine(Math.max(0, s - 0.02))
    const b = spine(s + 0.02)
    return Math.atan2(b[1] - a[1], a[0] - b[0])
  }
  /** Ponto do corpo: `v` de -1 (dorso) a 1 (ventre). */
  const skin = (s: number, v: number): Point => {
    const index = Math.max(0, GIRTH.findIndex(([at]) => at >= s) - 1)
    const from = GIRTH[index]
    const to = GIRTH[index + 1]
    const t = clamp((s - from[0]) / (to[0] - from[0]))
    const half = v < 0 ? lerp(from[1], to[1], t) : lerp(from[2], to[2], t)
    const [sx, sy] = spine(s)
    const angle = slope(s)
    return [sx + Math.sin(angle) * v * half, sy + Math.cos(angle) * v * half]
  }
  const smooth = (points: Point[]) => {
    for (let index = 1; index < points.length - 1; index += 1) {
      context.quadraticCurveTo(points[index][0], points[index][1], (points[index][0] + points[index + 1][0]) / 2, (points[index][1] + points[index + 1][1]) / 2)
    }
    context.lineTo(...points[points.length - 1])
  }
  const fin = (s: number, v: number, length: number, angle: number, color: string, rim: string) => {
    const [rx, ry] = skin(s, v)
    context.save()
    context.translate(rx, ry)
    context.rotate(angle)
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0.05, 0)
    context.bezierCurveTo(0.045, length * 0.4, -0.02, length * 0.8, -length * 0.42, length)
    context.bezierCurveTo(-length * 0.34, length * 0.7, -0.07, length * 0.4, -0.055, 0)
    context.closePath()
    context.fill()
    context.strokeStyle = rim
    context.lineWidth = 0.006
    context.beginPath()
    context.moveTo(0.05, 0)
    context.bezierCurveTo(0.045, length * 0.4, -0.02, length * 0.8, -length * 0.42, length)
    context.stroke()
    context.restore()
  }

  drawGlow(context, x - facing * size * 0.35, y, size * 0.62, '#3a63ff', 0.3 + joy * 0.16)
  context.save()
  context.translate(x, y)
  context.scale(size * facing, size)
  context.rotate(Math.sin(time * speed + 0.6) * 0.03)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const beat = Math.sin(time * speed * 0.8)

  fin(0.27, 0.72, 0.2, 0.2 + beat * 0.3, '#141c52', 'rgba(120,150,255,0.5)')

  // Cauda: dois lobos que abrem e fecham conforme a batida.
  const [tailX, tailY] = spine(0.96)
  context.save()
  context.translate(tailX, tailY)
  context.rotate(-slope(0.96) - Math.cos(time * speed - 3.4) * 0.35)
  const open = 0.62 + Math.cos(time * speed - 3.4) * 0.3
  ;[-1, 1].forEach((side) => {
    context.fillStyle = side < 0 ? '#2b3f9c' : '#1d2b75'
    context.beginPath()
    context.moveTo(0.03, 0)
    context.bezierCurveTo(-0.02, side * 0.05 * open, -0.07, side * 0.15 * open, -0.15, side * 0.19 * open)
    context.bezierCurveTo(-0.13, side * 0.1 * open, -0.1, side * 0.03 * open, -0.075, 0)
    context.closePath()
    context.fill()
    context.strokeStyle = 'rgba(140,190,255,0.75)'
    context.lineWidth = 0.005
    context.stroke()
  })
  context.restore()

  const back = GIRTH.map(([s]) => skin(s, -1))
  const belly = GIRTH.map(([s]) => skin(s, 1)).reverse()
  const body = context.createLinearGradient(0, -0.12, 0, 0.16)
  body.addColorStop(0, '#344aae')
  body.addColorStop(0.42, '#1b276c')
  body.addColorStop(0.7, '#304394')
  body.addColorStop(1, '#8fa9f2')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(...back[0])
  smooth(back)
  // Barbatana dorsal faz parte do contorno de volta.
  context.lineTo(...belly[0])
  smooth(belly)
  context.closePath()
  context.fill()
  const [dorsalX, dorsalY] = skin(0.63, -0.35)
  context.fillStyle = '#31479f'
  context.beginPath()
  context.moveTo(dorsalX + 0.07, dorsalY)
  context.quadraticCurveTo(dorsalX + 0.01, dorsalY - 0.05, dorsalX - 0.04, dorsalY - 0.08)
  context.quadraticCurveTo(dorsalX - 0.03, dorsalY - 0.03, dorsalX - 0.05, dorsalY)
  context.closePath()
  context.fill()

  context.strokeStyle = 'rgba(165,210,255,0.85)'
  context.lineWidth = 0.006
  context.beginPath()
  context.moveTo(...back[0])
  smooth(back)
  context.stroke()

  // Pregas do ventre e boca.
  context.strokeStyle = 'rgba(22,32,98,0.5)'
  context.lineWidth = 0.0042
  context.beginPath()
  for (let fold = 0; fold < 6; fold += 1) {
    const v = 0.42 + fold * 0.1
    for (let step = 0; step <= 8; step += 1) {
      const point = skin(0.05 + step * (0.044 + fold * 0.0012), v)
      if (step) context.lineTo(...point)
      else context.moveTo(...point)
    }
  }
  context.stroke()
  context.strokeStyle = 'rgba(12,18,64,0.8)'
  context.lineWidth = 0.006
  context.beginPath()
  context.moveTo(...skin(0.004, 0.2))
  context.quadraticCurveTo(...skin(0.09, 0.5), ...skin(0.168, 0.2))
  context.stroke()
  const [eyeX, eyeY] = skin(0.178, 0.02)
  context.fillStyle = '#0a1038'
  context.beginPath()
  context.ellipse(eyeX, eyeY, 0.012, 0.0105 * (Math.sin(time * 0.7) > 0.985 ? 0.15 : 1), 0, 0, TAU)
  context.fill()
  context.fillStyle = '#e9f4ff'
  context.beginPath()
  context.arc(eyeX + 0.004, eyeY - 0.004, 0.0035, 0, TAU)
  context.fill()

  fin(0.25, 0.6, 0.27, 0.42 - beat * 0.42, '#2f45a8', 'rgba(170,215,255,0.85)')

  // Constelações na pele: acendem em onda da cabeça à cauda quando ela canta.
  spots.forEach((spot) => {
    const [sx, sy] = skin(spot.s, clamp(spot.v, -0.85, 0.35))
    const wave = Math.max(0, 1 - Math.abs(song * 0.7 - spot.s) * 4)
    drawGlow(context, sx, sy, (0.013 + wave * 0.022) * spot.size, spot.phase > 3 ? '#7fe6ff' : '#cdb8ff', clamp(0.55 + Math.sin(time * 1.6 + spot.phase) * 0.35 + wave))
  })
  if (song < 3) {
    context.globalCompositeOperation = 'lighter'
    for (let ring = 0; ring < 3; ring += 1) {
      const u = clamp((song - ring * 0.35) / 2)
      if (u <= 0 || u >= 1) continue
      context.strokeStyle = withAlpha('#8fe0ff', 0.6 * (1 - u) ** 1.5)
      context.lineWidth = 0.008 * (1 - u) + 0.002
      context.beginPath()
      context.arc(0.01, 0.02, 0.05 + u * 0.42, -0.95, 0.95)
      context.stroke()
    }
  }
  context.restore()
}

/* ── Rotas ────────────────────────────────────────────────────────────────── */

function drawLanes(context: Context, art: Art, lanes: Lane[], time: number, power: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  lanes.forEach((lane, index) => {
    // Trechos claros que escorrem pela rota inteira.
    for (let dash = 0; dash < 7; dash += 1) {
      const from = wrap(dash / 7 + time * 0.055 + index * 0.17)
      const fade = Math.sin(from * Math.PI)
      context.strokeStyle = withAlpha(lane.color, (0.34 + Math.min(1, power) * 0.4) * fade)
      context.lineWidth = (1.4 + from * 5) * (1 + power * 0.5) * art.scale
      context.beginPath()
      for (let step = 0; step <= 6; step += 1) {
        const [x, y] = lane.place(Math.min(1, from + step * 0.0145))
        if (step) context.lineTo(art.x(x / 1672), art.y(y / 941))
        else context.moveTo(art.x(x / 1672), art.y(y / 941))
      }
      context.stroke()
    }
  })
  context.restore()
}

function drawGate(context: Context, x: number, y: number, radius: number, time: number, power: number) {
  drawGlow(context, x, y, radius * (2.1 + power * 1.6), VIOLET, 0.4 + Math.sin(time * 1.1) * 0.1 + power * 0.25)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  context.lineWidth = Math.max(1, radius * 0.045)
  for (let ring = 0; ring < 3; ring += 1) {
    context.strokeStyle = withAlpha([GOLD, CYAN, VIOLET][ring], 0.75)
    const turn = time * (0.5 + ring * 0.23) * (ring % 2 ? -1 : 1)
    context.beginPath()
    for (let part = 0; part < 3; part += 1) {
      const start = turn + (part / 3) * TAU
      context.moveTo(Math.cos(start) * radius * (1.02 - ring * 0.2), Math.sin(start) * radius * (0.88 - ring * 0.18))
      context.ellipse(0, 0, radius * (1.02 - ring * 0.2), radius * (0.88 - ring * 0.18), 0, start, start + 1.3)
    }
    context.stroke()
  }
  // Anéis que saem do portal e crescem até nós.
  const count = power > 0.05 ? 5 : 2
  for (let ring = 0; ring < count; ring += 1) {
    const u = wrap(time * (power > 0.05 ? 0.42 : 0.16) + ring / count)
    const wide = radius * (1 + u * u * 11)
    context.strokeStyle = withAlpha(ring % 2 ? CYAN : VIOLET, (1 - u) * Math.min(1, u * 5) * (0.22 + Math.min(1, power) * 0.5))
    context.lineWidth = (1.2 + u * 5) * radius * 0.03
    context.beginPath()
    context.ellipse(0, 0, wide, wide * 0.82, 0, 0, TAU)
    context.stroke()
  }
  context.restore()
}

function drawTraffic(context: Context, art: Art, lane: Lane, ship: Traffic, sprite: ReturnType<typeof createSprite>, time: number) {
  const u = ship.inbound ? 1 - ship.at : ship.at
  if (u <= 0.02 || u > 1) return
  const [x, y] = lane.place(u)
  const [nextX, nextY] = lane.place(clamp(u + (ship.inbound ? -0.01 : 0.01)))
  const heading = Math.atan2(nextY - y, nextX - x)
  const size = (0.1 + u ** 1.6 * 0.95) * art.scale
  const px = art.x(x / 1672)
  const py = art.y((y - u * 26) / 941)
  const alpha = clamp((u - 0.02) * 14) * clamp((1 - u) * 12)
  const bank = Math.sin(time * 0.9 + ship.speed * 90) * 0.1
  for (let step = 1; step < 9; step += 1) {
    drawGlow(context, px - Math.cos(heading) * (54 + step * 17) * size, py - Math.sin(heading) * (54 + step * 17) * size, (30 - step * 2.4) * size, ship.kind ? CYAN : '#ffae57', 0.55 * alpha * (1 - step / 9))
  }
  // Achata a nave no plano da rota.
  sprite(context, px, py, size, heading + Math.PI / 2, alpha, 0.86 + bank)
}

/** Nave de passeio vista por cima, com a proa para cima. */
function paintCraft(context: Context, accent: string, flame: string) {
  const half = (side: number) => {
    context.fillStyle = side < 0 ? '#59608e' : '#2f3460'
    context.beginPath()
    context.moveTo(side * 8, -22)
    context.quadraticCurveTo(side * 34, 2, side * 66, 34)
    context.lineTo(side * 62, 48)
    context.lineTo(side * 26, 40)
    context.lineTo(side * 14, 56)
    context.closePath()
    context.fill()
    context.fillStyle = accent
    context.beginPath()
    context.moveTo(side * 40, 11)
    context.lineTo(side * 66, 34)
    context.lineTo(side * 62, 48)
    context.lineTo(side * 48, 44)
    context.closePath()
    context.fill()
    context.fillStyle = side < 0 ? '#7a82b4' : '#434a7c'
    context.beginPath()
    context.moveTo(side * 16, 10)
    context.lineTo(side * 28, 20)
    context.lineTo(side * 26, 58)
    context.lineTo(side * 15, 58)
    context.closePath()
    context.fill()
    drawGlow(context, side * 21, 60, 15, flame, 1)
  }
  half(-1)
  half(1)
  const hull = context.createLinearGradient(-16, 0, 16, 0)
  hull.addColorStop(0, '#c9d2ff')
  hull.addColorStop(0.45, '#7d86bd')
  hull.addColorStop(1, '#2a2f58')
  context.fillStyle = hull
  context.beginPath()
  context.moveTo(0, -80)
  context.bezierCurveTo(14, -52, 18, -10, 15, 50)
  context.lineTo(-15, 50)
  context.bezierCurveTo(-18, -10, -14, -52, 0, -80)
  context.fill()
  context.fillStyle = '#0c1440'
  context.beginPath()
  context.ellipse(0, -28, 8, 20, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#7fd8ff'
  context.beginPath()
  context.ellipse(-2, -32, 4.5, 14, 0.05, 0, TAU)
  context.fill()
  context.fillStyle = shade(accent, 0.3)
  context.fillRect(-3, 8, 6, 34)
}

/* ── Perto do vidro ───────────────────────────────────────────────────────── */

/** Astronauta que atravessa boiando e acena para a cabine. */
function drawAstronaut(context: Context, { width, height }: LivingSceneViewport, progress: number, time: number, joy: number, scale: number) {
  const size = 118 * scale
  const x = lerp(width + size, -size, progress)
  const y = height * (0.6 - Math.sin(progress * Math.PI) * 0.16) + Math.sin(time * 0.8) * 12 * scale
  const wave = Math.sin(time * 4.2) * 0.35
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 0.35) * 0.3 - 0.12)
  // Jatos da mochila.
  const jet = Math.max(0, Math.sin(time * 0.9))
  ;[-1, 1].forEach((side) => {
    for (let puff = 0; puff < 4; puff += 1) {
      const age = wrap(time * 1.3 + puff / 4)
      drawGlow(context, side * size * 0.27, size * (0.3 + age * 0.5), size * (0.07 + age * 0.12), '#a8d8ff', jet * (1 - age) * 0.6)
    }
  })
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const limb = (points: readonly Point[], wide: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = wide * size
    context.beginPath()
    points.forEach(([px, py], index) => (index ? context.lineTo(px * size, py * size) : context.moveTo(px * size, py * size)))
    context.stroke()
  }
  context.fillStyle = '#6a71a6'
  context.beginPath()
  context.roundRect(-size * 0.34, -size * 0.27, size * 0.68, size * 0.56, size * 0.1)
  context.fill()
  const kick = Math.sin(time * 1.1) * 0.05
  const parts: ReadonlyArray<readonly [readonly Point[], number]> = [
    [[[-0.12, 0.24], [-0.19 - kick, 0.52], [-0.15, 0.78 + kick]], 0.19],
    [[[0.12, 0.24], [0.24 + kick, 0.48], [0.2 + kick, 0.76]], 0.19],
    [[[-0.22, -0.14], [-0.43, 0.02], [-0.47, 0.24 - kick]], 0.15],
    [[[0.22, -0.14], [0.45, -0.24], [0.5 + wave * 0.3, -0.52]], 0.15],
  ]
  parts.forEach(([points, wide]) => limb(points, wide, '#5d649b'))
  parts.forEach(([points, wide]) => limb(points.map(([px, py]): Point => [px - 0.014, py - 0.012]), wide * 0.8, '#e6e9fb'))
  parts.forEach(([points, wide]) => {
    const [ex, ey] = points[2]
    context.fillStyle = '#f08a4b'
    context.beginPath()
    context.arc(ex * size, ey * size, wide * size * 0.55, 0, TAU)
    context.fill()
  })
  const suit = context.createLinearGradient(-size * 0.25, -size * 0.2, size * 0.25, size * 0.2)
  suit.addColorStop(0, '#ffffff')
  suit.addColorStop(1, '#8d94c4')
  context.fillStyle = suit
  context.beginPath()
  context.roundRect(-size * 0.24, -size * 0.24, size * 0.48, size * 0.55, size * 0.16)
  context.fill()
  context.fillStyle = '#2b3166'
  context.beginPath()
  context.roundRect(-size * 0.12, -size * 0.04, size * 0.24, size * 0.15, size * 0.03)
  context.fill()
  ;[GOLD, CYAN, '#ff7ad9'].forEach((color, index) => drawGlow(context, (index - 1) * size * 0.065, size * 0.035, size * 0.05, color, 0.6 + Math.sin(time * 2 + index * 2) * 0.4))
  context.fillStyle = '#f4f6ff'
  context.beginPath()
  context.arc(0, -size * 0.42, size * 0.25, 0, TAU)
  context.fill()
  const visor = context.createLinearGradient(-size * 0.17, -size * 0.55, size * 0.17, -size * 0.28)
  visor.addColorStop(0, '#ffd98a')
  visor.addColorStop(0.45, '#a45cd8')
  visor.addColorStop(1, '#1f2a78')
  context.fillStyle = visor
  context.beginPath()
  context.ellipse(size * 0.01, -size * 0.41, size * 0.19, size * 0.155, 0, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(255,255,255,0.75)'
  context.beginPath()
  context.ellipse(-size * 0.08, -size * 0.48, size * 0.05, size * 0.022, -0.5, 0, TAU)
  context.fill()
  context.restore()
  if (joy > 0) drawGlow(context, x, y, size * 1.3, GOLD, 0.35 * clamp(joy))
}

/** Uma pedrinha bate de leve no vidro e quica: a resposta ao erro. */
function drawBump(context: Context, { width, height }: LivingSceneViewport, age: number, scale: number, shape: number[]) {
  const hitX = width * 0.6
  const hitY = height * 0.5
  const come = clamp(age / 0.4)
  const leave = clamp((age - 0.4) / 2)
  const size = (18 + come * 52 - leave * 30) * scale
  const x = age < 0.4 ? lerp(width * 0.47, hitX, come * come) : hitX + leave * width * 0.24
  const y = age < 0.4 ? lerp(height * 0.42, hitY, come * come) : hitY - Math.sin(leave * 2.4) * height * 0.13 + leave * leave * height * 0.55
  if (age > 0.4) {
    context.save()
    context.globalCompositeOperation = 'lighter'
    for (let ring = 0; ring < 3; ring += 1) {
      const u = clamp((age - 0.4 - ring * 0.14) / 1.1)
      if (u <= 0 || u >= 1) continue
      context.strokeStyle = withAlpha('#8fd0ff', 0.55 * (1 - u))
      context.lineWidth = 3.4 * scale * (1 - u) + 0.6
      context.beginPath()
      for (let corner = 0; corner <= 6; corner += 1) {
        const angle = (corner / 6) * TAU + 0.3
        const reach = (34 + u * 170) * scale
        if (corner) context.lineTo(hitX + Math.cos(angle) * reach, hitY + Math.sin(angle) * reach)
        else context.moveTo(hitX + Math.cos(angle) * reach, hitY + Math.sin(angle) * reach)
      }
      context.stroke()
    }
    context.restore()
  }
  paintRock(context, x, y, size, shape, age * (age < 0.4 ? 3 : 6), clamp(age * 8) * clamp((2.6 - age) * 3))
}

function drawReticle(context: Context, x: number, y: number, radius: number, time: number, joy: number) {
  const size = radius * (1 + Math.sin(time * 1.3) * 0.04)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  context.strokeStyle = withAlpha(joy > 0 ? '#7dffb8' : CYAN, 0.42)
  context.lineWidth = Math.max(1, radius * 0.012)
  context.beginPath()
  ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
    context.moveTo(sx * size * 1.7, sy * size * 0.62)
    context.lineTo(sx * size * 1.7, sy * size * 0.86)
    context.lineTo(sx * size * 1.44, sy * size * 0.86)
  })
  context.stroke()
  context.restore()
}

/** Instrumentos da cabine pintada: radar, medidores, ondas e luzes das colunas. */
function drawCockpit(context: Context, art: Art, viewport: LivingSceneViewport, time: number, joy: number, warp: number, bump: number) {
  const px = art.scale
  const at = (x: number) => art.x(x / 1672)
  const down = (y: number) => art.y(y / 941)
  const alarm = bump < 2 ? Math.sin((bump / 2) * Math.PI) : 0
  const tint = joy > 0 ? '#6dffb4' : alarm > 0.05 ? '#ffb46a' : CYAN
  const x = at(836)
  const y = down(908)
  const radius = 128 * px

  context.save()
  context.globalCompositeOperation = 'lighter'
  drawGlow(context, x, y, radius * 1.7, tint, 0.3 + joy * 0.2)
  context.translate(x, y)
  // Varredura do radar.
  const sweep = time * 1.1
  for (let slice = 0; slice < 9; slice += 1) {
    context.fillStyle = withAlpha(tint, 0.24 * (1 - slice / 9))
    context.beginPath()
    context.moveTo(0, 0)
    context.arc(0, 0, radius * 0.94, sweep - (slice + 1) * 0.1, sweep - slice * 0.1)
    context.closePath()
    context.fill()
  }
  for (let blip = 0; blip < 6; blip += 1) {
    const angle = blip * 1.9 + Math.sin(time * 0.1 + blip) * 0.4
    const reach = radius * (0.3 + ((blip * 0.37) % 0.6))
    const age = wrap(sweep - angle, TAU) / TAU
    drawGlow(context, Math.cos(angle) * reach, Math.sin(angle) * reach, 11 * px, blip % 3 ? tint : GOLD, (1 - age) ** 2)
  }
  context.lineWidth = 2.4 * px
  ;[1.02, 1.17, 0.7].forEach((ring, index) => {
    context.strokeStyle = withAlpha(index === 1 ? GOLD : tint, 0.6)
    const turn = time * (index % 2 ? -0.24 : 0.33) * (1 + warp * 2)
    context.beginPath()
    for (let part = 0; part < 12; part += 1) {
      const start = turn + (part / 12) * TAU
      const long = part % 3 === 0 ? 0.3 : 0.09
      context.moveTo(Math.cos(start) * radius * ring, Math.sin(start) * radius * ring)
      context.arc(0, 0, radius * ring, start, start + long)
    }
    context.stroke()
  })
  context.restore()

  context.save()
  context.globalCompositeOperation = 'lighter'
  // Medidores de barras nos dois painéis.
  ;[470, 1108].forEach((left, panel) => {
    for (let bar = 0; bar < 13; bar += 1) {
      const level = 0.3 + (Math.sin(time * (1.7 + (bar % 4) * 0.5) + bar * 1.3 + panel) * 0.5 + 0.5) * (0.55 + joy * 0.3 + warp * 0.3)
      context.fillStyle = withAlpha(level > 0.75 ? GOLD : tint, 0.8)
      context.fillRect(at(left + bar * 7.6), down(868) - level * 30 * px, 4.4 * px, level * 30 * px)
    }
  })
  // Ondas no vidro dos painéis laterais.
  ;[[492, 604, 797], [1068, 1180, 797]].forEach(([from, to, level], panel) => {
    context.strokeStyle = withAlpha(panel ? VIOLET : tint, 0.8)
    context.lineWidth = 2 * px
    context.beginPath()
    for (let step = 0; step <= 28; step += 1) {
      const u = step / 28
      const wave = Math.sin(u * 14 - time * 4 + panel) * Math.sin(u * Math.PI) * (6 + Math.sin(time * 0.9 + panel) * 3 + joy * 6 + alarm * 6)
      if (step) context.lineTo(at(lerp(from, to, u)), down(level + wave))
      else context.moveTo(at(from), down(level + wave))
    }
    context.stroke()
  })
  context.restore()
  ;[[402, 836], [432, 836], [1240, 836], [1272, 836], [106, 818], [1564, 818], [1622, 758], [50, 760]].forEach(([lx, ly], index) => {
    drawGlow(context, at(lx), down(ly), 30 * px, alarm > 0.05 ? '#ff7a5c' : GOLD, 0.45 + Math.sin(time * 1.7 + index * 1.3) * 0.3 + alarm * 0.2)
  })
  // Luz correndo pelas colunas da cabine.
  const strut: readonly Point[] = [[-10, 524], [106, 584], [146, 690], [186, 776], [262, 846], [340, 884]]
  ;[false, true].forEach((flip) => {
    for (let index = 0; index < 4; index += 1) {
      const u = wrap(time * 0.17 * (1 + warp) + index / 4) * (strut.length - 1)
      const part = Math.min(strut.length - 2, Math.floor(u))
      const sx = lerp(strut[part][0], strut[part + 1][0], u - part)
      const sy = lerp(strut[part][1], strut[part + 1][1], u - part)
      drawGlow(context, at(flip ? 1672 - sx : sx), down(sy), 40 * px, index % 2 ? '#5b8dff' : GOLD, 0.75 * Math.sin((u / (strut.length - 1)) * Math.PI))
    }
  })
  if (warp > 0.02) drawGlow(context, at(GATE[0]), down(GATE[1]), viewport.height * 0.6, '#7f8cff', warp * 0.4)
}
