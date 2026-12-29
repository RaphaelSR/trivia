import { createLayer, createSprite, drawGlow, fillGradient, ridgePath, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createMist, createSparks, createStars, drawFire, drawWing, paintShape, reach, sceneScale, traceTaper, type Point } from './adventure-kit'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GOLD = '#ffcc5c'
const FLAME = '#ffb347'
const VIOLET = '#9b6bff'
const SPELLS = ['#ffcc5c', '#b48bff', '#6fe3ff', '#ff8fc4', '#8dffb0']
const SKINS = ['#e8b48e', '#b87a4e', '#7a4a2e', '#f0c9a4']
const HAIRS = ['#2a1710', '#7a3b1c', '#15101a', '#c08a42']

/** Medidas do salão, iguais para a parede, os quadros e quem passa do lado de fora. */
function hallOf(viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = sceneScale(viewport)
  const count = Math.max(2, Math.round(width / (330 * unit)))
  const cell = width / count
  return {
    unit, count, cell,
    glass: cell * 0.64,
    top: height * 0.15,
    sill: height * 0.7,
    floor: height * 0.77,
    piers: Array.from({ length: count + 1 }, (_, index) => index * cell),
  }
}

/** Salão de uma escola de magia: velas no ar, teto de estrelas, duelo de feitiços e o trem no viaduto. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent, viewport: initial }) {
    const outside = createLayer(paintOutside, 40)
    const hall = createLayer(paintHall, 30)
    const stars = createStars(random, 190, '#fff1d6')
    const mist = createMist(random, '#8d7ad6', 5)
    const sparks = createSparks(random, 340)
    const candle = createSprite(26, 84, paintCandle)
    const candles = Array.from({ length: 54 }, (_, index) => ({
      x: (index * 0.618 + random() * 0.06) % 1,
      y: 0.03 + random() * 0.56,
      depth: (index / 54) ** 1.5,
      phase: random() * TAU,
    }))
    const books = Array.from({ length: 6 }, (_, index) => ({ lag: index * 0.34, offset: random() - 0.5, color: ['#a3324a', '#2f6f74', '#7a4fb5', '#b5772a'][index % 4] }))
    const riders = Array.from({ length: 4 }, (_, index) => ({ lag: index * 0.075, color: ['#6a3f8f', '#2f7f80', '#a5672a', '#8f3b56'][index] }))
    const owls = [
      { start: 1.5, period: 15, y: 0.2, size: 74, direction: 1, tone: '#c79a68' },
      { start: 8, period: 19, y: 0.36, size: 96, direction: -1, tone: '#d9d2e6' },
      { start: 14, period: 23, y: 0.12, size: 60, direction: 1, tone: '#8f6b52' },
    ]
    const pupils = Array.from({ length: 26 }, (_, index) => ({ phase: random() * TAU, look: Math.floor(random() * 5), caster: index % 3 !== 1 }))
    const pupilSprites = Array.from({ length: 5 }, (_, index) => createSprite(130, 170, (context) => paintPupil(context, index)))
    const letters: Array<{ x: number; y: number; age: number; phase: number }> = []
    const spells: Array<{ from: Point; to: Point; bend: number; age: number; ttl: number; color: string; burst: number }> = []
    const bubbles = Array.from({ length: 12 }, () => ({ x: random() - 0.5, age: random() * 2, size: 0.5 + random() * 0.7 }))
    const casters = [0, 1, 2, 3].map((index) => ({ clock: index * 1.3, color: SPELLS[index], cast: 0 }))

    let view = initial
    let time = 0
    let party = 0
    let gloom = 0
    let volley = 0
    let nextVolley = 0
    let puff = 0
    let nextMagic = 6
    let halo = 0

    const spots = () => {
      const { width, height } = view
      const unit = sceneScale(view)
      const wide = width > height
      const ground = height * (wide ? 0.93 : 0.9)
      return wide
        ? [
            { x: width * 0.155, y: ground, size: 236 * unit, facing: 1 },
            { x: width * 0.845, y: ground, size: 236 * unit, facing: -1 },
            { x: width * 0.345, y: ground - 34 * unit, size: 178 * unit, facing: 1 },
            { x: width * 0.655, y: ground - 34 * unit, size: 178 * unit, facing: -1 },
          ]
        : [
            { x: width * 0.2, y: ground, size: 225 * unit, facing: 1 },
            { x: width * 0.8, y: ground, size: 225 * unit, facing: -1 },
          ]
    }
    const throwSpell = (index: number, toCeiling: boolean) => {
      const places = spots()
      const place = places[index % places.length]
      const rival = places[(index % places.length) ^ 1]
      const from = wandTip(place, 1)
      const to: Point = toCeiling
        ? [view.width * (0.2 + random() * 0.6), view.height * (0.1 + random() * 0.24)]
        : [rival.x + rival.facing * rival.size * 0.34, rival.y - rival.size * 0.66]
      spells.push({
        from, to, age: 0, ttl: toCeiling ? 0.8 : 1.05, color: SPELLS[Math.floor(random() * SPELLS.length)],
        bend: (toCeiling ? 0.05 : 0.16 + random() * 0.14) * view.height, burst: toCeiling ? 30 : 16,
      })
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        party *= Math.exp(-0.42 * delta)
        gloom *= Math.exp(-0.9 * delta)
        halo = Math.max(0, halo - delta)
        puff = Math.max(0, puff - delta * 0.5)
        nextMagic -= delta
        const unit = sceneScale(view)

        casters.forEach((caster, index) => {
          const before = caster.clock
          caster.clock += delta * (1 + party * 0.6)
          if (caster.clock > 5.2) caster.clock -= 5.2
          caster.cast = castCurve(caster.clock)
          if (before < 1.02 && caster.clock >= 1.02 && index < spots().length) throwSpell(index, false)
        })
        if (volley > 0) {
          nextVolley -= delta
          if (nextVolley <= 0) {
            throwSpell(volley, true)
            volley -= 1
            nextVolley = 0.2
          }
        }
        for (let index = spells.length - 1; index >= 0; index -= 1) {
          const spell = spells[index]
          spell.age += delta
          const [x, y] = spellPoint(spell, spell.age / spell.ttl)
          if (random() < delta * 40) sparks.emit(x, y, { count: 1, speed: 26 * unit, color: spell.color, ttl: 0.7, size: 2.4 * unit, gravity: 40 })
          if (spell.age >= spell.ttl) {
            sparks.emit(spell.to[0], spell.to[1], { count: spell.burst, speed: 210 * unit, color: [spell.color, '#fff3cf'], ttl: 1.3, size: 3 * unit, gravity: 70 })
            if (nextMagic <= 0) {
              emitAudioEvent?.({ cue: 'magic', x: spell.to[0] / view.width, intensity: 0.4 })
              nextMagic = 9
            }
            spells.splice(index, 1)
          }
        }
        owls.forEach((owl) => {
          const progress = wrap(time + owl.start, owl.period) / 7
          if (progress > 0.45 && progress - delta / 7 <= 0.45) letters.push({ ...owlPoint(owl, progress, view), age: 0, phase: random() * TAU })
        })
        for (let index = letters.length - 1; index >= 0; index -= 1) {
          const letter = letters[index]
          letter.age += delta
          letter.y += 46 * unit * delta
          letter.x += Math.cos(letter.age * 2.1 + letter.phase) * 52 * unit * delta
          if (letter.age > 8) letters.splice(index, 1)
        }
        bubbles.forEach((bubble) => {
          bubble.age += delta * (0.7 + party)
          if (bubble.age > 2) bubble.age -= 2
        })
        sparks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          casters.slice(0, 2).forEach((caster) => { caster.clock = 0.35 })
        }
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.5
          volley = moment === 'correct' ? 9 : 26
          nextVolley = 0
          halo = moment === 'correct' ? 4 : 8
          gloom = 0
        }
        if (moment === 'wrong') {
          gloom = 1
          puff = 1
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const layout = hallOf(viewport)
        const { unit } = layout
        const sway = Math.sin(time * 0.13)

        outside.draw(context, viewport, sway * 5)
        stars(context, viewport, time, height * 0.5)
        drawTrain(context, viewport, time)
        mist(context, viewport, time, height * 0.5, height * 0.68, 0.5)
        riders.forEach((rider, index) => {
          const lap = wrap(time / 13 - rider.lag) * 1.5 - 0.25
          const x = lap * width
          const y = height * (0.4 - 0.1 * Math.sin(lap * 7 + 0.4) - index * 0.012)
          const climb = -0.1 * Math.cos(lap * 7 + 0.4)
          drawRider(context, x, y, 92 * unit, climb * 1.6, rider.color, time * 9 + index)
        })
        hall.draw(context, viewport, sway * 9)
        drawPortraits(context, layout, sway * 9, time, party)
        layout.piers.forEach((x, index) => {
          const flicker = 0.85 + Math.sin(time * 7 + index * 2) * 0.07 + Math.sin(time * 11.3 + index) * 0.05
          const y = layout.sill - layout.unit * 38
          drawFire(context, x + sway * 9, y, 20 * unit * (1 + party * 0.25), time * 6 + index)
          drawGlow(context, x + sway * 9, y - 10 * unit, 170 * unit * flicker, FLAME, 0.5 - gloom * 0.25)
        })

        const lift = smoothstep(Math.min(1, halo))
        const drawCandles = (near: boolean) => candles.forEach((item, index) => {
          if ((item.depth > 0.55) !== near || index % 10 >= Math.round(4 + viewport.density * 6)) return
          const wave = Math.sin(time * 0.8 + item.phase)
          const rise = lift * Math.sin(time * 1.8 - item.x * 9) * 26 * unit
          const x = item.x * width + sway * (6 + item.depth * 26)
          const y = item.y * height + (wave * 7 + gloom * 26) * unit - rise
          const size = (0.36 + item.depth * 0.72) * unit
          drawGlow(context, x, y - 34 * size, (74 + party * 26) * size * (0.94 + Math.sin(time * 9 + item.phase) * 0.06), FLAME, 0.62 - gloom * 0.42)
          candle(context, x, y, size, wave * 0.03)
          drawFire(context, x, y - 26 * size, 14 * size * (1 - gloom * 0.45 + party * 0.25), time * 7 + item.phase)
        })
        drawCandles(false)
        if (halo > 0) drawHalo(context, width / 2, height * 0.27, Math.min(width * 0.36, height * 0.24), time, Math.min(1, halo, 1.2))

        books.forEach((book, index) => {
          const t = time * 0.34 - book.lag
          const x = width * (0.5 + Math.sin(t) * 0.56)
          const y = height * (0.42 + Math.sin(t * 2 + 0.6) * 0.17 + book.offset * 0.1)
          drawBook(context, x, y, (34 + index * 3) * unit, Math.cos(t) > 0 ? 1 : -1, time * 7 + index * 1.4, book.color)
        })
        owls.forEach((owl) => {
          const progress = wrap(time + owl.start, owl.period) / 7
          if (progress > 1.02) return
          const { x, y } = owlPoint(owl, progress, viewport)
          drawOwl(context, x, y, owl.size * unit, owl.direction, time * 7.5 + owl.start, owl.tone, progress < 0.45)
        })
        letters.forEach((letter) => drawLetter(context, letter.x, letter.y, 24 * unit, Math.sin(letter.age * 2.1 + letter.phase) * 0.5, clamp(8 - letter.age)))

        drawCauldron(context, width * (width > height ? 0.5 : 0.5), height * (width > height ? 0.93 : 0.9), 104 * unit, time, bubbles, puff, party)
        const places = spots()
        for (let index = places.length - 1; index >= 0; index -= 1) {
          drawStudent(context, places[index], casters[index].cast, time + index * 1.7, index, party)
        }
        spells.forEach((spell) => {
          for (let step = 0; step < 14; step += 1) {
            const at = spell.age / spell.ttl - step * 0.022
            if (at < 0) break
            const [x, y] = spellPoint(spell, at)
            drawGlow(context, x, y, (step ? 20 - step : 40) * unit, step ? spell.color : '#fff6dc', 1 - step / 15)
          }
        })
        sparks.draw(context)
        drawCandles(true)

        const seats = Math.ceil(width / (104 * unit))
        for (let index = 0; index <= seats; index += 1) {
          const pupil = pupils[index % pupils.length]
          const bob = Math.sin(time * (1.1 + party * 4) + pupil.phase)
          const x = ((index + 0.5) / (seats + 1)) * width * 1.04 - width * 0.02
          const y = height - (22 + Math.max(0, bob) * (3 + party * 18)) * unit
          if (pupil.caster && party > 0.05) {
            const raise = smoothstep(party * 1.6)
            const tip: Point = [x + (34 + bob * 8) * unit, y - (70 + raise * 92) * unit]
            const hand: Point = [x + 36 * unit, y - (20 + raise * 90) * unit]
            paintShape(context, () => traceTaper(context, [x + 26 * unit, y], hand, 13 * unit, 8 * unit), '#1b1230', withAlpha(GOLD, 0.6), 2 * unit)
            context.strokeStyle = '#c99a5a'
            context.lineWidth = 2.4 * unit
            context.beginPath()
            context.moveTo(hand[0], hand[1])
            context.lineTo(tip[0], tip[1] - 14 * unit)
            context.stroke()
            drawGlow(context, tip[0], tip[1] - 14 * unit, 30 * unit * raise, SPELLS[index % SPELLS.length], raise)
          }
          pupilSprites[pupil.look](context, x, y, unit, bob * 0.03)
        }
      },
    }
  },
}

/* ── Arquitetura ──────────────────────────────────────────────────────────── */

function paintOutside(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height, [
    [0, '#0b0822'], [0.25, '#1b1450'], [0.48, '#3d2f86'], [0.62, '#7d558f'], [0.72, '#b0708a'],
  ])
  for (let index = 0; index < 26; index += 1) {
    const u = index / 25
    drawGlow(context, u * width, height * (0.3 - Math.sin(u * 3) * 0.2 + Math.sin(index * 7) * 0.03), height * 0.16, index % 3 ? '#5a3fb8' : '#3a5fc8', 0.16)
  }
  const moonX = width * 0.62
  const moonY = height * 0.3
  const moon = Math.min(width, height) * 0.095
  drawGlow(context, moonX, moonY, moon * 5, '#c7b6ff', 0.6)
  const disc = context.createRadialGradient(moonX - moon * 0.3, moonY - moon * 0.3, 0, moonX, moonY, moon)
  disc.addColorStop(0, '#fffdf0')
  disc.addColorStop(1, '#d9cdf0')
  context.fillStyle = disc
  context.beginPath()
  context.arc(moonX, moonY, moon, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(150,135,190,0.35)'
  ;[[-0.3, -0.2, 0.2], [0.3, 0.1, 0.26], [-0.1, 0.45, 0.16], [0.2, -0.5, 0.12]].forEach(([x, y, r]) => {
    context.beginPath()
    context.arc(moonX + x * moon, moonY + y * moon, r * moon, 0, TAU)
    context.fill()
  })
  const ridges: Array<[number, number, number, string]> = [[0.68, 0.24, 1.2, '#5b478f'], [0.7, 0.15, 4.4, '#3d2f6c'], [0.74, 0.09, 2.6, '#251c48']]
  ridges.forEach(([base, tall, seed, color]) => {
    ridgePath(context, width + 40, height * base, height * tall, seed, 1.4, -40)
    context.fillStyle = color
    context.fill()
  })
  paintTowers(context, width * 0.3, height * 0.6, height * 0.24)
  paintTowers(context, width * 0.86, height * 0.61, height * 0.17)
  const rail = height * 0.6
  const span = Math.max(38, height * 0.085)
  context.fillStyle = '#1b1338'
  context.fillRect(-40, rail, width + 80, height * 0.02)
  for (let x = -40; x < width + 40; x += span) {
    context.beginPath()
    context.moveTo(x, rail + height * 0.012)
    context.lineTo(x + span, rail + height * 0.012)
    context.lineTo(x + span, height * 0.76)
    context.lineTo(x + span * 0.86, height * 0.76)
    context.lineTo(x + span * 0.86, rail + span * 0.52)
    context.arc(x + span * 0.5, rail + span * 0.52, span * 0.36, 0, Math.PI, true)
    context.lineTo(x + span * 0.14, height * 0.76)
    context.lineTo(x, height * 0.76)
    context.closePath()
    context.fill()
  }
}

/** Silhueta de castelo ao longe, com janelas acesas. */
function paintTowers(context: Context, x: number, base: number, size: number) {
  const towers = [[-0.42, 0.55, 0.13], [-0.2, 0.86, 0.12], [0, 0.66, 0.2], [0.2, 1, 0.11], [0.42, 0.6, 0.14]]
  towers.forEach(([offset, tall, wide], index) => {
    const left = x + (offset - wide / 2) * size
    const top = base - tall * size * 0.72
    fillGradient(context, left, top, wide * size, base - top, [[0, '#3b2d6a'], [1, '#2a1f50']])
    context.fillStyle = '#231a48'
    context.beginPath()
    context.moveTo(left - size * 0.02, top)
    context.lineTo(left + (wide * size) / 2, top - size * (0.2 + (index % 2) * 0.08))
    context.lineTo(left + wide * size + size * 0.02, top)
    context.fill()
    context.fillStyle = GOLD
    for (let row = 0; row < 4; row += 1) {
      if ((row + index) % 3 === 0) continue
      context.fillRect(left + wide * size * (row % 2 ? 0.25 : 0.6), top + (0.06 + row * 0.1) * size, size * 0.018, size * 0.032)
    }
  })
}

function traceWindow(context: Context, center: number, wide: number, top: number, bottom: number) {
  const spring = top + wide * 0.78
  context.moveTo(center - wide / 2, bottom)
  context.lineTo(center - wide / 2, spring)
  context.quadraticCurveTo(center - wide / 2, top + wide * 0.26, center, top)
  context.quadraticCurveTo(center + wide / 2, top + wide * 0.26, center + wide / 2, spring)
  context.lineTo(center + wide / 2, bottom)
  context.closePath()
}

function paintHall(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const { unit, count, cell, glass, top, sill, floor, piers } = hallOf(viewport)
  fillGradient(context, -30, 0, width + 60, height, [
    [0, 'rgba(34,22,58,0)'], [0.07, 'rgba(36,24,60,0.06)'], [0.24, 'rgba(48,32,70,0.94)'], [0.32, '#38264f'], [0.62, '#4a3050'], [0.77, '#33203f'], [1, '#150d24'],
  ])
  for (let row = 0; row < 26; row += 1) {
    const y = height * 0.2 + row * 25 * unit
    if (y > floor) break
    for (let x = -30 + (row % 2) * 30 * unit; x < width + 30; x += 60 * unit) {
      const seed = Math.abs(Math.sin(row * 12.9 + x * 0.37)) 
      context.fillStyle = seed > 0.5 ? `rgba(255,205,150,${(seed - 0.5) * 0.13 * clamp((y / height - 0.2) * 8)})` : `rgba(10,4,24,${(0.5 - seed) * 0.4 * clamp((y / height - 0.2) * 8)})`
      context.fillRect(x + 1, y + 1, 58 * unit, 23 * unit)
    }
  }
  piers.forEach((x) => {
    drawGlow(context, x, sill - 40 * unit, cell * 0.75, '#d9803a', 0.36)
    const half = (cell - glass) * 0.36
    const column = context.createLinearGradient(x - half, 0, x + half, 0)
    column.addColorStop(0, '#2a1a3c')
    column.addColorStop(0.35, '#6d4860')
    column.addColorStop(0.6, '#8a5c62')
    column.addColorStop(1, '#2c1b3c')
    context.save()
    context.globalAlpha = 0.85
    context.fillStyle = column
    context.fillRect(x - half, height * 0.27, half * 2, floor - height * 0.27)
    context.restore()
    context.fillStyle = '#9a6b66'
    context.fillRect(x - half * 1.18, height * 0.27, half * 2.36, 7 * unit)
    context.fillRect(x - half * 1.18, floor - 14 * unit, half * 2.36, 14 * unit)
    // Nervuras da abóbada, que somem nas estrelas.
    const rib = context.createLinearGradient(0, height * 0.27, 0, -height * 0.02)
    rib.addColorStop(0, 'rgba(154,107,102,0.9)')
    rib.addColorStop(1, 'rgba(154,107,160,0.04)')
    context.strokeStyle = rib
    ;[-1, 1].forEach((side) => [1, 0.55].forEach((bend, order) => {
      context.lineWidth = (7 - order * 3.4) * unit
      context.beginPath()
      context.moveTo(x + side * half * 0.6, height * 0.27)
      context.quadraticCurveTo(x + side * cell * 0.1 * bend, height * 0.08, x + side * cell * 0.5 * bend, -height * 0.03)
      context.stroke()
    }))
    // Tocheiro
    context.fillStyle = '#1c1128'
    context.beginPath()
    context.moveTo(x - 11 * unit, sill - 38 * unit)
    context.lineTo(x + 11 * unit, sill - 38 * unit)
    context.lineTo(x + 4 * unit, sill - 14 * unit)
    context.lineTo(x - 4 * unit, sill - 14 * unit)
    context.fill()
  })

  for (let index = 0; index < count; index += 1) {
    const center = (index + 0.5) * cell
    paintShape(context, () => traceWindow(context, center, glass * 1.13, top - glass * 0.07, sill + 5 * unit), '#7d5562', '#e2a878', 3 * unit, -0.4, -1)
    context.globalCompositeOperation = 'destination-out'
    context.fillStyle = '#000000'
    context.beginPath()
    traceWindow(context, center, glass, top, sill)
    context.fill()
    context.globalCompositeOperation = 'source-over'
    context.save()
    context.beginPath()
    traceWindow(context, center, glass, top, sill)
    context.clip()
    context.strokeStyle = '#2b1b3c'
    context.lineWidth = 6 * unit
    context.beginPath()
    ;[-1, 1].forEach((side) => {
      context.moveTo(center + side * glass * 0.17, sill)
      context.lineTo(center + side * glass * 0.17, top + glass * 0.62)
      context.quadraticCurveTo(center + side * glass * 0.17, top + glass * 0.4, center + side * glass * 0.34, top + glass * 0.3)
      context.moveTo(center + side * glass * 0.17, top + glass * 0.62)
      context.quadraticCurveTo(center + side * glass * 0.14, top + glass * 0.42, center, top + glass * 0.3)
    })
    context.stroke()
    context.lineWidth = 2 * unit
    context.beginPath()
    for (let y = top + glass * 0.8; y < sill; y += 62 * unit) {
      context.moveTo(center - glass / 2, y)
      context.lineTo(center + glass / 2, y)
    }
    context.stroke()
    context.restore()
    context.fillStyle = '#a87866'
    context.fillRect(center - glass * 0.6, sill, glass * 1.2, 9 * unit)
    context.fillStyle = '#4a2e44'
    context.fillRect(center - glass * 0.56, sill + 9 * unit, glass * 1.12, 6 * unit)
  }

  fillGradient(context, -30, floor, width + 60, height - floor, [[0, '#4a2f45'], [0.4, '#33203c'], [1, '#160e24']])
  context.strokeStyle = 'rgba(14,6,26,0.5)'
  context.lineWidth = 1.6 * unit
  context.beginPath()
  for (let index = -14; index <= 14; index += 1) {
    context.moveTo(width / 2 + index * 70 * unit, floor)
    context.lineTo(width / 2 + index * 190 * unit, height)
  }
  for (let row = 1; row < 7; row += 1) {
    const y = floor + (height - floor) * (row / 7) ** 1.6
    context.moveTo(-30, y)
    context.lineTo(width + 30, y)
  }
  context.stroke()
  for (let index = 0; index < count; index += 1) {
    const center = (index + 0.5) * cell
    const beam = context.createLinearGradient(0, floor, 0, height)
    beam.addColorStop(0, 'rgba(176,150,255,0.3)')
    beam.addColorStop(1, 'rgba(176,150,255,0)')
    context.fillStyle = beam
    context.beginPath()
    context.moveTo(center - glass * 0.42, floor)
    context.lineTo(center + glass * 0.42, floor)
    context.lineTo(center + glass * 0.62 + (center - width / 2) * 0.3, height)
    context.lineTo(center - glass * 0.62 + (center - width / 2) * 0.3, height)
    context.fill()
  }
}

/* ── Do lado de fora ──────────────────────────────────────────────────────── */

function drawTrain(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const size = Math.max(20, height * 0.042)
  const cars = 6
  const long = size * (3.2 + cars * 2.5)
  const front = wrap(time * size * 2.1 + long, width + long * 2) 
  const rail = height * 0.6
  for (let index = 0; index < 13; index += 1) {
    const age = (index + wrap(time * 1.8)) / 13
    drawGlow(context, front - size * (0.5 + age * 9), rail - size * (1.5 + age * 2.4) + Math.sin(index * 3) * size * 0.2, size * (0.5 + age * 1.7), '#d9c8ee', 0.42 * (1 - age), false)
  }
  for (let car = 1; car <= cars; car += 1) {
    const x = front - size * (3.1 + car * 2.5)
    context.fillStyle = '#3a1830'
    context.fillRect(x, rail - size * 0.98, size * 2.36, size * 0.86)
    context.fillStyle = '#5c2741'
    context.fillRect(x, rail - size * 1.06, size * 2.36, size * 0.14)
    context.fillStyle = '#ffd98a'
    for (let pane = 0; pane < 5; pane += 1) context.fillRect(x + size * (0.16 + pane * 0.43), rail - size * 0.8, size * 0.28, size * 0.3)
    drawGlow(context, x + size * 1.18, rail - size * 0.6, size * 1.7, FLAME, 0.4)
  }
  context.fillStyle = '#22102a'
  context.fillRect(front - size * 3, rail - size * 1.3, size * 0.9, size * 1.18)
  context.fillRect(front - size * 3.1, rail - size * 1.42, size * 1.1, size * 0.14)
  context.beginPath()
  context.roundRect(front - size * 2.2, rail - size * 0.96, size * 2.1, size * 0.68, size * 0.2)
  context.fill()
  context.fillRect(front - size * 0.62, rail - size * 1.5, size * 0.24, size * 0.6)
  context.fillRect(front - size * 1.36, rail - size * 1.14, size * 0.3, size * 0.24)
  context.fillStyle = '#b98a4a'
  for (let wheel = 0; wheel < 4; wheel += 1) {
    context.beginPath()
    context.arc(front - size * (0.35 + wheel * 0.68), rail - size * 0.17, size * (wheel ? 0.23 : 0.15), 0, TAU)
    context.fill()
  }
  context.fillStyle = '#ffd98a'
  context.fillRect(front - size * 2.8, rail - size * 1.14, size * 0.42, size * 0.36)
  drawGlow(context, front, rail - size * 0.6, size * 2.2, '#ffe7ae', 0.9)
}

function drawRider(context: Context, x: number, y: number, size: number, tilt: number, color: string, flutter: number) {
  for (let index = 1; index < 9; index += 1) {
    drawGlow(context, x - size * (0.5 + index * 0.17), y - Math.sin(tilt) * size * index * 0.17 + size * 0.08, size * (0.26 - index * 0.02), GOLD, 0.5 - index * 0.05)
  }
  context.save()
  context.translate(x, y)
  context.rotate(tilt)
  context.lineCap = 'round'
  context.strokeStyle = '#8a5a34'
  context.lineWidth = size * 0.045
  context.beginPath()
  context.moveTo(-size * 0.42, size * 0.1)
  context.lineTo(size * 0.62, size * 0.02)
  context.stroke()
  paintShape(context, () => {
    context.moveTo(-size * 0.38, size * 0.07)
    context.quadraticCurveTo(-size * 0.62, -size * 0.03, -size * 0.86, size * 0.03)
    context.lineTo(-size * 0.8, size * 0.12)
    context.lineTo(-size * 0.88, size * 0.21)
    context.quadraticCurveTo(-size * 0.6, size * 0.23, -size * 0.38, size * 0.13)
    context.closePath()
  }, '#7a4a22', '#e0a65a', size * 0.03)
  // Capa ao vento, perna dobrada, tronco deitado sobre a vassoura.
  paintShape(context, () => {
    context.moveTo(size * 0.16, -size * 0.3)
    context.quadraticCurveTo(-size * 0.2, -size * (0.36 + Math.sin(flutter) * 0.05), -size * 0.66, -size * (0.22 + Math.sin(flutter - 1) * 0.08))
    context.quadraticCurveTo(-size * 0.4, -size * 0.1, -size * 0.5, -size * (0.02 + Math.sin(flutter - 1.6) * 0.05))
    context.quadraticCurveTo(-size * 0.2, size * 0.02, 0, -size * 0.02)
    context.closePath()
  }, color, '#d8c6ff', size * 0.035)
  paintShape(context, () => traceTaper(context, [-size * 0.04, 0], [size * 0.16, size * 0.16], size * 0.07, size * 0.05), '#241638')
  paintShape(context, () => traceTaper(context, [size * 0.16, size * 0.16], [-size * 0.06, size * 0.24], size * 0.05, size * 0.04), '#241638')
  paintShape(context, () => traceTaper(context, [-size * 0.03, -size * 0.04], [size * 0.2, -size * 0.25], size * 0.09, size * 0.08), shade(color, -0.2), '#d8c6ff', size * 0.03)
  paintShape(context, () => traceTaper(context, [size * 0.2, -size * 0.23], [size * 0.42, size * 0.02], size * 0.045, size * 0.03), color)
  context.fillStyle = '#d9a27c'
  context.beginPath()
  context.arc(size * 0.31, -size * 0.36, size * 0.085, 0, TAU)
  context.fill()
  context.fillStyle = '#2a1710'
  context.beginPath()
  context.ellipse(size * 0.28, -size * 0.39, size * 0.1, size * 0.08, -0.4, Math.PI * 0.8, TAU)
  context.fill()
  context.restore()
}

/* ── No ar ────────────────────────────────────────────────────────────────── */

function paintCandle(context: Context) {
  const wax = context.createLinearGradient(-8, 0, 8, 0)
  wax.addColorStop(0, '#d9b98a')
  wax.addColorStop(0.4, '#fff3d8')
  wax.addColorStop(1, '#b08a68')
  context.fillStyle = wax
  context.beginPath()
  context.roundRect(-7, -22, 14, 58, 3)
  context.roundRect(-8, -22, 5, 20, 2.5)
  context.roundRect(3, -22, 4.5, 32, 2.2)
  context.fill()
  fillGradient(context, -7, -22, 14, 22, [[0, 'rgba(255,190,90,0.75)'], [1, 'rgba(255,190,90,0)']])
}

/** Livro aberto que bate as capas como asas. */
function drawBook(context: Context, x: number, y: number, size: number, facing: number, flap: number, color: string) {
  const beat = 0.35 + Math.sin(flap) * 0.62
  context.save()
  context.translate(x, y - Math.sin(flap) * size * 0.12)
  context.rotate(-0.12 * facing)
  ;[-1, 1].forEach((side) => {
    const tipX = side * size * Math.cos(beat)
    const tipY = -Math.sin(beat) * size
    const drop = size * 0.62
    const trace = (inset: number, sag: number) => () => {
      context.moveTo(0, inset)
      context.quadraticCurveTo(tipX * 0.45, tipY * 0.5 - size * 0.16 - sag, tipX * (1 - inset / size), tipY + inset * 0.4 - sag)
      context.lineTo(tipX * (1 - inset / size) + facing * size * 0.12, tipY + drop - inset - sag)
      context.quadraticCurveTo(tipX * 0.45 + facing * size * 0.1, tipY * 0.5 + drop - size * 0.16 - inset - sag, facing * size * 0.12, drop - inset)
      context.closePath()
    }
    paintShape(context, trace(0, 0), color, '#ffd98a', size * 0.05)
    paintShape(context, trace(size * 0.07, size * 0.05), side === facing ? '#fff0cf' : '#d9c3a4', '#ffffff', size * 0.05)
    context.strokeStyle = 'rgba(90,60,60,0.45)'
    context.lineWidth = Math.max(0.7, size * 0.022)
    context.beginPath()
    for (let line = 1; line < 5; line += 1) {
      const down = drop * (0.12 + line * 0.15)
      context.moveTo(tipX * 0.2, tipY * 0.24 + down - size * 0.05)
      context.lineTo(tipX * 0.82, tipY * 0.8 + down - size * 0.07)
    }
    context.stroke()
  })
  context.restore()
}

type Owl = { y: number; size: number; direction: number }

function owlPoint(owl: Owl, progress: number, { width, height }: LivingSceneViewport) {
  const margin = 110
  const u = owl.direction > 0 ? progress : 1 - progress
  return { x: lerp(-margin, width + margin, u), y: height * (owl.y + Math.sin(progress * Math.PI) * 0.07 + Math.sin(progress * 9) * 0.012) }
}

function drawOwl(context: Context, x: number, y: number, size: number, facing: number, flap: number, tone: string, carrying: boolean) {
  const rim = '#ffe2a8'
  context.save()
  context.translate(x, y - Math.sin(flap - 0.6) * size * 0.06)
  context.scale(facing, 1)
  const wing = { span: size * 1.12, chord: size * 0.46, color: shade(tone, -0.12), tip: shade(tone, -0.45), rim }
  drawWing(context, [size * 0.12, -size * 0.12], -1, flap, 1, { ...wing, color: shade(tone, -0.35) })
  if (carrying) drawLetter(context, size * 0.02, size * 0.42, size * 0.3, 0.06, 1)
  paintShape(context, () => {
    context.moveTo(-size * 0.34, size * 0.02)
    context.lineTo(-size * 0.74, size * 0.02)
    context.quadraticCurveTo(-size * 0.7, size * 0.16, -size * 0.6, size * 0.2)
    context.lineTo(-size * 0.24, size * 0.16)
  }, shade(tone, -0.35), rim, size * 0.03)
  const body = context.createLinearGradient(0, -size * 0.25, 0, size * 0.28)
  body.addColorStop(0, tone)
  body.addColorStop(1, shade(tone, 0.45))
  paintShape(context, () => context.ellipse(-size * 0.04, size * 0.02, size * 0.4, size * 0.23, -0.1, 0, TAU), body, rim, size * 0.04)
  context.strokeStyle = shade(tone, -0.4)
  context.lineWidth = size * 0.02
  context.beginPath()
  for (let index = 0; index < 8; index += 1) {
    const markX = -size * (0.24 - (index % 4) * 0.12)
    const markY = size * (0.08 + Math.floor(index / 4) * 0.08)
    context.moveTo(markX - size * 0.03, markY)
    context.quadraticCurveTo(markX, markY + size * 0.04, markX + size * 0.03, markY)
  }
  context.stroke()
  context.strokeStyle = '#d99a3a'
  context.lineWidth = size * 0.035
  context.beginPath()
  context.moveTo(-size * 0.02, size * 0.2)
  context.lineTo(size * 0.01, size * 0.31)
  context.moveTo(size * 0.08, size * 0.19)
  context.lineTo(size * 0.06, size * 0.31)
  context.stroke()
  paintShape(context, () => context.arc(size * 0.34, -size * 0.12, size * 0.21, 0, TAU), tone, rim, size * 0.04)
  ;[[0.3, 0.105], [0.47, 0.085]].forEach(([eye, radius]) => {
    context.fillStyle = shade(tone, 0.62)
    context.beginPath()
    context.ellipse(size * eye, -size * 0.12, size * radius, size * 0.12, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#ffb930'
    context.beginPath()
    context.arc(size * (eye + 0.01), -size * 0.13, size * 0.052, 0, TAU)
    context.fill()
    context.fillStyle = '#1a1020'
    context.beginPath()
    context.arc(size * (eye + 0.018), -size * 0.13, size * 0.03, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#d99a3a'
  context.beginPath()
  context.moveTo(size * 0.37, -size * 0.09)
  context.lineTo(size * 0.44, -size * 0.09)
  context.lineTo(size * 0.41, -size * 0.01)
  context.fill()
  drawWing(context, [size * 0.12, -size * 0.1], 1, flap, 1, wing)
  context.restore()
}

function drawLetter(context: Context, x: number, y: number, size: number, tilt: number, alpha: number) {
  context.save()
  context.globalAlpha *= alpha
  context.translate(x, y)
  context.rotate(tilt)
  context.fillStyle = '#fff0cf'
  context.fillRect(-size * 0.7, -size * 0.45, size * 1.4, size * 0.9)
  context.strokeStyle = '#b08a5e'
  context.lineWidth = size * 0.06
  context.beginPath()
  context.moveTo(-size * 0.7, -size * 0.45)
  context.lineTo(0, size * 0.1)
  context.lineTo(size * 0.7, -size * 0.45)
  context.stroke()
  context.fillStyle = '#7a4fb5'
  context.beginPath()
  context.arc(0, size * 0.08, size * 0.16, 0, TAU)
  context.fill()
  context.restore()
}

/** Constelação que gira no teto quando a turma acerta. */
function drawHalo(context: Context, x: number, y: number, radius: number, time: number, alpha: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  context.scale(1, 0.62)
  ;[1, 0.66].forEach((part, ring) => {
    const points = ring ? 5 : 9
    const turn = time * (ring ? -0.5 : 0.32)
    context.strokeStyle = withAlpha(ring ? VIOLET : GOLD, 0.6 * alpha)
    context.lineWidth = 2
    context.beginPath()
    for (let index = 0; index <= points; index += 1) {
      const angle = turn + (index * (ring ? 2 : 4) / points) * TAU
      context.lineTo(Math.cos(angle) * radius * part, Math.sin(angle) * radius * part)
    }
    context.stroke()
    for (let index = 0; index < points; index += 1) {
      const angle = turn + (index / points) * TAU
      drawGlow(context, Math.cos(angle) * radius * part, Math.sin(angle) * radius * part, radius * 0.16, ring ? '#c9adff' : '#ffe6a8', alpha)
    }
  })
  drawGlow(context, 0, 0, radius * 1.3, VIOLET, 0.35 * alpha)
  context.restore()
}

/* ── Gente e objetos ──────────────────────────────────────────────────────── */

const PORTRAITS = [
  { robe: '#7a2f45', hair: '#e8e2d8', beard: true, back: '#3f5a56' },
  { robe: '#2f5f74', hair: '#3a1c14', beard: false, back: '#7a5a34' },
  { robe: '#5a3f8a', hair: '#b5622a', beard: true, back: '#3a4a74' },
  { robe: '#8a5a24', hair: '#1c1420', beard: false, back: '#54345c' },
]

function drawPortraits(context: Context, layout: ReturnType<typeof hallOf>, shift: number, time: number, party: number) {
  const { piers, cell, glass, unit, sill } = layout
  const wide = Math.min(92 * unit, (cell - glass) * 0.8)
  const tall = wide * 1.28
  piers.slice(1, -1).forEach((x, pier) => [0, 1].forEach((row) => {
    const index = pier * 2 + row
    const person = PORTRAITS[index % PORTRAITS.length]
    const y = sill - 118 * unit - tall * (0.5 + row * 1.2)
    context.save()
    context.translate(x + shift, y)
    context.rotate(Math.sin(time * 0.9 + index) * 0.012 + party * Math.sin(time * 9 + index) * 0.03)
    context.fillStyle = '#5c3512'
    context.fillRect(-wide * 0.5, -tall * 0.5, wide, tall)
    context.strokeStyle = '#e0a748'
    context.lineWidth = wide * 0.07
    context.strokeRect(-wide * 0.46, -tall * 0.47, wide * 0.92, tall * 0.94)
    context.beginPath()
    context.rect(-wide * 0.4, -tall * 0.42, wide * 0.8, tall * 0.84)
    context.clip()
    fillGradient(context, -wide * 0.4, -tall * 0.42, wide * 0.8, tall * 0.84, [[0, shade(person.back, 0.25)], [1, shade(person.back, -0.45)]])
    // De vez em quando o retratado sai de um quadro e volta.
    const stroll = wrap(time * 0.055 + index * 0.23)
    const walk = stroll > 0.86 ? Math.sin(((stroll - 0.86) / 0.14) * Math.PI) : 0
    const nod = Math.sin(time * 1.3 + index * 2)
    context.translate(smoothstep(walk) * wide * 1.1 * (index % 2 ? 1 : -1) + nod * wide * 0.02, party * Math.abs(Math.sin(time * 6 + index)) * -wide * 0.08)
    context.fillStyle = person.robe
    context.beginPath()
    context.ellipse(0, tall * 0.5, wide * 0.36, tall * 0.38, 0, 0, TAU)
    context.fill()
    if (party > 0.12) {
      const wave = Math.sin(time * 8 + index) * 0.3
      paintShape(context, () => traceTaper(context, [wide * 0.24, tall * 0.26], [wide * (0.32 + wave * 0.12), -tall * 0.14], wide * 0.08, wide * 0.06), shade(person.robe, 0.12))
      context.fillStyle = SKINS[index % 4]
      context.beginPath()
      context.arc(wide * (0.32 + wave * 0.12), -tall * 0.18, wide * 0.06, 0, TAU)
      context.fill()
    }
    const look = Math.sin(time * 0.5 + index * 1.9) * wide * 0.03
    context.fillStyle = person.hair
    context.beginPath()
    context.ellipse(0, -tall * 0.08, wide * 0.22, tall * (person.beard ? 0.18 : 0.21), 0, 0, TAU)
    context.fill()
    context.fillStyle = SKINS[index % 4]
    context.beginPath()
    context.ellipse(look * 0.5, -tall * 0.04, wide * 0.16, tall * 0.15, 0, 0, TAU)
    context.fill()
    if (person.beard) {
      context.fillStyle = person.hair
      context.beginPath()
      context.moveTo(-wide * 0.16, -tall * 0.02)
      context.quadraticCurveTo(0, tall * 0.08, wide * 0.16, -tall * 0.02)
      context.quadraticCurveTo(wide * 0.14, tall * 0.2, 0, tall * 0.32)
      context.quadraticCurveTo(-wide * 0.14, tall * 0.2, -wide * 0.16, -tall * 0.02)
      context.fill()
    }
    const blink = wrap(time * 0.31 + index * 0.37) > 0.96 ? 0.12 : 1
    context.fillStyle = '#1b1020'
    ;[-1, 1].forEach((side) => {
      context.beginPath()
      context.ellipse(side * wide * 0.06 + look, -tall * 0.06, wide * 0.02, wide * 0.026 * blink, 0, 0, TAU)
      context.fill()
    })
    context.restore()
  }))
}

type Spot = { x: number; y: number; size: number; facing: number }

/** Espera, arma o golpe para trás, solta e se recompõe. */
function castCurve(clock: number) {
  if (clock < 0.7) return -smoothstep(clock / 0.7)
  if (clock < 1.02) return lerp(-1, 1, smoothstep((clock - 0.7) / 0.32))
  if (clock < 1.7) return 1
  return 1 - smoothstep((clock - 1.7) / 0.9)
}

function armOf(cast: number) {
  const back = Math.max(0, -cast)
  const front = Math.max(0, cast)
  return { upper: 0.75 + back * 1.45 + front * 0.86, lower: 1.55 + back * 1.6 + front * 0.12, lean: front * 0.12 - back * 0.1 }
}

function wandOf(size: number, cast: number) {
  const { upper, lower, lean } = armOf(cast)
  const shoulder: Point = [size * (0.05 + lean * 0.7), -size * 0.73]
  const elbow = reach(shoulder, upper, size * 0.16)
  const hand = reach(elbow, lower, size * 0.16)
  return { shoulder, elbow, hand, tip: reach(hand, lower + 0.12, size * 0.17), lean }
}

function wandTip(spot: Spot, cast: number): Point {
  const { tip } = wandOf(spot.size, cast)
  return [spot.x + tip[0] * spot.facing, spot.y + tip[1]]
}

/** Aluno de beca simples; a barra e o capuz seguem o movimento com atraso. */
function drawStudent(context: Context, spot: Spot, cast: number, time: number, index: number, party: number) {
  const { size, facing } = spot
  const { shoulder, elbow, hand, tip, lean } = wandOf(size, cast)
  const breath = Math.sin(time * 1.6) * size * 0.004
  const robe = ['#3a2a5c', '#2c2f58', '#4a2a50', '#273a54'][index]
  const rim = '#ffcf7a'
  const hem = Math.sin(time * 1.3) * size * 0.015 - cast * size * 0.03
  const hop = party > 0.2 ? Math.max(0, Math.sin(time * 6)) * size * 0.05 * party : 0
  context.save()
  context.translate(spot.x, spot.y)
  context.fillStyle = 'rgba(8,2,18,0.45)'
  context.beginPath()
  context.ellipse(0, size * 0.005, size * 0.27, size * 0.035, 0, 0, TAU)
  context.fill()
  context.translate(0, -hop)
  context.scale(facing, 1)
  context.lineCap = 'round'
  const body: Point = [lean * size * 0.7, breath]

  // Braço de trás, aberto para o equilíbrio.
  const farElbow = reach([body[0] - size * 0.06, -size * 0.72], -0.75 - Math.max(0, cast) * 0.5, size * 0.15)
  const farHand = reach(farElbow, -0.35 - Math.max(0, cast) * 0.9, size * 0.14)
  paintShape(context, () => traceTaper(context, [body[0] - size * 0.06, -size * 0.72], farElbow, size * 0.045, size * 0.05), shade(robe, -0.35))
  paintShape(context, () => traceTaper(context, farElbow, farHand, size * 0.045, size * 0.058), shade(robe, -0.35))
  context.fillStyle = shade(SKINS[index], -0.25)
  context.beginPath()
  context.arc(farHand[0] - size * 0.01, farHand[1] + size * 0.05, size * 0.024, 0, TAU)
  context.fill()

  context.fillStyle = '#120a1c'
  context.beginPath()
  context.ellipse(-size * 0.09, -size * 0.008, size * 0.06, size * 0.022, 0, 0, TAU)
  context.ellipse(size * 0.12, -size * 0.004, size * 0.065, size * 0.024, 0, 0, TAU)
  context.fill()
  const cloth = context.createLinearGradient(-size * 0.2, 0, size * 0.2, 0)
  cloth.addColorStop(0, shade(robe, -0.5))
  cloth.addColorStop(0.55, robe)
  cloth.addColorStop(1, shade(robe, 0.14))
  paintShape(context, () => {
    context.moveTo(body[0] - size * 0.1, -size * 0.765 + body[1])
    context.quadraticCurveTo(body[0], -size * 0.82 + body[1], body[0] + size * 0.09, -size * 0.765 + body[1])
    context.quadraticCurveTo(size * 0.1, -size * 0.45, size * 0.2 + hem * 0.4, -size * 0.03)
    context.quadraticCurveTo(size * 0.1, -size * 0.005, size * 0.02 + hem * 0.6, -size * 0.022)
    context.quadraticCurveTo(-size * 0.1, size * 0.004, -size * 0.23 + hem, -size * 0.03)
    context.quadraticCurveTo(-size * 0.11, -size * 0.42, body[0] - size * 0.1, -size * 0.765 + body[1])
    context.closePath()
  }, cloth, rim, size * 0.016, 1, -0.6)
  // Camisa e colete pela abertura, dobras e fecho.
  context.fillStyle = '#efe6d2'
  context.beginPath()
  context.moveTo(body[0] - size * 0.005, -size * 0.785)
  context.lineTo(body[0] + size * 0.062, -size * 0.78)
  context.lineTo(body[0] + size * 0.05, -size * 0.62)
  context.closePath()
  context.fill()
  context.strokeStyle = shade(robe, -0.45)
  context.lineWidth = size * 0.012
  context.beginPath()
  ;[-0.12, -0.03, 0.11].forEach((fold, order) => {
    context.moveTo(body[0] + fold * size * 0.4, -size * (0.52 - order * 0.05))
    context.quadraticCurveTo(fold * size * 0.8, -size * 0.3, fold * size * 1.3 + hem * 0.7, -size * 0.04)
  })
  context.stroke()
  context.strokeStyle = '#d9a34a'
  context.lineWidth = size * 0.009
  context.beginPath()
  context.moveTo(body[0] + size * 0.05, -size * 0.62)
  context.quadraticCurveTo(size * 0.06, -size * 0.35, size * 0.1 + hem * 0.5, -size * 0.02)
  context.stroke()

  // Capuz, cabeça e cabelo.
  paintShape(context, () => context.ellipse(body[0] - size * 0.06, -size * 0.77 + body[1], size * 0.085, size * 0.05, 0.35, 0, TAU), shade(robe, -0.22), rim, size * 0.012)
  const head: Point = [body[0] + size * 0.012 + lean * size * 0.2, -size * 0.885 + body[1]]
  const hair = HAIRS[index]
  if (index % 2 === 1) {
    paintShape(context, () => {
      context.moveTo(head[0] - size * 0.02, head[1] - size * 0.09)
      context.quadraticCurveTo(head[0] - size * 0.14, head[1] - size * 0.03, head[0] - size * 0.12 + hem * 0.7, head[1] + size * 0.2)
      context.quadraticCurveTo(head[0] - size * 0.02, head[1] + size * 0.17, head[0] + size * 0.01, head[1] + size * 0.05)
      context.closePath()
    }, hair, shade(hair, 0.4), size * 0.01)
  }
  context.fillStyle = shade(SKINS[index], -0.18)
  context.fillRect(head[0] - size * 0.026, head[1] + size * 0.03, size * 0.046, size * 0.07)
  paintShape(context, () => {
    context.ellipse(head[0], head[1], size * 0.062, size * 0.074, 0, 0, TAU)
    context.moveTo(head[0] + size * 0.055, head[1] - size * 0.012)
    context.lineTo(head[0] + size * 0.079, head[1] + size * 0.014)
    context.lineTo(head[0] + size * 0.05, head[1] + size * 0.022)
  }, SKINS[index], '#ffe6bd', size * 0.012)
  context.fillStyle = '#1b1020'
  context.beginPath()
  context.ellipse(head[0] + size * 0.036, head[1] - size * 0.01, size * 0.007, size * 0.011, 0, 0, TAU)
  context.fill()
  paintShape(context, () => {
    context.moveTo(head[0] + size * 0.05, head[1] - size * 0.03)
    context.quadraticCurveTo(head[0] + size * 0.07, head[1] - size * 0.1, head[0] - size * 0.005, head[1] - size * 0.1)
    context.quadraticCurveTo(head[0] - size * 0.09, head[1] - size * 0.09, head[0] - size * 0.076, head[1] + size * 0.02)
    context.lineTo(head[0] - size * 0.045, head[1] + size * 0.045)
    context.quadraticCurveTo(head[0] - size * 0.02, head[1] - size * 0.035, head[0] + size * 0.05, head[1] - size * 0.03)
    context.closePath()
  }, hair, shade(hair, 0.45), size * 0.012)

  // Braço da varinha com manga larga.
  context.strokeStyle = '#a8743e'
  context.lineWidth = size * 0.014
  context.beginPath()
  context.moveTo(hand[0], hand[1])
  context.lineTo(tip[0], tip[1])
  context.stroke()
  context.fillStyle = SKINS[index]
  context.beginPath()
  context.arc(hand[0], hand[1], size * 0.027, 0, TAU)
  context.fill()
  paintShape(context, () => traceTaper(context, shoulder, elbow, size * 0.052, size * 0.052), robe, rim, size * 0.012, 0.6, -1)
  const cuff = reach(hand, armOf(cast).lower + Math.PI, size * 0.03)
  const across = armOf(cast).lower + Math.PI / 2
  const near = reach(cuff, across, size * 0.045)
  const far = reach(cuff, across, -size * 0.05)
  const elbowTop = reach(elbow, across, size * 0.05)
  const elbowLow = reach(elbow, across, -size * 0.045)
  paintShape(context, () => {
    context.moveTo(elbowTop[0], elbowTop[1])
    context.lineTo(near[0], near[1])
    context.quadraticCurveTo(cuff[0] + size * 0.025, cuff[1] + size * 0.05, far[0], far[1] + size * 0.085)
    context.quadraticCurveTo(lerp(elbowLow[0], far[0], 0.4), lerp(elbowLow[1], far[1], 0.4) + size * 0.03, elbowLow[0], elbowLow[1])
    context.closePath()
  }, shade(robe, 0.06), rim, size * 0.009, 0.4, -1)
  drawGlow(context, tip[0], tip[1], size * (0.11 + Math.max(0, cast) * 0.16 + Math.max(0, -cast) * 0.1), SPELLS[index], 0.95)
  context.restore()
}

/** Alunos de costas na mesa da frente: ombros, cabelo e luz dourada nas bordas. */
function paintPupil(context: Context, index: number) {
  const rim = withAlpha(GOLD, 0.85)
  paintShape(context, () => {
    context.moveTo(-54, 85)
    context.quadraticCurveTo(-52, 14, -18, 4)
    context.lineTo(18, 4)
    context.quadraticCurveTo(52, 14, 54, 85)
    context.closePath()
  }, ['#1c1332', '#1a1734', '#23132e', '#171a30', '#1f1430'][index], rim, 3, 0.2, -1)
  const hair = ['#2a1710', '#4a2414', '#120c18', '#6b4524', '#33170f'][index]
  paintShape(context, () => {
    if (index === 1) context.arc(0, -52, 13, 0, TAU)
    if (index === 3) {
      context.moveTo(28, -20)
      context.quadraticCurveTo(34, 30, 20, 44)
      context.lineTo(-20, 44)
      context.quadraticCurveTo(-34, 30, -28, -20)
    }
    context.moveTo(27, -16)
    context.ellipse(0, -16, 27, 31, 0, 0, TAU)
    if (index === 4) {
      ;[-20, -8, 6, 19].forEach((x, order) => {
        context.moveTo(x + 13, -38)
        context.arc(x, -36 - (order % 2) * 6, 13, 0, TAU)
      })
    }
  }, hair, rim, 3, 0.2, -1)
}

function drawCauldron(
  context: Context, x: number, y: number, size: number, time: number,
  bubbles: ReadonlyArray<{ x: number; age: number; size: number }>, puff: number, party: number,
) {
  const green = '#7dffb0'
  for (let index = 0; index < 9; index += 1) {
    const age = wrap(time * 0.16 + index / 9)
    drawGlow(context, x + Math.sin(age * 6 + index * 2) * size * (0.1 + age * 0.35), y - size * (1 + age * (1.7 + puff)), size * (0.3 + age * 0.6 + puff * 0.4), index % 2 ? green : VIOLET, (0.32 + puff * 0.35) * Math.sin(age * Math.PI))
  }
  drawGlow(context, x, y - size * 0.04, size * 1.2, '#ff7a2a', 0.6 + Math.sin(time * 8) * 0.06)
  for (let index = 0; index < 5; index += 1) drawFire(context, x + (index - 2) * size * 0.2, y + size * 0.02, size * (0.24 + (index % 2) * 0.06), time * 7 + index * 1.7)
  const iron = context.createLinearGradient(x - size * 0.6, 0, x + size * 0.6, 0)
  iron.addColorStop(0, '#120c1c')
  iron.addColorStop(0.4, '#463a5c')
  iron.addColorStop(1, '#150e20')
  paintShape(context, () => {
    context.moveTo(x - size * 0.5, y - size * 0.86)
    context.bezierCurveTo(x - size * 0.8, y - size * 0.34, x - size * 0.42, y - size * 0.1, x, y - size * 0.1)
    context.bezierCurveTo(x + size * 0.42, y - size * 0.1, x + size * 0.8, y - size * 0.34, x + size * 0.5, y - size * 0.86)
    context.closePath()
  }, iron, '#ff9a4a', size * 0.05, 0, 1)
  context.fillStyle = '#2a2038'
  context.beginPath()
  context.ellipse(x, y - size * 0.86, size * 0.58, size * 0.15, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#3ddc8a'
  context.beginPath()
  context.ellipse(x, y - size * 0.86, size * 0.48, size * 0.1, 0, 0, TAU)
  context.fill()
  // A colher mexe sozinha.
  const stir = time * 1.9
  context.strokeStyle = '#b98250'
  context.lineCap = 'round'
  context.lineWidth = size * 0.055
  context.beginPath()
  context.moveTo(x + Math.cos(stir) * size * 0.28, y - size * (0.86 - Math.sin(stir) * 0.05))
  context.lineTo(x + Math.cos(stir) * size * 0.42 + size * 0.12, y - size * 1.5)
  context.stroke()
  bubbles.forEach((bubble) => {
    const rise = bubble.age / 2
    context.fillStyle = withAlpha('#c9ffe0', 0.85 * Math.sin(rise * Math.PI))
    context.beginPath()
    context.arc(x + bubble.x * size * 0.75 + Math.sin(rise * 8 + bubble.x * 20) * size * 0.05, y - size * (0.88 + rise * (0.5 + party * 0.8)), size * 0.06 * bubble.size * (0.5 + rise * 0.7), 0, TAU)
    context.fill()
  })
  drawGlow(context, x, y - size * 0.9, size * 0.8, green, 0.5)
}

function spellPoint({ from, to, bend }: { from: Point; to: Point; bend: number }, progress: number): Point {
  const t = smoothstep(progress) * 0.5 + clamp(progress) * 0.5
  return [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t) - Math.sin(t * Math.PI) * bend + Math.sin(t * 16) * 5 * Math.sin(t * Math.PI),
  ]
}
