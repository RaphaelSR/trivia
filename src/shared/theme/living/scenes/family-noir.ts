import { createFalling, createSprite, drawGlow, mapArt, shade, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>
type Point = readonly [number, number]

/** Abajures da pintura: x, y, raio da luz e força, em pixels da pintura. */
const LAMPS = [[48, 415, 330, 0.62], [305, 296, 260, 0.6], [440, 428, 150, 0.4], [1638, 390, 330, 0.6]] as const
const DESK_LAMP = [998, 505] as const
const WINDOWS = [[1097, 220, 243, 282], [1362, 220, 224, 304]] as const
const PETALS = ['#b3202f', '#8c1524', '#d23a45']
const AMBER = '#ffb866'

/** Escritório dos anos 40: conversa à mesa, chuva na janela, faróis pelas persianas e um gato. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const room = createLitRoom()
    const drops = Array.from({ length: 110 }, () => ({ x: random(), y: random(), speed: 0.8 + random() * 0.7, long: 0.05 + random() * 0.07 }))
    const beads = Array.from({ length: 26 }, () => ({ x: random(), y: random(), phase: random() * TAU, size: 1.2 + random() * 1.8 }))
    const dust = Array.from({ length: 46 }, () => ({ x: random(), y: random(), speed: 0.006 + random() * 0.012, phase: random() * TAU }))
    const cards: Array<{ x: number; y: number; vx: number; vy: number; turn: number; spin: number; suit: number }> = []
    const petals = createFalling({
      random,
      count: 34,
      speed: [0.035, 0.08],
      size: [0.8, 1.7],
      sway: 0.035,
      flip: true,
      wind: 0.012,
      draw(context, index) {
        context.fillStyle = PETALS[index % 3]
        context.beginPath()
        context.moveTo(-9, 1)
        context.bezierCurveTo(-5, -8, 5, -10, 9, -5)
        context.quadraticCurveTo(6, -1, 9, 4)
        context.bezierCurveTo(3, 9, -5, 7, -9, 1)
        context.fill()
        context.fillStyle = 'rgba(255,190,170,0.35)'
        context.beginPath()
        context.ellipse(1, -3.5, 5, 1.5, -0.15, 0, TAU)
        context.fill()
      },
    })
    const cardFaces = [0, 1, 2, 3].map((suit) => createSprite(40, 56, (context) => paintCard(context, suit)))

    let time = 0
    let energy = 0
    let party = 0
    let sinceWrong = 99
    let sinceOpen = 99
    let nextCar = 5
    let car = 0.35
    let bursts = 0
    let nextBurst = 0
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        sinceWrong += delta
        sinceOpen += delta
        energy *= Math.exp(-0.32 * delta)
        party += (energy - party) * (1 - Math.exp(-7 * delta))
        car += delta / 4.6
        nextCar -= delta
        if (nextCar <= 0) {
          nextCar = 9 + random() * 6
          car = 0
          emitAudioEvent?.({ cue: 'vehicle-pass', x: 0.82, intensity: 0.5 })
        }
        nextBurst -= delta
        if (bursts > 0 && nextBurst <= 0 && current) {
          bursts -= 1
          nextBurst = 0.35
          const art = mapArt(current)
          for (let index = 0; index < 9; index += 1) {
            cards.push({ x: art.x(0.5) + (random() - 0.5) * 60, y: art.y(0.68), vx: (random() - 0.5) * current.width * 0.75, vy: -current.height * (0.75 + random() * 0.55), turn: random() * TAU, spin: (random() - 0.5) * 9, suit: Math.floor(random() * 4) })
          }
        }
        for (let index = cards.length - 1; index >= 0; index -= 1) {
          const card = cards[index]
          card.vy += 760 * delta
          card.vx *= Math.exp(-0.5 * delta)
          card.x += card.vx * delta
          card.y += card.vy * delta
          card.turn += card.spin * delta
          if (current && card.y > current.height + 60) cards.splice(index, 1)
        }
        drops.forEach((drop) => {
          drop.y = wrap(drop.y + drop.speed * delta)
        })
        dust.forEach((mote) => {
          mote.y = wrap(mote.y - mote.speed * delta)
          mote.x = wrap(mote.x + Math.sin(time * 0.3 + mote.phase) * 0.006 * delta)
        })
        petals.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') {
          sinceOpen = 0
          petals.gust()
        }
        if (moment === 'wrong') {
          sinceWrong = 0
          emitAudioEvent?.({ cue: 'lamp-flicker', x: 0.6, intensity: 0.4 })
        }
        if (moment === 'correct' || moment === 'game-end') {
          energy = 1
          bursts = moment === 'game-end' ? 11 : 5
          nextBurst = 0
          petals.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport)
        const joy = smoothstep(party * 1.7)
        const dim = 1 - Math.exp(-sinceWrong * 1.4) * 0.45 * (0.7 + 0.3 * Math.cos(sinceWrong * 9))
        const glow = dim * (1 + joy * 0.25)

        room.draw(context, viewport, (0.92 + Math.sin(time * 0.7) * 0.05) * glow)
        LAMPS.forEach(([x, y, radius, light], index) => {
          const breath = 1 + Math.sin(time * (0.9 + index * 0.2) + index) * 0.08
          drawGlow(context, art.x(x / 1672), art.y(y / 941), radius * art.scale, '#ff9c40', light * 0.62 * breath * glow)
          drawGlow(context, art.x(x / 1672), art.y(y / 941), radius * 0.36 * art.scale, '#ffd08a', light * 0.6 * breath * glow)
        })
        drawWindows(context, art, drops, beads, time, car)
        drawFan(context, art, time)
        drawClock(context, art, time, glow)
        if (car < 1) drawBlindBars(context, viewport, room, car)

        const turn = wrap(time / 13.5)
        const speaking = (from: number, to: number) => smoothstep((turn - from) / 0.05) * (1 - smoothstep((turn - to) / 0.05))
        const talks = [speaking(0, 0.3), speaking(0.34, 0.62), speaking(0.66, 0.95)]
        const shrug = smoothstep(sinceWrong / 0.3) * (1 - smoothstep((sinceWrong - 1.6) / 0.6))
        const unit = art.scale
        const guestX = Math.min(art.x(0.765), width)
        const typistX = Math.max(art.x(0.315), width * 0.02)

        drawBoss(context, art.x(0.482), art.y(0.615), 340 * unit, time, talks[1], joy, shrug, glow)
        drawGuest(context, guestX, art.y(0.865), 540 * unit, time, talks[2], joy, shrug, glow)
        drawTypist(context, typistX, art.y(0.705), 360 * unit, time, talks[0], joy, shrug, sinceOpen, glow)
        drawDeskLight(context, art, time, glow)
        drawDesk(context, art, time, cardFaces, joy)
        drawCat(context, art.x(0.588), art.y(0.742), 150 * unit, time, joy, shrug)
        drawHaze(context, art, time, scale)

        dust.forEach((mote) => {
          context.fillStyle = `rgba(255,214,150,${Math.max(0, 0.28 + Math.sin(time * 1.2 + mote.phase) * 0.3)})`
          context.beginPath()
          context.arc(mote.x * width, mote.y * height, 1.5 * scale, 0, TAU)
          context.fill()
        })
        petals.draw(context, viewport)
        cards.forEach((card) => cardFaces[card.suit](context, card.x, card.y, scale * 0.95, card.turn, 1, Math.cos(card.turn * 1.7)))
      },
    }
  },
}

/* ── A luz da sala ────────────────────────────────────────────────────────── */

/**
 * A pintura é escura demais para uma tela comum. Aqui ela é somada a si mesma em
 * volta das luminárias, o que clareia a madeira de verdade em vez de pôr névoa.
 */
function createLitRoom() {
  let picture: HTMLImageElement | null = null
  let surface: HTMLCanvasElement | null = null
  let key = ''

  const load = (canvas: unknown) => {
    if (picture || !(canvas instanceof HTMLCanvasElement) || !canvas.parentElement) return
    // O endereço vem do CSS que já baixou a pintura, então nada é baixado de novo.
    const source = /url\("?([^")]+)"?\)/.exec(getComputedStyle(canvas.parentElement, '::before').backgroundImage)
    if (!source) return
    picture = new Image()
    picture.src = source[1]
  }
  const build = (viewport: LivingSceneViewport) => {
    if (!picture?.complete || !picture.naturalWidth) return
    const { width, height, dpr } = viewport
    const nextKey = `${width}|${height}|${dpr}`
    if (key === nextKey) return
    key = nextKey
    surface = document.createElement('canvas')
    surface.width = Math.ceil(width * dpr)
    surface.height = Math.ceil(height * dpr)
    const mask = document.createElement('canvas')
    mask.width = Math.ceil(width / 4)
    mask.height = Math.ceil(height / 4)
    const target = surface.getContext('2d')
    const light = mask.getContext('2d')
    if (!target || !light) return
    const art = mapArt(viewport)
    target.setTransform(dpr, 0, 0, dpr, 0, 0)
    target.drawImage(picture, art.x(0), art.y(0), 1672 * art.scale, 941 * art.scale)
    target.globalCompositeOperation = 'lighter'
    target.setTransform(1, 0, 0, 1, 0, 0)
    target.drawImage(surface, 0, 0)
    target.drawImage(surface, 0, 0)
    light.scale(0.25, 0.25)
    light.fillStyle = 'rgba(0,0,0,0.6)'
    light.fillRect(0, 0, width, height)
    ;[...LAMPS.map(([x, y, radius]) => [x, y, radius * 1.7] as const), [900, 560, 620] as const, [836, 230, 560] as const].forEach(([x, y, radius]) => {
      const spot = light.createRadialGradient(art.x(x / 1672), art.y(y / 941), 0, art.x(x / 1672), art.y(y / 941), radius * art.scale)
      spot.addColorStop(0, 'rgba(0,0,0,0.8)')
      spot.addColorStop(1, 'rgba(0,0,0,0)')
      light.fillStyle = spot
      light.fillRect(0, 0, width, height)
    })
    target.globalCompositeOperation = 'destination-in'
    target.drawImage(mask, 0, 0, surface.width, surface.height)
  }
  return {
    draw(context: Context, viewport: LivingSceneViewport, strength: number) {
      load(context.canvas)
      build(viewport)
      if (!surface) return
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.globalAlpha = clamp(strength)
      context.drawImage(surface, 0, 0, viewport.width, viewport.height)
      context.restore()
    },
  }
}

/** Faróis atravessam as persianas e varrem a sala em barras inclinadas. */
function drawBlindBars(context: Context, viewport: LivingSceneViewport, room: ReturnType<typeof createLitRoom>, progress: number) {
  const { width, height } = viewport
  const strength = Math.sin(progress * Math.PI)
  const wide = Math.max(width * 0.42, 300)
  const x = lerp(width * 1.05, -wide * 1.15, smoothstep(progress))
  const top = height * 0.12
  const pitch = height * 0.066
  context.save()
  context.beginPath()
  for (let bar = 0; bar < 9; bar += 1) {
    const y = top + bar * pitch
    context.moveTo(x, y)
    context.lineTo(x + wide, y - height * 0.07)
    context.lineTo(x + wide, y - height * 0.07 + pitch * 0.52)
    context.lineTo(x, y + pitch * 0.52)
    context.closePath()
  }
  context.clip()
  room.draw(context, viewport, strength)
  const light = context.createLinearGradient(x, 0, x + wide, 0)
  light.addColorStop(0, 'rgba(255,226,170,0)')
  light.addColorStop(0.5, `rgba(255,226,170,${strength * 0.24})`)
  light.addColorStop(1, 'rgba(255,226,170,0)')
  context.globalCompositeOperation = 'lighter'
  context.fillStyle = light
  context.fillRect(x, 0, wide, height)
  context.restore()
}

function drawWindows(context: Context, art: Art, drops: ReadonlyArray<{ x: number; y: number; long: number }>, beads: ReadonlyArray<{ x: number; y: number; phase: number; size: number }>, time: number, car: number) {
  const neon = 0.5 + 0.5 * Math.sin(time * 1.3)
  WINDOWS.forEach(([x, y, wide, tall], pane) => {
    const left = art.x(x / 1672)
    const top = art.y(y / 941)
    const w = wide * art.scale
    const h = tall * art.scale
    if (left > art.x(1) || left + w < 0) return
    context.save()
    context.beginPath()
    context.rect(left, top, w, h)
    context.clip()
    context.fillStyle = 'rgba(52,84,122,0.3)'
    context.fillRect(left, top, w, h)
    drawGlow(context, left + w * (pane ? 0.8 : 0.2), top + h * 0.5, 190 * art.scale, pane ? '#e0404a' : '#3f8fe0', 0.28 + (pane ? neon : 1 - neon) * 0.32)
    context.strokeStyle = 'rgba(196,220,246,0.5)'
    context.lineWidth = 1.4 * art.scale
    context.beginPath()
    drops.forEach((drop) => {
      const px = left + drop.x * w
      const py = top + (drop.y * 1.15 - 0.1) * h
      context.moveTo(px, py)
      context.lineTo(px - drop.long * w * 0.18, py + drop.long * h)
    })
    context.stroke()
    context.fillStyle = 'rgba(214,232,250,0.6)'
    beads.forEach((bead) => {
      const run = bead.y + smoothstep(Math.sin(time * 0.35 + bead.phase) * 1.5) * 0.35
      context.fillRect(left + bead.x * w, top + (0.36 + run * 0.6) * h, bead.size * art.scale, bead.size * 3.4 * art.scale)
    })
    context.restore()
  })
  const beam = 0.24 + Math.sin(time * 1.7) * 0.05 + (car < 1 ? Math.sin(car * Math.PI) * 0.4 : 0)
  ;[[1398, 480], [1450, 480], [1478, 486]].forEach(([x, y]) => drawGlow(context, art.x(x / 1672), art.y(y / 941), 62 * art.scale, '#ffe2a6', beam))
}

/** Ventilador de teto girando devagar, com o brilho da sala nas pás. */
function drawFan(context: Context, art: Art, time: number) {
  const x = art.x(0.5)
  const y = art.y(0.125)
  const reach = 300 * art.scale
  context.fillStyle = '#2b1a10'
  context.fillRect(x - 6 * art.scale, art.y(0), 12 * art.scale, y - art.y(0))
  const blades = [0, 1, 2, 3, 4].map((index) => time * 1.5 + (index / 5) * TAU).sort((a, b) => Math.sin(a) - Math.sin(b))
  blades.forEach((angle) => {
    const point = (radius: number, offset: number): Point => [x + Math.cos(angle + offset) * reach * radius, y + Math.sin(angle + offset) * reach * radius * 0.17]
    const near = 0.5 + Math.sin(angle) * 0.5
    const [a, b, c, d] = [point(0.17, -0.2), point(1, -0.15), point(1, 0.15), point(0.17, 0.2)]
    context.fillStyle = shade('#5a351d', near * 0.16 - 0.12)
    context.beginPath()
    context.moveTo(a[0], a[1])
    context.lineTo(b[0], b[1])
    context.quadraticCurveTo(x + Math.cos(angle) * reach * 1.06, y + Math.sin(angle) * reach * 0.18, c[0], c[1])
    context.lineTo(d[0], d[1])
    context.fill()
    context.strokeStyle = `rgba(255,190,112,${0.3 + near * 0.45})`
    context.lineWidth = 1.6 * art.scale
    context.beginPath()
    context.moveTo(d[0], d[1] + 1)
    context.lineTo(c[0], c[1] + 1)
    context.stroke()
  })
  context.fillStyle = '#8a5a2e'
  context.beginPath()
  context.ellipse(x, y, 48 * art.scale, 17 * art.scale, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#ffd798'
  context.beginPath()
  context.ellipse(x, y + 12 * art.scale, 27 * art.scale, 17 * art.scale, 0, 0, Math.PI)
  context.fill()
  drawGlow(context, x, y + 18 * art.scale, 210 * art.scale, AMBER, 0.45)
}

function drawClock(context: Context, art: Art, time: number, glow: number) {
  const swing = Math.sin(time * 2.6)
  context.save()
  context.translate(art.x(0.351), art.y(0.2))
  context.scale(art.scale, art.scale)
  const wood = context.createLinearGradient(-48, 0, 48, 0)
  wood.addColorStop(0, '#7a4524')
  wood.addColorStop(0.55, '#4f2b17')
  wood.addColorStop(1, '#25130b')
  context.fillStyle = wood
  context.beginPath()
  context.moveTo(-50, 24)
  context.quadraticCurveTo(-30, 18, -22, -4)
  context.quadraticCurveTo(0, -22, 22, -4)
  context.quadraticCurveTo(30, 18, 50, 24)
  context.lineTo(50, 118)
  context.lineTo(36, 126)
  context.lineTo(36, 322)
  context.lineTo(52, 334)
  context.lineTo(52, 396)
  context.lineTo(-52, 396)
  context.lineTo(-52, 334)
  context.lineTo(-36, 322)
  context.lineTo(-36, 126)
  context.lineTo(-50, 118)
  context.fill()
  context.fillStyle = '#1a0e09'
  context.fillRect(-24, 138, 48, 172)
  context.save()
  context.beginPath()
  context.rect(-24, 138, 48, 172)
  context.clip()
  context.translate(0, 120)
  context.rotate(swing * 0.1)
  context.strokeStyle = '#d9a653'
  context.lineWidth = 3.4
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, 146)
  context.stroke()
  const disc = context.createRadialGradient(-5, 143, 1, 0, 148, 17)
  disc.addColorStop(0, '#fff1bf')
  disc.addColorStop(1, '#b67a28')
  context.fillStyle = disc
  context.beginPath()
  context.arc(0, 148, 16, 0, TAU)
  context.fill()
  context.restore()
  context.fillStyle = '#f2dfb4'
  context.beginPath()
  context.arc(0, 68, 37, 0, TAU)
  context.fill()
  context.strokeStyle = '#c08a3e'
  context.lineWidth = 5
  context.stroke()
  context.strokeStyle = '#2a170c'
  context.lineWidth = 2.4
  context.beginPath()
  for (let hour = 0; hour < 12; hour += 1) {
    const angle = (hour / 12) * TAU
    context.moveTo(Math.sin(angle) * 27, 68 - Math.cos(angle) * 27)
    context.lineTo(Math.sin(angle) * 32, 68 - Math.cos(angle) * 32)
  }
  ;[[time * 0.05 + 1.2, 24], [time * 0.0042 + 5.4, 16]].forEach(([angle, long]) => {
    context.moveTo(0, 68)
    context.lineTo(Math.sin(angle) * long, 68 - Math.cos(angle) * long)
  })
  context.stroke()
  context.restore()
  drawGlow(context, art.x(0.351), art.y(0.27), 90 * art.scale, AMBER, 0.24 * glow)
}

function drawDeskLight(context: Context, art: Art, time: number, glow: number) {
  const x = art.x(DESK_LAMP[0] / 1672)
  const y = art.y(DESK_LAMP[1] / 941)
  const breath = (1 + Math.sin(time * 1.3) * 0.05) * glow
  context.save()
  context.globalCompositeOperation = 'lighter'
  const cone = context.createLinearGradient(0, y, 0, y + 165 * art.scale)
  cone.addColorStop(0, `rgba(255,212,132,${0.42 * breath})`)
  cone.addColorStop(1, 'rgba(255,190,104,0.02)')
  context.fillStyle = cone
  ;[1, 0.72].forEach((open) => {
    context.beginPath()
    context.moveTo(x - 46 * art.scale, y + 14 * art.scale)
    context.lineTo(x + 46 * art.scale, y + 14 * art.scale)
    context.lineTo(x + 190 * open * art.scale, y + 160 * art.scale)
    context.lineTo(x - 210 * open * art.scale, y + 160 * art.scale)
    context.fill()
  })
  context.restore()
  context.save()
  context.translate(x - 10 * art.scale, y + 138 * art.scale)
  context.scale(1, 0.26)
  drawGlow(context, 0, 0, 380 * art.scale, '#ffbf6e', 0.75 * breath)
  context.restore()
  drawGlow(context, x, y + 16 * art.scale, 74 * art.scale, '#ffe5ad', 0.9 * breath)
}

/** Fumaça do charuto no cinzeiro e névoa alta na luz. */
function drawHaze(context: Context, art: Art, time: number, scale: number) {
  const x = art.x(0.541)
  const y = art.y(0.7)
  const veil = context.createLinearGradient(0, y - 370 * art.scale, 0, y)
  veil.addColorStop(0, 'rgba(226,214,196,0)')
  veil.addColorStop(0.45, 'rgba(226,214,196,0.17)')
  veil.addColorStop(1, 'rgba(240,226,204,0.4)')
  context.fillStyle = veil
  for (let strand = 0; strand < 4; strand += 1) {
    const curl = (v: number) => x + ((Math.sin(v * 7 - time * 1.3 + strand * 0.9) * 32 + Math.sin(v * 13 - time * 1.9 + strand) * 12) * v ** 1.2 + v * 26) * art.scale
    const breadth = (v: number) => (1 + v * 13 * (0.6 + 0.4 * Math.sin(v * 9 - time * 1.6 + strand * 2))) * art.scale
    context.beginPath()
    for (let step = 0; step <= 30; step += 1) context.lineTo(curl(step / 30) - breadth(step / 30), y - (step / 30) * 370 * art.scale)
    for (let step = 30; step >= 0; step -= 1) context.lineTo(curl(step / 30) + breadth(step / 30), y - (step / 30) * 370 * art.scale)
    context.fill()
  }
  for (let index = 0; index < 5; index += 1) {
    const drift = wrap(index / 5 + time * 0.012)
    drawGlow(context, art.x(lerp(0.1, 0.95, drift)), art.y(0.27 + Math.sin(index * 2 + time * 0.16) * 0.05), 210 * scale, '#b98d5c', Math.sin(drift * Math.PI) * 0.12, false)
  }
}

/* ── Personagens ──────────────────────────────────────────────────────────── */

function polygon(context: Context, points: ReadonlyArray<Point>) {
  context.beginPath()
  points.forEach(([x, y]) => context.lineTo(x, y))
  context.closePath()
  context.fill()
}

/** Braço de duas partes com punho e mão; ângulos como no kit (zero é para baixo). */
function drawArm(context: Context, x: number, y: number, [shoulder, elbow]: Point, length: number, thick: number, color: string, skin: string, edge: string) {
  const elbowX = x + Math.sin(shoulder) * length
  const elbowY = y + Math.cos(shoulder) * length
  const handX = elbowX + Math.sin(shoulder + elbow) * length * 0.95
  const handY = elbowY + Math.cos(shoulder + elbow) * length * 0.95
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const trace = (offset: number) => {
    context.beginPath()
    context.moveTo(x, y + offset)
    context.lineTo(elbowX, elbowY + offset)
    context.lineTo(handX, handY + offset)
    context.stroke()
  }
  context.strokeStyle = edge
  context.lineWidth = thick * 1.08
  trace(-thick * 0.07)
  context.strokeStyle = color
  context.lineWidth = thick
  trace(0)
  const angle = shoulder + elbow
  context.fillStyle = '#efe3cb'
  context.beginPath()
  context.arc(handX, handY, thick * 0.47, 0, TAU)
  context.fill()
  const palmX = handX + Math.sin(angle) * thick * 0.6
  const palmY = handY + Math.cos(angle) * thick * 0.6
  context.fillStyle = skin
  context.beginPath()
  context.ellipse(palmX, palmY, thick * 0.4, thick * 0.56, -angle, 0, TAU)
  context.fill()
  context.strokeStyle = skin
  context.lineWidth = thick * 0.2
  context.beginPath()
  ;[-0.35, 0, 0.35].forEach((spread) => {
    context.moveTo(palmX, palmY)
    context.lineTo(palmX + Math.sin(angle + spread) * thick * 0.95, palmY + Math.cos(angle + spread) * thick * 0.95)
  })
  context.stroke()
  return [palmX, palmY] as const
}

/** Cabeça de perfil com chapéu; olha para a direita. Medidas em alturas do corpo. */
function drawHattedHead(context: Context, tilt: number, talk: number, skin: string, hat: string, band: string, lift: number) {
  context.save()
  context.rotate(tilt)
  context.fillStyle = shade(skin, -0.3)
  context.fillRect(-0.026, -0.03, 0.05, 0.075)
  const jaw = talk * 0.007
  const face = context.createLinearGradient(-0.05, 0, 0.06, 0)
  face.addColorStop(0, shade(skin, -0.5))
  face.addColorStop(0.6, skin)
  face.addColorStop(1, shade(skin, 0.18))
  context.fillStyle = face
  context.beginPath()
  context.moveTo(-0.046, -0.12)
  context.lineTo(0.046, -0.12)
  context.lineTo(0.049, -0.086)
  context.lineTo(0.066, -0.057)
  context.lineTo(0.05, -0.052)
  context.lineTo(0.053, -0.039)
  context.lineTo(0.046, -0.034)
  context.lineTo(0.052, -0.026 + jaw)
  context.quadraticCurveTo(0.05, 0.004 + jaw, 0.026, 0.006 + jaw)
  context.quadraticCurveTo(-0.02, 0.0, -0.03, -0.035)
  context.lineTo(-0.048, -0.05)
  context.fill()
  context.fillStyle = '#1d120d'
  context.beginPath()
  context.moveTo(-0.05, -0.12)
  context.lineTo(-0.012, -0.12)
  context.lineTo(-0.016, -0.06)
  context.lineTo(-0.034, -0.038)
  context.quadraticCurveTo(-0.058, -0.06, -0.05, -0.12)
  context.fill()
  context.fillStyle = shade(skin, -0.16)
  context.beginPath()
  context.ellipse(-0.012, -0.06, 0.01, 0.017, 0.1, 0, TAU)
  context.fill()
  context.fillStyle = 'rgba(24,12,6,0.55)'
  context.fillRect(-0.046, -0.12, 0.096, 0.037)
  context.fillStyle = '#fff0cf'
  context.beginPath()
  context.ellipse(0.033, -0.08, 0.006, 0.0038, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#1d120d'
  context.lineWidth = 0.006
  context.beginPath()
  context.moveTo(0.032, -0.033)
  context.lineTo(0.05, -0.034)
  context.stroke()

  context.translate(0, -0.112 - lift)
  context.rotate(-0.05 - lift * 1.6)
  const felt = context.createLinearGradient(-0.09, 0, 0.1, 0)
  felt.addColorStop(0, shade(hat, -0.45))
  felt.addColorStop(0.7, hat)
  felt.addColorStop(1, shade(hat, 0.22))
  context.fillStyle = felt
  context.beginPath()
  context.moveTo(-0.063, 0.004)
  context.quadraticCurveTo(-0.066, -0.07, -0.038, -0.088)
  context.quadraticCurveTo(-0.004, -0.076, 0.03, -0.09)
  context.quadraticCurveTo(0.058, -0.074, 0.061, 0.004)
  context.fill()
  context.fillStyle = band
  polygon(context, [[-0.065, -0.022], [0.061, -0.022], [0.061, 0.002], [-0.064, 0.002]])
  context.fillStyle = felt
  context.beginPath()
  context.moveTo(-0.115, -0.008)
  context.quadraticCurveTo(-0.05, 0.01, 0, 0.002)
  context.quadraticCurveTo(0.07, -0.004, 0.125, 0.017)
  context.quadraticCurveTo(0.07, 0.022, 0, 0.017)
  context.quadraticCurveTo(-0.08, 0.024, -0.115, -0.008)
  context.fill()
  context.strokeStyle = 'rgba(255,206,140,0.85)'
  context.lineWidth = 0.0045
  context.beginPath()
  context.moveTo(0.03, -0.09)
  context.quadraticCurveTo(0.058, -0.074, 0.061, -0.003)
  context.quadraticCurveTo(0.09, 0.002, 0.125, 0.017)
  context.stroke()
  context.restore()
}

/** O visitante de sobretudo, de pé à direita da mesa, com um leque de cartas. */
function drawGuest(context: Context, x: number, y: number, size: number, time: number, talk: number, joy: number, shrug: number, glow: number) {
  const breath = Math.sin(time * 1.5) * 0.003
  const lean = -talk * 0.03 + Math.sin(time * 0.6) * 0.012
  const beat = Math.sin(time * 4.2) * talk
  drawGlow(context, x - size * 0.16, y - size * 0.6, size * 0.4, AMBER, 0.2 * glow)
  context.save()
  context.translate(x, y)
  context.scale(-size, size)
  context.fillStyle = 'rgba(8,4,3,0.55)'
  context.beginPath()
  context.ellipse(0, 0, 0.2, 0.02, 0, 0, TAU)
  context.fill()
  ;[[-0.045, '#1b1614'], [0.045, '#2a211d']].forEach(([leg, color]) => {
    context.fillStyle = String(color)
    const foot = Number(leg)
    polygon(context, [[foot - 0.04, -0.3], [foot + 0.042, -0.3], [foot + 0.034, -0.02], [foot - 0.03, -0.02]])
    context.fillStyle = '#0d0908'
    context.beginPath()
    context.ellipse(foot + 0.022, -0.012, 0.058, 0.018, 0, 0, TAU)
    context.fill()
  })
  context.translate(0, -0.4)
  context.rotate(lean)
  context.translate(0, 0.4 + breath)
  const coat = '#6a563f'
  const far: Point = [lerp(lerp(0.75, 0.55, shrug), 2.65, joy), lerp(lerp(1.35, 1.9, shrug), 0.2, joy)]
  drawArm(context, 0.02, -0.745, far, 0.165, 0.062, shade(coat, -0.45), '#a8744d', 'rgba(255,190,120,0.35)')
  const cloth = context.createLinearGradient(-0.13, 0, 0.13, 0)
  cloth.addColorStop(0, shade(coat, -0.62))
  cloth.addColorStop(0.55, shade(coat, -0.12))
  cloth.addColorStop(1, shade(coat, 0.2))
  context.fillStyle = cloth
  context.beginPath()
  context.moveTo(-0.045, -0.832)
  context.quadraticCurveTo(-0.115, -0.81, -0.12, -0.74)
  context.quadraticCurveTo(-0.128, -0.6, -0.098, -0.5)
  context.lineTo(-0.15, -0.17)
  context.quadraticCurveTo(0, -0.14, 0.158, -0.17 + Math.sin(time * 0.9) * 0.004)
  context.lineTo(0.1, -0.5)
  context.quadraticCurveTo(0.125, -0.62, 0.112, -0.74)
  context.quadraticCurveTo(0.105, -0.81, 0.048, -0.832)
  context.fill()
  context.fillStyle = '#efe3cb'
  polygon(context, [[0.0, -0.83], [0.06, -0.83], [0.055, -0.65]])
  context.fillStyle = '#8f2430'
  polygon(context, [[0.03, -0.825], [0.05, -0.825], [0.062, -0.7], [0.052, -0.66], [0.04, -0.7]])
  context.fillStyle = shade(coat, -0.3)
  polygon(context, [[-0.02, -0.84], [0.012, -0.835], [0.055, -0.62], [0.01, -0.69], [-0.02, -0.73]])
  context.fillStyle = shade(coat, 0.12)
  polygon(context, [[0.056, -0.835], [0.09, -0.8], [0.095, -0.73], [0.075, -0.7], [0.058, -0.64]])
  context.fillStyle = shade(coat, -0.5)
  polygon(context, [[-0.103, -0.52], [0.105, -0.52], [0.1, -0.485], [-0.1, -0.485]])
  context.fillStyle = '#d9a653'
  context.fillRect(0.03, -0.52, 0.03, 0.035)
  context.strokeStyle = 'rgba(255,206,140,0.8)'
  context.lineWidth = 0.005
  context.beginPath()
  context.moveTo(0.07, -0.826)
  context.quadraticCurveTo(0.108, -0.8, 0.112, -0.74)
  context.quadraticCurveTo(0.125, -0.62, 0.1, -0.5)
  context.lineTo(0.158, -0.17)
  context.stroke()
  context.save()
  context.translate(0.012, -0.845)
  drawHattedHead(context, lean * 1.5 + beat * 0.035 + shrug * Math.sin(time * 7) * 0.07 - joy * 0.12, talk * (0.5 + 0.5 * Math.sin(time * 11)), '#c98f62', '#4c3a2a', '#1d1410', joy * 0.055)
  context.restore()
  const near: Point = [
    lerp(lerp(lerp(0.35, 1.05 + beat * 0.28, talk), 0.55, shrug), 2.35 + Math.sin(time * 7) * 0.15, joy),
    lerp(lerp(lerp(1.35, 0.75 + beat * 0.45, talk), 1.7, shrug), 0.3, joy),
  ]
  const [handX, handY] = drawArm(context, -0.035, -0.75, near, 0.17, 0.07, shade(coat, -0.18), '#d79d6e', 'rgba(255,200,132,0.75)')
  for (let card = 0; card < 4; card += 1) {
    context.save()
    context.translate(handX, handY)
    context.rotate(-0.35 + card * 0.24 + near[0] * 0.15)
    context.fillStyle = card % 2 ? '#fff4dc' : '#efdfbd'
    context.fillRect(-0.02, -0.095, 0.042, 0.065)
    context.fillStyle = card % 2 ? '#a81f2c' : '#1d1614'
    context.beginPath()
    context.arc(-0.008, -0.081, 0.006, 0, TAU)
    context.fill()
    context.restore()
  }
  context.restore()
}

/** O datilógrafo de colete, sentado à esquerda, batendo à máquina. */
function drawTypist(context: Context, x: number, y: number, size: number, time: number, talk: number, joy: number, shrug: number, sinceOpen: number, glow: number) {
  const typing = 1 - Math.max(talk, joy, shrug)
  const keys = Math.sin(time * 16) * typing
  const beat = Math.sin(time * 4.4) * talk
  const lean = 0.1 * typing - talk * 0.05 + Math.sin(time * 0.8) * 0.01 + joy * -0.08
  const deskX = 0.42
  drawGlow(context, x + size * 0.1, y - size * 0.55, size * 0.5, AMBER, 0.2 * glow)
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  context.save()
  context.rotate(lean)
  const shirt = '#d8c7a4'
  drawArm(context, 0.05, -0.5, [lerp(0.95 + keys * 0.04, 2.6, joy), lerp(0.75 - keys * 0.12, 0.2, joy)], 0.19, 0.075, shade(shirt, -0.45), '#a06f48', 'rgba(255,190,120,0.3)')
  const cloth = context.createLinearGradient(-0.17, 0, 0.17, 0)
  cloth.addColorStop(0, '#1b1a20')
  cloth.addColorStop(0.6, '#3b3a46')
  cloth.addColorStop(1, '#6b6470')
  context.fillStyle = shade(shirt, -0.3)
  context.beginPath()
  context.moveTo(-0.06, -0.61)
  context.quadraticCurveTo(-0.17, -0.58, -0.17, -0.42)
  context.lineTo(-0.15, 0.04)
  context.lineTo(0.16, 0.04)
  context.quadraticCurveTo(0.18, -0.3, 0.15, -0.5)
  context.quadraticCurveTo(0.12, -0.59, 0.06, -0.61)
  context.fill()
  context.fillStyle = cloth
  context.beginPath()
  context.moveTo(-0.075, -0.6)
  context.quadraticCurveTo(-0.13, -0.4, -0.15, 0.05)
  context.lineTo(0.165, 0.05)
  context.quadraticCurveTo(0.185, -0.22, 0.13, -0.42)
  context.lineTo(0.09, -0.59)
  context.lineTo(0.09, -0.38)
  context.lineTo(0.02, -0.61)
  context.fill()
  context.fillStyle = shirt
  polygon(context, [[0.02, -0.62], [0.09, -0.61], [0.1, -0.38]])
  context.fillStyle = '#2f5d55'
  polygon(context, [[0.055, -0.61], [0.08, -0.61], [0.105, -0.45], [0.092, -0.38], [0.07, -0.45]])
  context.strokeStyle = 'rgba(255,206,140,0.75)'
  context.lineWidth = 0.007
  context.beginPath()
  context.moveTo(0.11, -0.57)
  context.quadraticCurveTo(0.185, -0.24, 0.165, 0.03)
  context.stroke()
  context.save()
  context.translate(0.03, -0.62)
  context.scale(1.5, 1.5)
  drawHattedHead(context, 0.1 * typing + beat * 0.04 - joy * 0.15 + shrug * Math.sin(time * 7 + 1) * 0.08, talk * (0.5 + 0.5 * Math.sin(time * 12)), '#b87f56', '#5b5f6c', '#22242c', joy * 0.05)
  context.restore()
  context.restore()

  drawTypewriter(context, deskX, 0.01, time, typing, sinceOpen)
  context.rotate(lean)
  drawArm(
    context,
    -0.03,
    -0.49,
    [lerp(lerp(0.85 - keys * 0.05, 1.2 + beat * 0.3, talk), lerp(0.6, 2.4 + Math.sin(time * 8) * 0.15, joy), Math.max(joy, shrug)), lerp(lerp(0.8 + keys * 0.12, 0.7 + beat * 0.5, talk), lerp(1.7, 0.3, joy), Math.max(joy, shrug))],
    0.2,
    0.088,
    shirt,
    '#c98f62',
    'rgba(255,220,160,0.7)',
  )
  context.restore()
}

/** O carro anda letra a letra e volta no fim da linha. */
function drawTypewriter(context: Context, x: number, y: number, time: number, typing: number, sinceOpen: number) {
  const line = wrap(time / 3.4)
  const carriage = line < 0.9 ? Math.floor(line * 20) / 18 : 1 - smoothstep((line - 0.9) / 0.1)
  context.save()
  context.translate(x, y)
  const slide = 0.05 - carriage * 0.1
  context.fillStyle = '#fbf1da'
  const paper = 0.13 + wrap(time / 27) * 0.09
  context.fillRect(slide - 0.085, -0.2 - paper, 0.17, paper + 0.02)
  context.fillStyle = 'rgba(60,44,34,0.65)'
  for (let row = 0; row < 5; row += 1) {
    const rowY = -0.215 - row * 0.028
    if (rowY < -0.19 - paper + 0.02) break
    context.fillRect(slide - 0.068, rowY, row ? 0.13 - (row % 2) * 0.035 : 0.13 * clamp(carriage), 0.007)
  }
  context.fillStyle = '#1b1c1f'
  context.fillRect(slide - 0.15, -0.205, 0.3, 0.032)
  context.fillStyle = '#c9a25c'
  context.fillRect(slide - 0.168, -0.212, 0.02, 0.046)
  context.fillRect(slide + 0.148, -0.212, 0.02, 0.046)
  const metal = context.createLinearGradient(0, -0.18, 0, 0.02)
  metal.addColorStop(0, '#4d6a60')
  metal.addColorStop(0.4, '#253a34')
  metal.addColorStop(1, '#0f1816')
  context.fillStyle = metal
  context.beginPath()
  context.moveTo(-0.12, -0.178)
  context.lineTo(0.12, -0.178)
  context.quadraticCurveTo(0.15, -0.1, 0.175, 0.015)
  context.lineTo(-0.175, 0.015)
  context.quadraticCurveTo(-0.15, -0.1, -0.12, -0.178)
  context.fill()
  context.strokeStyle = 'rgba(255,214,150,0.75)'
  context.lineWidth = 0.005
  context.beginPath()
  context.moveTo(-0.12, -0.178)
  context.lineTo(0.12, -0.178)
  context.quadraticCurveTo(0.15, -0.1, 0.175, 0.015)
  context.stroke()
  for (let row = 0; row < 3; row += 1) {
    for (let key = 0; key < 8; key += 1) {
      const pressed = typing > 0.5 && (Math.floor(time * 9) * 7 + row * 3) % 8 === key ? 0.007 : 0
      context.fillStyle = pressed || sinceOpen < 0.5 ? '#ffe0a0' : '#d9cba8'
      context.beginPath()
      context.arc((key - 3.5) * (0.031 + row * 0.003), -0.1 + row * 0.034 + pressed, 0.0105, 0, TAU)
      context.fill()
    }
  }
  context.restore()
}

/** A chefe, atrás da mesa: chapéu de aba larga, pérolas e piteira. */
function drawBoss(context: Context, x: number, y: number, size: number, time: number, talk: number, joy: number, shrug: number, glow: number) {
  const breath = Math.sin(time * 1.3) * 0.006
  const beat = Math.sin(time * 3.8) * talk
  const tilt = Math.sin(time * 0.55) * 0.035 + beat * 0.03 + shrug * Math.sin(time * 6.5) * 0.1
  drawGlow(context, x + size * 0.15, y - size * 0.55, size * 0.75, AMBER, 0.3 * glow)
  context.save()
  context.beginPath()
  context.rect(x - size * 2, y - size * 3, size * 4, size * 3)
  context.clip()
  context.translate(x, y)
  context.scale(size, size)
  context.fillStyle = '#4a2415'
  context.beginPath()
  context.moveTo(-0.37, 0.02)
  context.lineTo(-0.35, -0.52)
  context.quadraticCurveTo(0, -0.68, 0.35, -0.52)
  context.lineTo(0.37, 0.02)
  context.fill()
  context.strokeStyle = '#b0733a'
  context.lineWidth = 0.012
  context.stroke()

  const gown = context.createLinearGradient(-0.3, 0, 0.3, 0)
  gown.addColorStop(0, '#3f0d18')
  gown.addColorStop(0.55, '#8e2136')
  gown.addColorStop(1, '#c23c50')
  context.fillStyle = gown
  context.beginPath()
  context.moveTo(-0.07, -0.45 + breath)
  context.quadraticCurveTo(-0.27, -0.42 + breath, -0.28, -0.24)
  context.lineTo(-0.24, 0.02)
  context.lineTo(0.24, 0.02)
  context.lineTo(0.28, -0.24)
  context.quadraticCurveTo(0.27, -0.42 + breath, 0.07, -0.45 + breath)
  context.fill()
  context.fillStyle = '#e2b088'
  context.beginPath()
  context.moveTo(-0.05, -0.55)
  context.lineTo(0.05, -0.55)
  context.lineTo(0.058, -0.45 + breath)
  context.quadraticCurveTo(0.12, -0.42 + breath, 0.13, -0.4 + breath)
  context.lineTo(0, -0.22 + breath)
  context.lineTo(-0.13, -0.4 + breath)
  context.quadraticCurveTo(-0.12, -0.42 + breath, -0.058, -0.45 + breath)
  context.fill()
  context.fillStyle = '#fff6e2'
  for (let pearl = 0; pearl < 11; pearl += 1) {
    const angle = Math.PI * (0.12 + (pearl / 10) * 0.76)
    context.beginPath()
    context.arc(Math.cos(angle) * 0.085, -0.45 + breath + Math.sin(angle) * 0.085, 0.0125, 0, TAU)
    context.fill()
  }

  context.save()
  context.translate(0, -0.5)
  context.rotate(tilt)
  context.fillStyle = '#3a160d'
  context.beginPath()
  context.ellipse(0, -0.13, 0.135, 0.15, 0, 0, TAU)
  context.ellipse(-0.105, -0.03, 0.055, 0.075, 0.2, 0, TAU)
  context.ellipse(0.105, -0.03, 0.055, 0.075, -0.2, 0, TAU)
  context.fill()
  const face = context.createLinearGradient(-0.1, 0, 0.1, 0)
  face.addColorStop(0, '#a86f4c')
  face.addColorStop(0.5, '#e6b48c')
  face.addColorStop(1, '#ffd3a8')
  context.fillStyle = face
  context.beginPath()
  context.moveTo(-0.092, -0.17)
  context.quadraticCurveTo(-0.098, -0.05, -0.045, -0.005)
  context.quadraticCurveTo(0, 0.026, 0.045, -0.005)
  context.quadraticCurveTo(0.098, -0.05, 0.092, -0.17)
  context.fill()
  const blink = Math.sin(time * 0.9) > 0.985 || joy > 0.4 ? 0.15 : 1
  ;[-0.042, 0.042].forEach((eye) => {
    context.fillStyle = '#fff5e4'
    context.beginPath()
    context.ellipse(eye, -0.1, 0.019, 0.0095 * blink, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#23301f'
    context.beginPath()
    context.arc(eye + Math.sin(time * 0.7) * 0.007, -0.1, 0.0085 * blink, 0, TAU)
    context.fill()
    context.strokeStyle = '#24100a'
    context.lineWidth = 0.007
    context.beginPath()
    const outer = Math.sign(eye)
    context.moveTo(eye - outer * 0.021, -0.1)
    context.quadraticCurveTo(eye, -0.119, eye + outer * 0.029, -0.112)
    context.stroke()
    context.lineWidth = 0.006
    context.beginPath()
    context.moveTo(eye - outer * 0.022, -0.131)
    context.quadraticCurveTo(eye + outer * 0.004, -0.15 - shrug * 0.012, eye + outer * 0.032, -0.134)
    context.stroke()
  })
  context.strokeStyle = 'rgba(120,64,38,0.7)'
  context.lineWidth = 0.005
  context.beginPath()
  context.moveTo(0.006, -0.09)
  context.quadraticCurveTo(0.018, -0.06, 0.002, -0.056)
  context.stroke()
  const mouth = 0.007 + talk * (0.5 + 0.5 * Math.sin(time * 10)) * 0.011 + joy * 0.012
  context.fillStyle = '#b3182b'
  context.beginPath()
  context.moveTo(-0.031 - joy * 0.008, -0.034)
  context.quadraticCurveTo(-0.012, -0.041, 0, -0.035)
  context.quadraticCurveTo(0.012, -0.041, 0.031 + joy * 0.008, -0.034)
  context.quadraticCurveTo(0, -0.018 + mouth * 1.4, -0.031 - joy * 0.008, -0.034)
  context.fill()
  // O chapéu de aba larga faz sombra nos olhos.
  context.fillStyle = 'rgba(40,14,8,0.32)'
  context.fillRect(-0.094, -0.175, 0.188, 0.05)
  context.translate(0, -0.165 - joy * 0.02)
  context.rotate(-0.11)
  const felt = context.createLinearGradient(-0.25, 0, 0.27, 0)
  felt.addColorStop(0, '#130f16')
  felt.addColorStop(0.6, '#33283a')
  felt.addColorStop(1, '#75607c')
  context.fillStyle = felt
  context.beginPath()
  context.moveTo(-0.105, 0)
  context.quadraticCurveTo(-0.11, -0.125, 0, -0.13)
  context.quadraticCurveTo(0.11, -0.125, 0.105, 0)
  context.fill()
  context.fillStyle = '#a3263a'
  polygon(context, [[-0.108, -0.045], [0.108, -0.045], [0.107, -0.008], [-0.107, -0.008]])
  context.fillStyle = felt
  context.beginPath()
  context.ellipse(0, 0.004, 0.255, 0.042, 0, 0, TAU)
  context.fill()
  context.strokeStyle = 'rgba(255,210,150,0.8)'
  context.lineWidth = 0.006
  context.beginPath()
  context.ellipse(0, 0.004, 0.255, 0.042, 0, -0.9, 0.5)
  context.stroke()
  context.fillStyle = '#c22d40'
  ;[[0, 0], [0.024, -0.014], [0.026, 0.014], [0.006, 0.024]].forEach(([dx, dy]) => {
    context.beginPath()
    context.arc(0.07 + dx, -0.032 + dy, 0.019, 0, TAU)
    context.fill()
  })
  context.restore()
  context.restore()

  // Os braços passam por cima do tampo.
  context.save()
  context.translate(x, y)
  context.scale(size, size)
  const glove = '#241a26'
  drawArm(context, -0.225, -0.31, [lerp(lerp(-0.1, -0.5 - beat * 0.2, talk), -2.5, joy), lerp(lerp(0.75, 0.4 - beat * 0.6, talk), 0.3, joy)], 0.2, 0.078, '#6b182a', glove, 'rgba(255,190,130,0.35)')
  const raise = Math.max(joy, 0.35 + Math.sin(time * 0.5) * 0.35)
  const [handX, handY] = drawArm(context, 0.225, -0.31, [lerp(0.35, 0.75, raise) + joy * 0.4, lerp(0.9, 2.15, raise) - joy * 0.7], 0.2, 0.08, '#a32a41', glove, 'rgba(255,214,160,0.8)')
  if (joy > 0.3) {
    context.globalAlpha = smoothstep((joy - 0.3) / 0.4)
    context.strokeStyle = '#ffe9bd'
    context.lineWidth = 0.008
    context.fillStyle = 'rgba(255,214,120,0.85)'
    context.beginPath()
    context.moveTo(handX - 0.065, handY - 0.17)
    context.quadraticCurveTo(handX, handY - 0.08, handX + 0.065, handY - 0.17)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(handX, handY - 0.12)
    context.lineTo(handX, handY)
    context.stroke()
  } else {
    context.strokeStyle = '#120d10'
    context.lineWidth = 0.013
    context.beginPath()
    context.moveTo(handX - 0.02, handY)
    context.lineTo(handX - 0.13, handY - 0.1)
    context.stroke()
    context.strokeStyle = '#fff3dc'
    context.lineWidth = 0.014
    context.beginPath()
    context.moveTo(handX - 0.13, handY - 0.1)
    context.lineTo(handX - 0.165, handY - 0.132)
    context.stroke()
    drawGlow(context, handX - 0.168, handY - 0.135, 0.05, '#ff7a30', 0.7 + Math.sin(time * 2) * 0.25)
  }
  context.restore()
  if (joy <= 0.3) {
    const emberX = x + (handX - 0.168) * size
    const emberY = y + (handY - 0.135) * size
    for (let index = 0; index < 9; index += 1) {
      const age = wrap(time * 0.22 + index / 9)
      drawGlow(context, emberX + Math.sin(age * 8 + index) * 14 * age * (size / 200), emberY - age * size * 0.75, size * (0.03 + age * 0.12), '#dcd0c0', Math.sin(age * Math.PI) * 0.3, false)
    }
  }
}

/* ── Sobre a mesa ─────────────────────────────────────────────────────────── */

function drawDesk(context: Context, art: Art, time: number, faces: ReadonlyArray<ReturnType<typeof createSprite>>, joy: number) {
  const unit = art.scale
  const px = (value: number) => art.x(value / 1672)
  const py = (value: number) => art.y(value / 941)
  // As cartas saem do monte uma a uma e viram no caminho.
  const deal = wrap(time / 7)
  for (let index = 0; index < 4; index += 1) {
    const out = smoothstep((deal - 0.06 - index * 0.1) / 0.12) * (1 - smoothstep((deal - 0.9) / 0.08))
    const cx = lerp(px(770), px(812 + index * 38), out)
    const cy = lerp(py(622), py(630 + (index % 2) * 5), out) - Math.sin(out * Math.PI) * 26 * unit
    context.save()
    context.translate(cx, cy)
    context.scale(1, 0.62)
    faces[(index + Math.floor(time / 7)) % 4](context, 0, 0, unit * 0.92, -0.12 + index * 0.09, 1, Math.max(0.12, Math.abs(Math.cos(out * Math.PI))))
    context.restore()
  }
  context.fillStyle = '#7a1c29'
  context.fillRect(px(752), py(606), 36 * unit, 26 * unit)
  context.fillStyle = '#f3e4c4'
  context.fillRect(px(752), py(632), 36 * unit, 7 * unit)

  context.fillStyle = '#8a6a34'
  context.beginPath()
  context.ellipse(px(905), py(664), 36 * unit, 11 * unit, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#e8c27a'
  context.beginPath()
  context.ellipse(px(905), py(660), 36 * unit, 10 * unit, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#3c2814'
  context.beginPath()
  context.ellipse(px(905), py(661), 27 * unit, 6.5 * unit, 0, 0, TAU)
  context.fill()
  context.strokeStyle = '#7b4a26'
  context.lineCap = 'round'
  context.lineWidth = 8 * unit
  context.beginPath()
  context.moveTo(px(938), py(650))
  context.lineTo(px(910), py(659))
  context.stroke()
  drawGlow(context, px(905), py(660), 16 * unit, '#ff6a24', 0.75 + Math.sin(time * 1.6) * 0.25)

  // Rosas no vaso, de onde caem as pétalas.
  const vaseX = px(1098)
  const vaseY = py(640)
  const sway = Math.sin(time * 0.8) * 0.03
  context.strokeStyle = '#3f6138'
  context.lineWidth = 4 * unit
  const roses = [[-46, -128, 21], [-14, -158, 25], [24, -146, 23], [52, -112, 20], [6, -112, 24]] as const
  context.beginPath()
  roses.forEach(([dx, dy]) => {
    context.moveTo(vaseX, vaseY - 40 * unit)
    context.quadraticCurveTo(vaseX + dx * 0.3 * unit, vaseY - 80 * unit, vaseX + (dx + sway * -dy) * unit, vaseY + dy * unit)
  })
  context.stroke()
  const glass = context.createLinearGradient(vaseX - 28 * unit, 0, vaseX + 28 * unit, 0)
  glass.addColorStop(0, '#f1cf92')
  glass.addColorStop(0.35, '#a3763a')
  glass.addColorStop(1, '#3e2814')
  context.fillStyle = glass
  context.beginPath()
  context.moveTo(vaseX - 17 * unit, vaseY - 78 * unit)
  context.quadraticCurveTo(vaseX - 12 * unit, vaseY - 58 * unit, vaseX - 30 * unit, vaseY - 30 * unit)
  context.quadraticCurveTo(vaseX - 28 * unit, vaseY + 2 * unit, vaseX, vaseY + 3 * unit)
  context.quadraticCurveTo(vaseX + 28 * unit, vaseY + 2 * unit, vaseX + 30 * unit, vaseY - 30 * unit)
  context.quadraticCurveTo(vaseX + 12 * unit, vaseY - 58 * unit, vaseX + 17 * unit, vaseY - 78 * unit)
  context.fill()
  roses.forEach(([dx, dy, radius], index) => {
    const x = vaseX + (dx + sway * -dy) * unit
    const y = vaseY + dy * unit
    const bloom = radius * unit * (1 + joy * 0.25)
    context.fillStyle = '#3f6138'
    context.beginPath()
    context.ellipse(x - bloom * 0.9, y + bloom * 0.8, bloom * 0.65, bloom * 0.28, 0.6, 0, TAU)
    context.fill()
    context.fillStyle = '#7d1220'
    context.beginPath()
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * TAU + index
      context.moveTo(x, y)
      context.arc(x + Math.cos(angle) * bloom * 0.45, y + Math.sin(angle) * bloom * 0.45, bloom * 0.62, 0, TAU)
    }
    context.fill()
    context.fillStyle = '#c22a3a'
    context.beginPath()
    context.arc(x - bloom * 0.12, y - bloom * 0.14, bloom * 0.62, 0, TAU)
    context.fill()
    context.strokeStyle = '#6e0f1b'
    context.lineWidth = bloom * 0.13
    context.beginPath()
    context.arc(x - bloom * 0.1, y - bloom * 0.1, bloom * 0.34, 0.4, 5)
    context.arc(x - bloom * 0.06, y - bloom * 0.08, bloom * 0.12, 5, 8.6)
    context.stroke()
  })
}

/** O gato na beira da mesa: rabo, orelhas, piscada e a patada de vez em quando. */
function drawCat(context: Context, x: number, y: number, size: number, time: number, joy: number, shrug: number) {
  const tail = Math.sin(time * 1.4)
  const look = Math.sin(time * 0.5) * 0.12
  const paw = Math.max(joy, smoothstep(Math.sin(time * 0.7) * 5 - 3.8))
  const hop = Math.abs(Math.sin(time * 6)) * joy * 0.12
  const fur = '#2b2730'
  const edge = 'rgba(255,196,124,0.9)'
  context.save()
  context.translate(x, y - hop * size)
  context.scale(size, size)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const tailPath = () => {
    context.beginPath()
    context.moveTo(-0.2, -0.05)
    context.bezierCurveTo(-0.5, 0.02, -0.5 - tail * 0.05, -0.3 - shrug * 0.2, -0.36 + tail * 0.1, -0.4 - shrug * 0.25)
    context.quadraticCurveTo(-0.27 + tail * 0.12, -0.46 - shrug * 0.25, -0.22 + tail * 0.17, -0.38 - shrug * 0.3)
  }
  context.strokeStyle = edge
  context.lineWidth = 0.098 + shrug * 0.1
  tailPath()
  context.stroke()
  context.strokeStyle = fur
  context.lineWidth = 0.082 + shrug * 0.1
  tailPath()
  context.stroke()
  const coat = context.createLinearGradient(-0.25, 0, 0.28, 0)
  coat.addColorStop(0, '#17141b')
  coat.addColorStop(0.6, '#38323d')
  coat.addColorStop(1, '#6e5c58')
  context.fillStyle = coat
  context.beginPath()
  context.moveTo(-0.2, 0.02)
  context.quadraticCurveTo(-0.33, -0.2, -0.15, -0.42)
  context.quadraticCurveTo(-0.05, -0.56, 0.08, -0.52)
  context.quadraticCurveTo(0.2, -0.36, 0.17, 0.02)
  context.fill()
  context.strokeStyle = edge
  context.lineWidth = 0.013
  context.beginPath()
  context.moveTo(0.12, -0.46)
  context.quadraticCurveTo(0.2, -0.3, 0.17, 0.01)
  context.stroke()
  context.fillStyle = '#efe3d2'
  context.beginPath()
  context.ellipse(0.09, -0.32, 0.055, 0.1, 0.1, 0, TAU)
  context.ellipse(0.03, 0.005, 0.055, 0.03, 0, 0, TAU)
  context.fill()
  context.strokeStyle = fur
  context.lineWidth = 0.075
  context.beginPath()
  context.moveTo(0.12, -0.25)
  context.lineTo(lerp(0.13, 0.3, paw), lerp(-0.1, -0.32 + Math.sin(time * 9) * 0.05, paw))
  context.lineTo(lerp(0.13, 0.38, paw), lerp(0, -0.45 + Math.sin(time * 9) * 0.08, paw))
  context.stroke()
  context.fillStyle = '#efe3d2'
  context.beginPath()
  context.arc(lerp(0.14, 0.39, paw), lerp(0.002, -0.46 + Math.sin(time * 9) * 0.08, paw), 0.042, 0, TAU)
  context.fill()

  context.translate(0.06, -0.6)
  context.rotate(look)
  context.fillStyle = coat
  context.beginPath()
  context.ellipse(0, 0, 0.165, 0.14, 0, 0, TAU)
  context.fill()
  ;[-1, 1].forEach((side) => {
    const twitch = side > 0 ? Math.max(0, Math.sin(time * 1.9) * 12 - 11) * 0.04 : 0
    context.fillStyle = fur
    polygon(context, [[side * 0.155, -0.04], [side * (0.14 + twitch), -0.235], [side * 0.025, -0.125]])
    context.fillStyle = '#b5736b'
    polygon(context, [[side * 0.13, -0.075], [side * (0.126 + twitch), -0.19], [side * 0.06, -0.12]])
  })
  context.strokeStyle = edge
  context.lineWidth = 0.013
  context.beginPath()
  context.arc(0, 0, 0.155, -0.9, 0.7)
  context.stroke()
  const blink = Math.sin(time * 1.1) > 0.97 ? 0.12 : 1
  ;[-0.062, 0.062].forEach((eye) => {
    context.fillStyle = '#ffd34d'
    context.beginPath()
    context.ellipse(eye, -0.012, 0.034, 0.032 * blink, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#120d10'
    context.beginPath()
    context.ellipse(eye + look * 0.06, -0.012, 0.01 + joy * 0.012, 0.027 * blink, 0, 0, TAU)
    context.fill()
  })
  context.fillStyle = '#efe3d2'
  context.beginPath()
  context.ellipse(-0.025, 0.066, 0.04, 0.03, 0, 0, TAU)
  context.ellipse(0.025, 0.066, 0.04, 0.03, 0, 0, TAU)
  context.fill()
  context.fillStyle = '#d98078'
  polygon(context, [[-0.018, 0.036], [0.018, 0.036], [0, 0.055]])
  context.strokeStyle = withAlpha('#fff0dc', 0.65)
  context.lineWidth = 0.006
  context.beginPath()
  ;[-1, 1].forEach((side) => {
    for (let whisker = -1; whisker <= 1; whisker += 1) {
      context.moveTo(side * 0.05, 0.062 + whisker * 0.012)
      context.lineTo(side * 0.23, 0.05 + whisker * 0.045)
    }
  })
  context.stroke()
  context.restore()
}

/** Naipes desenhados: copas, espadas, ouros e paus. */
function paintCard(context: Context, suit: number) {
  context.fillStyle = '#fff4dc'
  context.beginPath()
  context.rect(-18, -26, 36, 52)
  context.fill()
  context.strokeStyle = '#b99a68'
  context.lineWidth = 1.2
  context.stroke()
  context.fillStyle = suit % 2 ? '#201818' : '#b01f2d'
  const pip = (x: number, y: number, size: number) => {
    context.beginPath()
    if (suit === 0) {
      context.moveTo(x, y + size)
      context.bezierCurveTo(x - size * 1.8, y - size * 0.2, x - size * 0.7, y - size * 1.3, x, y - size * 0.4)
      context.bezierCurveTo(x + size * 0.7, y - size * 1.3, x + size * 1.8, y - size * 0.2, x, y + size)
    } else if (suit === 1) {
      context.moveTo(x, y - size)
      context.bezierCurveTo(x - size * 1.8, y + size * 0.3, x - size * 0.6, y + size, x, y + size * 0.4)
      context.bezierCurveTo(x + size * 0.6, y + size, x + size * 1.8, y + size * 0.3, x, y - size)
      context.rect(x - size * 0.16, y + size * 0.2, size * 0.32, size * 0.9)
    } else if (suit === 2) {
      context.moveTo(x, y - size * 1.1)
      context.lineTo(x + size * 0.8, y)
      context.lineTo(x, y + size * 1.1)
      context.lineTo(x - size * 0.8, y)
    } else {
      ;[[0, -0.5], [-0.5, 0.25], [0.5, 0.25]].forEach(([dx, dy]) => {
        context.moveTo(x + dx * size + size * 0.45, y + dy * size)
        context.arc(x + dx * size, y + dy * size, size * 0.45, 0, TAU)
      })
      context.rect(x - size * 0.16, y, size * 0.32, size)
    }
    context.fill()
  }
  pip(0, 0, 10)
  pip(-12, -19, 3.4)
  pip(12, 19, 3.4)
}
