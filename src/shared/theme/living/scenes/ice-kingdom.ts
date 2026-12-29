import { createLayer, createSprite, drawGlow, fillGradient, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { bendJoint, createMist, createSparks, createStars, paintShape, reach, sceneScale, stepFoot, traceTaper, type Point } from './adventure-kit'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const ICE = '#8fe3ff'
const VIOLET = '#c6a4ff'
const FROST = '#f0fbff'
const AURORA = ['#58f0c8', '#6fb4ff', '#b77bff', '#ff8fd8']

/** Torres do palácio: deslocamento, largura e altura, em partes do tamanho. */
const TOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.62, 0.13, 0.5], [0.62, 0.13, 0.54], [-0.42, 0.15, 0.72], [0.42, 0.15, 0.68], [-0.22, 0.16, 0.9], [0.22, 0.16, 0.95], [0, 0.22, 1.24],
]

/** Reino de gelo: palácio que cresce em cristais, aurora, patinadora de capa, ponte de gelo e baleia sob o lago. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent, viewport: initial }) {
    const sky = createLayer(paintSky, 30)
    const far = createLayer(paintMountains, 40)
    const palace = createLayer(paintPalace, 40)
    const cliffs = createLayer(paintCliffs, 40)
    const lake = createLayer(paintLake, 0)
    const banks = createLayer(paintBanks, 20)
    const stars = createStars(random, 170, '#eaf4ff')
    const mist = createMist(random, '#bfe0ff', 7)
    const sparks = createSparks(random, 300)
    const flakeSprites = Array.from({ length: 6 }, (_, index) => createSprite(120, 120, (context) => paintFlake(context, index), 1.4))
    const flakes = Array.from({ length: 62 }, (_, index) => {
      const near = (index / 62) ** 2.2
      return { x: random(), y: random(), near, kind: index % 6, spin: (random() - 0.5) * 0.9, phase: random() * TAU, speed: 0.028 + near * 0.06 }
    })
    const ribbon: Array<{ x: number; y: number; z: number }> = []
    const trail: Array<{ x: number; y: number; age: number }> = []
    const drops = Array.from({ length: 46 }, () => ({ x: random(), y: random(), speed: 0.35 + random() * 0.4, long: 0.5 + random() }))
    const growth = TOWERS.map(() => 1)
    const critters = [
      { x: 0.055, lag: 0, size: 78, tone: '#e4f1ff' },
      { x: 0.135, lag: 1.9, size: 58, tone: '#d8d4ff' },
      { x: 0.9, lag: 0.9, size: 70, tone: '#dff6ff' },
      { x: 0.965, lag: 2.7, size: 90, tone: '#e9e4ff' },
    ]

    let view = initial
    let time = 0
    let party = 0
    let chill = 0
    let gust = 0
    let spin = 0
    let twirl = 0
    let nextTwirl = 5
    let bridge = 0.35
    let nextSlide = 6
    let slideAge = -1
    let regrow = 0
    let nextSound = 5
    let nextPoint = 0

    const skater = () => {
      const { width, height } = view
      const wide = width > height
      const t = time * 0.42
      const x = width * (0.5 + Math.sin(t) * (wide ? 0.27 : 0.22))
      const depth = Math.sin(t * 2) * 0.5 + 0.5
      const y = height * lerp(wide ? 0.835 : 0.8, wide ? 0.905 : 0.86, depth)
      return { x, y, depth, facing: Math.cos(t) >= 0 ? 1 : -1, pace: Math.abs(Math.cos(t)), size: 232 * sceneScale(view) * lerp(0.86, 1.04, depth) }
    }

    return {
      resize(viewport) {
        view = viewport
        ribbon.length = 0
        trail.length = 0
      },
      update(delta) {
        time += delta
        party = Math.max(0, party - delta / 4)
        chill = Math.max(0, chill - delta / 2.4)
        gust *= Math.exp(-0.7 * delta)
        nextSound -= delta
        const unit = sceneScale(view)

        // Pirueta: acelera ao fechar os braços e desacelera ao abrir.
        nextTwirl -= delta
        if (nextTwirl <= 0 && twirl === 0) {
          twirl = 0.001
          nextTwirl = 9 + random() * 4
        }
        if (twirl > 0) {
          twirl += delta / 2.8
          if (twirl >= 1) twirl = party > 0.35 ? 0.001 : 0
        }
        const tuck = Math.sin(clamp(twirl) * Math.PI)
        spin = twirl > 0 ? spin + delta * (3 + tuck * 9) : 0

        const { x, y, size, facing } = skater()
        trail.unshift({ x, y, age: 0 })
        trail.forEach((mark) => { mark.age += delta })
        while (trail.length && trail[trail.length - 1].age > 3.4) trail.pop()
        const orbit = time * (2.1 + tuck * 2.4 + party * 1.4)
        const tip = {
          x: x + Math.cos(orbit) * size * (0.42 + tuck * 0.2 + party * 0.25) - facing * size * 0.08,
          y: y - size * (0.5 + Math.sin(orbit * 0.43) * 0.36 + party * 0.18),
          z: Math.sin(orbit),
        }
        nextPoint -= delta
        if (nextPoint <= 0) {
          ribbon.unshift(tip)
          if (ribbon.length > 34) ribbon.pop()
          nextPoint += 1 / 30
        }
        if (random() < delta * (16 + party * 50 + tuck * 40)) {
          sparks.emit(tip.x, tip.y, { count: 1, speed: 60 * unit, color: [FROST, ICE, VIOLET], ttl: 1.3, size: 2.6 * unit, gravity: 26 })
        }

        bridge = clamp(bridge + delta * (party > 0 ? 0.9 : 0.05))
        regrow = Math.max(0, regrow - delta)
        growth.forEach((amount, index) => {
          const pulse = 0.94 + Math.sin(time * 0.4 + index * 1.3) * 0.06
          const target = pulse + (regrow > 0 ? 0.16 : 0)
          growth[index] = amount + (target - amount) * Math.min(1, delta * (1.2 + index * 0.25))
        })

        nextSlide -= delta
        if (nextSlide <= 0 && slideAge < 0) {
          slideAge = 0
          nextSlide = 11 + random() * 5
        }
        if (slideAge >= 0) {
          slideAge += delta / 5.2
          if (slideAge > 1) slideAge = -1
        }
        flakes.forEach((flake) => {
          flake.y += flake.speed * delta * (1 + gust * 1.5)
          flake.x += (0.006 + gust * 0.16) * (0.4 + flake.near) * delta + Math.sin(time * 0.8 + flake.phase) * 0.006 * delta
          if (flake.y > 1.1) flake.y -= 1.2
          if (flake.x > 1.08) flake.x -= 1.16
        })
        drops.forEach((drop) => { drop.y = wrap(drop.y + drop.speed * delta) })
        sparks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          gust = Math.max(gust, 0.5)
          if (twirl === 0) twirl = 0.001
        }
        if (moment === 'correct' || moment === 'game-end') {
          const finale = moment === 'game-end'
          party = finale ? 2.3 : 1
          regrow = finale ? 9 : 3.6
          bridge = 0
          gust = 1
          twirl = 0.001
          chill = 0
          const { width, height } = view
          const unit = sceneScale(view)
          const spot = palaceSpot(view)
          TOWERS.forEach(([offset, , tall]) => sparks.emit(spot.x + offset * spot.size, spot.y - tall * spot.size, {
            count: finale ? 26 : 16, speed: 230 * unit, color: [FROST, ICE, VIOLET, '#ffd0f0'], ttl: 1.8, size: 3 * unit, gravity: 60,
          }))
          sparks.emit(width / 2, height * 0.8, { count: 30, speed: 300 * unit, color: [FROST, ICE], ttl: 1.5, size: 2.6 * unit, gravity: 80, angle: -Math.PI / 2, spread: 2.6 })
          if (nextSound <= 0) {
            emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.4 })
            nextSound = 6
          }
        }
        if (moment === 'wrong') {
          chill = 1
          if (nextSound <= 0) {
            emitAudioEvent?.({ cue: 'ice-crack', x: 0.4, intensity: 0.3 })
            nextSound = 6
          }
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const unit = sceneScale(viewport)
        const wide = width > height
        const cheer = Math.min(1, party)
        const sway = Math.sin(time * 0.11)
        const spot = palaceSpot(viewport)

        sky.draw(context, viewport, sway * 3)
        stars(context, viewport, time, height * 0.5)
        drawAurora(context, viewport, time, cheer)
        far.draw(context, viewport, sway * 6)
        mist(context, viewport, time, height * 0.5, height * 0.62, 0.55)

        // Palácio
        drawGlow(context, spot.x, spot.y - spot.size * 0.5, spot.size * (1.25 + cheer * 0.2), '#7f9dff', 0.5 + cheer * 0.18)
        palace.draw(context, viewport, sway * 9)
        TOWERS.forEach(([offset, wideness, tall], index) => {
          drawSpire(context, spot.x + sway * 9 + offset * spot.size, spot.y - tall * spot.size * 0.6, wideness * spot.size, tall * spot.size * 0.5 * growth[index], index, time, cheer)
        })
        drawPalaceLights(context, spot.x + sway * 9, spot.y, spot.size, time, cheer)

        drawBridge(context, viewport, bridge, time, unit)
        cliffs.draw(context, viewport, sway * 12)
        drawWaterfall(context, viewport, sway * 12, drops, time, unit)
        if (slideAge >= 0) drawSled(context, viewport, slideAge, time, unit)

        lake.draw(context, viewport)
        drawWhale(context, viewport, time, unit)
        drawIceShine(context, viewport, time, cheer)
        if (chill > 0) drawCracks(context, width * (wide ? 0.4 : 0.45), height * 0.885, 210 * unit, chill)

        const herd = wide ? 3 : 2
        for (let index = 0; index < herd; index += 1) {
          drawReindeer(context, wrap(time * 34 * unit + index * 172 * unit + width * 0.55, width + 720 * unit) - 200 * unit, height * (wide ? 0.752 : 0.735) + index * 5 * unit, (118 - index * 9) * unit, time * 34 * unit + index * 172 * unit, time + index)
        }

        const place = skater()
        drawTrail(context, trail, unit)
        drawRibbon(context, ribbon, false, unit, cheer)
        drawSkater(context, place.x, place.y, place.size, place.facing, time, place.pace, twirl, spin, cheer, chill)
        drawRibbon(context, ribbon, true, unit, cheer)

        banks.draw(context, viewport, sway * 6)
        critters.forEach((critter, index) => {
          if (!wide && index % 2 === 0 && index > 0) return
          drawCritter(context, width * critter.x + sway * 6, height * (wide ? 0.915 : 0.875), critter.size * unit, critter.tone, time + critter.lag, cheer, chill, index < 2 ? 1 : -1)
        })
        sparks.draw(context)
        mist(context, viewport, time * 1.5 + 30, height * 0.84, height * 0.97, 0.3)
        flakes.forEach((flake, index) => {
          if (index % 10 >= Math.round(3 + viewport.density * 7)) return
          const x = (flake.x + Math.sin(time * 0.7 + flake.phase) * 0.012) * width
          flakeSprites[flake.kind](context, x, flake.y * height, (0.09 + flake.near * 0.52) * unit, flake.phase + time * flake.spin, 0.55 + (1 - flake.near) * 0.35, 0.35 + Math.abs(Math.cos(time * 0.6 + flake.phase)) * 0.65)
        })
      },
    }
  },
}

function palaceSpot({ width, height }: LivingSceneViewport) {
  const wide = width > height
  return { x: width * (wide ? 0.5 : 0.52), y: height * 0.665, size: Math.min(height * 0.42, width * 0.56) }
}

/* ── Fundo ────────────────────────────────────────────────────────────────── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height * 0.72, [[0, '#090f30'], [0.35, '#1c2a6c'], [0.68, '#4a5fb8'], [1, '#b7b4ee']])
  const x = width * 0.82
  const y = height * 0.2
  const moon = Math.min(width, height) * 0.055
  drawGlow(context, x, y, moon * 6, '#b9c8ff', 0.6)
  context.fillStyle = '#f6f8ff'
  context.beginPath()
  context.arc(x, y, moon, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(150,165,215,0.35)'
  ;[[-0.3, -0.2, 0.24], [0.3, 0.25, 0.28], [0.1, -0.5, 0.14]].forEach(([cx, cy, r]) => {
    context.beginPath()
    context.arc(x + cx * moon, y + cy * moon, r * moon, 0, TAU)
    context.fill()
  })
}

/** Cortinas de luz: colunas largas que ondulam e se somam. */
function drawAurora(context: Context, { width, height, density }: LivingSceneViewport, time: number, party: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  const columns = Math.round(22 + density * 10)
  const step = (width * 1.1) / columns
  for (let band = 0; band < 3; band += 1) {
    const color = AURORA[(band * 2 + 1) % 4]
    const low = AURORA[band]
    const gradient = context.createLinearGradient(0, -height * 0.34, 0, 0)
    gradient.addColorStop(0, withAlpha(color, 0))
    gradient.addColorStop(0.55, withAlpha(color, 0.34 + party * 0.12))
    gradient.addColorStop(0.9, withAlpha(low, 0.52 + party * 0.16))
    gradient.addColorStop(1, withAlpha(low, 0))
    context.fillStyle = gradient
    for (let index = 0; index < columns; index += 1) {
      const u = index / columns
      const fold = Math.sin(u * 7 + time * (0.22 + band * 0.07) + band * 2)
      const base = height * (0.32 + band * 0.045 + fold * 0.06 + Math.sin(u * 15 - time * 0.3 + band) * 0.022)
      const tall = 0.62 + Math.sin(u * 21 + time * 0.55 + band * 3) * 0.25 + party * 0.2
      context.save()
      context.globalAlpha = clamp(0.42 + Math.sin(u * 11 - time * 0.4 + band * 1.7) * 0.38)
      context.translate(u * width * 1.1 - width * 0.05, base)
      context.transform(1, 0, -0.12, tall, 0, 0)
      context.fillRect(0, -height * 0.34, step + 1, height * 0.34)
      context.restore()
    }
  }
  context.restore()
}

function paintMountains(context: Context, { width, height }: LivingSceneViewport) {
  const ranges: ReadonlyArray<readonly [number, number, number, string, string]> = [
    [0.3, 9, 1.3, '#5a62b4', '#aab4ee'], [0.21, 7, 4.1, '#3d499c', '#8fa2e6'],
  ]
  ranges.forEach(([tall, count, seed, dark, light]) => {
    const span = (width + 160) / count
    for (let index = 0; index <= count; index += 1) {
      const x = -80 + index * span + Math.sin(index * 3.7 + seed) * span * 0.25
      const top = height * (0.68 - tall * (0.62 + Math.abs(Math.sin(index * 2.3 + seed)) * 0.42))
      const half = span * (0.8 + Math.abs(Math.cos(index * 1.7)) * 0.25)
      const base = height * 0.7
      const gradient = context.createLinearGradient(0, top, 0, base)
      gradient.addColorStop(0, dark)
      gradient.addColorStop(1, '#7d86cc')
      context.fillStyle = gradient
      context.beginPath()
      context.moveTo(x - half, base)
      context.lineTo(x, top)
      context.lineTo(x + half, base)
      context.fill()
      context.fillStyle = withAlpha(light, 0.75)
      context.beginPath()
      context.moveTo(x, top)
      context.lineTo(x + half * 0.42, top + (base - top) * 0.42)
      context.lineTo(x + half * 0.24, top + (base - top) * 0.36)
      context.lineTo(x + half * 0.16, top + (base - top) * 0.56)
      context.lineTo(x + half * 0.02, top + (base - top) * 0.34)
      context.lineTo(x - half * 0.1, top + (base - top) * 0.3)
      context.fill()
    }
  })
}

/* ── Palácio ──────────────────────────────────────────────────────────────── */

function facet(context: Context, points: ReadonlyArray<Point>, fill: string | CanvasGradient) {
  context.fillStyle = fill
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.closePath()
  context.fill()
}

function paintPalace(context: Context, viewport: LivingSceneViewport) {
  const { x, y, size } = palaceSpot(viewport)
  const s = (value: number) => value * size
  // Encosta de gelo
  ;[[-0.95, 0.35], [0.92, 0.32], [-0.7, 0.22], [0.72, 0.24]].forEach(([offset, tall], index) => {
    facet(context, [[x + s(offset - 0.34), y + s(0.12)], [x + s(offset), y - s(tall)], [x + s(offset + 0.34), y + s(0.12)]], index < 2 ? '#7f95dc' : '#94b4ee')
    facet(context, [[x + s(offset), y - s(tall)], [x + s(offset + 0.34), y + s(0.12)], [x + s(offset + 0.08), y + s(0.12)]], 'rgba(222,242,255,0.7)')
  })
  TOWERS.forEach(([offset, wide, tall], index) => {
    const cx = x + s(offset)
    const half = s(wide / 2)
    const top = y - s(tall * 0.62)
    const body = context.createLinearGradient(cx - half, 0, cx + half, 0)
    body.addColorStop(0, '#4f6fc8')
    body.addColorStop(0.42, '#8fc4f4')
    body.addColorStop(0.6, '#e4f8ff')
    body.addColorStop(1, '#86a0ee')
    context.fillStyle = body
    context.beginPath()
    context.moveTo(cx - half * 1.16, y + s(0.08))
    context.lineTo(cx - half * 0.86, top)
    context.lineTo(cx + half * 0.86, top)
    context.lineTo(cx + half * 1.16, y + s(0.08))
    context.fill()
    facet(context, [[cx - half * 0.86, top], [cx - half * 0.2, top + s(0.05)], [cx - half * 0.34, y + s(0.08)], [cx - half * 1.16, y + s(0.08)]], 'rgba(50,70,170,0.32)')
    facet(context, [[cx + half * 0.3, top], [cx + half * 0.5, top], [cx + half * 0.66, y], [cx + half * 0.36, y]], 'rgba(255,255,255,0.55)')
    // Coroa de cristais no alto da torre
    for (let tooth = -2; tooth <= 2; tooth += 1) {
      facet(context, [[cx + tooth * half * 0.44 - half * 0.24, top + s(0.02)], [cx + tooth * half * 0.5, top - s(0.05 + (2 - Math.abs(tooth)) * 0.012)], [cx + tooth * half * 0.44 + half * 0.24, top + s(0.02)]], tooth % 2 ? '#a9d8fb' : '#e8f8ff')
    }
    context.fillStyle = '#ffdca6'
    const rows = Math.max(2, Math.round(tall * 3.6))
    for (let row = 0; row < rows; row += 1) {
      const wy = lerp(top + s(0.1), y - s(0.14), row / rows)
      if (index === 6 && row > rows - 3) continue
      context.beginPath()
      context.moveTo(cx, wy - s(0.035))
      context.lineTo(cx + half * 0.24, wy)
      context.lineTo(cx + half * 0.24, wy + s(0.034))
      context.lineTo(cx - half * 0.24, wy + s(0.034))
      context.lineTo(cx - half * 0.24, wy)
      context.fill()
    }
  })
  // Muralha, portão e escadaria
  const wall = context.createLinearGradient(0, y - s(0.2), 0, y + s(0.1))
  wall.addColorStop(0, '#d6f0ff')
  wall.addColorStop(1, '#6f8fe0')
  facet(context, [[x - s(0.56), y + s(0.08)], [x - s(0.52), y - s(0.15)], [x - s(0.34), y - s(0.21)], [x - s(0.16), y - s(0.15)], [x, y - s(0.27)], [x + s(0.16), y - s(0.15)], [x + s(0.34), y - s(0.21)], [x + s(0.52), y - s(0.15)], [x + s(0.56), y + s(0.08)]], wall)
  ;[-0.45, -0.26, 0.26, 0.45].forEach((offset, index) => facet(context, [[x + s(offset - 0.05), y + s(0.08)], [x + s(offset), y - s(0.16)], [x + s(offset + 0.05), y + s(0.08)]], index % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(70,90,190,0.28)'))
  facet(context, [[x - s(0.085), y + s(0.06)], [x - s(0.085), y - s(0.1)], [x, y - s(0.2)], [x + s(0.085), y - s(0.1)], [x + s(0.085), y + s(0.06)]], '#3a3f9e')
  for (let step = 0; step < 5; step += 1) {
    const half = s(0.11 + step * 0.034)
    context.fillStyle = step % 2 ? '#a9ccf6' : '#dff4ff'
    context.fillRect(x - half, y + s(0.04 + step * 0.022), half * 2, s(0.024))
  }
}

/** Agulha de cristal no topo da torre: cresce, encolhe um pouco e brilha. */
function drawSpire(context: Context, x: number, y: number, wide: number, tall: number, index: number, time: number, party: number) {
  const half = wide * 0.46
  const facets: ReadonlyArray<readonly [number, number, number, string, string]> = [
    [-0.75, 0.42, 0.42, '#6c8ce4', '#c8e8ff'], [0.75, 0.48, 0.42, '#7f9cf0', '#e0f6ff'], [0, 1, 0.72, '#7fb4f4', '#ffffff'],
  ]
  facets.forEach(([offset, height, breadth, dark, light]) => {
    const cx = x + offset * half
    const top = y - tall * height
    const reachOut = half * breadth
    const lean = offset * half * 0.5
    facet(context, [[cx - reachOut, y], [cx - reachOut * 0.8, y - tall * height * 0.55], [cx + lean, top], [cx, y + wide * 0.08]], dark)
    facet(context, [[cx + reachOut, y], [cx + reachOut * 0.8, y - tall * height * 0.55], [cx + lean, top], [cx, y + wide * 0.08]], light)
    facet(context, [[cx, y + wide * 0.08], [cx + lean, top], [cx + reachOut * 0.3, y - tall * height * 0.5]], '#a4d6fb')
  })
  const gleam = Math.max(0, Math.sin(time * 1.1 + index * 1.9)) ** 3
  drawGlow(context, x, y - tall, wide * (0.6 + gleam * 0.8 + party * 0.8), index % 2 ? VIOLET : ICE, 0.45 + gleam * 0.4)
}

function drawPalaceLights(context: Context, x: number, y: number, size: number, time: number, party: number) {
  drawGlow(context, x, y - size * 0.05, size * (0.26 + party * 0.12), '#ffb8e4', 0.6 + Math.sin(time * 1.3) * 0.1)
  // Um raio de luz sobe pela fachada.
  const climb = wrap(time * 0.16)
  TOWERS.forEach(([offset, , tall], index) => {
    const at = wrap(climb + index * 0.13)
    drawGlow(context, x + offset * size, y - tall * size * 0.62 * at, size * 0.075, index % 2 ? '#ffc8f0' : '#d0f4ff', Math.sin(at * Math.PI) * (0.6 + party * 0.4))
  })
}

/* ── Desfiladeiro ─────────────────────────────────────────────────────────── */

function cliffLine({ width, height }: LivingSceneViewport) {
  const wide = width > height
  return { left: width * (wide ? 0.17 : 0.15), right: width * (wide ? 0.845 : 0.88), top: height * (wide ? 0.44 : 0.5), base: height * 0.715 }
}

function paintCliffs(context: Context, viewport: LivingSceneViewport) {
  const { width } = viewport
  const { left, right, top, base } = cliffLine(viewport)
  const unit = sceneScale(viewport)
  ;[-1, 1].forEach((side) => {
    const edge = side < 0 ? left : right
    const outer = side < 0 ? -50 : width + 50
    const rock = context.createLinearGradient(0, top, 0, base)
    rock.addColorStop(0, '#5a6cc4')
    rock.addColorStop(1, '#26367c')
    context.fillStyle = rock
    context.beginPath()
    context.moveTo(outer, base)
    context.lineTo(outer, top - 34 * unit)
    context.lineTo(lerp(outer, edge, 0.5), top - 20 * unit)
    context.lineTo(edge, top)
    for (let index = 1; index < 7; index += 1) {
      context.lineTo(edge - side * (index % 2 ? 12 : -5) * unit - side * index * 5 * unit, lerp(top, base, index / 7))
    }
    context.lineTo(edge - side * 44 * unit, base)
    context.fill()
    for (let index = 0; index < 13; index += 1) {
      const x = lerp(outer, edge, ((index * 0.618) % 1) * 0.94)
      const y = lerp(top + 14 * unit, base - 60 * unit, (index * 0.37) % 1)
      facet(context, [[x, y], [x + 20 * unit, y + 12 * unit], [x + 11 * unit, y + 64 * unit], [x - 8 * unit, y + 40 * unit]], index % 2 ? 'rgba(150,185,255,0.35)' : 'rgba(20,28,90,0.32)')
    }
    // Neve no alto e pingentes
    context.fillStyle = '#eef8ff'
    context.beginPath()
    context.moveTo(outer, top - 48 * unit)
    context.quadraticCurveTo(lerp(outer, edge, 0.5), top - 44 * unit, edge + side * -9 * unit, top - 9 * unit)
    context.quadraticCurveTo(edge - side * 12 * unit, top + 8 * unit, edge + side * 14 * unit, top + 8 * unit)
    const count = 13
    for (let index = 0; index <= count; index += 1) {
      const x = lerp(edge + side * 6 * unit, outer, index / count)
      const y = lerp(top + 6 * unit, top - 22 * unit, index / count)
      context.lineTo(x + side * 9 * unit, y)
      context.lineTo(x + side * 14 * unit, y + (18 + (index % 4) * 12) * unit)
      context.lineTo(x + side * 19 * unit, y)
    }
    context.lineTo(outer, top - 20 * unit)
    context.fill()
  })
  // Pinheiros nevados na beira
  ;[0.02, 0.07, 0.115, 0.9, 0.945, 0.985].forEach((u, index) => {
    const x = width * u
    const y = top - (30 - (index % 3) * 4) * unit
    const tall = (92 + (index % 3) * 26) * unit
    for (let tier = 0; tier < 4; tier += 1) {
      const ty = y - (tall * tier) / 4.6
      const half = tall * (0.27 - tier * 0.05)
      facet(context, [[x - half, ty], [x, ty - tall * 0.42], [x + half, ty]], '#2c4a94')
      facet(context, [[x - half * 0.2, ty - tall * 0.1], [x, ty - tall * 0.42], [x + half, ty], [x + half * 0.4, ty - tall * 0.08]], '#dcefff')
    }
  })
}

/** Cachoeira congelada: colunas de gelo com um fio de luz que ainda desce. */
function drawWaterfall(context: Context, viewport: LivingSceneViewport, shift: number, drops: ReadonlyArray<{ x: number; y: number; speed: number; long: number }>, time: number, unit: number) {
  const { left, top, base } = cliffLine(viewport)
  const wide = 112 * unit
  const x = Math.max(8 * unit, left - wide - 26 * unit) + shift
  const start = top - 14 * unit
  for (let column = 0; column < 7; column += 1) {
    const cx = x + (column / 6) * wide
    const half = wide * (0.085 + (column % 3) * 0.022)
    const end = base - 6 * unit - ((column * 37) % 5) * 9 * unit
    const ice = context.createLinearGradient(cx - half, 0, cx + half, 0)
    ice.addColorStop(0, '#5f9ae8')
    ice.addColorStop(0.45, '#c8f2ff')
    ice.addColorStop(0.62, '#ffffff')
    ice.addColorStop(1, '#78a8f0')
    context.fillStyle = ice
    context.beginPath()
    context.moveTo(cx - half * 1.2, start)
    context.quadraticCurveTo(cx - half * 1.3, lerp(start, end, 0.5), cx - half * 0.7, lerp(start, end, 0.8))
    context.lineTo(cx, end)
    context.lineTo(cx + half * 0.7, lerp(start, end, 0.8))
    context.quadraticCurveTo(cx + half * 1.3, lerp(start, end, 0.5), cx + half * 1.2, start)
    context.fill()
  }
  context.lineCap = 'round'
  drops.forEach((drop) => {
    const alpha = Math.sin(drop.y * Math.PI)
    context.strokeStyle = `rgba(255,255,255,${alpha * 0.85})`
    context.lineWidth = 2 * unit
    const dx = x + drop.x * wide
    const dy = lerp(start, base, drop.y)
    context.beginPath()
    context.moveTo(dx, dy)
    context.lineTo(dx, dy + 17 * drop.long * unit)
    context.stroke()
  })
  drawGlow(context, x + wide / 2, base - 4 * unit, (92 + Math.sin(time) * 6) * unit, '#d8f2ff', 0.7)
}

/** Ponte que se forma bloco a bloco entre os penhascos, atrás do lago. */
function drawBridge(context: Context, viewport: LivingSceneViewport, grown: number, time: number, unit: number) {
  const { left, right, top } = cliffLine(viewport)
  const count = 26
  const at = (u: number): Point => [lerp(left - 58 * unit, right + 58 * unit, u), top + (4 - Math.sin(u * Math.PI) * 34) * unit]
  for (let index = 0; index < count; index += 1) {
    const u = index / count
    const fromEdge = Math.min(u, 1 - u) * 2
    const born = clamp((grown * 1.25 - fromEdge) * 7)
    if (born <= 0) continue
    const ease = smoothstep(born)
    const [x0, y0] = at(u)
    const [x1, y1] = at((index + 1) / count)
    const drop = (1 - ease) * 40 * unit
    const thick = (at: number) => (11 + (at * 2 - 1) ** 2 * 62) * unit
    const low0 = y0 + thick(u) + drop
    const low1 = y1 + thick((index + 1) / count) + drop
    context.globalAlpha = ease
    facet(context, [[x0, y0 + drop], [x1 + 0.6, y1 + drop], [x1 + 0.6, low1], [x0, low0]], index % 2 ? '#8fbcf6' : '#a3cffa')
    facet(context, [[x0, low0 - 1], [lerp(x0, x1, 0.3), low0 + (14 + (index * 7) % 17) * unit], [lerp(x0, x1, 0.6), low1 - 1]], '#d4efff')
    facet(context, [[x0, y0 + drop], [lerp(x0, x1, 0.55), y0 + drop], [x0, low0]], 'rgba(255,255,255,0.3)')
    facet(context, [[x0, y0 + drop], [x1 + 0.6, y1 + drop], [x1 + 0.6, y1 + 5 * unit + drop], [x0, y0 + 5 * unit + drop]], '#f4fcff')
    facet(context, [[x0 - 2.4 * unit, y0 + drop], [x0, y0 - 19 * unit * ease + drop], [x0 + 2.4 * unit, y0 + drop]], '#dff4ff')
    if (born < 1) drawGlow(context, x0, y0 + drop, 34 * unit, FROST, 0.9)
  }
  context.globalAlpha = 1
  const [gx, gy] = at(wrap(time * 0.11))
  if (Math.min(wrap(time * 0.11), 1 - wrap(time * 0.11)) * 2 < grown * 1.2) drawGlow(context, gx, gy, 42 * unit, '#ffffff', 0.7)
}

/** Trenó que desce a neve da margem direita, salta e desliza pelo gelo. */
function drawSled(context: Context, viewport: LivingSceneViewport, run: number, time: number, unit: number) {
  const { width, height } = viewport
  const path = (u: number): Point => {
    if (u < 0.32) {
      const k = u / 0.32
      return [lerp(width * 1.08, width * 0.86, k), height * lerp(0.55, 0.635, k ** 1.6)]
    }
    if (u < 0.5) {
      const k = (u - 0.32) / 0.18
      return [lerp(width * 0.86, width * 0.7, k), height * (lerp(0.635, 0.715, k ** 2) - Math.sin(k * Math.PI) * 0.05)]
    }
    const k = (u - 0.5) / 0.5
    return [lerp(width * 0.7, -width * 0.12, 1 - (1 - k) ** 1.25), height * 0.715]
  }
  const [x, y] = path(run)
  const [nx, ny] = path(Math.min(1, run + 0.012))
  const size = 84 * unit
  const s = (value: number) => value * size
  for (let puff = 1; puff < 9; puff += 1) {
    const [px, py] = path(Math.max(0, run - puff * 0.011))
    drawGlow(context, px + s(0.3), py - s(0.04), s(0.16 + puff * 0.035), '#ffffff', 0.55 - puff * 0.055)
  }
  context.save()
  context.translate(x, y)
  context.scale(-1, 1)
  context.rotate(Math.atan2(ny - y, x - nx))
  context.lineCap = 'round'
  context.strokeStyle = '#ffd98a'
  context.lineWidth = s(0.05)
  context.beginPath()
  context.moveTo(-s(0.55), -s(0.02))
  context.lineTo(s(0.5), -s(0.02))
  context.quadraticCurveTo(s(0.74), -s(0.04), s(0.68), -s(0.27))
  context.stroke()
  paintShape(context, () => {
    context.moveTo(-s(0.55), -s(0.36))
    context.quadraticCurveTo(-s(0.44), -s(0.14), s(0.44), -s(0.12))
    context.lineTo(s(0.56), -s(0.2))
    context.lineTo(s(0.5), -s(0.07))
    context.lineTo(-s(0.5), -s(0.07))
    context.closePath()
  }, '#c23a6a', '#ffc0dc', s(0.03))
  ;[[-0.22, '#5a4ac8', '#8a5636', 0], [0.14, '#2f9db8', '#e8b48e', 1]].forEach(([offset, coat, skin, order]) => {
    const cx = Number(offset)
    const wave = Math.sin(time * 7 + Number(order)) * 0.25
    paintShape(context, () => traceTaper(context, [s(cx), -s(0.2)], [s(cx - 0.05), -s(0.5)], s(0.13), s(0.09)), String(coat), FROST, s(0.03))
    const hand = reach([s(cx - 0.03), -s(0.47)], 2.5 + wave, s(0.28))
    paintShape(context, () => traceTaper(context, [s(cx - 0.03), -s(0.47)], hand, s(0.05), s(0.04)), String(coat), FROST, s(0.02))
    context.fillStyle = String(skin)
    context.beginPath()
    context.arc(s(cx - 0.02), -s(0.65), s(0.105), 0, TAU)
    context.fill()
    paintShape(context, () => {
      context.arc(s(cx - 0.03), -s(0.68), s(0.115), Math.PI * 0.95, TAU * 0.99)
      context.closePath()
    }, String(coat), FROST, s(0.02))
    context.strokeStyle = '#ffd98a'
    context.lineWidth = s(0.05)
    context.beginPath()
    context.moveTo(s(cx - 0.05), -s(0.55))
    context.quadraticCurveTo(s(cx - 0.25), -s(0.58 + wave * 0.1), s(cx - 0.4), -s(0.5 + wave * 0.2))
    context.stroke()
  })
  context.restore()
}

/* ── Lago ─────────────────────────────────────────────────────────────────── */

function paintLake(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const top = height * 0.705
  fillGradient(context, 0, top, width, height - top, [[0, '#cfe6ff'], [0.12, '#8fc0f2'], [0.45, '#4a7fd0'], [1, '#1e3f94']])
  const { x, size } = palaceSpot(viewport)
  // Reflexo do palácio
  TOWERS.forEach(([offset, wide, tall]) => {
    const cx = x + offset * size
    const glow = context.createLinearGradient(0, top, 0, top + tall * size * 0.55)
    glow.addColorStop(0, 'rgba(232,246,255,0.5)')
    glow.addColorStop(1, 'rgba(200,190,255,0)')
    context.fillStyle = glow
    context.beginPath()
    context.moveTo(cx - wide * size * 0.5, top)
    context.lineTo(cx + wide * size * 0.5, top)
    context.lineTo(cx, top + tall * size * 0.56)
    context.fill()
  })
  context.strokeStyle = 'rgba(235,250,255,0.4)'
  context.lineWidth = 1.5
  context.beginPath()
  for (let crack = 0; crack < 11; crack += 1) {
    let cx = ((crack * 0.618) % 1) * width
    let cy = top + 14 + ((crack * 0.37) % 1) * (height - top) * 0.8
    context.moveTo(cx, cy)
    for (let step = 0; step < 5; step += 1) {
      cx += (28 + ((crack * 13 + step * 7) % 30)) * (crack % 2 ? 1 : -1)
      cy += Math.sin(crack * 3 + step * 2.2) * 11
      context.lineTo(cx, cy)
    }
  }
  context.stroke()
}

function drawIceShine(context: Context, { width, height }: LivingSceneViewport, time: number, party: number) {
  context.save()
  context.beginPath()
  context.rect(0, height * 0.71, width, height * 0.29)
  context.clip()
  for (let index = 0; index < 6; index += 1) {
    const u = wrap(index / 6 + time * 0.012)
    const x = lerp(-0.2, 1.2, u) * width
    const wide = width * (0.03 + (index % 3) * 0.022)
    context.fillStyle = withAlpha(AURORA[index % 4], 0.13 + party * 0.1 + Math.sin(time * 0.7 + index) * 0.04)
    context.beginPath()
    context.moveTo(x, height * 0.7)
    context.lineTo(x + wide, height * 0.7)
    context.lineTo(x + wide - width * 0.1, height)
    context.lineTo(x - width * 0.1 - wide * 0.5, height)
    context.fill()
  }
  context.restore()
}

/** Baleia que passa devagar sob o gelo translúcido, soltando bolhas. */
function drawWhale(context: Context, { width, height }: LivingSceneViewport, time: number, unit: number) {
  const run = wrap(time / 30 + 0.12)
  const size = 400 * unit
  const x = lerp(-size * 0.8, width + size * 0.8, run)
  const y = height * 0.862 + Math.sin(time * 0.5) * 7 * unit
  const s = (value: number) => value * size
  const beat = Math.sin(time * 1.5)
  context.save()
  context.beginPath()
  context.rect(0, height * 0.725, width, height * 0.3)
  context.clip()
  context.translate(x, y)
  context.rotate(Math.sin(time * 0.5 + 0.6) * 0.03)
  context.globalAlpha = 0.62
  drawGlow(context, 0, 0, s(0.72), '#3fb0e8', 0.4)
  const back = context.createLinearGradient(0, -s(0.13), 0, s(0.14))
  back.addColorStop(0, '#17308a')
  back.addColorStop(0.6, '#2f5cb8')
  back.addColorStop(1, '#a8d4f4')
  paintShape(context, () => {
    context.moveTo(s(0.5), s(0.01))
    context.bezierCurveTo(s(0.48), -s(0.12), s(0.2), -s(0.16), -s(0.05), -s(0.1))
    context.quadraticCurveTo(-s(0.3), -s(0.05), -s(0.5), -s(0.01 - beat * 0.02))
    context.quadraticCurveTo(-s(0.6), -s(0.09 - beat * 0.06), -s(0.7), -s(0.1 - beat * 0.08))
    context.quadraticCurveTo(-s(0.65), -s(0.01 - beat * 0.05), -s(0.58), s(0.02 + beat * 0.03))
    context.quadraticCurveTo(-s(0.64), s(0.06 + beat * 0.05), -s(0.66), s(0.12 + beat * 0.07))
    context.quadraticCurveTo(-s(0.54), s(0.09 + beat * 0.04), -s(0.47), s(0.035 + beat * 0.02))
    context.quadraticCurveTo(-s(0.2), s(0.11), s(0.12), s(0.14))
    context.bezierCurveTo(s(0.36), s(0.15), s(0.5), s(0.1), s(0.5), s(0.01))
    context.closePath()
  }, back, '#bfeaff', s(0.012), 0, -1)
  context.strokeStyle = 'rgba(20,50,130,0.5)'
  context.lineWidth = s(0.005)
  context.beginPath()
  for (let fold = 0; fold < 5; fold += 1) {
    context.moveTo(s(0.47 - fold * 0.012), s(0.055 + fold * 0.017))
    context.quadraticCurveTo(s(0.26), s(0.08 + fold * 0.016), s(0.04), s(0.075 + fold * 0.014))
  }
  context.moveTo(s(0.5), s(0.02))
  context.quadraticCurveTo(s(0.42), s(0.05), s(0.33), s(0.025))
  context.stroke()
  paintShape(context, () => {
    context.moveTo(s(0.2), s(0.07))
    context.quadraticCurveTo(s(0.13), s(0.17 + beat * 0.02), -s(0.04), s(0.22 + beat * 0.04))
    context.quadraticCurveTo(s(0), s(0.12), s(0.07), s(0.07))
    context.closePath()
  }, '#1f3f9a', '#bfeaff', s(0.01))
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(s(0.325), s(0.002), s(0.012), 0, TAU)
  context.fill()
  context.fillStyle = '#0a1440'
  context.beginPath()
  context.arc(s(0.327), s(0.002), s(0.007), 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(230,250,255,0.85)'
  context.lineWidth = s(0.005)
  for (let bubble = 0; bubble < 9; bubble += 1) {
    const age = wrap(time * 0.3 + bubble / 9)
    context.globalAlpha = 0.8 * Math.sin(age * Math.PI)
    context.beginPath()
    context.arc(s(0.42 - age * 0.2 + Math.sin(bubble * 4) * 0.05), -s(0.05 + age * 0.12), s(0.007 + (bubble % 3) * 0.004), 0, TAU)
    context.stroke()
  }
  context.restore()
}

function drawCracks(context: Context, x: number, y: number, size: number, fade: number) {
  const spread = smoothstep((1 - fade) * 5)
  context.save()
  context.translate(x, y)
  context.scale(1, 0.3)
  context.strokeStyle = `rgba(245,253,255,${clamp(fade * 1.6)})`
  context.lineWidth = 3.4
  context.beginPath()
  for (let arm = 0; arm < 9; arm += 1) {
    const angle = (arm / 9) * TAU + Math.sin(arm * 5) * 0.2
    context.moveTo(0, 0)
    for (let step = 1; step <= 4; step += 1) {
      const radius = (size * spread * step) / 4
      const bend = angle + Math.sin(arm * 7 + step * 3) * 0.17
      context.lineTo(Math.cos(bend) * radius, Math.sin(bend) * radius)
    }
  }
  context.stroke()
  context.restore()
}

function drawTrail(context: Context, trail: ReadonlyArray<{ x: number; y: number; age: number }>, unit: number) {
  context.lineCap = 'round'
  for (let index = 3; index < trail.length; index += 3) {
    const from = trail[index - 3]
    const to = trail[index]
    context.strokeStyle = `rgba(255,255,255,${0.75 * (1 - to.age / 3.6)})`
    context.lineWidth = 2.4 * unit
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.stroke()
  }
}

/** Fita de neve que gira em volta da patinadora; metade passa por trás dela. */
function drawRibbon(context: Context, ribbon: ReadonlyArray<{ x: number; y: number; z: number }>, front: boolean, unit: number, party: number) {
  ribbon.forEach((point, index) => {
    if (point.z > 0 !== front) return
    const u = 1 - index / ribbon.length
    drawGlow(context, point.x, point.y, (5 + u * (15 + party * 12)) * unit, index % 3 ? ICE : VIOLET, u * 0.42)
    if (index % 4 === 0) {
      context.fillStyle = `rgba(255,255,255,${u})`
      context.fillRect(point.x - 1.6 * unit, point.y - 1.6 * unit, 3.2 * unit, 3.2 * unit)
    }
  })
}

/* ── Personagens ──────────────────────────────────────────────────────────── */

/** Rainha patinadora: cabelo curto prateado, coroa de cristal, traje ameixa e capa longa com forro claro. */
function drawSkater(
  context: Context, x: number, y: number, size: number, facing: number, time: number, pace: number,
  twirl: number, spin: number, party: number, chill: number,
) {
  const s = (value: number) => value * size
  const edge = s(0.008)
  const rim = '#e8f8ff'
  const skin = '#a9704e'
  const suit = '#5b2c78'
  const turning = twirl > 0 ? Math.sin(clamp(twirl) * Math.PI) : 0
  const tuck = smoothstep(turning)
  const turn = twirl > 0 ? Math.cos(spin) : 1
  const wobble = chill * Math.sin(time * 17) * 0.09
  const glide = Math.sin(time * 1.5)
  const lean = (0.1 + pace * 0.12) * (1 - tuck) + wobble

  drawGlow(context, x, y - s(0.45), s(0.72), '#9fb4ff', 0.34 + party * 0.16)
  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(14,26,90,0.35)'
  context.beginPath()
  context.ellipse(0, s(0.012), s(0.2), s(0.024), 0, 0, TAU)
  context.fill()
  context.scale(facing * (Math.abs(turn) < 0.42 ? 0.42 * Math.sign(turn || 1) : turn), 1)
  context.lineCap = 'round'

  const hip: Point = [0, -s(0.49)]
  const chest: Point = [Math.sin(lean) * s(0.27), hip[1] - Math.cos(lean) * s(0.26)]
  // Capa: três ondas que seguem o corpo com atraso e se abrem na pirueta.
  const wave = (lag: number) => Math.sin(time * 3.1 - lag) * 0.035 * (1 + pace)
  const drag = lerp(0.36 + pace * 0.3, 0.42, tuck)
  const lift = lerp(0.1 + pace * 0.12, 0.22, tuck) + party * 0.05
  const cape = context.createLinearGradient(-s(0.6), 0, s(0.1), 0)
  cape.addColorStop(0, '#d8c8ff')
  cape.addColorStop(0.45, '#8f74e0')
  cape.addColorStop(1, '#4a3aa8')
  paintShape(context, () => {
    context.moveTo(chest[0] + s(0.045), chest[1] - s(0.035))
    context.quadraticCurveTo(chest[0] - s(0.12), chest[1] + s(0.02), -s(drag * 0.5), -s(0.44 + wave(0.6)))
    context.quadraticCurveTo(-s(drag * 0.86), -s(0.27 + lift + wave(1.2)), -s(drag * 1.18), -s(0.1 + lift + wave(1.9)))
    context.quadraticCurveTo(-s(drag * 1.02), -s(0.07 + lift + wave(2.2)), -s(drag * 0.94), -s(0.02 + lift * 0.8 + wave(2.4)))
    context.quadraticCurveTo(-s(drag * 0.74), -s(0.05 + lift * 0.7 + wave(2)), -s(drag * 0.62), s(0.0) - s(lift * 0.42 + wave(1.8)))
    context.quadraticCurveTo(-s(drag * 0.4), -s(0.09 + lift * 0.35 + wave(1.5)), -s(drag * 0.26), -s(0.05 + wave(1.2) * 0.6))
    context.quadraticCurveTo(-s(0.02), -s(0.3), chest[0] + s(0.05), chest[1] + s(0.03))
    context.closePath()
  }, cape, rim, edge * 1.6, -0.3, -1)
  context.strokeStyle = 'rgba(240,248,255,0.45)'
  context.lineWidth = s(0.006)
  context.beginPath()
  ;[0.5, 0.74, 0.98].forEach((fold, order) => {
    context.moveTo(chest[0] - s(0.03), chest[1] + s(0.03))
    context.quadraticCurveTo(-s(drag * fold * 0.6), -s(0.42 + wave(order * 0.6)), -s(drag * fold), -s(0.1 + lift * fold + wave(1.6 + order * 0.3)))
  })
  context.stroke()

  const limb = (from: Point, joint: Point, to: Point, sizes: readonly [number, number, number], color: string, tone: number) => paintShape(context, () => {
    traceTaper(context, from, joint, s(sizes[0]), s(sizes[1]))
    traceTaper(context, joint, to, s(sizes[1]), s(sizes[2]))
  }, shade(color, tone), rim, edge, 0.6, -1)
  const skate = (ankle: Point, angle: number, tone: number) => {
    context.save()
    context.translate(...ankle)
    context.rotate(angle)
    paintShape(context, () => {
      context.moveTo(-s(0.024), -s(0.05))
      context.lineTo(s(0.022), -s(0.05))
      context.quadraticCurveTo(s(0.03), s(0.004), s(0.072), s(0.008))
      context.lineTo(s(0.07), s(0.026))
      context.lineTo(-s(0.028), s(0.026))
      context.closePath()
    }, shade('#f0f4ff', tone), '#ffffff', edge)
    context.strokeStyle = '#bfe8ff'
    context.lineWidth = s(0.009)
    context.beginPath()
    context.moveTo(-s(0.036), s(0.041))
    context.lineTo(s(0.074), s(0.041))
    context.quadraticCurveTo(s(0.09), s(0.04), s(0.09), s(0.026))
    context.moveTo(-s(0.014), s(0.026))
    context.lineTo(-s(0.014), s(0.04))
    context.moveTo(s(0.044), s(0.026))
    context.lineTo(s(0.044), s(0.04))
    context.stroke()
    context.restore()
  }
  // Perna livre: estende-se para trás no deslize e dobra no giro.
  const free: Point = [
    lerp(-s(0.3 + pace * 0.08 + glide * 0.03), s(0.09), tuck),
    lerp(-s(0.17 + pace * 0.1 + glide * 0.03), -s(0.2), tuck),
  ]
  const freeKnee = bendJoint(hip, free, s(0.235), s(0.225), 1)
  limb(hip, freeKnee, free, [0.05, 0.034, 0.022], suit, -0.3)
  skate(free, lerp(0.95, 0.25, tuck), -0.12)
  const stand: Point = [s(0.015), -s(0.045)]
  const standKnee = bendJoint(hip, stand, s(0.235), s(0.225), 1)
  limb(hip, standKnee, stand, [0.054, 0.036, 0.024], suit, 0)
  skate(stand, 0, 0)

  const shoulder: Point = [chest[0], chest[1] + s(0.012)]
  const arm = (upper: number, lower: number, tone: number) => {
    const elbow = reach(shoulder, upper, s(0.145))
    const hand = reach(elbow, lower, s(0.145))
    limb(shoulder, elbow, hand, [0.03, 0.024, 0.017], suit, tone)
    paintShape(context, () => context.ellipse(hand[0], hand[1], s(0.021), s(0.016), lower, 0, TAU), shade(skin, tone), rim, edge)
    return hand
  }
  const up = clamp(party * 1.5) * (1 - tuck)
  arm(lerp(lerp(-1.25 - glide * 0.12, -2.5, up), -2.75, tuck), lerp(lerp(-1.6 - glide * 0.2, -2.8, up), -3.1, tuck), -0.25)

  // Tronco e saia curta em pontas de cristal
  const swirl = tuck * 0.075
  paintShape(context, () => {
    context.moveTo(hip[0] - s(0.062), hip[1] - s(0.05))
    context.lineTo(hip[0] + s(0.06), hip[1] - s(0.05))
    ;[[0.15, 0.06], [0.085, 0.03], [0.07, 0.12], [0.02, 0.06], [-0.02, 0.135], [-0.06, 0.055], [-0.15, 0.1], [-0.125, 0.02]].forEach(([dx, dy]) => {
      context.lineTo(hip[0] + s(dx * (1 + swirl * 5)) - s(pace * 0.02), hip[1] + s(dy - swirl))
    })
    context.closePath()
  }, '#7c46a8', '#ffd6f4', edge * 1.2, 0.5, -1)
  const bodice = context.createLinearGradient(-s(0.07), 0, s(0.08), 0)
  bodice.addColorStop(0, '#43205c')
  bodice.addColorStop(1, '#8a4fb0')
  paintShape(context, () => {
    context.moveTo(chest[0] - s(0.072), chest[1])
    context.quadraticCurveTo(chest[0], chest[1] - s(0.045), chest[0] + s(0.068), chest[1])
    context.quadraticCurveTo(chest[0] + s(0.068), chest[1] + s(0.11), hip[0] + s(0.058), hip[1] - s(0.04))
    context.lineTo(hip[0] - s(0.058), hip[1] - s(0.04))
    context.quadraticCurveTo(chest[0] - s(0.05), chest[1] + s(0.11), chest[0] - s(0.072), chest[1])
    context.closePath()
  }, bodice, rim, edge, 0.6, -1)
  context.fillStyle = '#e8d8ff'
  ;[0.05, 0.1, 0.15].forEach((drop) => {
    const cx = lerp(chest[0], hip[0], drop / 0.22) + s(0.014)
    const cy = chest[1] + s(drop)
    context.beginPath()
    context.moveTo(cx, cy - s(0.014))
    context.lineTo(cx + s(0.01), cy)
    context.lineTo(cx, cy + s(0.014))
    context.lineTo(cx - s(0.01), cy)
    context.fill()
  })

  // Cabeça
  const head: Point = [chest[0] + s(0.018) + Math.sin(lean) * s(0.05), chest[1] - s(0.118)]
  context.fillStyle = shade(skin, -0.2)
  context.fillRect(head[0] - s(0.022), head[1] + s(0.035), s(0.038), s(0.07))
  // Gola alta da capa
  paintShape(context, () => {
    context.moveTo(chest[0] - s(0.085), chest[1] + s(0.015))
    context.lineTo(chest[0] - s(0.098), chest[1] - s(0.1))
    context.lineTo(chest[0] - s(0.045), chest[1] - s(0.052))
    context.lineTo(chest[0] + s(0.05), chest[1] - s(0.026))
    context.quadraticCurveTo(chest[0] + s(0.02), chest[1] + s(0.03), chest[0] - s(0.085), chest[1] + s(0.015))
    context.closePath()
  }, '#cdbcff', '#ffffff', edge, -0.4, -1)
  paintShape(context, () => {
    context.ellipse(head[0], head[1], s(0.05), s(0.061), 0, 0, TAU)
    context.moveTo(head[0] + s(0.045), head[1] - s(0.01))
    context.lineTo(head[0] + s(0.065), head[1] + s(0.012))
    context.lineTo(head[0] + s(0.042), head[1] + s(0.02))
    context.closePath()
  }, skin, '#ffe2d0', edge, 0.6, -1)
  context.strokeStyle = '#1c1024'
  context.lineWidth = s(0.006)
  context.beginPath()
  context.moveTo(head[0] + s(0.018), head[1] - s(0.008))
  context.quadraticCurveTo(head[0] + s(0.029), head[1] + s(0.002), head[0] + s(0.041), head[1] - s(0.009))
  context.moveTo(head[0] + s(0.016), head[1] - s(0.028))
  context.lineTo(head[0] + s(0.042), head[1] - s(0.027))
  context.stroke()
  context.strokeStyle = '#c23a6a'
  context.beginPath()
  context.moveTo(head[0] + s(0.028), head[1] + s(0.032))
  context.quadraticCurveTo(head[0] + s(0.038), head[1] + s(0.038 + party * 0.003), head[0] + s(0.047), head[1] + s(0.029))
  context.stroke()
  paintShape(context, () => {
    context.moveTo(head[0] + s(0.05), head[1] - s(0.022))
    context.quadraticCurveTo(head[0] + s(0.056), head[1] - s(0.084), head[0] - s(0.01), head[1] - s(0.082))
    context.quadraticCurveTo(head[0] - s(0.092), head[1] - s(0.068), head[0] - s(0.088 + pace * 0.02), head[1] + s(0.02))
    context.lineTo(head[0] - s(0.1 + pace * 0.03), head[1] + s(0.052 + wave(1)))
    context.lineTo(head[0] - s(0.056), head[1] + s(0.044))
    context.lineTo(head[0] - s(0.04), head[1] + s(0.06))
    context.quadraticCurveTo(head[0] - s(0.012), head[1] + s(0.01), head[0] - s(0.006), head[1] - s(0.026))
    context.quadraticCurveTo(head[0] + s(0.02), head[1] - s(0.048), head[0] + s(0.05), head[1] - s(0.022))
    context.closePath()
  }, '#cfd6ee', '#ffffff', edge * 1.2, 0.3, -1)
  ;[[-0.052, 0.05], [-0.022, 0.078], [0.012, 0.1], [0.04, 0.066]].forEach(([dx, tall], index) => {
    const cx = head[0] + s(dx)
    const cy = head[1] - s(0.064 + (index === 1 || index === 2 ? 0.012 : 0))
    facet(context, [[cx - s(0.014), cy], [cx + s(dx * 0.35), cy - s(tall)], [cx, cy + s(0.006)]], '#7fd0ff')
    facet(context, [[cx + s(0.014), cy], [cx + s(dx * 0.35), cy - s(tall)], [cx, cy + s(0.006)]], '#f0fcff')
  })
  const palm = arm(lerp(lerp(1.35 + glide * 0.14, 2.4, up), 2.8, tuck), lerp(lerp(1.75 + glide * 0.22, 2.75, up), 3.1, tuck), 0)
  drawGlow(context, palm[0], palm[1], s(0.1 + party * 0.07), FROST, 0.95)
  context.restore()
}

function drawReindeer(context: Context, x: number, y: number, size: number, travel: number, time: number) {
  const s = (value: number) => value * size
  const stride = s(0.17)
  const cycle = travel / (stride * 4)
  const coat = '#8d7398'
  const rim = '#eaf4ff'
  const edge = s(0.022)
  const nod = Math.sin(cycle * TAU * 2) * s(0.014)
  context.save()
  context.translate(x, y)
  context.fillStyle = 'rgba(30,50,130,0.25)'
  context.beginPath()
  context.ellipse(0, s(0.01), s(0.48), s(0.035), 0, 0, TAU)
  context.fill()
  const leg = (root: number, offset: number, tone: number, hind: boolean) => {
    const foot = stepFoot(cycle + offset, stride, s(0.09))
    const start: Point = [s(root), -s(0.5)]
    const hoof: Point = [s(root) + foot[0], foot[1] - s(0.025)]
    const knee = bendJoint(start, hoof, s(0.25), s(0.25), hind ? -1 : 1)
    paintShape(context, () => {
      traceTaper(context, start, knee, s(0.062), s(0.026))
      traceTaper(context, knee, hoof, s(0.026), s(0.02))
    }, shade(coat, tone), rim, edge * 0.7)
    context.fillStyle = '#2c2148'
    context.fillRect(hoof[0] - s(0.026), hoof[1] - s(0.012), s(0.062), s(0.038))
  }
  leg(0.22, 0.5, -0.35, false)
  leg(-0.28, 0.25, -0.35, true)
  const body = context.createLinearGradient(0, -s(0.8), 0, -s(0.36))
  body.addColorStop(0, coat)
  body.addColorStop(1, '#d6cce6')
  paintShape(context, () => {
    context.moveTo(-s(0.37), -s(0.68))
    context.quadraticCurveTo(-s(0.44), -s(0.8), -s(0.5), -s(0.72))
    context.quadraticCurveTo(-s(0.47), -s(0.6), -s(0.4), -s(0.56))
    context.quadraticCurveTo(-s(0.38), -s(0.42), -s(0.2), -s(0.43))
    context.quadraticCurveTo(s(0.1), -s(0.36), s(0.3), -s(0.46))
    context.quadraticCurveTo(s(0.44), -s(0.58), s(0.49), -s(0.78) + nod)
    context.lineTo(s(0.66), -s(0.77) + nod)
    context.quadraticCurveTo(s(0.75), -s(0.79) + nod, s(0.7), -s(0.86) + nod)
    context.quadraticCurveTo(s(0.6), -s(0.96) + nod, s(0.48), -s(0.97) + nod)
    context.quadraticCurveTo(s(0.34), -s(0.88) + nod, s(0.24), -s(0.7))
    context.quadraticCurveTo(-s(0.05), -s(0.66), -s(0.37), -s(0.68))
    context.closePath()
  }, body, rim, edge)
  // Pelagem clara do peito
  paintShape(context, () => {
    context.moveTo(s(0.36), -s(0.84) + nod)
    context.quadraticCurveTo(s(0.5), -s(0.7), s(0.4), -s(0.44))
    context.lineTo(s(0.33), -s(0.5))
    context.lineTo(s(0.27), -s(0.44))
    context.quadraticCurveTo(s(0.28), -s(0.66), s(0.36), -s(0.84) + nod)
    context.closePath()
  }, '#f0ecfa', '#ffffff', edge)
  paintShape(context, () => {
    context.moveTo(s(0.44), -s(0.94) + nod)
    context.quadraticCurveTo(s(0.34), -s(1.02) + nod, s(0.27), -s(0.95) + nod)
    context.quadraticCurveTo(s(0.34), -s(0.88) + nod, s(0.44), -s(0.9) + nod)
    context.closePath()
  }, shade(coat, -0.15), rim, edge * 0.7)
  context.strokeStyle = '#e8ddf4'
  context.lineCap = 'round'
  context.lineWidth = s(0.026)
  context.beginPath()
  ;[0, 0.07].forEach((shift) => {
    context.moveTo(s(0.45 + shift), -s(0.95) + nod)
    context.bezierCurveTo(s(0.34 + shift), -s(1.08) + nod, s(0.24 + shift), -s(1.2) + nod, s(0.38 + shift), -s(1.42) + nod)
    context.moveTo(s(0.335 + shift), -s(1.13) + nod)
    context.quadraticCurveTo(s(0.22 + shift), -s(1.16) + nod, s(0.17 + shift), -s(1.27) + nod)
    context.moveTo(s(0.305 + shift), -s(1.23) + nod)
    context.quadraticCurveTo(s(0.42 + shift), -s(1.24) + nod, s(0.48 + shift), -s(1.33) + nod)
    context.moveTo(s(0.41 + shift), -s(1.0) + nod)
    context.quadraticCurveTo(s(0.53 + shift), -s(1.03) + nod, s(0.57 + shift), -s(1.12) + nod)
  })
  context.stroke()
  context.fillStyle = '#1c1438'
  context.beginPath()
  context.arc(s(0.55), -s(0.88) + nod, s(0.016), 0, TAU)
  context.arc(s(0.705), -s(0.835) + nod, s(0.021), 0, TAU)
  context.fill()
  leg(0.27, 0, 0, false)
  leg(-0.23, 0.75, 0, true)
  const breath = wrap(time * 0.45)
  drawGlow(context, s(0.78 + breath * 0.24), -s(0.82 + breath * 0.06), s(0.05 + breath * 0.13), '#ffffff', 0.55 * (1 - breath))
  context.restore()
}

function paintBanks(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const wide = width > height
  const unit = sceneScale(viewport)
  const y = height * (wide ? 0.9 : 0.86)
  ;[-1, 1].forEach((side) => {
    const outer = side < 0 ? -30 : width + 30
    const inner = side < 0 ? width * (wide ? 0.24 : 0.36) : width * (wide ? 0.77 : 0.66)
    const snow = context.createLinearGradient(0, y - 20 * unit, 0, height)
    snow.addColorStop(0, '#f6fbff')
    snow.addColorStop(0.5, '#b4cdf4')
    snow.addColorStop(1, '#6f8fd8')
    context.fillStyle = snow
    context.beginPath()
    context.moveTo(outer, height + 5)
    context.lineTo(outer, y - 26 * unit)
    context.bezierCurveTo(lerp(outer, inner, 0.4), y - 40 * unit, lerp(outer, inner, 0.6), y + 22 * unit, inner, height + 5)
    context.fill()
    // Cristais fincados na neve
    ;[[0.62, 74, 0.2], [0.72, 48, 0.42], [0.53, 46, -0.12]].forEach(([u, tall, lean]) => {
      const cx = lerp(outer, inner, u)
      const cy = y + 32 * unit
      const top: Point = [cx + side * -lean * tall * unit, cy - tall * unit]
      facet(context, [[cx - 13 * unit, cy], [cx - 11 * unit + (top[0] - cx) * 0.6, cy - tall * 0.66 * unit], top, [cx, cy + 5 * unit]], '#6c9cf0')
      facet(context, [[cx + 13 * unit, cy], [cx + 11 * unit + (top[0] - cx) * 0.6, cy - tall * 0.66 * unit], top, [cx, cy + 5 * unit]], '#e4f8ff')
    })
    for (let index = 0; index < 16; index += 1) {
      const px = lerp(outer, inner, ((index * 0.618) % 1) * 0.75)
      context.fillStyle = 'rgba(255,255,255,0.95)'
      context.fillRect(px, y + (12 + ((index * 37) % 50)) * unit, 3 * unit, 3 * unit)
    }
  })
}

/** Bichinho de neve: corpo de pelúcia, orelhas longas e cauda de cristal; pula, espia e joga bola de neve. */
function drawCritter(context: Context, x: number, y: number, size: number, tone: string, time: number, party: number, chill: number, facing: number) {
  const s = (value: number) => value * size
  const beat = wrap(time * (0.42 + party * 0.7))
  const crouch = beat < 0.16 ? Math.sin((beat / 0.16) * Math.PI) : 0
  const air = beat > 0.16 && beat < 0.5 ? Math.sin(((beat - 0.16) / 0.34) * Math.PI) : 0
  const land = beat > 0.5 && beat < 0.64 ? Math.sin(((beat - 0.5) / 0.14) * Math.PI) : 0
  const squash = (crouch + land) * 0.16 - air * 0.1
  const ear = air * 0.5 - land * 0.6 + Math.sin(time * 2.4) * 0.08 + chill * 1.1
  context.save()
  context.translate(x, y)
  context.fillStyle = `rgba(40,70,160,${0.28 - air * 0.12})`
  context.beginPath()
  context.ellipse(0, s(0.02), s(0.42 - air * 0.1), s(0.06), 0, 0, TAU)
  context.fill()
  context.translate(0, -air * s(0.42 + party * 0.4))
  context.scale(facing * (1 + squash), 1 - squash)
  const fur = context.createLinearGradient(0, -s(0.9), 0, 0)
  fur.addColorStop(0, '#ffffff')
  fur.addColorStop(1, shade(tone, -0.2))
  const edge = s(0.022)
  // Cauda de cristal
  ;[[-0.5, 0.34, 0.16], [-0.42, 0.5, 0.1], [-0.6, 0.18, 0.08]].forEach(([dx, dy, half], index) => {
    const wag = Math.sin(time * 4 + index) * 0.04
    facet(context, [[-s(0.24), -s(0.2)], [s(dx - half * 0.3 + wag), -s(dy + half)], [s(dx + wag), -s(dy)]], index % 2 ? '#b8a0ff' : '#8fdcff')
    facet(context, [[-s(0.24), -s(0.14)], [s(dx + half * 0.2 + wag), -s(dy - half * 0.7)], [s(dx + wag), -s(dy)]], '#e6faff')
  })
  ;[-1, 1].forEach((side) => {
    context.save()
    context.translate(s(0.08 + side * 0.11), -s(0.78))
    context.rotate(side * (0.26 + ear * 0.55) - ear * 0.3)
    paintShape(context, () => {
      context.moveTo(-s(0.07), s(0.05))
      context.quadraticCurveTo(-s(0.12), -s(0.3), 0, -s(0.46))
      context.quadraticCurveTo(s(0.12), -s(0.3), s(0.07), s(0.05))
      context.closePath()
    }, '#eef6ff', '#ffffff', edge)
    context.fillStyle = '#c3b4ff'
    context.beginPath()
    context.ellipse(0, -s(0.2), s(0.035), s(0.15), 0, 0, TAU)
    context.fill()
    context.restore()
  })
  paintShape(context, () => {
    context.moveTo(-s(0.34), -s(0.1))
    context.bezierCurveTo(-s(0.42), -s(0.5), -s(0.24), -s(0.86), s(0.08), -s(0.86))
    context.bezierCurveTo(s(0.38), -s(0.86), s(0.46), -s(0.5), s(0.36), -s(0.1))
    ;[0.24, 0.12, 0, -0.12, -0.24, -0.34].forEach((toe, index) => {
      context.quadraticCurveTo(s(toe + 0.06), index % 2 ? s(0.01) : s(0.05), s(toe), -s(index === 5 ? 0.1 : 0.03))
    })
    context.closePath()
  }, fur, '#ffffff', edge, 0.5, -1)
  context.fillStyle = 'rgba(120,150,225,0.22)'
  context.beginPath()
  context.ellipse(s(0.04), -s(0.2), s(0.2), s(0.14), 0, 0, TAU)
  context.fill()
  const blink = wrap(time * 0.27) > 0.95 ? 0.12 : 1
  ;[-0.05, 0.2].forEach((eye) => {
    context.fillStyle = '#1c2460'
    context.beginPath()
    context.ellipse(s(eye), -s(0.56), s(0.052), s(0.068) * blink, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#ffffff'
    context.beginPath()
    context.arc(s(eye + 0.017), -s(0.585), s(0.018) * blink, 0, TAU)
    context.fill()
  })
  context.fillStyle = 'rgba(255,150,210,0.5)'
  context.beginPath()
  context.arc(-s(0.14), -s(0.46), s(0.045), 0, TAU)
  context.arc(s(0.3), -s(0.46), s(0.045), 0, TAU)
  context.fill()
  context.fillStyle = '#7a6cd8'
  context.beginPath()
  context.ellipse(s(0.08), -s(0.49), s(0.026), s(0.018), 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#1c2460'
  context.lineWidth = s(0.018)
  context.lineCap = 'round'
  context.beginPath()
  const smile = chill > 0.1 ? -0.03 : 0.035 + party * 0.02
  context.moveTo(s(0.03), -s(0.43))
  context.quadraticCurveTo(s(0.08), -s(0.43 - smile), s(0.13), -s(0.43))
  context.stroke()
  const paw = 0.12 + air * 0.24 + clamp(party) * 0.16
  ;[-0.24, 0.32].forEach((side) => paintShape(context, () => context.ellipse(s(side), -s(0.24 + paw * 0.6), s(0.062), s(0.09), side > 0 ? -0.6 : 0.6, 0, TAU), '#f4f9ff', '#ffffff', edge))
  context.restore()
}

/** Flocos grandes de seis braços; cada desenho tem ramos e miolo próprios. */
function paintFlake(context: Context, kind: number) {
  context.strokeStyle = kind % 2 ? '#e4dcff' : '#f2fcff'
  context.fillStyle = context.strokeStyle
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (let arm = 0; arm < 6; arm += 1) {
    context.save()
    context.rotate((arm / 6) * TAU)
    context.lineWidth = 3.6
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -50)
    const twigs = 2 + (kind % 3)
    for (let twig = 0; twig < twigs; twig += 1) {
      const y = -16 - twig * (30 / twigs)
      const long = (kind % 2 ? 15 - twig * 3.4 : 8 + twig * 2.6)
      context.moveTo(-long, y - long * 0.75)
      context.lineTo(0, y)
      context.lineTo(long, y - long * 0.75)
    }
    context.stroke()
    context.beginPath()
    if (kind === 1 || kind === 4) {
      context.moveTo(0, -57)
      context.lineTo(5, -49)
      context.lineTo(0, -41)
      context.lineTo(-5, -49)
    } else context.arc(0, -51, 3.6, 0, TAU)
    context.fill()
    context.restore()
  }
  context.lineWidth = 2.6
  ;[9, 17].slice(0, 1 + (kind % 2)).forEach((radius) => {
    context.beginPath()
    for (let point = 0; point < 6; point += 1) {
      const angle = (point / 6) * TAU + (kind > 2 ? Math.PI / 6 : 0)
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    }
    context.closePath()
    context.stroke()
  })
}
