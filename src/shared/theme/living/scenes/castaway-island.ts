import { POSES, blendPose, createFalling, createSprite, drawFigure, drawGlow, drawWaterGlints, mapArt, runPose, shade, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Task = 'fish' | 'signal' | 'warm'

const HORIZON = 0.396
const SUN = [0.818, 0.282] as const
const FIRE = [0.278, 0.602] as const
/** Praia em pixels da pintura: x, limite da água recuada, limite da água cheia. */
const SHORE = [[440, 508, 520], [520, 516, 556], [660, 530, 618], [820, 536, 668], [980, 532, 640], [1080, 522, 572], [1210, 502, 522], [1380, 486, 490]] as const
/** Onde o náufrago faz cada coisa: u, v dos pés e segundos. */
const TASKS: Record<Task, { u: number; v: number; seconds: number }> = {
  fish: { u: 0.455, v: 0.72, seconds: 10 },
  signal: { u: 0.585, v: 0.85, seconds: 6 },
  warm: { u: 0.37, v: 0.77, seconds: 7 },
}
const ROUTE: readonly Task[] = ['fish', 'signal', 'warm']

/** Ilha deserta: ondas na areia, fogueira, náufrago ocupado, aves, caranguejos e um temporal que passa. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sparks = Array.from({ length: 46 }, () => ({ phase: random(), speed: 0.3 + random() * 0.4, drift: random() - 0.5, size: 1.2 + random() * 2.4 }))
    const gulls = Array.from({ length: 8 }, (_, index) => ({
      x: random(),
      y: [0.13, 0.24, 0.19, 0.31, 0.27, 0.1, 0.35, 0.5][index],
      size: index === 7 ? 92 : index === 1 ? 58 : 18 + random() * 22,
      speed: (index === 7 ? 0.075 : 0.018 + random() * 0.02) * (index % 3 ? -1 : 1),
      phase: random() * TAU,
    }))
    const crabs = [0.17, 0.52, 0.83].map((x, index) => ({ x, home: x, target: x, wait: index * 1.3 + 0.5, walk: 0, y: [0.915, 0.945, 0.9][index], size: [62, 76, 56][index] }))
    const drops = Array.from({ length: 90 }, () => ({ x: random(), phase: random(), speed: 1.2 + random() * 0.7 }))
    const leaves = createFalling({
      random,
      count: 20,
      speed: [0.05, 0.1],
      size: [0.7, 1.6],
      wind: 0.09,
      flip: true,
      draw(context, index) {
        context.fillStyle = ['#c98a35', '#8a8f3c', '#e0b050'][index % 3]
        context.beginPath()
        context.moveTo(-9, 0)
        context.quadraticCurveTo(0, -6, 9, 0)
        context.quadraticCurveTo(0, 6, -9, 0)
        context.fill()
      },
    })
    const ray = createSprite(100, 400, (context) => {
      for (let index = 0; index < 10; index += 1) {
        const spread = 1 - index / 10
        const gradient = context.createLinearGradient(0, -200, 0, 200)
        gradient.addColorStop(0, 'rgba(255,214,138,0.12)')
        gradient.addColorStop(1, 'rgba(255,196,110,0)')
        context.fillStyle = gradient
        context.beginPath()
        context.moveTo(-8 * spread, -200)
        context.lineTo(8 * spread, -200)
        context.lineTo(50 * spread, 200)
        context.lineTo(-50 * spread, 200)
        context.fill()
      }
    }, 1)
    const cloud = createSprite(640, 260, (context) => {
      for (let index = 0; index < 44; index += 1) {
        const along = random() * 2 - 1
        const x = along * 245
        const y = -36 + (random() - 0.5) * 95 * (1 - Math.abs(along) * 0.6)
        const radius = (40 + random() * 42) * (1 - Math.abs(along) * 0.35)
        const tone = y < -40 ? '#7d7770' : '#3c3d42'
        const gradient = context.createRadialGradient(x, y - radius * 0.2, 0, x, y, radius)
        gradient.addColorStop(0, withAlpha(tone, 0.5))
        gradient.addColorStop(1, withAlpha(tone, 0))
        context.fillStyle = gradient
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      }
    }, 1)

    let time = 0
    let energy = 0
    let party = 0
    let sinceWrong = 99
    let sinceCorrect = 99
    let gust = 0
    let order = 0
    let clock = 3
    let nextFire = 9
    let thundered = false
    const hero: { task: Task; u: number; v: number; facing: number; moving: number; stride: number } = { task: 'fish', u: TASKS.fish.u, v: TASKS.fish.v, facing: 1, moving: 0, stride: 0 }

    const steerHero = (delta: number) => {
      const task = TASKS[ROUTE[order]]
      const gapU = task.u - hero.u
      const gapV = task.v - hero.v
      const distance = Math.hypot(gapU, gapV)
      const running = distance > 0.004 && party < 0.3 && sinceWrong > 2.6
      hero.moving = lerp(hero.moving, running ? 1 : 0, 1 - Math.exp(-9 * delta))
      if (running) {
        const step = Math.min(distance, delta * 0.085)
        hero.u += (gapU / distance) * step
        hero.v += (gapV / distance) * step
        hero.stride += delta * 9.5
        if (Math.abs(gapU) > 0.004) hero.facing = Math.sign(gapU)
        // A pose antiga só sai de cena quando a corrida já a cobriu.
        if (hero.moving > 0.9) {
          hero.task = ROUTE[order]
          clock = 0
        }
        return
      }
      if (distance > 0.004) return
      hero.facing = ROUTE[order] === 'warm' ? -1 : 1
      clock += delta
      if (clock > task.seconds) order = (order + 1) % ROUTE.length
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        sinceWrong += delta
        sinceCorrect += delta
        energy *= Math.exp(-0.32 * delta)
        party += (energy - party) * (1 - Math.exp(-7 * delta))
        gust *= Math.exp(-0.9 * delta)
        nextFire -= delta
        if (nextFire <= 0) {
          nextFire = 13 + random() * 9
          gust = Math.max(gust, 0.7)
          emitAudioEvent?.({ cue: 'fire-gust', x: FIRE[0], intensity: 0.5 })
        }
        const storm = stormProgress(time)
        if (storm > 0.5 && storm < 0.6 && !thundered) {
          thundered = true
          emitAudioEvent?.({ cue: 'thunder', x: 0.5, intensity: 0.3 })
        }
        if (storm > 1) thundered = false
        steerHero(delta)
        gulls.forEach((gull) => {
          gull.x = wrap(gull.x + gull.speed * delta * (1 + party))
        })
        crabs.forEach((crab) => {
          crab.wait -= delta
          if (crab.wait > 0) return
          const gap = crab.target - crab.x
          if (Math.abs(gap) < 0.003) {
            crab.wait = 1 + random() * 2.6
            crab.target = crab.home + (random() - 0.5) * 0.2
            return
          }
          crab.x += Math.sign(gap) * Math.min(Math.abs(gap), delta * 0.075)
          crab.walk += delta * 17
        })
        leaves.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          gust = 1
          leaves.gust()
        }
        if (moment === 'wrong') {
          sinceWrong = 0
          energy = 0
        }
        if (moment === 'correct' || moment === 'game-end') {
          energy = moment === 'game-end' ? 1.9 : 1
          sinceCorrect = 0
          gust = 1
          leaves.gust()
          emitAudioEvent?.({ cue: 'fire-gust', x: FIRE[0], intensity: 0.8 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport)
        const joy = smoothstep(party * 1.6)

        ;[[0.663, 0.03], SUN].forEach(([u, v], source) => {
          for (let index = 0; index < 5; index += 1) {
            const reach = (source ? 0.62 : 0.8) * Math.max(width, height) / 400
            const angle = (index - 2) * 0.34 + (source ? 0.95 : 0.12) + Math.sin(time * 0.13 + index * 1.7 + source) * 0.12
            const alpha = 0.3 + Math.sin(time * (0.35 + index * 0.08) + index * 2) * 0.2 + joy * 0.08
            context.globalCompositeOperation = 'lighter'
            ray(context, art.x(u) - Math.sin(angle) * reach * 200, art.y(v) + Math.cos(angle) * reach * 200, reach, angle, alpha, 0.75)
            context.globalCompositeOperation = 'source-over'
          }
        })
        drawGlow(context, art.x(SUN[0]), art.y(SUN[1]), (330 + Math.sin(time * 0.6) * 25) * art.scale, '#ffb84e', 0.5 + joy * 0.06)
        drawRainbow(context, art, smoothstep(sinceCorrect / 0.9) * (1 - smoothstep((sinceCorrect - 4.2) / 2)))
        drawShip(context, art, time, joy)
        drawRollers(context, art, time)
        drawWaterGlints(context, art.x(0.735), art.y(0.402), art.x(0.85) - art.x(0.735), art.y(0.52), time * 1.5, '#ffd98c', 1.3)
        drawSwash(context, art, time)
        drawStorm(context, viewport, art, cloud, drops, time)
        gulls.forEach((gull, index) => {
          if (index < 7) drawGull(context, lerp(-0.1, 1.1, gull.x) * width, (gull.y + Math.sin(time * 0.5 + gull.phase) * 0.02) * height, gull.size * scale, Math.sign(gull.speed), time, gull.phase)
        })
        drawFire(context, art, sparks, time, gust, joy)
        drawParrot(context, art, time, joy)
        const perspective = lerp(0.72, 1.12, clamp((hero.v - 0.7) / 0.15))
        drawCastaway(context, art.x(hero.u), art.y(hero.v), 205 * art.scale * perspective, hero, hero.task, clock, time, joy, sinceWrong)
        crabs.forEach((crab, index) => {
          const hop = Math.max(0, Math.sin(time * 9 + index * 2)) * joy * 22 * scale
          drawCrab(context, crab.x * width, height * crab.y - hop, crab.size * scale, crab.walk, time + index * 2, joy, crab.wait <= 0)
        })
        drawGull(context, lerp(-0.2, 1.2, gulls[7].x) * width, (gulls[7].y + Math.sin(time * 0.6) * 0.07) * height, gulls[7].size * scale, 1, time, 0)
        drawPalm(context, -14 * scale, -26 * scale, 330 * scale, 1, time, gust)
        drawPalm(context, width + 14 * scale, -26 * scale, 350 * scale, -1, time + 3, gust)
        leaves.draw(context, viewport)
      },
    }
  },
}

/* ── Céu e mar ────────────────────────────────────────────────────────────── */

const stormProgress = (time: number) => wrap(time + 30, 44) / 24

/** O temporal atravessa o céu com a sua cortina de chuva e um clarão manso. */
function drawStorm(context: Context, { width, height }: LivingSceneViewport, art: Art, cloud: ReturnType<typeof createSprite>, drops: ReadonlyArray<{ x: number; phase: number; speed: number }>, time: number) {
  const progress = stormProgress(time)
  if (progress > 1) return
  const size = (Math.max(width * 0.62, 460) / 640) * 1.1
  const half = size * 270
  const x = lerp(-half * 1.3, width + half * 1.3, progress)
  const y = height * 0.2
  const fall = art.y(0.62) - y
  context.strokeStyle = 'rgba(206,214,214,0.4)'
  context.lineWidth = 1.5
  context.lineCap = 'round'
  context.beginPath()
  drops.forEach((drop) => {
    const age = wrap(drop.phase + time * drop.speed)
    const px = x + (drop.x - 0.5) * half * 1.5 - age * fall * 0.16
    const py = y + age * fall
    context.moveTo(px, py)
    context.lineTo(px - 6, py + 36)
  })
  context.stroke()
  cloud(context, x, y, size, 0, 0.95)
  cloud(context, x - half * 0.2 + Math.sin(time * 0.3) * 12, y + 14, size * 0.8, 0, 0.7, -1)
  const flash = Math.sin(clamp((progress - 0.5) / 0.06) * Math.PI)
  if (flash > 0) drawGlow(context, x + half * 0.2, y + 10, half * 0.75, '#dfe6ff', flash * 0.5)
}

function drawRainbow(context: Context, art: Art, alpha: number) {
  if (alpha <= 0) return
  const radius = 560 * art.scale
  const x = art.x(0.47)
  const y = art.y(0.62)
  const arc = context.createRadialGradient(x, y, radius * 0.8, x, y, radius)
  ;['120,80,220', '70,130,255', '70,220,170', '240,230,90', '255,160,60', '255,80,70'].forEach((color, index) => arc.addColorStop(0.08 + index * 0.165, `rgba(${color},${alpha * 0.34})`))
  arc.addColorStop(0, 'rgba(120,80,220,0)')
  arc.addColorStop(1, 'rgba(255,80,70,0)')
  context.save()
  context.beginPath()
  context.rect(art.x(0), art.y(0), art.x(1) - art.x(0), art.y(HORIZON) - art.y(0))
  context.clip()
  context.globalCompositeOperation = 'lighter'
  context.strokeStyle = arc
  context.lineWidth = radius * 0.2
  context.beginPath()
  context.arc(x, y, radius * 0.9, Math.PI, TAU)
  context.stroke()
  context.restore()
}

/** Um veleiro cruza o horizonte; na comemoração ele responde com um sinal. */
function drawShip(context: Context, art: Art, time: number, joy: number) {
  const progress = wrap(time / 80 + 0.4)
  const size = 54 * art.scale
  const fade = smoothstep(progress * 8) * smoothstep((1 - progress) * 8)
  context.save()
  context.globalAlpha = fade
  context.translate(art.x(lerp(0.375, 0.74, progress)), art.y(HORIZON + 0.002))
  context.rotate(Math.sin(time * 0.8) * 0.035)
  context.fillStyle = '#4a3a30'
  context.beginPath()
  context.moveTo(-size * 0.62, -size * 0.16)
  context.lineTo(size * 0.78, -size * 0.2)
  context.lineTo(size * 0.52, size * 0.03)
  context.lineTo(-size * 0.5, size * 0.03)
  context.fill()
  context.strokeStyle = '#3a2c24'
  context.lineWidth = size * 0.03
  context.beginPath()
  ;[-0.34, 0.02, 0.36].forEach((mast) => {
    context.moveTo(mast * size, -size * 0.1)
    context.lineTo(mast * size, -size * 1.2)
  })
  context.moveTo(size * 0.7, -size * 0.2)
  context.lineTo(size * 1.02, -size * 0.36)
  context.stroke()
  context.fillStyle = '#8f765b'
  ;[[-0.34, 0.92], [0.02, 1.08], [0.36, 0.94]].forEach(([mast, tall]) => {
    for (let row = 0; row < 3; row += 1) {
      const top = -size * (tall - row * 0.27)
      const wide = size * (0.1 + row * 0.03)
      context.beginPath()
      context.moveTo(mast * size - wide, top)
      context.lineTo(mast * size + wide, top)
      context.quadraticCurveTo(mast * size + wide * 1.9, top + size * 0.13, mast * size + wide * 1.2, top + size * 0.24)
      context.lineTo(mast * size - wide * 1.1, top + size * 0.24)
      context.quadraticCurveTo(mast * size - wide * 0.3, top + size * 0.13, mast * size - wide, top)
      context.fill()
    }
  })
  drawGlow(context, 0, -size * 1.25, size * (0.3 + joy * 1.3), '#ffd27a', 0.5 + joy * 0.5)
  context.restore()
}

/** Ondas que nascem no fundo, crescem e quebram perto da areia. */
function drawRollers(context: Context, art: Art, time: number) {
  const count = 5
  for (let order = 0; order < count; order += 1) {
    const cycle = time * 0.085 + order / count
    const progress = wrap(cycle)
    const seed = Math.floor(cycle) * 1.7 + order * 2.3
    const depth = progress ** 1.5
    const tall = lerp(4, 42, depth) * Math.sin(clamp(progress * 1.06) * Math.PI) ** 0.45
    const center = lerp(384, 512, depth)
    const from = lerp(560, 430, progress) + wrap(seed * 0.37) * 330
    const to = lerp(1180, 1290, progress) - wrap(seed * 0.61) * 300
    const foam = smoothstep((progress - 0.3) / 0.35)
    const fade = smoothstep(progress * 6) * (1 - smoothstep((progress - 0.88) / 0.12))
    const steps = 30
    const crest = (u: number) => {
      const swell = Math.sin(u * Math.PI) ** 0.5
      return tall * swell * (0.72 + Math.sin(u * 8 + seed + time * 0.4) * 0.28)
    }
    const line = (u: number) => art.y((center + Math.sin(u * 5 + seed) * 5 - u * 14 * depth) / 941)
    const px = (u: number) => art.x(lerp(from, to, u) / 1672)
    context.globalAlpha = fade
    const face = context.createLinearGradient(0, art.y((center - tall) / 941), 0, art.y((center + 6) / 941))
    face.addColorStop(0, 'rgba(150,176,160,0.75)')
    face.addColorStop(0.45, 'rgba(62,98,96,0.75)')
    face.addColorStop(1, 'rgba(34,62,66,0)')
    context.fillStyle = face
    context.beginPath()
    for (let step = 0; step <= steps; step += 1) context.lineTo(px(step / steps), line(step / steps) - crest(step / steps) * art.scale)
    for (let step = steps; step >= 0; step -= 1) context.lineTo(px(step / steps), line(step / steps) + 6 * art.scale)
    context.fill()
    context.strokeStyle = 'rgba(255,226,168,0.32)'
    context.lineWidth = (0.8 + depth * 1.6) * art.scale
    context.beginPath()
    for (let step = 0; step <= steps; step += 1) context.lineTo(px(step / steps), line(step / steps) - crest(step / steps) * art.scale)
    context.stroke()
    if (foam > 0) {
      // A espuma tomba da crista e escorre pela frente da onda.
      for (let step = 0; step <= 34; step += 1) {
        const u = clamp((step + Math.sin(step * 5.1 + seed) * 0.4) / 34)
        const patch = Math.min(1, Math.sin(u * 9 + seed * 1.3) + 0.6)
        if (patch <= 0) continue
        const drop = wrap(step * 0.618 + time * 0.55)
        const radius = (10 + depth * 34) * patch * (0.75 + Math.sin(step * 2.7 + time * 2) * 0.25) * art.scale
        drawGlow(context, px(u), line(u) - crest(u) * (1 - drop * 0.9) * art.scale, radius, '#fff6e4', 0.6 * foam * fade * (1 - drop * 0.6), false)
      }
    }
  }
  context.globalAlpha = 1
}

function shoreline(x: number, fill: number) {
  let index = 0
  while (index < SHORE.length - 2 && x > SHORE[index + 1][0]) index += 1
  const [fromX, fromLow, fromHigh] = SHORE[index]
  const [toX, toLow, toHigh] = SHORE[index + 1]
  const at = smoothstep((x - fromX) / (toX - fromX))
  return lerp(lerp(fromLow, toLow, at), lerp(fromHigh, toHigh, at), fill)
}

/** Lâminas de água que sobem a areia depressa e voltam devagar, com renda de espuma. */
function drawSwash(context: Context, art: Art, time: number) {
  const steps = 44
  const px = (step: number) => 440 + (step / steps) * 940
  let reach = 0
  for (let order = 0; order < 2; order += 1) {
    const cycle = time / 7.5 + order * 0.5
    const progress = wrap(cycle)
    const fill = progress < 0.36 ? smoothstep(progress / 0.36) : 1 - smoothstep((progress - 0.36) / 0.64)
    const seed = Math.floor(cycle) * 2.1 + order
    reach = Math.max(reach, fill)
    const edge = (x: number, back = 0) => shoreline(x, fill * (0.86 + Math.sin(x * 0.011 + seed) * 0.13) - back) + Math.sin(x * 0.045 + seed * 3 + time * 0.7) * 3 * fill
    const alpha = Math.sin(clamp(progress * 1.02) * Math.PI) ** 0.5
    const water = context.createLinearGradient(0, art.y(0.53), 0, art.y(0.71))
    water.addColorStop(0, 'rgba(170,186,170,0)')
    water.addColorStop(0.4, `rgba(150,170,160,${0.42 * alpha})`)
    water.addColorStop(1, `rgba(236,206,150,${0.44 * alpha})`)
    context.fillStyle = water
    context.beginPath()
    for (let step = 0; step <= steps; step += 1) context.lineTo(art.x(px(step) / 1672), art.y(edge(px(step)) / 941))
    for (let step = steps; step >= 0; step -= 1) context.lineTo(art.x(px(step) / 1672), art.y((shoreline(px(step), 0) - 6) / 941))
    context.fill()
    context.lineCap = 'butt'
    context.lineJoin = 'round'
    context.fillStyle = `rgba(255,250,236,${0.8 * alpha})`
    context.beginPath()
    for (let step = 0; step <= steps * 2; step += 1) context.lineTo(art.x(px(step / 2) / 1672), art.y(edge(px(step / 2)) / 941))
    for (let step = steps * 2; step >= 0; step -= 1) {
      const lace = 2.5 + Math.abs(Math.sin(step * 1.37 + seed)) * 5 + Math.abs(Math.sin(step * 0.31 + seed * 2)) * 6
      context.lineTo(art.x(px(step / 2) / 1672), art.y((edge(px(step / 2)) - lace * (0.35 + fill * 0.65) * smoothstep(Math.sin((step / steps / 2) * Math.PI) * 5)) / 941))
    }
    context.fill()
    ;[[0.11, 2.6, 0.42], [0.24, 2, 0.3]].forEach(([back, thick, light], ring) => {
      if (fill < back + 0.05) return
      context.strokeStyle = `rgba(255,250,236,${light * alpha})`
      context.lineWidth = thick * art.scale
      context.setLineDash([34 * art.scale, 16 * art.scale, 12 * art.scale, 22 * art.scale])
      context.beginPath()
      for (let step = 0; step <= steps; step += 1) context.lineTo(art.x(px(step) / 1672), art.y((edge(px(step), back) + Math.sin(step * 1.9 + ring * 2) * 2.4) / 941))
      context.stroke()
      context.setLineDash([])
    })
    for (let bubble = 0; bubble < 46; bubble += 1) {
      const x = 520 + wrap(bubble * 0.618 + seed * 0.1) * 790
      const y = edge(x, ((bubble * 7) % 10) * 0.017) - 4
      drawGlow(context, art.x(x / 1672), art.y(y / 941), (13 + (bubble % 5) * 5) * art.scale, '#fffaf0', 0.5 * alpha, false)
    }
  }
  drawBottle(context, art.x(0.525), art.y((shoreline(878, reach * 0.72) - 4) / 941), 50 * art.scale, time, reach)
}

function drawBottle(context: Context, x: number, y: number, size: number, time: number, afloat: number) {
  context.save()
  context.translate(x + Math.sin(time * 0.8) * size * 0.2 * afloat, y)
  context.rotate(-1.15 + Math.sin(time * 1.5) * 0.24 * (0.3 + afloat))
  const glass = context.createLinearGradient(-size * 0.2, 0, size * 0.2, 0)
  glass.addColorStop(0, 'rgba(58,120,92,0.9)')
  glass.addColorStop(0.6, 'rgba(120,196,150,0.75)')
  glass.addColorStop(1, 'rgba(236,255,220,0.95)')
  context.fillStyle = glass
  context.beginPath()
  context.moveTo(-size * 0.19, size * 0.4)
  context.lineTo(-size * 0.19, -size * 0.1)
  context.quadraticCurveTo(-size * 0.17, -size * 0.28, -size * 0.075, -size * 0.36)
  context.lineTo(-size * 0.075, -size * 0.58)
  context.lineTo(size * 0.075, -size * 0.58)
  context.lineTo(size * 0.075, -size * 0.36)
  context.quadraticCurveTo(size * 0.17, -size * 0.28, size * 0.19, -size * 0.1)
  context.lineTo(size * 0.19, size * 0.4)
  context.quadraticCurveTo(0, size * 0.47, -size * 0.19, size * 0.4)
  context.fill()
  context.fillStyle = '#f5e2b4'
  context.fillRect(-size * 0.085, -size * 0.16, size * 0.17, size * 0.46)
  context.fillStyle = '#b5423a'
  context.fillRect(-size * 0.095, size * 0.03, size * 0.19, size * 0.06)
  context.fillStyle = '#a8733f'
  context.fillRect(-size * 0.06, -size * 0.7, size * 0.12, size * 0.14)
  context.restore()
  drawGlow(context, x + size * 0.1, y - size * 0.1, size * 0.7, '#fff2c8', Math.max(0, Math.sin(time * 1.1)) ** 4 * 0.8)
}

/* ── Fogueira ─────────────────────────────────────────────────────────────── */

function drawFire(context: Context, art: Art, sparks: ReadonlyArray<{ phase: number; speed: number; drift: number; size: number }>, time: number, gust: number, joy: number) {
  const x = art.x(FIRE[0])
  const y = art.y(FIRE[1])
  const unit = art.scale
  const power = 1 + gust * 0.35 + joy * 0.7
  const flicker = 0.9 + Math.sin(time * 6.1) * 0.05 + Math.sin(time * 9.7) * 0.05
  drawGlow(context, x, y - 20 * unit, 330 * unit * power, '#ff8a2e', 0.5 * flicker)
  drawGlow(context, x, y - 24 * unit, 120 * unit * power, '#ffc061', 0.6 * flicker)
  for (let index = 0; index < 8; index += 1) {
    const age = wrap(time * 0.13 + index / 8)
    drawGlow(context, x + (age * 70 + Math.sin(age * 7 + index) * 16) * unit, y - (60 + age * 330) * unit, (22 + age * 80) * unit, '#8f8272', Math.sin(age * Math.PI) * 0.38, false)
  }
  const tongue = (offset: number, tall: number, wide: number, color: string, phase: number) => {
    const sway = Math.sin(time * 5 + phase) * 9 + gust * 14
    const top = tall * power * (0.85 + Math.sin(time * 7.3 + phase * 2) * 0.15)
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x + (offset - wide) * unit, y)
    context.bezierCurveTo(x + (offset - wide * 1.5) * unit, y - top * 0.42 * unit, x + (offset - wide * 0.1 + sway * 0.4) * unit, y - top * 0.5 * unit, x + (offset + sway) * unit, y - top * unit)
    context.bezierCurveTo(x + (offset + wide * 0.5 + sway * 0.5) * unit, y - top * 0.55 * unit, x + (offset + wide * 1.6) * unit, y - top * 0.36 * unit, x + (offset + wide) * unit, y)
    context.fill()
  }
  tongue(-13, 56, 11, 'rgba(240,86,24,0.85)', 0)
  tongue(13, 62, 11, 'rgba(240,86,24,0.85)', 2.2)
  tongue(0, 86, 15, 'rgba(255,122,32,0.92)', 1.1)
  tongue(-5, 58, 10, 'rgba(255,190,70,0.95)', 3.1)
  tongue(5, 48, 9, 'rgba(255,206,96,0.95)', 4.3)
  tongue(0, 32, 7, 'rgba(255,246,204,0.95)', 5)
  context.strokeStyle = '#2c1a10'
  context.lineCap = 'round'
  context.lineWidth = 8 * unit
  context.beginPath()
  context.moveTo(x - 32 * unit, y + 6 * unit)
  context.lineTo(x + 24 * unit, y - 9 * unit)
  context.moveTo(x + 32 * unit, y + 6 * unit)
  context.lineTo(x - 24 * unit, y - 9 * unit)
  context.stroke()
  sparks.forEach((spark, index) => {
    const age = wrap(spark.phase + time * spark.speed)
    const rise = (70 + index * 3) * power * age * 2
    context.fillStyle = `rgba(255,${150 + (index % 4) * 26},80,${(1 - age) * 0.95})`
    context.beginPath()
    context.arc(x + (spark.drift * 90 * age + Math.sin(age * 9 + index) * 9 + gust * age * 60) * unit, y - (24 + rise) * unit, spark.size * (1 - age * 0.5) * unit * 1.2, 0, TAU)
    context.fill()
  })
}

/* ── O náufrago ───────────────────────────────────────────────────────────── */

const SKIN = '#b87849'

function drawCastaway(context: Context, x: number, y: number, size: number, hero: { facing: number; moving: number; stride: number }, task: Task, clock: number, time: number, joy: number, sinceWrong: number) {
  const dizzy = smoothstep((sinceWrong - 0.55) / 0.25) * (1 - smoothstep((sinceWrong - 2.4) / 0.5))
  let pose: Pose = POSES.stand
  let sit = 0
  const tug = task === 'fish' ? smoothstep((clock - 7.4) / 0.5) * (1 - smoothstep((clock - 9.3) / 0.6)) : 0
  if (task === 'fish') {
    const cast = smoothstep(clock / 0.5) * (1 - smoothstep((clock - 0.5) / 0.35))
    pose = {
      lean: -cast * 0.3 - tug * 0.32 + Math.sin(time * 1.2) * 0.02,
      hip: tug * 0.03,
      armL: [1.15 + cast * 1.4 + tug * 0.35, 0.5],
      armR: [0.95 + cast * 1.3 + tug * 0.35, 0.75],
      legL: [0.24 + tug * 0.2, -0.12 - tug * 0.25],
      legR: [-0.2, -0.05 - tug * 0.2],
    }
  }
  if (task === 'signal') {
    const wave = Math.sin(time * 7)
    pose = { ...POSES.cheer, armL: [2.55 + wave * 0.42, 0.2 + wave * 0.2], armR: [-2.55 + wave * 0.42, -0.2 + wave * 0.2], legL: [0.12, -0.2], legR: [-0.12, -0.2] }
  }
  if (task === 'warm') {
    sit = 1 - hero.moving
    const rub = Math.sin(time * 6) * 0.07
    pose = { lean: 0.18, hip: 0, armL: [1.2 + rub, 0.35], armR: [1.3 - rub, 0.3], legL: [1.75, -1.5], legR: [1.6, -1.55] }
  }
  pose = blendPose(pose, runPose(hero.stride, 0.9), hero.moving)
  const beat = time * 7
  const dance: Pose = {
    lean: Math.sin(beat * 0.5) * 0.14,
    hip: 0,
    armL: [2.5 + Math.sin(beat) * 0.4, 0.3],
    armR: [-2.5 + Math.sin(beat) * 0.4, -0.3],
    legL: [0.35 + Math.sin(beat * 0.5) * 0.6, -0.5 - Math.sin(beat * 0.5) * 0.45],
    legR: [-0.25 + Math.sin(beat * 0.5) * 0.35, -0.5 + Math.sin(beat * 0.5) * 0.45],
  }
  pose = blendPose(pose, dance, joy)
  pose = blendPose(pose, { lean: 0.1 + Math.sin(time * 5) * 0.12, hip: 0, armL: [2.3, 1.9], armR: [-0.5, 0.2], legL: [1.5, -0.4], legR: [1.35, -0.2] }, dizzy)
  sit = Math.max(sit * (1 - joy), dizzy)
  const jump = Math.abs(Math.sin(beat * 0.5)) * joy * 0.13 + (task === 'signal' ? Math.max(0, Math.sin(time * 7)) * 0.05 * (1 - hero.moving) * (1 - dizzy) : 0)
  const facing = joy > 0.5 && Math.sin(time * 1.8) < 0 ? -hero.facing : hero.facing
  const ground = y + sit * size * 0.4

  context.fillStyle = 'rgba(18,12,8,0.42)'
  context.beginPath()
  context.ellipse(x - size * 0.12, y + size * 0.012, size * (0.27 - jump * 0.5), size * 0.035, 0, 0, TAU)
  context.fill()
  drawFigure(context, x, ground - jump * size, size, pose, { skin: SKIN, hair: '#4a2c18', shirt: SKIN, shorts: '#6d5a3c', shoes: SKIN }, facing)

  // Barba, cabelo comprido, chapéu de palha e a calça rasgada.
  context.save()
  context.translate(x, ground - size * 0.5 + (pose.hip - jump) * size)
  context.scale(facing * size, size)
  context.fillStyle = '#6d5a3c'
  context.beginPath()
  context.moveTo(-0.07, -0.03)
  context.lineTo(0.07, -0.03)
  context.lineTo(0.078, 0.05)
  context.lineTo(-0.078, 0.05)
  context.fill()
  context.rotate(pose.lean)
  context.strokeStyle = '#d6b27a'
  context.lineWidth = 0.013
  context.beginPath()
  context.moveTo(-0.07, -0.02)
  context.lineTo(0.07, -0.02)
  context.stroke()
  context.fillStyle = '#4a2c18'
  context.beginPath()
  context.moveTo(-0.058, -0.43)
  context.quadraticCurveTo(-0.09, -0.34, -0.06, -0.29)
  context.lineTo(-0.025, -0.34)
  context.lineTo(-0.02, -0.43)
  context.fill()
  context.beginPath()
  context.moveTo(0.068, -0.39)
  context.quadraticCurveTo(0.075, -0.3, 0.035, -0.27)
  context.quadraticCurveTo(-0.015, -0.29, -0.028, -0.37)
  context.quadraticCurveTo(0.02, -0.355, 0.068, -0.39)
  context.fill()
  context.fillStyle = '#1c120c'
  context.beginPath()
  context.arc(0.043, -0.413, 0.0075, 0, TAU)
  context.fill()
  context.fillStyle = '#d9b06a'
  context.beginPath()
  context.ellipse(0, -0.44, 0.125, 0.021, -0.06, 0, TAU)
  context.fill()
  context.fillStyle = '#c49a55'
  context.beginPath()
  context.moveTo(-0.062, -0.443)
  context.quadraticCurveTo(-0.045, -0.52, 0.005, -0.515)
  context.quadraticCurveTo(0.052, -0.51, 0.06, -0.449)
  context.fill()
  context.strokeStyle = '#ffdc9a'
  context.lineWidth = 0.006
  context.beginPath()
  context.moveTo(0.005, -0.515)
  context.quadraticCurveTo(0.052, -0.51, 0.06, -0.449)
  context.moveTo(-0.085, -0.28)
  context.quadraticCurveTo(-0.06, -0.15, -0.066, -0.03)
  context.stroke()
  context.restore()

  if (task === 'fish' && joy < 0.4 && dizzy < 0.2 && hero.moving < 0.5) {
    context.globalAlpha = 1 - hero.moving * 2
    drawRod(context, x, y, size, pose, clock, time, tug)
    context.globalAlpha = 1
  }
  const drop = sinceWrong / 0.55
  if (sinceWrong < 1.7) {
    // Um coco cai na cabeça e quica para o lado.
    const bounce = (sinceWrong - 0.55) / 1.15
    const cx = bounce > 0 ? x - facing * bounce * size * 0.75 : x
    const cy = bounce > 0 ? y - size * (0.9 + Math.sin(clamp(bounce * 1.5) * Math.PI) * 0.3 - bounce ** 2 * 0.88) : lerp(-size * 0.2, y - size * 1.02, drop ** 2)
    context.fillStyle = '#5b3a20'
    context.beginPath()
    context.arc(cx, cy, size * 0.062, 0, TAU)
    context.fill()
    context.fillStyle = '#a5774a'
    context.beginPath()
    context.arc(cx + size * 0.02, cy - size * 0.02, size * 0.024, 0, TAU)
    context.fill()
  }
  if (dizzy > 0) {
    for (let index = 0; index < 4; index += 1) {
      const angle = time * 3.4 + index * (TAU / 4)
      drawGlow(context, x + Math.cos(angle) * size * 0.16, y - size * 0.62 + Math.sin(angle) * size * 0.035, size * 0.05, '#ffe08a', dizzy)
    }
  }
}

/** Vara de bambu, linha, boia e o peixe que sai pulando. */
function drawRod(context: Context, x: number, y: number, size: number, pose: Pose, clock: number, time: number, tug: number) {
  const handX = x + (Math.sin(pose.lean) * 0.3 + Math.sin(pose.armL[0]) * 0.15 + Math.sin(pose.armL[0] + pose.armL[1]) * 0.15) * size
  const handY = y - size * 0.5 + (-Math.cos(pose.lean) * 0.3 + 0.03 + Math.cos(pose.armL[0]) * 0.15 + Math.cos(pose.armL[0] + pose.armL[1]) * 0.15) * size
  const angle = -0.62 - (pose.armL[0] - 1.15) * 0.9
  const tipX = handX + Math.cos(angle) * size * 0.95
  const tipY = handY + Math.sin(angle) * size * 0.95 + tug * size * 0.1
  const cast = smoothstep((clock - 0.6) / 0.7)
  const floatX = lerp(tipX, x + size * 1.45, cast)
  const floatY = lerp(tipY + size * 0.2, y - size * 0.28, cast) + Math.sin(time * 2.6) * size * 0.012 - tug * size * 0.42
  context.lineCap = 'round'
  context.strokeStyle = '#c9a25c'
  context.lineWidth = size * 0.017
  context.beginPath()
  context.moveTo(handX - Math.cos(angle) * size * 0.16, handY - Math.sin(angle) * size * 0.16)
  context.quadraticCurveTo(lerp(handX, tipX, 0.6), lerp(handY, tipY, 0.6) - size * (0.03 + tug * 0.09), tipX, tipY)
  context.stroke()
  context.strokeStyle = 'rgba(255,246,220,0.85)'
  context.lineWidth = Math.max(0.8, size * 0.005)
  context.beginPath()
  context.moveTo(tipX, tipY)
  context.quadraticCurveTo(lerp(tipX, floatX, 0.5), Math.max(tipY, floatY) + size * 0.08 * (1 - tug), floatX, floatY)
  context.stroke()
  if (tug > 0.05) {
    context.save()
    context.translate(floatX, floatY + size * 0.08)
    context.rotate(-1.4 + Math.sin(time * 19) * 0.35)
    context.scale(size * 0.13, size * 0.13)
    context.fillStyle = '#8fb8c4'
    context.beginPath()
    context.moveTo(1, 0)
    context.quadraticCurveTo(0, -0.7, -0.8, 0)
    context.lineTo(-1.4, -0.45)
    context.lineTo(-1.4, 0.45)
    context.lineTo(-0.8, 0)
    context.quadraticCurveTo(0, 0.7, 1, 0)
    context.fill()
    context.fillStyle = '#fff0cc'
    context.beginPath()
    context.ellipse(0.05, 0.14, 0.65, 0.16, 0, 0, TAU)
    context.fill()
    context.restore()
    return
  }
  context.fillStyle = '#e4493a'
  context.beginPath()
  context.arc(floatX, floatY, size * 0.026, 0, TAU)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(floatX, floatY, size * 0.026, Math.PI, TAU)
  context.fill()
}

/* ── Bichos e palmeiras ───────────────────────────────────────────────────── */

function drawGull(context: Context, x: number, y: number, size: number, facing: number, time: number, phase: number) {
  // Bate algumas vezes e plana, como gaivota de verdade.
  const effort = smoothstep(Math.sin(time * 0.6 + phase * 2) * 2 + 0.7)
  const beat = Math.sin(time * 6.2 + phase)
  const root = 0.5 + beat * 0.7 * effort
  const tip = root - 0.55 + Math.sin(time * 6.2 + phase - 0.9) * 0.65 * effort
  context.save()
  context.translate(x, y - beat * size * 0.06 * effort)
  context.scale(facing * size, size)
  context.rotate(-0.05)
  const wing = (side: number, color: string) => {
    const elbowX = -0.06 + side * 0.16
    const elbowY = -Math.sin(root) * 0.46
    const tipX = elbowX - 0.16 + side * 0.24
    const tipY = elbowY - Math.sin(tip) * 0.5
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0.13, -0.02)
    context.quadraticCurveTo(elbowX + 0.17, elbowY - 0.05, elbowX + 0.05, elbowY - 0.03)
    context.quadraticCurveTo(tipX + 0.12, tipY - 0.06, tipX, tipY)
    context.quadraticCurveTo(elbowX - 0.1, elbowY + 0.12, -0.13, 0.03)
    context.fill()
    context.fillStyle = '#22211f'
    context.beginPath()
    context.moveTo(tipX, tipY)
    context.quadraticCurveTo(tipX + 0.08, tipY - 0.05, lerp(tipX, elbowX, 0.4), lerp(tipY, elbowY, 0.4) - 0.03)
    context.lineTo(lerp(tipX, elbowX, 0.3), lerp(tipY, elbowY, 0.3) + 0.045)
    context.fill()
  }
  wing(-0.7, '#8d8578')
  context.fillStyle = '#efe4cd'
  context.beginPath()
  context.moveTo(0.3, -0.025)
  context.quadraticCurveTo(0.24, -0.1, 0.12, -0.05)
  context.quadraticCurveTo(-0.1, -0.06, -0.38, 0.01)
  context.lineTo(-0.36, 0.05)
  context.quadraticCurveTo(0.1, 0.13, 0.3, -0.025)
  context.fill()
  context.fillStyle = '#f0a030'
  context.beginPath()
  context.moveTo(0.285, -0.055)
  context.lineTo(0.38, -0.02)
  context.lineTo(0.285, -0.012)
  context.fill()
  context.fillStyle = '#1a1713'
  context.beginPath()
  context.arc(0.24, -0.05, 0.012, 0, TAU)
  context.fill()
  wing(0.7, '#d9ceb8')
  context.restore()
}

/** Arara-vermelha que revoa entre o mastro da jangada e o abrigo. */
function drawParrot(context: Context, art: Art, time: number, joy: number) {
  const turn = (time + 7) / 17
  const cycle = Math.floor(turn)
  const progress = clamp(((turn - cycle) * 17 - 7) / 10)
  const outbound = cycle % 2 === 0
  const at = outbound ? smoothstep(progress) : 1 - smoothstep(progress)
  const flying = progress > 0 && progress < 1
  const x = art.x(lerp(0.879, 0.2, at))
  const y = art.y(lerp(0.415, 0.43, at) - Math.sin(at * Math.PI) * 0.16 + Math.sin(at * 14) * 0.012)
  const size = 92 * art.scale
  const facing = outbound ? -1 : 1
  const flap = flying ? Math.sin(time * 11) : joy > 0.2 ? Math.sin(time * 9) * joy : -0.9
  context.save()
  context.translate(x, y - Math.abs(Math.sin(time * 5)) * joy * 8 * art.scale)
  context.scale(facing * size, size)
  context.rotate(flying ? -0.05 : -0.95 + Math.sin(time * 2) * 0.05)
  const wing = (tone: number, reach: number) => {
    context.save()
    context.scale(1, flying || joy > 0.2 ? 1 : 0.4)
    ;[['#2263c4', 1], ['#f2b823', 0.72], ['#d6322b', 0.44]].forEach(([color, length]) => {
      const long = reach * Number(length)
      context.fillStyle = shade(String(color), tone)
      context.beginPath()
      context.moveTo(0.14, -0.03)
      context.quadraticCurveTo(0.12, -flap * long * 0.75, -0.12 - long * 0.12, -flap * long)
      context.quadraticCurveTo(-0.2, -flap * long * 0.45, -0.14, 0.02)
      context.fill()
    })
    context.restore()
  }
  wing(-0.35, 0.62)
  ;[['#2263c4', 0.78, 0.045], ['#d6322b', 0.62, 0.04]].forEach(([color, long, wide]) => {
    context.fillStyle = String(color)
    context.beginPath()
    context.moveTo(-0.12, -Number(wide))
    context.lineTo(-Number(long), 0.03 + Math.sin(time * 4) * 0.015)
    context.lineTo(-0.12, Number(wide))
    context.fill()
  })
  context.fillStyle = '#d6322b'
  context.beginPath()
  context.ellipse(0, 0, 0.21, 0.09, 0, 0, TAU)
  context.ellipse(0.2, -0.05, 0.088, 0.08, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#fbeedd'
  context.beginPath()
  context.ellipse(0.235, -0.055, 0.042, 0.036, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#15110e'
  context.beginPath()
  context.arc(0.232, -0.063, 0.013, 0, TAU)
  context.moveTo(0.272, -0.09)
  context.quadraticCurveTo(0.36, -0.07, 0.315, 0.015)
  context.quadraticCurveTo(0.3, -0.02, 0.268, -0.015)
  context.fill()
  wing(0, 0.72)
  context.restore()
}

function drawCrab(context: Context, x: number, y: number, size: number, walk: number, time: number, joy: number, moving: boolean) {
  const bob = moving ? Math.sin(walk) * size * 0.02 : Math.sin(time * 2) * size * 0.01
  context.fillStyle = 'rgba(14,8,5,0.45)'
  context.beginPath()
  context.ellipse(x, y + size * 0.3, size * 0.66, size * 0.08, 0, 0, TAU)
  context.fill()
  context.save()
  context.translate(x, y + bob)
  context.scale(size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = '#6f2410'
  context.lineWidth = 0.055
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    for (let leg = 0; leg < 3; leg += 1) {
      const swing = moving ? Math.sin(walk + leg * 2.1 + (side > 0 ? 1.6 : 0)) : 0
      const reach = 0.5 + leg * 0.09
      context.moveTo(side * 0.28, 0.05 + leg * 0.045)
      context.lineTo(side * (reach + swing * 0.04), -0.06 + leg * 0.09 - Math.max(0, swing) * 0.09)
      context.lineTo(side * (reach + 0.13 + swing * 0.09), 0.28 - Math.max(0, swing) * 0.08)
    }
  })
  context.stroke()
  const raise = Math.max(joy, smoothstep(Math.sin(time * 0.9) * 3 - 1.7))
  ;[-1, 1].forEach((side) => {
    const wave = Math.sin(time * (3 + joy * 5) + side) * 0.07 * (0.4 + raise)
    const clawX = side * (0.52 - raise * 0.06)
    const clawY = -0.12 - raise * 0.36 + wave
    context.strokeStyle = '#87300f'
    context.lineWidth = 0.085
    context.beginPath()
    context.moveTo(side * 0.3, 0)
    context.lineTo(side * 0.55, -0.04 - raise * 0.12)
    context.lineTo(clawX, clawY)
    context.stroke()
    context.save()
    context.translate(clawX, clawY)
    context.rotate(side * (0.35 - raise * 0.25))
    context.scale(side, 1)
    const open = 0.1 + Math.max(0, Math.sin(time * (2.6 + joy * 5) + side)) * 0.22
    context.fillStyle = '#bf4c22'
    context.beginPath()
    context.moveTo(-0.09, 0.05)
    context.quadraticCurveTo(-0.17, -0.16, -0.02 - open * 0.3, -0.29)
    context.quadraticCurveTo(-0.01, -0.16, 0.01, -0.12)
    context.quadraticCurveTo(0.03, -0.18, 0.06 + open * 0.4, -0.24)
    context.quadraticCurveTo(0.15, -0.06, 0.07, 0.05)
    context.fill()
    context.restore()
  })
  const shell = context.createLinearGradient(0, -0.22, 0, 0.2)
  shell.addColorStop(0, '#e58a48')
  shell.addColorStop(0.5, '#ad431b')
  shell.addColorStop(1, '#5c1c0c')
  context.fillStyle = shell
  context.beginPath()
  context.moveTo(-0.4, -0.02)
  context.quadraticCurveTo(-0.3, -0.24, 0, -0.23)
  context.quadraticCurveTo(0.3, -0.24, 0.4, -0.02)
  context.quadraticCurveTo(0.26, 0.2, 0, 0.19)
  context.quadraticCurveTo(-0.26, 0.2, -0.4, -0.02)
  context.fill()
  context.strokeStyle = '#c04a20'
  context.lineWidth = 0.035
  context.beginPath()
  context.moveTo(-0.1, -0.2)
  context.lineTo(-0.11, -0.32)
  context.moveTo(0.1, -0.2)
  context.lineTo(0.11, -0.32)
  context.stroke()
  ;[-0.11, 0.11].forEach((eye) => {
    context.fillStyle = '#fff4dd'
    context.beginPath()
    context.arc(eye, -0.34, 0.055, 0, TAU)
    context.fill()
    context.fillStyle = '#17100c'
    context.beginPath()
    context.arc(eye + Math.sin(time * 0.8) * 0.02, -0.34, 0.028, 0, TAU)
    context.fill()
  })
  context.strokeStyle = '#5a1a0a'
  context.lineWidth = 0.022
  context.beginPath()
  context.arc(0, 0, 0.09, 0.25, Math.PI - 0.25)
  context.stroke()
  context.restore()
}

/** Folhas de palmeira nos cantos, em contraluz, dobrando com o vento. */
function drawPalm(context: Context, x: number, y: number, size: number, side: number, time: number, gust: number) {
  const fronds = [[0.02, 1.08], [0.36, 1.12], [0.72, 0.98], [1.1, 0.84], [1.48, 0.7]] as const
  fronds.forEach(([base, long], order) => {
    const sway = Math.sin(time * 0.9 + order * 1.1) * 0.05 + Math.sin(time * 2.3 + order) * 0.014 + gust * (0.1 + Math.sin(time * 6 + order) * 0.05)
    const start = base + sway * side * 0.6
    const joints = 17
    const spine: Array<readonly [number, number, number]> = []
    let px = 0
    let py = 0
    for (let joint = 0; joint <= joints; joint += 1) {
      const v = joint / joints
      const angle = start + v ** 1.5 * (0.85 - base * 0.3) + sway * v * 1.6
      spine.push([px, py, angle])
      px += (Math.cos(angle) * size * long) / joints
      py += (Math.sin(angle) * size * long) / joints
    }
    const paint = (color: string, slim: number, half: number) => {
      context.fillStyle = color
      context.beginPath()
      spine.forEach(([sx, sy, angle], joint) => {
        if (joint < 2) return
        const v = joint / joints
        const leaf = size * 0.31 * Math.sin(clamp(v * 0.86 + 0.14) * Math.PI) ** 0.6 + size * 0.03
        ;[-1, 1].forEach((flank) => {
          if (half && flank !== half) return
          const open = angle + flank * (0.95 - v * 0.45) + Math.sin(time * 2.1 + joint * 0.7 + order) * 0.05
          const droop = 0.3 * Math.cos(open)
          const tipX = sx + Math.cos(open + droop) * leaf
          const tipY = sy + Math.sin(open + droop) * leaf
          const middleX = sx + Math.cos(open) * leaf * 0.5
          const middleY = sy + Math.sin(open) * leaf * 0.5
          const wide = size * 0.017 * slim
          const nx = -Math.sin(open) * wide
          const ny = Math.cos(open) * wide
          context.moveTo(x + side * sx, y + sy)
          context.quadraticCurveTo(x + side * (middleX + nx), y + middleY + ny, x + side * tipX, y + tipY)
          context.quadraticCurveTo(x + side * (middleX - nx), y + middleY - ny, x + side * sx, y + sy)
        })
      })
      context.fill()
    }
    paint(['#1c2a14', '#24341a', '#1a2712'][order % 3], 1.25, 0)
    paint('rgba(226,170,70,0.34)', 0.4, -1)
    context.strokeStyle = '#4a4a22'
    context.lineCap = 'round'
    context.lineWidth = size * 0.012
    context.beginPath()
    spine.forEach(([sx, sy]) => context.lineTo(x + side * sx, y + sy))
    context.stroke()
  })
}
