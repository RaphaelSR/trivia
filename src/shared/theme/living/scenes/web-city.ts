import { blendPose, createSprite, drawGlow, mapArt, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Point = { x: number; y: number }

const RED = '#ff4655'
const CYAN = '#7fe3ff'
const BLUE = '#4c8dff'
const AMBER = '#ffb45e'
const FOG = '#6f8fa3'

const HANG: Pose = { lean: 0, hip: 0, armL: [2.9, 0], armR: [0.7, 0.5], legL: [0.55, -1.1], legR: [-0.15, -0.5] }
const BACKSWING: Pose = { lean: 0.05, hip: 0, armL: [2.9, 0], armR: [-0.8, 0.5], legL: [-0.15, -0.55], legR: [-0.55, -0.7] }
const FORESWING: Pose = { lean: -0.05, hip: 0, armL: [2.9, 0], armR: [1.3, 0.3], legL: [1.05, -0.35], legR: [0.5, -0.7] }
const TUCK: Pose = { lean: 0.5, hip: 0, armL: [1.2, 0.9], armR: [1, 1], legL: [2, -2.3], legR: [1.75, -2.2] }
const REACH: Pose = { lean: 0.1, hip: 0, armL: [2.6, 0.1], armR: [-1.4, 0.3], legL: [0.35, -0.5], legR: [-0.6, -0.5] }

/** Metrópole sob chuva: acrobatas de cachecol cruzam a tela presos por cabos. */
export const renderer: LivingSceneRenderer = {
  create({ viewport: initial, random, emitAudioEvent }) {
    const hero = createAcrobat(random, 1, 0.2)
    const rival = createAcrobat(random, 0.36, 5)
    const windows = createWindows(random)
    const traffic = Array.from({ length: 16 }, (_, index) => ({
      lane: index % LANES.length,
      at: random(),
      speed: 0.045 + random() * 0.05,
      color: index % 3 ? CYAN : AMBER,
    }))
    const rain = Array.from({ length: 210 }, () => ({ x: random(), y: random(), depth: random() }))
    const splashes = Array.from({ length: 34 }, () => ({ x: random(), y: random(), age: random() * 0.6 }))
    const mist = Array.from({ length: 6 }, (_, index) => ({ x: (index + random()) / 6, y: 0.45 + random() * 0.5, r: 0.7 + random() * 0.8, v: 0.006 + random() * 0.012 }))
    const steam = Array.from({ length: 16 }, (_, index) => ({ source: index % 3, age: random() * 4, drift: random() - 0.5 }))
    const nearCar = createSprite(380, 130, paintNearCar)
    const farCar = createSprite(90, 34, paintFarCar)

    let viewport = initial
    let time = 0
    let joy = 0
    let glitch = 0
    let storm = 0
    let stormAt = 4
    let stormX = 0.5
    let flyby = -0.35
    let flybyWait = 0.4
    let flybySide = 1
    const rings: Array<{ x: number; y: number; age: number; color: string }> = []

    const celebrate = (count: number) => {
      joy = 1
      hero.trick()
      rival.trick()
      for (let index = 0; index < count; index += 1) {
        rings.push({ x: 0.08 + ((index * 0.37) % 0.84), y: 0.14 + random() * 0.5, age: -index * 0.24, color: [CYAN, RED, BLUE][index % 3] })
      }
    }

    return {
      resize(next) {
        viewport = next
        hero.reset()
        rival.reset()
      },
      update(delta) {
        time += delta
        joy *= Math.exp(-0.4 * delta)
        glitch = Math.max(0, glitch - delta)
        storm += delta
        stormAt -= delta
        if (stormAt <= 0) {
          storm = 0
          stormX = 0.36 + random() * 0.32
          stormAt = 7 + random() * 6
          emitAudioEvent?.({ cue: 'thunder', x: stormX, intensity: 0.28 })
        }
        flybyWait -= delta
        if (flybyWait <= 0) {
          flyby += delta * 0.42
          if (flyby > 1.35) {
            flyby = -0.35
            flybyWait = 7 + random() * 5
            flybySide *= -1
          }
        }
        hero.update(delta, viewport)
        rival.update(delta, viewport)
        traffic.forEach((car) => { car.at = wrap(car.at + car.speed * delta * (1 + joy)) })
        rain.forEach((drop) => {
          const speed = 1.1 + drop.depth * 1.5
          drop.y += speed * delta
          drop.x -= speed * 0.1 * delta
          if (drop.y > 1.1) drop.y -= 1.2
          if (drop.x < -0.05) drop.x += 1.1
        })
        splashes.forEach((splash) => {
          splash.age += delta
          if (splash.age > 0.6) {
            splash.age -= 0.6
            splash.x = random()
            splash.y = random()
          }
        })
        steam.forEach((puff) => { puff.age = wrap(puff.age + delta, 4) })
        for (let index = rings.length - 1; index >= 0; index -= 1) {
          rings[index].age += delta
          if (rings[index].age > 1.8) rings.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') rings.push({ x: 0.5, y: 0.4, age: 0, color: CYAN })
        if (moment === 'correct') celebrate(7)
        if (moment === 'game-end') celebrate(18)
        if (moment === 'wrong') {
          glitch = 1.6
          hero.slip()
        }
      },
      render(context) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport)

        const flash = Math.exp(-storm * 1.5) * smoothstep(storm / 0.35)
        if (flash > 0.02) {
          for (let index = 0; index < 4; index += 1) {
            const pulse = flash * (0.55 - index * 0.09)
            drawGlow(context, art.x(stormX + (index - 1.5) * 0.09), art.y(0.1 + (index % 2) * 0.12), (330 - index * 40) * art.scale, '#a9d4ec', pulse)
          }
        }
        drawGlow(context, art.x(0.52), art.y(0.38), 420 * art.scale, '#8fc4d6', 0.16 + Math.sin(time * 0.5) * 0.05)

        windows(context, art, time, joy)
        drawTrain(context, art, time)
        traffic.forEach((car) => drawTraffic(context, art, farCar, LANES[car.lane], car.at, car.color))
        mist.forEach((cloud) => {
          const x = wrap(cloud.x + time * cloud.v, 1.4) - 0.2
          drawGlow(context, x * width, art.y(cloud.y), 230 * cloud.r * art.scale, FOG, 0.13, false)
        })
        BILLBOARDS.forEach((board, index) => drawBillboard(context, art, board, index, time, glitch, joy))
        drawArtLights(context, art, time)
        rival.draw(context, viewport)

        rings.forEach((ring) => {
          if (ring.age < 0) return
          const progress = ring.age / 1.8
          const radius = (30 + smoothstep(progress) * 190) * scale
          drawHoloBurst(context, ring.x * width, ring.y * height, radius, ring.color, Math.sin(Math.min(1, progress * 1.15) * Math.PI), time)
        })

        steam.forEach((puff) => {
          const source = STEAM[puff.source]
          const progress = puff.age / 4
          drawGlow(context, art.x(source[0] + puff.drift * 0.04 * progress + progress * 0.015), art.y(source[1] - progress * 0.24), (18 + progress * 74) * art.scale, '#9fb4bf', 0.3 * Math.sin(progress * Math.PI), false)
        })

        hero.draw(context, viewport)

        if (flybyWait <= 0) {
          const x = (flybySide > 0 ? flyby : 1 - flyby) * width
          const y = height * 0.8 + Math.sin(time * 1.6) * 8 * scale
          for (let index = 0; index < 5; index += 1) {
            drawGlow(context, x - flybySide * (150 + index * 62) * scale, y + 4 * scale, (54 - index * 7) * scale, RED, 0.5 - index * 0.09)
          }
          drawGlow(context, x + flybySide * 210 * scale, y + 12 * scale, 120 * scale, '#d9f1ff', 0.5)
          drawGlow(context, x, y + 44 * scale, 120 * scale, BLUE, 0.5)
          nearCar(context, x, y, scale * 1.05, flybySide * -0.03, 1, flybySide)
        }

        drawRain(context, viewport, rain)
        context.strokeStyle = 'rgba(190,225,240,0.55)'
        context.lineWidth = 1.1
        context.beginPath()
        splashes.forEach((splash) => {
          const progress = splash.age / 0.6
          const v = 0.8 + splash.y * 0.19
          const x = art.x(splash.x * lerp(0.2, 0.33, splash.y))
          const y = art.y(v)
          const radius = (2 + progress * 13) * art.scale * (1 - progress * 0.2)
          context.moveTo(x + radius, y)
          context.ellipse(x, y, radius, radius * 0.34, 0, 0, TAU)
          context.moveTo(x - 3, y - Math.sin(progress * Math.PI) * 11 * art.scale)
          context.lineTo(x - 3.5, y - Math.sin(progress * Math.PI) * 15 * art.scale)
        })
        context.stroke()
      },
    }
  },
}

/* ── Acrobata ─────────────────────────────────────────────────────────────── */

type Chain = { points: Array<Point & { vx: number; vy: number }>; step: number }

/**
 * Pêndulo de verdade: gravidade no cabo, soltura com a velocidade do balanço e
 * voo balístico. A simulação anda sempre para a direita; o desenho espelha.
 */
function createAcrobat(random: () => number, factor: number, firstWait: number) {
  const scarfs: Chain[] = [createChain(11, 0.085), createChain(8, 0.08)]
  const coat = createChain(5, 0.115)
  let phase: 'wait' | 'swing' | 'fly' = 'wait'
  let wait = firstWait
  let direction = 1
  let tricks = 0
  let slipping = 0
  let ready = false
  let pivot: Point = { x: 0, y: 0 }
  let oldPivot: Point = { x: 0, y: 0 }
  let angle = 0
  let spin = 0
  let length = 0
  const body = { x: 0, y: 0, vx: 0, vy: 0, turn: 0 }
  let from = { turn: 0, total: 0 }
  let flight = { at: 0, total: 1 }
  let pose = HANG
  let time = random() * 9

  const measure = (viewport: LivingSceneViewport) => {
    const unit = Math.min(viewport.height / 720, viewport.width / 620)
    return { reach: 350 * unit * (factor < 1 ? 0.5 : 1), size: 215 * unit * factor, gravity: 1050 * unit * (factor < 1 ? 0.4 : 1) }
  }
  const place = () => {
    body.x = pivot.x + Math.sin(angle) * length
    body.y = pivot.y + Math.cos(angle) * length
  }

  return {
    reset() {
      phase = 'wait'
      ready = false
      wait = Math.min(wait, firstWait)
    },
    trick() {
      tricks = 2
      if (phase === 'wait') wait = 0
    },
    slip() {
      slipping = 1.5
    },
    update(delta: number, viewport: LivingSceneViewport) {
      time += delta
      slipping = Math.max(0, slipping - delta)
      const { reach, size, gravity } = measure(viewport)
      if (phase === 'wait') {
        wait -= delta
        if (wait > 0) return
        phase = 'swing'
        ready = true
        const top = factor < 1 ? viewport.height * (0.1 + random() * 0.12) : -viewport.height * (0.02 + random() * 0.05)
        length = reach
        angle = -1
        spin = 1.1
        pivot = { x: reach * 0.84 - size * 1.1, y: top }
        place()
        body.turn = 0.8
        ;[...scarfs, coat].forEach((chain) => chain.points.forEach((point) => Object.assign(point, { x: body.x - size * 0.5, y: body.y, vx: 0, vy: 0 })))
      } else if (phase === 'swing') {
        length = lerp(length, reach, 1 - Math.exp(-1.6 * delta))
        spin += (-gravity / length) * Math.sin(angle) * delta
        angle += spin * delta
        const oldX = body.x
        const oldY = body.y
        place()
        body.vx = (body.x - oldX) / delta
        body.vy = (body.y - oldY) / delta
        body.turn = lerp(body.turn, -angle * 0.9, 1 - Math.exp(-9 * delta))
        const target = slipping > 0
          ? { ...HANG, armR: [Math.sin(time * 17) * 1.6, 0.4] as [number, number], legL: [Math.sin(time * 15), -0.8] as [number, number], legR: [-Math.sin(time * 15), -0.8] as [number, number] }
          : angle < 0 ? blendPose(BACKSWING, HANG, 1 + angle / 0.8) : blendPose(HANG, FORESWING, angle / 0.55)
        pose = ease(pose, target, delta * 9)
        if (angle > 0.7 || (spin < 0 && angle > 0)) {
          phase = 'fly'
          const showy = tricks > 0
          tricks = Math.max(0, tricks - 1)
          flight = { at: 0, total: showy ? 1.45 : 0.95 }
          body.vy = -0.5 * gravity * 0.6 * flight.total
          body.vx = Math.max(body.vx, reach * 1.15)
          from = { turn: body.turn, total: -TAU * (showy ? 2 : 1) + 1.5 }
          oldPivot = pivot
          pivot = {
            x: body.x + body.vx * flight.total + Math.tan(0.92) * (body.y - pivot.y),
            y: pivot.y,
          }
        }
      } else {
        flight.at += delta
        const progress = flight.at / flight.total
        body.vy += gravity * 0.6 * delta
        body.x += body.vx * delta
        body.y += body.vy * delta
        body.turn = from.turn + from.total * smoothstep(progress * 1.12)
        pose = ease(pose, progress < 0.62 ? TUCK : REACH, delta * 13)
        if (progress >= 1) {
          phase = 'swing'
          const dx = body.x - pivot.x
          const dy = body.y - pivot.y
          length = Math.hypot(dx, dy)
          angle = Math.atan2(dx, dy)
          spin = clamp((body.vx * Math.cos(angle) - body.vy * Math.sin(angle)) / length, 1, 1.75)
          body.turn = wrap(body.turn + Math.PI, TAU) - Math.PI
        }
      }
      const neck = rotate(body, body.turn + pose.lean, -0.31 * size)
      scarfs.forEach((chain, index) => follow(chain, neck, size, time + index * 1.7, delta))
      follow(coat, rotate(body, body.turn, -0.02 * size), size, time + 4, delta, 1.5)
      if (body.x > viewport.width + size * 1.2) {
        phase = 'wait'
        ready = false
        wait = factor < 1 ? 4 : 0.7
        direction *= -1
      }
    },
    draw(context: Context, viewport: LivingSceneViewport) {
      if (!ready) return
      const { size } = measure(viewport)
      const near = factor === 1
      context.save()
      if (direction < 0) {
        context.translate(viewport.width, 0)
        context.scale(-1, 1)
      }
      context.lineCap = 'round'
      context.lineJoin = 'round'
      const shoulder = rotate(body, body.turn + pose.lean, -0.27 * size)
      const toPivot = Math.atan2(pivot.x - shoulder.x, pivot.y - shoulder.y)
      const progress = flight.at / flight.total
      const holding = phase === 'swing'
      const arms = holding ? { ...pose, armL: [toPivot + body.turn, 0] as [number, number] } : pose
      const armAngle = arms.armL[0] - body.turn
      const elbowAngle = armAngle + arms.armL[1]
      const hand = {
        x: shoulder.x + (Math.sin(armAngle) + Math.sin(elbowAngle)) * size * 0.155,
        y: shoulder.y + (Math.cos(armAngle) + Math.cos(elbowAngle)) * size * 0.155,
      }
      if (holding) drawCable(context, pivot, hand, near ? 1 : 0.4, 1, time)
      else {
        const shoot = smoothstep((progress - 0.66) / 0.32)
        if (shoot > 0) drawCable(context, { x: lerp(hand.x, pivot.x, shoot), y: lerp(hand.y, pivot.y, shoot) }, hand, near ? 1 : 0.4, 1, time)
        const loose = 1 - progress * 1.7
        if (loose > 0) {
          const swing = 0.7 - progress * 2.2
          drawCable(context, oldPivot, { x: oldPivot.x + Math.sin(swing) * length, y: oldPivot.y + Math.cos(swing) * length }, near ? 1 : 0.4, loose, time)
        }
      }
      drawRibbon(context, coat, size * 0.16, size * 0.24, near ? '#10172a' : '#1f3040', near ? '#31507c' : '#3a5468')
      drawRibbon(context, scarfs[1], size * 0.055, size * 0.035, near ? '#a81e33' : '#6b3a4a')
      drawBody(context, body, size, arms, near)
      drawRibbon(context, scarfs[0], size * 0.07, size * 0.045, near ? RED : '#8c4654', near ? '#ff97a0' : undefined)
      context.restore()
    },
  }
}

function ease(from: Pose, to: Pose, amount: number): Pose {
  const t = clamp(amount)
  const pair = (a: [number, number], b: [number, number]): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
  return { lean: lerp(from.lean, to.lean, t), hip: 0, armL: pair(from.armL, to.armL), armR: pair(from.armR, to.armR), legL: pair(from.legL, to.legL), legR: pair(from.legR, to.legR) }
}

function rotate(origin: Point, turn: number, up: number): Point {
  return { x: origin.x - Math.sin(turn) * up, y: origin.y + Math.cos(turn) * up }
}

function createChain(count: number, step: number): Chain {
  return { points: Array.from({ length: count }, () => ({ x: 0, y: 0, vx: 0, vy: 0 })), step }
}

/** Tecido preso em um ponto: vento, peso e comprimento fixo entre os nós. */
function follow(chain: Chain, anchor: Point, size: number, time: number, delta: number, weight = 1) {
  const { points } = chain
  const step = chain.step * size
  points[0].x = anchor.x
  points[0].y = anchor.y
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index]
    const before = points[index - 1]
    const oldX = point.x
    const oldY = point.y
    const drag = Math.exp(-3.2 * delta)
    const flutter = Math.sin(time * 9 - index * 0.95)
    point.vx = point.vx * drag - size * 5.2 * delta
    point.vy = point.vy * drag + size * (1.6 * weight + flutter * 11) * delta
    point.x += point.vx * delta
    point.y += point.vy * delta
    const dx = point.x - before.x
    const dy = point.y - before.y
    const distance = Math.hypot(dx, dy) || 1
    point.x = before.x + (dx / distance) * step
    point.y = before.y + (dy / distance) * step
    point.vx = clamp((point.x - oldX) / delta, -size * 9, size * 9)
    point.vy = clamp((point.y - oldY) / delta, -size * 9, size * 9)
  }
}

function drawRibbon(context: Context, { points }: Chain, start: number, end: number, color: string, edge?: string) {
  const last = points.length - 1
  const sides = points.map((point, index) => {
    const a = points[Math.max(0, index - 1)]
    const b = points[Math.min(last, index + 1)]
    const span = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const half = lerp(start, end, index / last) / 2
    return { x: point.x, y: point.y, nx: (-(b.y - a.y) / span) * half, ny: ((b.x - a.x) / span) * half }
  })
  const trace = (sign: number, backwards: boolean) => {
    for (let order = 0; order <= last; order += 1) {
      const side = sides[backwards ? last - order : order]
      const next = sides[backwards ? Math.max(0, last - order - 1) : Math.min(last, order + 1)]
      const x = side.x + side.nx * sign
      const y = side.y + side.ny * sign
      if (order === 0) context.lineTo(x, y)
      context.quadraticCurveTo(x, y, (x + next.x + next.nx * sign) / 2, (y + next.y + next.ny * sign) / 2)
    }
  }
  const notch = points[last - 1]
  context.fillStyle = color
  context.beginPath()
  trace(1, false)
  context.lineTo(lerp(notch.x, points[last].x, 0.3), lerp(notch.y, points[last].y, 0.3))
  trace(-1, true)
  context.closePath()
  context.fill()
  if (!edge) return
  context.strokeStyle = edge
  context.lineWidth = Math.max(1, start * 0.1)
  context.beginPath()
  trace(1, false)
  context.stroke()
}

function drawCable(context: Context, a: Point, b: Point, weight: number, alpha: number, time: number) {
  const strokes: Array<[string, number, number]> = [[BLUE, 9, 0.2], [CYAN, 3.4, 0.55], ['#ffffff', 1.4, 0.95]]
  strokes.forEach(([color, width, opacity]) => {
    context.strokeStyle = withAlpha(color, opacity * alpha)
    context.lineWidth = Math.max(0.8, width * weight)
    context.beginPath()
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
    context.stroke()
  })
  const pulse = wrap(time * 1.4)
  drawGlow(context, lerp(a.x, b.x, pulse), lerp(a.y, b.y, pulse), 26 * weight, CYAN, 0.9 * alpha)
  drawGlow(context, a.x, a.y, 34 * weight, CYAN, 0.8 * alpha)
}

/** Corpo com contorno de luz: a mesma silhueta em claro, deslocada, por baixo. */
function drawBody(context: Context, body: Point & { turn: number }, size: number, pose: Pose, near: boolean) {
  context.save()
  context.translate(body.x, body.y)
  context.rotate(body.turn)
  const passes = near
    ? [{ dx: -size * 0.011, dy: -size * 0.012, tint: '#9fdcf5' }, { dx: size * 0.01, dy: size * 0.004, tint: '#ff7a4a' }, { dx: 0, dy: 0, tint: '' }]
    : [{ dx: 0, dy: 0, tint: '#22323f' }]
  passes.forEach(({ dx, dy, tint }) => {
    // O deslocamento é em coordenadas da tela, para a luz não girar com o corpo.
    const cos = Math.cos(-body.turn)
    const sin = Math.sin(-body.turn)
    context.save()
    context.translate(dx * cos - dy * sin, dx * sin + dy * cos)
    silhouette(context, size, pose, tint)
    context.restore()
  })
  context.restore()
}

function silhouette(context: Context, size: number, pose: Pose, tint: string) {
  const tone = (color: string) => tint || color
  const limb = (x: number, y: number, angle: number, length: number, start: number, end: number, color: string) => {
    const toX = x + Math.sin(angle) * length
    const toY = y + Math.cos(angle) * length
    const nx = Math.cos(angle)
    const ny = -Math.sin(angle)
    context.fillStyle = tone(color)
    context.beginPath()
    context.moveTo(x + nx * start, y + ny * start)
    context.quadraticCurveTo(lerp(x, toX, 0.4) + nx * start * 1.12, lerp(y, toY, 0.4) + ny * start * 1.12, toX + nx * end, toY + ny * end)
    context.lineTo(toX - nx * end, toY - ny * end)
    context.lineTo(x - nx * start, y - ny * start)
    context.closePath()
    context.fill()
    context.beginPath()
    context.arc(x, y, start, 0, TAU)
    context.arc(toX, toY, end, 0, TAU)
    context.fill()
    return { x: toX, y: toY }
  }
  const leg = ([hip, knee]: [number, number], color: string, boot: string) => {
    const joint = limb(0, 0, hip, size * 0.235, size * 0.058, size * 0.04, color)
    const foot = limb(joint.x, joint.y, hip + knee, size * 0.225, size * 0.043, size * 0.026, boot)
    limb(foot.x, foot.y, hip + knee + 1.15, size * 0.075, size * 0.027, size * 0.018, boot)
  }
  const top = { x: Math.sin(pose.lean) * size * 0.27, y: -Math.cos(pose.lean) * size * 0.27 }
  const arm = ([shoulder, elbow]: [number, number], color: string, glove: string) => {
    const joint = limb(top.x, top.y, shoulder, size * 0.155, size * 0.042, size * 0.031, color)
    const wrist = limb(joint.x, joint.y, shoulder + elbow, size * 0.14, size * 0.034, size * 0.024, glove)
    context.beginPath()
    context.arc(wrist.x, wrist.y, size * 0.03, 0, TAU)
    context.fill()
  }

  leg(pose.legR, '#151d2f', '#0b101b')
  arm(pose.armR, '#18213a', '#0b101b')
  leg(pose.legL, '#1f2a43', '#121a2b')

  context.save()
  context.rotate(pose.lean)
  context.fillStyle = tone('#1c2742')
  context.beginPath()
  context.moveTo(-size * 0.06, size * 0.03)
  context.quadraticCurveTo(-size * 0.05, -size * 0.12, -size * 0.092, -size * 0.27)
  context.quadraticCurveTo(0, -size * 0.35, size * 0.085, -size * 0.27)
  context.quadraticCurveTo(size * 0.078, -size * 0.12, size * 0.062, size * 0.03)
  context.closePath()
  context.fill()
  // Capuz pontudo com viseira acesa.
  context.beginPath()
  context.moveTo(-size * 0.05, -size * 0.28)
  context.quadraticCurveTo(-size * 0.115, -size * 0.36, -size * 0.1, -size * 0.44)
  context.quadraticCurveTo(-size * 0.02, -size * 0.51, size * 0.058, -size * 0.45)
  context.quadraticCurveTo(size * 0.085, -size * 0.39, size * 0.05, -size * 0.33)
  context.quadraticCurveTo(size * 0.03, -size * 0.29, size * 0.03, -size * 0.27)
  context.closePath()
  context.fill()
  if (!tint) {
    context.fillStyle = '#0a0e19'
    context.beginPath()
    context.ellipse(size * 0.03, -size * 0.395, size * 0.04, size * 0.055, 0.1, 0, TAU)
    context.fill()
    context.fillStyle = '#c8f6ff'
    context.beginPath()
    context.moveTo(size * 0.004, -size * 0.418)
    context.lineTo(size * 0.07, -size * 0.405)
    context.lineTo(size * 0.066, -size * 0.387)
    context.lineTo(size * 0.012, -size * 0.394)
    context.fill()
    drawGlow(context, size * 0.05, -size * 0.4, size * 0.1, CYAN, 0.75)
    context.strokeStyle = '#3a4d78'
    context.lineWidth = size * 0.012
    context.beginPath()
    context.moveTo(-size * 0.06, -size * 0.25)
    context.lineTo(size * 0.055, -size * 0.03)
    context.stroke()
    context.fillStyle = RED
    context.fillRect(-size * 0.064, -size * 0.012, size * 0.126, size * 0.022)
    context.beginPath()
    context.ellipse(-size * 0.005, -size * 0.29, size * 0.07, size * 0.034, 0.12, 0, TAU)
    context.fill()
  }
  context.restore()
  arm(pose.armL, '#263455', '#141c2e')
}

/* ── Cidade ───────────────────────────────────────────────────────────────── */

/** Faixas de voo na pintura: início, controle, fim e tamanho em cada ponta. */
const LANES: Array<[number, number, number, number, number, number, number, number]> = [
  [0.5, 0.43, 0.42, 0.5, 0.2, 0.62, 0.12, 1.5],
  [1.02, 0.3, 0.72, 0.4, 0.53, 0.42, 1.5, 0.1],
  [0.2, 0.5, 0.5, 0.56, 0.9, 0.5, 0.5, 0.75],
  [0.56, 0.44, 0.62, 0.62, 0.74, 1.08, 0.12, 2],
  [0.82, 0.7, 0.55, 0.62, 0.24, 0.66, 0.9, 0.6],
]

const BILLBOARDS: Array<[number, number, number, number, string]> = [
  [0.385, 0.2, 0.058, 0.23, RED],
  [0.632, 0.31, 0.056, 0.26, CYAN],
  [0.415, 0.46, 0.05, 0.13, '#b48cff'],
  [0.885, 0.62, 0.075, 0.2, AMBER],
  [0.8, 0.1, 0.05, 0.16, '#ff7ac0'],
]

const STEAM = [[0.255, 0.79], [0.075, 0.8], [0.8, 0.62]]

function lanePoint([ax, ay, bx, by, cx, cy, from, to]: (typeof LANES)[number], at: number) {
  const rest = 1 - at
  return {
    u: rest * rest * ax + 2 * rest * at * bx + at * at * cx,
    v: rest * rest * ay + 2 * rest * at * by + at * at * cy,
    size: lerp(from, to, at),
  }
}

function drawTraffic(context: Context, art: Art, sprite: ReturnType<typeof createSprite>, lane: (typeof LANES)[number], at: number, color: string) {
  const fade = smoothstep(at * 9) * smoothstep((1 - at) * 9)
  const head = lanePoint(lane, at)
  const size = head.size * art.scale
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  let previous = head
  for (let index = 1; index <= 6; index += 1) {
    const next = lanePoint(lane, Math.max(0, at - index * 0.014))
    context.strokeStyle = withAlpha(color, (0.6 - index * 0.085) * fade)
    context.lineWidth = Math.max(0.8, 5 * size * (1 - index * 0.1))
    context.beginPath()
    context.moveTo(art.x(previous.u), art.y(previous.v))
    context.lineTo(art.x(next.u), art.y(next.v))
    context.stroke()
    previous = next
  }
  context.globalCompositeOperation = 'source-over'
  const facing = head.u >= previous.u ? 1 : -1
  sprite(context, art.x(head.u), art.y(head.v), size, 0, fade, facing)
  drawGlow(context, art.x(head.u) + facing * 42 * size, art.y(head.v) + 3 * size, 26 * size, '#e8f8ff', 0.9 * fade)
}

function drawTrain(context: Context, art: Art, time: number) {
  const run = wrap(time, 9) / 5.2
  for (let index = 0; index < 34; index += 1) {
    const at = run * 1.35 - index * 0.0085
    if (at < 0 || at > 1) continue
    const depth = at ** 1.7
    const u = lerp(0.388, 0.9, depth)
    const v = lerp(0.552, 1.035, depth)
    const size = (3 + depth * 25) * art.scale
    const x = art.x(u)
    const y = art.y(v)
    context.fillStyle = index % 11 === 10 ? 'rgba(40,60,80,0.6)' : `rgba(226,250,255,${0.85 * smoothstep(at * 8)})`
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + size * 0.8, y + size * 0.74)
    context.lineTo(x + size * 0.8, y + size * 1.25)
    context.lineTo(x, y + size * 0.5)
    context.fill()
    if (index % 6 === 0) drawGlow(context, x, y + size * 0.6, size * 3.4, CYAN, 0.42)
  }
}

function createWindows(random: () => number) {
  const areas: Array<[number, number, number, number, number, string]> = [
    [0.07, 0.02, 0.13, 0.34, 20, AMBER],
    [0.3, 0.08, 0.1, 0.4, 24, '#cfeaff'],
    [0.32, 0.72, 0.1, 0.27, 30, AMBER],
    [0.59, 0.16, 0.12, 0.3, 26, '#cfeaff'],
    [0.53, 0.6, 0.1, 0.3, 24, AMBER],
    [0.735, 0.04, 0.1, 0.46, 24, '#ffd9a8'],
    [0.86, 0.03, 0.13, 0.9, 34, AMBER],
  ]
  const lights = areas.flatMap(([u, v, w, h, count, color]) => Array.from({ length: count }, () => ({
    u: u + Math.round(random() * 14) / 14 * w,
    v: v + Math.round(random() * 22) / 22 * h,
    phase: random() * TAU,
    speed: 0.16 + random() * 0.4,
    wide: 3 + random() * 6,
    color,
  })))
  return (context: Context, art: Art, time: number, joy: number) => {
    lights.forEach((light) => {
      const wave = Math.max(0, Math.sin(time * 5 - light.u * 14)) * joy
      const level = smoothstep(Math.sin(time * light.speed + light.phase) * 2.4) * 0.75 + wave
      if (level < 0.03) return
      context.fillStyle = withAlpha(light.color, clamp(level))
      context.fillRect(art.x(light.u), art.y(light.v), light.wide * art.scale, 4.5 * art.scale)
    })
  }
}

/** Painéis de luz com formas abstratas; no erro, as faixas saem do lugar. */
function drawBillboard(context: Context, art: Art, [u, v, w, h, color]: (typeof BILLBOARDS)[number], index: number, time: number, glitch: number, joy: number) {
  const width = w * 1672 * art.scale
  const height = h * 941 * art.scale
  const left = art.x(u) - width / 2
  const top = art.y(v) - height / 2 + Math.sin(time * 0.6 + index) * 4 * art.scale
  const alpha = 0.62 + Math.sin(time * 1.3 + index * 2) * 0.08 + joy * 0.3
  drawGlow(context, art.x(u), top + height / 2, height * 0.85, color, 0.24 + joy * 0.16)
  const slices = glitch > 0 ? 6 : 1
  for (let slice = 0; slice < slices; slice += 1) {
    const jolt = glitch > 0 ? Math.sin(Math.floor(time * 3) * 3.1 + slice * 2.7 + index) * width * 0.24 * Math.min(1, glitch) : 0
    context.save()
    context.translate(left + jolt, top)
    context.beginPath()
    context.rect(0, (height * slice) / slices, width, height / slices)
    context.clip()
    context.globalCompositeOperation = 'lighter'
    context.fillStyle = withAlpha(color, 0.15 * alpha)
    context.fillRect(0, 0, width, height)
    context.strokeStyle = withAlpha(color, alpha)
    context.fillStyle = withAlpha(color, alpha * 0.6)
    context.lineWidth = Math.max(1, 2.2 * art.scale)
    context.strokeRect(1, 1, width - 2, height - 2)
    context.beginPath()
    if (index % 3 === 0) {
      for (let ring = 0; ring < 4; ring += 1) {
        const grow = wrap(time * 0.22 + ring / 4)
        context.moveTo(width / 2 + grow * width * 0.42, height * 0.4)
        context.ellipse(width / 2, height * 0.4, grow * width * 0.42, grow * width * 0.42, 0, 0, TAU)
      }
      context.stroke()
      for (let bar = 0; bar < 6; bar += 1) {
        const tall = height * (0.05 + 0.13 * Math.abs(Math.sin(time * 1.7 + bar * 0.9)))
        context.fillRect(width * (0.12 + bar * 0.13), height * 0.94 - tall, width * 0.08, tall)
      }
    } else if (index % 3 === 1) {
      const middle = height * 0.36
      const radius = width * 0.36
      context.moveTo(width / 2 + radius, middle)
      context.arc(width / 2, middle, radius, 0, TAU)
      for (let line = 0; line < 4; line += 1) {
        const squash = Math.abs(Math.cos(time * 0.5 + (line / 4) * Math.PI))
        context.moveTo(width / 2 + radius * squash, middle)
        context.ellipse(width / 2, middle, radius * squash, radius, 0, 0, TAU)
      }
      for (let line = 0; line < 3; line += 1) {
        for (let x = 0; x <= 12; x += 1) {
          const px = width * (0.1 + (x / 12) * 0.8)
          const py = height * (0.72 + line * 0.08) + Math.sin(x * 0.9 + time * 2.4 + line) * height * 0.022
          if (x) context.lineTo(px, py)
          else context.moveTo(px, py)
        }
      }
      context.stroke()
    } else {
      for (let petal = 0; petal < 7; petal += 1) {
        const turn = (petal / 7) * TAU + time * 0.35
        const open = width * (0.2 + 0.06 * Math.sin(time * 1.1))
        context.moveTo(width / 2 + Math.cos(turn) * open, height / 2 + Math.sin(turn) * open)
        context.ellipse(width / 2 + Math.cos(turn) * open, height / 2 + Math.sin(turn) * open, width * 0.17, width * 0.07, turn, 0, TAU)
      }
      context.fill()
      context.stroke()
    }
    const scan = wrap(time * 0.3 + index * 0.3) * height
    context.fillStyle = withAlpha('#ffffff', 0.22)
    context.fillRect(0, scan, width, height * 0.035)
    context.restore()
  }
}

/** Luzes que já existem na pintura: cabo, balizas, neon vermelho, painel e fornalha. */
function drawArtLights(context: Context, art: Art, time: number) {
  const glow = (u: number, v: number, radius: number, color: string, alpha: number) => drawGlow(context, art.x(u), art.y(v), radius * art.scale, color, alpha)
  const pulse = wrap(time * 0.6)
  glow(lerp(0.128, 0.268, pulse), lerp(0.187, 0.31, pulse), 22, CYAN, 0.9 * Math.sin(pulse * Math.PI))
  glow(0.128, 0.187, 34, CYAN, 0.6 + Math.sin(time * 3) * 0.2)
  const beacon = smoothstep(Math.sin(time * 2.4) * 1.4)
  glow(0.162, 0.687, 46, RED, beacon)
  glow(0.192, 0.808, 46, RED, 1 - beacon)
  glow(0.085, 0.42, 150, '#ff8a2e', 0.3 + Math.sin(time * 5.1) * 0.05 + Math.sin(time * 7.7) * 0.05)
  glow(0.085, 0.52, 70, '#fff0cf', 0.4)
  for (let index = 0; index < 7; index += 1) {
    glow(0.744, 0.16 + index * 0.05, 48, '#ff2c3c', 0.16 + 0.5 * smoothstep(Math.sin(time * 1.6 - index * 0.7)))
    glow(0.758 + index * 0.014, 0.642 + index * 0.002, 13, '#ff5a3c', 0.35 + 0.6 * Math.max(0, Math.sin(time * 2.2 - index * 0.9)))
  }
  glow(0.725, 0.78, 60, '#ff2c3c', 0.3 + Math.sin(time * 1.7) * 0.18)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.fillStyle = 'rgba(150,230,255,0.65)'
  for (let bar = 0; bar < 22; bar += 1) {
    const tall = (0.006 + 0.032 * Math.abs(Math.sin(time * 1.4 + bar * 1.7) * Math.sin(time * 0.6 + bar))) * 941 * art.scale
    context.fillRect(art.x(0.217 + bar * 0.003), art.y(0.708 + bar * 0.0002) - tall, 3 * art.scale, tall)
  }
  context.strokeStyle = 'rgba(150,230,255,0.75)'
  context.lineWidth = 3 * art.scale
  ;[[0.307, 0.692, 1], [0.311, 0.78, -1.4]].forEach(([u, v, spin]) => {
    context.beginPath()
    context.ellipse(art.x(u), art.y(v), 27 * art.scale, 34 * art.scale, 0, time * spin, time * spin + 2.1)
    context.stroke()
  })
  context.restore()
}

function drawHoloBurst(context: Context, x: number, y: number, radius: number, color: string, alpha: number, time: number) {
  drawGlow(context, x, y, radius * 1.1, color, alpha * 0.45)
  context.save()
  context.translate(x, y)
  context.globalCompositeOperation = 'lighter'
  context.strokeStyle = withAlpha(color, alpha * 0.9)
  context.lineWidth = Math.max(1.4, radius * 0.018)
  context.beginPath()
  for (let ring = 1; ring <= 3; ring += 1) {
    const size = (radius * ring) / 3
    for (let side = 0; side < 6; side += 1) {
      const angle = (side / 6) * TAU + time * (ring % 2 ? 0.5 : -0.5)
      context.moveTo(Math.cos(angle) * size, Math.sin(angle) * size)
      context.lineTo(Math.cos(angle + 0.8) * size, Math.sin(angle + 0.8) * size)
    }
  }
  for (let ray = 0; ray < 18; ray += 1) {
    const angle = (ray / 18) * TAU
    context.moveTo(Math.cos(angle) * radius * 1.05, Math.sin(angle) * radius * 1.05)
    context.lineTo(Math.cos(angle) * radius * 1.22, Math.sin(angle) * radius * 1.22)
  }
  context.stroke()
  context.restore()
}

function drawRain(context: Context, { width, height, density }: LivingSceneViewport, rain: Array<Point & { depth: number }>) {
  const visible = Math.round(rain.length * density)
  for (let layer = 0; layer < 3; layer += 1) {
    context.strokeStyle = `rgba(196,226,240,${0.14 + layer * 0.12})`
    context.lineWidth = 0.7 + layer * 0.6
    context.beginPath()
    for (let index = layer; index < visible; index += 3) {
      const drop = rain[index]
      const length = height * (0.03 + layer * 0.024)
      context.moveTo(drop.x * width, drop.y * height)
      context.lineTo(drop.x * width - length * 0.12, drop.y * height + length)
    }
    context.stroke()
  }
}

function paintFarCar(context: Context) {
  context.fillStyle = '#1a2733'
  context.beginPath()
  context.moveTo(-40, 2)
  context.quadraticCurveTo(-34, -7, -14, -7)
  context.quadraticCurveTo(0, -15, 16, -6)
  context.quadraticCurveTo(38, -4, 42, 4)
  context.lineTo(30, 9)
  context.lineTo(-34, 9)
  context.closePath()
  context.fill()
  context.fillStyle = '#8fd4ea'
  context.beginPath()
  context.moveTo(-8, -7)
  context.quadraticCurveTo(2, -13, 13, -6)
  context.fill()
  context.fillStyle = RED
  context.fillRect(-41, 0, 5, 4)
  context.fillStyle = '#ffffff'
  context.fillRect(37, 1, 5, 3)
}

/** Carro voador grande, de lado, com frente para a direita. */
function paintNearCar(context: Context) {
  const hull = context.createLinearGradient(0, -40, 0, 40)
  hull.addColorStop(0, '#5a7690')
  hull.addColorStop(0.4, '#26364a')
  hull.addColorStop(1, '#0a0f1a')
  context.fillStyle = '#0b111c'
  context.beginPath()
  context.moveTo(-150, -12)
  context.lineTo(-182, -46)
  context.lineTo(-150, -44)
  context.lineTo(-104, -14)
  context.fill()
  context.fillStyle = hull
  context.beginPath()
  context.moveTo(-168, 2)
  context.quadraticCurveTo(-150, -22, -86, -24)
  context.quadraticCurveTo(-36, -54, 26, -48)
  context.quadraticCurveTo(66, -42, 92, -18)
  context.quadraticCurveTo(156, -10, 182, 12)
  context.quadraticCurveTo(168, 26, 120, 28)
  context.lineTo(-128, 28)
  context.quadraticCurveTo(-166, 24, -168, 2)
  context.closePath()
  context.fill()
  const glass = context.createLinearGradient(-60, -48, 60, -14)
  glass.addColorStop(0, '#0d2233')
  glass.addColorStop(0.55, '#6fc6e6')
  glass.addColorStop(1, '#173247')
  context.fillStyle = glass
  context.beginPath()
  context.moveTo(-68, -23)
  context.quadraticCurveTo(-26, -47, 22, -42)
  context.quadraticCurveTo(54, -36, 76, -18)
  context.quadraticCurveTo(10, -13, -68, -23)
  context.fill()
  context.strokeStyle = '#0a0f1a'
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(-6, -45)
  context.lineTo(-10, -17)
  context.moveTo(-10, -14)
  context.quadraticCurveTo(-18, 8, -4, 22)
  context.moveTo(-126, -8)
  context.lineTo(70, -2)
  context.stroke()
  context.fillStyle = '#05080f'
  ;[-104, 104].forEach((x) => {
    context.beginPath()
    context.ellipse(x, 28, 44, 13, 0, 0, TAU)
    context.fill()
  })
  context.strokeStyle = CYAN
  context.lineWidth = 3.4
  ;[-104, 104].forEach((x) => {
    context.beginPath()
    context.ellipse(x, 32, 36, 8, 0, 0.1, Math.PI - 0.1)
    context.stroke()
  })
  context.strokeStyle = 'rgba(200,236,250,0.75)'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(-160, -4)
  context.quadraticCurveTo(-140, -21, -86, -24)
  context.quadraticCurveTo(-36, -54, 26, -48)
  context.quadraticCurveTo(66, -42, 92, -18)
  context.quadraticCurveTo(150, -10, 178, 8)
  context.stroke()
  context.fillStyle = RED
  context.fillRect(-169, -2, 16, 9)
  context.fillRect(-120, 14, 210, 3)
  context.fillStyle = '#f4fdff'
  context.beginPath()
  context.moveTo(140, 2)
  context.lineTo(178, 11)
  context.lineTo(146, 12)
  context.fill()
}
