import { createLayer, createSprite, drawGlow, fillGradient, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createActor, createPuffs, envelope, fillPolygon, fillSoft, joint, taper, type ActorLight, type Point } from './film-kit'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GOLD = '#ffb25c'
const HOT = '#fff0d2'
const DEEP = '#d9581e'
const BLUE = '#6fb7ff'
const TILT = -0.16
const SUIT: ActorLight = { rim: '#ffd9a0', dx: 2.6, dy: -1.4, alpha: 0.95, tint: [[0, 'rgba(255,200,130,0.1)'], [1, 'rgba(10,20,60,0.35)']] }

/** Buraco negro com disco de luz correndo, estação em anel, astronauta e o planeta das ondas. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 20)
    // Faixas curvas de gás: cada uma gira na própria velocidade, mais depressa perto do centro.
    const streaks = Array.from({ length: 150 }, (_, index) => {
      const place = Math.sqrt(random())
      return {
        reach: 1.42 + place * 1.75,
        start: random() * TAU,
        sweep: 0.35 + random() * 1.1,
        wide: 0.018 + random() * 0.05,
        alpha: 0.2 + random() * 0.5,
        color: place < 0.28 ? HOT : place < 0.62 ? GOLD : index % 3 ? DEEP : '#ff8a3c',
      }
    })
    const halo = Array.from({ length: 46 }, () => ({ reach: 1.1 + random() ** 1.5 * 0.55, start: random() * TAU, sweep: 0.4 + random() * 1.1, wide: 0.015 + random() * 0.035, alpha: 0.25 + random() * 0.5 }))
    const stars = Array.from({ length: 240 }, (_, index) => ({ angle: random() * TAU, reach: 1.5 + random() ** 0.8 * 7.5, size: 0.7 + random() * 1.5, phase: random() * TAU, color: index % 9 === 0 ? '#9cc8ff' : index % 7 === 0 ? '#ffd4a0' : '#ffffff' }))
    const falling = Array.from({ length: 26 }, () => ({ angle: random() * TAU, age: random() * 9, speed: 0.8 + random() * 0.5 }))
    const astronaut = createActor(320, 360, 150, 180)
    const spray = createPuffs(70)
    const books = Array.from({ length: 60 }, () => ({ wide: 0.45 + random() * 0.5, tall: 0.55 + random() * 0.4, tone: random(), lean: random() < 0.12 ? 0.18 : 0 }))

    let time = 0
    let flare = 0
    let bend = 99
    let comet = 5
    let slip = 99
    let wave = 4
    let wink = 99

    return {
      resize() {},
      update(delta) {
        time += delta
        flare *= Math.exp(-0.45 * delta)
        bend += delta
        comet += delta
        slip += delta
        wave += delta
        wink += delta
        spray.update(delta)
        falling.forEach((mote) => {
          mote.age += delta * mote.speed * (1 + flare)
          if (mote.age > 9) {
            mote.age -= 9
            mote.angle = random() * TAU
          }
        })
        if (comet > 15) {
          comet = 0
          emitAudioEvent?.({ cue: 'flyby', x: 0.2, intensity: 0.2 })
        }
        if (wave > 19) {
          wave = 0
          emitAudioEvent?.({ cue: 'ocean-accent', x: 0.3, intensity: 0.3 })
        }
      },
      react(moment) {
        if (moment === 'card-open') wink = 0
        if (moment === 'correct') {
          flare = 1
          comet = 0
        }
        if (moment === 'wrong') slip = 0
        if (moment === 'game-end') {
          flare = 1.6
          bend = 0
          comet = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.5 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const upright = height > width
        const holeX = width * (upright ? 0.5 : 0.6) + Math.sin(time * 0.07) * 8
        const holeY = height * (upright ? 0.31 : 0.355) + Math.cos(time * 0.09) * 5
        const radius = Math.min(height * 0.148, width * 0.145)
        const warp = bend < 9 ? envelope(bend, 2, 4, 3) : 0

        sky.draw(context, viewport)
        drawStars(context, stars, viewport, holeX, holeY, radius, time, warp)
        drawPlanets(context, viewport, time, scale)
        if (comet < 6) drawComet(context, viewport, comet / 6, holeX, holeY, radius, scale)

        drawHole(context, holeX, holeY, radius, streaks, halo, falling, time, flare, warp)
        drawShelf(context, viewport, books, time, scale, clamp(flare + (wink < 2 ? 1 - wink / 2 : 0)))
        drawStation(context, width * (upright ? 0.8 : 0.885), height * (upright ? 0.6 : 0.6) + Math.sin(time * 0.4) * 7 * scale, 0.92 * scale, time, flare)

        drawOcean(context, viewport, wave, time, scale, holeX, spray, random)

        const tumble = slip < 4.2 ? smoothstep(slip / 3.6) * TAU : 0
        const floatX = width * (upright ? 0.29 : 0.425) + Math.sin(time * 0.33) * 26 * scale
        const floatY = height * (upright ? 0.655 : 0.665) + Math.sin(time * 0.5) * 14 * scale
        drawTether(context, viewport, floatX, floatY, time, scale, slip)
        astronaut(context, viewport, floatX, floatY, (upright ? 0.86 : 0.94) * scale, 1, SUIT, (target) => {
          target.rotate(-0.16 + Math.sin(time * 0.42) * 0.12 + tumble)
          drawAstronaut(target, time, clamp(flare * 1.4), slip)
        })

        if (warp > 0.01) drawBentLight(context, viewport, holeX, holeY, radius, time, warp)
      },
    }
  },
}

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -20, 0, width + 40, height, [[0, '#04050d'], [0.45, '#0a1024'], [0.7, '#1a1a2e'], [1, '#2a1c1a']])
  const seedy = (index: number, factor: number) => wrap(Math.sin(index * factor) * 4375.85)
  for (let index = 0; index < 34; index += 1) {
    const along = seedy(index, 12.99)
    const x = along * width
    const y = height * (0.78 - along * 0.66) + (seedy(index, 7.7) - 0.5) * height * 0.32
    drawGlow(context, x, y, (0.09 + seedy(index, 3.3) * 0.17) * Math.max(width, height), ['#1f3a78', '#5a2c4a', '#7a4220', '#22305c'][index % 4], 0.3)
  }
  for (let index = 0; index < 700; index += 1) {
    const along = seedy(index, 91.7)
    const band = index % 3 ? height * (0.78 - along * 0.66) + (seedy(index, 37.1) + seedy(index, 17.3) - 1) * height * 0.26 : seedy(index, 53.3) * height
    context.fillStyle = `rgba(${index % 4 ? '232,238,255' : '255,214,170'},${0.16 + seedy(index, 5.1) * 0.5})`
    const size = index % 23 === 0 ? 1.8 : 1
    context.fillRect(along * width, band, size, size)
  }
}

/** Estrelas esticadas em arco em volta do horizonte, como numa lente. */
function drawStars(context: Context, stars: ReadonlyArray<{ angle: number; reach: number; size: number; phase: number; color: string }>, { width, height }: LivingSceneViewport, x: number, y: number, radius: number, time: number, warp: number) {
  context.lineCap = 'round'
  stars.forEach((star) => {
    const pull = 1 / star.reach ** 1.5
    const angle = star.angle + time * (0.006 + pull * 0.09) + warp * (1.6 / star.reach)
    const reach = radius * (star.reach + 1.1 / star.reach)
    const px = x + Math.cos(angle) * reach
    const py = y + Math.sin(angle) * reach
    if (px < -40 || px > width + 40 || py < -40 || py > height * 0.8) return
    const arc = clamp(pull * 0.7 + warp * 0.5 * (1.5 / star.reach + 0.15), 0.004, 1.3)
    context.strokeStyle = withAlpha(star.color, 0.5 + 0.4 * Math.sin(time * 1.2 + star.phase))
    context.lineWidth = star.size
    context.beginPath()
    context.arc(x, y, reach, angle - arc / 2, angle + arc / 2)
    context.stroke()
  })
}

type Streak = { reach: number; start: number; sweep: number; wide: number; alpha: number; color: string }

function drawHole(
  context: Context, x: number, y: number, radius: number, streaks: readonly Streak[],
  halo: ReadonlyArray<{ reach: number; start: number; sweep: number; wide: number; alpha: number }>,
  falling: ReadonlyArray<{ angle: number; age: number }>, time: number, flare: number, warp: number,
) {
  const power = 1 + Math.min(1, flare) * 0.45 + warp * 0.3
  drawGlow(context, x, y, radius * 5.4, '#c8622a', 0.34 * power)
  drawGlow(context, x, y, radius * 3, GOLD, 0.34 * power)
  context.save()
  context.translate(x, y)
  context.rotate(TILT)
  context.lineCap = 'round'
  context.globalCompositeOperation = 'lighter'

  // Luz do disco de trás, curvada por cima e por baixo da sombra.
  const lensed = context.createRadialGradient(0, 0, radius * 1.02, 0, 0, radius * 1.78)
  lensed.addColorStop(0, 'rgba(255,228,180,0.9)')
  lensed.addColorStop(0.14, 'rgba(255,176,92,0.6)')
  lensed.addColorStop(0.5, 'rgba(228,108,40,0.34)')
  lensed.addColorStop(1, 'rgba(160,50,20,0)')
  context.fillStyle = lensed
  context.beginPath()
  context.ellipse(0, -radius * 0.06, radius * 1.78, radius * 1.7, 0, 0, TAU)
  context.fill()
  halo.forEach((arc) => {
    const angle = arc.start + time * (0.95 / arc.reach ** 1.5) * (1 + flare * 0.7)
    context.strokeStyle = withAlpha(arc.reach < 1.3 ? HOT : GOLD, arc.alpha * 0.75 * (0.72 - 0.28 * Math.cos(angle + arc.sweep / 2)))
    context.lineWidth = arc.wide * radius
    context.beginPath()
    context.arc(0, 0, arc.reach * radius, angle, angle + arc.sweep)
    context.stroke()
  })

  const flat = 0.135
  const disc = (front: boolean) => {
    const from = front ? 0 : Math.PI
    // Halo macio do plano do disco.
    context.save()
    context.beginPath()
    context.rect(-radius * 6, front ? 0 : -radius * 2, radius * 12, radius * 2)
    context.clip()
    context.scale(1, flat)
    const body = context.createRadialGradient(0, 0, radius * 1.28, 0, 0, radius * 3.5)
    body.addColorStop(0, 'rgba(255,226,170,0)')
    body.addColorStop(0.07, 'rgba(255,224,170,0.8)')
    body.addColorStop(0.3, 'rgba(255,150,64,0.52)')
    body.addColorStop(0.66, 'rgba(206,82,28,0.34)')
    body.addColorStop(1, 'rgba(120,36,14,0)')
    context.fillStyle = body
    context.fillRect(-radius * 3.6, -radius * 3.6, radius * 7.2, radius * 7.2)
    context.restore()
    streaks.forEach((streak) => {
      const angle = wrap(streak.start + time * (1.9 / streak.reach ** 1.5) * (1 + flare * 0.8), TAU)
      for (const turn of [0, TAU]) {
        const start = Math.max(from, angle - turn)
        const end = Math.min(from + Math.PI, angle - turn + streak.sweep)
        if (end <= start) continue
        // O lado que vem na nossa direção (esquerda) brilha mais.
        const boost = 0.6 - 0.32 * Math.cos((start + end) / 2)
        context.strokeStyle = withAlpha(streak.color, clamp(streak.alpha * boost * power))
        context.lineWidth = streak.wide * radius * (front ? 1.1 : 0.7)
        context.beginPath()
        context.ellipse(0, 0, streak.reach * radius, streak.reach * radius * flat, 0, start, end)
        context.stroke()
      }
    })
  }
  disc(false)
  context.globalCompositeOperation = 'source-over'
  context.fillStyle = '#010103'
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.fill()
  context.globalCompositeOperation = 'lighter'
  for (const [wide, alpha] of [[0.09, 0.2], [0.035, 0.6], [0.013, 1]] as const) {
    context.strokeStyle = `rgba(255,240,212,${alpha})`
    context.lineWidth = wide * radius
    context.beginPath()
    context.arc(0, 0, radius * 1.015, 0, TAU)
    context.stroke()
  }
  disc(true)
  context.restore()
  drawGlow(context, x - Math.cos(TILT) * radius * 1.7, y - Math.sin(TILT) * radius * 1.7, radius * 1.5, GOLD, 0.24 * power)

  // Poeira que cai em espiral até sumir.
  falling.forEach((mote) => {
    const life = mote.age / 9
    const reach = radius * lerp(5.4, 1.1, life ** 0.8)
    const angle = mote.angle + life ** 2.4 * 9
    const squash = lerp(0.5, 0.16, life)
    const at = (turn: number): Point => {
      const px = Math.cos(turn) * reach
      const py = Math.sin(turn) * reach * squash
      return [x + px * Math.cos(TILT) - py * Math.sin(TILT), y + px * Math.sin(TILT) + py * Math.cos(TILT)]
    }
    const [px, py] = at(angle)
    if (Math.hypot(px - x, py - y) < radius * 1.2) return
    const [tailX, tailY] = at(angle - 0.1 - life * 0.35)
    context.strokeStyle = withAlpha(life > 0.6 ? HOT : BLUE, Math.sin(life * Math.PI) * 0.8)
    context.lineWidth = 1.2 + life * 1.6
    context.beginPath()
    context.moveTo(tailX, tailY)
    context.lineTo(px, py)
    context.stroke()
  })
}

/* ── Planetas e cometa ── */

const giant = createSprite(260, 260, (context) => {
  context.save()
  context.beginPath()
  context.arc(0, 0, 120, 0, TAU)
  context.clip()
  context.rotate(0.24)
  ;['#273a66', '#3f68a4', '#8fb4d8', '#4c7cb8', '#c8d8e4', '#5a86bc', '#2f528c', '#7aa0cc', '#1f3260'].forEach((color, index) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-140, -136 + index * 30)
    for (let x = -140; x <= 140; x += 8) context.lineTo(x, -136 + index * 30 + Math.sin(x * 0.04 + index * 2) * 5)
    context.lineTo(140, 140)
    context.lineTo(-140, 140)
    context.fill()
  })
  context.rotate(-0.24)
  const night = context.createRadialGradient(74, -12, 20, 30, 0, 176)
  night.addColorStop(0, 'rgba(255,220,170,0.42)')
  night.addColorStop(0.4, 'rgba(20,24,60,0.2)')
  night.addColorStop(0.85, 'rgba(2,4,14,0.96)')
  context.fillStyle = night
  context.fillRect(-130, -130, 260, 260)
  context.restore()
})

const ice = createSprite(120, 120, (context) => {
  context.save()
  context.beginPath()
  context.arc(0, 0, 52, 0, TAU)
  context.clip()
  context.fillStyle = '#a8bccb'
  context.fillRect(-60, -60, 120, 120)
  for (let index = 0; index < 22; index += 1) {
    context.fillStyle = index % 2 ? 'rgba(232,242,248,0.5)' : 'rgba(70,92,120,0.4)'
    context.beginPath()
    context.ellipse(Math.sin(index * 5.1) * 44, Math.cos(index * 3.3) * 44, 6 + (index % 4) * 4, 4 + (index % 3) * 3, index, 0, TAU)
    context.fill()
  }
  const night = context.createRadialGradient(-28, 16, 6, -8, 6, 76)
  night.addColorStop(0, 'rgba(255,226,180,0.35)')
  night.addColorStop(0.5, 'rgba(10,14,40,0.3)')
  night.addColorStop(1, 'rgba(2,3,12,0.96)')
  context.fillStyle = night
  context.fillRect(-60, -60, 120, 120)
  context.restore()
})

function drawPlanets(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  const x = width * 0.115
  const y = height * 0.2 + Math.sin(time * 0.15) * 6
  drawGlow(context, x + 20 * scale, y, 190 * scale, BLUE, 0.25)
  giant(context, x, y, 0.92 * scale)
  const orbit = time * 0.06 + 0.4
  ice(context, width * 0.92 + Math.cos(orbit) * 16 * scale, height * 0.15 + Math.sin(orbit) * 10 * scale, 0.72 * scale)
}

function drawComet(context: Context, { width, height }: LivingSceneViewport, life: number, holeX: number, holeY: number, radius: number, scale: number) {
  // Passa raspando e a gravidade dobra o caminho.
  const at = (t: number): Point => {
    const inverse = 1 - t
    const controlX = holeX + radius * 0.4
    const controlY = holeY - radius * 5
    return [inverse * inverse * -width * 0.1 + 2 * inverse * t * controlX + t * t * width * 1.12, inverse * inverse * height * 0.42 + 2 * inverse * t * controlY + t * t * height * 0.5]
  }
  const fade = Math.sin(clamp(life) * Math.PI) ** 0.5
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  for (let index = 0; index < 26; index += 1) {
    const [fromX, fromY] = at(life - index * 0.009)
    const [toX, toY] = at(life - (index + 1) * 0.009)
    const thin = (1 - index / 26) ** 1.5
    for (const [wide, color, alpha] of [[17, BLUE, 0.16], [5, '#e4f2ff', 0.7]] as const) {
      context.strokeStyle = withAlpha(color, alpha * thin * fade)
      context.lineWidth = wide * thin * scale
      context.beginPath()
      context.moveTo(fromX, fromY)
      context.lineTo(toX, toY)
      context.stroke()
    }
  }
  context.restore()
  const [headX, headY] = at(life)
  drawGlow(context, headX, headY, 38 * scale, '#ffffff', fade * 0.9)
  drawGlow(context, headX, headY, 90 * scale, BLUE, fade * 0.45)
}

/* ── Estação, estante e corda ── */

/** Estação própria: dois anéis que giram em sentidos opostos em volta de um fuso. */
function drawStation(context: Context, x: number, y: number, scale: number, time: number, flare: number) {
  drawGlow(context, x, y, 190 * scale, '#2c4c80', 0.4, false)
  context.save()
  context.translate(x, y)
  context.rotate(-0.42 + Math.sin(time * 0.2) * 0.04)
  context.scale(scale, scale)
  const ring = (reach: number, spin: number, modules: number, back: boolean, offset: number) => {
    const flat = 0.36
    const from = back ? Math.PI : 0
    context.strokeStyle = back ? '#3c4458' : '#7d879c'
    context.lineWidth = 5
    context.beginPath()
    context.ellipse(offset, 0, reach * flat, reach, 0, from + Math.PI / 2, from + Math.PI * 1.5)
    context.stroke()
    for (let index = 0; index < modules; index += 1) {
      const angle = (index / modules) * TAU + spin
      const depth = Math.cos(angle)
      if (depth > 0 === back) continue
      const px = offset + depth * reach * flat * (back ? 1 : 1)
      const py = Math.sin(angle) * reach
      const size = 1 + depth * 0.2
      context.save()
      context.translate(px, py)
      context.rotate(Math.atan2(Math.cos(angle) * reach, -Math.sin(angle) * reach * flat))
      context.fillStyle = back ? '#4a5268' : index % 3 ? '#c4cad6' : '#e8b070'
      context.fillRect(-15 * size, -8 * size, 30 * size, 16 * size)
      context.fillStyle = back ? '#2c3244' : '#7c8598'
      context.fillRect(-15 * size, 3 * size, 30 * size, 5 * size)
      context.fillStyle = index % 2 ? '#ffe2a4' : '#a8dcff'
      for (const port of [-8, 0, 8]) context.fillRect((port - 1.8) * size, -4 * size, 3.6 * size, 4 * size)
      context.restore()
      if (index % 3 === 0 && !back) {
        context.strokeStyle = 'rgba(190,200,220,0.75)'
        context.lineWidth = 2.6
        context.beginPath()
        context.moveTo(offset, 0)
        context.lineTo(px, py)
        context.stroke()
      }
    }
  }
  ring(106, time * 0.34, 12, true, 16)
  ring(70, -time * 0.5, 9, true, -36)
  const hull = context.createLinearGradient(0, -16, 0, 16)
  hull.addColorStop(0, '#fff0d8')
  hull.addColorStop(0.4, '#a4acbc')
  hull.addColorStop(1, '#2c3242')
  fillPolygon(context, hull, [[-96, -8], [-74, -15], [56, -15], [84, -7], [104, -3], [104, 3], [84, 7], [56, 15], [-74, 15], [-96, 8]])
  context.fillStyle = 'rgba(30,36,52,0.6)'
  for (const seam of [-58, -14, 24, 60]) context.fillRect(seam, -15, 2.4, 30)
  for (const side of [-1, 1]) {
    fillPolygon(context, '#24407c', [[-84, side * 16], [-58, side * 16], [-52, side * 82], [-90, side * 82]])
    context.strokeStyle = 'rgba(150,196,255,0.65)'
    context.lineWidth = 1.4
    context.beginPath()
    for (let cell = 1; cell < 6; cell += 1) {
      context.moveTo(-85 - cell, side * (16 + cell * 11))
      context.lineTo(-57 + cell, side * (16 + cell * 11))
    }
    context.moveTo(-71, side * 16)
    context.lineTo(-71, side * 82)
    context.stroke()
  }
  ring(70, -time * 0.5, 9, false, -36)
  ring(106, time * 0.34, 12, false, 16)
  context.restore()
  const blink = Math.max(0, Math.sin(time * 2.2))
  drawGlow(context, x + Math.cos(-0.42) * 104 * scale, y + Math.sin(-0.42) * 104 * scale, (16 + flare * 18) * scale, '#ff6a5a', 0.3 + blink * 0.7)
}

/** Estante e relógio feitos de fios de luz, meio dobrados pela gravidade. */
function drawShelf(context: Context, { width, height }: LivingSceneViewport, books: ReadonlyArray<{ wide: number; tall: number; tone: number; lean: number }>, time: number, scale: number, awake: number) {
  const upright = height > width
  const x = width * (upright ? 0.2 : 0.185)
  const y = height * (upright ? 0.485 : 0.475) + Math.sin(time * 0.36) * 9 * scale
  const size = (upright ? 0.74 : 1) * scale
  const light = 0.5 + 0.14 * Math.sin(time * 0.9) + awake * 0.4
  const place = (u: number, v: number): Point => {
    // Perspectiva e torção em direção ao buraco negro.
    const squeeze = 1 - (u + 1) * 0.11
    return [x + (u * 150 + Math.sin(v * 2 + time * 0.5) * 7) * size, y + (v * 128 * squeeze - u * 20 + Math.sin(u * 2.2 + time * 0.6) * 6) * size]
  }
  drawGlow(context, x, y, 230 * size, GOLD, 0.2 * light)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const thread = (points: readonly Point[], wide: number, color: string, alpha: number) => {
    context.strokeStyle = withAlpha(color, clamp(alpha))
    context.lineWidth = wide * size
    context.beginPath()
    points.forEach(([px, py]) => context.lineTo(px, py))
    context.stroke()
  }
  const line = (u0: number, v0: number, u1: number, v1: number, wide: number, color: string, alpha: number) => {
    const points: Point[] = []
    for (let step = 0; step <= 8; step += 1) points.push(place(lerp(u0, u1, step / 8), lerp(v0, v1, step / 8)))
    thread(points, wide * 3, color, alpha * 0.22)
    thread(points, wide, color, alpha)
  }
  for (let row = 0; row <= 4; row += 1) line(-1, -1 + row * 0.5, 1, -1 + row * 0.5, 2, GOLD, light)
  for (const column of [-1, -0.33, 0.33, 1]) line(column, -1, column, 1, 2, GOLD, light)
  let index = 0
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      if (row === 1 && column === 1) continue
      let u = -0.97 + column * 0.665
      const limit = u + 0.6
      while (u < limit - 0.09 && index < books.length) {
        const book = books[index]
        const wide = 0.05 + book.wide * 0.075
        const floor = -0.5 + row * 0.5
        const slide = Math.max(0, Math.sin(time * 0.5 + index * 2.4) - 0.9) * 0.9 + awake * 0.05 * Math.sin(index * 3 + time * 5)
        const top = floor - book.tall * 0.4
        const corners = [place(u, floor - slide), place(u + book.lean * 0.3, top - slide), place(u + wide + book.lean * 0.3, top - slide), place(u + wide, floor - slide)]
        const pulse = 0.35 + 0.3 * Math.sin(time * 1.3 + index * 1.1) + awake * 0.4
        const color = book.tone < 0.6 ? GOLD : book.tone < 0.8 ? HOT : BLUE
        fillPolygon(context, withAlpha(color, clamp(pulse * 0.2)), corners)
        thread([...corners, corners[0]], 1.1, color, 0.32 + pulse * 0.6)
        u += wide + 0.012
        index += 1
      }
    }
  }
  // Relógio na prateleira do meio: o ponteiro treme, volta e dispara.
  const [clockX, clockY] = place(0, -0.25)
  const reach = 29 * size
  context.strokeStyle = withAlpha(HOT, clamp(light + 0.3))
  context.lineWidth = 2 * size
  context.beginPath()
  context.arc(clockX, clockY, reach, 0, TAU)
  for (let mark = 0; mark < 12; mark += 1) {
    const angle = (mark / 12) * TAU
    context.moveTo(clockX + Math.cos(angle) * reach * 0.82, clockY + Math.sin(angle) * reach * 0.82)
    context.lineTo(clockX + Math.cos(angle) * reach * 0.94, clockY + Math.sin(angle) * reach * 0.94)
  }
  const tick = time - Math.sin(time * TAU) / TAU
  const minute = (tick / 14) * TAU * (1 + awake * 0.02) - Math.PI / 2
  context.moveTo(clockX, clockY)
  context.lineTo(clockX + Math.cos(minute) * reach * 0.72, clockY + Math.sin(minute) * reach * 0.72)
  context.moveTo(clockX, clockY)
  context.lineTo(clockX + Math.cos(minute / 12) * reach * 0.46, clockY + Math.sin(minute / 12) * reach * 0.46)
  context.stroke()
  // Fios soltos que escapam da estante e vão embora no espaço.
  for (let loose = 0; loose < 12; loose += 1) {
    const v = -1 + (loose / 11) * 2
    const [startX, startY] = place(1, v)
    const long = (120 + (loose % 4) * 60 + awake * 60) * size
    const sag = Math.sin(time * 0.7 + loose) * 16 * size
    context.strokeStyle = withAlpha(loose % 3 ? GOLD : BLUE, clamp(0.2 + light * 0.25))
    context.lineWidth = 1.2 * size
    context.beginPath()
    context.moveTo(startX, startY)
    context.bezierCurveTo(startX + long * 0.4, startY + sag, startX + long * 0.7, startY - 24 * size - sag, startX + long, startY - (46 + v * 18) * size)
    context.stroke()
    const run = wrap(time * 0.24 + loose * 0.29)
    const back = 1 - run
    const px = back ** 3 * startX + 3 * back * back * run * (startX + long * 0.4) + 3 * back * run * run * (startX + long * 0.7) + run ** 3 * (startX + long)
    const py = back ** 3 * startY + 3 * back * back * run * (startY + sag) + 3 * back * run * run * (startY - 24 * size - sag) + run ** 3 * (startY - (46 + v * 18) * size)
    drawGlow(context, px, py, 9 * size, HOT, Math.sin(run * Math.PI) * 0.9)
  }
  context.restore()
}

function drawTether(context: Context, { width, height }: LivingSceneViewport, x: number, y: number, time: number, scale: number, slip: number) {
  const endX = width * (height > width ? 0.8 : 0.885) - 60 * scale
  const endY = height * 0.6 + 14 * scale
  const pull = slip < 4 ? Math.sin((slip / 4) * Math.PI) * 60 : 0
  const sway = Math.sin(time * 0.5) * 34 * scale
  const path = () => {
    context.beginPath()
    context.moveTo(x - 6 * scale, y + 16 * scale)
    context.bezierCurveTo(x + (endX - x) * 0.26, y + (98 - pull) * scale + sway, x + (endX - x) * 0.62, y - (52 - pull) * scale - sway, endX, endY)
    context.stroke()
  }
  context.lineCap = 'round'
  context.strokeStyle = 'rgba(20,24,40,0.8)'
  context.lineWidth = 5 * scale
  path()
  context.strokeStyle = '#ffdca8'
  context.lineWidth = 2.2 * scale
  path()
}

/** Traje próprio, de placas claras e faixa laranja; a viseira reflete o disco. */
function drawAstronaut(context: Context, time: number, joy: number, slip: number) {
  const drift = Math.sin(time * 0.8)
  const panic = slip < 3.4 ? envelope(slip, 0.3, 2.2, 0.8) : 0
  const cloth = '#e6e4e0'
  const shadow = '#a6a8b4'
  const limb = (x: number, y: number, endX: number, endY: number, first: number, second: number, bend: number, thick: number, color: string, tip: string) => {
    const [middleX, middleY] = joint(x, y, endX, endY, first, second, bend)
    taper(context, color, x, y, thick, middleX, middleY, thick * 0.86)
    taper(context, color, middleX, middleY, thick * 0.86, endX, endY, thick * 0.74)
    context.fillStyle = '#5a6072'
    context.beginPath()
    context.arc(middleX, middleY, thick * 0.62, 0, TAU)
    context.fill()
    taper(context, tip, endX, endY, thick * 0.82, endX + (endX - middleX) * 0.2, endY + (endY - middleY) * 0.2, thick * 0.74)
  }
  const wave = Math.sin(time * 5) * 13 * joy
  const flail = Math.sin(time * 11) * 26 * panic
  limb(14, 48, 48 + drift * 5 + flail * 0.5, 126 - flail * 0.3, 46, 44, -1, 17, shadow, '#4c5264')
  limb(30, -22, lerp(86, 70, joy), lerp(8 + drift * 8, -92, joy) + wave * 0.3 + flail, 40, 40, joy > 0.4 ? -1 : 1, 13, shadow, '#4c5264')
  const pack = context.createLinearGradient(-66, 0, -20, 0)
  pack.addColorStop(0, '#5c6274')
  pack.addColorStop(1, '#b4b8c4')
  fillSoft(context, pack, [[-66, -34], [-58, -50], [-22, -48], [-18, 40], [-58, 44], [-68, 28]])
  context.fillStyle = '#ff8a3c'
  context.fillRect(-62, -22, 34, 7)
  const suit = context.createLinearGradient(-40, 0, 44, 0)
  suit.addColorStop(0, '#9da0ae')
  suit.addColorStop(0.5, cloth)
  suit.addColorStop(1, '#fff4e2')
  fillSoft(context, suit, [[-38, -38], [-6, -50], [30, -42], [42, -8], [36, 42], [10, 60], [-24, 56], [-40, 26]])
  fillSoft(context, '#4a5064', [[-6, -20], [26, -20], [28, 8], [22, 14], [-4, 13]])
  context.fillStyle = '#7ce0ff'
  context.fillRect(1, -13, 11, 6)
  context.fillStyle = '#ffb25c'
  context.fillRect(15, -13, 6, 6)
  context.fillStyle = '#ff6a5a'
  context.fillRect(1, -2, 6, 5)
  context.strokeStyle = '#ff8a3c'
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(-36, 32)
  context.quadraticCurveTo(0, 42, 37, 28)
  context.stroke()
  limb(-14, 50, -30 - drift * 7 - flail * 0.5, 130 + flail * 0.3, 47, 45, -1, 19, cloth, '#666c7e')
  limb(-28, -26, lerp(-72, -78, joy) - drift * 4, lerp(26 - drift * 7, -84, joy) - wave - flail, 42, 42, joy > 0.4 ? 1 : -1, 15, cloth, '#666c7e')
  const helmet = context.createRadialGradient(14, -92, 4, 4, -80, 46)
  helmet.addColorStop(0, '#ffffff')
  helmet.addColorStop(0.6, '#d4d4da')
  helmet.addColorStop(1, '#868b9c')
  context.fillStyle = helmet
  context.beginPath()
  context.ellipse(4, -80, 40, 38, 0, 0, TAU)
  context.fill()
  context.save()
  context.beginPath()
  context.ellipse(13, -80, 29, 26, 0, 0, TAU)
  context.clip()
  context.fillStyle = '#0a0c18'
  context.fillRect(-20, -110, 70, 60)
  context.strokeStyle = '#ffc070'
  context.lineWidth = 5
  context.beginPath()
  context.ellipse(18, -80, 25, 4.6, -0.2, 0, TAU)
  context.stroke()
  context.strokeStyle = '#ffe9c4'
  context.lineWidth = 2.4
  context.beginPath()
  context.arc(18, -81, 10, 0, TAU)
  context.stroke()
  context.fillStyle = '#000000'
  context.beginPath()
  context.arc(18, -81, 8.6, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(180,214,255,0.35)'
  context.beginPath()
  context.ellipse(-2, -92, 9, 5, -0.7, 0, TAU)
  context.fill()
  context.restore()
  context.strokeStyle = '#6a7082'
  context.lineWidth = 3
  context.beginPath()
  context.ellipse(13, -80, 30, 27, 0, 0, TAU)
  context.stroke()
}

/* ── Planeta das ondas ── */

function drawOcean(context: Context, { width, height }: LivingSceneViewport, wave: number, time: number, scale: number, lightX: number, spray: ReturnType<typeof createPuffs>, random: () => number) {
  const horizon = height * 0.79
  // A onda cruza devagar, da direita para a esquerda, como uma cordilheira.
  const travel = clamp(wave / 15)
  const crestX = lerp(1.36, -0.4, travel) * width
  const tall = Math.min(height * 0.25, width * 0.36) * Math.sin(travel * Math.PI) ** 0.5
  const half = Math.max(width * 0.46, 330 * scale)
  drawGlow(context, lightX, horizon, 420 * scale, '#e8904a', 0.42)
  const surface = (x: number) => {
    const u = (x - crestX) / half
    const face = u < 0 ? Math.exp(-((u * 2.9) ** 2)) : Math.exp(-((u * 1.45) ** 2))
    return horizon - tall * face - Math.sin(x * 0.011 + time * 0.7) * 3 * scale - Math.sin(x * 0.027 - time * 1.1) * 1.8 * scale
  }
  const top: Point[] = []
  for (let x = -20; x <= width + 24; x += 12) top.push([x, surface(x)])
  const water = context.createLinearGradient(0, horizon - tall, 0, height)
  water.addColorStop(0, '#d8b48c')
  water.addColorStop(clamp(0.03 + (tall / height) * 0.36), '#5f8c94')
  water.addColorStop(clamp(0.12 + (tall / height) * 0.9), '#22506a')
  water.addColorStop(0.72, '#10283e')
  water.addColorStop(1, '#050d18')
  const body = () => {
    context.beginPath()
    top.forEach(([x, y]) => context.lineTo(x, y))
    context.lineTo(width + 24, height)
    context.lineTo(-20, height)
    context.closePath()
  }
  body()
  context.fillStyle = water
  context.fill()
  context.save()
  context.clip()
  // Estrias que sobem pela parede de água.
  for (let line = 1; line < 13; line += 1) {
    const depth = line / 13
    context.strokeStyle = line % 2 ? `rgba(214,238,240,${0.3 * (1 - depth) + 0.05})` : `rgba(6,20,36,${0.34 * (1 - depth) + 0.08})`
    context.lineWidth = (1.4 + depth * 2.4) * scale
    context.beginPath()
    top.forEach(([x, y]) => {
      const flat = horizon + (height - horizon) * depth * 0.5
      context.lineTo(x, lerp(y, flat, depth ** 0.72) + Math.sin(x * 0.02 + line * 1.7 - time * 1.6) * 4 * scale)
    })
    context.stroke()
  }
  const shine = context.createRadialGradient(lightX, horizon, 0, lightX, horizon, width * 0.34)
  shine.addColorStop(0, 'rgba(255,178,92,0.5)')
  shine.addColorStop(1, 'rgba(255,150,70,0)')
  context.globalCompositeOperation = 'lighter'
  context.fillStyle = shine
  context.fillRect(-20, horizon - tall - 20, width + 44, height)
  for (let glint = 0; glint < 54; glint += 1) {
    const depth = wrap(glint * 0.618) ** 1.4
    const place = wrap(Math.sin(glint * 12.9) * 4375.5) - 0.5
    const glow = Math.max(0, Math.sin(time * (1.2 + wrap(glint * 0.37)) + glint * 2))
    const y = horizon + 5 + depth * (height - horizon)
    context.fillStyle = `rgba(255,206,140,${glow * 0.62})`
    context.fillRect(lightX + place * width * (0.2 + depth * 0.42) - 20 * scale, y, (22 + depth * 60) * scale, (1.2 + depth * 1.8) * scale)
  }
  context.restore()

  // Crista de espuma e névoa arrancada pelo vento.
  const reach = half * 0.62
  const ridge = top.filter(([x]) => Math.abs(x - crestX) < reach)
  if (ridge.length > 2) {
    for (const [wide, alpha] of [[30, 0.3], [11, 0.9]] as const) {
      const hem = ridge.map(([x, y]): Point => {
        const thin = 1 - ((x - crestX) / reach) ** 2
        return [x, y + thin * (wide + Math.sin(x * 0.09 + time * 2.4) * wide * 0.36 + Math.sin(x * 0.23 - time) * wide * 0.2) * scale]
      })
      fillPolygon(context, `rgba(244,250,248,${alpha * clamp((tall / height) * 7)})`, [...ridge, ...hem.reverse()])
    }
  }
  if (tall > 40 * scale && random() < 0.4) {
    const x = crestX + (random() - 0.62) * reach
    spray.emit(x, surface(x), (40 + random() * 60) * scale, -(22 + random() * 34) * scale, (12 + random() * 20) * scale, '#dcecee', { ttl: 1.7, gravity: 26, alpha: 0.42, grow: 1.8 })
  }
  spray.draw(context)
  for (let bank = 0; bank < 6; bank += 1) {
    const x = (wrap(bank * 0.21 - time * 0.008, 1.4) - 0.2) * width
    drawGlow(context, x, horizon + 6 * scale, 150 * scale, '#b89a88', 0.2, false)
  }
}

/** Fim de jogo: a luz se curva em anéis calmos que atravessam a tela. */
function drawBentLight(context: Context, { width, height }: LivingSceneViewport, x: number, y: number, radius: number, time: number, warp: number) {
  const far = Math.hypot(width, height)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  for (let ring = 0; ring < 16; ring += 1) {
    const life = wrap(time * 0.1 + ring / 16)
    const reach = lerp(far * 0.95, radius * 1.5, life)
    const fade = Math.sin(life * Math.PI) * warp
    const turn = time * (0.12 + life * 0.5) + ring * 2.4
    for (const side of [0, 1]) {
      context.strokeStyle = withAlpha([GOLD, HOT, BLUE][ring % 3], fade * 0.42)
      context.lineWidth = (1 - life) * 9 + 1.5
      context.beginPath()
      context.ellipse(x, y, reach, reach * lerp(0.72, 0.94, life), TILT, turn + side * Math.PI, turn + side * Math.PI + 0.9 + life * 1.3)
      context.stroke()
    }
  }
  context.restore()
  drawGlow(context, x, y, radius * 7, GOLD, warp * 0.3)
}
