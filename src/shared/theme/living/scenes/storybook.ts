import { createLayer, createSprite, drawGlow, fillGradient, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, getActiveCount, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GROUND = 0.86
const LIGHTS = ['#ffe08a', '#8ef0d0', '#f7a6e4'] as const
const MUSHROOMS = [
  { x: 0.045, y: 0.955, size: 1.3, color: '#e2558c' },
  { x: 0.115, y: 0.975, size: 0.8, color: '#7c6ee6' },
  { x: 0.4, y: 0.9, size: 0.72, color: '#39b7a5' },
  { x: 0.447, y: 0.92, size: 1, color: '#e2558c' },
  { x: 0.56, y: 0.925, size: 0.78, color: '#e8973a' },
  { x: 0.79, y: 0.945, size: 0.85, color: '#7c6ee6' },
  { x: 0.93, y: 0.965, size: 1.25, color: '#39b7a5' },
] as const
const HANGING = [
  { x: 0.13, drop: 0.25, size: 1, star: true },
  { x: 0.24, drop: 0.36, size: 0.7, star: false },
  { x: 0.4, drop: 0.2, size: 0.8, star: true },
  { x: 0.52, drop: 0.31, size: 0.95, star: false },
  { x: 0.63, drop: 0.17, size: 0.65, star: true },
  { x: 0.9, drop: 0.19, size: 0.85, star: false },
] as const

/** Livro que se abre em floresta: bichos de papel, cogumelos acesos e vaga-lumes. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 20)
    const farWoods = createLayer(paintFarWoods, 40)
    const glade = createLayer(paintGlade, 40)
    const trunk = createSprite(360, 800, paintTrunk, 1.6)
    const leaves = [0, 1].map((kind) => createSprite(520, 190, (context) => paintLeaves(context, kind), 1.6))
    const fireflies = Array.from({ length: 48 }, (_, index) => ({
      x: random(),
      y: 0.12 + random() * 0.8,
      phase: random() * TAU,
      speed: 0.5 + random() * 0.6,
      size: 0.7 + random() * 0.7,
      color: LIGHTS[index % 5 === 0 ? 1 : index % 7 === 0 ? 2 : 0],
      delay: random() * 0.35,
    }))
    const twinkles = Array.from({ length: 34 }, () => ({ x: random(), y: random() * 0.5, phase: random() * TAU, size: 1 + random() * 1.8 }))

    let time = 0
    let gather = 9
    let gatherTime = 3.6
    let party = 0
    let glee = 0
    let dim = 0
    let hush = 0
    let pop = 0
    let popSpeed = 0
    let flock = 0.2
    const fox = { x: 0.16, pause: 0, pace: 1, phase: 0, nextStop: 0.5 }

    return {
      resize() {},
      update(delta) {
        time += delta
        gather += delta
        party = Math.max(0, party - delta / 3.4)
        dim = Math.max(0, dim - delta / 1.8)
        glee = lerp(glee, clamp(party * 2), 1 - Math.exp(-6 * delta))
        hush = lerp(hush, dim > 0 ? 1 : 0, 1 - Math.exp(-6 * delta))
        popSpeed += (-pop * 90 - popSpeed * 7) * delta
        pop += popSpeed * delta
        flock += delta / 13
        if (flock > 1.5) flock = 0

        fox.pause = Math.max(0, fox.pause - delta)
        fox.pace = lerp(fox.pace, fox.pause > 0 && party <= 0 ? 0 : 1, 1 - Math.exp(-4 * delta))
        fox.x += fox.pace * (0.052 + glee * 0.05) * delta
        fox.phase += fox.pace * (7.6 + glee * 4) * delta
        if (fox.x > fox.nextStop && fox.nextStop < 1) {
          fox.pause = 3.4
          fox.nextStop = fox.nextStop < 0.7 ? 0.8 : 2
        }
        if (fox.x > 1.2) {
          fox.x = -0.2
          fox.nextStop = 0.28 + random() * 0.3
        }
      },
      react(moment) {
        if (moment === 'card-open') popSpeed += 0.35
        if (moment === 'wrong') dim = 1
        if (moment === 'correct' || moment === 'game-end') {
          const final = moment === 'game-end'
          party = final ? 2.2 : 1
          gather = 0
          gatherTime = final ? 6.5 : 3.6
          popSpeed += final ? 1.1 : 0.75
          if (flock > 1) flock = 0
          emitAudioEvent?.({ cue: 'magic', x: 0.5, intensity: 0.45 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const narrow = width < height
        const drift = Math.sin(time * 0.15)
        const light = 1 - hush * 0.6
        const ground = height * GROUND

        sky.draw(context, viewport, drift * 3)
        context.fillStyle = '#fff3cf'
        twinkles.forEach((star) => {
          context.globalAlpha = 0.25 + (Math.sin(time * 1.4 + star.phase) * 0.5 + 0.5) * 0.7
          context.beginPath()
          context.arc(star.x * width, star.y * height, star.size * scale, 0, TAU)
          context.fill()
        })
        context.globalAlpha = 1
        drawGlow(context, width * 0.76, height * 0.22, (250 + Math.sin(time * 0.7) * 14) * scale, '#f7c65d', 0.34 + glee * 0.16)

        HANGING.forEach((item, index) => {
          if (narrow && index % 2) return
          const sway = Math.sin(time * (0.7 + index * 0.06) + index * 1.8) * (0.055 + glee * 0.05)
          const long = item.drop * height
          context.save()
          context.translate(item.x * width, -4)
          context.rotate(sway)
          context.strokeStyle = 'rgba(255,240,205,0.4)'
          context.lineWidth = 1.4 * scale
          context.beginPath()
          context.moveTo(0, 0)
          context.lineTo(0, long)
          context.stroke()
          context.translate(0, long)
          context.rotate(sway * 1.6)
          if (item.star) drawPaperStar(context, 25 * item.size * scale, Math.cos(time * 0.9 + index), light)
          else drawPaperCloud(context, item.size * scale)
          context.restore()
        })

        const lift = (amount: number) => {
          context.translate(0, ground)
          context.scale(1, 1 + Math.max(-0.02, pop * amount))
          context.translate(0, -ground)
        }
        context.save()
        lift(0.9)
        farWoods.draw(context, viewport, drift * 8)
        context.restore()
        drawFlock(context, viewport, flock, time, scale)
        context.save()
        lift(0.6)
        glade.draw(context, viewport, drift * 14)
        drawCottageLife(context, viewport, scale, time, drift * 14, light)
        context.restore()

        const deerX = width * (narrow ? 0.74 : 0.67) + drift * 14
        drawDeer(context, deerX, ground + 6 * scale, 236 * scale * (narrow ? 0.85 : 1), time, glee, hush)

        ;[-1, 1].forEach((side) => {
          const size = scale * (narrow ? 0.72 : 1)
          context.save()
          context.translate(side < 0 ? -8 : width + 8, height + 12)
          context.scale(-side * size, (height / 770) * (1 + pop * 0.3))
          trunk(context, 184, -392)
          context.restore()
        })
        const perch = narrow ? { x: width * 0.83, y: height * 0.485 } : { x: width * 0.895, y: height * 0.46 }
        drawBranch(context, width + 6, perch.y + 58 * scale, width - perch.x + 70 * scale, scale)
        drawOwl(context, perch.x, perch.y, scale * (narrow ? 0.95 : 1.15), time, glee, hush)

        const plant = (behindFox: boolean) => MUSHROOMS.forEach((mushroom, index) => {
          if (Math.abs(mushroom.x - 0.5) < 0.2 !== behindFox) return
          const pulse = (0.62 + Math.sin(time * 1.3 - index * 0.9) * 0.22) * light
          const bounce = glee * Math.max(0, Math.sin(time * 7 - index * 1.1))
          drawMushroom(context, mushroom.x * width, mushroom.y * height, mushroom.size * scale, mushroom.color, pulse, bounce, time + index)
        })
        plant(true)
        drawFox(context, fox.x * width, height * 0.965, 200 * scale * (narrow ? 0.85 : 1), fox.phase, fox.pace, time, glee, hush)
        plant(false)

        const hang = Math.ceil(width / (330 * scale)) + 1
        for (let index = 0; index < hang; index += 1) {
          const sway = Math.sin(time * 0.8 + index * 1.3)
          leaves[index % 2](context, index * 330 * scale + sway * 7 * scale, (28 + (index % 2) * 10) * scale, scale * 1.02, sway * 0.022)
        }

        const held = smoothstep(gather / 1.1) * (1 - smoothstep((gather - gatherTime + 1) / 1.1))
        const starRadius = Math.min(width * 0.4, height * 0.33)
        const active = getActiveCount(fireflies.length, viewport, 30)
        for (let index = 0; index < active; index += 1) {
          const fly = fireflies[index]
          const angle = time * fly.speed * 0.5 + fly.phase
          const wanderX = (fly.x + Math.sin(angle) * 0.055 + Math.sin(angle * 2.3) * 0.018) * width
          const wanderY = (fly.y + Math.cos(angle * 1.4) * 0.05) * height
          const pull = smoothstep((held - fly.delay * (1 - held)) * 1.02)
          const point = starPoint(index / active, time * 0.12)
          const curl = Math.sin(pull * Math.PI) * 90 * scale
          const x = lerp(wanderX, width * 0.5 + point.x * starRadius, pull) + Math.cos(fly.phase) * curl
          const y = lerp(wanderY, height * 0.5 + point.y * starRadius, pull) + Math.sin(fly.phase) * curl
          const pulse = lerp(Math.max(0.08, Math.sin(time * (1.1 + fly.speed) + fly.phase * 3)), 1, pull) * light
          drawGlow(context, x, y, (20 + pull * 6) * fly.size * scale, fly.color, pulse * 0.85)
          context.fillStyle = `rgba(255,252,224,${pulse})`
          context.beginPath()
          context.arc(x, y, 2.3 * fly.size * scale, 0, TAU)
          context.fill()
        }

        LIGHTS.forEach((color, index) => drawFairy(context, viewport, index, color, time, scale, light, glee))
      },
    }
  },
}

function noise(value: number) {
  const seed = Math.sin(value * 127.1) * 43758.5453
  return seed - Math.floor(seed)
}

function oval(context: Context, x: number, y: number, radiusX: number, radiusY: number, color: string, rotation = 0) {
  context.fillStyle = color
  context.beginPath()
  context.ellipse(x, y, radiusX, radiusY, rotation, 0, TAU)
  context.fill()
}

/** Recorte de papel: sombra deslocada, cor chapada e um filete claro na borda. */
function cutPaper(context: Context, trace: () => void, color: string, depth = 5, edge = 0.28) {
  context.save()
  context.translate(depth, depth * 0.8)
  trace()
  context.fillStyle = 'rgba(6,8,24,0.34)'
  context.fill()
  context.restore()
  trace()
  context.fillStyle = color
  context.fill()
  context.strokeStyle = withAlpha(shade(color, 0.45), edge + 0.3)
  context.lineWidth = Math.max(1, depth * 0.36)
  context.stroke()
}

/** Ponto em um contorno de estrela de cinco pontas; `u` de 0 a 1. */
function starPoint(u: number, turn: number) {
  const place = u * 10
  const corner = Math.floor(place)
  const at = (index: number) => {
    const angle = (index / 10) * TAU - Math.PI / 2 + turn
    const radius = index % 2 ? 0.46 : 1
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  }
  const [fromX, fromY] = at(corner)
  const [toX, toY] = at((corner + 1) % 10)
  return { x: lerp(fromX, toX, place - corner), y: lerp(fromY, toY, place - corner) }
}

/* ── Cenário de papel ─────────────────────────────────────────────────────── */

function paintSky(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  fillGradient(context, -20, 0, width + 40, height, [[0, '#12163a'], [0.4, '#2b2a66'], [0.72, '#5c4391'], [1, '#8a5a9c']])
  const x = width * 0.76
  const y = height * 0.22
  ;[[3.6, '#2a2c66'], [2.6, '#383674'], [1.75, '#4c4486']].forEach(([ring, color]) => {
    cutPaper(context, () => {
      context.beginPath()
      context.arc(x, y, 72 * unit * Number(ring), 0, TAU)
    }, String(color), 5 * unit, 0)
  })
  cutPaper(context, () => {
    context.beginPath()
    context.arc(x, y, 76 * unit, 0, TAU)
  }, '#ffe7a6', 6 * unit)
  ;[[-24, -18, 15], [20, 12, 20], [-12, 30, 9], [30, -28, 8]].forEach(([dx, dy, radius]) => oval(context, x + dx * unit, y + dy * unit, radius * unit, radius * unit, '#f3cf80'))
}

function pinePath(context: Context, x: number, base: number, tall: number) {
  const wide = tall * 0.27
  context.beginPath()
  context.moveTo(x, base - tall)
  for (let tier = 1; tier <= 4; tier += 1) {
    const y = base - tall + (tall * 0.88 * tier) / 4
    const reach = wide * (0.34 + tier * 0.165)
    context.quadraticCurveTo(x + reach * 0.45, y - tall * 0.07, x + reach, y)
    context.quadraticCurveTo(x + reach * 0.7, y + tall * 0.02, x + reach * 0.42, y - tall * 0.012)
  }
  context.lineTo(x + tall * 0.026, base - tall * 0.12)
  context.lineTo(x + tall * 0.026, base)
  context.lineTo(x - tall * 0.026, base)
  context.lineTo(x - tall * 0.026, base - tall * 0.12)
  for (let tier = 4; tier >= 1; tier -= 1) {
    const y = base - tall + (tall * 0.88 * tier) / 4
    const reach = wide * (0.34 + tier * 0.165)
    context.lineTo(x - reach * 0.42, y - tall * 0.012)
    context.quadraticCurveTo(x - reach * 0.7, y + tall * 0.02, x - reach, y)
    context.quadraticCurveTo(x - reach * 0.45, y - tall * 0.07, x - (tier > 1 ? wide * (0.34 + (tier - 1) * 0.165) * 0.42 : 0), base - tall + (tall * 0.88 * (tier - 1)) / 4)
  }
  context.closePath()
}

/** Árvore redonda: copa em camadas, com espirais recortadas. */
function paintRoundTree(context: Context, x: number, base: number, tall: number, color: string, depth: number) {
  const radius = tall * 0.31
  const top = base - tall + radius
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(x - tall * 0.05, base)
    context.quadraticCurveTo(x - tall * 0.012, base - tall * 0.25, x - tall * 0.02, top)
    context.lineTo(x + tall * 0.02, top)
    context.quadraticCurveTo(x + tall * 0.014, base - tall * 0.25, x + tall * 0.05, base)
    context.closePath()
  }, shade(color, -0.3), depth)
  ;[[1, 0], [0.7, 0.13], [0.4, 0.26]].forEach(([size, light]) => {
    cutPaper(context, () => {
      context.beginPath()
      for (let lobe = 0; lobe < 11; lobe += 1) {
        const angle = (lobe / 11) * TAU
        const next = ((lobe + 1) / 11) * TAU
        const middle = (angle + next) / 2
        if (!lobe) context.moveTo(x + Math.cos(angle) * radius * size, top + Math.sin(angle) * radius * size)
        context.quadraticCurveTo(x + Math.cos(middle) * radius * size * 1.34, top + Math.sin(middle) * radius * size * 1.34, x + Math.cos(next) * radius * size, top + Math.sin(next) * radius * size)
      }
      context.closePath()
    }, shade(color, light), depth * 0.7)
  })
}

function paintFarWoods(context: Context, { width, height }: LivingSceneViewport) {
  const base = height * 0.8
  const unit = Math.max(0.75, height / 760)
  ;[['#423f80', 0.44, 74, 3], ['#353a72', 0.33, 96, 17]].forEach(([color, tall, gap, seed]) => {
    const count = width / (Number(gap) * unit) + 2
    for (let index = 0; index < count; index += 1) {
      const x = -30 + (index + noise(index + Number(seed)) * 0.6) * Number(gap) * unit
      const size = height * Number(tall) * (0.72 + noise(index * 3 + Number(seed)) * 0.42)
      if (index % 3 === 1) paintRoundTree(context, x, base, size * 0.82, String(color), 4 * unit)
      else cutPaper(context, () => pinePath(context, x, base, size), String(color), 4 * unit)
    }
    context.fillStyle = String(color)
    context.fillRect(-40, base - 4, width + 80, height)
  })
}

function cottagePlace({ width, height }: LivingSceneViewport) {
  return { x: width * (width < height ? 0.27 : 0.305), y: height * 0.79 }
}

function paintGlade(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const unit = viewportScale(viewport)
  const hillPath = (top: number, swell: number, phase: number) => () => {
    context.beginPath()
    context.moveTo(-40, height)
    for (let x = -40; x <= width + 50; x += 10) context.lineTo(x, height * (top - Math.sin((x / width) * 6 + phase) * swell))
    context.lineTo(width + 50, height)
    context.closePath()
  }
  cutPaper(context, hillPath(0.755, 0.028, 5.6), '#2c4a72', 6 * unit)
  ;[0.13, 0.43, 0.54, 0.83].forEach((u, index) => {
    const tall = height * [0.4, 0.27, 0.34, 0.36][index]
    if (index % 2) cutPaper(context, () => pinePath(context, u * width, height * 0.8, tall), '#24526b', 6 * unit)
    else paintRoundTree(context, u * width, height * 0.8, tall, ['#2c6673', '#2c6673', '#5b4a92'][index], 6 * unit)
  })
  cutPaper(context, hillPath(0.8, 0.016, 4.4), '#25596a', 6 * unit)
  paintCottage(context, cottagePlace(viewport), unit * (width < height ? 0.95 : 1.12))
  cutPaper(context, hillPath(0.835, 0.012, 1.2), '#1f6a66', 6 * unit)
  for (let index = 0; index < width / (15 * unit) + 4; index += 1) {
    const x = -20 + index * 15 * unit
    const y = height * (0.835 - Math.sin((x / width) * 6 + 1.2) * 0.012) + 3
    context.fillStyle = index % 2 ? '#2b7d72' : '#23726c'
    context.beginPath()
    context.moveTo(x - 6 * unit, y)
    context.quadraticCurveTo(x - 1 * unit, y - 10 * unit, x + (noise(index) - 0.5) * 14 * unit, y - (14 + noise(index + 4) * 16) * unit)
    context.quadraticCurveTo(x + 4 * unit, y - 8 * unit, x + 7 * unit, y)
    context.fill()
  }
  paintBook(context, viewport, unit)
}

/** Páginas abertas onde a floresta se apoia, com a dobra no meio. */
function paintBook(context: Context, { width, height }: LivingSceneViewport, unit: number) {
  const top = height * GROUND
  const page = (side: number, sink: number) => () => {
    context.beginPath()
    context.moveTo(width / 2, top + 26 * unit + sink)
    context.bezierCurveTo(width / 2 + side * width * 0.1, top - 14 * unit + sink, width / 2 + side * width * 0.32, top - 6 * unit + sink, width / 2 + side * (width / 2 + 60), top + 14 * unit + sink)
    context.lineTo(width / 2 + side * (width / 2 + 60), height + 40)
    context.lineTo(width / 2, height + 40)
    context.closePath()
  }
  ;[-1, 1].forEach((side) => {
    cutPaper(context, page(side, 0), '#a58f86', 6 * unit)
    context.save()
    page(side, 0)()
    context.clip()
    const paper = context.createLinearGradient(width / 2, 0, width / 2 + side * width * 0.52, 0)
    paper.addColorStop(0, '#4f4263')
    paper.addColorStop(0.1, '#9c8784')
    paper.addColorStop(0.45, '#c4ab8e')
    paper.addColorStop(1, '#6f5d74')
    context.fillStyle = paper
    context.fillRect(-60, top - 20 * unit, width + 120, height)
    // Linhas de escrita sugeridas, sem texto.
    context.strokeStyle = 'rgba(72,52,84,0.3)'
    context.lineWidth = 2.6 * unit
    context.lineCap = 'round'
    for (let row = 0; row < 7; row += 1) {
      const sink = (24 + row * 15) * unit
      context.setLineDash([(34 + row * 7) * unit, 9 * unit, 18 * unit, 9 * unit])
      context.beginPath()
      context.moveTo(width / 2 + side * width * 0.07, top + 10 * unit + sink)
      context.bezierCurveTo(width / 2 + side * width * 0.18, top - 8 * unit + sink, width / 2 + side * width * 0.32, top - 6 * unit + sink, width / 2 + side * width * 0.45, top + 8 * unit + sink)
      context.stroke()
    }
    context.setLineDash([])
    context.restore()
  })
}

function paintCottage(context: Context, { x, y }: { x: number; y: number }, unit: number) {
  context.save()
  context.translate(x, y)
  context.scale(unit, unit)
  cutPaper(context, () => {
    context.beginPath()
    context.rect(30, -168, 24, 60)
  }, '#8d6a86', 4)
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(-62, 8)
    context.lineTo(-58, -82)
    context.lineTo(58, -82)
    context.lineTo(62, 8)
    context.closePath()
  }, '#e7cfa4', 5)
  context.strokeStyle = '#9b7458'
  context.lineWidth = 6
  context.beginPath()
  context.moveTo(-57, -80)
  context.lineTo(-61, 8)
  context.moveTo(57, -80)
  context.lineTo(61, 8)
  context.moveTo(-8, -80)
  context.lineTo(-8, -58)
  context.stroke()
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(-88, -64)
    context.quadraticCurveTo(-46, -98, -14, -166)
    context.quadraticCurveTo(2, -178, 16, -160)
    context.quadraticCurveTo(48, -96, 88, -66)
    context.quadraticCurveTo(44, -80, 0, -78)
    context.quadraticCurveTo(-46, -78, -88, -64)
    context.closePath()
  }, '#c9527c', 6)
  context.strokeStyle = 'rgba(255,214,228,0.4)'
  context.lineWidth = 2.5
  ;[0.28, 0.52, 0.76].forEach((row) => {
    context.beginPath()
    for (let scallop = 0; scallop < 6; scallop += 1) {
      const wide = 76 * row
      const center = -wide + ((scallop + 0.5) / 6) * wide * 2
      context.moveTo(center - wide / 6, -168 + row * 104)
      context.arc(center, -168 + row * 104, wide / 6, Math.PI, 0, true)
    }
    context.stroke()
  })
  context.fillStyle = '#6a4560'
  context.beginPath()
  context.moveTo(-18, 8)
  context.lineTo(-18, -30)
  context.arc(0, -30, 18, Math.PI, TAU)
  context.lineTo(18, 8)
  context.fill()
  oval(context, 11, -16, 2.6, 2.6, '#ffe08a')
  ;[-40, 40].forEach((windowX) => {
    oval(context, windowX, -40, 15, 17, '#8a6350')
    oval(context, windowX, -40, 11.5, 13.5, '#ffd877')
    context.fillStyle = '#8a6350'
    context.fillRect(windowX - 1.4, -54, 2.8, 28)
    context.fillRect(windowX - 12, -41, 24, 2.8)
  })
  context.restore()
}

/** Tronco da moldura, com raízes, casca e musgo; desenhado para o lado esquerdo. */
function paintTrunk(context: Context) {
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(-180, 400)
    context.lineTo(-180, -400)
    context.lineTo(-70, -400)
    context.bezierCurveTo(-92, -200, -98, -20, -84, 160)
    context.bezierCurveTo(-76, 270, -40, 330, 60, 372)
    context.lineTo(50, 400)
    context.closePath()
  }, '#2b2454', 8)
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(-180, 400)
    context.lineTo(-180, -400)
    context.lineTo(-108, -400)
    context.bezierCurveTo(-126, -180, -128, 40, -116, 190)
    context.bezierCurveTo(-108, 300, -80, 356, -10, 390)
    context.lineTo(-20, 400)
    context.closePath()
  }, '#40346e', 6)
  context.strokeStyle = 'rgba(150,140,220,0.3)'
  context.lineWidth = 4
  context.lineCap = 'round'
  for (let bark = 0; bark < 12; bark += 1) {
    const x = -152 + noise(bark) * 26
    const y = -340 + bark * 56
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + 9, y + 22, x - 2, y + 44)
    context.stroke()
  }
  ;[[-104, -120], [-92, 60], [-86, 190]].forEach(([x, y], index) => {
    ;[0, 1, 2].forEach((shelf) => {
      context.fillStyle = ['#39b7a5', '#57cdb8', '#2f9b94'][(shelf + index) % 3]
      context.beginPath()
      context.ellipse(x + 6 - shelf * 4, y + shelf * 17, 28 - shelf * 5, 9, 0, Math.PI, TAU)
      context.fill()
    })
  })
}

function paintLeaves(context: Context, kind: number) {
  const tones = [['#151b45', '#1f3a5c', '#28586b'], ['#1a1d4b', '#2d3170', '#3a4a80']][kind]
  tones.forEach((color, row) => {
    for (let index = 0; index < 15; index += 1) {
      const x = -238 + index * 34 + (row % 2) * 15
      const bend = 1 - Math.abs(x / 260) ** 2
      const long = (74 - row * 12) * (0.6 + bend * 0.6) * (0.8 + noise(index + row * 20 + kind * 50) * 0.4)
      const angle = (noise(index * 2 + row + kind) - 0.5) * 0.7
      context.save()
      context.translate(x, -66 + (2 - row) * 26 * bend - 14)
      context.rotate(angle)
      cutPaper(context, () => {
        context.beginPath()
        context.moveTo(0, 0)
        context.quadraticCurveTo(26, long * 0.45, 0, long)
        context.quadraticCurveTo(-26, long * 0.45, 0, 0)
      }, color, 3, 0.05)
      context.restore()
    }
  })
}

/* ── Vida ─────────────────────────────────────────────────────────────────── */

function drawPaperStar(context: Context, radius: number, spin: number, light: number) {
  drawGlow(context, 0, 0, radius * 2.7, '#ffd76e', 0.42 * light)
  // Giro lento no fio: a largura encurta e mostra o verso.
  context.scale(0.35 + Math.abs(spin) * 0.65, 1)
  ;[1, 0.58].forEach((size, order) => {
    context.fillStyle = order ? '#fff0b8' : spin > 0 ? '#f7c65d' : '#e2a640'
    context.beginPath()
    for (let point = 0; point < 10; point += 1) {
      const angle = (point / 10) * TAU - Math.PI / 2
      const far = radius * size * (point % 2 ? 0.48 : 1)
      context.lineTo(Math.cos(angle) * far, Math.sin(angle) * far)
    }
    context.closePath()
    context.fill()
  })
}

function drawPaperCloud(context: Context, scale: number) {
  context.scale(scale, scale)
  const trace = () => {
    context.beginPath()
    context.moveTo(-58, 20)
    context.bezierCurveTo(-84, 18, -78, -14, -48, -10)
    context.bezierCurveTo(-42, -40, 0, -42, 10, -20)
    context.bezierCurveTo(34, -34, 56, -14, 46, 0)
    context.bezierCurveTo(74, 0, 72, 22, 52, 20)
    context.closePath()
  }
  cutPaper(context, trace, '#8f86c9', 4)
  context.scale(0.72, 0.66)
  context.translate(-2, 6)
  trace()
  context.fillStyle = '#aaa1dc'
  context.fill()
}

/** Pássaros de dobradura em fila. */
function drawFlock(context: Context, { width, height }: LivingSceneViewport, progress: number, time: number, scale: number) {
  if (progress > 1.1) return
  for (let index = 0; index < 5; index += 1) {
    const u = progress * 1.35 - index * 0.075
    const x = lerp(-60 * scale, width + 60 * scale, u)
    const y = height * (0.42 - u * 0.2 + Math.sin(u * 7 + index) * 0.03) + index * 6 * scale
    const flap = Math.sin(time * 7 - index * 0.9)
    const color = ['#fff3d6', '#f7a6c8', '#a9e8dc', '#ffd98a', '#c6b8ff'][index]
    const size = scale * (1.25 - index * 0.08)
    context.save()
    context.translate(x, y - flap * 5 * scale)
    context.rotate(-0.16)
    context.scale(size, size)
    const face = (points: ReadonlyArray<readonly [number, number]>, tone: number) => {
      context.fillStyle = shade(color, tone)
      context.beginPath()
      points.forEach(([pointX, pointY]) => context.lineTo(pointX, pointY))
      context.closePath()
      context.fill()
    }
    face([[6, 0], [-16, 2], [-12, -8 - flap * 34]], -0.34)
    face([[-14, 3], [-46, -14], [-10, 9]], -0.22)
    face([[18, -2], [38, -20], [26, 3]], -0.12)
    face([[38, -20], [50, -14], [34, -12]], -0.3)
    face([[-16, 3], [22, -2], [6, 13]], -0.08)
    face([[12, 0], [-16, 3], [-24, -5 - flap * 42]], 0.08)
    context.restore()
  }
}

function drawCottageLife(context: Context, viewport: LivingSceneViewport, scale: number, time: number, offset: number, light: number) {
  const place = cottagePlace(viewport)
  const unit = scale * (viewport.width < viewport.height ? 0.95 : 1.12)
  const x = place.x + offset
  const flicker = (0.72 + Math.sin(time * 2.3) * 0.08 + Math.sin(time * 5.1) * 0.05) * light
  ;[-40, 40].forEach((side) => drawGlow(context, x + side * unit, place.y - 40 * unit, 60 * unit, '#ffc24d', flicker))
  for (let puff = 0; puff < 7; puff += 1) {
    const age = wrap(time * 0.11 + puff / 7)
    const puffX = x + (42 + Math.sin(age * 6 + time * 0.3) * 13 + age * 46) * unit
    const puffY = place.y - (174 + age * 170) * unit
    const radius = (7 + age * 21) * unit
    context.globalAlpha = Math.min(1, age * 7) * (1 - age) * 0.85
    oval(context, puffX + 3 * unit, puffY + 3 * unit, radius, radius * 0.88, '#2a2856')
    oval(context, puffX, puffY, radius, radius * 0.88, '#b9b0e2')
    oval(context, puffX - radius * 0.2, puffY - radius * 0.2, radius * 0.6, radius * 0.5, '#d6cff3')
  }
  context.globalAlpha = 1
}

function drawMushroom(context: Context, x: number, y: number, scale: number, color: string, glow: number, bounce: number, time: number) {
  drawGlow(context, x, y - 62 * scale, 118 * scale, color, glow * 0.75)
  context.save()
  context.translate(x, y)
  context.rotate(Math.sin(time * 0.9) * 0.025)
  context.scale(scale * (1 - bounce * 0.07), scale * (1 + bounce * 0.16))
  oval(context, 4, 1, 34, 7, 'rgba(20,14,44,0.34)')
  context.fillStyle = '#f3dfc0'
  context.beginPath()
  context.moveTo(-15, 0)
  context.quadraticCurveTo(-6, -28, -11, -58)
  context.lineTo(11, -58)
  context.quadraticCurveTo(7, -28, 17, 0)
  context.quadraticCurveTo(0, 6, -15, 0)
  context.fill()
  context.fillStyle = 'rgba(120,80,130,0.28)'
  context.beginPath()
  context.moveTo(3, -58)
  context.quadraticCurveTo(1, -28, 6, 3)
  context.lineTo(17, 0)
  context.quadraticCurveTo(7, -28, 11, -58)
  context.fill()
  oval(context, 0, -57, 44, 10, shade(color, 0.62))
  context.fillStyle = shade(color, 0.12)
  context.beginPath()
  context.moveTo(-50, -56)
  context.bezierCurveTo(-46, -104, -18, -118, 0, -118)
  context.bezierCurveTo(20, -118, 46, -104, 50, -56)
  context.quadraticCurveTo(0, -70, -50, -56)
  context.fill()
  context.fillStyle = 'rgba(30,16,70,0.18)'
  context.beginPath()
  context.moveTo(10, -117)
  context.bezierCurveTo(32, -112, 47, -96, 50, -56)
  context.lineTo(26, -61)
  context.quadraticCurveTo(32, -94, 10, -117)
  context.fill()
  ;[[-24, -78, 8], [2, -98, 9], [24, -80, 7], [-4, -74, 5]].forEach(([dotX, dotY, radius]) => oval(context, dotX, dotY, radius, radius * 0.9, '#fff3d6'))
  context.restore()
}

function drawBranch(context: Context, x: number, y: number, reach: number, scale: number) {
  cutPaper(context, () => {
    context.beginPath()
    context.moveTo(x, y - 26 * scale)
    context.bezierCurveTo(x - reach * 0.3, y - 6 * scale, x - reach * 0.6, y - 4 * scale, x - reach, y - 14 * scale)
    context.bezierCurveTo(x - reach * 0.6, y + 14 * scale, x - reach * 0.3, y + 14 * scale, x, y + 26 * scale)
    context.closePath()
  }, '#4a3a72', 5 * scale)
}

/** Coruja de frente: pisca, inclina a cabeça e abre as asas na festa. */
function drawOwl(context: Context, x: number, y: number, scale: number, time: number, glee: number, hush: number) {
  const breath = Math.sin(time * 1.6)
  const cycle = wrap(time / 9)
  const tilt = smoothstep((cycle - 0.55) / 0.06) * (1 - smoothstep((cycle - 0.78) / 0.06)) * 0.42 + hush * 0.5
  const look = Math.sin(time * 0.6) * 3.4 * (1 - glee)
  const blink = wrap(time * 0.21) > 0.965 ? 0.1 : 1
  const flap = Math.sin(time * 9)
  const spread = glee * (1.25 + flap * 0.5)
  context.save()
  context.translate(x, y - glee * Math.abs(flap) * 10 * scale)
  context.scale(scale, scale)
  ;[-1, 1].forEach((side) => {
    context.save()
    context.translate(side * 27, -18)
    context.rotate(side * -spread)
    ;[0, 1, 2].forEach((feather) => {
      context.fillStyle = ['#6b4a7d', '#7d588f', '#9068a0'][feather]
      context.beginPath()
      context.moveTo(side * -8, -10)
      context.bezierCurveTo(side * (24 - feather * 4), -6, side * (20 - feather * 5), 40 - feather * 10, side * (4 - feather), 66 - feather * 17)
      context.bezierCurveTo(side * -10, 40, side * -12, 14, side * -8, -10)
      context.fill()
    })
    context.restore()
  })
  oval(context, 3, 12, 37, 48, 'rgba(8,8,30,0.3)')
  oval(context, 0, 9, 36, 47 + breath, '#9a6fa6')
  oval(context, 0, 18, 26, 36 + breath, '#f1dcbc')
  context.strokeStyle = '#c9a084'
  context.lineWidth = 2.4
  for (let row = 0; row < 4; row += 1) {
    context.beginPath()
    for (let mark = -1; mark <= 1; mark += 1) {
      const markX = mark * 14 + (row % 2) * 7 - 3
      context.moveTo(markX - 5, 0 + row * 12)
      context.quadraticCurveTo(markX, 7 + row * 12, markX + 5, row * 12)
    }
    context.stroke()
  }
  ;[-13, 13].forEach((foot) => {
    ;[-6, 0, 6].forEach((toe) => oval(context, foot + toe, 55, 3.4, 6.5, '#f2a53c'))
  })
  context.save()
  context.translate(0, -36 + breath)
  context.rotate(tilt)
  context.fillStyle = '#85599a'
  context.beginPath()
  context.moveTo(-40, -34)
  context.quadraticCurveTo(-22, -28, 0, -26)
  context.quadraticCurveTo(22, -28, 40, -34)
  context.bezierCurveTo(42, 2, 34, 28, 0, 30)
  context.bezierCurveTo(-34, 28, -42, 2, -40, -34)
  context.fill()
  ;[-1, 1].forEach((side) => {
    oval(context, side * 16, -2, 19, 20, '#f6e4c8')
    oval(context, side * 16, -2, 13, 13 * Math.max(blink, 0.12), blink < 1 ? '#85599a' : '#ffbf3d')
    if (blink === 1) {
      oval(context, side * 16 + look, -2, 7.5 + glee * 1.5, 7.5 + glee * 1.5, '#1c1535')
      oval(context, side * 16 + look + 2.6, -5, 2.6, 2.6, '#ffffff')
    }
  })
  context.fillStyle = '#f2a53c'
  context.beginPath()
  context.moveTo(-6, 4)
  context.quadraticCurveTo(0, 0, 6, 4)
  context.lineTo(0, 17)
  context.fill()
  context.restore()
  context.restore()
}

/** Cervo de papel que pasta, ergue a cabeça e mexe as orelhas. */
function drawDeer(context: Context, x: number, y: number, size: number, time: number, glee: number, hush: number) {
  const cycle = wrap(time / 13 + 0.35)
  const graze = smoothstep((cycle - 0.5) / 0.1) * (1 - smoothstep((cycle - 0.86) / 0.1)) * (1 - glee)
  const breath = Math.sin(time * 1.5) * 0.006
  const flick = Math.max(0, Math.sin(time * 0.9)) ** 14 * 0.5
  const hop = glee * Math.abs(Math.sin(time * 5.4)) * 0.075
  const coat = '#c98a5e'
  const dark = shade(coat, -0.24)
  context.save()
  context.translate(x, y)
  oval(context, size * 0.02, 0, size * 0.32, size * 0.03, 'rgba(16,12,40,0.36)')
  context.translate(0, -hop * size)
  context.scale(size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const leg = (hipX: number, bend: number, color: string) => {
    context.strokeStyle = color
    context.lineWidth = 0.048
    context.beginPath()
    context.moveTo(hipX, -0.34)
    context.lineTo(hipX + bend, -0.19)
    context.stroke()
    context.lineWidth = 0.032
    context.beginPath()
    context.moveTo(hipX + bend, -0.19)
    context.lineTo(hipX + bend * 0.2, -0.02)
    context.stroke()
    context.strokeStyle = '#3b2743'
    context.lineWidth = 0.036
    context.beginPath()
    context.moveTo(hipX + bend * 0.2, -0.026)
    context.lineTo(hipX + bend * 0.2 - 0.008, -0.012)
    context.stroke()
  }
  const lift = hop * 0.9
  leg(-0.13, -0.012 - lift, dark)
  leg(0.25, 0.03 + lift, dark)

  oval(context, 0.29, -0.49, 0.04, 0.026, '#fff1dc', -0.7 + Math.sin(time * 2.6) * 0.2)
  const neckX = lerp(-0.27, -0.36, graze)
  const neckY = lerp(-0.76, -0.33, graze) + breath
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(0.29, -0.44)
  context.bezierCurveTo(0.24, -0.56, 0.02, -0.52, -0.06, -0.54 - breath)
  context.quadraticCurveTo(lerp(-0.18, -0.24, graze), lerp(-0.62, -0.5, graze), neckX + 0.045, neckY)
  context.lineTo(neckX - 0.05, neckY + 0.05)
  context.quadraticCurveTo(lerp(-0.26, -0.27, graze), lerp(-0.5, -0.31, graze), -0.19, -0.36)
  context.bezierCurveTo(-0.14, -0.26, 0.06, -0.31, 0.16, -0.3)
  context.bezierCurveTo(0.27, -0.27, 0.31, -0.35, 0.29, -0.44)
  context.fill()
  context.strokeStyle = 'rgba(255,226,190,0.5)'
  context.lineWidth = 0.008
  context.beginPath()
  context.moveTo(0.28, -0.45)
  context.bezierCurveTo(0.24, -0.56, 0.02, -0.52, -0.06, -0.54 - breath)
  context.stroke()
  ;[[0.19, -0.46], [0.13, -0.42], [0.07, -0.47], [0.21, -0.39], [0.01, -0.43], [0.14, -0.49]].forEach(([spotX, spotY]) => oval(context, spotX, spotY, 0.014, 0.012, '#ffe9cc'))
  leg(-0.17, 0.004 + lift, coat)
  leg(0.21, 0.034 - lift, coat)

  context.save()
  context.translate(neckX, neckY)
  context.rotate(lerp(-0.12, -0.62, graze) + Math.sin(time * 0.8) * 0.03 + hush * 0.22)
  const antler = (shift: number, tone: string) => {
    context.strokeStyle = tone
    context.lineWidth = 0.021
    context.beginPath()
    context.moveTo(0.012 + shift, -0.055)
    context.bezierCurveTo(0.07 + shift, -0.13, 0.05 + shift, -0.2, -0.02 + shift, -0.27)
    context.moveTo(0.052 + shift, -0.13)
    context.quadraticCurveTo(0.11 + shift, -0.17, 0.12 + shift, -0.23)
    context.moveTo(0.046 + shift, -0.19)
    context.quadraticCurveTo(-0.02 + shift, -0.17, -0.05 + shift, -0.2)
    context.stroke()
  }
  antler(-0.03, '#b7977e')
  antler(0.012, '#f3dcb6')
  ;[[-0.01, -0.27], [0.132, -0.23], [-0.04, -0.2]].forEach(([tipX, tipY], index) => {
    drawGlow(context, tipX, tipY, 0.075 + Math.sin(time * 1.8 + index) * 0.012, LIGHTS[index], (0.75 + glee * 0.25) * (1 - hush * 0.6))
    oval(context, tipX, tipY, 0.013, 0.013, '#fff8df')
  })
  ;[[0.05, dark, 0.35], [0.03, coat, 0.1]].forEach(([shift, tone, extra]) => {
    context.save()
    context.translate(Number(shift), -0.035)
    context.rotate(0.35 + Number(extra) - flick + hush * 0.5)
    oval(context, 0.055, 0, 0.066, 0.026, String(tone))
    oval(context, 0.055, 0.002, 0.04, 0.013, '#f3bfa8')
    context.restore()
  })
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(0.055, -0.03)
  context.bezierCurveTo(0.02, -0.085, -0.05, -0.07, -0.075, -0.03)
  context.bezierCurveTo(-0.11, -0.012, -0.165, 0.004, -0.165, 0.032)
  context.bezierCurveTo(-0.16, 0.062, -0.09, 0.06, -0.05, 0.062)
  context.bezierCurveTo(0.02, 0.07, 0.07, 0.03, 0.055, -0.03)
  context.fill()
  oval(context, -0.118, 0.04, 0.042, 0.018, '#fff1dc', -0.1)
  oval(context, -0.158, 0.018, 0.013, 0.011, '#33203c')
  const blink = wrap(time * 0.19 + 0.4) > 0.97 ? 0.15 : 1
  oval(context, -0.032, -0.02, 0.013, 0.016 * blink, '#25172f')
  if (blink === 1) oval(context, -0.036, -0.026, 0.0045, 0.0045, '#ffffff')
  context.restore()
  context.restore()
}

/** Raposa trotando; parada, ela senta o olhar e balança a cauda. */
function drawFox(context: Context, x: number, y: number, size: number, phase: number, pace: number, time: number, glee: number, hush: number) {
  const coat = '#f0803c'
  const dark = '#b9502c'
  const bob = Math.abs(Math.sin(phase)) * 0.022 * pace + glee * Math.abs(Math.sin(time * 6)) * 0.05
  const curious = 1 - pace
  context.save()
  context.translate(x, y)
  oval(context, 0, 0, size * 0.44, size * 0.035, 'rgba(24,14,48,0.36)')
  context.scale(size, size)
  context.translate(0, -bob)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  // Cauda em gomos, com atraso crescente até a ponta branca.
  let tailX = -0.29
  let tailY = -0.29
  const tail: Array<[number, number, number]> = []
  for (let ring = 0; ring < 11; ring += 1) {
    const angle = Math.PI - 0.15 + ring * 0.085 + Math.sin(time * (3 + pace * 2) - ring * 0.32) * (0.24 + curious * 0.14) + curious * 0.35
    tailX += Math.cos(angle) * 0.041
    tailY += Math.sin(angle) * 0.041
    tail.push([tailX, tailY, 0.036 + Math.sin(((ring + 1) / 12) * Math.PI) * 0.05])
  }
  tail.forEach(([ringX, ringY, radius], ring) => oval(context, ringX, ringY, radius, radius, ring > 7 ? '#fff3df' : coat))

  const leg = (hipX: number, offset: number, back: boolean, far: boolean) => {
    const swing = Math.sin(phase + offset) * 0.6 * pace
    const raise = Math.max(0, Math.cos(phase + offset)) * pace
    const kneeX = hipX + Math.sin(swing + (back ? -0.22 : 0.12)) * 0.13
    const kneeY = -0.22 + Math.cos(swing) * 0.11
    const pawX = kneeX + Math.sin(swing * 0.7 - raise * (back ? 0.9 : 1.1) + (back ? 0.26 : -0.08)) * 0.11
    const pawY = Math.min(-0.018 + bob, kneeY + Math.cos(swing * 0.7 - raise) * 0.105)
    context.strokeStyle = far ? dark : coat
    context.lineWidth = 0.062
    context.beginPath()
    context.moveTo(hipX, -0.24)
    context.lineTo(kneeX, kneeY)
    context.stroke()
    context.strokeStyle = far ? '#33203f' : '#46294d'
    context.lineWidth = 0.042
    context.beginPath()
    context.moveTo(kneeX, kneeY)
    context.lineTo(pawX, pawY)
    context.lineTo(pawX + 0.022, pawY)
    context.stroke()
  }
  leg(-0.2, Math.PI, true, true)
  leg(0.19, 0, false, true)
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(-0.31, -0.3)
  context.bezierCurveTo(-0.28, -0.42, -0.06, -0.38, 0.08, -0.4)
  context.bezierCurveTo(0.2, -0.43, 0.3, -0.4, 0.29, -0.28)
  context.bezierCurveTo(0.26, -0.17, 0.12, -0.19, 0, -0.2)
  context.bezierCurveTo(-0.12, -0.19, -0.3, -0.15, -0.31, -0.3)
  context.fill()
  context.fillStyle = '#fff3df'
  context.beginPath()
  context.moveTo(0.29, -0.4)
  context.bezierCurveTo(0.33, -0.28, 0.24, -0.17, 0.14, -0.19)
  context.bezierCurveTo(0.2, -0.26, 0.19, -0.34, 0.22, -0.4)
  context.fill()
  context.strokeStyle = 'rgba(255,220,170,0.6)'
  context.lineWidth = 0.009
  context.beginPath()
  context.moveTo(-0.29, -0.34)
  context.bezierCurveTo(-0.24, -0.41, -0.06, -0.38, 0.08, -0.4)
  context.stroke()
  leg(-0.23, 0, true, false)
  leg(0.16, Math.PI, false, false)

  context.save()
  context.translate(0.3, -0.45 - curious * 0.035)
  context.rotate(Math.sin(phase * 2) * 0.03 * pace - curious * (0.14 + Math.sin(time * 1.4) * 0.1) + hush * 0.25)
  ;[[0.02, dark], [-0.055, coat]].forEach(([earX, tone], index) => {
    context.save()
    context.translate(Number(earX), -0.065)
    context.rotate(-0.12 - hush * 0.7 + Math.sin(time * 2.1 + index) * 0.05)
    context.fillStyle = String(tone)
    context.beginPath()
    context.moveTo(-0.045, 0.02)
    context.quadraticCurveTo(-0.032, -0.08, 0, -0.135)
    context.quadraticCurveTo(0.035, -0.07, 0.05, 0.02)
    context.fill()
    context.fillStyle = '#46294d'
    context.beginPath()
    context.moveTo(-0.02, -0.07)
    context.lineTo(0, -0.135)
    context.lineTo(0.021, -0.07)
    context.fill()
    context.restore()
  })
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(-0.115, 0)
  context.bezierCurveTo(-0.11, -0.09, 0.02, -0.115, 0.07, -0.05)
  context.quadraticCurveTo(0.13, -0.01, 0.2, 0.012)
  context.quadraticCurveTo(0.2, 0.04, 0.16, 0.044)
  context.bezierCurveTo(0.08, 0.075, -0.1, 0.1, -0.115, 0)
  context.fill()
  context.fillStyle = '#fff3df'
  context.beginPath()
  context.moveTo(0.19, 0.022)
  context.quadraticCurveTo(0.08, 0, 0.02, 0.025)
  context.quadraticCurveTo(-0.05, 0.03, -0.1, 0.045)
  context.bezierCurveTo(-0.06, 0.1, 0.08, 0.07, 0.16, 0.044)
  context.fill()
  oval(context, 0.198, 0.014, 0.017, 0.014, '#2b1a35')
  const blink = wrap(time * 0.26) > 0.965 ? 0.15 : 1
  oval(context, 0.045, -0.025, 0.013, 0.019 * blink, '#2b1a35')
  if (blink === 1) oval(context, 0.049, -0.032, 0.005, 0.005, '#ffffff')
  context.restore()
  context.restore()
}

function fairyPlace(index: number, time: number, { width, height }: LivingSceneViewport) {
  const angle = time * (0.42 + index * 0.06) + index * 2.2
  return {
    x: width * (0.5 + Math.sin(angle) * 0.43 + Math.sin(angle * 2.7) * 0.04),
    y: height * (0.52 + Math.sin(angle * 1.9 + index) * 0.25 + Math.cos(angle * 3.3) * 0.05),
  }
}

/** Fadinha com rastro de pó de luz. */
function drawFairy(context: Context, viewport: LivingSceneViewport, index: number, color: string, time: number, scale: number, light: number, glee: number) {
  for (let step = 16; step > 0; step -= 1) {
    const place = fairyPlace(index, time - step * 0.055, viewport)
    const age = step / 16
    const fall = age * age * 26 * scale
    drawGlow(context, place.x, place.y + fall, (17 - age * 11) * (1 + glee * 0.5) * scale, color, (1 - age) * 0.8 * light)
  }
  const place = fairyPlace(index, time, viewport)
  const next = fairyPlace(index, time + 0.05, viewport)
  const facing = next.x >= place.x ? 1 : -1
  drawGlow(context, place.x, place.y, (58 + glee * 26) * scale, color, 0.8 * light)
  context.save()
  context.translate(place.x, place.y)
  context.scale(facing * scale * 1.15, scale * 1.15)
  context.rotate(clamp((next.y - place.y) / (4 * scale), -0.5, 0.5) + 0.3)
  const flap = Math.sin(time * 21 + index)
  ;[[-0.5, 21], [0.35, 15]].forEach(([angle, long]) => {
    context.save()
    context.translate(-2, -5)
    context.rotate(angle - flap * 0.28)
    oval(context, -long * 0.55, -long * 0.42, long * 0.72, long * 0.34, 'rgba(255,255,255,0.72)', 0.65)
    context.restore()
  })
  context.fillStyle = shade(color, -0.12)
  context.beginPath()
  context.moveTo(0, -8)
  context.lineTo(7, 9)
  context.quadraticCurveTo(0, 12, -7, 9)
  context.fill()
  context.strokeStyle = '#ffe3c8'
  context.lineWidth = 2.2
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-2, 10)
  context.lineTo(-5, 18)
  context.moveTo(2, 10)
  context.lineTo(-1, 19)
  context.moveTo(1, -5)
  context.lineTo(10, -9)
  context.stroke()
  oval(context, 0, -13, 5.8, 5.8, '#ffe3c8')
  oval(context, -1.4, -15.4, 5.8, 4.4, shade(color, -0.45), -0.3)
  oval(context, -5, -20, 2.8, 2.8, shade(color, -0.45))
  context.restore()
}
