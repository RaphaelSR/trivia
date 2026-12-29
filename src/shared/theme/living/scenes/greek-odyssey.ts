import { createClouds, createFalling, createFireworks, createLayer, createSprite, drawGlow, fillGradient, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { bendJoint, createSparks, createSwell, drawFire, drawFoam, drawSplash, drawWing, paintShape, reach, sceneScale, stepFoot, traceTaper, type Point } from './adventure-kit'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const CREAM = '#fff4dc'
const CLAY = '#c4622d'
const BLUE = '#1e5fa0'
const GOLD = '#f2b53c'
const SUN = { x: 0.6, y: 0.21 }

const sea = createSwell([
  [0.5, 1.5, 100, 0.4, '#5fbfd6', '#3fa3c8'],
  [0.53, 3.5, 160, 0.5, '#46b0cd', '#2b8fbc'],
  [0.585, 7, 230, 0.6, '#35a2c6', '#1f7fb0'],
  [0.66, 11, 330, 0.7, '#2795bf', '#176ea2'],
  [0.745, 15, 430, 0.8, '#1f88b4', '#125f94'],
  [0.825, 17, 540, 0.9, '#2f9dbd', '#17709c'],
], { crest: '#e8fbff', foam: 'rgba(255,255,255,0.9)', glint: '#fff6cf', glintX: SUN.x, glow: 0.6 })

/** Odisseia: trirreme, ciclope atrás do monte, sereias, Pégaso e o cavalo de madeira, com moldura de ânfora. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent, viewport: initial }) {
    const sky = createLayer(paintSky, 30)
    const cliff = createLayer(paintCliff, 30)
    const hill = createLayer(paintHill, 30)
    const beach = createLayer(paintBeach, 0)
    const clouds = createClouds(random, '#ffffff', 5, 'rgba(110,150,190,0.2)')
    const branch = createSprite(330, 170, paintBranch)
    const horse = createSprite(280, 300, paintWoodenHorse)
    const sheep = createSprite(70, 54, paintSheep)
    const rock = createSprite(90, 80, paintRock)
    const frame = createLayer(paintFrame, 0)
    const meander = createSprite(40, 34, (context) => paintMeander(context, '#ffd469'))
    const sparks = createSparks(random, 200)
    const fireworks = createFireworks(random, [GOLD, '#ffffff', CLAY, '#3f9fd0'])
    const leaves = createFalling({
      random, count: 34, speed: [0.03, 0.07], sway: 0.03, wind: 0.03, size: [0.7, 1.4],
      draw(context, index) {
        context.fillStyle = ['#7f9a4a', '#a8b86a', '#f0c0a0', '#ffffff'][index % 4]
        context.beginPath()
        context.ellipse(0, 0, 7, 2.6, 0, 0, TAU)
        context.fill()
      },
    })
    const leaps: Array<{ x: number; age: number; size: number; facing: number }> = []
    const splashes: Array<{ x: number; y: number; age: number; size: number }> = []

    let view = initial
    let time = 0
    let giant = 1.5
    let bonk = 0
    let party = 0
    let wreath = 0
    let wreathAge = 0
    let nextLeap = 0.5
    let chain = 0
    let boulder: { from: Point; to: Point; age: number } | null = null
    let jolt = 0
    let rockets = 0
    let nextRocket = 0

    const giantSpot = () => ({ x: view.width * (view.width > view.height ? 0.835 : 0.78), y: view.height * 0.455, size: 250 * sceneScale(view) })
    const leap = (x: number, facing: number) => leaps.push({ x, age: 0, size: (84 + random() * 30) * sceneScale(view), facing })

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta / 3.8)
        wreath = Math.max(0, wreath - delta)
        wreathAge = wreath > 0 ? wreathAge + delta : 0
        bonk = Math.max(0, bonk - delta)
        jolt *= Math.exp(-0.9 * delta)
        const unit = sceneScale(view)
        const { width, height } = view

        if (bonk === 0 && party === 0) {
          const before = giant
          giant = wrap(giant + delta, 15)
          if (before < 6.35 && giant >= 6.35) {
            const spot = giantSpot()
            boulder = { from: [spot.x - spot.size * 0.42, spot.y - spot.size * 0.95], to: [width * (0.56 + random() * 0.06), height * 0.7], age: 0 }
          }
        }
        if (boulder) {
          boulder.age += delta / 1.5
          if (boulder.age >= 1) {
            splashes.push({ x: boulder.to[0], y: boulder.to[1], age: 0, size: 150 * unit })
            sparks.emit(boulder.to[0], boulder.to[1], { count: 24, speed: 330 * unit, color: '#ffffff', ttl: 1.1, size: 3 * unit, gravity: 460 * unit, angle: -Math.PI / 2, spread: 1.3 })
            emitAudioEvent?.({ cue: 'impact', x: boulder.to[0] / width, intensity: 0.3 })
            jolt = 1
            boulder = null
          }
        }

        nextLeap -= delta
        if (nextLeap <= 0) {
          if (chain > 0) {
            leap(width * (0.94 - chain * 0.095), 1)
            chain -= 1
            nextLeap = 0.17
          } else {
            leap(width * (0.36 + random() * 0.2), 1)
            nextLeap = 1.5 + random() * 2.2
          }
        }
        for (let index = leaps.length - 1; index >= 0; index -= 1) {
          const dolphin = leaps[index]
          const before = dolphin.age
          dolphin.age += delta / 1.45
          const at = (u: number) => dolphin.x + (u - 0.5) * dolphin.size * 2.1 * dolphin.facing
          if (before === 0) splashes.push({ x: at(0.06), y: sea.at(4, at(0.06), time, view), age: 0.1, size: dolphin.size * 0.4 })
          if (before < 0.9 && dolphin.age >= 0.9) splashes.push({ x: at(0.94), y: sea.at(4, at(0.94), time, view), age: 0, size: dolphin.size * 0.5 })
          if (dolphin.age >= 1) leaps.splice(index, 1)
        }
        for (let index = splashes.length - 1; index >= 0; index -= 1) {
          splashes[index].age += delta / 1.1
          if (splashes[index].age >= 1) splashes.splice(index, 1)
        }
        if (rockets > 0) {
          nextRocket -= delta
          if (nextRocket <= 0) {
            fireworks.launch((0.15 + random() * 0.7) * width, height * 0.6, height * (0.12 + random() * 0.2), 170 * unit)
            rockets -= 1
            nextRocket = 0.45
          }
        }
        fireworks.update(delta)
        sparks.update(delta)
        leaves.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          leaves.gust()
          nextLeap = 0
        }
        if (moment === 'correct' || moment === 'game-end') {
          const finale = moment === 'game-end'
          party = finale ? 2.4 : 1
          wreath = finale ? 9 : 4.2
          chain = 9
          nextLeap = 0
          bonk = 0
          rockets = finale ? 12 : 0
          leaves.gust()
          const { width, height } = view
          sparks.emit(width * SUN.x, height * SUN.y, { count: 40, speed: 380 * sceneScale(view), color: ['#ffe28a', '#ffffff'], ttl: 1.6, size: 3.4 * sceneScale(view), gravity: 60 })
        }
        if (moment === 'wrong') bonk = 3
      },
      render(context, viewport) {
        const { width, height } = viewport
        const unit = sceneScale(viewport)
        const wide = width > height
        const sway = Math.sin(time * 0.12)

        sky.draw(context, viewport, sway * 4)
        clouds.draw(context, viewport, time * 1.3, height * 0.08, height * 0.34, 0.92, unit * 0.85)
        drawSun(context, width * SUN.x, height * SUN.y, Math.min(width, height) * 0.075, time, party)
        if (wreath > 0) drawWreath(context, width * SUN.x, height * SUN.y, Math.min(width * 0.3, height * 0.17), wreathAge, wreath, time)
        fireworks.draw(context)
        drawWindGod(context, width * (wide ? 0.318 : 0.3), height * (wide ? 0.215 : 0.15), 158 * unit, time, party)

        const flight = wrap(time / 21 + 0.1) / 0.62
        if (flight < 1) {
          const px = lerp(-150 * unit, width + 150 * unit, flight)
          const py = height * (0.27 - Math.sin(flight * Math.PI) * 0.1 + Math.sin(flight * 11) * 0.016)
          drawPegasus(context, px, py, 136 * unit, time, -Math.cos(flight * Math.PI) * 0.16)
        }

        sea.draw(context, viewport, 0, time)
        sea.draw(context, viewport, 1, time)
        const spot = giantSpot()
        const act = giantAct(giant, bonk, party, time)
        drawCyclops(context, spot.x, spot.y, spot.size, act, time)
        if (act.rock) rock(context, spot.x + act.rockAt[0] * spot.size, spot.y + act.rockAt[1] * spot.size + act.drop * spot.size, unit * 1.25, act.rockTurn)
        hill.draw(context, viewport, sway * 5)
        drawFingers(context, spot.x + sway * 5, spot.y, spot.size, act)
        ;[[-0.62, 0.32, 1], [-0.36, 0.5, 1.15], [0.36, 0.42, 1.1]].forEach(([dx, dy, size], index) => {
          const hop = Math.abs(Math.sin(time * (1.4 + party * 6) + index * 2)) * (2 + party * 16) * unit
          sheep(context, spot.x + dx * spot.size, spot.y + dy * spot.size - hop, size * unit, Math.sin(time * 1.3 + index) * 0.05, 1, index % 2 ? -1 : 1)
        })
        sea.draw(context, viewport, 2, time)

        // Trirreme: o casco fica atrás da onda, e os remos entram nela.
        const shipX = width * (wide ? 0.44 : 0.52) + Math.sin(time * 0.17) * width * 0.045
        const long = Math.min(500 * unit, width * 0.82)
        const shipY = sea.at(2, shipX, time, viewport) + long * 0.09
        const slope = (sea.at(2, shipX + long * 0.3, time, viewport) - sea.at(2, shipX - long * 0.3, time, viewport)) / (long * 0.6)
        const tilt = slope * 0.7 + Math.sin(time * 0.8) * 0.012 + Math.sin(time * 5) * jolt * 0.05
        const stroke = time * (2.3 + party * 1.6)
        const place = (draw: () => void) => {
          context.save()
          context.translate(shipX, shipY)
          context.rotate(tilt)
          draw()
          context.restore()
        }
        place(() => drawTrireme(context, long, time, stroke, party))
        sea.draw(context, viewport, 3, time)
        place(() => drawOars(context, long, stroke))
        drawWhirlpool(context, width * (wide ? 0.665 : 0.72), height * 0.715, 104 * unit, time)
        cliff.draw(context, viewport, sway * 8)
        const temple = templeSpot(viewport)
        ;[-0.62, 0.62].forEach((side, index) => {
          const fx = temple.x + side * temple.size + sway * 8
          const fire = temple.size * (0.07 + party * 0.05)
          drawGlow(context, fx, temple.y - temple.size * 0.2, fire * 5, '#ffb347', 0.5)
          drawFire(context, fx, temple.y - temple.size * 0.155, fire, time * 7 + index * 2)
        })
        if (boulder) {
          const { from, to, age } = boulder
          rock(context, lerp(from[0], to[0], age), lerp(from[1], to[1], age) - Math.sin(age * Math.PI) * height * 0.13, unit * lerp(1.25, 0.8, age), age * 7)
        }
        leaps.forEach((dolphin) => {
          const u = clamp(dolphin.age)
          const x = dolphin.x + (u - 0.5) * dolphin.size * 2.1 * dolphin.facing
          const base = sea.at(4, x, time, viewport)
          const y = base + dolphin.size * 0.36 - Math.sin(u * Math.PI) * dolphin.size * 1.35
          drawDolphin(context, x, y, dolphin.size, (u - 0.5) * 2.1, dolphin.facing)
        })
        splashes.forEach((splash) => drawSplash(context, splash.x, splash.y, splash.size, clamp(splash.age)))
        sea.draw(context, viewport, 4, time)
        drawSirens(context, width * (wide ? 0.175 : 0.24), height * 0.835, 150 * unit, time, party)
        sea.draw(context, viewport, 5, time)
        beach.draw(context, viewport)

        // Cavalo de madeira puxado pela praia.
        const pace = 46 * unit
        const span = width + 900 * unit
        const travel = wrap(time * pace + span * 0.3, span)
        const front = travel - 260 * unit
        const ground = height * (wide ? 0.925 : 0.9)
        drawHorseTrain(context, front, ground, unit, travel, time, party, horse)

        leaves.draw(context, viewport)
        sparks.draw(context, false)
        ;[-1, 1].forEach((side) => {
          const wind = Math.sin(time * 0.9 + side) * 0.05 + Math.sin(time * 2.3 + side) * 0.015
          branch(context, side < 0 ? 118 * unit : width - 118 * unit, height * 0.034 + 64 * unit, unit * 1.05, side * (0.16 + wind), 1, -side)
        })
        frame.draw(context, viewport)
        drawFrameShine(context, viewport, meander, time, party)
      },
    }
  },
}

/* ── Céu ──────────────────────────────────────────────────────────────────── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.56, [[0, '#3f9ad8'], [0.45, '#8dcdec'], [0.8, '#d8eef0'], [1, '#fbe3b4']])
  drawGlow(context, width * SUN.x, height * SUN.y, Math.max(width, height) * 0.4, '#fff0b8', 0.7)
  const isles: ReadonlyArray<readonly [number, number, number, string]> = [[0.32, 0.2, 0.07, '#a9cfe0'], [0.58, 0.3, 0.1, '#8dbdd6'], [0.72, 0.16, 0.06, '#b4d6e2'], [0.97, 0.24, 0.12, '#8dbdd6']]
  isles.forEach(([x, wide, tall, color], index) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo((x - wide / 2) * width, height * 0.51)
    for (let step = 1; step < 14; step += 1) {
      const u = step / 14
      context.lineTo((x + (u - 0.5) * wide) * width, height * (0.51 - Math.sin(u * Math.PI) * tall * (0.75 + Math.sin(step * 1.9 + index) * 0.25)))
    }
    context.lineTo((x + wide / 2) * width, height * 0.51)
    context.fill()
  })
}

function drawSun(context: Context, x: number, y: number, radius: number, time: number, party: number) {
  context.save()
  context.translate(x, y)
  const long = radius * 9
  const gradient = context.createRadialGradient(0, 0, radius, 0, 0, long)
  gradient.addColorStop(0, `rgba(255,246,206,${0.5 + party * 0.12})`)
  gradient.addColorStop(1, 'rgba(255,246,206,0)')
  context.fillStyle = gradient
  context.rotate(time * 0.03)
  context.beginPath()
  for (let ray = 0; ray < 14; ray += 1) {
    const angle = (ray / 14) * TAU
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle) * long, Math.sin(angle) * long)
    context.lineTo(Math.cos(angle + 0.2) * long, Math.sin(angle + 0.2) * long)
  }
  context.fill()
  context.rotate(-time * 0.09)
  context.fillStyle = GOLD
  context.beginPath()
  for (let point = 0; point < 32; point += 1) {
    const angle = (point / 32) * TAU
    const reachOut = point % 2 ? radius * 1.06 : radius * (point % 4 ? 1.35 : 1.55)
    context.lineTo(Math.cos(angle) * reachOut, Math.sin(angle) * reachOut)
  }
  context.fill()
  const disc = context.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius)
  disc.addColorStop(0, '#fffbe0')
  disc.addColorStop(1, '#ffd05a')
  context.fillStyle = disc
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.restore()
}

/** Coroa de louros que brota folha por folha em volta do sol. */
function drawWreath(context: Context, x: number, y: number, radius: number, age: number, left: number, time: number) {
  const open = Math.min(smoothstep(age * 0.9), smoothstep(left))
  ;[-1, 1].forEach((side) => {
    for (let index = 0; index < 13; index += 1) {
      const u = index / 12
      const bloom = smoothstep(clamp(open * 2.2 - u * 1.2))
      if (bloom <= 0) continue
      const angle = Math.PI / 2 + side * (0.2 + u * 2.5)
      const cx = x + Math.cos(angle) * radius
      const cy = y + Math.sin(angle) * radius
      ;[-0.5, 0.5].forEach((lean) => {
        context.save()
        context.translate(cx, cy)
        context.rotate(angle + side * (Math.PI / 2 + lean) + Math.sin(time * 2 + index) * 0.05)
        context.scale(bloom, bloom)
        paintShape(context, () => {
          context.moveTo(0, 0)
          context.quadraticCurveTo(radius * 0.13, -radius * 0.1, radius * 0.31, 0)
          context.quadraticCurveTo(radius * 0.13, radius * 0.1, 0, 0)
          context.closePath()
        }, lean > 0 ? '#e0a02c' : '#f5c64e', '#fff3c0', radius * 0.02)
        context.restore()
      })
    }
  })
}

/** Nuvem com rosto que enche as bochechas e sopra a vela do navio. */
function drawWindGod(context: Context, x: number, y: number, size: number, time: number, party: number) {
  const breath = wrap(time / 7)
  const blow = breath > 0.4 ? Math.sin(((breath - 0.4) / 0.6) * Math.PI) : 0
  const puff = breath < 0.4 ? smoothstep(breath / 0.4) : 1 - smoothstep((breath - 0.4) / 0.6)
  const s = (value: number) => value * size
  context.save()
  context.translate(x + Math.sin(time * 0.3) * s(0.06), y + Math.sin(time * 0.5) * s(0.03))
  context.lineCap = 'round'
  for (let line = 0; line < 6; line += 1) {
    const age = wrap(time * 0.55 + line / 6)
    const alpha = Math.sin(age * Math.PI) * Math.max(blow, party * 0.8)
    if (alpha < 0.03) continue
    const from = s(0.5 + age * 0.75)
    const drop = s((line - 2.5) * 0.09 * (1 + age) + age * 0.24)
    context.strokeStyle = `rgba(255,255,255,${alpha * 0.95})`
    context.lineWidth = s(0.026)
    context.beginPath()
    context.moveTo(from, s(0.12) + drop)
    context.quadraticCurveTo(from + s(0.25), s(0.07) + drop, from + s(0.5), s(0.16) + drop)
    if (line % 2) context.arc(from + s(0.5), s(0.1) + drop, s(0.06), Math.PI / 2, -Math.PI * 0.8, true)
    context.stroke()
  }
  const cloud = context.createLinearGradient(0, -s(0.45), 0, s(0.4))
  cloud.addColorStop(0, '#ffffff')
  cloud.addColorStop(1, '#bcd8ec')
  paintShape(context, () => {
    const lobes: ReadonlyArray<readonly [number, number, number]> = [
      [-0.52, 0.08, 0.2], [-0.36, -0.14, 0.24], [-0.1, -0.3, 0.25], [0.16, -0.24, 0.2], [0, 0.04, 0.38], [-0.3, 0.22, 0.2], [0.02, 0.32, 0.17],
    ]
    lobes.forEach(([cx, cy, r]) => {
      context.moveTo(s(cx + r), s(cy))
      context.arc(s(cx), s(cy), s(r), 0, TAU)
    })
    context.moveTo(s(0.42 + puff * 0.05), s(0.14))
    context.arc(s(0.23), s(0.14), s(0.19 + puff * 0.06), 0, TAU)
  }, cloud, '#ffffff', s(0.03), 0.6, -1)
  context.strokeStyle = '#5b86a8'
  context.lineWidth = s(0.024)
  context.beginPath()
  context.moveTo(s(0.02), -s(0.02))
  context.quadraticCurveTo(s(0.08), s(0.035 - blow * 0.05), s(0.14), -s(0.02))
  context.moveTo(s(0.25), -s(0.03))
  context.quadraticCurveTo(s(0.29), s(0.015 - blow * 0.04), s(0.33), -s(0.035))
  context.moveTo(s(0), -s(0.11 + blow * 0.02))
  context.quadraticCurveTo(s(0.07), -s(0.17), s(0.15), -s(0.11))
  context.moveTo(s(0.24), -s(0.12))
  context.quadraticCurveTo(s(0.3), -s(0.17), s(0.35), -s(0.12))
  context.moveTo(s(0.08), s(0.2))
  context.quadraticCurveTo(s(0.02), s(0.13), s(0.09), s(0.08))
  context.stroke()
  context.fillStyle = 'rgba(240,150,130,0.4)'
  context.beginPath()
  context.arc(s(0.17), s(0.15), s(0.075 + puff * 0.02), 0, TAU)
  context.fill()
  context.fillStyle = '#5b86a8'
  context.beginPath()
  context.ellipse(s(0.41 + puff * 0.03), s(0.13), s(0.03), s(0.026 + blow * 0.03), 0, 0, TAU)
  context.fill()
  context.restore()
}

function drawPegasus(context: Context, x: number, y: number, size: number, time: number, tilt: number) {
  const s = (value: number) => value * size
  const gait = time * 1.15
  const flap = time * 5
  const coat = '#fdf8ee'
  const shadow = '#b9c6dc'
  const rim = '#ffe9b0'
  const edge = s(0.02)
  context.save()
  context.translate(x, y - Math.sin(flap - 0.7) * s(0.04))
  context.rotate(tilt)
  const wing = { span: s(1.02), chord: s(0.36), color: '#ffffff', tip: '#e8b850', rim, feathers: 7 }
  drawWing(context, [s(0.18), -s(0.16)], -1, flap, 0.8, { ...wing, color: '#ccd8ea', tip: '#c09a50' })
  const leg = (root: number, offset: number, hind: boolean, back: boolean) => {
    const swing = Math.sin((gait + offset) * TAU)
    const start: Point = [s(root), s(0.02)]
    const hoof: Point = hind
      ? [s(root - 0.17 + swing * 0.2), s(0.4 - Math.max(0, swing) * 0.09)]
      : [s(root + 0.19 + swing * 0.18), s(0.33 - Math.max(0, swing) * 0.13)]
    const knee = bendJoint(start, hoof, s(0.23), s(0.23), hind ? -1 : 1)
    paintShape(context, () => {
      traceTaper(context, start, knee, s(0.078), s(0.034))
      traceTaper(context, knee, hoof, s(0.034), s(0.024))
    }, back ? shadow : coat, back ? undefined : rim, edge)
    context.fillStyle = '#b8862e'
    context.beginPath()
    context.arc(hoof[0], hoof[1], s(0.034), 0, TAU)
    context.fill()
  }
  leg(0.25, 0.12, false, true)
  leg(-0.28, 0.42, true, true)
  const wave = Math.sin(time * 5) * 0.04
  paintShape(context, () => {
    context.moveTo(-s(0.34), -s(0.14))
    context.quadraticCurveTo(-s(0.62), -s(0.24 + wave), -s(0.88), -s(0.02 - wave))
    context.quadraticCurveTo(-s(0.7), -s(0.02), -s(0.78), s(0.12 + wave))
    context.quadraticCurveTo(-s(0.52), s(0.06), -s(0.36), -s(0.02))
    context.closePath()
  }, '#f0c86a', '#fff6d0', edge)
  const body = context.createLinearGradient(0, -s(0.4), 0, s(0.14))
  body.addColorStop(0, '#ffffff')
  body.addColorStop(1, '#c6d2e6')
  paintShape(context, () => {
    context.moveTo(-s(0.36), -s(0.14))
    context.quadraticCurveTo(-s(0.1), -s(0.13), s(0.14), -s(0.19))
    context.quadraticCurveTo(s(0.3), -s(0.28), s(0.38), -s(0.5))
    context.quadraticCurveTo(s(0.44), -s(0.6), s(0.53), -s(0.53))
    context.lineTo(s(0.72), -s(0.38))
    context.quadraticCurveTo(s(0.75), -s(0.3), s(0.66), -s(0.29))
    context.lineTo(s(0.53), -s(0.35))
    context.quadraticCurveTo(s(0.47), -s(0.12), s(0.35), s(0.06))
    context.quadraticCurveTo(0, s(0.14), -s(0.28), s(0.08))
    context.quadraticCurveTo(-s(0.45), s(0.02), -s(0.36), -s(0.14))
    context.closePath()
    context.moveTo(s(0.4), -s(0.53))
    context.lineTo(s(0.42), -s(0.67))
    context.lineTo(s(0.49), -s(0.55))
    context.closePath()
  }, body, rim, edge)
  paintShape(context, () => {
    context.moveTo(s(0.45), -s(0.58))
    context.quadraticCurveTo(s(0.24), -s(0.6 + wave), s(0.02), -s(0.42 + wave))
    context.quadraticCurveTo(s(0.16), -s(0.42), s(0.02), -s(0.28 - wave))
    context.quadraticCurveTo(s(0.2), -s(0.28), s(0.17), -s(0.18))
    context.quadraticCurveTo(s(0.32), -s(0.3), s(0.4), -s(0.5))
    context.closePath()
  }, '#f0c86a', '#fff6d0', edge)
  context.fillStyle = '#2a2014'
  context.beginPath()
  context.arc(s(0.55), -s(0.45), s(0.018), 0, TAU)
  context.arc(s(0.695), -s(0.335), s(0.01), 0, TAU)
  context.fill()
  leg(0.29, 0.3, false, false)
  leg(-0.24, 0.6, true, false)
  drawWing(context, [s(0.18), -s(0.12)], 1, flap, 0.8, wing)
  context.restore()
}

/* ── Terra ────────────────────────────────────────────────────────────────── */

function templeSpot({ width, height }: LivingSceneViewport) {
  const wide = width > height
  return { x: width * (wide ? 0.125 : 0.2), y: height * (wide ? 0.375 : 0.4), size: Math.min(width * (wide ? 0.17 : 0.34), height * 0.3) }
}

function paintCliff(context: Context, viewport: LivingSceneViewport) {
  const { height } = viewport
  const spot = templeSpot(viewport)
  const unit = sceneScale(viewport)
  const right = spot.x + spot.size * 0.95
  const base = height * 0.79
  const edge: Point[] = Array.from({ length: 12 }, (_, index) => {
    const u = index / 11
    return [right + Math.sin(index * 2.3) * 11 * unit + u * u * 46 * unit, lerp(spot.y + 4, base, u)]
  })
  const stone = context.createLinearGradient(0, spot.y, right, base)
  stone.addColorStop(0, '#fffaf0')
  stone.addColorStop(0.5, '#eddcc4')
  stone.addColorStop(1, '#b79a86')
  paintShape(context, () => {
    context.moveTo(-40, base)
    context.lineTo(-40, spot.y)
    context.lineTo(right - 10 * unit, spot.y)
    edge.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
  }, stone, '#ffffff', 3 * unit, 1, -1)
  for (let index = 0; index < 34; index += 1) {
    const u = (index * 0.618) % 1
    const v = ((index * 0.37) % 1) ** 0.9
    const x = -20 + u * (right - 10)
    const y = lerp(spot.y + 16 * unit, base - 20 * unit, v)
    const tall = (24 + (index % 5) * 14) * unit
    context.fillStyle = index % 3 ? 'rgba(150,120,110,0.26)' : 'rgba(255,255,255,0.6)'
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + 17 * unit, y + 6 * unit)
    context.lineTo(x + 9 * unit, y + tall)
    context.lineTo(x - 5 * unit, y + tall * 0.7)
    context.fill()
  }
  context.fillStyle = '#8fa858'
  context.beginPath()
  context.moveTo(-40, spot.y - 3 * unit)
  context.lineTo(right - 6 * unit, spot.y - 3 * unit)
  for (let index = 0; index <= 14; index += 1) {
    context.lineTo(lerp(right, -40, index / 14), spot.y + (index % 2 ? 15 : 5) * unit)
  }
  context.fill()
  // Casinhas brancas na encosta
  ;[[0.34, 0.2, 1], [0.6, 0.32, 0.9], [0.18, 0.46, 1.1], [0.46, 0.55, 1]].forEach(([u, v, scale], index) => {
    const x = right * u
    const y = lerp(spot.y, base, v)
    const wide = 46 * unit * scale
    paintShape(context, () => context.rect(x, y, wide, wide * 0.72), '#ffffff', '#fff6d8', 3 * unit)
    context.fillStyle = 'rgba(110,140,180,0.3)'
    context.fillRect(x, y, wide * 0.3, wide * 0.72)
    context.fillStyle = BLUE
    context.beginPath()
    if (index % 2) context.arc(x + wide / 2, y, wide * 0.34, Math.PI, TAU)
    else context.rect(x - 2, y - 4 * unit, wide + 4, 5 * unit)
    context.rect(x + wide * 0.56, y + wide * 0.3, wide * 0.2, wide * 0.42)
    context.fill()
  })
  paintTemple(context, spot.x, spot.y, spot.size)
  ;[[-0.78, 0.5], [0.82, 0.44], [0.9, 0.3]].forEach(([offset, tall]) => {
    paintShape(context, () => {
      context.moveTo(spot.x + spot.size * offset, spot.y - spot.size * tall)
      context.quadraticCurveTo(spot.x + spot.size * (offset + 0.075), spot.y - spot.size * tall * 0.3, spot.x + spot.size * (offset + 0.02), spot.y)
      context.lineTo(spot.x + spot.size * (offset - 0.02), spot.y)
      context.quadraticCurveTo(spot.x + spot.size * (offset - 0.075), spot.y - spot.size * tall * 0.3, spot.x + spot.size * offset, spot.y - spot.size * tall)
      context.closePath()
    }, '#4f7040', '#b8cc78', 4 * unit)
  })
}

function paintTemple(context: Context, x: number, y: number, size: number) {
  const s = (value: number) => value * size
  const marble = context.createLinearGradient(x - s(0.5), 0, x + s(0.5), 0)
  marble.addColorStop(0, '#dcd2cc')
  marble.addColorStop(1, '#fffdf4')
  ;[0, 1, 2].forEach((step) => paintShape(context, () => context.rect(x - s(0.54 - step * 0.025), y - s(0.03 * (step + 1)), s(1.08 - step * 0.05), s(0.032)), marble, '#ffffff', s(0.008), 0.4, -1))
  context.fillStyle = '#8a7a86'
  context.fillRect(x - s(0.43), y - s(0.5), s(0.86), s(0.41))
  context.fillStyle = '#5c4a5c'
  context.fillRect(x - s(0.09), y - s(0.38), s(0.18), s(0.29))
  for (let column = 0; column < 6; column += 1) {
    const cx = x + s(-0.43 + column * 0.172)
    const shaft = context.createLinearGradient(cx - s(0.04), 0, cx + s(0.04), 0)
    shaft.addColorStop(0, '#c4b6b4')
    shaft.addColorStop(0.55, '#fffdf6')
    shaft.addColorStop(1, '#ebe0d4')
    context.fillStyle = shaft
    context.beginPath()
    context.moveTo(cx - s(0.038), y - s(0.09))
    context.lineTo(cx - s(0.029), y - s(0.48))
    context.lineTo(cx + s(0.029), y - s(0.48))
    context.lineTo(cx + s(0.038), y - s(0.09))
    context.fill()
    context.strokeStyle = 'rgba(130,110,120,0.35)'
    context.lineWidth = s(0.005)
    context.beginPath()
    ;[-0.014, 0, 0.014].forEach((flute) => {
      context.moveTo(cx + s(flute * 1.2), y - s(0.1))
      context.lineTo(cx + s(flute), y - s(0.47))
    })
    context.stroke()
    context.fillStyle = '#fff8e8'
    context.fillRect(cx - s(0.05), y - s(0.51), s(0.1), s(0.03))
    context.fillRect(cx - s(0.046), y - s(0.108), s(0.092), s(0.02))
  }
  paintShape(context, () => context.rect(x - s(0.52), y - s(0.58), s(1.04), s(0.075)), marble, '#ffffff', s(0.01), 0.4, -1)
  for (let block = 0; block < 13; block += 1) {
    context.fillStyle = block % 2 ? CLAY : BLUE
    context.fillRect(x - s(0.49) + s(block * 0.0765), y - s(0.565), s(0.05), s(0.042))
  }
  paintShape(context, () => {
    context.moveTo(x - s(0.57), y - s(0.58))
    context.lineTo(x, y - s(0.79))
    context.lineTo(x + s(0.57), y - s(0.58))
    context.closePath()
  }, marble, '#ffffff', s(0.018), 0.4, -1)
  context.fillStyle = BLUE
  context.beginPath()
  context.moveTo(x - s(0.42), y - s(0.605))
  context.lineTo(x, y - s(0.755))
  context.lineTo(x + s(0.42), y - s(0.605))
  context.fill()
  context.fillStyle = GOLD
  context.beginPath()
  context.arc(x, y - s(0.66), s(0.034), 0, TAU)
  context.fill()
  ;[-0.17, -0.09, 0.09, 0.17].forEach((offset) => {
    context.beginPath()
    context.arc(x + s(offset), y - s(0.645 - Math.abs(offset) * 0.14), s(0.017), 0, TAU)
    context.rect(x + s(offset - 0.018), y - s(0.63 - Math.abs(offset) * 0.14), s(0.036), s(0.04 - Math.abs(offset) * 0.08))
    context.fill()
  })
  context.fillStyle = CLAY
  ;[[-0.57, 0.6], [0, 0.82], [0.57, 0.6]].forEach(([offset, tall]) => {
    context.beginPath()
    context.arc(x + s(offset), y - s(tall), s(0.028), 0, TAU)
    context.fill()
  })
  ;[-0.62, 0.62].forEach((side) => {
    context.fillStyle = '#6b4a34'
    context.fillRect(x + s(side - 0.012), y - s(0.13), s(0.024), s(0.13))
    context.beginPath()
    context.moveTo(x + s(side - 0.05), y - s(0.16))
    context.lineTo(x + s(side + 0.05), y - s(0.16))
    context.lineTo(x + s(side + 0.02), y - s(0.115))
    context.lineTo(x + s(side - 0.02), y - s(0.115))
    context.fill()
  })
}

function paintHill(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const wide = width > height
  const unit = sceneScale(viewport)
  const left = width * (wide ? 0.665 : 0.5)
  const top = height * 0.448
  const base = height * 0.7
  const grass = context.createLinearGradient(0, top, 0, base)
  grass.addColorStop(0, '#b4c46a')
  grass.addColorStop(0.55, '#7f9c4c')
  grass.addColorStop(1, '#c9b48a')
  paintShape(context, () => {
    context.moveTo(left - 30 * unit, base)
    context.bezierCurveTo(left + 20 * unit, height * 0.58, width * (wide ? 0.735 : 0.6), top + 5, width * (wide ? 0.82 : 0.76), top)
    context.bezierCurveTo(width * 0.91, top - 5, width * 0.96, height * 0.5, width + 40, height * 0.47)
    context.lineTo(width + 40, base)
    context.closePath()
  }, grass, '#f4f0b0', 5 * unit, -0.6, -1)
  context.fillStyle = 'rgba(70,100,50,0.25)'
  for (let index = 0; index < 44; index += 1) {
    const u = (index * 0.618) % 1
    const x = lerp(left + 60 * unit, width + 20, u)
    const y = lerp(height * 0.51, base - 16 * unit, (index * 0.37) % 1)
    context.beginPath()
    context.moveTo(x - 6 * unit, y)
    context.lineTo(x - 2 * unit, y - 10 * unit)
    context.lineTo(x, y)
    context.lineTo(x + 4 * unit, y - 8 * unit)
    context.lineTo(x + 6 * unit, y)
    context.fill()
  }
  // Oliveiras
  ;[[0.955, 0.565, 1.05], [0.745, 0.6, 0.78]].forEach(([u, v, scale]) => {
    const x = width * u
    const y = height * v
    const size = 88 * unit * scale
    paintShape(context, () => {
      traceTaper(context, [x, y], [x - size * 0.08, y - size * 0.5], size * 0.13, size * 0.07)
      traceTaper(context, [x - size * 0.06, y - size * 0.4], [x - size * 0.34, y - size * 0.75], size * 0.06, size * 0.03)
      traceTaper(context, [x - size * 0.05, y - size * 0.42], [x + size * 0.28, y - size * 0.78], size * 0.06, size * 0.03)
    }, '#7a5f48', '#e8d0a0', 2 * unit, -1, -0.4)
    ;[[-0.38, -0.86, 0.3], [0.02, -1.04, 0.36], [0.4, -0.86, 0.3], [0.02, -0.76, 0.26]].forEach(([dx, dy, r], order) => {
      paintShape(context, () => context.ellipse(x + dx * size, y + dy * size, r * size, r * size * 0.74, 0, 0, TAU), order % 2 ? '#8fa565' : '#748e50', '#d4dc98', 4 * unit, -0.6, -1)
    })
    context.fillStyle = '#4a3a58'
    for (let olive = 0; olive < 12; olive += 1) {
      context.beginPath()
      context.arc(x + Math.sin(olive * 2.7) * size * 0.52, y - size * (0.82 + Math.cos(olive * 1.9) * 0.24), 2.4 * unit, 0, TAU)
      context.fill()
    }
  })
  for (let index = 0; index < 15; index += 1) {
    const x = lerp(left - 34 * unit, width + 10, index / 14)
    const size = (22 + (index % 4) * 8) * unit
    paintShape(context, () => {
      context.moveTo(x - size, base + 9 * unit)
      context.lineTo(x - size * 0.6, base - size * 0.5)
      context.lineTo(x + size * 0.2, base - size * 0.7)
      context.lineTo(x + size, base + 9 * unit)
      context.closePath()
    }, index % 2 ? '#d8c4a4' : '#c2a98c', '#fff4d8', 3 * unit, -0.8, -1)
  }
}

function paintBeach(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const wide = width > height
  const top = (x: number) => height * (wide ? 0.895 : 0.872) + Math.sin(x * 0.008) * 5 + Math.sin(x * 0.021 + 1) * 2
  const line = (offset: number) => {
    context.beginPath()
    for (let x = 0; x <= width + 10; x += 10) context.lineTo(x, top(x) + offset)
  }
  line(-3)
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.lineWidth = 9
  context.stroke()
  line(0)
  context.lineTo(width + 10, height)
  context.lineTo(0, height)
  context.closePath()
  const sand = context.createLinearGradient(0, height * 0.87, 0, height)
  sand.addColorStop(0, '#fbe6b8')
  sand.addColorStop(1, '#dfb478')
  context.fillStyle = sand
  context.fill()
  for (let index = 0; index < 110; index += 1) {
    const x = ((index * 0.618) % 1) * width
    const y = top(x) + 8 + (index * 7.7) % (height * 0.09)
    context.fillStyle = index % 4 ? 'rgba(160,110,60,0.28)' : 'rgba(255,255,255,0.75)'
    context.fillRect(x, y, 5, 1.8)
  }
  const unit = sceneScale(viewport)
  ;[[0.035, 1, -0.05], [0.09, 0.72, 0.1], [0.965, 0.95, 0.06]].forEach(([u, scale, tilt]) => {
    context.save()
    context.translate(width * u, height * (wide ? 0.94 : 0.905))
    context.rotate(tilt)
    paintAmphora(context, 104 * unit * scale)
    context.restore()
  })
}

function paintAmphora(context: Context, size: number) {
  const s = (value: number) => value * size
  const vase = () => {
    context.moveTo(-s(0.1), 0)
    context.quadraticCurveTo(-s(0.08), -s(0.08), -s(0.2), -s(0.3))
    context.quadraticCurveTo(-s(0.34), -s(0.58), -s(0.09), -s(0.7))
    context.lineTo(-s(0.08), -s(0.92))
    context.lineTo(-s(0.14), -s(0.97))
    context.lineTo(s(0.14), -s(0.97))
    context.lineTo(s(0.08), -s(0.92))
    context.lineTo(s(0.09), -s(0.7))
    context.quadraticCurveTo(s(0.34), -s(0.58), s(0.2), -s(0.3))
    context.quadraticCurveTo(s(0.08), -s(0.08), s(0.1), 0)
    context.closePath()
  }
  context.fillStyle = 'rgba(120,70,30,0.3)'
  context.beginPath()
  context.ellipse(s(0.05), 0, s(0.26), s(0.045), 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#8a3c1a'
  context.lineWidth = s(0.045)
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    context.moveTo(side * s(0.09), -s(0.88))
    context.bezierCurveTo(side * s(0.3), -s(0.9), side * s(0.28), -s(0.7), side * s(0.2), -s(0.6))
  })
  context.stroke()
  paintShape(context, vase, CLAY, '#ffc890', s(0.03), 0.6, -0.8)
  context.save()
  context.beginPath()
  vase()
  context.clip()
  context.fillStyle = '#3a1c10'
  ;[[0.97, 0.05], [0.72, 0.03], [0.64, 0.03], [0.3, 0.03], [0.16, 0.16]].forEach(([top, tall]) => context.fillRect(-s(0.4), -s(top), s(0.8), s(tall)))
  context.lineWidth = s(0.03)
  context.strokeStyle = '#3a1c10'
  context.beginPath()
  for (let wave = -3; wave < 4; wave += 1) {
    context.moveTo(s(wave * 0.12 + 0.05), -s(0.45))
    context.arc(s(wave * 0.12), -s(0.45), s(0.05), 0, Math.PI * 1.5)
  }
  context.stroke()
  context.restore()
}

/* ── Ciclope ──────────────────────────────────────────────────────────────── */

type Act = { rise: number; hands: number; swing: number; look: number; rock: boolean; rockAt: Point; rockTurn: number; drop: number; daze: number; joy: number; smile: number }

/** Espia, levanta-se com a pedra, arremessa, admira o estrago e se esconde. */
function giantAct(clock: number, bonk: number, party: number, time: number): Act {
  const act: Act = { rise: 0.4, hands: 0, swing: 0, look: Math.sin(time * 0.9) * 0.8, rock: false, rockAt: [0, -1.18], rockTurn: 0.2, drop: 0, daze: 0, joy: 0, smile: 0 }
  if (party > 0) {
    const joy = smoothstep(party * 3)
    return { ...act, rise: 0.4 + joy * 0.6, hands: joy, joy, look: -0.4, smile: 1 }
  }
  if (bonk > 0) {
    const t = 3 - bonk
    const lifted = smoothstep(t / 0.45)
    const fallen = clamp((t - 0.6) / 0.22)
    const away = clamp((t - 0.82) / 0.7)
    return {
      ...act, rise: 0.4 + lifted * 0.6 - smoothstep((t - 2.3) / 0.7) * 0.6, hands: lifted * (1 - smoothstep((t - 0.6) / 0.4)),
      rock: t < 1.5, rockAt: [away * 0.45, -1.18], drop: fallen ** 2 * 0.28 - Math.sin(away * Math.PI) * 0.2 + away ** 2 * 0.9, rockTurn: 0.2 + away * 4,
      daze: smoothstep((t - 0.75) / 0.2) * (1 - smoothstep((t - 2.4) / 0.6)), look: 0,
    }
  }
  if (clock < 4) return act
  if (clock < 9.4) {
    const up = smoothstep((clock - 4) / 0.8)
    const lift = smoothstep((clock - 4.7) / 0.8)
    const wind = smoothstep((clock - 5.6) / 0.5)
    const toss = smoothstep((clock - 6.1) / 0.28)
    const relax = smoothstep((clock - 7) / 0.8)
    return {
      ...act, rise: 0.4 + up * 0.6, hands: lift * (1 - relax), swing: (wind * -0.4 + toss * 1.5) * (1 - relax), look: -0.8,
      rock: clock > 4.7 && clock < 6.35, rockAt: [(wind * 0.12 - toss * 0.5), lerp(-0.7, -1.18, lift) + toss * 0.16], smile: smoothstep((clock - 7.2) / 0.5),
    }
  }
  if (clock < 13) return { ...act, rise: lerp(1, 0.06, smoothstep((clock - 9.4) / 0.7)) }
  return { ...act, rise: lerp(0.06, 0.4, smoothstep((clock - 13) / 1.2)) }
}

function drawCyclops(context: Context, x: number, y: number, size: number, act: Act, time: number) {
  const s = (value: number) => value * size
  const skin = '#c98f62'
  const rim = '#ffe8b4'
  const edge = s(0.014)
  context.save()
  context.translate(x, y + (1 - act.rise) * s(0.92) - Math.abs(Math.sin(time * 7)) * act.joy * s(0.05))
  context.rotate(-act.swing * 0.12)
  const body = context.createLinearGradient(-s(0.35), 0, s(0.35), 0)
  body.addColorStop(0, shade(skin, 0.12))
  body.addColorStop(1, shade(skin, -0.32))
  const arm = (side: number) => {
    const shoulder: Point = [side * s(0.3), -s(0.42)]
    const wave = act.joy * Math.sin(time * 7 + side) * 0.06
    const hand: Point = [
      lerp(side * s(0.36), side * s(0.17 + act.joy * 0.22 + wave) - s(act.swing * 0.4), act.hands),
      lerp(-s(0.06), -s(1.06) + s(Math.max(0, act.swing) * 0.18), act.hands),
    ]
    const elbow = bendJoint(shoulder, hand, s(0.34), s(0.34), hand[1] < -s(0.5) ? -side : side)
    paintShape(context, () => {
      traceTaper(context, shoulder, elbow, s(0.1), s(0.075))
      traceTaper(context, elbow, hand, s(0.078), s(0.058))
      context.moveTo(hand[0] + s(0.075), hand[1])
      context.arc(hand[0], hand[1], s(0.075), 0, TAU)
    }, body, rim, edge, -0.7, -1)
  }
  arm(1)
  paintShape(context, () => {
    context.moveTo(-s(0.3), s(0.35))
    context.quadraticCurveTo(-s(0.42), -s(0.3), -s(0.3), -s(0.46))
    context.quadraticCurveTo(0, -s(0.6), s(0.3), -s(0.46))
    context.quadraticCurveTo(s(0.42), -s(0.3), s(0.3), s(0.35))
    context.closePath()
  }, body, rim, edge, -0.7, -1)
  // Pele de carneiro a tiracolo
  paintShape(context, () => {
    context.moveTo(-s(0.34), -s(0.42))
    context.quadraticCurveTo(-s(0.1), -s(0.2), s(0.34), -s(0.1))
    context.lineTo(s(0.33), s(0.36))
    context.lineTo(-s(0.33), s(0.36))
    context.quadraticCurveTo(-s(0.42), -s(0.1), -s(0.34), -s(0.42))
    context.closePath()
  }, '#f2e6cc', '#ffffff', edge, -0.7, -1)
  context.strokeStyle = 'rgba(150,120,90,0.5)'
  context.lineWidth = s(0.012)
  context.beginPath()
  for (let curl = 0; curl < 9; curl += 1) {
    const cx = -s(0.26 - (curl % 3) * 0.2)
    const cy = -s(0.12 - Math.floor(curl / 3) * 0.13)
    context.moveTo(cx + s(0.035), cy)
    context.arc(cx, cy, s(0.035), 0, Math.PI * 1.4)
  }
  context.stroke()
  arm(-1)

  // Cabeça
  context.translate(0, -s(0.68))
  context.rotate(act.daze * Math.sin(time * 6) * 0.12 + act.joy * Math.sin(time * 7) * 0.08)
  paintShape(context, () => {
    ;[-1, 1].forEach((side) => {
      context.moveTo(side * s(0.23) + s(0.05), s(0.01))
      context.ellipse(side * s(0.23), s(0.01), s(0.05), s(0.066), 0, 0, TAU)
    })
    context.moveTo(s(0.22), 0)
    context.ellipse(0, 0, s(0.22), s(0.235), 0, 0, TAU)
  }, body, rim, edge, -0.7, -1)
  paintShape(context, () => {
    ;[[-0.17, 0.12, 0.08], [-0.1, 0.2, 0.09], [0.02, 0.23, 0.1], [0.13, 0.18, 0.09], [0.18, 0.1, 0.07]].forEach(([cx, cy, r]) => {
      context.moveTo(s(cx + r), s(cy))
      context.arc(s(cx), s(cy), s(r), 0, TAU)
    })
  }, '#7a4a2a', '#d99a5c', edge, -0.7, -1)
  paintShape(context, () => {
    ;[[-0.14, -0.19, 0.07], [-0.04, -0.235, 0.08], [0.08, -0.22, 0.07], [0.16, -0.16, 0.06]].forEach(([cx, cy, r]) => {
      context.moveTo(s(cx + r), s(cy))
      context.arc(s(cx), s(cy), s(r), 0, TAU)
    })
  }, '#7a4a2a', '#d99a5c', edge, -0.7, -1)
  const mouth = act.smile * 0.05 + act.joy * 0.03
  context.fillStyle = '#5a1f1c'
  context.beginPath()
  context.moveTo(-s(0.085), s(0.125))
  context.quadraticCurveTo(0, s(0.13 + mouth * 1.8 + act.daze * 0.05), s(0.085), s(0.125))
  context.quadraticCurveTo(0, s(0.14 + act.daze * 0.02), -s(0.085), s(0.125))
  context.fill()
  context.strokeStyle = '#5a1f1c'
  context.lineWidth = s(0.012)
  context.lineCap = 'round'
  context.stroke()
  if (mouth > 0.02) {
    context.fillStyle = '#fffaf0'
    context.fillRect(-s(0.02), s(0.134), s(0.035), s(0.026))
  }
  paintShape(context, () => context.ellipse(-s(0.012), s(0.066), s(0.055), s(0.045), 0, 0, TAU), shade(skin, -0.1), rim, edge, -0.7, -1)
  const blink = wrap(time * 0.23) > 0.965 ? 0.08 : 1
  context.fillStyle = '#fffdf4'
  context.beginPath()
  context.ellipse(0, -s(0.055), s(0.092), s(0.078) * blink, 0, 0, TAU)
  context.fill()
  if (act.daze > 0.4) {
    context.strokeStyle = '#3b6b34'
    context.lineWidth = s(0.012)
    context.beginPath()
    for (let step = 0; step < 26; step += 1) {
      const angle = step * 0.55 + time * 7
      context.lineTo(Math.cos(angle) * s(step * 0.0026), -s(0.055) + Math.sin(angle) * s(step * 0.0026))
    }
    context.stroke()
  } else if (blink === 1) {
    const px = act.look * s(0.036)
    context.fillStyle = '#4f8a3f'
    context.beginPath()
    context.arc(px, -s(0.05), s(0.046), 0, TAU)
    context.fill()
    context.fillStyle = '#1a120c'
    context.beginPath()
    context.arc(px, -s(0.05), s(0.024), 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(px - s(0.016), -s(0.066), s(0.011), 0, TAU)
    context.fill()
  }
  context.strokeStyle = '#6b3f22'
  context.lineWidth = s(0.034)
  context.beginPath()
  context.moveTo(-s(0.1), -s(0.13 + act.joy * 0.03 - act.swing * 0.01))
  context.quadraticCurveTo(0, -s(0.18 + act.joy * 0.03), s(0.1), -s(0.13 + act.joy * 0.03))
  context.stroke()
  if (act.daze > 0) {
    for (let star = 0; star < 4; star += 1) {
      const angle = time * 4 + (star / 4) * TAU
      drawStar(context, Math.cos(angle) * s(0.3), -s(0.3) + Math.sin(angle) * s(0.07), s(0.05) * act.daze)
    }
  }
  context.restore()
}

/** Dedos apoiados na beira do monte enquanto ele espia. */
function drawFingers(context: Context, x: number, y: number, size: number, act: Act) {
  const hold = clamp(1 - act.hands * 3) * clamp((act.rise - 0.15) * 6)
  if (hold <= 0) return
  ;[-1, 1].forEach((side) => {
    for (let finger = 0; finger < 4; finger += 1) {
      const fx = x + side * size * 0.36 + (finger - 1.5) * size * 0.043
      const fy = y + size * (0.03 + Math.abs(side * 0.36) * 0.02 + (1 - hold) * 0.12)
      if (hold < 1 && act.rise < 0.4) context.globalAlpha = hold
      paintShape(context, () => context.ellipse(fx, fy, size * 0.022, size * 0.044, 0, 0, TAU), '#c98f62', '#ffe8b4', size * 0.01, -0.7, -1)
      context.globalAlpha = 1
    }
  })
}

function drawStar(context: Context, x: number, y: number, radius: number) {
  context.fillStyle = '#ffd23f'
  context.beginPath()
  for (let point = 0; point < 10; point += 1) {
    const angle = (point / 10) * TAU - Math.PI / 2
    const reachOut = point % 2 ? radius * 0.45 : radius
    context.lineTo(x + Math.cos(angle) * reachOut, y + Math.sin(angle) * reachOut)
  }
  context.fill()
}

function paintRock(context: Context) {
  paintShape(context, () => {
    ;[[-36, 6], [-28, -20], [-6, -33], [20, -27], [37, -6], [31, 19], [8, 32], [-22, 27]].forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
  }, '#a89684', '#fff0d0', 4, -0.7, -1)
  context.fillStyle = 'rgba(80,60,60,0.35)'
  context.beginPath()
  ;[[-6, -8], [16, -2], [31, 19], [8, 32], [-6, 14]].forEach(([x, y]) => context.lineTo(x, y))
  context.fill()
}

function paintSheep(context: Context) {
  context.strokeStyle = '#4a3a34'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.beginPath()
  ;[-12, -4, 7, 14].forEach((x) => {
    context.moveTo(x, 8)
    context.lineTo(x, 23)
  })
  context.stroke()
  paintShape(context, () => {
    ;[[-14, 0, 10], [-5, -8, 11], [7, -7, 11], [15, 2, 10], [0, 5, 14]].forEach(([x, y, r]) => {
      context.moveTo(x + r, y)
      context.arc(x, y, r, 0, TAU)
    })
  }, '#fff8ea', '#ffffff', 3, -0.6, -1)
  context.fillStyle = '#5a463c'
  context.beginPath()
  context.ellipse(24, -4, 7, 8.5, 0.5, 0, TAU)
  context.ellipse(19, -9, 5, 2.4, -0.5, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillRect(24, -7, 2.4, 2.4)
}

/* ── No mar ───────────────────────────────────────────────────────────────── */

/** Trirreme com a proa para +x; origem na linha d'água e `size` de comprimento. */
function drawTrireme(context: Context, size: number, time: number, stroke: number, party: number) {
  const s = (value: number) => value * size
  const edge = s(0.007)
  const wind = 0.9 + Math.sin(time * 1.3) * 0.1 + party * 0.15
  context.lineCap = 'round'
  context.lineJoin = 'round'

  context.strokeStyle = '#6b4a30'
  context.lineWidth = s(0.003)
  context.beginPath()
  ;[[-0.4, 0.17], [-0.2, 0.12], [0.22, 0.12], [0.42, 0.15]].forEach(([x, y]) => {
    context.moveTo(s(0.02), -s(0.56))
    context.lineTo(s(x), -s(y))
  })
  context.stroke()
  paintShape(context, () => traceTaper(context, [s(0.02), -s(0.08)], [s(0.02), -s(0.6)], s(0.011), s(0.007)), '#8a5c38', '#ffe2ac', edge, 1, 0)
  const push = s(0.075) * wind
  const sail = () => {
    context.moveTo(-s(0.17), -s(0.545))
    context.lineTo(s(0.21), -s(0.545))
    context.quadraticCurveTo(s(0.215) + push * 1.5, -s(0.36), s(0.19) + push * 0.5, -s(0.2))
    context.quadraticCurveTo(s(0.02) + push, -s(0.245), -s(0.15), -s(0.2))
    context.quadraticCurveTo(-s(0.16) + push * 1.2, -s(0.36), -s(0.17), -s(0.545))
    context.closePath()
  }
  const cloth = context.createLinearGradient(-s(0.17), 0, s(0.28), 0)
  cloth.addColorStop(0, '#d9c4a0')
  cloth.addColorStop(0.5, '#fffaf0')
  cloth.addColorStop(1, '#f2e2c4')
  paintShape(context, sail, cloth, '#ffffff', edge * 1.6, 0.7, -1)
  context.save()
  context.beginPath()
  sail()
  context.clip()
  context.strokeStyle = CLAY
  context.lineWidth = s(0.016)
  context.beginPath()
  context.moveTo(-s(0.2), -s(0.515))
  context.lineTo(s(0.3), -s(0.515))
  context.moveTo(-s(0.2) + push, -s(0.245))
  context.quadraticCurveTo(s(0.05) + push, -s(0.285), s(0.3) + push, -s(0.245))
  context.stroke()
  const cx = s(0.02) + push * 1.1
  const cy = -s(0.385)
  context.fillStyle = CLAY
  context.beginPath()
  for (let ray = 0; ray < 24; ray += 1) {
    const angle = (ray / 24) * TAU
    const radius = s(ray % 2 ? 0.055 : 0.092)
    context.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius)
  }
  context.fill()
  context.strokeStyle = '#fff4dc'
  context.lineWidth = s(0.009)
  context.beginPath()
  for (let step = 0; step < 24; step += 1) context.lineTo(cx + Math.cos(step * 0.5) * s(step * 0.00165), cy + Math.sin(step * 0.5) * s(step * 0.00165))
  context.stroke()
  context.restore()
  context.strokeStyle = '#8a5c38'
  context.lineWidth = s(0.013)
  context.beginPath()
  context.moveTo(-s(0.2), -s(0.548))
  context.lineTo(s(0.24), -s(0.548))
  context.stroke()

  // Remadores: tronco e cabeça vão e voltam com o remo.
  const pull = Math.sin(stroke) * 0.016
  for (let index = 0; index < 13; index += 1) {
    const x = -0.31 + index * 0.05 - pull
    const y = -0.118 - Math.abs(x) * 0.05
    context.fillStyle = index % 2 ? '#fff4dc' : CLAY
    context.beginPath()
    context.ellipse(s(x), s(y + 0.022), s(0.015), s(0.026), 0, 0, TAU)
    context.fill()
    context.fillStyle = ['#d9a47c', '#b87a50', '#8a5636'][index % 3]
    context.beginPath()
    context.arc(s(x + 0.003), s(y - 0.014), s(0.0135), 0, TAU)
    context.fill()
    context.fillStyle = '#3a2418'
    context.beginPath()
    context.arc(s(x + 0.001), s(y - 0.017), s(0.0138), Math.PI, TAU)
    context.fill()
  }

  const wood = context.createLinearGradient(0, -s(0.2), 0, s(0.06))
  wood.addColorStop(0, '#b8763e')
  wood.addColorStop(0.55, '#8a4f2c')
  wood.addColorStop(1, '#4f2c1e')
  paintShape(context, () => {
    context.moveTo(-s(0.52), -s(0.29))
    context.quadraticCurveTo(-s(0.42), -s(0.31), -s(0.43), -s(0.23))
    context.quadraticCurveTo(-s(0.43), -s(0.15), -s(0.32), -s(0.1))
    context.quadraticCurveTo(0, -s(0.075), s(0.34), -s(0.11))
    context.quadraticCurveTo(s(0.43), -s(0.13), s(0.445), -s(0.23))
    context.quadraticCurveTo(s(0.47), -s(0.255), s(0.49), -s(0.22))
    context.quadraticCurveTo(s(0.475), -s(0.09), s(0.455), -s(0.035))
    context.lineTo(s(0.58), -s(0.012))
    context.lineTo(s(0.57), s(0.018))
    context.lineTo(s(0.4), s(0.05))
    context.lineTo(-s(0.34), s(0.05))
    context.quadraticCurveTo(-s(0.49), -s(0.04), -s(0.5), -s(0.2))
    context.quadraticCurveTo(-s(0.5), -s(0.255), -s(0.545), -s(0.25))
    context.closePath()
  }, wood, '#ffe2ac', edge * 1.7, 0.5, -1)
  context.strokeStyle = GOLD
  context.lineWidth = s(0.01)
  context.beginPath()
  context.moveTo(-s(0.47), -s(0.14))
  context.quadraticCurveTo(-s(0.42), -s(0.075), -s(0.32), -s(0.062))
  context.quadraticCurveTo(0, -s(0.04), s(0.36), -s(0.075))
  context.quadraticCurveTo(s(0.43), -s(0.085), s(0.462), -s(0.13))
  context.stroke()
  context.strokeStyle = 'rgba(60,28,16,0.45)'
  context.lineWidth = s(0.004)
  context.beginPath()
  ;[0, 0.022].forEach((drop) => {
    context.moveTo(-s(0.42), s(-0.03 + drop))
    context.quadraticCurveTo(0, s(-0.005 + drop), s(0.44), s(-0.035 + drop))
  })
  context.stroke()
  // O olho na proa afasta o mau agouro.
  context.fillStyle = '#fffdf4'
  context.beginPath()
  context.ellipse(s(0.4), -s(0.062), s(0.032), s(0.018), -0.1, 0, TAU)
  context.fill()
  context.fillStyle = BLUE
  context.beginPath()
  context.arc(s(0.405), -s(0.062), s(0.013), 0, TAU)
  context.fill()
  context.fillStyle = '#121a24'
  context.beginPath()
  context.arc(s(0.407), -s(0.062), s(0.006), 0, TAU)
  context.fill()
  context.fillStyle = '#d99a3a'
  context.beginPath()
  context.moveTo(s(0.5), -s(0.027))
  context.lineTo(s(0.6), -s(0.006))
  context.lineTo(s(0.5), s(0.016))
  context.fill()
  for (let shield = 0; shield < 10; shield += 1) {
    const x = -0.29 + shield * 0.063
    const y = -0.083 - Math.abs(x) * 0.04
    paintShape(context, () => context.arc(s(x), s(y), s(0.023), 0, TAU), shield % 2 ? BLUE : CLAY, '#ffe2ac', edge, 0.5, -1)
    context.fillStyle = CREAM
    context.beginPath()
    context.arc(s(x), s(y), s(0.009), 0, TAU)
    context.fill()
  }
  // Timoneiro e capitão, que ergue a lança na comemoração.
  ;[[-0.385, CREAM, 0.4], [0.33, '#b83a32', 0.9]].forEach(([x, tunic, arm], index) => {
    const cx = Number(x)
    const deck = -0.145 + index * 0.03
    const raise = Number(arm) + party * 1.6 * index
    paintShape(context, () => traceTaper(context, [s(cx), s(deck + 0.01)], [s(cx), s(deck - 0.075)], s(0.024), s(0.017)), String(tunic), '#ffffff', edge)
    const hand = reach([s(cx + 0.005), s(deck - 0.07)], raise + 0.5, s(0.06))
    paintShape(context, () => traceTaper(context, [s(cx + 0.005), s(deck - 0.07)], hand, s(0.009), s(0.007)), '#c98f62')
    context.fillStyle = '#c98f62'
    context.beginPath()
    context.arc(s(cx + 0.003), s(deck - 0.103), s(0.017), 0, TAU)
    context.fill()
    if (index) {
      context.strokeStyle = '#7a5230'
      context.lineWidth = s(0.006)
      context.beginPath()
      context.moveTo(hand[0], hand[1] + s(0.11))
      context.lineTo(hand[0], hand[1] - s(0.14))
      context.stroke()
      paintHelmet(context, s(cx + 0.003), s(deck - 0.105), s(0.022))
    } else {
      context.fillStyle = '#e8e2d8'
      context.beginPath()
      context.arc(s(cx), s(deck - 0.108), s(0.0175), Math.PI * 0.9, TAU)
      context.fill()
    }
  })
}

function paintHelmet(context: Context, x: number, y: number, size: number) {
  paintShape(context, () => {
    context.moveTo(x + size * 0.7, y - size * 1.05)
    context.quadraticCurveTo(x - size * 0.3, y - size * 2.1, x - size * 1.7, y - size * 0.7)
    context.quadraticCurveTo(x - size * 1.75, y + size * 0.4, x - size * 1.3, y + size * 0.9)
    context.quadraticCurveTo(x - size * 1.1, y - size * 0.5, x + size * 0.2, y - size * 0.75)
    context.closePath()
  }, '#c23a2c', '#ffb08a', size * 0.14)
  paintShape(context, () => {
    context.moveTo(x + size * 0.95, y + size * 0.05)
    context.quadraticCurveTo(x + size * 0.8, y - size * 1.05, x - size * 0.15, y - size * 1.05)
    context.quadraticCurveTo(x - size * 1.15, y - size * 0.9, x - size, y + size * 0.85)
    context.lineTo(x - size * 0.3, y + size * 0.7)
    context.lineTo(x - size * 0.05, y + size * 0.05)
    context.closePath()
  }, '#d9a040', '#fff0b8', size * 0.16)
}

/** Remos em uníssono: entram na água, puxam para trás e voltam pelo ar. */
function drawOars(context: Context, size: number, stroke: number) {
  const s = (value: number) => value * size
  const sweep = Math.cos(stroke)
  const lift = Math.max(0, -Math.sin(stroke))
  for (let index = 0; index < 14; index += 1) {
    const x = -0.315 + index * 0.049
    const from: Point = [s(x), -s(0.045)]
    const to: Point = [s(x + sweep * 0.062 - 0.012), s(0.075 - lift * 0.06)]
    context.strokeStyle = '#6e4326'
    context.lineCap = 'round'
    context.lineWidth = s(0.0065)
    context.beginPath()
    context.moveTo(...from)
    context.lineTo(...to)
    context.stroke()
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
    context.fillStyle = index % 2 ? '#fff4dc' : '#e8b060'
    context.beginPath()
    context.ellipse(to[0], to[1], s(0.022), s(0.0085), angle, 0, TAU)
    context.fill()
    if (lift === 0) {
      context.strokeStyle = 'rgba(255,255,255,0.85)'
      context.lineWidth = s(0.006)
      context.beginPath()
      context.moveTo(to[0] - s(0.02), to[1] + s(0.004))
      context.quadraticCurveTo(to[0], to[1] - s(0.012), to[0] + s(0.02), to[1] + s(0.004))
      context.stroke()
    }
  }
  drawFoam(context, s(0.56), s(0.035), s(0.06), stroke * 0.4)
}

function drawWhirlpool(context: Context, x: number, y: number, size: number, time: number) {
  context.save()
  context.translate(x, y)
  context.scale(1, 0.3)
  const well = context.createRadialGradient(0, 0, 0, 0, 0, size)
  well.addColorStop(0, '#072f52')
  well.addColorStop(0.35, 'rgba(12,72,118,0.95)')
  well.addColorStop(0.8, 'rgba(38,130,176,0.7)')
  well.addColorStop(1, 'rgba(60,160,200,0)')
  context.fillStyle = well
  context.beginPath()
  context.arc(0, 0, size, 0, TAU)
  context.fill()
  context.lineCap = 'round'
  for (let arm = 0; arm < 5; arm += 1) {
    context.strokeStyle = arm % 2 ? 'rgba(255,255,255,0.9)' : 'rgba(170,232,246,0.85)'
    context.beginPath()
    for (let step = 0; step <= 22; step += 1) {
      const u = step / 22
      const angle = (arm / 5) * TAU - time * 1.5 + u * 4.4
      const radius = size * (0.96 - u * 0.84)
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius + u * size * 0.22)
    }
    context.lineWidth = size * 0.055
    context.stroke()
  }
  context.restore()
}

function drawDolphin(context: Context, x: number, y: number, size: number, angle: number, facing: number) {
  const s = (value: number) => value * size
  context.save()
  context.translate(x, y)
  context.scale(facing, 1)
  context.rotate(angle * 0.75)
  const skin = context.createLinearGradient(0, -s(0.2), 0, s(0.2))
  skin.addColorStop(0, '#3f6f9a')
  skin.addColorStop(0.55, '#6f9cc0')
  skin.addColorStop(0.75, '#e6f2f6')
  paintShape(context, () => {
    context.moveTo(s(0.62), s(0.06))
    context.quadraticCurveTo(s(0.5), -s(0.01), s(0.43), -s(0.05))
    context.quadraticCurveTo(s(0.3), -s(0.18), s(0.05), -s(0.17))
    context.quadraticCurveTo(-s(0.02), -s(0.33), -s(0.17), -s(0.34))
    context.quadraticCurveTo(-s(0.11), -s(0.2), -s(0.14), -s(0.12))
    context.quadraticCurveTo(-s(0.36), -s(0.03), -s(0.5), s(0.12))
    context.quadraticCurveTo(-s(0.66), s(0.07), -s(0.76), s(0.13))
    context.quadraticCurveTo(-s(0.64), s(0.18), -s(0.58), s(0.23))
    context.quadraticCurveTo(-s(0.6), s(0.32), -s(0.56), s(0.42))
    context.quadraticCurveTo(-s(0.46), s(0.33), -s(0.44), s(0.2))
    context.quadraticCurveTo(-s(0.2), s(0.12), s(0.05), s(0.13))
    context.quadraticCurveTo(s(0.32), s(0.15), s(0.46), s(0.1))
    context.quadraticCurveTo(s(0.55), s(0.1), s(0.62), s(0.06))
    context.closePath()
  }, skin, '#fff6d8', s(0.03), 0.2, -1)
  paintShape(context, () => {
    context.moveTo(s(0.18), s(0.06))
    context.quadraticCurveTo(s(0.08), s(0.22), -s(0.06), s(0.27))
    context.quadraticCurveTo(s(0), s(0.14), s(0.04), s(0.06))
    context.closePath()
  }, '#3f6f9a')
  context.fillStyle = '#12202c'
  context.beginPath()
  context.arc(s(0.4), s(0.015), s(0.018), 0, TAU)
  context.fill()
  context.restore()
}

/* ── Sereias ──────────────────────────────────────────────────────────────── */

function drawSirens(context: Context, x: number, y: number, size: number, time: number, party: number) {
  const s = (value: number) => value * size
  const stones: ReadonlyArray<readonly [number, number, number]> = [[-0.72, 0.34, 0.5], [0.62, 0.26, 0.56], [-0.08, 0.18, 0.46]]
  stones.forEach(([dx, tall, half], index) => {
    const stone = context.createLinearGradient(0, y - s(tall), 0, y + s(0.24))
    stone.addColorStop(0, '#c8b09a')
    stone.addColorStop(1, '#6f6470')
    paintShape(context, () => {
      context.moveTo(x + s(dx - half), y + s(0.24))
      context.lineTo(x + s(dx - half * 0.8), y - s(tall * 0.45))
      context.lineTo(x + s(dx - half * 0.35), y - s(tall))
      context.lineTo(x + s(dx + half * 0.4), y - s(tall * 0.94))
      context.lineTo(x + s(dx + half * 0.82), y - s(tall * 0.3))
      context.lineTo(x + s(dx + half), y + s(0.24))
      context.closePath()
    }, index === 1 ? shade('#a8927e', 0.06) : stone, '#fff4d8', s(0.025), 0.8, -1)
  })
  drawSiren(context, x - s(0.72), y - s(0.32), size, time, { hair: '#b8502a', tail: '#2f9d8c', skin: '#eab890', lyre: true, facing: 1 }, party)
  drawSiren(context, x + s(0.62), y - s(0.24), size * 0.94, time + 1.7, { hair: '#2a1a24', tail: '#7a5ab8', skin: '#a8704a', lyre: false, facing: 1 }, party)
  for (let index = 0; index < 7; index += 1) {
    const age = wrap(time * 0.17 + index / 7)
    const nx = x + s(-0.4 + age * 1.9 + Math.sin(age * 8 + index) * 0.08)
    const ny = y - s(0.95 + age * 0.7 + Math.sin(age * 5 + index * 2) * 0.14)
    const r = s(0.05)
    context.globalAlpha = Math.sin(age * Math.PI)
    context.fillStyle = index % 2 ? CLAY : BLUE
    context.beginPath()
    context.ellipse(nx, ny, r, r * 0.74, -0.4, 0, TAU)
    context.rect(nx + r * 0.7, ny - r * 3.6, r * 0.3, r * 3.6)
    context.moveTo(nx + r * 0.8, ny - r * 3.6)
    context.quadraticCurveTo(nx + r * 2.5, ny - r * 2.8, nx + r * 2, ny - r * 1.2)
    context.lineTo(nx + r * 0.9, ny - r * 2.6)
    context.fill()
  }
  context.globalAlpha = 1
}

type Siren = { hair: string; tail: string; skin: string; lyre: boolean; facing: number }

/** Sentada na pedra; a cauda cai para a frente e a nadadeira balança. */
function drawSiren(context: Context, x: number, y: number, size: number, time: number, look: Siren, party: number) {
  const s = (value: number) => value * size
  const rim = '#fff0c8'
  const edge = s(0.012)
  const breeze = Math.sin(time * 1.7) * 0.03
  const lean = Math.sin(time * 0.9) * 0.04
  context.save()
  context.translate(x, y)
  context.scale(look.facing, 1)
  const chest: Point = [s(0.02 + lean), -s(0.3)]
  const head: Point = [s(0.05 + lean * 1.6), -s(0.5)]
  paintShape(context, () => {
    context.moveTo(head[0] + s(0.03), head[1] - s(0.1))
    context.quadraticCurveTo(head[0] - s(0.17), head[1] - s(0.1), head[0] - s(0.16), head[1] + s(0.08))
    context.quadraticCurveTo(head[0] - s(0.18), head[1] + s(0.24), head[0] - s(0.3 + breeze), head[1] + s(0.38))
    context.quadraticCurveTo(head[0] - s(0.18), head[1] + s(0.4), head[0] - s(0.14 + breeze * 1.4), head[1] + s(0.49))
    context.quadraticCurveTo(head[0] - s(0.02), head[1] + s(0.34), head[0] + s(0.01), head[1] + s(0.1))
    context.closePath()
  }, look.hair, shade(look.hair, 0.5), edge)
  const fin = Math.sin(time * 1.5) * 0.06
  const scale = context.createLinearGradient(0, -s(0.1), s(0.5), s(0.3))
  scale.addColorStop(0, shade(look.tail, 0.2))
  scale.addColorStop(1, shade(look.tail, -0.25))
  paintShape(context, () => {
    context.moveTo(s(0.52), s(0.2 + fin))
    context.quadraticCurveTo(s(0.7), s(0.12 + fin), s(0.8), s(0.02 + fin * 2))
    context.quadraticCurveTo(s(0.76), s(0.2 + fin), s(0.64), s(0.27 + fin))
    context.quadraticCurveTo(s(0.72), s(0.34 + fin), s(0.72), s(0.46 + fin * 2))
    context.quadraticCurveTo(s(0.58), s(0.4 + fin), s(0.5), s(0.27 + fin))
    context.closePath()
  }, shade(look.tail, 0.3), rim, edge)
  paintShape(context, () => {
    context.moveTo(-s(0.12), -s(0.08))
    context.quadraticCurveTo(-s(0.14), s(0.06), s(0.02), s(0.075))
    context.quadraticCurveTo(s(0.26), s(0.08), s(0.38), s(0.2))
    context.quadraticCurveTo(s(0.46), s(0.28 + fin), s(0.57), s(0.27 + fin))
    context.lineTo(s(0.56), s(0.2 + fin))
    context.quadraticCurveTo(s(0.44), s(0.14), s(0.34), -s(0.02))
    context.quadraticCurveTo(s(0.22), -s(0.12), s(0.09), -s(0.12))
    context.closePath()
  }, scale, rim, edge)
  context.strokeStyle = 'rgba(255,255,255,0.35)'
  context.lineWidth = s(0.009)
  context.beginPath()
  ;[[0.02, -0.03], [0.12, -0.02], [0.08, 0.035], [0.2, 0.02], [0.28, 0.08], [0.36, 0.13]].forEach(([sx, sy]) => {
    context.moveTo(s(sx + 0.03), s(sy))
    context.arc(s(sx), s(sy), s(0.03), 0, Math.PI)
  })
  context.stroke()
  const arm = (upper: number, lower: number, tone: number) => {
    const shoulder: Point = [chest[0] + s(0.02), chest[1] - s(0.055)]
    const elbow = reach(shoulder, upper, s(0.14))
    const hand = reach(elbow, lower, s(0.14))
    paintShape(context, () => {
      traceTaper(context, shoulder, elbow, s(0.028), s(0.023))
      traceTaper(context, elbow, hand, s(0.023), s(0.017))
      context.moveTo(hand[0] + s(0.022), hand[1])
      context.arc(hand[0], hand[1], s(0.022), 0, TAU)
    }, shade(look.skin, tone), rim, edge)
    return hand
  }
  const joy = clamp(party * 2)
  if (!look.lyre) arm(-0.6 - joy * 1.6, -0.9 - joy * 1.8, -0.12)
  paintShape(context, () => {
    context.moveTo(chest[0] - s(0.075), chest[1] - s(0.075))
    context.quadraticCurveTo(chest[0], chest[1] - s(0.11), chest[0] + s(0.075), chest[1] - s(0.075))
    context.quadraticCurveTo(chest[0] + s(0.075), chest[1] + s(0.06), s(0.075), -s(0.1))
    context.lineTo(-s(0.11), -s(0.08))
    context.quadraticCurveTo(chest[0] - s(0.055), chest[1] + s(0.06), chest[0] - s(0.075), chest[1] - s(0.075))
    context.closePath()
  }, look.skin, rim, edge)
  // Túnica curta presa no ombro
  paintShape(context, () => {
    context.moveTo(chest[0] - s(0.074), chest[1] - s(0.03))
    context.lineTo(chest[0] + s(0.06), chest[1] - s(0.085))
    context.lineTo(chest[0] + s(0.08), chest[1] - s(0.05))
    context.quadraticCurveTo(chest[0] + s(0.08), chest[1] + s(0.06), s(0.085), -s(0.085))
    context.lineTo(-s(0.12), -s(0.06))
    context.quadraticCurveTo(chest[0] - s(0.06), chest[1] + s(0.06), chest[0] - s(0.074), chest[1] - s(0.03))
    context.closePath()
  }, CREAM, '#ffffff', edge)
  context.fillStyle = shade(look.skin, -0.14)
  context.fillRect(head[0] - s(0.024), head[1] + s(0.05), s(0.044), s(0.085))
  paintShape(context, () => {
    context.ellipse(head[0], head[1], s(0.066), s(0.079), 0, 0, TAU)
    context.moveTo(head[0] + s(0.06), head[1] - s(0.012))
    context.lineTo(head[0] + s(0.083), head[1] + s(0.014))
    context.lineTo(head[0] + s(0.055), head[1] + s(0.024))
    context.closePath()
  }, look.skin, rim, edge)
  context.strokeStyle = '#2a1a18'
  context.lineWidth = s(0.009)
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(head[0] + s(0.024), head[1] - s(0.012))
  context.quadraticCurveTo(head[0] + s(0.037), head[1] - s(0.002), head[0] + s(0.05), head[1] - s(0.014))
  context.stroke()
  context.fillStyle = '#a83a3a'
  context.beginPath()
  context.ellipse(head[0] + s(0.048), head[1] + s(0.042), s(0.011), s(0.009 + Math.abs(Math.sin(time * 2.4)) * 0.013), 0, 0, TAU)
  context.fill()
  paintShape(context, () => {
    context.moveTo(head[0] + s(0.062), head[1] - s(0.03))
    context.quadraticCurveTo(head[0] + s(0.06), head[1] - s(0.115), head[0] - s(0.02), head[1] - s(0.108))
    context.quadraticCurveTo(head[0] - s(0.115), head[1] - s(0.085), head[0] - s(0.1), head[1] + s(0.07))
    context.quadraticCurveTo(head[0] - s(0.03), head[1] + s(0.04), head[0] - s(0.015), head[1] - s(0.03))
    context.closePath()
  }, look.hair, shade(look.hair, 0.5), edge)
  context.fillStyle = GOLD
  ;[-0.06, -0.02, 0.025].forEach((flower, index) => {
    context.beginPath()
    context.arc(head[0] + s(flower), head[1] - s(0.085 + (index === 1 ? 0.016 : 0)), s(0.017), 0, TAU)
    context.fill()
  })
  if (look.lyre) {
    const cx = s(0.26 + lean)
    const cy = -s(0.27)
    context.strokeStyle = '#c98a2c'
    context.lineWidth = s(0.027)
    context.beginPath()
    context.moveTo(cx - s(0.05), cy + s(0.1))
    context.bezierCurveTo(cx - s(0.15), cy, cx - s(0.03), cy - s(0.06), cx - s(0.1), cy - s(0.16))
    context.moveTo(cx + s(0.05), cy + s(0.1))
    context.bezierCurveTo(cx + s(0.15), cy, cx + s(0.03), cy - s(0.06), cx + s(0.1), cy - s(0.16))
    context.moveTo(cx - s(0.09), cy - s(0.12))
    context.lineTo(cx + s(0.09), cy - s(0.12))
    context.stroke()
    paintShape(context, () => context.ellipse(cx, cy + s(0.11), s(0.075), s(0.05), 0, 0, TAU), '#a8642a', '#ffe2a0', edge)
    context.strokeStyle = '#fff8e0'
    context.lineWidth = s(0.005)
    context.beginPath()
    for (let string = 0; string < 5; string += 1) {
      const sx = cx + s(-0.04 + string * 0.02)
      const hum = Math.sin(time * 26 + string * 2) * s(0.004)
      context.moveTo(sx, cy - s(0.12))
      context.quadraticCurveTo(sx + hum, cy, sx, cy + s(0.09))
    }
    context.stroke()
    arm(0.95, 1.95 + Math.sin(time * 3.6) * 0.28, 0)
  } else arm(1.15 + Math.sin(time * 1.2) * 0.2 + joy * 1.2, 1.9 + Math.sin(time * 1.2 - 0.5) * 0.3 + joy, 0)
  context.restore()
}

/* ── Praia ────────────────────────────────────────────────────────────────── */

function paintWoodenHorse(context: Context) {
  const wood = context.createLinearGradient(0, -140, 0, 110)
  wood.addColorStop(0, '#d99a56')
  wood.addColorStop(1, '#8a5228')
  const rim = '#ffeec0'
  const plank = (points: ReadonlyArray<Point>, fill: string | CanvasGradient = wood) => paintShape(context, () => {
    points.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
  }, fill, rim, 3.5, 0.5, -1)
  ;[[-58, -66], [46, 38]].forEach(([top, foot]) => plank([[top - 2, 0], [top + 22, 0], [foot + 20, 108], [foot + 2, 108]], '#7a4824'))
  plank([[-86, -46], [-104, -40], [-116, 26], [-104, 58], [-94, 24], [-82, -14]], '#6b3c1c')
  plank([[-92, -40], [-78, -56], [40, -58], [62, -40], [66, 14], [44, 32], [-72, 32], [-92, 12]])
  plank([[28, -52], [46, -112], [66, -134], [84, -126], [118, -86], [110, -68], [94, -68], [80, -80], [70, -22], [40, -14]])
  plank([[58, -128], [60, -150], [76, -128]])
  plank([[24, -54], [40, -112], [60, -138], [50, -142], [28, -118], [10, -60]], '#6b3c1c')
  ;[[-82, -96], [54, 62]].forEach(([top, foot]) => plank([[top - 4, 8], [top + 24, 8], [foot + 24, 108], [foot + 2, 108]]))
  context.strokeStyle = 'rgba(80,40,16,0.55)'
  context.lineWidth = 2.4
  context.beginPath()
  ;[-32, -8, 14].forEach((y) => {
    context.moveTo(-88, y)
    context.lineTo(62, y)
  })
  ;[-40, 8].forEach((x, index) => {
    context.moveTo(x, -56 + index)
    context.lineTo(x, 31)
  })
  context.moveTo(42, -94)
  context.lineTo(78, -76)
  context.moveTo(36, -72)
  context.lineTo(72, -54)
  context.stroke()
  context.strokeRect(-26, -24, 26, 32)
  context.fillStyle = '#3a1e10'
  context.beginPath()
  context.arc(82, -106, 4.6, 0, TAU)
  context.arc(110, -80, 2.6, 0, TAU)
  context.fill()
  context.fillStyle = CLAY
  context.fillRect(-90, -2, 154, 7)
  plank([[-122, 104], [96, 104], [96, 118], [-122, 118]], '#8a5228')
}

function drawHorseTrain(
  context: Context, front: number, y: number, unit: number, travel: number, time: number, party: number,
  horse: ReturnType<typeof createSprite>,
) {
  const roll = Math.sin(time * 2.1) * 0.012
  const scale = unit * 0.86
  context.fillStyle = 'rgba(120,70,30,0.25)'
  context.beginPath()
  context.ellipse(front - 10 * unit, y + 3 * unit, 130 * scale, 9 * unit, 0, 0, TAU)
  context.fill()
  const pullers = 4
  const lead = front + (190 + pullers * 58) * unit
  const rope = y - 58 * unit
  context.strokeStyle = '#8a6a40'
  context.lineWidth = 3 * unit
  context.beginPath()
  context.moveTo(front + 78 * scale, y - 26 * unit)
  context.quadraticCurveTo(front + 130 * unit, rope + 14 * unit, front + 190 * unit, rope)
  context.lineTo(lead - 40 * unit, rope + Math.sin(time * 4) * 2 * unit)
  context.stroke()
  horse(context, front, y - 134 * scale, scale, roll)
  ;[-88, 66].forEach((offset) => {
    const wheel = 25 * scale
    const cx = front + offset * scale
    const cy = y - wheel
    paintShape(context, () => context.arc(cx, cy, wheel, 0, TAU), '#a86a34', '#ffe6ac', 4 * scale, 0.5, -1)
    context.strokeStyle = '#5a3216'
    context.lineWidth = 3.4 * scale
    context.beginPath()
    for (let spoke = 0; spoke < 3; spoke += 1) {
      const angle = travel / wheel + (spoke / 3) * Math.PI
      context.moveTo(cx - Math.cos(angle) * wheel * 0.8, cy - Math.sin(angle) * wheel * 0.8)
      context.lineTo(cx + Math.cos(angle) * wheel * 0.8, cy + Math.sin(angle) * wheel * 0.8)
    }
    context.stroke()
  })
  for (let index = 0; index < pullers; index += 1) {
    drawHoplite(context, front + (190 + index * 58) * unit, y + (index % 2) * 5 * unit, 104 * unit, travel, index, rope - (y + (index % 2) * 5 * unit), time, party)
  }
}

function drawHoplite(context: Context, x: number, y: number, size: number, travel: number, index: number, rope: number, time: number, party: number) {
  const s = (value: number) => value * size
  const stride = s(0.15)
  const cycle = travel / (stride * 4) + index * 0.23
  const skin = ['#c98f62', '#a8704a', '#8a5636', '#d9a47c'][index % 4]
  const tunic = [CLAY, BLUE, '#fff4dc', '#7a8a3c'][index % 4]
  const rim = '#fff0c4'
  const edge = s(0.016)
  const strain = Math.sin(cycle * TAU * 2) * 0.03
  const lean = 0.38 + strain
  const hip: Point = [0, -s(0.45)]
  const neck: Point = [Math.sin(lean) * s(0.3), hip[1] - Math.cos(lean) * s(0.3)]
  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(120,70,30,0.25)'
  context.beginPath()
  context.ellipse(s(0.05), s(0.01), s(0.22), s(0.03), 0, 0, TAU)
  context.fill()
  const leg = (offset: number, tone: number) => {
    const foot = stepFoot(cycle + offset, stride, s(0.07))
    const ankle: Point = [foot[0] - s(0.05), foot[1] - s(0.035)]
    const knee = bendJoint(hip, ankle, s(0.23), s(0.23), 1)
    paintShape(context, () => {
      traceTaper(context, hip, knee, s(0.055), s(0.036))
      traceTaper(context, knee, ankle, s(0.036), s(0.024))
      traceTaper(context, ankle, [ankle[0] + s(0.07), ankle[1] + s(0.015)], s(0.022), s(0.017))
    }, shade(skin, tone), rim, edge)
    paintShape(context, () => traceTaper(context, [lerp(knee[0], ankle[0], 0.15), lerp(knee[1], ankle[1], 0.15)], [lerp(knee[0], ankle[0], 0.85), lerp(knee[1], ankle[1], 0.85)], s(0.038), s(0.028)), shade('#d9a040', tone), rim, edge)
  }
  const arm = (tone: number, along: number) => {
    const hand: Point = [s(along), rope]
    const shoulder: Point = [neck[0], neck[1] + s(0.04)]
    const elbow = bendJoint(shoulder, hand, s(0.17), s(0.17), -1)
    paintShape(context, () => {
      traceTaper(context, shoulder, elbow, s(0.036), s(0.028))
      traceTaper(context, elbow, hand, s(0.028), s(0.022))
    }, shade(skin, tone), rim, edge)
  }
  leg(0.5, -0.25)
  arm(-0.25, 0.34)
  leg(0, 0)
  paintShape(context, () => {
    context.moveTo(neck[0] - s(0.09), neck[1] + s(0.03))
    context.quadraticCurveTo(neck[0], neck[1] - s(0.03), neck[0] + s(0.075), neck[1] + s(0.05))
    context.lineTo(hip[0] + s(0.08), hip[1])
    context.lineTo(hip[0] + s(0.12), hip[1] + s(0.13))
    context.lineTo(hip[0] - s(0.11), hip[1] + s(0.12))
    context.lineTo(hip[0] - s(0.075), hip[1])
    context.closePath()
  }, tunic, rim, edge)
  // Escudo nas costas
  const shield: Point = [lerp(hip[0], neck[0], 0.55) - s(0.1), lerp(hip[1], neck[1], 0.55)]
  paintShape(context, () => context.ellipse(shield[0], shield[1], s(0.1), s(0.155), lean, 0, TAU), index % 2 ? CLAY : BLUE, '#ffe6a8', edge * 1.4, -0.4, -1)
  context.strokeStyle = CREAM
  context.lineWidth = s(0.014)
  context.beginPath()
  context.ellipse(shield[0], shield[1], s(0.065), s(0.11), lean, 0, TAU)
  context.stroke()
  const head: Point = [neck[0] + s(0.055), neck[1] - s(0.075) - party * Math.abs(Math.sin(time * 6 + index)) * s(0.02)]
  context.fillStyle = skin
  context.beginPath()
  context.ellipse(head[0], head[1], s(0.052), s(0.06), 0.2, 0, TAU)
  context.fill()
  context.fillStyle = '#2a1a14'
  context.fillRect(head[0] + s(0.024), head[1] - s(0.012), s(0.013), s(0.015))
  paintHelmet(context, head[0], head[1] - s(0.012), s(0.066))
  arm(0, 0.26)
  context.restore()
}

/* ── Moldura ──────────────────────────────────────────────────────────────── */

function paintBranch(context: Context) {
  context.strokeStyle = '#7a6238'
  context.lineCap = 'round'
  context.lineWidth = 6
  context.beginPath()
  context.moveTo(-160, -56)
  context.quadraticCurveTo(-20, -50, 130, 40)
  context.stroke()
  for (let index = 0; index < 13; index += 1) {
    const u = 0.1 + index * 0.072
    const x = (1 - u) ** 2 * -160 + 2 * u * (1 - u) * -20 + u * u * 130
    const y = (1 - u) ** 2 * -56 + 2 * u * (1 - u) * -50 + u * u * 40
    ;[-1, 1].forEach((side) => {
      context.save()
      context.translate(x, y)
      context.rotate(0.3 + u * 0.4 + side * 0.78)
      paintShape(context, () => {
        context.moveTo(0, 0)
        context.quadraticCurveTo(24, -11, 52, 0)
        context.quadraticCurveTo(24, 11, 0, 0)
        context.closePath()
      }, side > 0 ? '#6f8a44' : '#9cb068', '#e4ecb4', 2.4, 0.2, -1)
      context.restore()
    })
    if (index % 3 === 1) {
      paintShape(context, () => context.ellipse(x + 6, y + 22, 8, 10.5, 0.2, 0, TAU), index % 2 ? '#5a3f6a' : '#7f9438', '#f4f0d0', 3, -0.5, -1)
    }
  }
}

function paintMeander(context: Context, color: string) {
  context.strokeStyle = color
  context.lineWidth = 4
  context.lineJoin = 'miter'
  context.beginPath()
  ;[[-20, 11], [-14, 11], [-14, -11], [14, -11], [14, 5], [-3, 5], [-3, -2], [5, -2]].forEach(([x, y]) => context.lineTo(x, y))
  context.moveTo(14, 5)
  context.moveTo(-14, 11)
  context.lineTo(20, 11)
  context.stroke()
}

/** Medidas das faixas. A câmera do tema aproxima e corta as bordas, daí a margem. */
function frameOf(viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = sceneScale(viewport)
  const tall = 30 * unit
  const margin = height * 0.034
  const count = Math.ceil(width / (32 * unit))
  return { unit, tall, margin, count, step: width / count, tops: [margin, height - tall - margin] }
}

function paintFrame(context: Context, viewport: LivingSceneViewport) {
  const { width } = viewport
  const { unit, tall, margin, count, step, tops } = frameOf(viewport)
  tops.forEach((top, row) => {
    context.fillStyle = '#a84a22'
    context.fillRect(0, row ? top : 0, width, tall + margin)
    context.fillStyle = '#3a1c10'
    context.fillRect(0, top + (row ? 0 : tall - 3 * unit), width, 3 * unit)
    context.fillStyle = withAlpha(GOLD, 0.9)
    context.fillRect(0, top + (row ? 3 * unit : tall - 5 * unit), width, 2 * unit)
    for (let index = 0; index < count; index += 1) {
      context.save()
      context.translate((index + 0.5) * step, top + tall * (row ? 0.58 : 0.42))
      context.scale((step / 40) * (row ? 1 : -1), step / 40)
      paintMeander(context, '#f3dcc0')
      context.restore()
    }
  })
}

/** Um brilho dourado percorre a grega. */
function drawFrameShine(context: Context, viewport: LivingSceneViewport, tile: ReturnType<typeof createSprite>, time: number, party: number) {
  const { tall, count, step, tops } = frameOf(viewport)
  tops.forEach((top, row) => {
    for (let index = 0; index < count; index += 1) {
      const shine = Math.max(0, Math.sin(index * 0.24 * (row ? 1 : -1) - time * 1.4)) ** 6 * (0.8 + Math.min(1, party) * 0.2)
      if (shine > 0.05) tile(context, (index + 0.5) * step, top + tall * (row ? 0.58 : 0.42), step / 40, 0, shine, row ? 1 : -1)
    }
  })
}
