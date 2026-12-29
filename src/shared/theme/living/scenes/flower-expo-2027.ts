import {
  createClouds,
  createFalling,
  createLayer,
  createSprite,
  drawFigure,
  drawGlow,
  fillGradient,
  shade,
  walkPose,
  withAlpha,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>

const HORIZON = 0.47
const STRIPES = ['#ff6fa8', '#ffd23f', '#9b6fe0', '#ff8a4c', '#fff4f8', '#e8384f', '#6f8df2'] as const
const ROWS = Array.from({ length: 11 }, (_, index) => 0.2 * 1.2 ** index)
const GIANTS = [
  { x: 0.045, y: 0.7, size: 92, petals: 10, color: '#ff5f9e', heart: '#ffd54a' },
  { x: 0.285, y: 0.885, size: 74, petals: 12, color: '#ffc62e', heart: '#8a4a1f' },
  { x: 0.5, y: 0.8, size: 80, petals: 8, color: '#a77bf0', heart: '#ffe27a' },
  { x: 0.735, y: 0.895, size: 76, petals: 12, color: '#ff7a45', heart: '#5d2a1a' },
  { x: 0.955, y: 0.68, size: 96, petals: 9, color: '#fff3f8', heart: '#ffb52e' },
] as const
const SCULPTURES = [
  { x: 0.165, row: 3, radius: 82, colors: ['#ff5f9e', '#ffffff'], turn: 0.7 },
  { x: 0.6, row: 1, radius: 62, colors: ['#ffc62e', '#ff8a4c'], turn: -0.9 },
  { x: 0.885, row: 4, radius: 90, colors: ['#8f6be8', '#5cc4e8'], turn: 0.6 },
] as const

/** Exposição de flores à beira da baía: campos listrados, estufa, cata-ventos e um beija-flor. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const backdrop = createLayer(paintBackdrop, 24)
    const ground = createLayer(paintGround, 24)
    const clouds = createClouds(random, '#ffffff', 5, 'rgba(110,160,200,0.15)')
    const clumps = STRIPES.map((color, kind) => createSprite(250, 170, (context) => paintClump(context, color, kind), 1.5))
    const petals = GIANTS.map(({ color }) => createSprite(64, 120, (context) => paintPetal(context, color)))
    const drifting = createFalling({
      random,
      count: 60,
      flip: true,
      speed: [0.03, 0.08],
      size: [0.7, 1.5],
      sway: 0.04,
      wind: 0.03,
      draw(context, index) {
        context.fillStyle = STRIPES[index % STRIPES.length]
        context.beginPath()
        context.ellipse(0, 0, 6, 3.6, 0.3, 0, TAU)
        context.fill()
      },
    })
    const butterflies = Array.from({ length: 9 }, (_, index) => ({
      x: (index + 0.5) / 9,
      y: 0.3 + random() * 0.55,
      phase: random() * TAU,
      size: 0.8 + random() * 0.55,
      color: ['#ff8a2b', '#4f8dfd', '#ffd23f', '#f26bb0', '#ffffff'][index % 5],
    }))
    const bees = Array.from({ length: 5 }, (_, index) => ({ x: (index + 0.3) / 5, y: 0.6 + random() * 0.3, phase: random() * TAU }))
    const visitors = [
      { x: 0.1, speed: 0.011, size: 60, shirt: '#e9517f', shorts: '#34507a', skin: '#d9a273', hair: '#2a1a16' },
      { x: 0.13, speed: 0.011, size: 42, shirt: '#ffc62e', shorts: '#3f8f4f', skin: '#d9a273', hair: '#2a1a16' },
      { x: 0.48, speed: -0.009, size: 62, shirt: '#ffffff', shorts: '#4a6fa5', skin: '#8a5836', hair: '#1c1512' },
      { x: 0.7, speed: 0.008, size: 60, shirt: '#5aa9c9', shorts: '#51456e', skin: '#f0c8a0', hair: '#5a3a24' },
      { x: 0.92, speed: -0.012, size: 58, shirt: '#8f6be8', shorts: '#2f3b52', skin: '#c98f62', hair: '#26201f' },
    ]
    const blooms = GIANTS.map((_, index) => ({ open: index % 2 ? 0.75 : 1, speed: 0, goal: 1 }))
    const pollen: Array<{ x: number; y: number; vx: number; vy: number; age: number; color: string }> = []
    const risers: Array<{ x: number; age: number; phase: number; size: number; color: string }> = []

    let view: LivingSceneViewport | null = null
    let time = 0
    let cheer = 0
    let spin = 0
    let shy = 0
    let wave = -1
    let nextWave = 6
    const bird = { from: 2, to: 4, travel: 0.4, rest: 0 }

    const puff = (index: number, count: number) => {
      if (!view) return
      const giant = GIANTS[index]
      const scale = viewportScale(view)
      for (let grain = 0; grain < count; grain += 1) {
        const angle = random() * TAU
        const speed = (60 + random() * 190) * scale
        pollen.push({
          x: giant.x * view.width, y: giant.y * view.height,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 90 * scale,
          age: 0, color: grain % 3 ? giant.color : '#ffe27a',
        })
      }
    }

    return {
      resize(viewport) {
        view = viewport
      },
      update(delta) {
        time += delta
        spin += delta * (1 + cheer * 4)
        cheer *= Math.exp(-0.55 * delta)
        shy = Math.max(0, shy - delta)
        drifting.update(delta)
        nextWave -= delta
        if (nextWave <= 0) {
          wave = 0
          nextWave = 9 + random() * 5
          drifting.gust()
        }
        if (wave >= 0) wave = wave > 1.4 ? -1 : wave + delta * 0.55

        if (bird.travel < 1) {
          bird.travel = Math.min(1, bird.travel + delta / 1.15)
          if (bird.travel === 1) {
            bird.rest = 2.6
            blooms[bird.to].goal = 1.12
            puff(bird.to, 8)
          }
        } else {
          bird.rest -= delta
          if (bird.rest <= 0) {
            blooms[bird.to].goal = 0.72
            bird.from = bird.to
            bird.to = (bird.to + 1 + Math.floor(random() * (GIANTS.length - 1))) % GIANTS.length
            bird.travel = 0
          }
        }
        blooms.forEach((bloom) => {
          const goal = shy > 0 ? 0.3 : lerp(bloom.goal, 1.22, clamp(cheer))
          bloom.speed += ((goal - bloom.open) * 26 - bloom.speed * 5.5) * delta
          bloom.open += bloom.speed * delta
        })
        visitors.forEach((person) => {
          person.x = wrap(person.x + 0.1 + person.speed * delta, 1.2) - 0.1
        })
        for (let index = pollen.length - 1; index >= 0; index -= 1) {
          const grain = pollen[index]
          grain.age += delta / 1.8
          grain.vx *= Math.exp(-1.2 * delta)
          grain.vy = grain.vy * Math.exp(-1.2 * delta) + 60 * delta
          grain.x += grain.vx * delta
          grain.y += grain.vy * delta
          if (grain.age > 1) pollen.splice(index, 1)
        }
        for (let index = risers.length - 1; index >= 0; index -= 1) {
          risers[index].age += delta / 4.2
          if (risers[index].age > 1) risers.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') wave = 0
        if (moment === 'wrong') shy = 1.5
        if (moment === 'correct' || moment === 'game-end') {
          const final = moment === 'game-end'
          cheer = final ? 2.4 : 1.2
          wave = 0
          drifting.gust()
          GIANTS.forEach((_, index) => puff(index, final ? 34 : 18))
          for (let index = 0; index < (final ? 26 : 14); index += 1) {
            risers.push({ x: random(), age: -random() * (final ? 0.7 : 0.25), phase: random() * TAU, size: 0.8 + random() * 0.8, color: STRIPES[index % STRIPES.length] })
          }
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.3 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const narrow = width < height
        const horizon = height * HORIZON
        const drift = Math.sin(time * 0.12)

        backdrop.draw(context, viewport, drift * 4)
        clouds.draw(context, viewport, time, height * 0.04, height * 0.26, 0.95, scale)
        drawWheel(context, width * 0.76 + drift * 4, horizon - 112 * scale, 98 * scale, time)
        drawCableCars(context, viewport, scale, time)
        ground.draw(context, viewport, drift * 9)
        drawDomeShine(context, viewport, scale, time, drift * 9)

        visitors.forEach((person) => {
          const facing = person.speed > 0 ? 1 : -1
          drawFigure(context, person.x * width, horizon + 34 * scale, person.size * scale, walkPose(time * (5.4 - person.size * 0.03)), person, facing)
        })

        const reach = height - horizon
        const spacing = 235 * scale
        ROWS.forEach((size, row) => {
          const y = horizon + reach * size * 0.92
          const count = Math.ceil(width / 2 / (spacing * size)) + 1
          for (let stripe = -count; stripe <= count; stripe += 1) {
            const x = width / 2 + (stripe + 0.5) * spacing * size
            const place = x / width
            const breeze = Math.sin(time * 1.7 - place * 6 + row * 0.55)
            const front = wave < 0 ? 0 : Math.max(0, 1 - Math.abs(place - wave + 0.2) * 5)
            const lift = front * front * (16 + cheer * 26)
            clumps[wrap(stripe, STRIPES.length)](
              context,
              x + (breeze * 9 + front * 14) * size * scale,
              y - (breeze * 3 + lift) * size * scale,
              size * scale * 1.04,
              breeze * 0.035 + front * 0.09,
            )
          }
          SCULPTURES.forEach((sculpture) => {
            if (sculpture.row === row) drawSculpture(context, sculpture, width, y, scale * (narrow ? 0.85 : 1), spin)
          })
        })

        bees.forEach((bee, index) => {
          const angle = time * 0.7 + bee.phase
          const x = (bee.x + Math.sin(angle) * 0.075 + Math.sin(angle * 0.37) * 0.05) * width
          const y = (bee.y + Math.sin(angle * 2) * 0.035) * height
          drawBee(context, x, y, scale * 1.15, time + index, Math.cos(angle) > 0 ? 1 : -1)
        })

        GIANTS.forEach((giant, index) => {
          if (narrow && index % 2) return
          drawGiant(context, giant, petals[index], blooms[index].open, viewport, scale * (narrow ? 0.8 : 1), time + index * 1.9)
        })

        butterflies.forEach((butterfly) => {
          const angle = time * 0.32 + butterfly.phase
          const x = (butterfly.x + Math.sin(angle) * 0.1 + Math.sin(angle * 2.7) * 0.02) * width
          const y = (butterfly.y + Math.sin(angle * 1.6) * 0.08) * height + Math.sin(time * 5 + butterfly.phase) * 5 * scale
          drawButterfly(context, x, y, butterfly.size * scale, time * 9 + butterfly.phase, Math.cos(angle) * 0.6, butterfly.color)
        })
        risers.forEach((riser) => {
          if (riser.age < 0) return
          const x = riser.x * width + Math.sin(riser.age * 9 + riser.phase) * 60 * scale
          const y = height * lerp(1.05, -0.12, smoothstep(riser.age * 0.5 + 0.25) * 2 - 0.3125)
          drawButterfly(context, x, y, riser.size * scale * 1.2, time * 12 + riser.phase, Math.cos(riser.age * 9 + riser.phase) * 0.7, riser.color)
        })
        pollen.forEach((grain) => {
          context.fillStyle = withAlpha(grain.color, 1 - grain.age)
          context.beginPath()
          context.arc(grain.x, grain.y, (2.5 + (1 - grain.age) * 3.5) * scale, 0, TAU)
          context.fill()
        })

        const place = (index: number) => {
          const giant = GIANTS[narrow && index % 2 ? (index + 1) % GIANTS.length : index]
          const side = giant.x > 0.5 ? -1 : 1
          return { x: giant.x * width + side * 104 * scale, y: giant.y * height - 24 * scale, side }
        }
        const from = place(bird.from)
        const to = place(bird.to)
        const glide = smoothstep(bird.travel)
        const direction = bird.travel < 1 ? Math.sign(to.x - from.x) || 1 : -to.side
        const sip = bird.travel < 1 ? 0 : Math.max(0, Math.sin((2.6 - bird.rest) * 3.6)) * 15 * scale
        drawHummingbird(
          context,
          lerp(from.x, to.x, glide) - sip * to.side,
          lerp(from.y, to.y, glide) - Math.sin(glide * Math.PI) * 90 * scale + Math.sin(time * 3.1) * 4 * scale,
          scale * 1.15,
          direction,
          Math.sin(bird.travel * Math.PI) * 0.35,
          time,
        )
        drifting.draw(context, viewport)
      },
    }
  },
}

function noise(value: number) {
  const seed = Math.sin(value * 127.1) * 43758.5453
  return seed - Math.floor(seed)
}

function dot(context: Context, x: number, y: number, radius: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
}

/* ── Cenário parado ───────────────────────────────────────────────────────── */

function paintBackdrop(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const horizon = height * HORIZON
  const unit = viewportScale(viewport)
  fillGradient(context, -24, 0, width + 48, height, [[0, '#7fc8f0'], [0.3, '#c8ebf7'], [0.47, '#fff6dc'], [1, '#fff6dc']])
  drawGlow(context, width * 0.12, height * 0.1, height * 0.5, '#fff3c0', 0.95, false)
  dot(context, width * 0.12, height * 0.1, 38 * unit, '#fffbe6')

  // Prédios da baía, em dois planos.
  ;[0, 1].forEach((plane) => {
    let x = width * 0.4
    let index = plane * 31
    while (x < width + 24) {
      const wide = (30 + noise(index) * 34) * unit
      const tall = (44 + noise(index + 5) * (plane ? 66 : 120)) * unit
      const tone = plane ? ['#9dc3da', '#b2d2e4', '#8fb7d2'][index % 3] : '#c5dfeb'
      fillGradient(context, x, horizon - tall, wide, tall, [[0, tone], [1, shade(tone, 0.4)]])
      if (plane) {
        context.fillStyle = 'rgba(255,255,255,0.5)'
        for (let row = 0; row < tall / (11 * unit) - 1; row += 1) context.fillRect(x + 5 * unit, horizon - tall + (7 + row * 11) * unit, wide - 10 * unit, 3 * unit)
      }
      x += wide + (plane ? 12 * noise(index + 2) : 1) * unit
      index += 1
    }
  })
  // Torre alta em degraus e prédio em forma de vela.
  const tower = width * 0.63
  ;[[42, 120], [34, 176], [25, 206]].forEach(([wide, tall]) => {
    fillGradient(context, tower - wide * unit, horizon - tall * unit, wide * 2 * unit, tall * unit, [[0, '#7fa9c9'], [1, '#c3dce8']])
  })
  context.fillStyle = '#d9ecf3'
  context.beginPath()
  context.moveTo(width * 0.94, horizon)
  context.lineTo(width * 0.94, horizon - 150 * unit)
  context.quadraticCurveTo(width * 0.94 + 74 * unit, horizon - 104 * unit, width * 0.94 + 64 * unit, horizon)
  context.fill()
}

function domePlace({ width, height }: LivingSceneViewport, unit: number) {
  return { x: width * (width < height ? 0.27 : 0.36), y: height * HORIZON + 10 * unit, wide: 168 * unit, tall: 156 * unit }
}

function paintGround(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  const horizon = height * HORIZON
  // Baía, jardim e passeio.
  fillGradient(context, -24, horizon - 7 * unit, width + 48, 16 * unit, [[0, '#7cc3de'], [1, '#b5e3ea']])
  for (let index = 0; index < width / (26 * unit) + 3; index += 1) {
    dot(context, -20 + index * 26 * unit, horizon + 10 * unit, (12 + noise(index) * 11) * unit, ['#6fb26f', '#86c27a', '#5da269'][index % 3])
  }

  const dome = domePlace(viewport, unit)
  const domePath = (wide: number, tall: number) => {
    context.beginPath()
    context.moveTo(dome.x - wide, dome.y)
    context.bezierCurveTo(dome.x - wide, dome.y - tall * 1.33, dome.x + wide, dome.y - tall * 1.33, dome.x + wide, dome.y)
    context.closePath()
  }
  ;[-1, 1].forEach((side) => {
    context.fillStyle = '#cdeee9'
    context.strokeStyle = '#ffffff'
    context.lineWidth = 3 * unit
    context.beginPath()
    context.arc(dome.x + side * 196 * unit, dome.y, 62 * unit, Math.PI, TAU)
    context.closePath()
    context.fill()
    context.stroke()
  })
  context.save()
  domePath(dome.wide, dome.tall)
  const glass = context.createLinearGradient(dome.x - dome.wide, dome.y - dome.tall, dome.x + dome.wide, dome.y)
  glass.addColorStop(0, '#e9fbfb')
  glass.addColorStop(0.5, '#b5e6e2')
  glass.addColorStop(1, '#8fd0cf')
  context.fillStyle = glass
  context.fill()
  context.clip()
  for (let palm = 0; palm < 7; palm += 1) {
    const x = dome.x + (palm - 3) * 46 * unit
    const top = dome.y - (46 + noise(palm + 3) * 62) * unit
    context.strokeStyle = '#7a8f5a'
    context.lineWidth = 4 * unit
    context.beginPath()
    context.moveTo(x, dome.y)
    context.lineTo(x, top)
    context.stroke()
    context.strokeStyle = ['#3f9a62', '#57b071', '#2f8757'][palm % 3]
    context.lineWidth = 7 * unit
    context.lineCap = 'round'
    for (let leaf = 0; leaf < 7; leaf += 1) {
      const angle = Math.PI + (leaf / 6) * Math.PI
      context.beginPath()
      context.moveTo(x, top)
      context.quadraticCurveTo(x + Math.cos(angle) * 22 * unit, top + Math.sin(angle) * 24 * unit, x + Math.cos(angle) * 40 * unit, top + (Math.sin(angle) * 30 + 15) * unit)
      context.stroke()
    }
    dot(context, x + 12 * unit, dome.y - 14 * unit, 13 * unit, STRIPES[palm])
  }
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.lineWidth = 2.4 * unit
  for (let rib = 1; rib < 5; rib += 1) {
    context.beginPath()
    context.ellipse(dome.x, dome.y, dome.wide * (rib / 5) ** 1.1, dome.tall, 0, Math.PI, TAU)
    context.stroke()
    const y = dome.y - dome.tall * (rib / 5)
    context.beginPath()
    context.moveTo(dome.x - dome.wide, y)
    context.quadraticCurveTo(dome.x, y - 14 * unit, dome.x + dome.wide, y)
    context.stroke()
  }
  context.restore()
  domePath(dome.wide, dome.tall)
  context.strokeStyle = '#ffffff'
  context.lineWidth = 5 * unit
  context.stroke()

  fillGradient(context, -24, horizon + 12 * unit, width + 48, 40 * unit, [[0, '#f7e9cd'], [1, '#ecd9b2']])
  const top = horizon + 36 * unit
  fillGradient(context, -24, top, width + 48, height - top, [[0, '#8cc46a'], [1, '#4f9445']])
  context.save()
  context.beginPath()
  context.rect(-24, top, width + 48, height - top)
  context.clip()
  const spacing = 235 * unit
  const near = 1.6
  for (let stripe = -40; stripe < 40; stripe += 1) {
    context.fillStyle = withAlpha(shade(STRIPES[wrap(stripe, STRIPES.length)], -0.06), 0.85)
    context.beginPath()
    context.moveTo(width / 2 + (stripe + 0.1) * spacing * 0.04, horizon + (height - horizon) * 0.04)
    context.lineTo(width / 2 + (stripe + 0.9) * spacing * 0.04, horizon + (height - horizon) * 0.04)
    context.lineTo(width / 2 + (stripe + 0.9) * spacing * near, horizon + (height - horizon) * near)
    context.lineTo(width / 2 + (stripe + 0.1) * spacing * near, horizon + (height - horizon) * near)
    context.fill()
  }
  context.restore()
}

/** Um punhado de flores de um canteiro; `kind` alterna tulipa, margarida e lavanda. */
function paintClump(context: Context, color: string, kind: number) {
  const shape = kind % 3
  context.lineCap = 'round'
  context.fillStyle = '#5ba04c'
  context.beginPath()
  context.ellipse(0, 46, 108, 34, 0, 0, TAU)
  context.fill()
  for (let index = 0; index < 34; index += 1) {
    const row = Math.floor(index / 9)
    const x = -100 + ((index % 9) + (row % 2) * 0.5 + noise(index + kind * 50) * 0.5) * 23
    const y = -34 + row * 22 + noise(index * 3 + kind) * 11
    const tone = shade(color, (noise(index + 7) - 0.62) * 0.42)
    context.strokeStyle = index % 2 ? '#3f8a3f' : '#6db556'
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(x + 3, y + 40)
    context.quadraticCurveTo(x + 4, y + 18, x, y + 4)
    context.stroke()
    if (shape === 0) {
      context.fillStyle = shade(tone, -0.12)
      context.beginPath()
      context.ellipse(x, y, 9.5, 13, 0, 0, TAU)
      context.fill()
      context.fillStyle = tone
      context.beginPath()
      context.moveTo(x - 10, y - 11)
      context.quadraticCurveTo(x - 12, y + 11, x, y + 12)
      context.quadraticCurveTo(x + 12, y + 11, x + 10, y - 11)
      context.lineTo(x + 4, y - 4)
      context.lineTo(x, y - 13)
      context.lineTo(x - 4, y - 4)
      context.fill()
    } else if (shape === 1) {
      for (let petal = 0; petal < 7; petal += 1) {
        const angle = (petal / 7) * TAU
        dot(context, x + Math.cos(angle) * 7.5, y + Math.sin(angle) * 6, 5.2, tone)
      }
      dot(context, x, y, 4.6, kind === 1 ? '#a8571b' : '#ffcf3a')
    } else {
      for (let bud = 0; bud < 6; bud += 1) {
        dot(context, x - 3.5 + (bud % 2) * 7, y + 10 - bud * 6, 5.4 - bud * 0.45, shade(tone, bud % 2 ? 0.16 : 0))
      }
    }
  }
}

function paintPetal(context: Context, color: string) {
  const gradient = context.createLinearGradient(0, 58, 0, -58)
  gradient.addColorStop(0, shade(color, -0.32))
  gradient.addColorStop(0.45, color)
  gradient.addColorStop(1, shade(color, 0.32))
  context.fillStyle = gradient
  context.beginPath()
  context.moveTo(0, 58)
  context.bezierCurveTo(-26, 26, -36, -30, -10, -54)
  context.quadraticCurveTo(0, -48, 10, -54)
  context.bezierCurveTo(36, -30, 26, 26, 0, 58)
  context.fill()
  context.strokeStyle = withAlpha(shade(color, -0.35), 0.28)
  context.lineWidth = 1.6
  context.beginPath()
  ;[-9, 0, 9].forEach((x) => {
    context.moveTo(x * 0.3, 44)
    context.quadraticCurveTo(x * 1.3, 0, x, -36)
  })
  context.stroke()
}

/* ── Atores ───────────────────────────────────────────────────────────────── */

function drawWheel(context: Context, x: number, y: number, radius: number, time: number) {
  const turn = time * 0.13
  context.lineCap = 'round'
  context.strokeStyle = '#ffffff'
  context.lineWidth = radius * 0.06
  context.beginPath()
  context.moveTo(x - radius * 0.62, y + radius * 1.16)
  context.lineTo(x, y)
  context.lineTo(x + radius * 0.62, y + radius * 1.16)
  context.stroke()
  context.lineWidth = radius * 0.045
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.stroke()
  context.lineWidth = radius * 0.02
  context.beginPath()
  context.arc(x, y, radius * 0.86, 0, TAU)
  for (let spoke = 0; spoke < 16; spoke += 1) {
    const angle = turn + (spoke / 16) * TAU
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
  }
  context.stroke()
  for (let cabin = 0; cabin < 16; cabin += 1) {
    const angle = turn + (cabin / 16) * TAU
    const cabinX = x + Math.cos(angle) * radius
    const cabinY = y + Math.sin(angle) * radius + radius * 0.08
    dot(context, cabinX, cabinY, radius * 0.085, STRIPES[cabin % 4])
    context.fillStyle = 'rgba(255,255,255,0.75)'
    context.fillRect(cabinX - radius * 0.055, cabinY - radius * 0.035, radius * 0.11, radius * 0.05)
  }
  dot(context, x, y, radius * 0.11, '#ff6fa8')
}

function drawCableCars(context: Context, { width, height }: LivingSceneViewport, scale: number, time: number) {
  const line = (u: number) => height * (0.23 - u * 0.045) + Math.sin(wrap(u * 2) * Math.PI) * 26 * scale
  context.strokeStyle = 'rgba(82,110,130,0.55)'
  context.lineWidth = 2 * scale
  context.beginPath()
  for (let step = 0; step <= 40; step += 1) context.lineTo((step / 40) * width, line(step / 40))
  context.stroke()
  context.strokeStyle = '#ffffff'
  context.lineWidth = 6 * scale
  context.beginPath()
  context.moveTo(width / 2 - 16 * scale, height * HORIZON)
  context.lineTo(width / 2, line(0.5) - 8 * scale)
  context.lineTo(width / 2 + 16 * scale, height * HORIZON)
  context.moveTo(width / 2 - 15 * scale, line(0.5))
  context.lineTo(width / 2 + 15 * scale, line(0.5))
  context.stroke()
  const cabins = width < height ? 3 : 5
  for (let index = 0; index < cabins; index += 1) {
    const u = wrap(index / cabins + time * 0.013) * 1.16 - 0.08
    context.save()
    context.translate(u * width, line(clamp(u)))
    context.rotate(Math.sin(time * 1.1 + index * 2) * 0.05)
    context.scale(scale * 1.15, scale * 1.15)
    context.fillStyle = '#5d7488'
    context.fillRect(-1.5, 0, 3, 14)
    context.fillStyle = STRIPES[index]
    context.beginPath()
    context.moveTo(-19, 20)
    context.quadraticCurveTo(-18, 13, -10, 13)
    context.lineTo(10, 13)
    context.quadraticCurveTo(18, 13, 19, 20)
    context.lineTo(21, 34)
    context.quadraticCurveTo(20, 46, 11, 46)
    context.lineTo(-11, 46)
    context.quadraticCurveTo(-20, 46, -21, 34)
    context.fill()
    context.fillStyle = '#e4f6fb'
    context.fillRect(-15, 19, 13, 14)
    context.fillRect(2, 19, 13, 14)
    context.restore()
  }
}

function drawDomeShine(context: Context, viewport: LivingSceneViewport, scale: number, time: number, offset: number) {
  const dome = domePlace(viewport, scale)
  const sweep = wrap(time * 0.14, 1.8) - 0.4
  if (sweep > 1.2) return
  context.save()
  context.beginPath()
  context.moveTo(dome.x + offset - dome.wide, dome.y)
  context.bezierCurveTo(dome.x + offset - dome.wide, dome.y - dome.tall * 1.33, dome.x + offset + dome.wide, dome.y - dome.tall * 1.33, dome.x + offset + dome.wide, dome.y)
  context.clip()
  const x = dome.x + offset - dome.wide + sweep * dome.wide * 2
  context.fillStyle = 'rgba(255,255,255,0.42)'
  context.beginPath()
  context.moveTo(x, dome.y)
  context.lineTo(x + 40 * scale, dome.y)
  context.lineTo(x + 110 * scale, dome.y - dome.tall)
  context.lineTo(x + 70 * scale, dome.y - dome.tall)
  context.fill()
  context.restore()
}

function drawSculpture(context: Context, sculpture: (typeof SCULPTURES)[number], width: number, base: number, scale: number, spin: number) {
  const radius = sculpture.radius * scale
  const x = sculpture.x * width
  const y = base - radius * 2.55
  context.strokeStyle = '#f7fbff'
  context.lineWidth = radius * 0.1
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(x + radius * 0.12, base - radius, x, base + radius * 0.2)
  context.stroke()
  ;[-1, 1].forEach((side) => {
    context.fillStyle = side > 0 ? '#57b071' : '#6cc283'
    context.beginPath()
    context.moveTo(x + radius * 0.04, base - radius * 0.5)
    context.quadraticCurveTo(x + side * radius * 0.4, base - radius * 1.2, x + side * radius * 0.85, base - radius * 1.12)
    context.quadraticCurveTo(x + side * radius * 0.6, base - radius * 0.55, x + radius * 0.04, base - radius * 0.5)
    context.fill()
  })
  context.save()
  context.translate(x, y)
  context.rotate(spin * sculpture.turn)
  for (let blade = 0; blade < 8; blade += 1) {
    const color = sculpture.colors[blade % 2]
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, 0)
    context.bezierCurveTo(radius * 0.12, -radius * 0.5, radius * 0.1, -radius * 0.95, radius * 0.42, -radius * 0.92)
    context.bezierCurveTo(radius * 0.66, -radius * 0.78, radius * 0.5, -radius * 0.3, 0, 0)
    context.fill()
    context.fillStyle = 'rgba(60,40,90,0.16)'
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(radius * 0.34, -radius * 0.4, radius * 0.42, -radius * 0.92)
    context.bezierCurveTo(radius * 0.66, -radius * 0.78, radius * 0.5, -radius * 0.3, 0, 0)
    context.fill()
    context.rotate(TAU / 8)
  }
  dot(context, 0, 0, radius * 0.17, '#ffffff')
  dot(context, 0, 0, radius * 0.1, '#ffb52e')
  context.restore()
}

function drawGiant(
  context: Context,
  giant: (typeof GIANTS)[number],
  petal: Sprite,
  open: number,
  { width, height }: LivingSceneViewport,
  scale: number,
  time: number,
) {
  const size = giant.size * scale
  const sway = Math.sin(time * 0.9)
  const x = giant.x * width + sway * size * 0.09
  const y = giant.y * height + Math.cos(time * 0.9) * size * 0.03
  const root = giant.x * width + (giant.x > 0.5 ? -1 : 1) * size * 0.15
  context.strokeStyle = '#3d8a41'
  context.lineWidth = size * 0.13
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(x - sway * size * 0.1, height * 0.93, root, height + size)
  context.stroke()
  const leafY = y + size * 1.45
  ;[-1, 1].forEach((side) => {
    context.fillStyle = side > 0 ? '#4ea353' : '#67b85f'
    context.beginPath()
    context.moveTo(lerp(x, root, 0.6), leafY + size * 0.5)
    context.quadraticCurveTo(x + side * size * 0.5, leafY - size * (0.5 + sway * 0.06), x + side * size * 1.15, leafY - size * 0.24)
    context.quadraticCurveTo(x + side * size * 0.75, leafY + size * 0.42, lerp(x, root, 0.6), leafY + size * 0.5)
    context.fill()
  })
  context.save()
  context.translate(x, y)
  context.rotate(sway * 0.07)
  context.scale(1, 0.93)
  const grown = clamp(open, 0.15, 1.35)
  ;[1, 0.74].forEach((ring, order) => {
    const long = (size / 118) * ring * lerp(0.62, 1, grown)
    const wide = lerp(0.62, 1.12, grown)
    const shift = size * ring * lerp(0.26, 0.56, grown)
    for (let index = 0; index < giant.petals; index += 1) {
      const angle = ((index + order * 0.5) / giant.petals) * TAU + Math.sin(time * 1.3 + index) * 0.025
      petal(context, Math.sin(angle) * shift, -Math.cos(angle) * shift, long, angle, 1, wide)
    }
  })
  dot(context, 0, 0, size * 0.25, shade(giant.heart, -0.2))
  dot(context, 0, -size * 0.015, size * 0.21, giant.heart)
  for (let seed = 0; seed < 14; seed += 1) {
    const angle = seed * 2.4
    const far = Math.sqrt(seed / 14) * size * 0.19
    dot(context, Math.cos(angle) * far, Math.sin(angle) * far, size * 0.022, shade(giant.heart, seed % 2 ? 0.45 : -0.35))
  }
  context.restore()
}

/** Borboleta vista de cima; as asas fecham encurtando na largura. */
function drawButterfly(context: Context, x: number, y: number, scale: number, phase: number, tilt: number, color: string) {
  const flap = 0.2 + Math.abs(Math.sin(phase)) * 0.8
  context.save()
  context.translate(x, y - (1 - flap) * 6 * scale)
  context.rotate(tilt)
  context.scale(scale, scale)
  ;[-1, 1].forEach((side) => {
    context.save()
    context.scale(side * flap, 1)
    context.fillStyle = shade(color, -0.55)
    context.beginPath()
    context.moveTo(0, -2)
    context.bezierCurveTo(8, -26, 34, -30, 31, -12)
    context.bezierCurveTo(30, -2, 14, 2, 0, 1)
    context.bezierCurveTo(16, 2, 26, 12, 18, 21)
    context.bezierCurveTo(10, 26, 2, 14, 0, 4)
    context.fill()
    context.fillStyle = color
    context.beginPath()
    context.moveTo(2, -3)
    context.bezierCurveTo(10, -22, 29, -25, 27, -12)
    context.bezierCurveTo(26, -4, 13, 0, 2, -1)
    context.moveTo(3, 3)
    context.bezierCurveTo(14, 4, 21, 12, 16, 17)
    context.bezierCurveTo(10, 21, 4, 12, 3, 3)
    context.fill()
    dot(context, 20, -15, 2.6, '#ffffff')
    dot(context, 13, 12, 2, '#ffffff')
    context.restore()
  })
  context.fillStyle = '#3a2a30'
  context.beginPath()
  context.ellipse(0, 1, 2.3, 11, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#3a2a30'
  context.lineWidth = 1.2
  context.beginPath()
  context.moveTo(0, -9)
  context.quadraticCurveTo(-3, -16, -8, -18)
  context.moveTo(0, -9)
  context.quadraticCurveTo(3, -16, 8, -18)
  context.stroke()
  context.restore()
}

function drawBee(context: Context, x: number, y: number, scale: number, time: number, facing: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale * facing, scale)
  context.rotate(Math.sin(time * 3) * 0.12)
  context.fillStyle = 'rgba(255,255,255,0.72)'
  ;[-0.5, 0.1].forEach((lean, index) => {
    context.save()
    context.translate(-1 + index * 4, -7)
    context.rotate(lean + Math.sin(time * 38 + index) * 0.35)
    context.beginPath()
    context.ellipse(0, -9, 5, 11, 0, 0, TAU)
    context.fill()
    context.restore()
  })
  context.save()
  context.beginPath()
  context.ellipse(0, 0, 14, 9.5, 0, 0, TAU)
  context.fillStyle = '#ffc928'
  context.fill()
  context.clip()
  context.fillStyle = '#3b2a22'
  ;[-10, -3, 4].forEach((stripe) => context.fillRect(stripe, -10, 3.8, 20))
  context.fillStyle = 'rgba(255,255,255,0.28)'
  context.fillRect(-14, -8, 28, 5)
  context.restore()
  dot(context, 13, -1, 6.4, '#3b2a22')
  dot(context, 15.4, -2.4, 1.7, '#ffffff')
  context.restore()
}

/** Beija-flor de perfil; asas em leque translúcido para dar velocidade sem piscar. */
function drawHummingbird(context: Context, x: number, y: number, scale: number, facing: number, tilt: number, time: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale * facing, scale)
  context.rotate(-0.42 + tilt)
  const wing = (alpha: number, reach: number, originX: number) => {
    for (let blade = 0; blade < 4; blade += 1) {
      const angle = Math.sin(time * 23 + blade * 0.85) * 0.95
      context.save()
      context.translate(originX, -5)
      context.rotate(-0.5 + angle * 0.55)
      context.fillStyle = `rgba(94,190,176,${alpha * (0.4 + blade * 0.14)})`
      context.beginPath()
      context.moveTo(5, 0)
      context.bezierCurveTo(6, -24 * reach, -8, -52 * reach, -26, -64 * reach)
      context.bezierCurveTo(-24, -36 * reach, -16, -14 * reach, -7, 2)
      context.fill()
      context.restore()
    }
  }
  wing(0.5, 0.85, 8)
  context.fillStyle = '#1f6f63'
  context.beginPath()
  context.moveTo(-22, 2)
  context.lineTo(-58, 1)
  context.lineTo(-50, 7)
  context.lineTo(-56, 13)
  context.lineTo(-20, 12)
  context.fill()
  const body = context.createLinearGradient(0, -14, 0, 16)
  body.addColorStop(0, '#22a37a')
  body.addColorStop(0.55, '#4cc79a')
  body.addColorStop(0.7, '#eef7ea')
  context.fillStyle = body
  context.beginPath()
  context.moveTo(-32, 7)
  context.bezierCurveTo(-18, -13, 8, -15, 22, -13)
  context.bezierCurveTo(24, 6, 4, 19, -14, 16)
  context.quadraticCurveTo(-26, 14, -32, 7)
  context.fill()
  context.save()
  context.translate(26, -13)
  context.rotate(0.42 - tilt * 0.7)
  context.strokeStyle = '#2b2a33'
  context.lineWidth = 2.6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(9, 0)
  context.quadraticCurveTo(26, -1, 44, 3)
  context.stroke()
  dot(context, 0, 0, 12.5, '#1c9c78')
  context.fillStyle = '#e8357c'
  context.beginPath()
  context.moveTo(11, 3)
  context.quadraticCurveTo(8, 17, -8, 15)
  context.quadraticCurveTo(-9, 5, 0, 3)
  context.fill()
  dot(context, 4.5, -2.5, 2.7, '#14141c')
  dot(context, 5.4, -3.4, 0.9, '#ffffff')
  context.restore()
  wing(0.85, 1, 2)
  context.restore()
}
