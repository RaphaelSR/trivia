import { POSES, blendPose, createLayer, createSprite, drawFigure, drawGlow, fillGradient, shade, walkPose, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, drawRoundedRect, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const GOLD = '#ffc14d'
const CREAM = '#ffe9bd'
const INK = '#2a130b'
const MOVIE_LENGTH = 11
const FRAME = 84

/** Uma sessão de cinema: projetor, tela, cortinas, pipoca, claquete e plateia. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const hall = createLayer(paintHall)
    const valance = createLayer(paintValance)
    const fold = createSprite(40, 200, paintFold, 1)
    const reel = createSprite(150, 150, paintReel)
    const projector = createSprite(300, 330, paintProjector)
    const bucketBack = createSprite(200, 80, paintBucketBack)
    const bucket = createSprite(220, 230, paintBucket)
    const kernels = [0, 1, 2].map((kind) => createSprite(34, 34, (context) => paintKernel(context, kind)))
    const seat = createSprite(130, 110, paintSeat)
    const ribbon = createFilmRibbon()
    const popcorn = Array.from({ length: 30 }, (_, index) => ({
      phase: random(), speed: 0.42 + random() * 0.3, side: (random() - 0.5) * 2, high: 0.5 + random() * 0.7, kind: index % 3, spin: (random() - 0.5) * 7,
    }))
    const dust = Array.from({ length: 70 }, () => ({ along: random(), across: random(), depth: random(), phase: random() * TAU }))
    const audience = Array.from({ length: 30 }, (_, index) => ({
      phase: random() * TAU, hair: Math.floor(random() * 5), arms: random() < 0.6, tall: 0.9 + random() * 0.2, lean: index % 5 === 2 ? 1 : index % 5 === 3 ? -1 : 0,
    }))

    let time = 0
    let reelTurn = 0
    let joy = 0
    let jam = 0
    let clap = 4.2
    let snapped = false

    return {
      resize() {},
      update(delta) {
        time += delta
        joy *= Math.exp(-0.42 * delta)
        jam *= Math.exp(-0.75 * delta)
        reelTurn += delta * (1.5 + joy * 2.4) * (1 - Math.min(1, jam * 1.5) * 1.12)
        clap += delta * (1 + joy * 0.8)
        if (clap > 7) {
          clap -= joy > 0.3 ? 2.2 : 7
          snapped = false
        }
        if (clap > 5.9 && !snapped) {
          snapped = true
          if (joy < 0.2) emitAudioEvent?.({ cue: 'lamp-flicker', x: 0.7, intensity: 0.2 })
        }
      },
      react(moment) {
        if (moment === 'card-open') clap = 5.2
        if (moment === 'wrong') jam = 1
        if (moment === 'correct' || moment === 'game-end') {
          joy = moment === 'correct' ? 1 : 1.7
          clap = 5.3
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const stage = layout(viewport)
        const cheer = Math.min(1, joy)
        const lamp = (1 - Math.min(0.55, jam * 0.7)) * (0.95 + Math.sin(time * 6.1) * 0.02 + Math.sin(time * 2.3) * 0.03)

        hall.draw(context, viewport)
        drawMovie(context, stage, time, cheer, 1.12 - lamp)
        drawBulbs(context, stage, time, cheer, scale)

        // Cortinas: cada dobra respira num tempo próprio.
        const cloth = Math.max(stage.x - 12 * scale, width * 0.07)
        for (let side = 0; side < 2; side += 1) {
          const folds = Math.max(4, Math.round(cloth / (26 * scale)))
          for (let index = 0; index < folds; index += 1) {
            const u = index / folds
            const breathe = Math.sin(time * 0.8 + u * 4 + side) * 5 * scale * u + Math.sin(time * 0.37 + side * 2) * 6 * scale * u
            const x = u * cloth * 1.04 + breathe
            const wide = (cloth / folds) * 1.75
            fold(context, side ? width - x - wide * 0.3 : x + wide * 0.3, stage.floor / 2, stage.floor / 200, 0, 1, (wide / 40) / (stage.floor / 200) * (side ? -1 : 1))
          }
        }
        valance.draw(context, viewport, 0, Math.sin(time * 0.6) * 1.5)
        ribbon(context, width, time * (1 - Math.min(1, jam) * 0.8), 0.7 * scale, (u) => height * (0.155 + Math.sin(u * 7 - time * 0.24) * 0.045), 26, 0)

        drawClapper(context, width * (width > height ? 0.72 : 0.7), stage.floor + 24 * scale, 168 * scale, clap, time, cheer)
        drawUsher(context, width, stage.floor + 30 * scale, 150 * scale, time, cheer)

        const lensX = width * 0.13 + 128 * scale
        const lensY = height * 0.655 - 12 * scale
        drawBeam(context, lensX, lensY, stage, lamp, cheer)
        const visible = Math.round(dust.length * viewport.density)
        for (let index = 0; index < visible; index += 1) {
          const mote = dust[index]
          const along = wrap(mote.along + time * (0.008 + mote.depth * 0.014))
          const across = wrap(mote.across + Math.sin(time * 0.24 + mote.phase) * 0.06)
          const x = lerp(lensX, stage.x + stage.width * 0.86, along)
          const y = lerp(lensY, lerp(stage.y, stage.y + stage.height, across), along)
          drawGlow(context, x, y, (2.5 + mote.depth * 6) * scale, CREAM, Math.sin(along * Math.PI) * (0.4 + Math.sin(time * 0.9 + mote.phase) * 0.3) * lamp)
        }

        drawAudience(context, viewport, audience, seat, time, cheer, jam, scale)

        const baseX = width * 0.13
        const baseY = height * 0.655
        const shake = Math.sin(time * 23) * 0.5 * scale + jam * Math.sin(time * 17) * 2.5 * scale
        reel(context, baseX - 62 * scale, baseY - 118 * scale + shake, 0.98 * scale, reelTurn)
        reel(context, baseX + 58 * scale, baseY - 102 * scale + shake, 0.78 * scale, reelTurn * 1.3 + 1)
        projector(context, baseX, baseY + 90 * scale + shake, scale)
        drawGlow(context, lensX, lensY, (54 + cheer * 24) * scale, CREAM, 0.95 * lamp)

        const boxX = width * (width > height ? 0.885 : 0.83)
        const boxY = height - 84 * scale
        bucketBack(context, boxX, boxY - 104 * scale, scale)
        for (let layer = 0; layer < 2; layer += 1) {
          popcorn.forEach((piece) => {
            const progress = wrap(piece.phase + time * piece.speed * (1 + cheer * 0.35))
            const rising = progress < 0.5
            if (rising !== (layer === 0)) return
            const arc = 4 * progress * (1 - progress)
            const high = (80 + cheer * 330) * piece.high * scale
            const reach = (30 + cheer * 150) * piece.side * scale
            const landing = (1 - 2 * Math.abs(progress - 0.5)) < 0.12 ? (1 - 2 * Math.abs(progress - 0.5)) / 0.12 : 1
            kernels[piece.kind](context, boxX + piece.side * 40 * scale + reach * progress, boxY - 98 * scale - arc * high, scale * 0.95, time * piece.spin, landing)
          })
          if (layer === 0) {
            for (let index = 0; index < 15; index += 1) {
              const row = index % 3
              kernels[row](context, boxX + (-72 + index * 10.2) * scale, boxY - (100 + row * 11 - Math.sin(time * 5 + index * 2) * 2) * scale, scale * 1.05, index)
            }
          }
        }
        bucket(context, boxX, boxY, scale)
      },
    }
  },
}

function layout({ width, height }: LivingSceneViewport) {
  const wide = width > height
  const screenWidth = width * (wide ? 0.62 : 0.84)
  const screenHeight = Math.min(height * 0.53, screenWidth * 1.05)
  return {
    x: (width - screenWidth) / 2,
    y: height * (wide ? 0.13 : 0.17),
    width: screenWidth,
    height: screenHeight,
    floor: height * (wide ? 0.76 : 0.7),
  }
}
type Stage = ReturnType<typeof layout>

function paintHall(context: Context, viewport: LivingSceneViewport) {
  const { width, height } = viewport
  const stage = layout(viewport)
  const scale = viewportScale(viewport)
  fillGradient(context, 0, 0, width, height, [[0, '#24100b'], [0.6, '#4a1c10'], [1, '#170a07']])
  for (let x = 0; x < width; x += 34 * scale) {
    context.fillStyle = 'rgba(255,170,90,0.05)'
    context.fillRect(x, 0, 14 * scale, stage.floor)
  }
  drawGlow(context, stage.x + stage.width / 2, stage.y + stage.height / 2, stage.width * 0.95, '#ff9a3c', 0.36)
  // Moldura dourada da tela.
  const edge = 20 * scale
  fillGradient(context, stage.x - edge, stage.y - edge, stage.width + edge * 2, stage.height + edge * 2, [[0, '#8d3f1a'], [0.5, '#5a2411'], [1, '#7c3413']])
  context.strokeStyle = '#e09a45'
  context.lineWidth = 2 * scale
  context.strokeRect(stage.x - edge, stage.y - edge, stage.width + edge * 2, stage.height + edge * 2)
  // Palco de tábuas, com o brilho da tela.
  fillGradient(context, 0, stage.floor, width, height - stage.floor, [[0, '#b0602c'], [0.35, '#5f2c15'], [1, '#1d0c07']])
  context.strokeStyle = 'rgba(30,10,4,0.45)'
  context.lineWidth = 1.5
  context.beginPath()
  for (let plank = -14; plank <= 14; plank += 1) {
    context.moveTo(width / 2 + plank * width * 0.045, stage.floor)
    context.lineTo(width / 2 + plank * width * 0.075, height)
  }
  context.stroke()
  context.fillStyle = '#ffce7d'
  context.fillRect(0, stage.floor - 1.5 * scale, width, 2.5 * scale)
}

function paintFold(context: Context) {
  const gradient = context.createLinearGradient(-20, 0, 20, 0)
  gradient.addColorStop(0, 'rgba(74,8,14,0)')
  gradient.addColorStop(0.12, '#4d0810')
  gradient.addColorStop(0.48, '#b3202a')
  gradient.addColorStop(0.6, '#da3c38')
  gradient.addColorStop(0.78, '#8d1420')
  gradient.addColorStop(1, 'rgba(60,5,12,0)')
  context.fillStyle = gradient
  context.fillRect(-20, -100, 40, 200)
  fillGradient(context, -20, 88, 40, 12, [[0, 'rgba(255,190,90,0)'], [0.3, 'rgba(255,190,90,0.75)'], [1, 'rgba(170,90,30,0.75)']])
}

function paintValance(context: Context, viewport: LivingSceneViewport) {
  const { width } = viewport
  const scale = viewportScale(viewport)
  const count = Math.max(3, Math.round(width / (200 * scale)))
  const wide = width / count
  const drop = layout(viewport).y * 0.82
  for (let index = 0; index < count; index += 1) {
    const x = index * wide
    for (let row = 5; row >= 0; row -= 1) {
      const low = drop * (0.3 + row * 0.14)
      context.fillStyle = shade(row % 2 ? '#a81b27' : '#7a101b', row === 5 ? 0.08 : 0)
      context.beginPath()
      context.moveTo(x, -4)
      context.quadraticCurveTo(x + wide * 0.12, low * 1.25, x + wide / 2, low * 1.3)
      context.quadraticCurveTo(x + wide * 0.88, low * 1.25, x + wide, -4)
      context.fill()
      if (row === 5) {
        context.strokeStyle = '#e6a243'
        context.lineWidth = 4 * scale
        context.stroke()
      }
    }
  }
}

/** Lâmpadas em volta da tela: a luz corre devagar, sem piscar. */
function drawBulbs(context: Context, stage: Stage, time: number, cheer: number, scale: number) {
  const gap = 27 * scale
  const edge = 10 * scale
  const wide = stage.width + edge * 2
  const tall = stage.height + edge * 2
  const across = Math.round(wide / gap)
  const down = Math.round(tall / gap)
  const total = (across + down) * 2
  for (let index = 0; index < total; index += 1) {
    let x = stage.x - edge
    let y = stage.y - edge
    if (index < across) x += (index / across) * wide
    else if (index < across + down) { x += wide; y += ((index - across) / down) * tall }
    else if (index < across * 2 + down) { x += wide - ((index - across - down) / across) * wide; y += tall }
    else y += tall - ((index - across * 2 - down) / down) * tall
    const chase = 0.5 + 0.5 * Math.sin((index / 6) * TAU - time * (1.7 + cheer * 1.8))
    const light = 0.35 + chase * 0.65
    drawGlow(context, x, y, (11 + chase * 9 + cheer * 6) * scale, '#ffae42', light * 0.8)
    context.fillStyle = withAlpha('#fff1c9', light)
    context.beginPath()
    context.arc(x, y, 3.4 * scale, 0, TAU)
    context.fill()
  }
}

/* ── O filme ──────────────────────────────────────────────────────────────── */

const MOVIES = [playShip, playTrain, playRocket, playRomance]

function drawMovie(context: Context, stage: Stage, time: number, cheer: number, dark: number) {
  const clock = time + 2
  const local = clock % MOVIE_LENGTH
  const iris = smoothstep(Math.min(local, MOVIE_LENGTH - local) / 0.9)
  context.save()
  context.beginPath()
  context.rect(stage.x, stage.y, stage.width, stage.height)
  context.clip()
  context.fillStyle = '#1c0c07'
  context.fillRect(stage.x, stage.y, stage.width, stage.height)
  context.translate(stage.x + stage.width / 2, stage.y + stage.height / 2)
  const reach = Math.hypot(stage.width, stage.height) / 2
  context.save()
  context.beginPath()
  context.arc(0, 0, Math.max(0.01, reach * iris), 0, TAU)
  context.clip()
  // Os filmes são desenhados num quadro de 400 de altura, com o centro em (0, 0).
  const unit = stage.height / 400
  context.scale(unit, unit)
  MOVIES[Math.floor(clock / MOVIE_LENGTH) % MOVIES.length](context, stage.width / unit / 2, local, time)
  context.restore()
  if (cheer > 0.04) drawFinale(context, stage.height / 400, reach, time, smoothstep(cheer * 1.6))
  if (dark > 0.03) {
    context.fillStyle = `rgba(20,8,4,${clamp(dark)})`
    context.fillRect(-stage.width / 2, -stage.height / 2, stage.width, stage.height)
  }
  context.restore()
}

function drawFinale(context: Context, unit: number, reach: number, time: number, alpha: number) {
  context.save()
  context.globalAlpha = alpha
  context.fillStyle = '#ffb23e'
  context.fillRect(-reach, -reach, reach * 2, reach * 2)
  context.fillStyle = '#ffd778'
  context.beginPath()
  for (let ray = 0; ray < 14; ray += 1) {
    const angle = (ray / 14) * TAU + time * 0.16
    context.moveTo(0, 0)
    context.lineTo(Math.cos(angle) * reach * 1.3, Math.sin(angle) * reach * 1.3)
    context.lineTo(Math.cos(angle + 0.22) * reach * 1.3, Math.sin(angle + 0.22) * reach * 1.3)
  }
  context.fill()
  drawGlow(context, 0, 0, 210 * unit, '#fff4d0', 0.7)
  context.rotate(Math.sin(time * 2) * 0.1)
  const size = 108 * unit * alpha * (1 + Math.sin(time * 4) * 0.04)
  ;[[1.14, '#8f2d12'], [1, '#e2452e'], [0.62, '#ff7a4a']].forEach(([part, color]) => {
    context.fillStyle = String(color)
    context.beginPath()
    for (let corner = 0; corner < 10; corner += 1) {
      const angle = -Math.PI / 2 + (corner / 10) * TAU
      const radius = size * Number(part) * (corner % 2 ? 0.5 : 1)
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    }
    context.closePath()
    context.fill()
  })
  context.restore()
}

function movieSky(context: Context, half: number, top: string, middle: string, bottom: string) {
  fillGradient(context, -half, -200, half * 2, 400, [[0, top], [0.55, middle], [1, bottom]])
}

function disc(context: Context, x: number, y: number, radius: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
}

function shape(context: Context, color: string, points: ReadonlyArray<readonly [number, number]>) {
  context.fillStyle = color
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.closePath()
  context.fill()
}

function playShip(context: Context, half: number, local: number, time: number) {
  movieSky(context, half, '#e8893a', '#ffd080', '#fff0c0')
  disc(context, 60, -10, 92, '#fff6d8')
  const wave = (y: number, size: number, speed: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-half, 200)
    for (let x = -half; x <= half + 14; x += 14) context.lineTo(x, y + Math.sin(x * 0.022 + time * speed) * size + Math.sin(x * 0.05 - time * speed) * size * 0.3)
    context.lineTo(half, 200)
    context.fill()
  }
  wave(62, 7, 0.8, '#d98436')
  context.save()
  context.translate(lerp(-half * 0.6, half * 0.45, local / MOVIE_LENGTH), 74 + Math.sin(time * 1.2) * 7)
  context.rotate(Math.sin(time * 1.2 + 0.9) * 0.06)
  shape(context, INK, [[-104, -22], [-96, 26], [70, 30], [108, -14], [132, -30], [70, -12], [-70, -12], [-74, -30], [-104, -32]])
  ;[-54, 6, 58].forEach((x, mast) => {
    const tall = [120, 156, 122][mast]
    context.fillStyle = INK
    context.fillRect(x - 2, -tall - 12, 4, tall)
    for (let sail = 0; sail < 3; sail += 1) {
      const y = -tall + sail * tall * 0.29
      const wide = 24 + sail * 8
      context.fillStyle = sail % 2 ? '#6b3115' : '#83401c'
      context.beginPath()
      context.moveTo(x - wide, y)
      context.lineTo(x + wide, y)
      context.quadraticCurveTo(x + wide + 15, y + tall * 0.14, x + wide + 3, y + tall * 0.26)
      context.lineTo(x - wide + 3, y + tall * 0.26)
      context.quadraticCurveTo(x - wide + 13, y + tall * 0.14, x - wide, y)
      context.fill()
    }
    const wind = Math.sin(time * 5 + mast) * 3
    shape(context, '#c23a22', [[x, -tall - 14], [x + 24, -tall - 9 + wind], [x, -tall - 3]])
  })
  context.restore()
  wave(100, 11, -1.1, '#9e4d1f')
  wave(142, 14, 1.4, '#5f2a12')
  context.strokeStyle = INK
  context.lineWidth = 3
  context.beginPath()
  for (let gull = 0; gull < 4; gull += 1) {
    const x = wrap(gull * 90 + time * 16, half * 2 + 60) - half - 30
    const y = -130 + gull * 22 + Math.sin(time + gull) * 6
    const wing = Math.sin(time * 5 + gull * 2) * 6
    context.moveTo(x - 14, y - wing)
    context.quadraticCurveTo(x - 6, y - 6, x, y)
    context.quadraticCurveTo(x + 6, y - 6, x + 14, y - wing)
  }
  context.stroke()
}

function playTrain(context: Context, half: number, local: number, time: number) {
  movieSky(context, half, '#c9562a', '#f7a552', '#ffe0a0')
  disc(context, -110, 20, 70, '#fff0c4')
  const hills = (base: number, size: number, speed: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-half, 200)
    for (let x = -half; x <= half + 20; x += 20) context.lineTo(x, base - (Math.sin((x + time * speed) * 0.011) + Math.sin((x + time * speed) * 0.027) * 0.4) * size)
    context.lineTo(half, 200)
    context.fill()
  }
  hills(56, 34, 18, '#d07a3a')
  hills(88, 20, 46, '#96481f')
  const bounce = Math.sin(time * 9) * 1.3
  const front = lerp(-20, half * 0.5, smoothstep(local / MOVIE_LENGTH))
  for (let puff = 0; puff < 11; puff += 1) {
    const age = wrap(time * 0.42 + puff / 11)
    context.globalAlpha = (1 - age) * 0.85
    disc(context, front + 72 - age * 330, -44 - Math.sqrt(age) * 78 + Math.sin(puff * 3) * 8, 13 + age * 40, '#ffe9c4')
  }
  context.globalAlpha = 1
  context.save()
  context.translate(front, 116 + bounce)
  context.fillStyle = INK
  for (let car = 1; car < 5; car += 1) {
    const x = -84 - car * 134
    context.fillRect(x, -74, 124, 62)
    context.fillRect(x - 4, -80, 132, 8)
    context.fillRect(x + 122, -26, 14, 6)
    context.fillStyle = '#ffce6b'
    for (let glass = 0; glass < 5; glass += 1) context.fillRect(x + 9 + glass * 23, -60, 15, 20)
    context.fillStyle = INK
  }
  context.fillRect(-80, -98, 62, 84)
  context.fillRect(-88, -106, 78, 10)
  context.fillRect(-20, -68, 112, 48)
  shape(context, INK, [[62, -66], [58, -108], [88, -108], [82, -66]])
  shape(context, INK, [[84, -20], [116, 8], [70, 8]])
  disc(context, 8, -68, 14, INK)
  disc(context, 92, -44, 24, INK)
  context.fillStyle = '#ffce6b'
  context.fillRect(-68, -84, 32, 26)
  context.fillStyle = '#c23a22'
  context.fillRect(-20, -46, 112, 5)
  drawGlow(context, 114, -50, 80, CREAM, 0.9)
  disc(context, 114, -50, 9, CREAM)
  const turn = time * 6.2
  const wheel = (x: number, radius: number) => {
    disc(context, x, 10 - radius, radius, '#160906')
    context.strokeStyle = '#d98a45'
    context.lineWidth = 3
    context.beginPath()
    context.arc(x, 10 - radius, radius - 3, 0, TAU)
    for (let spoke = 0; spoke < 3; spoke += 1) {
      const angle = turn * (24 / radius) + (spoke / 3) * Math.PI
      context.moveTo(x - Math.cos(angle) * radius * 0.8, 10 - radius - Math.sin(angle) * radius * 0.8)
      context.lineTo(x + Math.cos(angle) * radius * 0.8, 10 - radius + Math.sin(angle) * radius * 0.8)
    }
    context.stroke()
  }
  for (let car = 1; car < 5; car += 1) [22, 102].forEach((x) => wheel(-84 - car * 134 + x, 13))
  ;[-56, -4, 48].forEach((x) => wheel(x, 24))
  wheel(88, 14)
  context.strokeStyle = '#ffc98a'
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(-56 + Math.cos(turn) * 12, -14 + Math.sin(turn) * 12)
  context.lineTo(48 + Math.cos(turn) * 12, -14 + Math.sin(turn) * 12)
  context.stroke()
  context.restore()
  context.fillStyle = '#3b190c'
  context.fillRect(-half, 126, half * 2, 80)
  context.fillStyle = '#c77a3f'
  context.fillRect(-half, 126, half * 2, 4)
  context.fillStyle = '#1e0c06'
  for (let pole = 0; pole < 4; pole += 1) {
    const x = half + 40 - wrap(time * 150 + pole * ((half * 2 + 80) / 4), half * 2 + 80)
    context.fillRect(x - 5, -120, 10, 330)
    context.fillRect(x - 34, -104, 68, 8)
  }
}

function playRocket(context: Context, half: number, local: number, time: number) {
  movieSky(context, half, '#2c1009', '#6e2a14', '#c25c26')
  for (let star = 0; star < 46; star += 1) {
    const x = wrap(star * 137.5 - time * (5 + (star % 4) * 5), half * 2) - half
    const y = ((star * 71) % 380) - 190
    context.fillStyle = `rgba(255,236,196,${0.45 + Math.sin(time * 1.4 + star) * 0.35})`
    context.fillRect(x, y, 2 + (star % 3), 2 + (star % 3))
  }
  const moonX = half * 0.42
  drawGlow(context, moonX, -20, 220, '#ffd58a', 0.5)
  disc(context, moonX, -20, 106, '#ffe2a4')
  ;[[-40, -34, 22], [26, 22, 30], [44, -48, 14], [-34, 40, 15], [-4, -76, 11], [-70, 6, 10]].forEach(([x, y, radius]) => disc(context, moonX + x, -20 + y, radius, '#e5b06a'))
  const progress = smoothstep(local / MOVIE_LENGTH)
  const angle = lerp(2.5, -1.2, progress)
  const x = moonX + Math.cos(angle) * lerp(half * 1.2, 160, Math.min(1, progress * 1.7))
  const y = -20 + Math.sin(angle) * 158
  context.save()
  context.translate(x, y)
  context.rotate(angle - Math.PI / 2 + 0.25)
  context.scale(1.25, 1.25)
  for (let flame = 0; flame < 3; flame += 1) {
    const size = 1 - flame * 0.27 + Math.sin(time * 15 + flame) * 0.08
    shape(context, ['#e2452e', '#ffab3b', '#fff1c0'][flame], [[-34, -13 * size], [-34 - 68 * size, 0], [-34, 13 * size]])
  }
  shape(context, '#b5331f', [[-34, -14], [-50, -32], [-10, -16]])
  shape(context, '#b5331f', [[-34, 14], [-50, 32], [-10, 16]])
  context.fillStyle = '#fff0d2'
  context.beginPath()
  context.moveTo(-36, -13)
  context.quadraticCurveTo(14, -28, 54, 0)
  context.quadraticCurveTo(14, 28, -36, 13)
  context.fill()
  shape(context, '#d9472e', [[30, -13], [54, 0], [30, 13]])
  disc(context, 8, 0, 9, INK)
  disc(context, 8, 0, 6, '#ffb84f')
  context.restore()
}

function playRomance(context: Context, half: number, _local: number, time: number) {
  movieSky(context, half, '#5b2414', '#b65a2b', '#e79a52')
  for (let house = -4; house <= 4; house += 1) {
    const x = house * 88
    const tall = 150 + ((house * 47 + 400) % 90)
    context.fillStyle = house % 2 ? '#4a1d10' : '#5d2614'
    context.fillRect(x - 42, 130 - tall, 84, tall)
    for (let glass = 0; glass < 8; glass += 1) {
      context.fillStyle = (glass * 5 + house * 3 + 40) % 7 < 3 ? '#ffc765' : '#371409'
      context.fillRect(x - 26 + (glass % 2) * 32, 146 - tall + Math.floor(glass / 2) * 36, 18, 22)
    }
  }
  fillGradient(context, -half, 128, half * 2, 72, [[0, '#a3552b'], [1, '#3a170c']])
  const beat = time * 1.5
  const step = Math.sin(beat)
  drawGlow(context, -118, -70, 230, '#ffd894', 0.75)
  context.fillStyle = INK
  context.fillRect(-121, -58, 6, 210)
  disc(context, -118, -70, 15, '#fff3cf')
  context.fillRect(-134, -90, 32, 6)
  context.save()
  context.translate(24 + step * 22, 160)
  const suit = { skin: '#5a2a18', hair: INK, shirt: INK, shorts: INK, socks: INK, shoes: INK, sleeve: 'long' } as const
  const lead: Pose = { lean: 0.04, hip: 0, armL: [2.3, 0.35], armR: [1.2, 0.6], legL: [0.2 + step * 0.35, -0.12], legR: [-0.2 + step * 0.25, -0.12] }
  const follow: Pose = { lean: -0.05, hip: 0, armL: [1.5, 0.4], armR: [1.2, 0.7], legL: [0.1 - step * 0.3, -0.12], legR: [-0.25 - step * 0.2, -0.12] }
  drawFigure(context, 28, 0, 172, follow, { ...suit, shirt: '#a02a1c', shorts: '#a02a1c' }, -1)
  shape(context, '#a02a1c', [[18, -90], [42, -90], [66 + step * 14, -34], [4 + step * 6, -34]])
  drawFigure(context, -24, 0, 184, lead, suit, 1)
  context.translate(14, -196)
  context.rotate(step * 0.1)
  context.strokeStyle = INK
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(0, -10)
  context.lineTo(0, 66)
  context.stroke()
  context.fillStyle = '#d9472e'
  context.beginPath()
  context.moveTo(-96, 14)
  context.quadraticCurveTo(-80, -58, 0, -62)
  context.quadraticCurveTo(80, -58, 96, 14)
  ;[64, 32, 0, -32, -64, -96].forEach((x) => context.quadraticCurveTo(x + 16, -4, x, 14))
  context.fill()
  context.restore()
  context.strokeStyle = 'rgba(255,232,190,0.5)'
  context.lineWidth = 2
  context.beginPath()
  for (let drop = 0; drop < 60; drop += 1) {
    const x = wrap(drop * 83.7, half * 2 + 60) - half - 30
    const y = wrap(drop * 57.3 + time * (270 + (drop % 5) * 30), 430) - 215
    if (Math.abs(x - 38 - step * 22) < 90 && y > -90) continue
    context.moveTo(x, y)
    context.lineTo(x - 4, y + 19)
  }
  context.stroke()
}

/* ── Objetos ──────────────────────────────────────────────────────────────── */

function drawBeam(context: Context, x: number, y: number, stage: Stage, lamp: number, cheer: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  const far = stage.x + stage.width
  const light = context.createLinearGradient(x, y, far, stage.y + stage.height / 2)
  light.addColorStop(0, withAlpha(CREAM, 0.5 * lamp))
  light.addColorStop(0.35, withAlpha(GOLD, (0.17 + cheer * 0.06) * lamp))
  light.addColorStop(1, withAlpha(GOLD, 0.03))
  context.fillStyle = light
  ;[0, 0.17, 0.34].forEach((inset) => {
    context.globalAlpha = inset ? 0.5 : 0.75
    context.beginPath()
    context.moveTo(x, y - 7)
    context.lineTo(far, stage.y + stage.height * inset)
    context.lineTo(far, stage.y + stage.height * (1 - inset))
    context.lineTo(x, y + 7)
    context.fill()
  })
  context.restore()
}

/** Tira de filme em fatias finas, para acompanhar qualquer curva sem quebrar. */
function createFilmRibbon() {
  const slices = 6
  const tiles = [0, 1, 2, 3].flatMap((kind) => Array.from({ length: slices }, (_, slice) => createSprite(FRAME / slices + 1.4, 74, (context) => {
    context.translate(FRAME / 2 - (slice + 0.5) * (FRAME / slices), 0)
    paintFilmTile(context, kind)
  })))
  return (context: Context, width: number, time: number, scale: number, path: (u: number) => number, speed: number, order: number) => {
    const step = (FRAME / slices) * scale
    const shift = time * speed * scale
    const first = Math.floor(shift / step)
    let x = -step - (shift - first * step)
    for (let index = first; x < width + step; index += 1) {
      const y = path(x / width)
      const slope = (path((x + step) / width) - y) / step
      const place = Math.max(0, wrap(index + order, tiles.length))
      tiles[Math.floor(place) % tiles.length](context, x, y, scale * Math.hypot(1, slope), Math.atan(slope))
      x += step
    }
  }
}

function paintFilmTile(context: Context, kind: number) {
  context.fillStyle = '#1a0d09'
  context.fillRect(-FRAME, -37, FRAME * 2, 74)
  context.fillStyle = '#f0b566'
  for (let hole = 0; hole < 6; hole += 1) {
    const x = -FRAME / 2 + 3.5 + hole * 14
    context.fillRect(x, -33, 7, 6)
    context.fillRect(x, 27, 7, 6)
  }
  context.beginPath()
  context.rect(-FRAME / 2 + 3, -23, FRAME - 6, 46)
  context.clip()
  fillGradient(context, -FRAME / 2, -23, FRAME, 46, [[0, ['#c9562a', '#8a2f1c', '#e8893a', '#5b2414'][kind]], [1, '#ffd58a']])
  if (kind === 0) {
    disc(context, 12, 2, 12, '#fff0c4')
    shape(context, INK, [[-42, 23], [-20, -4], [-4, 14], [10, 4], [42, 23]])
  } else if (kind === 1) {
    disc(context, 0, 0, 15, '#ffe2a4')
    shape(context, INK, [[-30, 12], [-8, 2], [-14, 12]])
  } else if (kind === 2) {
    shape(context, INK, [[-24, 8], [24, 8], [14, 18], [-14, 18]])
    shape(context, '#83401c', [[0, -18], [0, 6], [22, 6]])
  } else {
    disc(context, 0, -6, 7, INK)
    shape(context, INK, [[-14, 23], [-8, 2], [8, 2], [14, 23]])
  }
}

function paintReel(context: Context) {
  disc(context, 0, 0, 70, '#1c0d08')
  disc(context, 0, 0, 65, '#d8843a')
  disc(context, 0, 0, 57, '#a9572a')
  for (let hole = 0; hole < 5; hole += 1) {
    const angle = (hole / 5) * TAU
    disc(context, Math.cos(angle) * 35, Math.sin(angle) * 35, 17, '#2b120a')
  }
  disc(context, 0, 0, 13, '#ffc777')
  disc(context, 0, 0, 5, '#2b120a')
  context.strokeStyle = 'rgba(255,226,170,0.65)'
  context.lineWidth = 3
  context.beginPath()
  context.arc(0, 0, 61, -2.4, -1.1)
  context.stroke()
}

/** Corpo do projetor sobre o tripé; a lente fica em (128, -102). */
function paintProjector(context: Context) {
  context.strokeStyle = '#2a140c'
  context.lineWidth = 11
  context.lineCap = 'round'
  context.beginPath()
  ;[-58, 0, 58].forEach((x) => {
    context.moveTo(x * 0.3, -24)
    context.lineTo(x * 1.35, 160)
  })
  context.stroke()
  const body = context.createLinearGradient(0, -154, 0, -30)
  body.addColorStop(0, '#d9813a')
  body.addColorStop(0.45, '#8f431f')
  body.addColorStop(1, '#40190d')
  context.fillStyle = body
  drawRoundedRect(context, -84, -152, 158, 120, 16)
  context.fill()
  context.strokeStyle = '#ffc174'
  context.lineWidth = 2.5
  context.stroke()
  context.fillStyle = '#32140b'
  drawRoundedRect(context, 70, -128, 38, 52, 6)
  context.fill()
  context.fillStyle = '#e9a255'
  drawRoundedRect(context, 104, -122, 22, 40, 5)
  context.fill()
  disc(context, -34, -92, 30, '#32140b')
  disc(context, -34, -92, 22, '#ffb14a')
  disc(context, -34, -92, 14, '#ffe5ac')
  context.fillStyle = '#32140b'
  for (let vent = 0; vent < 4; vent += 1) context.fillRect(18, -130 + vent * 13, 38, 6)
  disc(context, 24, -56, 7, '#ffd27a')
  disc(context, 46, -56, 7, '#e2452e')
  context.fillStyle = '#32140b'
  context.fillRect(-54, -34, 108, 14)
}

function paintBucketBack(context: Context) {
  context.fillStyle = '#7b1a14'
  context.beginPath()
  context.ellipse(0, 0, 88, 18, 0, 0, TAU)
  context.fill()
}

function paintBucket(context: Context) {
  context.beginPath()
  context.moveTo(-88, -104)
  context.quadraticCurveTo(0, -78, 88, -104)
  context.lineTo(64, 108)
  context.lineTo(-64, 108)
  context.closePath()
  context.clip()
  for (let stripe = 0; stripe < 8; stripe += 1) {
    const at = (part: number, half: number) => (-1 + (part / 8) * 2) * half
    shape(context, stripe % 2 ? '#fff0d6' : '#d8352b', [[at(stripe, 90), -112], [at(stripe + 1, 90), -112], [at(stripe + 1, 64), 112], [at(stripe, 64), 112]])
  }
  const light = context.createLinearGradient(-90, 0, 90, 0)
  light.addColorStop(0, 'rgba(60,10,5,0.4)')
  light.addColorStop(0.35, 'rgba(255,240,200,0.12)')
  light.addColorStop(1, 'rgba(50,8,4,0.55)')
  context.fillStyle = light
  context.fillRect(-100, -115, 200, 230)
  disc(context, 0, 6, 40, '#ffc14d')
  disc(context, 0, 6, 34, '#8f1f18')
  context.fillStyle = '#ffe9bd'
  context.beginPath()
  for (let corner = 0; corner < 10; corner += 1) {
    const angle = -Math.PI / 2 + (corner / 10) * TAU
    context.lineTo(Math.cos(angle) * (corner % 2 ? 11 : 25), 6 + Math.sin(angle) * (corner % 2 ? 11 : 25))
  }
  context.fill()
}

function paintKernel(context: Context, kind: number) {
  const lobes = [[-6, -4, 8], [6, -5, 8], [0, 5, 9], [kind * 4 - 4, -9, 6]]
  lobes.forEach(([x, y, radius]) => disc(context, x + 0.8, y + 1.6, radius, '#d9943c'))
  lobes.forEach(([x, y, radius]) => disc(context, x, y, radius * 0.93, '#fff3cf'))
  disc(context, 1, 1, 3.4, '#f0b04c')
}

function paintSeat(context: Context) {
  const cloth = context.createLinearGradient(0, -52, 0, 40)
  cloth.addColorStop(0, '#c4342f')
  cloth.addColorStop(0.2, '#7d151b')
  cloth.addColorStop(1, '#2c070a')
  context.fillStyle = cloth
  drawRoundedRect(context, -54, -48, 108, 130, 24)
  context.fill()
  context.strokeStyle = 'rgba(255,176,96,0.6)'
  context.lineWidth = 2
  context.stroke()
}

type Spectator = { phase: number; hair: number; arms: boolean; tall: number; lean: number }

/** Duas fileiras de costas: respiram, cochicham, comem pipoca e vibram. */
function drawAudience(
  context: Context,
  { width, height }: LivingSceneViewport,
  people: Spectator[],
  seat: ReturnType<typeof createSprite>,
  time: number,
  cheer: number,
  jam: number,
  scale: number,
) {
  for (let row = 0; row < 2; row += 1) {
    const size = (row ? 1.02 : 0.8) * scale
    const gap = 118 * size
    const count = Math.ceil(width / gap) + 1
    const y = height - (row ? 26 : 88) * scale
    const left = width / 2 - ((count - 1) / 2) * gap + (row ? 0 : gap / 2)
    for (let index = 0; index < count; index += 1) {
      const person = people[(index + row * 13) % people.length]
      const x = left + index * gap
      const beat = Math.sin(time * 6.4 + person.phase)
      const jump = Math.max(0, beat) * 24 * cheer
      const slump = Math.min(1, jam * 1.4) * 10
      const chew = Math.sin(time * 0.7 + person.phase)
      context.save()
      context.translate(x + person.lean * (6 + Math.sin(time * 0.5 + person.phase) * 4) * size, y + (6 - jump + slump + Math.sin(time * 1.2 + person.phase)) * size)
      context.scale(size * person.tall, size * person.tall)
      const dark = row ? '#180906' : '#2a100a'
      const reach = person.arms ? smoothstep(cheer * 1.8) : 0
      const eating = !person.arms && chew > 0.55 ? smoothstep((chew - 0.55) * 4) : 0
      ;[['#ff9d4d', -2.6], [dark, 0]].forEach(([color, lift]) => {
        context.save()
        context.translate(0, Number(lift))
        context.fillStyle = String(color)
        context.strokeStyle = String(color)
        drawRoundedRect(context, -36, -48, 72, 100, 28)
        context.fill()
        context.lineCap = 'round'
        context.lineWidth = 13
        if (reach > 0.02) {
          context.beginPath()
          ;[-1, 1].forEach((side) => {
            context.moveTo(side * 29, -28)
            context.lineTo(side * lerp(36, 47, reach), lerp(-20, -62, reach))
            context.lineTo(side * (lerp(34, 40, reach) + beat * 4 * reach), lerp(-14, -112, reach))
          })
          context.stroke()
        }
        if (eating > 0) {
          context.beginPath()
          context.moveTo(30, -20)
          context.lineTo(42, -34)
          context.lineTo(lerp(40, 20, eating), lerp(-20, -62, eating))
          context.stroke()
        }
        context.translate(0, -70)
        context.rotate(person.lean * 0.14 + Math.sin(time * 0.6 + person.phase) * 0.06)
        context.beginPath()
        context.ellipse(0, 0, 21, 25, 0, 0, TAU)
        if (person.hair === 1) context.ellipse(0, -25, 11, 10, 0, 0, TAU)
        if (person.hair === 2) context.ellipse(0, 10, 25, 30, 0, 0, TAU)
        if (person.hair === 3) context.ellipse(0, -5, 30, 28, 0, 0, TAU)
        if (person.hair === 4) context.rect(-22, -14, 44, 4)
        context.fill()
        context.restore()
      })
      context.restore()
      seat(context, x, y + 34 * size, size)
    }
  }
}

/** Assistente que ergue a claquete, abre a haste com calma e bate. */
function drawClapper(context: Context, x: number, y: number, size: number, clap: number, time: number, cheer: number) {
  const raise = smoothstep((clap - 4.4) / 0.7) * (1 - smoothstep((clap - 6.3) / 0.6))
  const open = clap < 5.9 ? smoothstep((clap - 4.8) / 0.7) : 1 - smoothstep((clap - 5.9) / 0.07)
  const kick = clap > 5.95 && clap < 6.4 ? Math.sin((clap - 5.95) * 28) * Math.exp(-(clap - 5.95) * 9) : 0
  const pose: Pose = {
    lean: -0.04 * raise,
    hip: -cheer * Math.max(0, Math.sin(time * 6)) * 0.07,
    armL: [lerp(0.9, 2.45, raise), lerp(1.15, 0.4, raise)],
    armR: [lerp(-0.9, -2.45, raise), lerp(-1.15, -0.4, raise)],
    legL: [0.12, -0.03],
    legR: [-0.12, 0.03],
  }
  drawFigure(context, x, y, size, pose, { skin: '#c98f62', hair: '#27110a', shirt: '#f2b14b', shorts: '#3a2320', socks: '#3a2320', shoes: '#180b07', sleeve: 'short' })
  context.save()
  context.translate(x, y - size * lerp(0.5, 1.16, raise) + kick * 3)
  context.rotate(Math.sin(time * 0.9) * 0.03 + kick * 0.05)
  const wide = size * 0.52
  const tall = size * 0.32
  context.fillStyle = '#23110b'
  drawRoundedRect(context, -wide / 2, -tall / 2, wide, tall, 5)
  context.fill()
  context.strokeStyle = '#ffcf87'
  context.lineWidth = Math.max(1, size * 0.011)
  context.stroke()
  context.beginPath()
  context.moveTo(-wide * 0.44, 0)
  context.lineTo(wide * 0.44, 0)
  context.moveTo(-wide * 0.12, 0)
  context.lineTo(-wide * 0.12, tall * 0.42)
  context.moveTo(wide * 0.16, 0)
  context.lineTo(wide * 0.16, tall * 0.42)
  context.stroke()
  const stick = (angle: number) => {
    context.save()
    context.translate(-wide / 2, -tall / 2)
    context.rotate(angle)
    context.beginPath()
    context.rect(0, -tall * 0.21, wide, tall * 0.2)
    context.fillStyle = '#23110b'
    context.fill()
    context.clip()
    for (let stripe = 0; stripe < 5; stripe += 1) {
      const left = stripe * wide * 0.23
      shape(context, '#fff0d6', [[left, 0], [left + wide * 0.1, 0], [left + wide * 0.17, -tall * 0.22], [left + wide * 0.07, -tall * 0.22]])
    }
    context.restore()
  }
  stick(0)
  context.translate(0, -tall * 0.21)
  stick(-0.62 * open)
  context.restore()
}

/** O lanterninha atravessa o palco apontando a luz. */
function drawUsher(context: Context, width: number, floor: number, size: number, time: number, cheer: number) {
  const trip = wrap(time / 34 + 0.12) * 2
  const right = trip < 1
  const progress = right ? trip : 2 - trip
  const x = lerp(-0.12, 0.64, progress) * width
  const facing = right ? 1 : -1
  const pose = blendPose({ ...walkPose(time * 4.4), armL: [1.25 + Math.sin(time * 1.1) * 0.16, 0.12] }, POSES.cheer, cheer * 1.2)
  drawFigure(context, x, floor, size, pose, { skin: '#8a5836', hair: '#a5201f', shirt: '#a5201f', shorts: '#26120f', socks: '#26120f', shoes: '#120806', sleeve: 'long' }, facing)
  const hand = 1 - smoothstep(cheer * 1.4)
  if (hand < 0.05) return
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.globalAlpha = hand
  context.translate(x + facing * size * 0.29, floor - size * 0.67)
  context.scale(facing, 1)
  context.rotate(0.24 - Math.sin(time * 1.1) * 0.16)
  const light = context.createLinearGradient(0, 0, size * 1.35, 0)
  light.addColorStop(0, withAlpha(CREAM, 0.6))
  light.addColorStop(1, withAlpha(CREAM, 0))
  shapeWith(context, light, [[0, -3], [size * 1.35, -size * 0.24], [size * 1.35, size * 0.24], [0, 3]])
  context.restore()
}

function shapeWith(context: Context, fill: CanvasGradient, points: ReadonlyArray<readonly [number, number]>) {
  context.fillStyle = fill
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.fill()
}
