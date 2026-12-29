import { createFireworks, createSprite, drawGlow, mapArt, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Point = readonly [number, number]

/** Igual a `--theme-art-position` deste tema. */
const FOCUS_X = 0.58
const VIOLET = '#c894ff'
const EMERALD = '#65e6a8'
const GOLD = '#ffc46b'
const MOON_BLUE = '#9cc4ff'

const COMET_ENTERS_AT = 0.19

const CASTLE_WINDOWS: readonly Point[] = [
  [1211, 225], [1215, 260], [1245, 263], [1261, 295], [1292, 297], [1195, 321], [1160, 353], [1147, 305], [1227, 175], [1184, 388], [1235, 386], [1339, 351],
  [1368, 412], [1023, 399], [1032, 401], [1104, 401], [1312, 311], [1251, 316], [1224, 351], [1264, 353], [1293, 343], [1195, 225], [1375, 455], [1437, 460], [1210, 300], [1280, 268],
]
/** Quedas pintadas: [x, topo, base, largura, inclinação]. */
const FALLS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [306, 326, 470, 20, 18], [356, 360, 478, 10, 8], [366, 492, 655, 16, 14], [1296, 508, 690, 16, -10], [1326, 506, 690, 14, -22], [1464, 402, 472, 14, 0], [1504, 384, 470, 14, -10],
]
const LANTERNS: ReadonlyArray<readonly [number, number, number]> = [[280, 812, 80], [662, 862, 70], [1380, 766, 130], [552, 824, 46], [407, 728, 40], [1160, 655, 38], [420, 775, 32], [697, 768, 28], [430, 610, 26], [884, 696, 26]]
const ROAD: readonly Point[] = [[372, 1010], [420, 930], [486, 846], [462, 792], [414, 748], [432, 706], [468, 664], [440, 626], [452, 598]]

const along = (points: readonly Point[], u: number): Point => {
  const goal = clamp(u) * (points.length - 1)
  const index = Math.min(points.length - 2, Math.floor(goal))
  const t = goal - index
  return [lerp(points[index][0], points[index + 1][0], t), lerp(points[index][1], points[index + 1][1], t)]
}

/** Vale encantado: dragão ao luar, feitiços no castelo, portal, mago e viajantes. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const cloud = createCloudSprite(random)
    const clouds = Array.from({ length: 6 }, (_, index) => ({ x: index / 6 + random() * 0.1, y: random(), size: 0.8 + random() * 0.9, speed: 0.006 + random() * 0.006 }))
    const fireworks = createFireworks(random, [VIOLET, EMERALD, GOLD, '#8fd0ff'])
    const fireflies = Array.from({ length: 46 }, () => ({ x: random(), y: 0.18 + random() * 0.85, z: 0.4 + random() * 0.8, phase: random() * TAU, green: random() < 0.55 }))
    const valley = Array.from({ length: 44 }, () => ({ x: 640 + random() * 520, y: 520 + random() * 230, phase: random() * TAU }))
    const bats = Array.from({ length: 16 }, () => ({ x: random() - 0.5, y: random() - 0.5, phase: random() * TAU, size: 0.7 + random() * 0.7 }))
    const twigs = Array.from({ length: 8 }, (_, index) => ({ side: index % 2, at: random(), long: 0.6 + random() * 0.6, phase: random() * TAU, seed: random() * 10 }))

    let time = 0
    let joy = 0
    let fizzle = 9
    let spell = 1.2
    let nextSpell = 7 + random() * 3
    let comet = -1
    let nextComet = 6 + random() * 9
    let flight = 0.26
    let facing: 1 | -1 = 1
    let flame = 0
    let breathed = false
    let batRun = 0.35
    let rockets = 0
    let nextRocket = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        joy = Math.max(0, joy - delta / 4)
        fizzle += delta
        spell += delta
        nextSpell -= delta
        if (nextSpell <= 0) {
          spell = 0
          nextSpell = 10 + random() * 5
          emitAudioEvent?.({ cue: 'magic', x: 0.72, intensity: 0.55 })
        }

        nextComet -= delta
        if (nextComet <= 0 && comet < 0) {
          comet = 0
          nextComet = 14 + random() * 10
        }
        if (comet >= 0) {
          const before = comet
          comet += delta * 0.22
          // O som espera o cometa aparecer: ele nasce fora da tela.
          if (before < COMET_ENTERS_AT && comet >= COMET_ENTERS_AT) emitAudioEvent?.({ cue: 'flyby', x: 0.95, intensity: 0.5 })
          if (comet > 1.3) comet = -1
        }

        flight += (delta / 13) * (1 + joy * 0.35)
        if (flight > 1.12) {
          flight = 0
          facing = facing === 1 ? -1 : 1
          breathed = false
        }
        if (!breathed && flight > 0.42) {
          breathed = true
          flame = 1
          emitAudioEvent?.({ cue: 'fire-gust', x: 0.5, intensity: 0.4 })
        }
        flame = Math.max(0, flame - delta / 2.4)
        batRun = wrap(batRun + delta / 15, 1.6)

        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0 && current) {
          const art = mapArt(current, FOCUS_X)
          const castle = clamp(art.x(1222 / 1672), 0, current.width * 0.94)
          const x = rockets % 2 ? castle + (random() - 0.5) * 130 * art.scale : current.width * (0.12 + random() * 0.7)
          fireworks.launch(x, art.y(rockets % 2 ? 0.24 : 0.62), current.height * (0.08 + random() * 0.24), 150 + random() * 90)
          rockets -= 1
          nextRocket = 0.36
        }
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') spell = Math.min(spell, 0.6)
        if (moment === 'wrong') fizzle = 0
        if (moment === 'correct' || moment === 'game-end') {
          const big = moment === 'game-end'
          joy = big ? 1.7 : 1
          fizzle = 9
          spell = 0
          flame = 1
          rockets = big ? 18 : 7
          nextRocket = 0.15
          emitAudioEvent?.({ cue: 'magic', x: 0.6, intensity: big ? 0.9 : 0.7 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const art = mapArt(viewport, FOCUS_X)
        const scale = viewportScale(viewport)
        const px = art.scale
        const at = (x: number) => art.x(x / 1672)
        const down = (y: number) => art.y(y / 941)

        clouds.forEach((item) => {
          cloud(context, (wrap(item.x + time * item.speed, 1.5) - 0.25) * width, down(185 + item.y * 170), item.size * px * 1.7, 0, 0.3)
        })
        drawGlow(context, at(608), down(98), 250 * px, MOON_BLUE, 0.42 + Math.sin(time * 0.5) * 0.07)
        if (comet >= 0) drawComet(context, viewport, comet, scale)
        fireworks.draw(context)
        if (batRun < 1) drawBats(context, bats, lerp(at(1240), at(1240) - width * 1.2, batRun), down(210) + Math.sin(batRun * 5) * 60 * scale, time, scale, Math.sin(batRun * Math.PI) ** 0.4)

        CASTLE_WINDOWS.forEach(([x, y], index) => {
          // Cada janela acende e apaga no próprio ritmo; na festa a luz sobe pela torre.
          const lit = smoothstep(Math.sin(time * 0.24 + index * 2.3) * 1.6 + 0.9)
          const wave = joy > 0 ? Math.max(0, Math.sin(time * 3 + y * 0.03)) * Math.min(1, joy) : 0
          drawGlow(context, at(x), down(y), (17 + wave * 14) * px, '#ffb04f', 0.25 + lit * 0.6 + wave * 0.4)
        })
        drawCastleSpell(context, at(1222), down(210), px, time, spell, joy)

        drawFalls(context, art, time)
        for (let bank = 0; bank < 7; bank += 1) {
          context.save()
          context.translate((wrap(bank * 0.19 + time * (0.005 + (bank % 3) * 0.003), 1.5) - 0.25) * width, down(470 + (bank % 4) * 66))
          context.scale(1, 0.2)
          drawGlow(context, 0, 0, 330 * px, '#7fa6e6', 0.3, false)
          context.restore()
        }
        valley.forEach((light) => {
          drawGlow(context, at(light.x), down(light.y), 9 * px, '#ffc27a', clamp(0.4 + Math.sin(time * 1.1 + light.phase) * 0.45))
        })
        drawPortal(context, art, time, joy)
        drawRunes(context, art, time, joy)

        // O dragão passa entre o vale e a frente da cena.
        const size = Math.min(400 * scale, height * 0.42, width * 0.56)
        const route = facing > 0 ? flight : 1 - flight
        const dragonX = lerp(-size * 1.25, width + size * 1.25, route)
        const dragonY = height * (0.5 - Math.sin(flight * Math.PI) * 0.13 + Math.sin(flight * 9) * 0.05)
        const pitch = (Math.cos(flight * 9) * 0.2 - Math.cos(flight * Math.PI) * 0.12) * facing
        drawDragon(context, dragonX, dragonY, size, facing, pitch, time, flame)

        LANTERNS.forEach(([x, y, radius], index) => {
          drawGlow(context, at(x), down(y), radius * px * (1.25 + Math.sin(time * 1.9 + index * 2) * 0.09), '#ff9d3c', 0.5 + Math.sin(time * 2.7 + index) * 0.07)
        })
        for (let walker = 0; walker < 5; walker += 1) {
          const u = wrap(time * 0.018 + walker * 0.2 + 0.05)
          drawTraveller(context, art, u, time * 4.6 + walker * 2, walker)
        }

        drawPixies(context, viewport, time, joy, scale)
        const wizardX = Math.min(at(1180), width * 0.84)
        const castleX = Math.min(at(1222), width * 1.02)
        drawWizard(context, wizardX, down(948), 262 * px, time, spell, fizzle, joy, [castleX, down(215)])

        drawTwigs(context, viewport, twigs, time, scale)
        fireflies.forEach((bug) => {
          const x = wrap(bug.x + Math.sin(time * 0.21 * bug.z + bug.phase) * 0.06 + time * 0.003) * width
          const y = (bug.y + Math.sin(time * 0.34 + bug.phase * 2) * 0.045) * height
          const glow = smoothstep(Math.sin(time * 1.2 + bug.phase) * 0.9 + 0.55)
          drawGlow(context, x, y, 17 * bug.z * scale, bug.green ? '#b8ff7a' : GOLD, glow * 0.65)
          drawGlow(context, x, y, 4.5 * bug.z * scale, '#ffffff', glow)
        })
      },
    }
  },
}

/* ── Céu ──────────────────────────────────────────────────────────────────── */

function createCloudSprite(random: () => number) {
  const lobes = Array.from({ length: 24 }, (_, index) => {
    const u = index / 23
    return { x: (u - 0.5) * 300, y: (random() - 0.5) * 24 * Math.sin(u * Math.PI), r: 14 + Math.sin(u * Math.PI) * 24 * (0.6 + random() * 0.6) }
  })
  return createSprite(400, 120, (context) => {
    lobes.forEach(({ x, y, r }) => drawGlow(context, x, y - 8, r * 1.4, '#bcd6ff', 0.3, false))
    lobes.forEach(({ x, y, r }) => drawGlow(context, x, y + 6, r * 1.5, '#24386b', 0.42, false))
  }, 1)
}

function drawComet(context: Context, { width, height }: LivingSceneViewport, progress: number, scale: number) {
  const place = (u: number): Point => [lerp(1.2, -0.25, u) * width, lerp(0.02, 0.34, u) * height]
  for (let step = 16; step >= 0; step -= 1) {
    const [x, y] = place(progress - step * 0.012)
    drawGlow(context, x, y, (22 - step) * scale, step % 3 ? '#8fc8ff' : VIOLET, 0.75 * (1 - step / 17))
  }
  const [x, y] = place(progress)
  drawGlow(context, x, y, 26 * scale, '#ffffff', 0.95)
}

function drawBats(context: Context, bats: Array<{ x: number; y: number; phase: number; size: number }>, x: number, y: number, time: number, scale: number, alpha: number) {
  context.fillStyle = `rgba(8,12,32,${0.9 * alpha})`
  context.beginPath()
  bats.forEach((bat) => {
    const bx = x + (bat.x * 360 + Math.sin(time * 1.3 + bat.phase) * 34) * scale
    const by = y + (bat.y * 170 + Math.cos(time * 1.7 + bat.phase) * 26) * scale
    const wing = 17 * bat.size * scale
    const lift = Math.sin(time * 11 + bat.phase) * wing * 0.7
    ;[-1, 1].forEach((side) => {
      context.moveTo(bx, by - wing * 0.16)
      context.quadraticCurveTo(bx + side * wing * 0.5, by - lift - wing * 0.4, bx + side * wing, by - lift)
      context.quadraticCurveTo(bx + side * wing * 0.72, by - lift * 0.4 + wing * 0.02, bx + side * wing * 0.5, by - lift * 0.3 + wing * 0.24)
      context.quadraticCurveTo(bx + side * wing * 0.28, by + wing * 0.04, bx, by + wing * 0.3)
    })
  })
  context.fill()
}

/* ── Dragão ───────────────────────────────────────────────────────────────── */

const HIDE = '#0b1230'
const RIM = 'rgba(168,204,255,0.85)'

/** Silhueta ao luar. A batida desce mais depressa do que sobe e a asa dobra na volta. */
function drawDragon(context: Context, x: number, y: number, size: number, facing: number, pitch: number, time: number, flame: number) {
  const cycle = time * 2.5
  const phase = cycle + Math.sin(cycle) * 0.38
  const lift = (lag: number) => 0.36 + Math.cos(phase - lag) * 0.82
  const bob = Math.cos(phase + 0.7) * 0.045
  const roar = Math.sin(clamp(flame) * Math.PI)

  // Espinha da cabeça à ponta da cauda: [x, y, meia largura].
  const spine: Array<[number, number, number]> = [
    [0.52, -0.15 + bob * 0.4 - roar * 0.02, 0.034], [0.43, -0.165 + bob * 0.6, 0.036], [0.33, -0.12 + bob * 0.8, 0.042], [0.22, -0.045 + bob, 0.06], [0.1, 0 + bob, 0.084], [-0.04, 0.02 + bob, 0.082], [-0.18, 0.02 + bob, 0.062], [-0.32, 0.01 + bob * 0.6, 0.042],
  ]
  for (let joint = 1; joint <= 7; joint += 1) {
    const u = joint / 7
    spine.push([-0.32 - u * 0.68, 0.01 + bob * 0.6 * (1 - u) + Math.sin(time * 2.1 - u * 3.6) * 0.1 * u, 0.042 * (1 - u) + 0.005])
  }

  context.save()
  context.translate(x, y)
  context.rotate(pitch)
  context.scale(size * facing, size)
  context.lineJoin = 'round'
  context.lineCap = 'round'

  const wing = (near: boolean) => {
    const shoulder: Point = [0.12, -0.035 + bob]
    // A asa aponta para fora da tela: aberta, ela aparece encurtada e um pouco de lado.
    const reach = (angle: number, length: number, forward: number): Point => [forward - Math.cos(angle) * length * 0.3, -Math.sin(angle) * length + Math.cos(angle) * length * (near ? 0.26 : -0.26)]
    const fold = 1 - Math.max(0, Math.sin(phase)) * 0.22
    const grow = near ? 1 : 0.86
    const first = reach(lift(0), 0.3 * grow, 0.12)
    const elbow: Point = [shoulder[0] + first[0], shoulder[1] + first[1]]
    const second = reach(lift(0.5), 0.34 * grow * fold, 0.2)
    const wrist: Point = [elbow[0] + second[0], elbow[1] + second[1]]
    const tips = [0, 1, 2, 3].map((finger): Point => {
      // Os dedos abrem em leque, da ponta da asa até quase o rabo.
      const spread = finger * 0.31
      const outward = reach(lift(0.95 + finger * 0.1), [0.66, 0.68, 0.66, 0.6][finger] * grow * fold, 0)
      return [wrist[0] + outward[0] * (1 - spread) - Math.sin(spread * 1.6) * 0.62 - 0.1, wrist[1] + outward[1] * Math.cos(spread * 1.35)]
    })
    const root: Point = [-0.33, 0.01 + bob * 0.6]
    context.beginPath()
    context.moveTo(...shoulder)
    context.lineTo(...elbow)
    context.lineTo(...wrist)
    context.lineTo(...tips[0])
    const scallop = (from: Point, to: Point) => {
      const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
      context.quadraticCurveTo(lerp(middle[0], wrist[0], 0.3), lerp(middle[1], wrist[1], 0.3), ...to)
    }
    tips.slice(1).forEach((tip, index) => scallop(tips[index], tip))
    context.quadraticCurveTo(lerp((tips[3][0] + root[0]) / 2, elbow[0], 0.34), lerp((tips[3][1] + root[1]) / 2, elbow[1], 0.34), ...root)
    context.closePath()
    const skin = context.createLinearGradient(wrist[0], wrist[1], root[0] - 0.2, root[1])
    skin.addColorStop(0, near ? '#141e47' : '#0f183b')
    skin.addColorStop(1, near ? '#33498a' : '#22336c')
    context.fillStyle = skin
    context.fill()
    context.strokeStyle = near ? '#0b1230' : '#0d1536'
    context.lineWidth = 0.011
    context.beginPath()
    tips.forEach((tip) => {
      context.moveTo(...wrist)
      context.quadraticCurveTo((wrist[0] + tip[0]) / 2 + 0.03, (wrist[1] + tip[1]) / 2 - 0.02, ...tip)
    })
    context.stroke()
    context.lineWidth = 0.034
    context.beginPath()
    context.moveTo(...shoulder)
    context.lineTo(...elbow)
    context.lineTo(...wrist)
    context.stroke()
    // Luar na borda da frente e garra do polegar.
    context.strokeStyle = near ? RIM : 'rgba(150,186,240,0.5)'
    context.lineWidth = 0.008
    context.beginPath()
    context.moveTo(shoulder[0] + 0.012, shoulder[1] - 0.012)
    context.lineTo(elbow[0] + 0.014, elbow[1] - 0.01)
    context.lineTo(wrist[0] + 0.012, wrist[1] - 0.01)
    context.quadraticCurveTo((wrist[0] + tips[0][0]) / 2 + 0.036, (wrist[1] + tips[0][1]) / 2 - 0.024, ...tips[0])
    context.moveTo(...wrist)
    context.lineTo(wrist[0] + 0.05, wrist[1] - 0.02)
    context.stroke()
  }

  wing(false)

  context.fillStyle = HIDE
  // Patas recolhidas.
  ;[[-0.16, 0.07], [0.13, 0.065]].forEach(([lx, ly], index) => {
    const trail = Math.sin(time * 1.6 + index) * 0.012
    context.beginPath()
    context.moveTo(lx + 0.05, ly + bob - 0.03)
    context.quadraticCurveTo(lx + 0.03, ly + bob + 0.055, lx - 0.07, ly + bob + 0.05 + trail)
    context.lineTo(lx - 0.15, ly + bob + 0.075 + trail)
    context.lineTo(lx - 0.115, ly + bob + 0.04 + trail)
    context.lineTo(lx - 0.15, ly + bob + 0.04 + trail)
    context.quadraticCurveTo(lx - 0.05, ly + bob + 0.01, lx - 0.05, ly + bob - 0.03)
    context.fill()
  })

  const side = (sign: number) => spine.map(([sx, sy, half], index): Point => {
    const before = spine[Math.max(0, index - 1)]
    const after = spine[Math.min(spine.length - 1, index + 1)]
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
    return [sx + ((after[1] - before[1]) / length) * half * sign, sy - ((after[0] - before[0]) / length) * half * sign]
  })
  const flow = (points: Point[]) => {
    for (let index = 1; index < points.length - 1; index += 1) context.quadraticCurveTo(points[index][0], points[index][1], (points[index][0] + points[index + 1][0]) / 2, (points[index][1] + points[index + 1][1]) / 2)
    context.lineTo(...points[points.length - 1])
  }
  const belly = side(1)
  const back = side(-1)
  context.beginPath()
  context.moveTo(...back[0])
  flow(back)
  const under = [...belly].reverse()
  context.lineTo(...under[0])
  flow(under)
  context.closePath()
  context.fill()

  // Cristas do dorso e ponta da cauda.
  context.beginPath()
  for (let index = 1; index < back.length - 2; index += 1) {
    const [bx, by] = back[index]
    const tall = index < 7 ? 0.042 : 0.03
    context.moveTo(bx + 0.028, by + 0.012)
    context.lineTo(bx - 0.026, by - tall)
    context.lineTo(bx - 0.034, by + 0.012)
  }
  const [endX, endY] = spine[spine.length - 1]
  const flick = Math.sin(time * 2.1 - 4) * 0.4
  context.moveTo(endX + 0.03, endY)
  context.lineTo(endX - 0.03, endY - 0.05 + flick * 0.02)
  context.lineTo(endX - 0.12, endY + flick * 0.05)
  context.lineTo(endX - 0.03, endY + 0.045 + flick * 0.02)
  context.fill()

  context.strokeStyle = RIM
  context.lineWidth = 0.007
  context.beginPath()
  context.moveTo(...back[0])
  flow(back)
  context.stroke()

  // Cabeça: focinho, mandíbula que abre no rugido, chifres e olho aceso.
  const [headX, headY] = spine[0]
  context.save()
  context.translate(headX, headY)
  context.rotate(0.14 - roar * 0.12)
  context.fillStyle = HIDE
  context.beginPath()
  context.moveTo(-0.05, -0.036)
  context.quadraticCurveTo(0.01, -0.062, 0.05, -0.03)
  context.quadraticCurveTo(0.11, -0.03, 0.155, -0.014)
  context.quadraticCurveTo(0.165, 0.006, 0.145, 0.012)
  context.lineTo(0.0, 0.022)
  context.lineTo(-0.05, 0.03)
  context.fill()
  context.save()
  context.translate(0, 0.012)
  context.rotate(0.05 + roar * 0.42)
  context.beginPath()
  context.moveTo(-0.03, 0)
  context.lineTo(0.13, 0.002)
  context.quadraticCurveTo(0.1, 0.026, 0.0, 0.026)
  context.fill()
  context.restore()
  context.beginPath()
  ;[0, 0.02].forEach((shift) => {
    context.moveTo(-0.005 - shift, -0.044)
    context.quadraticCurveTo(-0.06 - shift, -0.085, -0.14 - shift, -0.092 + shift)
    context.quadraticCurveTo(-0.07 - shift, -0.052, -0.045 - shift, -0.022)
  })
  context.fill()
  context.strokeStyle = RIM
  context.beginPath()
  context.moveTo(-0.14, -0.092)
  context.quadraticCurveTo(-0.06, -0.085, 0, -0.05)
  context.quadraticCurveTo(0.05, -0.036, 0.155, -0.014)
  context.stroke()
  drawGlow(context, 0.045, -0.018, 0.024, '#ffb03c', 1)
  if (roar > 0.02) {
    for (let puff = 0; puff < 20; puff += 1) {
      const u = wrap(time * 1.5 + puff / 20)
      drawGlow(context, 0.16 + u * 0.66, 0.03 + Math.sin(puff * 4.7 + time * 3) * u * 0.07 + u * u * 0.05, 0.03 + u * 0.12, u < 0.28 ? '#fff0b0' : u < 0.62 ? '#ff9a30' : '#e2481c', roar * (1 - u) * 0.8)
    }
  }
  context.restore()

  wing(true)
  context.restore()
}

/* ── Castelo e portal ─────────────────────────────────────────────────────── */

function drawCastleSpell(context: Context, x: number, y: number, px: number, time: number, spell: number, joy: number) {
  // Círculos sempre presentes, de leve; o feitiço os acende e abre.
  const cast = smoothstep(spell / 1.1) * (1 - smoothstep((spell - 3.6) / 2))
  const power = clamp(0.24 + cast * 0.76 + joy * 0.4)
  drawGlow(context, x, y + 40 * px, (170 + cast * 110) * px, VIOLET, 0.16 + power * 0.2)
  context.save()
  context.globalCompositeOperation = 'lighter'
  const rings: ReadonlyArray<readonly [number, number, string, number]> = [[-62, 66, VIOLET, 0.5], [10, 118, EMERALD, -0.32], [96, 172, VIOLET, 0.22]]
  rings.forEach(([lift, radius, color, spin], index) => {
    const wide = radius * px * (0.86 + cast * 0.24 + Math.sin(time * 0.9 + index) * 0.02)
    const tall = wide * 0.24
    const cy = y + lift * px - cast * 14 * px
    const alpha = power * (0.75 - index * 0.12)
    context.strokeStyle = withAlpha(color, alpha)
    context.lineWidth = 2.4 * px
    context.beginPath()
    context.ellipse(x, cy, wide, tall, 0, 0, TAU)
    context.stroke()
    context.lineWidth = 1.2 * px
    context.beginPath()
    context.ellipse(x, cy, wide * 0.84, tall * 0.84, 0, 0, TAU)
    // Runas: riscos que giram entre os dois aros.
    const runes = 14 + index * 5
    for (let rune = 0; rune < runes; rune += 1) {
      const angle = time * spin + (rune / runes) * TAU
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      context.moveTo(x + c * wide * 0.86, cy + s * tall * 0.86)
      context.lineTo(x + c * wide * 0.98, cy + s * tall * 0.98 - (rune % 3) * 3 * px)
      if (rune % 2) {
        context.lineTo(x + Math.cos(angle + 0.07) * wide * 0.92, cy + Math.sin(angle + 0.07) * tall * 0.92)
      }
    }
    context.stroke()
  })
  context.restore()
  // Faíscas subindo em espiral em volta da torre.
  for (let mote = 0; mote < 26; mote += 1) {
    const u = wrap(time * 0.16 + mote / 26)
    const angle = u * 9 + mote * 2.4
    const wide = (150 - u * 116) * px
    drawGlow(context, x + Math.cos(angle) * wide, y + (150 - u * 330) * px + Math.sin(angle) * wide * 0.24, (7 + (mote % 3) * 3) * px, mote % 2 ? EMERALD : VIOLET, Math.sin(u * Math.PI) * (0.35 + power * 0.65))
  }
  if (cast > 0.02) {
    drawGlow(context, x, y - 118 * px, 60 * px * (0.8 + cast * 0.5), '#f3e4ff', cast * 0.9)
    context.save()
    context.globalCompositeOperation = 'lighter'
    const beam = context.createLinearGradient(0, y - 118 * px, 0, y - 420 * px)
    beam.addColorStop(0, withAlpha(VIOLET, 0.55 * cast))
    beam.addColorStop(1, withAlpha(VIOLET, 0))
    context.fillStyle = beam
    context.beginPath()
    context.moveTo(x - 5 * px, y - 118 * px)
    context.lineTo(x - 46 * px, y - 420 * px)
    context.lineTo(x + 46 * px, y - 420 * px)
    context.lineTo(x + 5 * px, y - 118 * px)
    context.fill()
    context.restore()
  }
}

function drawPortal(context: Context, art: Art, time: number, joy: number) {
  const px = art.scale
  const at = (x: number) => art.x(x / 1672)
  const down = (y: number) => art.y(y / 941)
  const x = at(172)
  const y = down(648)
  if (x < -140 * px) return
  const power = 0.8 + Math.sin(time * 0.8) * 0.1 + joy * 0.35
  context.save()
  context.beginPath()
  context.moveTo(at(132), down(750))
  context.lineTo(at(132), down(592))
  context.quadraticCurveTo(at(138), down(540), at(178), down(524))
  context.quadraticCurveTo(at(206), down(552), at(212), down(606))
  context.lineTo(at(214), down(750))
  context.closePath()
  context.clip()
  context.fillStyle = `rgba(52,20,104,${0.62 * clamp(power)})`
  context.fillRect(at(130), down(520), 90 * px, 236 * px)
  for (let arm = 0; arm < 3; arm += 1) {
    for (let step = 0; step < 14; step += 1) {
      const u = wrap(step / 14 - time * 0.13)
      const angle = arm * (TAU / 3) + u * 5.4 + time * 0.75
      const reach = u * 118 * px
      drawGlow(context, x + Math.cos(angle) * reach * 0.55, y + Math.sin(angle) * reach, (12 + u * 26) * px, arm === 1 ? EMERALD : VIOLET, power * 0.5 * Math.sin(u * Math.PI))
    }
  }
  drawGlow(context, x, y, 62 * px, '#f1dcff', power * 0.75)
  context.restore()
  drawGlow(context, x, y, 210 * px, VIOLET, 0.24 * power)
  context.save()
  context.translate(at(190), down(782))
  context.scale(1, 0.28)
  drawGlow(context, 0, 0, 190 * px, VIOLET, 0.5 * power)
  context.restore()
  // Fagulhas que atravessam o portal e voam pelo vale.
  const count = joy > 0 ? 30 : 12
  for (let spark = 0; spark < count; spark += 1) {
    const u = wrap(time * (0.1 + (spark % 4) * 0.02) * (joy > 0 ? 2 : 1) + spark * 0.217)
    const sx = x + u * (260 + (spark % 5) * 110) * px
    const sy = y - Math.sin(u * 2.4 + spark) * 70 * px - u * u * 190 * px
    drawGlow(context, sx, sy, (8 + (spark % 3) * 4) * px, spark % 2 ? VIOLET : EMERALD, Math.sin(u * Math.PI) * 0.85)
  }
}

function drawRunes(context: Context, art: Art, time: number, joy: number) {
  const px = art.scale
  const stones: ReadonlyArray<readonly [number, number, number]> = [[509, 582, 118], [597, 630, 50]]
  stones.forEach(([x, top, high], index) => {
    const pulse = 0.55 + Math.sin(time * 1.1 + index * 1.4) * 0.3 + joy * 0.4
    for (let step = 0; step < 6; step += 1) {
      const u = wrap(step / 6 - time * 0.12)
      drawGlow(context, art.x(x / 1672), art.y((top + u * high) / 941), (22 - index * 6) * px, '#5fd6ff', pulse * Math.sin(u * Math.PI) * 0.85)
    }
    drawGlow(context, art.x(x / 1672), art.y((top + high / 2) / 941), high * 0.95 * px, '#3fb0ff', pulse * 0.28)
  })
}

function drawFalls(context: Context, art: Art, time: number) {
  const px = art.scale
  context.lineCap = 'round'
  FALLS.forEach(([x, top, bottom, wide, slant], index) => {
    const high = bottom - top
    ;[0, 1, 2].forEach((tone) => {
      context.strokeStyle = `rgba(${tone ? '196,222,255' : '255,255,255'},${[0.7, 0.45, 0.28][tone]})`
      context.lineWidth = (1.4 + tone * 0.9) * px
      context.beginPath()
      for (let streak = tone; streak < 15; streak += 3) {
        // Acelera na queda.
        const u = wrap(time * (0.5 + (streak % 4) * 0.08) + streak * 0.37 + index * 0.21) ** 1.4
        const v = Math.min(1, u + 0.1 + u * 0.1)
        const lane = ((streak * 0.41) % 1) * wide
        context.moveTo(art.x((x + lane + slant * u) / 1672), art.y((top + high * u) / 941))
        context.lineTo(art.x((x + lane + slant * v) / 1672), art.y((top + high * v) / 941))
      }
      context.stroke()
    })
    for (let puff = 0; puff < 3; puff += 1) {
      const u = wrap(time * 0.3 + puff / 3 + index * 0.2)
      drawGlow(context, art.x((x + wide / 2 + slant + (puff - 1) * 14 * u) / 1672), art.y((bottom - u * 24) / 941), (14 + u * 30) * px, '#b5d2ff', 0.36 * Math.sin(u * Math.PI), false)
    }
  })
}

/* ── Gente e criaturas ────────────────────────────────────────────────────── */

/** Viajante de capuz visto de costas, subindo a estrada com a lanterna na mão. */
function drawTraveller(context: Context, art: Art, u: number, step: number, index: number) {
  const [x, y] = along(ROAD, u)
  const size = lerp(168, 27, u ** 0.62) * art.scale
  const sway = Math.sin(step) * 0.03
  const alpha = clamp((1 - u) * 9)
  const hand = index % 2 ? 1 : -1
  context.save()
  context.globalAlpha = alpha
  context.translate(art.x(x / 1672), art.y(y / 941) - Math.abs(Math.sin(step)) * size * 0.02)
  context.rotate(sway)
  context.scale(size, size)
  context.fillStyle = '#0a0d1c'
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    const lift = Math.max(0, Math.sin(step + (side > 0 ? 0 : Math.PI))) * 0.05
    context.rect(side * 0.07 - 0.035, -0.14, 0.07, 0.14 - lift)
  })
  context.fill()
  context.fillStyle = ['#2a2138', '#1d2a3f', '#33261f'][index % 3]
  context.beginPath()
  context.moveTo(-0.05, -0.8)
  context.quadraticCurveTo(-0.17, -0.74, -0.17, -0.5)
  context.quadraticCurveTo(-0.2, -0.25, -0.21 + sway, -0.08)
  context.quadraticCurveTo(0, -0.02 + sway, 0.21 + sway, -0.08)
  context.quadraticCurveTo(0.2, -0.25, 0.17, -0.5)
  context.quadraticCurveTo(0.17, -0.74, 0.05, -0.8)
  context.fill()
  context.beginPath()
  context.moveTo(-0.095, -0.77)
  context.quadraticCurveTo(-0.11, -0.95, 0.005, -1)
  context.quadraticCurveTo(0.11, -0.95, 0.095, -0.77)
  context.quadraticCurveTo(0, -0.71, -0.095, -0.77)
  context.fill()
  context.strokeStyle = 'rgba(150,184,245,0.55)'
  context.lineWidth = 0.014
  context.beginPath()
  context.moveTo(-0.17, -0.5)
  context.quadraticCurveTo(-0.17, -0.74, -0.09, -0.79)
  context.quadraticCurveTo(-0.11, -0.95, 0.005, -1)
  context.stroke()
  context.strokeStyle = 'rgba(255,176,90,0.75)'
  context.beginPath()
  context.moveTo(hand * 0.17, -0.5)
  context.quadraticCurveTo(hand * 0.2, -0.25, hand * 0.21 + sway, -0.08)
  context.stroke()
  const swing = Math.sin(step * 0.5) * 0.035
  context.strokeStyle = '#1b1712'
  context.lineWidth = 0.05
  context.beginPath()
  context.moveTo(hand * 0.14, -0.62)
  context.lineTo(hand * 0.27, -0.5)
  context.stroke()
  context.fillStyle = '#ffdf9a'
  context.fillRect(hand * 0.27 + swing - 0.03, -0.44, 0.06, 0.09)
  context.fillStyle = '#1b1712'
  context.fillRect(hand * 0.27 + swing - 0.04, -0.46, 0.08, 0.025)
  context.fillRect(hand * 0.27 + swing - 0.04, -0.35, 0.08, 0.02)
  drawGlow(context, hand * 0.27 + swing, -0.39, 0.36, '#ff9d3c', 0.6)
  context.restore()
}

/** Fadinhas em voo longo por toda a tela, com rastro de pó. */
function drawPixies(context: Context, { width, height }: LivingSceneViewport, time: number, joy: number, scale: number) {
  for (let pixie = 0; pixie < 4; pixie += 1) {
    const color = [VIOLET, EMERALD, '#8fd4ff', GOLD][pixie]
    const place = (moment: number): Point => {
      const t = moment * (0.3 + pixie * 0.04) + pixie * 2.1
      return [width * (0.5 + Math.sin(t) * 0.44 + Math.sin(t * 2.7) * 0.05), height * (0.5 + Math.cos(t * 1.31 + pixie) * 0.3 + Math.sin(t * 4.1) * 0.05)]
    }
    for (let step = 17; step >= 1; step -= 1) {
      const [x, y] = place(time - step * 0.055)
      drawGlow(context, x + Math.sin(step * 2.3 + pixie) * step * 0.5 * scale, y + step * step * 0.11 * scale, (12 - step * 0.5) * scale * (1 + joy * 0.4), color, 0.55 * (1 - step / 18))
    }
    const [x, y] = place(time)
    const beat = Math.abs(Math.sin(time * 15 + pixie))
    context.save()
    context.translate(x, y)
    context.fillStyle = withAlpha(color, 0.5)
    ;[-1, 1].forEach((side) => {
      context.beginPath()
      context.ellipse(side * 8 * scale * (0.35 + beat * 0.65), -5 * scale, 9 * scale * (0.3 + beat * 0.7), 5 * scale, side * -0.6, 0, TAU)
      context.fill()
    })
    context.restore()
    drawGlow(context, x, y, 24 * scale, color, 0.95)
    drawGlow(context, x, y, 8 * scale, '#ffffff', 1)
  }
}

/** Mago na beira do vale: ergue o cajado e lança o feitiço até a torre. */
function drawWizard(context: Context, x: number, y: number, size: number, time: number, spell: number, fizzle: number, joy: number, goal: Point) {
  const cast = smoothstep(spell / 0.8) * (1 - smoothstep((spell - 3.4) / 1.4))
  const raise = Math.max(cast, clamp(joy * 1.5))
  const flop = fizzle < 2.6 ? Math.sin((fizzle / 2.6) * Math.PI) : 0
  const hatHop = fizzle < 1.1 ? Math.sin((fizzle / 1.1) * Math.PI) * 0.3 : 0
  const wind = Math.sin(time * 1.7) * 0.025 + raise * 0.04
  const breath = Math.sin(time * 1.3) * 0.006
  const hand: Point = [0.2 + raise * 0.05, -0.56 - raise * 0.2 + flop * 0.06]
  const tilt = 0.1 - raise * 0.02 + flop * 0.35
  const gem: Point = [hand[0] + Math.sin(tilt) * 0.44, hand[1] - Math.cos(tilt) * 0.44]

  // O feitiço sobe em fita dupla até o castelo.
  const from: Point = [x + gem[0] * size, y + gem[1] * size]
  if (cast > 0.02 && fizzle > 2.6) {
    for (let mote = 0; mote < 34; mote += 1) {
      const u = wrap(time * 0.5 + mote / 34)
      const wave = Math.sin(u * 13 + (mote % 2) * Math.PI) * Math.sin(u * Math.PI) * size * 0.11
      const bend = Math.sin(u * Math.PI) * size * 0.28
      drawGlow(context, lerp(from[0], goal[0], u) + wave - bend, lerp(from[1], goal[1], u), size * (0.075 - u * 0.035), mote % 2 ? EMERALD : VIOLET, cast * 0.85 * clamp(u * 8) * clamp((1 - u) * 6))
    }
  }

  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = '#3a2618'
  context.lineWidth = 0.024
  context.beginPath()
  context.moveTo(hand[0] - Math.sin(tilt) * 0.55, hand[1] + Math.cos(tilt) * 0.55)
  context.lineTo(gem[0] - Math.sin(tilt) * 0.05, gem[1] + Math.cos(tilt) * 0.05)
  context.stroke()
  context.lineWidth = 0.016
  context.beginPath()
  context.arc(gem[0], gem[1], 0.045, 0.5, 5.2)
  context.stroke()

  // Túnica e capa.
  context.fillStyle = '#141a3e'
  context.beginPath()
  context.moveTo(-0.07, -0.74 + breath)
  context.quadraticCurveTo(-0.2, -0.6, -0.22 - wind, -0.3)
  context.quadraticCurveTo(-0.27 - wind * 2, -0.1, -0.36 - wind * 3, 0.02)
  context.lineTo(0.16, 0.02)
  context.quadraticCurveTo(0.12, -0.4, 0.07, -0.74 + breath)
  context.fill()
  const robe = context.createLinearGradient(-0.2, 0, 0.2, 0)
  robe.addColorStop(0, '#54428f')
  robe.addColorStop(0.45, '#33276b')
  robe.addColorStop(1, '#17113c')
  context.fillStyle = robe
  context.beginPath()
  context.moveTo(-0.055, -0.74 + breath)
  context.quadraticCurveTo(-0.13, -0.5, -0.17 - wind * 0.6, 0.02)
  context.lineTo(0.2, 0.02)
  context.quadraticCurveTo(0.13, -0.45, 0.075, -0.74 + breath)
  context.fill()
  context.strokeStyle = 'rgba(16,12,48,0.5)'
  context.lineWidth = 0.01
  context.beginPath()
  ;[-0.08, 0.02, 0.1].forEach((fold) => {
    context.moveTo(fold * 0.5, -0.4)
    context.quadraticCurveTo(fold * 0.8, -0.2, fold * 1.3 - wind * 0.4, 0.01)
  })
  context.stroke()
  context.strokeStyle = GOLD
  context.lineWidth = 0.018
  context.beginPath()
  context.moveTo(-0.098, -0.44)
  context.quadraticCurveTo(0, -0.41, 0.11, -0.45)
  context.stroke()

  const sleeve = (shoulder: Point, palm: Point, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(shoulder[0], shoulder[1] - 0.045)
    context.lineTo(palm[0], palm[1] - 0.035)
    context.quadraticCurveTo(palm[0] + 0.02, palm[1] + 0.05, palm[0] - 0.02, palm[1] + 0.13)
    context.quadraticCurveTo((palm[0] + shoulder[0]) / 2, (palm[1] + shoulder[1]) / 2 + 0.09, shoulder[0] - 0.01, shoulder[1] + 0.08)
    context.fill()
    context.fillStyle = '#b98a6a'
    context.beginPath()
    context.arc(palm[0] + 0.008, palm[1], 0.024, 0, TAU)
    context.fill()
  }
  const free: Point = [-0.22 - raise * 0.08, -0.5 - raise * 0.3 - flop * 0.2]
  sleeve([-0.06, -0.66], free, '#45357e')
  sleeve([0.05, -0.66], hand, '#382a6c')

  // Rosto, barba e chapéu.
  context.fillStyle = '#b98a6a'
  context.beginPath()
  context.ellipse(0.01, -0.8 + breath, 0.056, 0.062, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#c3cce8'
  context.beginPath()
  context.moveTo(-0.055, -0.8 + breath)
  context.quadraticCurveTo(0.01, -0.755 + breath, 0.07, -0.8 + breath)
  context.quadraticCurveTo(0.09, -0.66, 0.03 + wind, -0.52)
  context.quadraticCurveTo(-0.05, -0.62, -0.055, -0.8 + breath)
  context.fill()
  context.fillStyle = '#1a1330'
  ;[-0.012, 0.036].forEach((eye) => {
    context.beginPath()
    context.arc(eye, -0.815 + breath, 0.007, 0, TAU)
    context.fill()
  })
  context.save()
  context.translate(0.005, -0.858 + breath - hatHop)
  context.rotate(-0.06 + hatHop * 0.9)
  context.fillStyle = '#2b2062'
  context.beginPath()
  context.moveTo(-0.085, 0)
  context.quadraticCurveTo(-0.05, -0.16, -0.03, -0.22)
  context.quadraticCurveTo(-0.03, -0.31, -0.13 - wind, -0.33)
  context.quadraticCurveTo(0.02, -0.35, 0.05, -0.2)
  context.quadraticCurveTo(0.07, -0.08, 0.09, 0)
  context.fill()
  context.fillStyle = '#3b2d7c'
  context.beginPath()
  context.ellipse(0.002, 0, 0.145, 0.026, 0, 0, TAU)
  context.fill()
  context.fillStyle = GOLD
  context.fillRect(-0.078, -0.044, 0.158, 0.022)
  context.strokeStyle = 'rgba(180,208,255,0.8)'
  context.lineWidth = 0.007
  context.beginPath()
  context.moveTo(-0.142, -0.004)
  context.quadraticCurveTo(-0.09, -0.03, -0.075, -0.03)
  context.quadraticCurveTo(-0.05, -0.16, -0.03, -0.22)
  context.quadraticCurveTo(-0.03, -0.31, -0.13 - wind, -0.33)
  context.stroke()
  context.restore()
  context.strokeStyle = 'rgba(170,200,255,0.6)'
  context.lineWidth = 0.008
  context.beginPath()
  context.moveTo(-0.075, -0.73)
  context.quadraticCurveTo(-0.2, -0.6, -0.22 - wind, -0.3)
  context.quadraticCurveTo(-0.27 - wind * 2, -0.1, -0.36 - wind * 3, 0.02)
  context.stroke()

  const bright = flop > 0 ? 0.25 : 0.6 + Math.sin(time * 1.9) * 0.12 + raise * 0.4
  drawGlow(context, gem[0], gem[1], 0.2 + raise * 0.14, flop > 0 ? '#9adf6a' : VIOLET, bright)
  drawGlow(context, gem[0], gem[1], 0.055, '#ffffff', bright)
  // Feitiço que falha: só fumacinha verde e bolhas.
  if (fizzle < 2.6) {
    for (let puff = 0; puff < 11; puff += 1) {
      const age = fizzle * 0.62 - puff * 0.055
      if (age <= 0 || age >= 1) continue
      drawGlow(context, gem[0] + Math.sin(puff * 2.7) * 0.16 * age + age * 0.05, gem[1] - age * 0.42, 0.05 + age * 0.12, puff % 2 ? '#7fcf6a' : '#a9b6a0', 0.62 * (1 - age), false)
    }
  }
  context.restore()
}

/** Galhos das árvores da moldura balançando nos cantos de cima. */
function drawTwigs(context: Context, { width }: LivingSceneViewport, twigs: Array<{ side: number; at: number; long: number; phase: number; seed: number }>, time: number, scale: number) {
  twigs.forEach((twig) => {
    const flip = twig.side ? -1 : 1
    const long = 215 * twig.long * scale
    context.save()
    context.translate(twig.side ? width + 8 - twig.at * width * 0.09 : twig.at * width * 0.09 - 8, -10)
    context.scale(flip, 1)
    context.rotate(0.45 + Math.sin(time * 0.8 + twig.phase) * 0.055)
    context.strokeStyle = '#0a0f1a'
    context.lineWidth = 3.4 * scale
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(long * 0.6, long * 0.12, long, long * 0.42)
    context.stroke()
    ;['#0d1a1c', '#1b3230'].forEach((color, tone) => {
      context.fillStyle = color
      context.beginPath()
      for (let leaf = tone; leaf < 17; leaf += 2) {
        const u = 0.16 + (leaf / 17) * 0.86
        const lx = u * long * (1.1 - u * 0.1)
        const ly = u * u * long * 0.42
        const angle = (leaf % 4 < 2 ? 1 : -0.7) + Math.sin(twig.seed + leaf * 3.1) * 0.5 + Math.sin(time * 1.7 + leaf + twig.phase) * 0.14
        const size = (21 + ((leaf * 5) % 9)) * scale
        const ex = lx + Math.cos(angle) * size
        const ey = ly + Math.sin(angle) * size
        const nx = -Math.sin(angle) * size * 0.3
        const ny = Math.cos(angle) * size * 0.3
        context.moveTo(lx, ly)
        context.quadraticCurveTo((lx + ex) / 2 + nx, (ly + ey) / 2 + ny, ex, ey)
        context.quadraticCurveTo((lx + ex) / 2 - nx, (ly + ey) / 2 - ny, lx, ly)
      }
      context.fill()
    })
    context.restore()
  })
}
