import { createFalling, createLayer, createSprite, drawGlow, fillGradient, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createActor, createChips, createPuffs, drawBelow, envelope, fillPolygon, fillSoft, joint, taper, tubePath, type ActorLight, type Point } from './film-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Hide = { back: string; body: string; belly: string; mark: string; far: string; quill: string; slim: number; head: number; feather: boolean }

const HUNTER: Hide = { back: '#33402b', body: '#66703c', belly: '#c2a86a', mark: '#1f2a1e', far: '#2c3722', quill: '#c8502e', slim: 1, head: 1, feather: false }
const RAPTOR: Hide = { back: '#234a56', body: '#3f7f82', belly: '#e0c48c', mark: '#173038', far: '#1f4048', quill: '#ff9238', slim: 0.6, head: 0.62, feather: true }
const SUN: ActorLight = { rim: '#ffe2a0', dx: 2.4, dy: -2, alpha: 0.85, tint: [[0, 'rgba(255,220,150,0.2)'], [0.5, 'rgba(40,80,50,0.02)'], [1, 'rgba(6,24,18,0.5)']] }
const HAZE: ActorLight = { rim: '#ffeec0', dx: 1.8, dy: -1.6, alpha: 0.75, detail: 0.75, tint: [[0, 'rgba(214,206,130,0.12)'], [1, 'rgba(60,110,84,0.3)']] }
const HUNT_CYCLE = 21

/** Vale perdido: manada pacata, um caçador que faz o chão tremer e um vulcão inquieto. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 20)
    const valley = createLayer(paintValley, 40)
    const grove = createLayer(paintGrove, 60)
    const ground = createLayer(paintGround, 70)
    const herd = createActor(640, 460, 300, 440)
    const hunter = createActor(760, 500, 400, 480)
    const pack = createActor(760, 440, 380, 420)
    const fern = createSprite(300, 260, (context) => paintFern(context, 0, 122, 1, '#0d2a1b', '#2f6b3a'))
    const lightFern = createSprite(300, 260, (context) => paintFern(context, 0, 122, 1, '#174a2a', '#79ad4c'))
    const spray = createSprite(20, 120, (context) => {
      context.scale(0.14, 1)
      const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 58)
      gradient.addColorStop(0, 'rgba(255,255,250,0.95)')
      gradient.addColorStop(1, 'rgba(220,240,236,0)')
      context.fillStyle = gradient
      context.fillRect(-70, -60, 140, 120)
    })
    const pollen = createFalling({
      random, count: 70, speed: [-0.02, 0.015], sway: 0.04, wind: 0.006, size: [0.5, 1.3],
      draw(context, index) {
        const pulse = Math.max(0.1, Math.sin(time * (1 + (index % 5) * 0.3) + index * 1.9))
        context.globalAlpha = pulse * 0.9
        context.fillStyle = index % 4 ? '#ffe9a0' : '#c4ff9a'
        context.beginPath()
        context.arc(0, 0, 2, 0, TAU)
        context.fill()
      },
    })
    const leaves = createFalling({
      random, count: 22, speed: [0.03, 0.07], sway: 0.05, wind: 0.02, flip: true, size: [0.8, 1.6],
      draw(context, index) {
        context.fillStyle = index % 3 ? '#4f8f3c' : '#c79a3a'
        context.beginPath()
        context.ellipse(0, 0, 7, 3, 0, 0, TAU)
        context.fill()
      },
    })
    const dust = createPuffs(60)
    const embers = createChips(random, 110)
    const gliders = Array.from({ length: 5 }, (_, index) => ({ offset: index * 0.23 + random() * 0.08, high: 0.09 + random() * 0.2, size: 0.55 + random() * 0.6, phase: random() * TAU, side: index % 3 ? 1 : -1 }))

    let time = 0
    let hunt = 4
    let steps = 0
    let raptors = 8
    let drive = 2
    let ripple = 9
    let shake = 0
    let erupt = 0
    let alarm = 0
    let chick = 99
    let current: LivingSceneViewport | null = null

    const roar = () => {
      emitAudioEvent?.({ cue: 'impact', x: 0.7, intensity: 0.5 })
      shake = 1
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        raptors += delta
        drive += delta
        ripple += delta
        chick += delta
        shake *= Math.exp(-1.5 * delta)
        erupt *= Math.exp(-0.32 * delta)
        alarm *= Math.exp(-0.4 * delta)
        const before = hunt
        hunt = (hunt + delta) % HUNT_CYCLE
        if (before < 5.2 && hunt >= 5.2) roar()
        if (raptors > 13) raptors = 0
        if (drive > 24) drive = 0
        pollen.update(delta)
        leaves.update(delta)
        dust.update(delta)
        if (!current) return
        const scale = viewportScale(current)
        embers.update(delta, 130 * scale)
        const walk = hunterStage(hunt)
        const count = Math.floor(walk.phase * 2)
        if (count !== steps) {
          steps = count
          if (walk.visible) {
            ripple = 0
            shake = Math.max(shake, 0.45)
            const x = walk.x * current.width
            for (let index = 0; index < 4; index += 1) dust.emit(x + (random() - 0.5) * 120 * scale, current.height * 0.925, (random() - 0.5) * 90 * scale, -24 * scale, 26 * scale, '#9a8a5c', { alpha: 0.4, ttl: 1.3 })
          }
        }
        if (random() < delta * (0.9 + erupt * 26)) {
          const [x, y] = crater(current)
          embers.burst(x, y, 2, (110 + erupt * 190) * scale, 2.2 * scale, ['#ffb03a', '#ff6a2a', '#ffe08a'], 0.6, 2.4)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          ripple = 0
          shake = Math.max(shake, 0.3)
        }
        if (moment === 'correct') {
          erupt = 1
          alarm = 1
          hunt = 5
          if (raptors > 5) raptors = 0
        }
        if (moment === 'wrong') chick = 0
        if (moment === 'game-end') {
          erupt = 1.8
          alarm = 1.6
          hunt = 5
          raptors = 0
          chick = 0
          emitAudioEvent?.({ cue: 'explosion', x: 0.75, intensity: 0.5 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const pan = Math.sin(time * 0.1)

        sky.draw(context, viewport, pan * 3)
        drawPlume(context, viewport, time, scale, erupt)
        valley.draw(context, viewport, pan * 7)
        drawLava(context, viewport, pan * 7, time, scale, erupt)
        embers.draw(context)
        drawWaterfall(context, spray, viewport, pan * 7, time, scale)

        gliders.forEach((glider) => {
          const travel = wrap(time * 0.028 * (1 + alarm * 0.12) + glider.offset, 1.3) - 0.15
          const x = (glider.side > 0 ? travel : 1 - travel) * width
          drawGlider(context, x, height * (glider.high + 0.03 * Math.sin(time * 0.5 + glider.phase)), glider.size * scale, glider.side, time + glider.phase)
        })

        drawShafts(context, viewport, time)

        // Manada: anda devagar, para e come.
        for (let index = 0; index < 3; index += 1) {
          const size = [0.7, 1, 0.5][index] * scale
          const travel = time * 0.0085 + Math.sin(time * 0.21 + index * 2) * 0.006
          const x = (wrap(travel + [0.36, 0.02, 0.62][index], 1.5) - 0.25) * width
          const feed = smoothstep(0.5 - Math.sin(time * 0.21 + index * 2) * 0.9 - alarm)
          herd(context, viewport, x, height * [0.7, 0.745, 0.68][index], size, 1, HAZE, (target) => drawLongNeck(target, (travel * width) / size / 118, feed, time + index * 1.7, alarm))
        }
        for (let index = 0; index < 5; index += 1) {
          const mist = wrap(index * 0.23 + time * 0.006, 1.4) - 0.2
          drawGlow(context, mist * width, height * (0.69 + (index % 2) * 0.03), 190 * scale, '#c9dcae', 0.2, false)
        }

        drawBelow(context, viewport, height * 0.2, () => grove.draw(context, viewport, pan * 14))
        const trip = drive / 11
        if (trip < 1) drawJeep(context, lerp(1.2, -0.25, trip) * width, height * 0.835, 0.92 * scale, time)
        drawBelow(context, viewport, height * 0.85, () => ground.draw(context, viewport, pan * 20))
        drawPuddle(context, width * 0.6, height * 0.945, scale, ripple, time)
        for (let index = 0; index < 9; index += 1) {
          const x = width * (0.03 + index * 0.118)
          const rustle = Math.sin(time * (1 + shake * 0.4) + index * 1.3) * (0.035 + shake * 0.06)
          lightFern(context, x + pan * 20, height * (0.845 + (index % 3) * 0.012) - 40 * scale, (0.42 + (index % 3) * 0.08) * scale, rustle, 1, index % 2 ? 1 : -1)
        }

        const walk = hunterStage(hunt)
        if (walk.visible) {
          hunter(context, viewport, walk.x * width, height * 0.925, 1.02 * scale, -1, SUN, (target) => {
            drawHunter(target, HUNTER, walk.phase, walk.moving, walk.open + (walk.open ? Math.sin(time * 26) * 0.03 : 0), time)
          })
        }
        const chase = raptors / 4.6
        if (chase < 1.7) {
          for (let index = 0; index < 4; index += 1) {
            const x = lerp(-0.2, 1.25, chase - index * 0.115) * width
            if (x < -170 * scale || x > width + 170 * scale) continue
            const run = (x / scale) / 118 + index * 0.37
            pack(context, viewport, x, height * (0.958 + (index % 2) * 0.022), 0.4 * scale, 1, SUN, (target) => {
              drawHunter(target, RAPTOR, run, 1.7, 0.15 + 0.15 * Math.sin(time * 4 + index), time * 2 + index)
            })
          }
        }
        dust.draw(context)
        drawNest(context, width * 0.17, height * 0.955, scale, time, chick)

        const sway = (index: number) => Math.sin(time * 0.9 + index * 2.1) * 0.05 + Math.sin(time * 21 + index) * shake * 0.022
        fern(context, width * -0.02, height * 0.8, 1.6 * scale, 0.3 + sway(0))
        fern(context, width * 1.01, height * 0.78, 1.8 * scale, -0.3 + sway(1), 1, -1)
        fern(context, width * 0.36, height * 0.99, 0.95 * scale, sway(2))
        fern(context, width * 0.8, height * 0.985, 1.05 * scale, sway(3), 1, -1)
        drawHangingLeaves(context, viewport, time, scale)
        leaves.draw(context, viewport)
        pollen.draw(context, viewport)
      },
    }
  },
}

/** Entra pela direita, ruge, bufa e sai. */
function hunterStage(age: number) {
  const enter = smoothstep(clamp(age / 4.4))
  const leave = clamp((age - 9.4) / 5.4)
  const away = leave * leave * (2 - leave)
  const x = 1.32 - enter * 0.52 - away * 1.25
  return {
    x,
    visible: x > -0.32 && x < 1.31,
    phase: -x * 5.4,
    moving: clamp(1 - Math.abs(age - 7) / 2.8 + 0.3) > 0.3 ? 1 - clamp(1.6 - Math.abs(age - 7) * 0.6) : 1,
    open: envelope(age - 4.8, 0.5, 1.9, 0.6) * Number(age > 4.8),
  }
}

function crater({ width, height }: LivingSceneViewport): Point {
  return [width * 0.735, height * 0.205]
}

/* ── Paisagem ── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -20, 0, width + 40, height, [[0, '#0e2a33'], [0.16, '#25544f'], [0.34, '#7f9c68'], [0.5, '#f0bf6c'], [0.62, '#ffdf96'], [1, '#2c5a3a']])
  const light = context.createRadialGradient(width * 0.62, height * 0.5, 0, width * 0.62, height * 0.5, width * 0.6)
  light.addColorStop(0, 'rgba(255,214,130,0.85)')
  light.addColorStop(1, 'rgba(255,220,140,0)')
  context.fillStyle = light
  context.fillRect(-20, 0, width + 40, height)
  for (let index = 0; index < 11; index += 1) {
    const x = wrap(index * 0.37 + 0.08) * width
    const y = height * (0.06 + (index % 5) * 0.06)
    context.save()
    context.translate(x, y)
    context.scale(1, 0.13)
    const radius = width * (0.16 + (index % 3) * 0.07)
    const cloud = context.createRadialGradient(0, 0, 0, 0, 0, radius)
    cloud.addColorStop(0, index % 2 ? 'rgba(236,222,168,0.32)' : 'rgba(18,52,56,0.5)')
    cloud.addColorStop(1, 'rgba(120,150,120,0)')
    context.fillStyle = cloud
    context.fillRect(-radius, -radius, radius * 2, radius * 2)
    context.restore()
  }
}

/** Morro de pedra coberto de mata, com paredões verticais. */
function paintKarst(context: Context, x: number, base: number, half: number, tall: number, stone: string, lit: string, green: string, haze: number, seed: number) {
  const outline: Point[] = [[x - half * 1.25, base]]
  for (let index = 0; index <= 12; index += 1) {
    const u = index / 6 - 1
    const noise = Math.sin(index * 2.7 + seed * 5) * 0.06
    outline.push([x + u * half * (1 + noise), base - tall * (1 - Math.abs(u) ** 3.2) * (0.94 + noise)])
  }
  outline.push([x + half * 1.25, base])
  const face = context.createLinearGradient(x - half, 0, x + half, 0)
  face.addColorStop(0, stone)
  face.addColorStop(0.62, stone)
  face.addColorStop(1, lit)
  fillSoft(context, face, outline)
  context.save()
  context.clip()
  for (let line = 0; line < 26; line += 1) {
    const px = x + ((line / 25) * 2 - 1) * half
    context.strokeStyle = line % 3 ? withAlpha('#0c2a24', 0.16) : withAlpha('#fff0c0', 0.16)
    context.lineWidth = half * (0.02 + (line % 4) * 0.012)
    context.beginPath()
    context.moveTo(px, base - tall)
    context.bezierCurveTo(px + Math.sin(line * 3) * half * 0.1, base - tall * 0.6, px - Math.sin(line) * half * 0.1, base - tall * 0.3, px + half * 0.04, base)
    context.stroke()
  }
  for (let clump = 0; clump < 46; clump += 1) {
    const u = wrap(clump * 0.618 + seed) * 2 - 1
    const top = tall * (1 - Math.abs(u) ** 3.2)
    const y = base - (clump % 3 === 0 ? top * wrap(clump * 0.37) * 0.6 : top * 0.95)
    paintBush(context, x + u * half, y, half * (0.09 + wrap(clump * 0.71) * 0.1), green, clump)
  }
  fillGradient(context, x - half * 1.3, base - tall * 0.7, half * 2.6, tall * 0.7, [[0, 'rgba(240,222,150,0)'], [1, `rgba(240,222,150,${haze})`]])
  context.restore()
}

function paintBush(context: Context, x: number, y: number, radius: number, color: string, seed: number) {
  context.fillStyle = color
  context.beginPath()
  for (let lobe = 0; lobe < 5; lobe += 1) {
    const angle = Math.PI + (lobe / 4) * Math.PI
    const px = x + Math.cos(angle) * radius * 0.7
    const py = y + Math.sin(angle) * radius * 0.42
    const size = radius * (0.5 + 0.16 * Math.sin(seed * 3 + lobe * 2))
    context.moveTo(px + size, py)
    context.arc(px, py, size, 0, TAU)
  }
  context.fill()
  context.fillStyle = 'rgba(255,238,160,0.2)'
  context.beginPath()
  context.ellipse(x + radius * 0.4, y - radius * 0.5, radius * 0.45, radius * 0.24, 0.4, 0, TAU)
  context.fill()
}

function fallPlace({ width, height }: LivingSceneViewport) {
  return { x: width * 0.29, top: height * 0.29, bottom: height * 0.655 }
}

function paintValley(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const [peakX, peakY] = crater(viewport)
  const spread = Math.max(width * 0.27, height * 0.3)
  const slope = context.createLinearGradient(peakX - spread, 0, peakX + spread, 0)
  slope.addColorStop(0, '#5a7f70')
  slope.addColorStop(0.5, '#48685e')
  slope.addColorStop(0.56, '#38534e')
  slope.addColorStop(1, '#6d8f74')
  context.fillStyle = slope
  context.beginPath()
  context.moveTo(peakX - spread, height * 0.64)
  context.bezierCurveTo(peakX - spread * 0.45, height * 0.56, peakX - spread * 0.22, height * 0.32, peakX - 32, peakY + 2)
  context.quadraticCurveTo(peakX, peakY + 14, peakX + 34, peakY + 5)
  context.bezierCurveTo(peakX + spread * 0.24, height * 0.34, peakX + spread * 0.5, height * 0.55, peakX + spread, height * 0.64)
  context.fill()
  context.save()
  context.clip()
  context.lineWidth = 3
  for (let line = 0; line < 22; line += 1) {
    const u = line / 10.5 - 1
    context.strokeStyle = line % 2 ? 'rgba(20,44,42,0.3)' : 'rgba(255,226,160,0.13)'
    context.beginPath()
    context.moveTo(peakX + u * 30, peakY)
    context.quadraticCurveTo(peakX + u * spread * 0.22, height * 0.42, peakX + u * spread * (0.86 + Math.sin(line * 4) * 0.12), height * 0.64)
    context.stroke()
  }
  context.restore()
  fillGradient(context, -40, height * 0.4, width + 80, height * 0.25, [[0, 'rgba(240,222,150,0)'], [1, 'rgba(240,222,150,0.6)']])

  paintKarst(context, width * 0.5, height * 0.65, width * 0.055, height * 0.2, '#6f9078', '#c9c890', '#5b8659', 0.55, 3)
  paintKarst(context, width * 0.94, height * 0.66, width * 0.1, height * 0.33, '#567a66', '#b9ba80', '#47754c', 0.45, 7)
  paintKarst(context, width * 0.05, height * 0.66, width * 0.12, height * 0.5, '#365c50', '#7f9468', '#2f5f40', 0.35, 1)
  const cascade = fallPlace(viewport)
  paintKarst(context, cascade.x, height * 0.67, Math.max(width * 0.13, 90), height * 0.67 - cascade.top + 34, '#41685a', '#a3ad76', '#39693f', 0.35, 5)

  // Lago do vale.
  fillGradient(context, -40, height * 0.645, width + 80, height * 0.2, [[0, '#e2dc9c'], [0.2, '#9cbc92'], [0.6, '#4d8272'], [1, '#2a5a48']])
  for (let line = 0; line < 60; line += 1) {
    const y = height * (0.652 + wrap(line * 0.618) * 0.12)
    const x = wrap(line * 0.37) * width
    context.fillStyle = line % 3 ? 'rgba(255,246,196,0.32)' : 'rgba(20,66,58,0.3)'
    context.fillRect(x, y, width * (0.03 + wrap(line * 0.71) * 0.07), 1.6)
  }
}

function paintFrond(context: Context, x: number, y: number, length: number, angle: number, droop: number, color: string) {
  const tipX = x + Math.cos(angle) * length
  const tipY = y + Math.sin(angle) * length + droop * length
  const middleX = x + Math.cos(angle) * length * 0.55
  const middleY = y + Math.sin(angle) * length * 0.75 - length * 0.06
  context.strokeStyle = color
  context.fillStyle = color
  context.lineWidth = Math.max(1, length * 0.018)
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(middleX, middleY, tipX, tipY)
  context.stroke()
  context.beginPath()
  const count = 17
  for (let leaf = 1; leaf <= count; leaf += 1) {
    const t = leaf / count
    const px = (1 - t) ** 2 * x + 2 * (1 - t) * t * middleX + t * t * tipX
    const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * middleY + t * t * tipY
    const direction = Math.atan2(2 * (1 - t) * (middleY - y) + 2 * t * (tipY - middleY), 2 * (1 - t) * (middleX - x) + 2 * t * (tipX - middleX))
    const size = length * 0.24 * Math.sin(Math.min(1, t * 1.1 + 0.1) * Math.PI * 0.86 + 0.12)
    for (const side of [-1, 1]) {
      const turn = direction + side * 0.95
      const endX = px + Math.cos(turn) * size
      const endY = py + Math.sin(turn) * size + size * 0.18
      const wide = size * 0.13
      context.moveTo(px - Math.cos(direction) * wide, py - Math.sin(direction) * wide)
      context.quadraticCurveTo((px + endX) / 2 - wide, (py + endY) / 2 - wide, endX, endY)
      context.quadraticCurveTo((px + endX) / 2 + wide, (py + endY) / 2 + wide, px + Math.cos(direction) * wide, py + Math.sin(direction) * wide)
    }
  }
  context.fill()
}

function paintFern(context: Context, x: number, y: number, scale: number, dark: string, light: string) {
  for (let index = 0; index < 11; index += 1) {
    const order = index % 2 ? index : 10 - index
    const angle = -Math.PI * (0.1 + (order / 10) * 0.8)
    paintFrond(context, x, y, (105 + (index % 3) * 18) * scale, angle, 0.2 + Math.abs(order - 5) * 0.045, index < 6 ? dark : light)
  }
}

function paintPalm(context: Context, x: number, base: number, tall: number, lean: number, trunk: string, dark: string, light: string) {
  const topX = x + lean * tall
  context.fillStyle = trunk
  context.beginPath()
  context.moveTo(x - tall * 0.035, base)
  context.quadraticCurveTo(x - tall * 0.01, base - tall * 0.5, topX - tall * 0.014, base - tall)
  context.lineTo(topX + tall * 0.014, base - tall)
  context.quadraticCurveTo(x + tall * 0.04, base - tall * 0.5, x + tall * 0.04, base)
  context.fill()
  context.strokeStyle = 'rgba(255,226,150,0.4)'
  context.lineWidth = tall * 0.009
  context.beginPath()
  context.moveTo(x + tall * 0.034, base)
  context.quadraticCurveTo(x + tall * 0.032, base - tall * 0.5, topX + tall * 0.011, base - tall)
  context.stroke()
  for (let index = 0; index < 13; index += 1) {
    const angle = -Math.PI * 1.12 + (index / 12) * Math.PI * 1.24
    paintFrond(context, topX, base - tall, tall * (0.4 + (index % 3) * 0.05), angle, 0.34, index % 2 ? dark : light)
  }
}

function paintGrove(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const scale = viewportScale(viewport)
  const count = Math.ceil((width + 120) / (34 * scale))
  for (let row = 0; row < 3; row += 1) {
    for (let index = 0; index <= count; index += 1) {
      const x = -60 + index * 34 * scale + row * 13
      const edge = Math.abs(x / width - 0.5) * 2
      const y = height * (0.79 + row * 0.022 - edge ** 3 * 0.05) + Math.sin(index * 2.3 + row) * 7 * scale
      paintBush(context, x, y, (30 + (index % 4) * 7) * scale, ['#477a4a', '#2f6440', '#1f4d34'][row], index + row)
    }
  }
  const trees: Array<[number, number, number]> = [[0.02, 330, 0.06], [0.1, 220, -0.06], [0.42, 165, 0.05], [0.87, 230, 0.07], [0.985, 350, -0.08]]
  trees.forEach(([x, tall, lean], index) => paintPalm(context, x * width, height * 0.83, tall * scale, lean, '#2a3c2a', index % 2 ? '#1d4a30' : '#174029', index % 2 ? '#5c9450' : '#4a8248'))
  fillGradient(context, -60, height * 0.81, width + 120, height * 0.19, [[0, '#4a6a3c'], [0.3, '#56603a'], [1, '#24402a']])
  // Trilha de terra.
  context.fillStyle = '#8b7a4c'
  context.beginPath()
  context.moveTo(-60, height * 0.838)
  for (let x = -60; x <= width + 60; x += 20) context.lineTo(x, height * 0.828 + Math.sin(x * 0.01) * 2)
  for (let x = width + 60; x >= -60; x -= 20) context.lineTo(x, height * 0.852 + Math.sin(x * 0.017) * 3)
  context.fill()
}

function paintGround(context: Context, { width, height }: LivingSceneViewport) {
  const edge = (x: number) => height * (0.872 + 0.008 * Math.sin(x * 0.009) + 0.005 * Math.sin(x * 0.03))
  context.beginPath()
  context.moveTo(-70, height)
  for (let x = -70; x <= width + 80; x += 10) context.lineTo(x, edge(x))
  context.lineTo(width + 80, height)
  context.closePath()
  const gradient = context.createLinearGradient(0, height * 0.86, 0, height)
  gradient.addColorStop(0, '#5d7440')
  gradient.addColorStop(0.25, '#3c5733')
  gradient.addColorStop(1, '#12261c')
  context.fillStyle = gradient
  context.fill()
  for (let tuft = 0; tuft < width / 5; tuft += 1) {
    const x = -70 + tuft * 5.6
    const y = edge(x) + wrap(tuft * 0.618) * height * 0.11
    context.strokeStyle = tuft % 3 ? 'rgba(20,48,28,0.8)' : 'rgba(190,196,102,0.55)'
    context.lineWidth = 1.6
    context.beginPath()
    for (let blade = -1; blade <= 1; blade += 1) {
      context.moveTo(x, y)
      context.quadraticCurveTo(x + blade * 2, y - 8, x + blade * 6, y - 11 - wrap(tuft * 0.3) * 8)
    }
    context.stroke()
  }
}

function drawPlume(context: Context, viewport: LivingSceneViewport, time: number, scale: number, erupt: number) {
  const [x, y] = crater(viewport)
  drawGlow(context, x, y, (120 + 40 * Math.sin(time * 1.3) + erupt * 190) * scale, '#ff7a36', 0.5 + erupt * 0.25)
  for (let index = 0; index < 15; index += 1) {
    const life = wrap(time * 0.045 + index / 15)
    const push = life ** 1.4
    drawGlow(context, x - push * 260 * scale + Math.sin(index * 4 + time * 0.3) * 12 * scale, y - life * 210 * scale * (1 + erupt * 0.25), (30 + life * 118) * scale, index % 3 ? '#3d4a48' : '#8a6a52', 0.6 * Math.sin(Math.min(1, life * 1.15 + 0.06) * Math.PI), false)
  }
}

/** Feixes de luz que atravessam a névoa, vindos de fora do quadro. */
function drawShafts(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const sourceX = width * 0.5 + height * 0.45
  const sourceY = -height * 0.6
  const reach = height * 1.45
  const light = context.createRadialGradient(sourceX, sourceY, height * 0.55, sourceX, sourceY, reach)
  light.addColorStop(0, 'rgba(255,222,140,0)')
  light.addColorStop(0.3, 'rgba(255,222,140,0.24)')
  light.addColorStop(1, 'rgba(255,222,140,0)')
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.fillStyle = light
  for (let ray = 0; ray < 7; ray += 1) {
    const angle = 1.42 + ray * 0.15 + Math.sin(time * 0.1 + ray) * 0.025
    context.globalAlpha = 0.5 + 0.4 * Math.sin(time * 0.35 + ray * 1.8)
    for (const wide of [0.022 + (ray % 3) * 0.014, 0.012 + (ray % 3) * 0.008]) {
      context.beginPath()
      context.moveTo(sourceX, sourceY)
      context.lineTo(sourceX + Math.cos(angle - wide) * reach, sourceY + Math.sin(angle - wide) * reach)
      context.lineTo(sourceX + Math.cos(angle + wide) * reach, sourceY + Math.sin(angle + wide) * reach)
      context.fill()
    }
  }
  context.restore()
}

function drawLava(context: Context, viewport: LivingSceneViewport, offset: number, time: number, scale: number, erupt: number) {
  const { height } = viewport
  const [peakX, y] = crater(viewport)
  const x = peakX + offset
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  const heat = 0.65 + 0.15 * Math.sin(time * 1.7) + Math.min(0.3, erupt * 0.3)
  ;[-0.55, 0.12, 0.7].forEach((side, index) => {
    const reach = height * (0.13 + index * 0.05 + Math.min(0.1, erupt * 0.08))
    for (const [wide, color] of [[9, 'rgba(255,80,20,0.4)'], [3.4, 'rgba(255,200,90,0.9)']] as const) {
      context.strokeStyle = color
      context.globalAlpha = heat
      context.lineWidth = wide * scale
      context.beginPath()
      context.moveTo(x + side * 22, y + 8)
      context.bezierCurveTo(x + side * 50 * scale, y + reach * 0.4, x + side * 60 * scale + 14 * scale, y + reach * 0.6, x + side * 118 * scale, y + reach)
      context.stroke()
    }
  })
  context.restore()
  drawGlow(context, x, y + 8, 56 * scale, '#ffc25a', 0.8)
}

function drawWaterfall(context: Context, spray: ReturnType<typeof createSprite>, viewport: LivingSceneViewport, offset: number, time: number, scale: number) {
  const { x: place, top, bottom } = fallPlace(viewport)
  const x = place + offset
  const half = 26 * scale
  const water = context.createLinearGradient(x - half, 0, x + half * 1.3, 0)
  water.addColorStop(0, '#5f9488')
  water.addColorStop(0.5, '#a3c9b8')
  water.addColorStop(1, '#dbe2b8')
  context.fillStyle = water
  context.beginPath()
  context.moveTo(x - half * 0.6, top)
  context.quadraticCurveTo(x, top - 6 * scale, x + half * 0.6, top)
  context.quadraticCurveTo(x + half * 0.9, top + 60 * scale, x + half * 1.35, bottom)
  context.lineTo(x - half * 1.35, bottom)
  context.quadraticCurveTo(x - half * 0.9, top + 60 * scale, x - half * 0.6, top)
  context.fill()
  for (let index = 0; index < 34; index += 1) {
    const life = wrap(time * (0.34 + (index % 4) * 0.05) + index * 0.29)
    const side = Math.sin(index * 5.7)
    const y = lerp(top + 14 * scale, bottom - 26 * scale, life ** 1.25)
    spray(context, x + side * half * (0.55 + life * 0.65), y, scale * (0.42 + life * 0.45), 0, 0.75 * Math.sin(Math.min(1, life + 0.1) * Math.PI * 0.95))
  }
  for (let index = 0; index < 12; index += 1) {
    const life = wrap(time * 0.16 + index / 12)
    drawGlow(context, x + Math.sin(index * 3.7) * half * (1.5 + life * 2.6), bottom - life * 62 * scale, (26 + life * 56) * scale, '#eef6dc', 0.5 * Math.sin(life * Math.PI), false)
  }
}

/* ── Bichos ── */

/** Pé no ciclo do passo: apoia e recua, depois levanta e avança. */
function footfall(phase: number, stride: number, lift: number, planted = 0.62): Point {
  const place = wrap(phase)
  if (place < planted) return [lerp(stride, -stride, place / planted), 0]
  const swing = (place - planted) / (1 - planted)
  return [lerp(-stride, stride, smoothstep(swing)), -Math.sin(swing * Math.PI) * lift]
}

function drawLongNeck(context: Context, phase: number, feed: number, time: number, alarm: number) {
  const back = '#3f5f55'
  const body = '#76906a'
  const leg = (hipX: number, hipY: number, offset: number, color: string, front: boolean) => {
    const [footX, footY] = footfall(phase + offset, 27, 17)
    const [kneeX, kneeY] = joint(hipX, hipY, hipX + footX, footY - 10, 70, 64, front ? 1 : -1)
    taper(context, color, hipX, hipY, 32, kneeX, kneeY, 19)
    taper(context, color, kneeX, kneeY, 19, hipX + footX, footY - 14, 15)
    taper(context, color, hipX + footX - 5, footY - 9, 9, hipX + footX + 11, footY - 8, 8)
  }
  leg(-58, -118, 0.5, '#46604f', false)
  leg(66, -124, 0.75, '#46604f', true)

  const chew = Math.sin(time * 5) * feed * 3
  const headX = lerp(196, 246, feed) + Math.sin(time * 0.7) * 6
  const headY = lerp(-392, -212, feed) + chew - alarm * 14
  const spine: Point[] = [
    [-286, -96 + Math.sin(time * 1.1 + 1.2) * 22], [-240, -106 + Math.sin(time * 1.1 + 0.6) * 14], [-180, -120 + Math.sin(time * 1.1) * 7],
    [-120, -138], [-66, -148], [-10, -150], [46, -158], [84, -178],
  ]
  for (let index = 1; index <= 8; index += 1) {
    const t = index / 8
    const inverse = 1 - t
    spine.push([
      inverse ** 3 * 84 + 3 * inverse * inverse * t * 122 + 3 * inverse * t * t * (headX - lerp(48, 34, feed)) + t ** 3 * headX,
      inverse ** 3 * -178 + 3 * inverse * inverse * t * -214 + 3 * inverse * t * t * (headY + lerp(58, -44, feed)) + t ** 3 * headY,
    ])
  }
  const radii = [2, 7, 15, 27, 46, 57, 50, 36, 27, 22, 18.5, 16, 14.5, 13.5, 12.5, 12]
  tubePath(context, spine, (index) => radii[index])
  context.fillStyle = body
  context.fill()
  context.save()
  context.clip()
  tubePath(context, spine, (index) => radii[index], 0.72, 0.5)
  context.fillStyle = back
  context.fill()
  tubePath(context, spine, (index) => radii[index], -0.85, 0.34)
  context.fillStyle = '#bcc394'
  context.fill()
  context.fillStyle = 'rgba(52,80,64,0.55)'
  for (let band = 0; band < 15; band += 1) {
    const [x, y] = spine[1 + Math.floor((band / 15) * 13)]
    context.beginPath()
    context.ellipse(x + (band % 3) * 9, y - radii[1 + Math.floor((band / 15) * 13)] * 0.55, 5.5, 13, 0.5, 0, TAU)
    context.fill()
  }
  context.restore()

  leg(-74, -122, 0, body, false)
  leg(48, -126, 0.25, body, true)

  context.save()
  context.translate(headX, headY)
  context.rotate(lerp(0.12, 0.62, feed))
  fillSoft(context, body, [[-14, -10], [2, -17], [16, -13], [34, -5], [44, 2], [40, 9], [18, 11], [-6, 12], [-16, 6]])
  fillSoft(context, '#5c7560', [[2, 10], [20, 11], [38, 9 + chew], [36, 15 + chew], [14, 17 + chew * 0.6], [0, 15]])
  fillSoft(context, back, [[-12, -9], [0, -20], [12, -16], [20, -11], [4, -10]])
  context.fillStyle = '#12201a'
  context.beginPath()
  context.arc(13, -5, 2.8, 0, TAU)
  context.arc(37, -1, 1.5, 0, TAU)
  context.fill()
  if (feed > 0.7) {
    fillSoft(context, '#6ea348', [[34, 6], [52, -2], [62, 6], [48, 12]])
    fillSoft(context, '#4f8a3a', [[34, 9], [50, 14], [56, 24], [42, 20]])
  }
  context.restore()
}

/** Terópode de duas pernas; serve ao caçador grande e à matilha emplumada. */
function drawHunter(context: Context, hide: Hide, phase: number, energy: number, open: number, time: number) {
  const slim = hide.slim
  const bob = -Math.abs(Math.sin(phase * TAU)) * 9 * energy
  const rear = open * (hide.feather ? 0 : 1)
  const leg = (offset: number, near: boolean) => {
    const color = near ? hide.body : hide.far
    const hipX = -42 + (near ? -4 : 12)
    const hipY = -196 + bob
    const [step, lift] = footfall(phase + offset, 62 * Math.max(0.35, energy), 46 * Math.max(0.2, energy), hide.feather ? 0.42 : 0.6)
    const footX = hipX + 26 + step
    const footY = lift
    const curl = clamp(-lift / 46)
    const ankleX = footX - 30 - curl * 16
    const ankleY = footY - 52 + curl * 6
    const [kneeX, kneeY] = joint(hipX, hipY, ankleX, ankleY, 92, 92, -1)
    taper(context, color, hipX, hipY + 6, 47 * lerp(0.72, 1, slim), kneeX, kneeY, 25 * slim)
    taper(context, color, kneeX, kneeY, 25 * slim, ankleX, ankleY, 12 * lerp(0.7, 1, slim))
    taper(context, color, ankleX, ankleY, 12 * lerp(0.7, 1, slim), footX, footY - 10, 10)
    for (const toe of [0, 1, 2]) {
      const droop = curl * 16
      taper(context, color, footX, footY - 9, 9, footX + 17 + toe * 12, footY - 6 + droop - (toe === 0 ? 4 : 0), 5.5)
      fillPolygon(context, '#171a16', [[footX + 18 + toe * 12, footY - 10 + droop], [footX + 34 + toe * 12, footY + droop], [footX + 18 + toe * 12, footY + droop]])
    }
    if (hide.feather) {
      context.strokeStyle = '#171a16'
      context.lineWidth = 6
      context.beginPath()
      context.arc(footX + 12, footY - 24, 12, -0.4, 1.3)
      context.stroke()
    }
  }
  const arm = (near: boolean) => {
    const x = 88 + (near ? 0 : 12)
    const y = -206 + bob - rear * 16
    const wave = Math.sin(time * 3 + (near ? 0 : 1)) * 5 + rear * 12
    const reach = hide.feather ? 1.5 : 1
    const color = near ? hide.body : hide.far
    if (hide.feather) {
      fillSoft(context, near ? hide.quill : '#a85a2a', [[x, y], [x - 26, y + 34], [x - 38, y + 62], [x - 8, y + 58], [x + 22, y + 44]])
      context.strokeStyle = hide.mark
      context.lineWidth = 3
      context.beginPath()
      for (let plume = 0; plume < 4; plume += 1) {
        context.moveTo(x - 4 + plume * 5, y + 22)
        context.lineTo(x - 32 + plume * 13, y + 60 - plume * 3)
      }
      context.stroke()
    }
    taper(context, color, x, y, 13, x + 14 * reach, y + 26, 8)
    taper(context, color, x + 14 * reach, y + 26, 8, x + 38 * reach, y + 20 - wave, 5)
    for (const claw of [-1, 1]) taper(context, '#1d211b', x + 38 * reach, y + 20 - wave, 3.4, x + 50 * reach, y + 26 - wave + claw * 6, 1)
  }

  leg(0.5, false)
  arm(false)
  const swing = (amount: number) => Math.sin(phase * TAU + amount) * 13 * energy + Math.sin(time * 1.2 + amount) * 5
  const neckX = 142 - rear * 14
  const neckY = -292 + bob - rear * 32 + (hide.feather ? 26 : 0)
  const spine: Point[] = [
    [-352, -238 + swing(1.6) * 2], [-296, -234 + swing(1.1) * 1.5], [-230, -226 + swing(0.6)], [-160, -218 + swing(0.2) * 0.5], [-98, -212 + bob],
    [-40, -210 + bob], [22, -214 + bob], [78, -230 + bob - rear * 10], [116, -258 + bob - rear * 20], [neckX, neckY],
  ]
  const radii = [3, 9, 17, 29, 44, 58, 60, 52, 41, 36].map((value, index) => value * (index > 3 ? slim : lerp(0.7, 1, slim)))
  // Espinhos do dorso.
  for (let index = 2; index < spine.length; index += 1) {
    for (const half of [0, 0.5]) {
      const next = spine[Math.min(spine.length - 1, index + 1)]
      const x = lerp(spine[index][0], next[0], half)
      const y = lerp(spine[index][1], next[1], half) - radii[index] * 0.9
      const tall = (12 + index * 3.4) * (1 + rear * 0.5) * lerp(0.7, 1, slim)
      fillPolygon(context, hide.quill, [[x - 9, y + 5], [x - 17, y - tall], [x + 9, y + 5]])
    }
  }
  tubePath(context, spine, (index) => radii[index])
  context.fillStyle = hide.body
  context.fill()
  context.save()
  context.clip()
  tubePath(context, spine, (index) => radii[index], 0.78, 0.5)
  context.fillStyle = hide.back
  context.fill()
  tubePath(context, spine, (index) => radii[index], -0.86, 0.36)
  context.fillStyle = hide.belly
  context.fill()
  context.strokeStyle = hide.mark
  context.lineCap = 'round'
  for (let stripe = 0; stripe < 17; stripe += 1) {
    const place = 1 + (stripe / 17) * 7.6
    const index = Math.floor(place)
    const x = lerp(spine[index][0], spine[index + 1][0], place - index)
    const y = lerp(spine[index][1], spine[index + 1][1], place - index)
    context.lineWidth = 4 + (stripe % 3) * 2.5
    context.beginPath()
    context.moveTo(x + 6, y - radii[index] * 1.1)
    context.quadraticCurveTo(x - 9, y - radii[index] * 0.4, x + 3, y + radii[index] * (0.05 + (stripe % 2) * 0.22))
    context.stroke()
  }
  context.restore()
  leg(0, true)
  arm(true)

  context.save()
  context.translate(neckX + 4, neckY - 8)
  context.scale(hide.head, hide.head)
  context.rotate(-0.36 * rear + 0.06 + Math.sin(phase * TAU * 2) * 0.03 * energy)
  const gape = 0.06 + open * 0.62
  context.save()
  context.translate(-6, 12)
  context.rotate(gape)
  fillSoft(context, hide.body, [[-20, -4], [24, 4], [76, 1], [114, -4], [120, 6], [104, 20], [54, 27], [6, 28], [-22, 20]])
  fillSoft(context, '#8c2f35', [[6, 3], [60, 1], [96, -3], [80, 9], [26, 11]])
  context.fillStyle = '#fff3d4'
  context.beginPath()
  for (let tooth = 0; tooth < 9; tooth += 1) {
    const x = 24 + tooth * 10.4
    context.moveTo(x - 4, 3)
    context.lineTo(x, -11 - (tooth % 2) * 3)
    context.lineTo(x + 4, 3)
  }
  context.fill()
  context.restore()
  context.fillStyle = '#5a1c24'
  if (open > 0.1) fillPolygon(context, '#5a1c24', [[-4, 4], [84, 8], [30, 22 + open * 22], [-2, 22]])
  context.fillStyle = '#fff3d4'
  context.beginPath()
  for (let tooth = 0; tooth < 11; tooth += 1) {
    const x = 18 + tooth * 10
    context.moveTo(x - 4.5, 7)
    context.lineTo(x + 1, 22 + (tooth % 3) * 4)
    context.lineTo(x + 5, 7)
  }
  context.fill()
  fillSoft(context, hide.body, [[-38, 22], [-42, -18], [-20, -42], [10, -48], [34, -38], [70, -33], [106, -28], [128, -12], [128, 6], [112, 13], [64, 11], [20, 14], [-8, 26]])
  fillSoft(context, hide.back, [[-40, -14], [-20, -42], [10, -48], [34, -39], [72, -34], [108, -28], [96, -20], [52, -20], [16, -22], [-16, -12]])
  fillSoft(context, hide.quill, [[-6, -40], [6, -66], [18, -52], [30, -34], [12, -34]])
  fillSoft(context, hide.quill, [[72, -30], [80, -46], [90, -40], [98, -26]])
  context.strokeStyle = 'rgba(16,22,16,0.4)'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-14, 10)
  context.quadraticCurveTo(10, -6, 48, -8)
  context.moveTo(60, -14)
  context.quadraticCurveTo(84, -16, 104, -10)
  context.stroke()
  context.fillStyle = '#10150f'
  context.beginPath()
  context.ellipse(24, -25, 11, 8, 0.15, 0, TAU)
  context.ellipse(113, -13, 4, 2.6, 0.5, 0, TAU)
  context.fill()
  context.fillStyle = '#ffc233'
  context.beginPath()
  context.arc(25, -24, 5.8, 0, TAU)
  context.fill()
  context.fillStyle = '#10150f'
  context.fillRect(24, -29, 2.4, 10)
  context.restore()
}

/** Pterossauro planando: asa em membrana, bico longo e crista em leque. */
function drawGlider(context: Context, x: number, y: number, scale: number, facing: number, time: number) {
  const flapping = smoothstep(Math.sin(time * 0.6) * 3 - 0.8)
  const lift = 0.16 + Math.sin(time * 5) * 0.42 * flapping + Math.sin(time * 0.8) * 0.06
  context.save()
  context.translate(x, y)
  context.scale(facing * scale, scale)
  context.rotate(Math.sin(time * 0.6) * 0.1)
  // A asa de perto desce até o espectador e a de longe sobe ao fundo.
  const wing = (near: number, color: string, vein: string) => {
    const wristX = near > 0 ? 20 : 34
    const wristY = near > 0 ? 34 - lift * 78 : -30 - lift * 34
    const tipX = near > 0 ? -84 : -34
    const tipY = near > 0 ? 88 - lift * 190 : -92 - lift * 96
    context.fillStyle = color
    context.beginPath()
    context.moveTo(20, -5)
    context.quadraticCurveTo(30, wristY * 0.5, wristX, wristY)
    context.quadraticCurveTo(wristX - 16, (wristY + tipY) / 2 + near * 14, tipX, tipY)
    context.quadraticCurveTo(-26, (wristY + tipY) * 0.42, -40, near > 0 ? 10 : -2)
    context.closePath()
    context.fill()
    context.strokeStyle = vein
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(18, -4)
    context.lineTo(wristX, wristY)
    context.lineTo(tipX, tipY)
    context.moveTo(wristX, wristY)
    context.lineTo(-34, (wristY + tipY) * 0.34)
    context.moveTo(wristX, wristY)
    context.lineTo(-38, near > 0 ? 12 : -4)
    context.stroke()
  }
  wing(-1, '#3c5a4c', 'rgba(20,40,36,0.5)')
  fillSoft(context, '#4a4a34', [[-34, 6], [-14, -4], [16, -8], [30, -14], [34, -8], [18, 4], [-10, 9]])
  fillSoft(context, '#c8703a', [[26, -14], [8, -34], [16, -34], [36, -20]])
  fillSoft(context, '#a89a5c', [[26, -16], [40, -20], [84, -9], [42, -8], [28, -8]])
  wing(1, '#86854c', 'rgba(255,236,170,0.55)')
  context.fillStyle = '#10150f'
  context.fillRect(36, -16, 3, 3)
  context.restore()
}

/* ── Primeiro plano ── */

function drawJeep(context: Context, x: number, y: number, scale: number, time: number) {
  const bounce = Math.sin(time * 9) * 1.6 + Math.sin(time * 5.3) * 2.2
  context.save()
  context.translate(x, y)
  context.scale(-scale, scale)
  for (let index = 0; index < 8; index += 1) {
    const life = wrap(time * 1.1 + index / 8)
    drawGlow(context, -72 - life * 110, -8 - life * 26, 14 + life * 34, '#c9b684', 0.5 * (1 - life), false)
  }
  context.fillStyle = 'rgba(10,24,14,0.4)'
  context.beginPath()
  context.ellipse(0, 1, 96, 7, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(0, bounce)
  context.rotate(Math.sin(time * 6.1) * 0.014)
  const rider = (px: number, shirt: string, hat: string) => {
    fillSoft(context, shirt, [[px - 11, -40], [px - 10, -62], [px + 2, -66], [px + 12, -58], [px + 12, -40]])
    taper(context, shirt, px + 4, -58, 5, px + 22, -48, 4)
    context.fillStyle = '#c98f62'
    context.beginPath()
    context.arc(px + 3, -76, 9, 0, TAU)
    context.fill()
    fillSoft(context, hat, [[px - 14, -79], [px - 6, -84], [px - 4, -93], [px + 9, -93], [px + 11, -84], [px + 19, -80], [px + 3, -77]])
  }
  rider(-30, '#d8c89a', '#7a4f2c')
  rider(12, '#b8452e', '#e2cf9a')
  const paint = context.createLinearGradient(0, -50, 0, -10)
  paint.addColorStop(0, '#e8b13c')
  paint.addColorStop(0.5, '#c2852a')
  paint.addColorStop(1, '#5e3a18')
  fillPolygon(context, paint, [[-82, -46], [34, -46], [42, -42], [88, -36], [94, -14], [70, -12], [-84, -12], [-88, -28]])
  context.fillStyle = '#2a4a38'
  context.fillRect(-86, -30, 178, 6)
  context.strokeStyle = '#232a24'
  context.lineWidth = 4
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(-60, -46)
  context.lineTo(-54, -104)
  context.lineTo(24, -104)
  context.lineTo(44, -44)
  context.moveTo(-14, -104)
  context.lineTo(-12, -46)
  context.stroke()
  fillPolygon(context, 'rgba(220,244,230,0.28)', [[26, -100], [44, -44], [36, -44], [20, -100]])
  context.fillStyle = '#59462c'
  context.fillRect(-82, -64, 30, 20)
  context.fillRect(-56, -118, 60, 12)
  context.fillStyle = '#8a7a4a'
  context.fillRect(-50, -126, 38, 9)
  context.fillStyle = '#fff2c0'
  context.fillRect(88, -32, 6, 11)
  context.restore()
  for (const wheel of [-52, 58]) {
    context.fillStyle = '#191d1a'
    context.beginPath()
    context.arc(wheel, -15, 21, 0, TAU)
    context.fill()
    context.fillStyle = '#b8b092'
    context.beginPath()
    context.arc(wheel, -15, 9, 0, TAU)
    context.fill()
    context.strokeStyle = '#3a3e36'
    context.lineWidth = 3
    context.beginPath()
    for (let spoke = 0; spoke < 3; spoke += 1) {
      const angle = time * 8 + (spoke / 3) * Math.PI
      context.moveTo(wheel - Math.cos(angle) * 17, -15 - Math.sin(angle) * 17)
      context.lineTo(wheel + Math.cos(angle) * 17, -15 + Math.sin(angle) * 17)
    }
    context.stroke()
  }
  const beam = context.createLinearGradient(94, 0, 300, 0)
  beam.addColorStop(0, 'rgba(255,240,180,0.5)')
  beam.addColorStop(1, 'rgba(255,240,180,0)')
  fillPolygon(context, beam, [[94, -30], [300, -64], [300, 14], [94, -20]])
  drawGlow(context, 94, -26, 30, '#fff0b4', 0.9)
  context.restore()
}

function drawPuddle(context: Context, x: number, y: number, scale: number, ripple: number, time: number) {
  const wide = 150 * scale
  const water = context.createLinearGradient(0, y - 18 * scale, 0, y + 18 * scale)
  water.addColorStop(0, '#f2e2a0')
  water.addColorStop(0.5, '#7fa489')
  water.addColorStop(1, '#27503f')
  fillSoft(context, '#1c3322', [[x - wide * 1.12, y], [x - wide * 0.6, y - 20 * scale], [x + wide * 0.3, y - 23 * scale], [x + wide * 1.12, y - 3 * scale], [x + wide * 0.6, y + 21 * scale], [x - wide * 0.5, y + 22 * scale]])
  fillSoft(context, water, [[x - wide, y], [x - wide * 0.55, y - 16 * scale], [x + wide * 0.3, y - 19 * scale], [x + wide, y - 2 * scale], [x + wide * 0.55, y + 17 * scale], [x - wide * 0.5, y + 18 * scale]])
  context.save()
  context.clip()
  for (let ring = 0; ring < 4; ring += 1) {
    const age = ripple - ring * 0.2
    if (age < 0 || age > 1.8) continue
    context.strokeStyle = `rgba(255,252,220,${0.85 * (1 - age / 1.8)})`
    context.lineWidth = 2.4 * scale
    context.beginPath()
    context.ellipse(x, y, age * 100 * scale, age * 14 * scale, 0, 0, TAU)
    context.stroke()
  }
  for (let glint = 0; glint < 5; glint += 1) {
    context.fillStyle = `rgba(255,250,210,${0.25 + 0.25 * Math.sin(time * 1.3 + glint * 2)})`
    context.fillRect(x - wide * 0.7 + glint * wide * 0.3, y - 7 * scale + ((glint * 7) % 13) * scale, 34 * scale, 1.8 * scale)
  }
  context.restore()
}

/** Ninho: um ovo treme, racha e o filhote espia de casca na cabeça. */
function drawNest(context: Context, x: number, y: number, scale: number, time: number, chick: number) {
  const cycle = wrap(time + 9.5, 17)
  const playing = chick < 4
  const hatch = playing ? envelope(chick, 0.35, 2.8, 0.7) : cycle > 7 ? envelope(cycle - 7, 0.6, 6, 0.9) : 0
  const wobble = playing ? 0 : cycle < 7 ? Math.sin(cycle * 13) * 0.11 * smoothstep((cycle - 3.4) / 3) : 0
  context.save()
  context.translate(x, y)
  context.scale(scale * 1.15, scale * 1.15)
  fillSoft(context, '#2b2414', [[-112, 6], [-86, -24], [0, -30], [86, -24], [112, 6], [60, 28], [-60, 28]])
  const egg = (ex: number, ey: number, size: number, tilt: number, open: number) => {
    context.save()
    context.translate(ex, ey)
    context.rotate(tilt)
    const shell = context.createRadialGradient(size * 0.25, -size * 0.6, 2, 0, -size * 0.2, size * 1.2)
    shell.addColorStop(0, '#fff8dc')
    shell.addColorStop(0.55, '#d8cf9e')
    shell.addColorStop(1, '#75805a')
    if (open <= 0) {
      context.fillStyle = shell
      context.beginPath()
      context.ellipse(0, -size * 0.5, size * 0.62, size * 0.82, 0, 0, TAU)
      context.fill()
      context.fillStyle = 'rgba(96,110,70,0.55)'
      for (let spot = 0; spot < 7; spot += 1) {
        context.beginPath()
        context.ellipse(Math.sin(spot * 2.4) * size * 0.38, -size * 0.5 + Math.cos(spot * 3.1) * size * 0.52, size * 0.075, size * 0.06, spot, 0, TAU)
        context.fill()
      }
      context.restore()
      return
    }
    const nod = Math.sin(time * 2.6) * 0.16 + (playing ? Math.sin(clamp((chick - 0.8) / 1.6) * TAU) * 0.42 : 0)
    const headY = -size * (0.55 + open * 0.95)
    taper(context, '#7fb35a', 0, -size * 0.2, size * 0.3, nod * size * 0.3, headY + size * 0.2, size * 0.2)
    context.save()
    context.translate(nod * size * 0.4, headY)
    context.rotate(nod)
    fillSoft(context, '#8fc464', [[-size * 0.36, 0], [-size * 0.26, -size * 0.36], [size * 0.1, -size * 0.42], [size * 0.42, -size * 0.12], [size * 0.62, size * 0.06], [size * 0.48, size * 0.24], [0, size * 0.28], [-size * 0.3, size * 0.22]])
    context.strokeStyle = '#3f6a34'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(size * 0.56, size * 0.1)
    context.quadraticCurveTo(size * 0.3, size * 0.2, size * 0.14, size * 0.08)
    context.stroke()
    const blink = wrap(time * 0.37) > 0.95 ? 0.15 : 1
    context.fillStyle = '#fffbe8'
    context.beginPath()
    context.ellipse(size * 0.1, -size * 0.1, size * 0.16, size * 0.18 * blink, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#182014'
    context.beginPath()
    context.ellipse(size * 0.14, -size * 0.09, size * 0.09, size * 0.12 * blink, 0, 0, TAU)
    context.fill()
    fillPolygon(context, '#f4ecc4', [[-size * 0.42, -size * 0.2], [-size * 0.34, -size * 0.52], [-size * 0.04, -size * 0.68], [size * 0.26, -size * 0.48], [size * 0.3, -size * 0.28], [size * 0.14, -size * 0.34], [size * 0.02, -size * 0.24], [-size * 0.12, -size * 0.34], [-size * 0.26, -size * 0.2]])
    context.restore()
    fillPolygon(context, shell, [
      [-size * 0.6, -size * 0.56], [-size * 0.4, -size * 0.38], [-size * 0.22, -size * 0.6], [0, -size * 0.36], [size * 0.2, -size * 0.6], [size * 0.4, -size * 0.4], [size * 0.6, -size * 0.58],
      [size * 0.56, -size * 0.08], [size * 0.3, size * 0.24], [-size * 0.3, size * 0.24], [-size * 0.56, -size * 0.08],
    ])
    context.restore()
  }
  egg(-50, -2, 40, -0.2, 0)
  egg(50, 0, 38, 0.24 - wobble * 0.4, 0)
  egg(0, 4, 50, wobble, hatch)
  for (let twig = 0; twig < 34; twig += 1) {
    const angle = (twig / 33) * Math.PI
    const px = -Math.cos(angle) * 100
    const py = 4 + Math.sin(angle) * 17
    context.strokeStyle = ['#8a6c38', '#54401f', '#b8944e', '#3c2e18'][twig % 4]
    context.lineWidth = 4
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(px - 21, py + Math.sin(twig * 2.1) * 8)
    context.lineTo(px + 21, py - Math.sin(twig * 1.7) * 9)
    context.stroke()
  }
  context.restore()
}

function drawHangingLeaves(context: Context, { width }: LivingSceneViewport, time: number, scale: number) {
  const vines: Array<[number, number]> = [[0.015, 200], [0.05, 130], [0.095, 86], [0.9, 96], [0.95, 160], [0.985, 230]]
  vines.forEach(([place, length], index) => {
    const x = place * width
    const long = length * scale
    const sway = Math.sin(time * 0.7 + index * 1.4) * 12 * scale
    context.strokeStyle = '#0c2618'
    context.lineWidth = 4 * scale
    context.beginPath()
    context.moveTo(x, -6)
    context.quadraticCurveTo(x + sway * 0.2, long * 0.6, x + sway, long)
    context.stroke()
    for (let leaf = 1; leaf <= 8; leaf += 1) {
      const t = leaf / 8
      const side = leaf % 2 ? 1 : -1
      context.fillStyle = leaf % 3 ? '#123a24' : '#2a6238'
      context.beginPath()
      context.ellipse(x + sway * t * t + side * 11 * scale, long * t, 15 * scale, 6.5 * scale, side * 0.7 + sway * 0.01, 0, TAU)
      context.fill()
    }
  })
}
