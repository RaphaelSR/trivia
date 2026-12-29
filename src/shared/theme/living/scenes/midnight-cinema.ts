import { POSES, blendPose, createSprite, drawFigure, drawGlow, mapArt, runPose, walkPose, withAlpha, type FigureStyle, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>

const PAPER = '#e2d6b8'
const INK = '#17120e'
const MIST = '#a89c82'
const GOLD = '#ffc46b'
/** A tela pintada, em pixels da pintura. O filme é desenhado em 500 × 285. */
const FILM = { x: 586, y: 310, width: 500, height: 285 }
const REEL_SECONDS = 9.5
const SHADOW: FigureStyle = { skin: INK, hair: INK, shirt: INK, shorts: INK, shoes: INK, sleeve: 'long' }

/** Luminárias da pintura: x, y e raio em pixels da pintura. */
const LAMPS = [[357, 372, 150], [357, 290, 95], [1312, 372, 150], [1312, 290, 95], [514, 40, 90], [1160, 40, 90], [128, 316, 80], [1556, 316, 80], [354, 612, 60], [1316, 612, 60], [34, 540, 46], [1577, 540, 46]] as const

/** Palácio do cinema: filme mudo na tela, facho com poeira, plateia que reage e lanterninha. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const audience = Array.from({ length: 11 }, (_, index) => ({
      x: [0.03, 0.15, 0.27, 0.385, 0.62, 0.74, 0.86, 0.975, 0.09, 0.32, 0.8][index],
      back: index > 7,
      hat: index % 4,
      phase: random() * TAU,
      size: 0.92 + random() * 0.2,
      popcorn: index === 2 || index === 5,
      flip: index % 2 ? 1 : -1,
    }))
    const motes = Array.from({ length: 70 }, () => ({ across: random() * 2 - 1, along: random(), speed: 0.02 + random() * 0.05, phase: random() * TAU, size: 1 + random() * 2.4 }))
    const drops = Array.from({ length: 90 }, () => ({ x: random(), y: random(), speed: 0.7 + random() * 0.6, long: 0.03 + random() * 0.05 }))
    const walkers = Array.from({ length: 6 }, (_, index) => ({ right: index % 2 === 1, at: random(), speed: (0.035 + random() * 0.03) * (index % 3 ? 1 : -1), phase: random() * TAU, size: 0.85 + random() * 0.3 }))
    const kernels: Array<{ x: number; y: number; vx: number; vy: number; spin: number; age: number; size: number }> = []
    const corn = createSprite(30, 30, paintPopcorn)

    let time = 2
    let energy = 0
    let applause = 0
    let sinceCorrect = 99
    let sinceWrong = 99
    let bursts = 0
    let nextBurst = 0

    const pop = (count: number, power: number) => {
      for (let index = 0; index < count && kernels.length < 240; index += 1) {
        const seat = audience[Math.floor(random() * 8)]
        kernels.push({ x: seat.x + (random() - 0.5) * 0.05, y: 0.84, vx: (random() - 0.5) * 0.26, vy: -(0.55 + random() * 0.6) * power, spin: random() * TAU, age: 0, size: 0.6 + random() * 0.7 })
      }
    }

    return {
      resize() {},
      update(delta) {
        time += delta
        sinceCorrect += delta
        sinceWrong += delta
        energy *= Math.exp(-0.32 * delta)
        applause += (energy - applause) * (1 - Math.exp(-7 * delta))
        nextBurst -= delta
        if (bursts > 0 && nextBurst <= 0) {
          bursts -= 1
          nextBurst = 0.42
          pop(34, 1)
        }
        motes.forEach((mote) => {
          mote.along = wrap(mote.along + mote.speed * delta)
          mote.across += Math.sin(time * 0.5 + mote.phase) * 0.05 * delta
        })
        drops.forEach((drop) => {
          drop.y = wrap(drop.y + drop.speed * delta)
        })
        walkers.forEach((walker) => {
          walker.at = wrap(walker.at + walker.speed * delta)
        })
        for (let index = kernels.length - 1; index >= 0; index -= 1) {
          const kernel = kernels[index]
          kernel.age += delta
          kernel.vy += 0.85 * delta
          kernel.x += kernel.vx * delta
          kernel.y += kernel.vy * delta
          kernel.spin += kernel.vx * 30 * delta
          if (kernel.y > 1.1) kernels.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') pop(10, 0.7)
        if (moment === 'wrong') {
          sinceWrong = 0
          emitAudioEvent?.({ cue: 'lamp-flicker', x: 0.5, intensity: 0.4 })
        }
        if (moment === 'correct' || moment === 'game-end') {
          sinceCorrect = 0
          energy = 1
          bursts = moment === 'game-end' ? 9 : 4
          nextBurst = 0
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport)
        const reel = (time / REEL_SECONDS) % REELS.length
        const chapter = Math.floor(reel)
        const progress = reel - chapter
        const jam = smoothstep(sinceWrong / 0.25) * (1 - smoothstep((sinceWrong - 1.7) / 0.6))

        drawWindows(context, art, drops, walkers, time)
        drawFilm(context, art, chapter, progress, time, jam, sinceWrong)
        drawCurtains(context, art, time, applause)
        drawBulbs(context, art, time, applause)
        LAMPS.forEach(([x, y, radius], index) => {
          const breath = 0.42 + Math.sin(time * (0.8 + (index % 5) * 0.17) + index * 2) * 0.1 + Math.sin(time * 6 + index * 5) * 0.025
          drawGlow(context, art.x(x / 1672), art.y(y / 941), radius * art.scale * (1.15 + applause * 0.3), '#ff9a3d', breath + applause * 0.25)
        })
        drawBeam(context, art, motes, time, jam)
        drawUsher(context, viewport, time, scale)

        const mood = audienceMood(chapter, progress, jam)
        audience.forEach((person) => {
          if (person.back) drawSpectator(context, viewport, person, mood, applause, sinceCorrect, time, scale)
        })
        audience.forEach((person) => {
          if (!person.back) drawSpectator(context, viewport, person, mood, applause, sinceCorrect, time, scale)
        })
        kernels.forEach((kernel) => corn(context, kernel.x * width, kernel.y * height, kernel.size * scale * 0.95, kernel.spin, clamp(kernel.age * 8)))
      },
    }
  },
}

/* ── O filme ──────────────────────────────────────────────────────────────── */

type Reel = (context: Context, progress: number, time: number) => void

const REELS: readonly Reel[] = [playChase, playTrain, playKiss, playMonster]

function drawFilm(context: Context, art: Art, chapter: number, progress: number, time: number, jam: number, sinceWrong: number) {
  context.save()
  context.translate(art.x(FILM.x / 1672), art.y(FILM.y / 941))
  context.scale(art.scale, art.scale)
  context.beginPath()
  context.moveTo(52, 0)
  context.lineTo(FILM.width - 60, 0)
  context.quadraticCurveTo(FILM.width - 48, 110, FILM.width - 8, 176)
  context.lineTo(FILM.width - 8, FILM.height - 14)
  context.lineTo(6, FILM.height - 14)
  context.lineTo(6, 176)
  context.quadraticCurveTo(44, 110, 52, 0)
  context.clip()
  context.fillStyle = INK
  context.fillRect(0, 0, FILM.width, FILM.height)

  // Quando o projetor engasga, o quadro escorrega e a película queima.
  const slip = jam > 0 ? wrap(Math.sin(sinceWrong * 5) * 30 * jam, FILM.height + 12) : 0
  const seconds = progress * REEL_SECONDS
  const iris = smoothstep(seconds / 0.9) * (1 - smoothstep((seconds - REEL_SECONDS + 0.9) / 0.9))
  ;[0, -FILM.height - 12].forEach((offset) => {
    if (offset + slip <= -FILM.height) return
    context.save()
    context.translate(0, slip + offset + Math.sin(time * 7) * 0.5)
    context.beginPath()
    context.rect(0, 0, FILM.width, FILM.height)
    context.clip()
    context.beginPath()
    context.arc(250, 150, Math.max(0.1, iris * 330), 0, TAU)
    context.clip()
    REELS[chapter](context, progress, time)
    context.restore()
  })

  context.strokeStyle = 'rgba(40,30,20,0.28)'
  context.lineWidth = 1
  context.beginPath()
  for (let index = 0; index < 4; index += 1) {
    const x = wrap(index * 137 + Math.floor(time * 2.4 + index * 0.4) * 83, FILM.width)
    context.moveTo(x, 0)
    context.lineTo(x + 3, FILM.height)
  }
  context.stroke()
  if (jam > 0) {
    const burn = smoothstep((sinceWrong - 0.3) / 1.2) * 150 * jam
    context.fillStyle = '#5a2c10'
    context.beginPath()
    for (let index = 0; index <= 60; index += 1) {
      const angle = (index / 60) * TAU
      const radius = burn * (1.12 + (Math.sin(angle * 5 + sinceWrong) + Math.sin(angle * 9 - 1)) * 0.045)
      context.lineTo(250 + Math.cos(angle) * radius, 140 + Math.sin(angle) * radius * 0.8)
    }
    context.fill()
    context.fillStyle = '#fff3d0'
    context.beginPath()
    for (let index = 0; index <= 60; index += 1) {
      const angle = (index / 60) * TAU
      const radius = burn * (0.9 + (Math.sin(angle * 5 + sinceWrong) + Math.sin(angle * 9 - 1)) * 0.055)
      context.lineTo(250 + Math.cos(angle) * radius, 140 + Math.sin(angle) * radius * 0.8)
    }
    context.fill()
  }
  const vignette = context.createRadialGradient(250, 145, 110, 250, 145, 320)
  vignette.addColorStop(0, `rgba(30,18,8,${0.05 + Math.sin(time * 4) * 0.025})`)
  vignette.addColorStop(1, 'rgba(24,14,6,0.72)')
  context.fillStyle = vignette
  context.fillRect(0, 0, FILM.width, FILM.height)
  context.restore()
}

function paper(context: Context, ground: number, groundColor = '#7d725c') {
  context.fillStyle = PAPER
  context.fillRect(0, 0, FILM.width, FILM.height)
  context.fillStyle = groundColor
  context.fillRect(0, ground, FILM.width, FILM.height - ground)
}

/** O ladrão de saco nas costas, o guarda atrás e o cachorro atrás dos dois. */
function playChase(context: Context, progress: number, time: number) {
  paper(context, 226)
  const scroll = time * 150
  context.fillStyle = '#c9bc9d'
  for (let index = -1; index < 6; index += 1) {
    const x = index * 120 - (scroll * 0.35) % 120
    const tall = 90 + (wrap(index + Math.floor((scroll * 0.35) / 120), 4) * 37) % 60
    context.fillRect(x, 226 - tall, 92, tall)
    context.beginPath()
    context.moveTo(x - 6, 226 - tall)
    context.lineTo(x + 46, 194 - tall)
    context.lineTo(x + 98, 226 - tall)
    context.fill()
  }
  context.fillStyle = MIST
  for (let index = -1; index < 4; index += 1) {
    const x = index * 190 - (scroll * 0.8) % 190
    context.fillRect(x, 92, 6, 136)
    context.beginPath()
    context.moveTo(x - 11, 70)
    context.lineTo(x + 17, 70)
    context.lineTo(x + 11, 98)
    context.lineTo(x - 5, 98)
    context.fill()
  }
  const lead = 330 + Math.sin(progress * 9) * 46
  const stride = time * 13
  drawFigure(context, lead, 246, 138, runPose(stride), SHADOW)
  const hip = Math.abs(Math.sin(stride)) * 7
  bowler(context, lead + 11, 246 - 127 - hip, 14)
  context.fillStyle = INK
  context.beginPath()
  context.ellipse(lead - 36, 158 - hip, 27, 34, 0.5 + Math.sin(stride) * 0.12, 0, TAU)
  context.fill()
  context.strokeStyle = PAPER
  context.lineWidth = 2
  context.beginPath()
  context.arc(lead - 38, 160 - hip, 10, 0, TAU)
  context.stroke()

  const chaser = 178 + Math.sin(progress * 9 - 0.9) * 40
  const wave: Pose = { ...runPose(stride * 0.94 + 1), armL: [2.3 + Math.sin(time * 10) * 0.4, 0.5] }
  drawFigure(context, chaser, 248, 146, wave, SHADOW)
  const lift = Math.abs(Math.sin(stride * 0.94 + 1)) * 8
  context.beginPath()
  context.ellipse(chaser + 12, 248 - 134 - lift, 15, 21, 0.1, Math.PI, TAU)
  context.fillRect(chaser - 6, 248 - 136 - lift, 38, 4)
  context.fill()

  const dog = 70 + Math.sin(progress * 9 - 1.7) * 30
  const gallop = Math.sin(time * 15)
  context.save()
  context.translate(dog, 224 - Math.abs(gallop) * 9)
  context.rotate(gallop * 0.12)
  context.beginPath()
  context.ellipse(0, 0, 30, 11, 0, 0, TAU)
  context.ellipse(35, -13, 13, 9, 0.2, 0, TAU)
  context.fill()
  context.strokeStyle = INK
  context.lineWidth = 6
  context.lineCap = 'round'
  context.beginPath()
  ;[[-22, -1], [-16, -0.6], [18, 1], [24, 0.6]].forEach(([x, side]) => {
    context.moveTo(x, 4)
    context.lineTo(x + gallop * 15 * side, 25)
  })
  context.moveTo(-28, -4)
  context.quadraticCurveTo(-42, -12, -44, -24 + gallop * 6)
  context.stroke()
  context.restore()
}

/** A locomotiva vem do fundo até tomar a tela. */
function playTrain(context: Context, progress: number, time: number) {
  paper(context, 150, '#8f8468')
  context.fillStyle = '#c3b696'
  context.beginPath()
  context.moveTo(0, 150)
  context.quadraticCurveTo(90, 74, 190, 136)
  context.quadraticCurveTo(350, 60, 500, 132)
  context.lineTo(500, 150)
  context.fill()
  context.strokeStyle = INK
  context.lineWidth = 3
  context.beginPath()
  ;[-150, 170].forEach((x) => {
    context.moveTo(300, 150)
    context.lineTo(230 + x, 290)
  })
  for (let index = 0; index < 8; index += 1) {
    const depth = (index / 8) ** 1.7
    context.moveTo(lerp(296, 50, depth), 152 + depth * 134)
    context.lineTo(lerp(304, 430, depth), 152 + depth * 134)
  }
  context.stroke()
  const near = smoothstep(progress * 1.12) ** 2.3
  const size = lerp(0.1, 1.45, near)
  const x = lerp(300, 240, near)
  const y = lerp(152, 292, near) + Math.sin(time * 11) * near * 2
  for (let index = 7; index >= 0; index -= 1) {
    const age = wrap(time * 0.55 + index / 8)
    context.fillStyle = index % 2 ? '#8b8069' : '#6e6451'
    context.beginPath()
    context.arc(x + (age * 150 + Math.sin(index * 5) * 14) * size, y - (225 + age * 130) * size, (16 + age * 62) * size, 0, TAU)
    context.fill()
  }
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.fillStyle = INK
  context.fillRect(-24, -238, 48, 60)
  context.fillRect(-33, -246, 66, 14)
  context.beginPath()
  context.arc(0, -112, 82, 0, TAU)
  context.fill()
  context.fillRect(-98, -52, 196, 28)
  context.beginPath()
  context.moveTo(-80, -26)
  context.lineTo(80, -26)
  context.lineTo(104, 0)
  context.lineTo(-104, 0)
  context.fill()
  context.strokeStyle = MIST
  context.lineWidth = 4
  context.beginPath()
  context.arc(0, -112, 68, 0, TAU)
  context.moveTo(14, -112)
  context.arc(0, -112, 14, 0, TAU)
  for (let bar = -3; bar <= 3; bar += 1) {
    context.moveTo(bar * 16, -24)
    context.lineTo(bar * 28, -2)
  }
  context.stroke()
  context.fillStyle = '#fffbe9'
  ;[-68, 0, 68].forEach((lamp) => {
    context.beginPath()
    context.arc(lamp, lamp ? -56 : -178, lamp ? 12 : 17, 0, TAU)
    context.fill()
  })
  context.restore()
  drawGlow(context, x, y - 178 * size, 90 * size + 8, '#fff2c8', 0.75)
}

/** Encontro ao luar: ele oferece a flor, os dois se inclinam e sobem corações. */
function playKiss(context: Context, progress: number, time: number) {
  paper(context, 236, '#857a62')
  context.fillStyle = '#f8efd6'
  context.beginPath()
  context.arc(262, 104, 82, 0, TAU)
  context.fill()
  context.strokeStyle = MIST
  context.lineWidth = 7
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(92, 240)
  context.quadraticCurveTo(84, 40, 250, 26)
  context.quadraticCurveTo(416, 40, 408, 240)
  context.stroke()
  context.fillStyle = '#8f8369'
  for (let index = 0; index < 26; index += 1) {
    const angle = Math.PI + (index / 25) * Math.PI
    context.beginPath()
    context.arc(250 + Math.cos(angle) * 160, 178 + Math.sin(angle) * 150, 9 + (index % 3) * 4 + Math.sin(time * 1.4 + index) * 1.2, 0, TAU)
    context.fill()
  }
  const meet = smoothstep(progress / 0.38)
  const kiss = smoothstep((progress - 0.45) / 0.14)
  const walking = meet < 0.98 ? 1 : 0
  const his = blendPose(walkPose(time * 6 * walking), { ...POSES.stand, lean: 0.12, armL: [1.15, 0.35], armR: [0.9, 0.5] }, meet)
  const hers = blendPose(walkPose(time * 5 * walking + 1), { ...POSES.stand, lean: 0.1, armL: [1.3, 0.5], armR: [0.4, 0.3], legR: [-0.35, -0.9 * kiss] }, meet)
  his.lean += kiss * 0.12
  hers.lean += kiss * 0.1
  const him = lerp(120, 222, meet) + kiss * 5
  const her = lerp(390, 284, meet) - kiss * 5
  drawFigure(context, him, 252, 158, his, SHADOW)
  drawFigure(context, her, 252, 148, hers, SHADOW, -1)
  context.fillStyle = INK
  context.beginPath()
  context.moveTo(her - 9, 172)
  context.quadraticCurveTo(her - 26, 212, her - 34 + Math.sin(time * 2) * 3, 242)
  context.lineTo(her + 40 + Math.sin(time * 2) * 5, 242)
  context.quadraticCurveTo(her + 20, 205, her + 10, 172)
  context.fill()
  bowler(context, him + Math.sin(his.lean) * 66, 112, 15)
  const hatX = her - Math.sin(hers.lean) * 60
  context.beginPath()
  context.ellipse(hatX, 121, 27, 5, 0.14, 0, TAU)
  context.ellipse(hatX + 2, 115, 14, 11, 0.14, 0, TAU)
  context.fill()
  for (let index = 0; index < 5; index += 1) {
    const age = clamp((progress - 0.54 - index * 0.055) / 0.34)
    if (age <= 0 || age >= 1) continue
    heart(context, 254 + Math.sin(age * 6 + index * 2) * 26 + (index - 2) * 18 * age, 98 - age * 92, (8 + (index % 3) * 4) * Math.sin(age * Math.PI) ** 0.4, '#8c2f2c')
  }
}

/** A sombra da mão cresce na parede; o dorminhoco acorda e é ela quem foge. */
function playMonster(context: Context, progress: number, time: number) {
  paper(context, 240, '#6f6450')
  context.fillStyle = '#c8bb9c'
  for (let x = 14; x < 500; x += 44) context.fillRect(x, 0, 15, 240)
  context.fillStyle = '#f8efd6'
  context.fillRect(214, 34, 74, 92)
  context.strokeStyle = INK
  context.lineWidth = 5
  context.strokeRect(214, 34, 74, 92)
  context.beginPath()
  context.moveTo(251, 34)
  context.lineTo(251, 126)
  context.moveTo(214, 80)
  context.lineTo(288, 80)
  context.stroke()
  const creep = smoothstep(progress / 0.6)
  const scare = smoothstep((progress - 0.66) / 0.05)
  const flee = smoothstep((progress - 0.72) / 0.16)
  const reach = creep - flee * 1.25
  context.save()
  context.translate(lerp(-150, 190, reach), lerp(40, 112, reach) + Math.sin(time * 2) * 4)
  context.rotate(0.12 + Math.sin(time * 1.3) * 0.05)
  context.strokeStyle = 'rgba(23,18,14,0.88)'
  context.fillStyle = 'rgba(23,18,14,1)'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = 46
  context.beginPath()
  context.moveTo(-240, -50)
  context.lineTo(-26, 0)
  context.stroke()
  for (let finger = 0; finger < 5; finger += 1) {
    const spread = (finger - 2) * 0.36
    const curl = 0.5 + Math.sin(time * 3 - finger * 0.7) * 0.28 + scare * -0.4
    const long = [52, 68, 74, 66, 48][finger]
    const middleX = Math.cos(spread) * long
    const middleY = Math.sin(spread) * long
    const tipX = middleX + Math.cos(spread + curl) * long * 0.85
    const tipY = middleY + Math.sin(spread + curl) * long * 0.85
    context.lineWidth = 19
    context.beginPath()
    context.moveTo(0, finger * 7 - 14)
    context.lineTo(middleX, middleY)
    context.stroke()
    context.beginPath()
    context.moveTo(middleX - Math.sin(spread) * 9, middleY + Math.cos(spread) * 9)
    context.lineTo(tipX + Math.cos(spread + curl) * 20, tipY + Math.sin(spread + curl) * 20)
    context.lineTo(middleX + Math.sin(spread) * 9, middleY - Math.cos(spread) * 9)
    context.fill()
  }
  context.restore()
  const breathe = Math.sin(time * 2.2) * 3 * (1 - scare)
  context.fillStyle = INK
  context.fillRect(454, 128, 12, 124)
  context.fillRect(286, 196, 12, 56)
  context.fillRect(288, 216, 172, 16)
  context.fillStyle = '#f3e9cf'
  context.beginPath()
  context.ellipse(428, 204, 32, 13, 0, 0, TAU)
  context.fill()
  context.fillStyle = INK
  const headX = lerp(418, 404, scare)
  const headY = lerp(190, 142, scare) + Math.sin(time * 16) * scare * 1.5 * (1 - flee)
  context.beginPath()
  context.ellipse(headX, headY, 15, 17, 0, 0, TAU)
  context.fill()
  context.beginPath()
  context.moveTo(headX - 13, headY - 8)
  context.quadraticCurveTo(headX + 8, headY - 46 - scare * 16, headX + 34 - scare * 30, headY - 14 - scare * 46)
  context.lineTo(headX + 13, headY - 4)
  context.fill()
  context.lineWidth = 26
  context.strokeStyle = INK
  context.beginPath()
  context.moveTo(headX, headY + 24)
  context.lineTo(398, 212)
  context.stroke()
  context.fillStyle = '#5a503f'
  context.beginPath()
  context.moveTo(290, 222)
  context.quadraticCurveTo(300, 188 - breathe, 344, 192 - breathe)
  context.quadraticCurveTo(390, 186 - breathe - scare * 10, 412, 222)
  context.fill()
}

function bowler(context: Context, x: number, y: number, size: number) {
  context.fillStyle = INK
  context.beginPath()
  context.ellipse(x, y, size * 1.55, size * 0.28, 0, 0, TAU)
  context.ellipse(x, y - size * 0.1, size, size * 0.95, 0, Math.PI, TAU)
  context.fill()
}

function heart(context: Context, x: number, y: number, size: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x, y + size)
  context.bezierCurveTo(x - size * 1.7, y - size * 0.1, x - size * 0.7, y - size * 1.3, x, y - size * 0.4)
  context.bezierCurveTo(x + size * 0.7, y - size * 1.3, x + size * 1.7, y - size * 0.1, x, y + size)
  context.fill()
}

/* ── A sala ───────────────────────────────────────────────────────────────── */

function drawBeam(context: Context, art: Art, motes: ReadonlyArray<{ across: number; along: number; phase: number; size: number }>, time: number, jam: number) {
  const lensX = art.x(848 / 1672)
  const lensY = art.y(688 / 941)
  const top = art.y(312 / 941)
  const farLeft = art.x(600 / 1672)
  const farRight = art.x(1074 / 1672)
  const strength = 1 - jam * 0.45
  context.save()
  context.globalCompositeOperation = 'lighter'
  const light = context.createLinearGradient(0, lensY, 0, top)
  light.addColorStop(0, `rgba(255,226,168,${0.5 * strength})`)
  light.addColorStop(0.3, `rgba(255,220,160,${0.15 * strength})`)
  light.addColorStop(1, 'rgba(255,220,160,0.015)')
  context.fillStyle = light
  const wedge = (from: number, to: number) => {
    context.beginPath()
    context.moveTo(lensX - 7 * art.scale, lensY)
    context.lineTo(lerp(farLeft, farRight, from), top)
    context.lineTo(lerp(farLeft, farRight, to), top)
    context.lineTo(lensX + 7 * art.scale, lensY)
    context.fill()
  }
  wedge(0, 1)
  context.globalAlpha = 0.65
  for (let index = 0; index < 5; index += 1) {
    const center = 0.5 + Math.sin(time * (0.5 + index * 0.21) + index * 1.9) * 0.42
    wedge(center - 0.05, center + 0.05 + (index % 2) * 0.05)
  }
  context.globalAlpha = 1
  context.fillStyle = '#ffeec6'
  motes.forEach((mote) => {
    const spread = lerp(0.03, 1, mote.along)
    const x = lerp(lensX, (farLeft + farRight) / 2, mote.along) + mote.across * spread * (farRight - farLeft) * 0.48
    context.globalAlpha = Math.max(0, 0.45 + Math.sin(time * 1.7 + mote.phase) * 0.45) * Math.sin(mote.along * Math.PI) ** 0.5
    context.beginPath()
    context.arc(x, lerp(lensY, top, mote.along), mote.size * Math.max(0.7, art.scale), 0, TAU)
    context.fill()
  })
  context.restore()
  drawGlow(context, lensX, lensY, 95 * art.scale, '#ffdf9c', 0.85 * strength)
}

/** Dobras de veludo que ondulam sobre as cortinas pintadas. */
function drawCurtains(context: Context, art: Art, time: number, applause: number) {
  ;[-1, 1].forEach((side) => {
    const px = (offset: number) => art.x((836 + side * offset) / 1672)
    for (let fold = 0; fold < 6; fold += 1) {
      const at = 200 + fold * 15
      const wave = (v: number) => Math.sin(time * 0.95 + fold * 0.9 - v * 3) * (5 + applause * 5) * Math.sin(v * Math.PI)
      const pinch = (v: number) => at + Math.sin(clamp(v / 0.66) * Math.PI * 0.5) * (296 - at) * 0.62 * (v < 0.66 ? v / 0.66 : 1 - (v - 0.66) * 0.5)
      context.strokeStyle = fold % 2 ? 'rgba(255,74,66,0.2)' : 'rgba(40,0,6,0.4)'
      context.lineWidth = 9 * art.scale
      context.lineCap = 'round'
      context.beginPath()
      for (let step = 0; step <= 8; step += 1) {
        const v = step / 8
        const x = px(pinch(v) + wave(v))
        const y = art.y((318 + v * 280) / 941)
        if (step) context.lineTo(x, y)
        else context.moveTo(x, y)
      }
      context.stroke()
    }
  })
}

/** Lâmpadas correndo pelo arco dourado do palco. */
function drawBulbs(context: Context, art: Art, time: number, applause: number) {
  for (let index = 0; index < 46; index += 1) {
    const u = index / 45
    let x: number
    let y: number
    if (u < 0.24 || u > 0.76) {
      const climb = (u < 0.5 ? u : 1 - u) / 0.24
      x = u < 0.5 ? 519 : 1153
      y = lerp(616, 340, climb)
    } else {
      const angle = Math.PI + ((u - 0.24) / 0.52) * Math.PI
      x = 836 + Math.cos(angle) * 317
      y = 340 + Math.sin(angle) * 168
    }
    const wave = 0.5 + 0.5 * Math.sin(time * (2 + applause) - Math.abs(u - 0.5) * 34)
    const light = 0.3 + wave ** 2 * 0.7
    const px = art.x(x / 1672)
    const py = art.y(y / 941)
    drawGlow(context, px, py, 20 * art.scale * (0.8 + light * 0.6), GOLD, light * 0.8)
    context.fillStyle = withAlpha('#fff0c4', light)
    context.beginPath()
    context.arc(px, py, 3.3 * art.scale, 0, TAU)
    context.fill()
  }
}

/** Chuva, faróis e gente de guarda-chuva passando do lado de fora. */
function drawWindows(
  context: Context,
  art: Art,
  drops: ReadonlyArray<{ x: number; y: number; long: number }>,
  walkers: ReadonlyArray<{ right: boolean; at: number; speed: number; phase: number; size: number }>,
  time: number,
) {
  ;[false, true].forEach((right) => {
    const left = art.x((right ? 1412 : 10) / 1672)
    const wide = 252 * art.scale
    if (left > art.x(1) || left + wide < 0) return
    context.save()
    context.beginPath()
    context.ellipse(left + wide / 2, art.y(0.26), wide / 2, art.y(0.3) - art.y(0), 0, Math.PI, TAU)
    context.rect(left, art.y(0.26), wide, art.y(0.7) - art.y(0.26))
    context.clip()
    const car = wrap(time / 9 + (right ? 0.5 : 0)) * 1.8 - 0.4
    drawGlow(context, left + car * wide, art.y(0.6), 150 * art.scale, '#9ec4ff', 0.5)
    walkers.forEach((walker) => {
      if (walker.right !== right) return
      const x = left + lerp(-0.2, 1.2, walker.at) * wide
      const size = 104 * walker.size * art.scale
      const y = art.y(0.705)
      drawFigure(context, x, y, size, { ...walkPose(time * 5 + walker.phase), armL: [1.1, 1.5] }, { skin: '#10151d', hair: '#10151d', shirt: '#121822', shorts: '#121822', sleeve: 'long' }, Math.sign(walker.speed))
      context.fillStyle = '#1d2836'
      context.beginPath()
      context.ellipse(x + Math.sign(walker.speed) * size * 0.1, y - size * 0.98, size * 0.42, size * 0.24, 0, Math.PI, TAU)
      context.fill()
    })
    context.strokeStyle = 'rgba(170,205,240,0.42)'
    context.lineWidth = 1.3 * art.scale
    context.beginPath()
    drops.forEach((drop) => {
      const x = left + drop.x * wide
      const y = art.y(drop.y * 0.74 - 0.03)
      context.moveTo(x, y)
      context.lineTo(x - drop.long * 26 * art.scale, y + drop.long * 941 * art.scale)
    })
    context.stroke()
    context.restore()
  })
}

function drawUsher(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  const turn = (time + 10) / 26
  const cycle = Math.floor(turn)
  const progress = (turn - cycle) / 0.8
  if (progress > 1) return
  const facing = cycle % 2 ? -1 : 1
  const size = 210 * scale
  const travel = lerp(-size, width + size, progress)
  const x = facing > 0 ? travel : width - travel
  const y = height * 0.98
  const pace = time * 4.6
  const aim = 1.15 + Math.sin(time * 1.1) * 0.22
  const pose: Pose = { ...walkPose(pace), armL: [aim - 0.25, 0.3] }
  drawFigure(context, x, y, size, pose, { skin: '#c98f66', hair: '#160d0a', shirt: '#7c1c26', shorts: '#231015', socks: '#231015', sleeve: 'long' }, facing)
  const bob = pose.hip * size
  context.save()
  context.translate(x + facing * size * 0.015, y - size * 0.925 + bob)
  context.fillStyle = '#8f222c'
  context.fillRect(-size * 0.055, -size * 0.055, size * 0.11, size * 0.055)
  context.fillStyle = GOLD
  context.fillRect(-size * 0.055, -size * 0.016, size * 0.11, size * 0.014)
  context.restore()
  context.fillStyle = GOLD
  for (let button = 0; button < 4; button += 1) context.fillRect(x + facing * size * 0.04, y - size * (0.76 - button * 0.055) + bob, size * 0.014, size * 0.014)
  const shoulderY = y - size * 0.77 + bob
  const handX = x + facing * (Math.sin(pose.armL[0]) * 0.15 + Math.sin(pose.armL[0] + 0.3) * 0.17) * size
  const handY = shoulderY + (Math.cos(pose.armL[0]) * 0.15 + Math.cos(pose.armL[0] + 0.3) * 0.17) * size
  context.save()
  context.translate(handX, handY)
  context.scale(facing, 1)
  context.rotate(Math.PI / 2 - aim)
  context.globalCompositeOperation = 'lighter'
  const reach = size * 1.7
  const light = context.createLinearGradient(0, 0, reach, 0)
  light.addColorStop(0, 'rgba(255,232,176,0.5)')
  light.addColorStop(1, 'rgba(255,232,176,0)')
  context.fillStyle = light
  ;[0.3, 0.2, 0.11].forEach((open) => {
    context.beginPath()
    context.moveTo(0, -3 * scale)
    context.lineTo(reach, -reach * open)
    context.lineTo(reach, reach * open)
    context.lineTo(0, 3 * scale)
    context.fill()
  })
  context.restore()
  drawGlow(context, handX, handY, 34 * scale, '#ffe7ad', 0.9)
}

type Mood = { duck: number; laugh: number; dream: number; shiver: number }

function audienceMood(chapter: number, progress: number, jam: number): Mood {
  const swell = (from: number, to: number) => smoothstep((progress - from) / 0.06) * (1 - smoothstep((progress - to) / 0.08))
  return {
    duck: chapter === 1 ? swell(0.72, 0.93) : chapter === 3 ? swell(0.66, 0.76) * 0.8 : 0,
    laugh: Math.max(chapter === 0 ? swell(0.2, 0.88) : chapter === 3 ? swell(0.8, 0.92) : 0, jam),
    dream: chapter === 2 ? swell(0.42, 0.92) : 0,
    shiver: chapter === 3 ? swell(0.24, 0.66) : 0,
  }
}

/** Alguém visto de costas, recortado pela luz da tela. */
function drawSpectator(
  context: Context,
  { width, height }: LivingSceneViewport,
  person: { x: number; back: boolean; hat: number; phase: number; size: number; popcorn: boolean; flip: number },
  mood: Mood,
  applause: number,
  sinceCorrect: number,
  time: number,
  scale: number,
) {
  const unit = 40 * scale * person.size * (person.back ? 0.8 : 1)
  const cheer = smoothstep(applause * 1.8)
  const bounce = Math.abs(Math.sin(time * 5.5 + person.phase)) * cheer * unit * 0.9
  const giggle = Math.sin(time * 17 + person.phase) * mood.laugh * unit * 0.07
  const x = person.x * width + Math.sin(time * 0.6 + person.phase) * unit * 0.07 + Math.sin(time * 26 + person.phase) * mood.shiver * unit * 0.035
  const y = height * (person.back ? 0.82 : 0.87) - bounce + giggle + mood.duck * unit * 1.15 - cheer * unit * 0.3
  const tilt = person.flip * mood.dream * 0.24 + Math.sin(time * 0.5 + person.phase) * 0.05
  const body = person.back ? '#1d1012' : '#0d0709'
  const rim = `rgba(255,190,112,${person.back ? 0.5 : 0.75})`

  context.lineCap = 'round'
  context.lineJoin = 'round'
  const hands = Math.max(cheer, mood.duck)
  if (hands > 0.02) {
    const clap = (0.5 + 0.5 * Math.sin(time * 11 + person.phase)) * cheer
    ;[-1, 1].forEach((side) => {
      const elbowX = x + side * unit * 1.75
      const elbowY = y + unit * lerp(2.6, 0.5, hands)
      const handX = x + side * unit * lerp(1.4, lerp(0.95 - mood.duck * 0.5 * (1 - cheer), 0.14, clap), hands)
      const handY = y + unit * lerp(2.6, lerp(-0.85, -1.9, cheer), hands)
      context.strokeStyle = body
      context.lineWidth = unit * 0.5
      context.beginPath()
      context.moveTo(x + side * unit * 1.3, y + unit * 2.2)
      context.lineTo(elbowX, elbowY)
      context.lineTo(handX, handY)
      context.stroke()
      context.fillStyle = '#7a4a30'
      context.beginPath()
      context.ellipse(handX, handY - unit * 0.1, unit * 0.25, unit * 0.36, side * 0.2, 0, TAU)
      context.fill()
    })
  }

  const shoulders = () => {
    context.beginPath()
    context.moveTo(x - unit * 2.05, height + unit * 2)
    context.quadraticCurveTo(x - unit * 2.1, y + unit * 1.5, x - unit * 0.95, y + unit * 1.3)
    context.quadraticCurveTo(x - unit * 0.42, y + unit * 1.15, x - unit * 0.4, y + unit * 0.6)
    context.lineTo(x + unit * 0.4, y + unit * 0.6)
    context.quadraticCurveTo(x + unit * 0.42, y + unit * 1.15, x + unit * 0.95, y + unit * 1.3)
    context.quadraticCurveTo(x + unit * 2.1, y + unit * 1.5, x + unit * 2.05, height + unit * 2)
  }
  context.fillStyle = body
  context.strokeStyle = rim
  context.lineWidth = unit * 0.055
  shoulders()
  context.fill()
  context.stroke()

  context.save()
  context.translate(x, y + unit * 0.6)
  context.rotate(tilt)
  context.translate(0, -unit * 0.6)
  context.beginPath()
  context.ellipse(-unit * 0.8, unit * 0.1, unit * 0.14, unit * 0.22, 0, 0, TAU)
  context.ellipse(unit * 0.8, unit * 0.1, unit * 0.14, unit * 0.22, 0, 0, TAU)
  context.fill()
  context.beginPath()
  context.ellipse(0, 0, unit * 0.8, unit * 0.98, 0, 0, TAU)
  context.fill()
  context.beginPath()
  context.ellipse(0, 0, unit * 0.8, unit * 0.98, 0, Math.PI * 1.02, TAU * 0.99)
  context.stroke()
  if (person.hat === 1) {
    context.beginPath()
    context.arc(0, -unit * 1.12, unit * 0.44, 0, TAU)
    context.fill()
    context.stroke()
  }
  if (person.hat === 0 || person.hat === 2) {
    // Os chapéus vão para o alto na comemoração e voltam para a cabeça.
    const toss = clamp((sinceCorrect - 0.25 - person.phase * 0.05) / 1.9)
    context.translate(0, -unit * 0.42 - Math.sin(toss * Math.PI) * height * 0.34)
    context.rotate(smoothstep(toss) * TAU * person.flip)
    context.beginPath()
    context.ellipse(0, 0, unit * 1.35, unit * 0.24, 0, 0, TAU)
    context.fill()
    context.stroke()
    context.beginPath()
    if (person.hat === 0) context.ellipse(0, -unit * 0.1, unit * 0.82, unit * 0.88, 0, Math.PI, TAU)
    else {
      context.moveTo(-unit * 0.8, -unit * 0.08)
      context.quadraticCurveTo(-unit * 0.82, -unit * 0.92, -unit * 0.4, -unit * 0.96)
      context.quadraticCurveTo(0, -unit * 0.7, unit * 0.4, -unit * 0.96)
      context.quadraticCurveTo(unit * 0.82, -unit * 0.92, unit * 0.8, -unit * 0.08)
    }
    context.fill()
    context.stroke()
    context.fillStyle = '#6b1a22'
    context.fillRect(-unit * 0.79, -unit * 0.36, unit * 1.58, unit * 0.2)
  }
  context.restore()

  if (person.popcorn) {
    const bx = x + unit * 2.5
    const by = y + unit * 1.1 - cheer * unit * 0.9
    context.fillStyle = '#e9d9b8'
    context.beginPath()
    for (let index = 0; index < 7; index += 1) context.ellipse(bx + (index / 6 - 0.5) * unit * 1.25, by - (index % 2) * unit * 0.22, unit * 0.25, unit * 0.23, 0, 0, TAU)
    context.fill()
    for (let stripe = 0; stripe < 6; stripe += 1) {
      context.fillStyle = stripe % 2 ? '#c9b591' : '#8e1f2a'
      const from = stripe / 6 - 0.5
      const to = (stripe + 1) / 6 - 0.5
      context.beginPath()
      context.moveTo(bx + from * unit * 1.5, by)
      context.lineTo(bx + to * unit * 1.5, by)
      context.lineTo(bx + to * unit * 1.05, by + unit * 1.8)
      context.lineTo(bx + from * unit * 1.05, by + unit * 1.8)
      context.fill()
    }
    context.fillStyle = body
    context.beginPath()
    context.ellipse(bx - unit * 0.55, by + unit * 1.1, unit * 0.42, unit * 0.3, -0.3, 0, TAU)
    context.fill()
  }
}

function paintPopcorn(context: Context) {
  context.fillStyle = '#c98f3a'
  context.beginPath()
  context.arc(0, 2, 6, 0, TAU)
  context.fill()
  ;[[-4, -4, 7], [6, -2, 5], [2, 5, 6.5], [-6, 4, 4]].forEach(([x, y, radius]) => {
    const puff = context.createRadialGradient(x - 1.5, y - 2, 0, x, y, radius)
    puff.addColorStop(0, '#fffdf2')
    puff.addColorStop(0.7, '#ffeebf')
    puff.addColorStop(1, '#e8bf72')
    context.fillStyle = puff
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.fill()
  })
}
