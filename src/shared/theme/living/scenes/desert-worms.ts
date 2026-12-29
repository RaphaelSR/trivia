import { createFalling, createLayer, createSprite, drawGlow, fillGradient, ridgePath, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createChips, createPuffs, drawBelow, envelope, fillPolygon, fillSoft, joint, taper, tubePath, type Point } from './film-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type WormTone = { dark: string; mid: string; light: string; rim: string; seam: string; glow: string }
type Breach = { age: number; duration: number; from: number; to: number; tall: number; radius: number; splashed: boolean }

const FAR: WormTone = { dark: '#7a3b26', mid: '#9c5232', light: '#c57a48', rim: '#ffd49a', seam: '#6a3020', glow: '#7ed6f0' }
const NEAR: WormTone = { dark: '#3a1a14', mid: '#6e3823', light: '#a8623a', rim: '#ffcf8e', seam: '#2a110d', glow: '#58c8ea' }
const SAND = '#e6a868'
const SAND_DARK = '#a4623a'
const GROUND = ['#f2bd7e', '#c98350', '#8d4f30']
const HORIZON = 0.57

/** Mar de dunas ao entardecer: vermes colossais, nômades e poeira dourada no ar. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 20)
    const farDunes = createLayer(paintFarDunes, 40)
    const middleDunes = createLayer(paintMiddleDunes, 60)
    const frontDune = createLayer(paintFrontDune, 80)
    const wisp = createSprite(240, 40, (context) => {
      context.scale(1, 0.15)
      const gradient = context.createRadialGradient(-50, 0, 0, 0, 0, 118)
      gradient.addColorStop(0, 'rgba(255,214,158,0.95)')
      gradient.addColorStop(0.4, 'rgba(250,196,132,0.4)')
      gradient.addColorStop(1, 'rgba(240,180,120,0)')
      context.fillStyle = gradient
      context.fillRect(-120, -130, 240, 260)
    })
    const fall = createSprite(40, 160, (context) => {
      context.scale(0.24, 1)
      const gradient = context.createRadialGradient(0, -40, 0, 0, 0, 78)
      gradient.addColorStop(0, 'rgba(255,212,152,0.9)')
      gradient.addColorStop(0.5, 'rgba(236,172,108,0.4)')
      gradient.addColorStop(1, 'rgba(220,150,90,0)')
      context.fillStyle = gradient
      context.fillRect(-90, -80, 180, 160)
    })
    const spice = createFalling({
      random,
      count: 110,
      speed: [-0.012, 0.02],
      sway: 0.03,
      wind: 0.03,
      size: [0.5, 1.5],
      draw(context, index) {
        context.fillStyle = index % 6 === 0 ? '#8fe4ff' : index % 2 ? '#ffd27a' : '#ff9a4a'
        context.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(time * (1.1 + (index % 7) * 0.24) + index * 2.1))
        context.fillRect(-1.5, -1.5, 3, 3)
      },
    })
    const dust = createPuffs(80)
    const grains = createChips(random, 150)
    const nomads = [0, 0.075, 0.13, 0.215, 0.27].map((offset, index) => ({ offset, index, phase: random() * TAU, size: 0.92 + random() * 0.16 }))

    let time = 0
    let current: LivingSceneViewport | null = null
    let mawAge = -9
    let babyAge = 99
    let thump = 0
    let beats = 0
    let calling = 0
    let storm = 0
    let flyer = { age: 5, side: 1, high: 0.2 }
    const breaches: Breach[] = []

    const breach = (from: number, to: number, tall: number, radius: number, duration: number) => {
      breaches.push({ age: 0, duration, from, to, tall, radius, splashed: false })
    }
    const splash = (x: number, y: number, power: number) => {
      for (let index = 0; index < 12; index += 1) {
        const side = random() - 0.5
        dust.emit(x + side * 130 * power, y, side * 240 * power, (-60 - random() * 190) * power, (32 + random() * 40) * power, index % 3 ? SAND : SAND_DARK, { ttl: 2 + random() * 1.4, gravity: 60, alpha: 0.7 })
      }
      grains.burst(x, y, 34, 420 * power, 3.4 * power, GROUND, 1)
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        mawAge += delta
        babyAge += delta
        calling = Math.max(0, calling - delta)
        storm *= Math.exp(-0.3 * delta)
        flyer.age += delta
        spice.update(delta)
        dust.update(delta)
        if (mawAge > 21) mawAge = 0
        if (flyer.age > 17) {
          flyer = { age: 0, side: -flyer.side, high: 0.1 + random() * 0.16 }
          emitAudioEvent?.({ cue: 'flyby', x: flyer.side > 0 ? 0 : 1, intensity: 0.25 })
        }
        if (!current) return
        const scale = viewportScale(current)
        grains.update(delta, 520 * scale)
        thump += delta * (calling > 0 ? 1.1 : 0.62)
        if (Math.floor(thump) > beats) {
          beats = Math.floor(thump)
          const x = thumperX(current)
          for (const side of [-1, 1]) dust.emit(x, frontY(current, x), side * 90 * scale, -14 * scale, 18 * scale, SAND, { ttl: 1.3, alpha: 0.6, grow: 2 })
        }
        for (let index = breaches.length - 1; index >= 0; index -= 1) {
          const item = breaches[index]
          item.age += delta
          const progress = item.age / item.duration
          const y = current.height * 0.79
          if (!item.splashed && progress > 0.42) {
            item.splashed = true
            splash(item.to * current.width, y, scale * 1.2)
            emitAudioEvent?.({ cue: 'impact', x: item.to, intensity: 0.7 })
          }
          if (random() < delta * 14 && progress < 0.85) {
            const entering = progress > 0.42 && random() < 0.6
            dust.emit((entering ? item.to : item.from) * current.width + (random() - 0.5) * 120 * scale, y, (random() - 0.5) * 120 * scale, -70 * scale, 34 * scale, SAND, { ttl: 1.9 })
          }
          if (progress > 1) breaches.splice(index, 1)
        }
      },
      react(moment) {
        if (!current) return
        const scale = viewportScale(current)
        const jump = (from: number, to: number, duration: number) => {
          breach(from, to, 0.6, 62, duration)
          splash(from * (current?.width ?? 0), (current?.height ?? 0) * 0.79, scale)
        }
        if (moment === 'card-open') calling = 2.6
        if (moment === 'correct') {
          storm = Math.max(storm, 0.7)
          jump(0.2, 0.86, 4.2)
        }
        if (moment === 'wrong') babyAge = 0
        if (moment === 'game-end') {
          storm = 1
          calling = 6
          mawAge = 0
          jump(0.02, 0.46, 5)
          jump(0.98, 0.56, 5.6)
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const horizon = height * HORIZON
        const drift = Math.sin(time * 0.09)

        sky.draw(context, viewport, drift * 3)
        drawGlow(context, width * 0.24, horizon - 10 * scale, (330 + Math.sin(time * 0.5) * 14) * scale, '#ffb25e', 0.5)
        drawFlock(context, viewport, time, scale)

        // Vermes ao longe, sempre um deles no ar.
        drawArc(context, fall, viewport, wrap(time * 0.062 + 0.36), 0.5, 0.92, horizon + 24 * scale, height * 0.4, 46 * scale, FAR, time, scale)
        drawArc(context, fall, viewport, wrap(time * 0.053 + 0.93), 0.42, 0.06, horizon + 20 * scale, height * 0.27, 31 * scale, FAR, time, scale)
        drawBelow(context, viewport, height * 0.49, () => farDunes.draw(context, viewport, drift * 9))
        farCrests(viewport).forEach(([x, y], index) => blowSand(context, wisp, x + drift * 9, y, 0.62 * scale, time, index))

        const flight = flyer.age / 11
        if (flight < 1) {
          const x = lerp(-0.12, 1.12, flyer.side > 0 ? flight : 1 - flight) * width
          const y = height * (flyer.high + Math.sin(flight * 5) * 0.035)
          drawFlyer(context, x, y, 0.95 * scale, flyer.side, time)
          drawFlyer(context, x - flyer.side * 150 * scale, y + 46 * scale, 0.6 * scale, flyer.side, time + 0.4)
        }

        drawMaw(context, fall, viewport, mawAge, time, scale)
        drawBelow(context, viewport, height * 0.62, () => middleDunes.draw(context, viewport, drift * 16))
        middleCrests(viewport).forEach(([x, y], index) => blowSand(context, wisp, x + drift * 16, y, 1.05 * scale, time, index + 5))

        drawRider(context, dust, viewport, time, scale, random)
        drawRidge(context, viewport, time, scale)

        breaches.forEach((item) => {
          drawArc(context, fall, viewport, item.age / item.duration, item.from, item.to, height * 0.8, height * item.tall, item.radius * scale, NEAR, time, scale)
        })
        dust.draw(context)
        grains.draw(context)

        const shift = drift * 24
        drawBelow(context, viewport, height * 0.8, () => frontDune.draw(context, viewport, shift))
        for (let index = 0; index < 4; index += 1) {
          const x = width * [0.17, 0.42, 0.7, 0.94][index]
          blowSand(context, wisp, x, frontY(viewport, x) + 2, 1.25 * scale, time * 1.1, index + 11)
        }
        drawThumper(context, viewport, thump, time, scale)
        const spacing = (1500 * scale) / width
        nomads.forEach((nomad) => {
          // Passo quebrado: arrasta, para e retoma.
          const walked = time * 0.021 + Math.sin(time * 0.9 + nomad.phase) * 0.006 + Math.sin(time * 2.3 + nomad.phase * 2) * 0.0022
          const place = 1.15 - wrap(walked - nomad.offset * spacing + 0.76, 1.3)
          const x = place * width
          drawNomad(context, x, frontY(viewport, x) + 5 * scale, 118 * scale * nomad.size, walked * width / scale / 11 + nomad.phase, time + nomad.phase, nomad.index)
        })
        drawBaby(context, viewport, babyAge, time, scale)

        for (let index = 0; index < 7; index += 1) {
          const speed = 0.07 + (index % 3) * 0.035 + storm * 0.02
          const x = (wrap(index * 0.37 + time * speed, 1.5) - 0.25) * width
          const y = height * (0.3 + ((index * 0.23) % 0.68)) + Math.sin(time * 0.7 + index) * 18
          wisp(context, x, y, 2.6 * scale, -0.05, 0.13 + storm * 0.22)
        }
        spice.draw(context, viewport)
      },
    }
  },
}

/* ── Paisagem ── */

function farCrests({ width, height }: LivingSceneViewport): Point[] {
  return [[0.13, 0.535], [0.36, 0.565], [0.6, 0.54], [0.86, 0.555]].map(([x, y]) => [x * width, height * 0.645 - Math.min((0.645 - y) * height, width * 0.11)])
}

function middleCrests({ width, height }: LivingSceneViewport): Point[] {
  return [[0.04, 0.655], [0.32, 0.68], [0.9, 0.64]].map(([x, y]) => [x * width, height * 0.775 - Math.min((0.775 - y) * height, width * 0.16)])
}

function frontY({ width, height }: LivingSceneViewport, x: number) {
  const u = x / width
  return height * (0.885 - 0.035 * Math.sin(u * 5.2 + 0.5) - 0.018 * Math.sin(u * 9.4 + 2))
}

function thumperX({ width }: LivingSceneViewport) {
  return width * 0.085
}

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  const scale = viewportScale({ width, height, dpr: 1, density: 1 })
  fillGradient(context, -20, 0, width + 40, height * 0.68, [[0, '#2b1426'], [0.25, '#5c2529'], [0.55, '#b4532c'], [0.8, '#ec9a4c'], [1, '#ffd595']])
  for (let index = 0; index < 90; index += 1) {
    const x = wrap(Math.sin(index * 91.7) * 4375.85) * width
    const y = wrap(Math.sin(index * 37.1) * 9135.4) * height * 0.24
    context.fillStyle = `rgba(255,232,206,${0.65 * (1 - y / (height * 0.25))})`
    context.fillRect(x, y, 1.6, 1.6)
  }
  drawMoon(context, width * 0.74, height * 0.2, 88 * scale, '#f3c394', 5)
  drawMoon(context, width * 0.57, height * 0.105, 30 * scale, '#e2a690', 2)
  // Faixas de nuvem de areia, iluminadas por baixo.
  for (let index = 0; index < 13; index += 1) {
    const y = height * (0.2 + index * 0.028)
    const x = width * wrap(index * 0.37 + 0.1)
    context.save()
    context.translate(x, y)
    context.scale(1, 0.05 + (index % 3) * 0.018)
    const radius = width * (0.24 + (index % 4) * 0.07)
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius)
    const color = index % 3 ? '#ffb268' : '#8a3a2c'
    gradient.addColorStop(0, withAlpha(color, 0.5))
    gradient.addColorStop(1, withAlpha(color, 0))
    context.fillStyle = gradient
    context.fillRect(-radius, -radius, radius * 2, radius * 2)
    context.restore()
  }
}

function drawMoon(context: Context, x: number, y: number, radius: number, color: string, craters: number) {
  drawGlow(context, x, y, radius * 2.3, color, 0.3)
  context.save()
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.clip()
  const gradient = context.createRadialGradient(x - radius * 0.7, y + radius * 0.5, radius * 0.2, x - radius * 0.4, y + radius * 0.3, radius * 1.7)
  gradient.addColorStop(0, withAlpha('#ffe9c6', 0.95))
  gradient.addColorStop(0.42, withAlpha(color, 0.85))
  gradient.addColorStop(1, 'rgba(92,40,48,0.75)')
  context.fillStyle = gradient
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  for (let index = 0; index < craters * 2; index += 1) {
    const angle = index * 2.4
    const reach = radius * (0.2 + (index % 4) * 0.2)
    context.fillStyle = 'rgba(120,58,48,0.22)'
    context.beginPath()
    context.ellipse(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, radius * (0.09 + (index % 3) * 0.07), radius * (0.07 + (index % 3) * 0.05), angle, 0, TAU)
    context.fill()
  }
  context.restore()
}

/** Duna em meia-lua: encosta clara a barlavento, face escura em S do outro lado. */
function paintDune(context: Context, x: number, y: number, left: number, right: number, base: number, light: string, body: string, dark: string, deep: string) {
  const tall = base - y
  const lit = context.createLinearGradient(x - left, 0, x + right * 0.2, 0)
  lit.addColorStop(0, body)
  lit.addColorStop(0.75, light)
  lit.addColorStop(1, light)
  context.fillStyle = lit
  context.beginPath()
  context.moveTo(x - left, base)
  context.bezierCurveTo(x - left * 0.55, base - tall * 0.12, x - left * 0.3, y + tall * 0.06, x, y)
  context.bezierCurveTo(x + right * 0.2, y + tall * 0.16, x + right * 0.45, base - tall * 0.2, x + right, base)
  context.closePath()
  context.fill()
  context.save()
  context.clip()
  context.strokeStyle = withAlpha(body, 0.6)
  context.lineWidth = Math.max(0.7, tall * 0.006)
  for (let line = 1; line < 20; line += 1) {
    const depth = line / 20
    context.beginPath()
    for (let step = 0; step <= 16; step += 1) {
      const px = x - left + (left + right * 0.5) * (step / 16)
      const py = y + tall * depth ** 0.8 + Math.sin(step * 0.9 + line * 0.7) * tall * 0.014 + (step / 16) * tall * 0.12
      if (step) context.lineTo(px, py)
      else context.moveTo(px, py)
    }
    context.stroke()
  }
  context.restore()
  const shadow = context.createLinearGradient(0, y, 0, base)
  shadow.addColorStop(0, dark)
  shadow.addColorStop(1, deep)
  context.fillStyle = shadow
  context.beginPath()
  context.moveTo(x, y)
  context.bezierCurveTo(x + right * 0.2, y + tall * 0.16, x + right * 0.45, base - tall * 0.2, x + right, base)
  context.lineTo(x - left * 0.16, base)
  context.bezierCurveTo(x + right * 0.3, base - tall * 0.32, x - left * 0.14, y + tall * 0.42, x, y)
  context.fill()
  context.strokeStyle = 'rgba(255,238,204,0.75)'
  context.lineWidth = Math.max(1, tall * 0.012)
  context.beginPath()
  context.moveTo(x - left * 0.5, base - tall * 0.24)
  context.bezierCurveTo(x - left * 0.34, base - tall * 0.5, x - left * 0.2, y + tall * 0.04, x, y)
  context.stroke()
}

function paintFarDunes(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  context.fillStyle = 'rgba(196,104,62,0.75)'
  ridgePath(context, width + 40, height * 0.6, height * 0.05, 3.2, 1.3, -40)
  context.fill()
  fillGradient(context, -40, height * 0.585, width + 80, height * 0.42, [[0, '#f0b06c'], [0.35, '#d98c50'], [1, '#a85f38']])
  farCrests(viewport).forEach(([x, y], index) => {
    paintDune(context, x, y, width * (0.17 + (index % 2) * 0.05), width * 0.15, height * 0.645, '#ffcf8c', '#e39a58', '#b56840', '#cf8a52')
  })
  fillGradient(context, -40, height * 0.5, width + 80, height * 0.16, [[0, 'rgba(255,206,140,0)'], [0.6, 'rgba(255,200,134,0.4)'], [1, 'rgba(255,200,134,0)']])
}

function paintMiddleDunes(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  fillGradient(context, -60, height * 0.735, width + 120, height * 0.27, [[0, 'rgba(214,138,78,0)'], [0.14, '#d48a4e'], [0.5, '#bd7440'], [1, '#8a4c2c']])
  const spans = [[0.24, 0.24], [0.22, 0.24], [0.34, 0.2]]
  middleCrests(viewport).forEach(([x, y], index) => {
    paintDune(context, x, y, width * spans[index][0], width * spans[index][1], height * 0.775, '#f6b870', '#c97e46', '#7c3f29', '#9c5836')
  })
  context.lineWidth = 1.4
  for (let line = 0; line < 16; line += 1) {
    const y = height * (0.772 + line * 0.012)
    context.strokeStyle = line % 2 ? 'rgba(255,204,140,0.2)' : 'rgba(96,44,26,0.16)'
    context.beginPath()
    for (let x = -60; x <= width + 60; x += 16) context.lineTo(x, y + Math.sin(x * 0.012 + line * 1.4) * 4 + Math.sin(x * 0.031 + line) * 2)
    context.stroke()
  }
}

function paintFrontDune(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const outline = () => {
    context.beginPath()
    context.moveTo(-80, height)
    for (let x = -80; x <= width + 88; x += 8) context.lineTo(x, frontY(viewport, x))
    context.lineTo(width + 88, height)
    context.closePath()
  }
  outline()
  const gradient = context.createLinearGradient(0, height * 0.82, 0, height)
  gradient.addColorStop(0, '#b0683a')
  gradient.addColorStop(0.3, '#7d4127')
  gradient.addColorStop(1, '#3c1c14')
  context.fillStyle = gradient
  context.fill()
  context.save()
  context.clip()
  for (let line = 0; line < 18; line += 1) {
    context.strokeStyle = line % 2 ? 'rgba(255,190,120,0.16)' : 'rgba(40,14,8,0.25)'
    context.lineWidth = 1.2 + line * 0.14
    context.beginPath()
    for (let x = -80; x <= width + 88; x += 14) context.lineTo(x, frontY(viewport, x) + 7 + line * 8.5 + Math.sin(x * 0.02 + line * 1.1) * (2 + line * 0.3))
    context.stroke()
  }
  context.restore()
  context.strokeStyle = 'rgba(255,222,170,0.9)'
  context.lineWidth = 2.4
  context.beginPath()
  for (let x = -80; x <= width + 88; x += 8) context.lineTo(x, frontY(viewport, x))
  context.stroke()
}

type Sprite = ReturnType<typeof createSprite>

function blowSand(context: Context, wisp: Sprite, x: number, y: number, scale: number, time: number, seed: number) {
  for (let index = 0; index < 6; index += 1) {
    const progress = wrap(time * (0.26 + (index % 3) * 0.05) + index / 6 + seed * 0.31)
    const lift = Math.sin(progress * 3 + time * 0.8 + seed) * 6 - progress * 30
    wisp(context, x + (progress * 210 + 24) * scale, y + lift * scale, scale * (0.45 + progress * 0.85), -0.12 + progress * 0.1, Math.sin(progress * Math.PI) * 0.62)
  }
}

/* ── Vermes ── */

function mix(from: string, to: string, amount: number) {
  const a = parseInt(from.slice(1), 16)
  const b = parseInt(to.slice(1), 16)
  const channel = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, amount))
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`
}

/** Corpo couraçado: placas sobrepostas, luz por cima e pontos de brilho nos flancos. */
function drawBody(context: Context, spine: readonly Point[], radius: (index: number) => number, tone: WormTone, slide: number, up: number, pulse: number) {
  const plated = (index: number) => radius(index) * (0.94 + 0.1 * wrap(index / 4 + slide))
  tubePath(context, spine, plated)
  context.fillStyle = tone.dark
  context.fill()
  for (let layer = 1; layer <= 6; layer += 1) {
    const height = layer / 6
    tubePath(context, spine, radius, up * height * 0.56, 0.93 - height * 0.72)
    context.fillStyle = mix(height < 0.5 ? tone.dark : tone.mid, height < 0.5 ? tone.mid : tone.light, height < 0.5 ? height * 2 : height * 2 - 1)
    context.fill()
  }
  for (let index = 1; index < spine.length - 1; index += 1) {
    const phase = wrap(index / 4 + slide)
    if (phase >= 0.25 && (phase < 0.5 || phase >= 0.75)) continue
    const [x, y] = spine[index]
    const angle = Math.atan2(spine[index + 1][1] - spine[index - 1][1], spine[index + 1][0] - spine[index - 1][0])
    const thick = radius(index)
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.strokeStyle = phase < 0.25 ? tone.seam : withAlpha(tone.seam, 0.35)
    context.lineWidth = thick * (phase < 0.25 ? 0.1 : 0.05)
    context.beginPath()
    context.ellipse(0, 0, thick * 0.36, thick * 0.88, 0, -Math.PI / 2, Math.PI / 2)
    context.stroke()
    if (phase >= 0.25) {
      context.restore()
      continue
    }
    context.strokeStyle = withAlpha(tone.rim, 0.5)
    context.lineWidth = thick * 0.05
    context.beginPath()
    if (up > 0) context.ellipse(-thick * 0.1, 0, thick * 0.36, thick * 0.9, 0, -Math.PI / 2, 0.1)
    else context.ellipse(-thick * 0.1, 0, thick * 0.36, thick * 0.9, 0, -0.1, Math.PI / 2)
    context.stroke()
    context.fillStyle = withAlpha(tone.glow, 0.45 + 0.4 * Math.sin(pulse - index * 0.35))
    context.beginPath()
    context.ellipse(thick * 0.14, up * thick * 0.3, thick * 0.05, thick * 0.12, 0, 0, TAU)
    context.fill()
    context.restore()
  }
  tubePath(context, spine, plated, up * 0.95, 0.045)
  context.fillStyle = tone.rim
  context.fill()
}

/** Boca vista quase de lado, com coroa de dentes e bigodes sensoriais. */
function drawHead(context: Context, x: number, y: number, angle: number, radius: number, tone: WormTone, open: number, time: number) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.lineCap = 'round'
  for (let index = 0; index < 5; index += 1) {
    const side = (index - 2) / 2
    const wave = Math.sin(time * 3 + index) * 0.25
    context.strokeStyle = index % 2 ? tone.mid : tone.light
    context.lineWidth = radius * 0.09
    context.beginPath()
    context.moveTo(-radius * 0.15, side * radius * 0.95)
    context.quadraticCurveTo(radius * 0.6, side * radius * (1.3 + wave), radius * (0.95 + wave * 0.4), side * radius * (0.9 + wave))
    context.stroke()
  }
  const wide = radius * (0.3 + open * 0.2)
  context.fillStyle = tone.light
  context.beginPath()
  context.ellipse(0, 0, wide * 1.35, radius * 1.12, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#1c0a0a'
  context.beginPath()
  context.ellipse(radius * 0.08, 0, wide, radius * 0.88, 0, 0, TAU)
  context.fill()
  drawGlow(context, 0, 0, radius * 0.75, tone.glow, 0.35)
  context.fillStyle = '#ffe6c0'
  context.beginPath()
  for (let index = 0; index < 18; index += 1) {
    const turn = (index / 18) * TAU
    const tip = 0.52
    context.moveTo(radius * 0.08 + Math.cos(turn - 0.12) * wide, Math.sin(turn - 0.12) * radius * 0.88)
    context.lineTo(radius * 0.08 + Math.cos(turn) * wide * tip, Math.sin(turn) * radius * 0.88 * tip)
    context.lineTo(radius * 0.08 + Math.cos(turn + 0.12) * wide, Math.sin(turn + 0.12) * radius * 0.88)
  }
  context.fill()
  context.restore()
}

/** Salto em arco de `from` a `to`; a areia escorre do corpo inteiro. */
function drawArc(context: Context, fall: Sprite, viewport: LivingSceneViewport, progress: number, from: number, to: number, ground: number, tall: number, radius: number, tone: WormTone, time: number, scale: number) {
  const { width } = viewport
  const length = 1.12
  const head = progress * (1.12 + length)
  const steps = 72
  const span = (to - from) * width
  const place = (u: number): Point => [from * width + span * (u + Math.sin(u * TAU) * 0.035), ground + radius * 1.5 - (tall + radius * 1.5) * (4 * u * (1 - u)) ** 0.8]
  const spine: Point[] = []
  for (let index = 0; index <= steps; index += 1) {
    const u = head - length + (index / steps) * length
    if (u > -0.01 && u < 1.01) spine.push(place(clamp(u)))
  }
  if (spine.length < 4) return
  const visibleHead = head < 1
  const first = head - length > 0 ? 0 : Math.round(((length - head) / length) * steps)
  const thickness = (index: number) => {
    const body = (index + first) / steps
    return radius * (0.16 + 0.84 * smoothstep(body * 2.6)) * (body > 0.94 ? 1 - (body - 0.94) * 1.6 : 1)
  }
  context.save()
  context.beginPath()
  context.rect(-100, -200, width + 200, ground + 200)
  context.clip()
  drawBody(context, spine, thickness, tone, first / 4, span > 0 ? 1 : -1, time * 2)
  if (visibleHead) {
    const tip = spine[spine.length - 1]
    const before = spine[spine.length - 3]
    drawHead(context, tip[0], tip[1], Math.atan2(tip[1] - before[1], tip[0] - before[0]), radius * 0.92, tone, 0.6 + 0.4 * Math.sin(time * 2.2), time)
  }
  context.restore()

  const count = Math.min(26, spine.length)
  for (let index = 0; index < count; index += 1) {
    const [x, y] = spine[Math.floor((index / count) * spine.length)]
    const phase = wrap(time * 0.62 + index * 0.377)
    const drop = phase * phase * (ground - y) * 0.8
    const fresh = 1 - smoothstep((progress - 0.55) * 2.4)
    fall(context, x + Math.sin(index * 7.1) * radius * 0.7, y + radius * 0.6 + drop, (radius / 58) * (0.7 + phase * 0.7), 0, Math.sin(phase * Math.PI) * 0.75 * (0.25 + fresh * 0.75), 1.4)
  }
  const boil = (x: number, strength: number) => {
    if (strength <= 0) return
    for (let index = 0; index < 7; index += 1) {
      const phase = wrap(time * 0.42 + index / 7)
      drawGlow(context, x + Math.sin(index * 5.3) * radius * (1 + phase * 1.6), ground - phase * radius * 1.5, radius * (0.7 + phase), index % 2 ? SAND : '#ffcf92', 0.6 * Math.sin(phase * Math.PI) * strength, false)
    }
  }
  const leaving = clamp(progress * 12) * clamp((length + 0.05 - head) * 6)
  const entering = clamp((head - 0.92) * 9) * clamp((1 - progress) * 9)
  if (tone === NEAR) {
    drawMound(context, place(0)[0], ground - 4 * scale, radius * 3.5, radius * 0.75 * leaving, scale)
    drawMound(context, place(1)[0], ground - 4 * scale, radius * 3.5, radius * 0.75 * entering, scale)
  }
  boil(place(0)[0], leaving)
  boil(place(1)[0], entering)
  if (scale > 0) drawGlow(context, from * width + span / 2, ground, Math.abs(span) * 0.5, '#ffbe78', 0.16 * Math.sin(progress * Math.PI))
}

/** Areia empurrada para fora em volta de um corpo. */
function drawMound(context: Context, x: number, ground: number, half: number, tall: number, scale: number) {
  if (tall < 1) return
  const gradient = context.createLinearGradient(0, ground - tall, 0, ground + 34 * scale)
  gradient.addColorStop(0, '#ffd092')
  gradient.addColorStop(0.5, '#d99654')
  gradient.addColorStop(0.7, '#cd8649')
  gradient.addColorStop(1, 'rgba(206,132,76,0)')
  const points: Point[] = [[x - half * 1.1, ground + 32 * scale]]
  for (let index = 0; index <= 14; index += 1) {
    const u = index / 7 - 1
    points.push([x + u * half, ground + 14 * scale - (1 - u * u) ** 1.3 * tall * (1.15 + 0.14 * Math.sin(index * 2.3))])
  }
  points.push([x + half * 1.1, ground + 32 * scale])
  fillSoft(context, gradient, points)
}

/** Boca gigante de frente, subindo devagar da areia. */
function drawMaw(context: Context, fall: Sprite, viewport: LivingSceneViewport, age: number, time: number, scale: number) {
  if (age < 0 || age > 12.5) return
  const { width, height } = viewport
  const rise = envelope(age, 3.8, 4.8, 3.4)
  const radius = Math.min(118 * scale, width * 0.2)
  const x = width * 0.605
  const ground = height * 0.735
  const y = ground + radius * 1.5 - rise * radius * 3.05 + Math.sin(time * 1.1) * 4 * scale
  const breathe = 1 + Math.sin(time * 1.4) * 0.035

  context.save()
  context.beginPath()
  context.rect(0, 0, width, ground - 6 * scale)
  context.clip()
  const trunk = context.createLinearGradient(x - radius, 0, x + radius, 0)
  trunk.addColorStop(0, '#c98050')
  trunk.addColorStop(0.3, '#8d4a2e')
  trunk.addColorStop(1, '#3b1a16')
  context.fillStyle = trunk
  context.beginPath()
  context.moveTo(x - radius * 1.02, y)
  context.quadraticCurveTo(x - radius * 1.02, y + radius * 2, x - radius * 1.28, y + radius * 4)
  context.lineTo(x + radius * 1.28, y + radius * 4)
  context.quadraticCurveTo(x + radius * 1.02, y + radius * 2, x + radius * 1.02, y)
  context.fill()
  for (let ring = 0; ring < 8; ring += 1) {
    const ry = y + radius * (0.55 + ring * 0.36)
    context.strokeStyle = '#2c120e'
    context.lineWidth = radius * 0.05
    context.beginPath()
    context.ellipse(x, ry, radius * (0.98 + ring * 0.015), radius * 0.6, 0, 0.12, Math.PI - 0.12)
    context.stroke()
    context.strokeStyle = 'rgba(255,196,130,0.5)'
    context.lineWidth = radius * 0.02
    context.beginPath()
    context.ellipse(x, ry + radius * 0.05, radius * (0.98 + ring * 0.015), radius * 0.6, 0, 1.6, Math.PI - 0.12)
    context.stroke()
  }

  context.translate(x, y)
  context.scale(breathe, breathe * 0.96)
  for (let ring = 0; ring < 2; ring += 1) {
    const plates = 17
    for (let index = 0; index < plates; index += 1) {
      const turn = ((index + ring * 0.5) / plates) * TAU
      const lit = 0.5 + 0.5 * Math.cos(turn - Math.PI * 1.2)
      const half = (Math.PI / plates) * 1.25
      const outer = radius * (1.2 - ring * 0.1 + 0.03 * Math.sin(index * 5.1))
      const inner = radius * 0.86
      const color = mix(ring ? '#4a2219' : '#2e1411', ring ? '#eba86c' : '#a8603a', lit)
      fillPolygon(context, color, [
        [Math.cos(turn - half) * inner, Math.sin(turn - half) * inner],
        [Math.cos(turn - half * 0.8) * outer * 0.92, Math.sin(turn - half * 0.8) * outer * 0.92],
        [Math.cos(turn) * outer, Math.sin(turn) * outer],
        [Math.cos(turn + half * 0.8) * outer * 0.92, Math.sin(turn + half * 0.8) * outer * 0.92],
        [Math.cos(turn + half) * inner, Math.sin(turn + half) * inner],
      ])
      context.strokeStyle = 'rgba(38,14,10,0.55)'
      context.lineWidth = radius * 0.012
      context.stroke()
    }
  }
  const throat = context.createRadialGradient(0, 0, radius * 0.05, 0, 0, radius)
  throat.addColorStop(0, '#0a0406')
  throat.addColorStop(0.45, '#2c0d0f')
  throat.addColorStop(0.8, '#74301f')
  throat.addColorStop(1, '#b8683f')
  context.fillStyle = throat
  context.beginPath()
  context.arc(0, 0, radius * 0.94, 0, TAU)
  context.fill()
  for (let ring = 0; ring < 4; ring += 1) {
    const outer = radius * (0.92 - ring * 0.2)
    const teeth = 26 - ring * 4
    const turn = time * (ring % 2 ? -0.16 : 0.12) + ring
    context.fillStyle = ['#ffedcf', '#eec698', '#b98060', '#7a4a40'][ring]
    context.beginPath()
    for (let tooth = 0; tooth < teeth; tooth += 1) {
      const angle = (tooth / teeth) * TAU + turn
      const half = (Math.PI / teeth) * 0.72
      const tip = outer - radius * (0.24 - ring * 0.025)
      context.moveTo(Math.cos(angle - half) * outer, Math.sin(angle - half) * outer)
      context.lineTo(Math.cos(angle + 0.05) * tip, Math.sin(angle + 0.05) * tip)
      context.lineTo(Math.cos(angle + half) * outer, Math.sin(angle + half) * outer)
    }
    context.fill()
  }
  drawGlow(context, 0, 0, radius * (0.62 + 0.08 * Math.sin(time * 2)), '#58c8ea', 0.6)
  context.restore()

  const heap = clamp(rise * 1.6)
  drawMound(context, x, ground, radius * 2.1, radius * 0.5 * heap, scale)

  const pour = 0.3 + 0.7 * Math.sin(Math.min(1, age / 10) * Math.PI)
  for (let index = 0; index < 18; index += 1) {
    const phase = wrap(time * 0.55 + index * 0.31)
    const side = Math.sin(index * 4.7)
    const top = y + Math.sqrt(1 - side * side) * radius * 0.8
    if (top + phase * phase * radius * 2 < ground) fall(context, x + side * radius * 1.05, top + phase * phase * radius * 2, scale * (0.8 + phase * 0.7), 0, Math.sin(phase * Math.PI) * 0.8 * pour)
  }
  for (let index = 0; index < 18; index += 1) {
    const phase = wrap(time * 0.36 + index / 18)
    drawGlow(context, x + Math.sin(index * 3.9) * radius * (1.2 + phase * 0.7), ground + 10 * scale - phase * radius * 0.7, radius * (0.5 + phase * 0.5), index % 2 ? SAND : '#ffcf92', 0.65 * Math.sin(phase * Math.PI) * clamp(age) * clamp((12.5 - age) / 2), false)
  }
}

/** Alguém de pé no dorso de um verme que corta a areia, segurando as cordas. */
function drawRider(context: Context, dust: ReturnType<typeof createPuffs>, viewport: LivingSceneViewport, time: number, scale: number, random: () => number) {
  const { width, height } = viewport
  const progress = wrap(time / 26 + 0.56)
  if (progress > 0.82) return
  const radius = 40 * scale
  const length = 560 * scale
  const ground = height * 0.765
  const headX = width + 80 * scale - (progress / 0.82) * (width + length + 160 * scale)
  const spine: Point[] = []
  const steps = 60
  for (let index = 0; index <= steps; index += 1) {
    const back = 1 - index / steps
    const wave = Math.sin(back * 7.5 + time * 2.4) * 13 * scale
    spine.push([headX + back * length, ground + 4 * scale + wave * (0.4 + back) - (1 - back) ** 5 * 42 * scale + back ** 4 * 34 * scale])
  }
  context.save()
  context.beginPath()
  context.rect(-100, 0, width + 200, ground + 10 * scale)
  context.clip()
  drawBody(context, spine, (index) => radius * (0.35 + 0.65 * smoothstep((index / steps) * 3)), NEAR, 0, -1, time * 2)
  const tip = spine[steps]
  drawHead(context, tip[0], tip[1], Math.atan2(tip[1] - spine[steps - 3][1], tip[0] - spine[steps - 3][0]), radius * 0.92, NEAR, 0.4 + 0.3 * Math.sin(time * 2), time)
  context.restore()
  const wake = context.createLinearGradient(0, ground - 14 * scale, 0, ground + 26 * scale)
  wake.addColorStop(0, '#f6bd7c')
  wake.addColorStop(0.4, '#d08c4f')
  wake.addColorStop(1, 'rgba(200,128,74,0)')
  const banks: Point[] = [[headX - 70 * scale, ground + 24 * scale]]
  for (let index = 0; index <= 22; index += 1) {
    banks.push([headX - 40 * scale + (index / 22) * (length + 60 * scale), ground + (2 - Math.sin((index / 22) * Math.PI) * 10 + Math.sin(index * 1.9 - time * 4) * 4) * scale])
  }
  banks.push([headX + length + 60 * scale, ground + 24 * scale])
  fillSoft(context, wake, banks)
  for (let index = 0; index < 12; index += 1) {
    const phase = wrap(time * 0.8 + index / 12)
    drawGlow(context, headX + ((index / 12) * length + phase * 80 * scale), ground + 8 * scale - phase * 20 * scale, (24 + phase * 34) * scale, index % 2 ? SAND : '#ffcf92', 0.6 * Math.sin(phase * Math.PI), false)
  }
  if (random() < 0.05) dust.emit(headX, ground, -50 * scale, -60 * scale, 22 * scale, SAND)

  const seat = spine[Math.round(steps * 0.78)]
  const x = seat[0]
  const y = seat[1] - radius * 0.92
  const size = 74 * scale
  const lean = 0.2 + Math.sin(time * 1.7) * 0.07
  context.strokeStyle = '#2a120e'
  context.lineWidth = 1.8 * scale
  const hands: Point = [x - size * 0.24, y - size * 0.52]
  ;[0.95, 0.9].forEach((where, index) => {
    const anchor = spine[Math.round(steps * where)]
    context.beginPath()
    context.moveTo(hands[0], hands[1] + index * 4 * scale)
    context.quadraticCurveTo((hands[0] + anchor[0]) / 2, hands[1] + size * (0.3 + 0.05 * Math.sin(time * 5 + index)), anchor[0], anchor[1] - radius * 0.9)
    context.stroke()
  })
  drawCloaked(context, x, y, size, -1, lean, 0.42, -0.46, time * 1.5, 1.6, hands)
}

/** Onda de areia que anda sozinha, com faíscas de eletricidade estática. */
function drawRidge(context: Context, viewport: LivingSceneViewport, time: number, scale: number) {
  const { width, height } = viewport
  const progress = wrap(time / 19 + 0.42)
  const x = lerp(-0.1, 1.35, progress) * width
  const y = height * 0.83
  const points: Point[] = [[x + 96 * scale, y + 14 * scale]]
  for (let index = 0; index <= 26; index += 1) {
    const back = index / 26
    const bump = Math.exp(-back * 2.6) * (0.72 + 0.28 * Math.cos(back * 30 - time * 7))
    points.push([x + (40 - back * 480) * scale, y - 78 * scale * bump])
  }
  points.push([x - 480 * scale, y + 14 * scale])
  const gradient = context.createLinearGradient(0, y - 74 * scale, 0, y + 14 * scale)
  gradient.addColorStop(0, '#ffcf8c')
  gradient.addColorStop(0.3, '#cf8449')
  gradient.addColorStop(0.75, '#7c4129')
  gradient.addColorStop(1, 'rgba(140,78,44,0)')
  fillSoft(context, gradient, points)
  for (let index = 0; index < 12; index += 1) {
    const phase = wrap(time * 0.7 + index / 12)
    drawGlow(context, x + (30 - (index / 12) * 330 - phase * 60) * scale, y - (26 + phase * 40) * scale * Math.exp(-index / 14), (20 + phase * 40) * scale, index % 2 ? SAND : '#ffd9a2', 0.6 * Math.sin(phase * Math.PI), false)
  }
  const charge = wrap(time * 0.55)
  if (charge < 0.4) {
    const seed = Math.floor(time * 0.55)
    const fade = Math.sin((charge / 0.4) * Math.PI)
    const chance = (value: number) => wrap(Math.sin(value * 12.9 + seed * 78.2) * 4375.5) - 0.5
    context.lineJoin = 'round'
    context.beginPath()
    for (let bolt = 0; bolt < 4; bolt += 1) {
      const start: Point = [x + (34 - bolt * 62) * scale, y - 74 * scale * Math.exp((-bolt * 62) / 185)]
      let [px, py] = start
      context.moveTo(px, py)
      for (let step = 1; step <= 6; step += 1) {
        px += (chance(bolt * 9 + step) * 34 - 9) * scale
        py -= (4 + (chance(bolt * 5 + step * 3) + 0.5) * 15) * scale * (step > 3 ? -0.8 : 1)
        context.lineTo(px, py)
      }
    }
    context.strokeStyle = `rgba(88,200,234,${fade * 0.45})`
    context.lineWidth = 5 * scale
    context.stroke()
    context.strokeStyle = `rgba(228,250,255,${fade * 0.95})`
    context.lineWidth = 1.6 * scale
    context.stroke()
    drawGlow(context, x - 40 * scale, y - 60 * scale, 130 * scale, '#7ed6f0', fade * 0.45)
  }
}

function drawBaby(context: Context, viewport: LivingSceneViewport, age: number, time: number, scale: number) {
  if (age > 3.8) return
  const rise = envelope(age, 0.7, 2.3, 0.6) + Math.sin(Math.min(1, age / 0.9) * Math.PI) * 0.12
  const look = age < 1 ? 0 : Math.sin(clamp((age - 1) / 1.8) * TAU)
  const x = viewport.width * 0.62
  const ground = frontY(viewport, x) + 8 * scale
  const radius = 23 * scale
  const tall = 104 * scale * rise
  const spine: Point[] = []
  for (let index = 0; index <= 24; index += 1) {
    const u = index / 24
    spine.push([x + look * u * u * 26 * scale, ground + 34 * scale - (tall + 34 * scale) * u])
  }
  context.save()
  context.beginPath()
  context.rect(x - 200, 0, 400, ground)
  context.clip()
  drawBody(context, spine, (index) => radius * (1.1 - (index / 24) * 0.18), { ...NEAR, dark: '#8a4a30', mid: '#c98256', light: '#efb27e' }, 0, -1, time * 3)
  const [headX, headY] = spine[24]
  context.fillStyle = '#efb27e'
  context.beginPath()
  context.arc(headX, headY, radius * 1.06, 0, TAU)
  context.fill()
  const face = headX + look * radius * 0.42
  context.fillStyle = '#4a1c18'
  context.beginPath()
  context.ellipse(face, headY + radius * 0.38, radius * 0.3, radius * (0.24 + 0.08 * Math.sin(time * 5)), 0, 0, TAU)
  context.fill()
  const blink = wrap(age * 0.7) > 0.92 ? 0.12 : 1
  for (const side of [-1, 1]) {
    context.fillStyle = '#fff8ea'
    context.beginPath()
    context.ellipse(face + side * radius * 0.42, headY - radius * 0.2, radius * 0.3, radius * 0.34 * blink, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#1a0d10'
    context.beginPath()
    context.ellipse(face + side * radius * 0.42 + look * radius * 0.12, headY - radius * 0.18, radius * 0.16, radius * 0.2 * blink, 0, 0, TAU)
    context.fill()
  }
  context.restore()
  for (let index = 0; index < 5; index += 1) {
    drawGlow(context, x + (index - 2) * 17 * scale, ground, (19 + Math.sin(time * 4 + index) * 4) * scale, SAND, 0.75 * clamp(rise * 2), false)
  }
}

/* ── Gente e máquinas ── */

/** Figura encapuzada: pernas curtas à mostra e manto batendo ao vento. */
function drawCloaked(context: Context, x: number, y: number, size: number, facing: number, lean: number, front: number, back: number, time: number, wind: number, hand?: Point) {
  context.save()
  context.translate(x, y)
  context.scale(facing, 1)
  const hipY = -size * 0.42
  ;[back, front].forEach((step, index) => {
    const footX = step * size * 0.36
    const footY = -Math.max(0, index ? -Math.sin(step * 3) : Math.sin(step * 3)) * size * 0.02
    const [kneeX, kneeY] = joint(0, hipY, footX, footY - size * 0.03, size * 0.22, size * 0.22, -1)
    const color = index ? '#3b2018' : '#2a1512'
    taper(context, color, 0, hipY, size * 0.06, kneeX, kneeY, size * 0.045)
    taper(context, color, kneeX, kneeY, size * 0.045, footX, footY - size * 0.03, size * 0.03)
    taper(context, '#1c0e0c', footX, footY - size * 0.022, size * 0.026, footX + size * 0.07, footY - size * 0.018, size * 0.018)
  })
  const flap = (offset: number) => Math.sin(time * 5.2 + offset) * size * 0.05 * wind
  const tilt = (amount: number) => Math.sin(lean) * size * amount
  const cloth = context.createLinearGradient(size * 0.16, 0, -size * 0.4, 0)
  cloth.addColorStop(0, '#e2985e')
  cloth.addColorStop(0.26, '#8a4d32')
  cloth.addColorStop(0.7, '#4c281d')
  cloth.addColorStop(1, '#2c1512')
  fillSoft(context, cloth, [
    [tilt(0.9) + size * 0.02, -size * 1.02],
    [tilt(0.88) + size * 0.1, -size * 0.93],
    [tilt(0.8) + size * 0.075, -size * 0.81],
    [tilt(0.6) + size * 0.13, -size * 0.68],
    [tilt(0.3) + size * 0.14, -size * 0.42],
    [size * 0.1 + flap(0) * 0.3, -size * 0.12],
    [-size * 0.06 + flap(1) * 0.5, -size * 0.09],
    [-size * 0.22 + flap(2) * 0.8, -size * 0.13 + flap(3) * 0.4],
    [-size * 0.5 + flap(2.5), -size * 0.24 + flap(3.6)],
    [-size * 0.42 + flap(3), -size * 0.33 + flap(4.1)],
    [-size * 0.2 + flap(3.2) * 0.4, -size * 0.5],
    [tilt(0.6) - size * 0.13, -size * 0.7],
    [tilt(0.8) - size * 0.12, -size * 0.86],
    [tilt(0.9) - size * 0.1, -size * 0.98],
  ])
  context.save()
  context.clip()
  context.strokeStyle = 'rgba(30,12,10,0.5)'
  context.lineWidth = size * 0.018
  context.beginPath()
  for (let fold = 0; fold < 5; fold += 1) {
    context.moveTo(tilt(0.6) - size * 0.05 + fold * size * 0.03, -size * 0.68)
    context.quadraticCurveTo(-size * 0.1 + fold * size * 0.05, -size * 0.4, size * (-0.42 + fold * 0.12) + flap(fold), -size * 0.1)
  }
  context.stroke()
  context.restore()
  context.fillStyle = '#1a0b0c'
  context.beginPath()
  context.ellipse(tilt(0.88) + size * 0.04, -size * 0.905, size * 0.038, size * 0.066, 0.12, 0, TAU)
  context.fill()
  const neckX = tilt(0.72)
  fillSoft(context, '#b04a30', [
    [neckX + size * 0.1, -size * 0.81],
    [neckX + size * 0.07, -size * 0.74],
    [neckX - size * 0.12, -size * 0.76],
    [neckX - size * 0.3, -size * 0.76 + flap(1.2)],
    [neckX - size * 0.52, -size * 0.78 + flap(2.4) * 1.6],
    [neckX - size * 0.5, -size * 0.84 + flap(2.3) * 1.6],
    [neckX - size * 0.28, -size * 0.83 + flap(1.1)],
    [neckX - size * 0.1, -size * 0.83],
  ])
  context.restore()
  if (hand) {
    taper(context, '#7c452d', x + facing * tilt(0.6), y - size * 0.66, size * 0.042, hand[0], hand[1], size * 0.024)
  }
}

function drawNomad(context: Context, x: number, y: number, size: number, phase: number, time: number, index: number) {
  const step = Math.sin(phase)
  const bob = -Math.abs(Math.cos(phase)) * size * 0.02
  context.fillStyle = 'rgba(40,14,10,0.35)'
  context.beginPath()
  context.ellipse(x + size * 0.3, y + size * 0.01, size * 0.42, size * 0.035, 0.05, 0, TAU)
  context.fill()
  const hand: Point = [x - size * 0.25, y - size * 0.5 + bob]
  if (index % 2 === 0) {
    const plant = step * size * 0.12
    context.strokeStyle = '#2a1512'
    context.lineWidth = size * 0.022
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(x - size * 0.22 - plant, y)
    context.lineTo(x - size * 0.27 + plant * 0.4, y - size * 0.98)
    context.stroke()
    if (index === 0) drawGlow(context, x - size * 0.27 + plant * 0.4, y - size, size * 0.24, '#7ed6f0', 0.75)
  }
  drawCloaked(context, x, y + bob, size, -1, 0.16 + Math.sin(phase * 2) * 0.03, step * 0.62, -step * 0.62, time, 1, hand)
}

/** Bate-estaca de três pés: o peso sobe devagar e cai de uma vez. */
function drawThumper(context: Context, viewport: LivingSceneViewport, thump: number, time: number, scale: number) {
  const x = thumperX(viewport)
  const y = frontY(viewport, x) + 6 * scale
  const phase = wrap(thump)
  const lift = phase < 0.86 ? smoothstep(phase / 0.86) : 1 - ((phase - 0.86) / 0.14) ** 2
  const wave = wrap(thump)
  for (let ring = 0; ring < 2; ring += 1) {
    const spread = clamp(wave * 1.5 - ring * 0.2)
    context.strokeStyle = `rgba(255,224,170,${(1 - spread) * 0.65 * Number(spread > 0)})`
    context.lineWidth = 3 * scale * (1 - spread * 0.6)
    context.beginPath()
    context.ellipse(x, y, spread * 190 * scale, spread * 26 * scale, 0, 0, TAU)
    context.stroke()
  }
  const tall = 150 * scale
  for (const side of [-1, 1, 0.2]) taper(context, '#2b1613', x, y - tall * 0.5, 5 * scale, x + side * 44 * scale, y + 4 * scale, 3 * scale)
  fillPolygon(context, '#3a2019', [[x - 5 * scale, y], [x - 5 * scale, y - tall], [x + 5 * scale, y - tall], [x + 5 * scale, y]])
  context.fillStyle = '#e09a5c'
  context.fillRect(x - 5 * scale, y - tall, 2 * scale, tall)
  const weight = y - tall * (0.56 + lift * 0.3)
  const metal = context.createLinearGradient(x - 24 * scale, 0, x + 24 * scale, 0)
  metal.addColorStop(0, '#ffc788')
  metal.addColorStop(0.3, '#a05c38')
  metal.addColorStop(1, '#3a1c18')
  fillPolygon(context, metal, [[x - 17 * scale, weight - 15 * scale], [x + 17 * scale, weight - 15 * scale], [x + 24 * scale, weight], [x + 15 * scale, weight + 17 * scale], [x - 15 * scale, weight + 17 * scale], [x - 24 * scale, weight]])
  context.fillStyle = '#8fe4ff'
  context.fillRect(x - 11 * scale, weight - 2 * scale, 22 * scale, 3.4 * scale)
  drawGlow(context, x, weight, 46 * scale, '#58c8ea', 0.35 + lift * 0.45)
  context.save()
  context.translate(x, y - tall)
  context.rotate(time * 1.2)
  context.fillStyle = '#6e3e2a'
  for (let blade = 0; blade < 3; blade += 1) {
    context.rotate(TAU / 3)
    context.fillRect(0, -3 * scale, 22 * scale, 6 * scale)
  }
  context.restore()
}

/** Nave-besouro: casco em semente, élitros abertos e dois pares de asas de membrana. */
function drawFlyer(context: Context, x: number, y: number, scale: number, facing: number, time: number) {
  const beat = Math.sin(time * 15)
  context.save()
  context.translate(x, y + beat * 2.5 * scale)
  context.scale(facing * scale, scale)
  context.rotate(0.05 + Math.sin(time * 1.3) * 0.05)
  const wing = (originX: number, length: number, lift: number, color: string) => {
    context.fillStyle = color
    context.strokeStyle = 'rgba(70,26,20,0.75)'
    context.lineWidth = 1.6
    context.beginPath()
    context.moveTo(originX, -13)
    context.bezierCurveTo(originX - length * 0.05, -20 - lift * length, originX - length * 0.5, -22 - lift * length * 1.15, originX - length * 0.62, -10 - lift * length * 0.75)
    context.bezierCurveTo(originX - length * 0.55, -8 - lift * length * 0.3, originX - length * 0.25, -8, originX - 12, -10)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(originX - 4, -12)
    context.quadraticCurveTo(originX - length * 0.15, -16 - lift * length * 0.7, originX - length * 0.52, -14 - lift * length * 0.86)
    context.stroke()
  }
  wing(34, 118, 0.42 - beat * 0.5, 'rgba(255,190,120,0.4)')
  wing(8, 92, 0.34 + beat * 0.5, 'rgba(255,190,120,0.4)')
  const hull = context.createLinearGradient(0, -22, 0, 20)
  hull.addColorStop(0, '#d98a56')
  hull.addColorStop(0.35, '#7c4030')
  hull.addColorStop(1, '#321718')
  fillSoft(context, hull, [[66, 0], [58, -14], [30, -20], [-6, -18], [-44, -8], [-86, -5], [-92, 0], [-44, 9], [2, 17], [40, 15], [60, 9]])
  fillSoft(context, '#9fe8ff', [[62, -3], [54, -12], [36, -14], [34, -5], [50, 0]])
  context.strokeStyle = '#2a1214'
  context.lineWidth = 3
  context.beginPath()
  for (const leg of [28, 4, -18]) {
    context.moveTo(leg, 12)
    context.lineTo(leg - 12, 24)
    context.lineTo(leg - 26, 22)
  }
  context.stroke()
  wing(42, 126, 0.42 + beat * 0.5, 'rgba(255,220,170,0.6)')
  wing(14, 98, 0.34 - beat * 0.5, 'rgba(255,220,170,0.55)')
  drawGlow(context, -88, 0, 26, '#ff9a4a', 0.8)
  drawGlow(context, 58, 2, 22, '#7ed6f0', 0.8)
  context.restore()
}

function drawFlock(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  context.strokeStyle = 'rgba(70,24,28,0.7)'
  context.lineWidth = 2 * scale
  context.beginPath()
  for (let index = 0; index < 9; index += 1) {
    const x = (wrap(time * 0.012 + index * 0.022 + 0.1, 1.2) - 0.1) * width
    const y = height * (0.33 + Math.sin(index * 2.7) * 0.03) + Math.sin(time * 0.6 + index) * 5
    const flap = Math.sin(time * 5 + index * 1.7) * 5 * scale
    context.moveTo(x - 10 * scale, y - flap)
    context.quadraticCurveTo(x - 4 * scale, y - 3 * scale, x, y)
    context.quadraticCurveTo(x + 4 * scale, y - 3 * scale, x + 10 * scale, y - flap)
  }
  context.stroke()
}
