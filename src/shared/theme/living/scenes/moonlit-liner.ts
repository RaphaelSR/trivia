import { POSES, blendPose, createFireworks, createSprite, drawFigure, drawGlow, drawWaterGlints, mapArt, withAlpha, type Pose } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, smoothstep, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Art = ReturnType<typeof mapArt>

const FOCUS = 0.36
const HORIZON = 0.717
const MOON = [0.683, 0.201] as const
/** Bocas das chaminés: u, v, tamanho. */
const FUNNELS = [[0.196, 0.222, 1], [0.157, 0.277, 0.8], [0.127, 0.32, 0.62], [0.108, 0.357, 0.5]] as const
/** Fileiras de janelas acesas: u inicial, u final, v inicial, v final, quantidade. */
const WINDOWS = [[0.2, 0.305, 0.518, 0.518, 9], [0.155, 0.38, 0.578, 0.574, 15], [0.285, 0.42, 0.62, 0.62, 9], [0.09, 0.355, 0.674, 0.667, 18], [0.065, 0.275, 0.7, 0.709, 16]] as const
/** Varais de lâmpadas entre chaminé, mastro e proa, em u e v. */
const STRINGS = [[0.215, 0.33, 0.338, 0.36, 0.05], [0.341, 0.36, 0.468, 0.615, 0.05], [0.341, 0.42, 0.215, 0.45, 0.035]] as const
/** Casais no convés: u, v dos pés e altura em pixels da pintura. */
const DANCERS = [[0.268, 0.634, 48], [0.305, 0.634, 50], [0.355, 0.634, 52], [0.4, 0.634, 52], [0.43, 0.634, 52], [0.2, 0.487, 38], [0.235, 0.487, 38], [0.305, 0.5, 38]] as const
const WARM = '#ffb65c'

/** Transatlântico ao luar: festa no convés, bote a remo, golfinhos, baleia, aurora e sinalizadores. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const stars = Array.from({ length: 80 }, () => ({ x: random(), y: random() * 0.5, phase: random() * TAU, size: 0.7 + random() * 1.3 }))
    const spray = Array.from({ length: 34 }, () => ({ at: random(), phase: random(), size: 1.5 + random() * 3.5, lift: 0.5 + random() * 0.8 }))
    const fireworks = createFireworks(random, ['#ffd27a', '#ff6b5e', '#f4f8ff', '#8fd6ff'])
    const flares: Array<{ x: number; age: number; color: string; peak: number; lean: number }> = []
    const curtain = createSprite(40, 300, (context) => {
      const gradient = context.createLinearGradient(0, -150, 0, 150)
      gradient.addColorStop(0, 'rgba(150,90,255,0)')
      gradient.addColorStop(0.35, 'rgba(120,110,255,0.26)')
      gradient.addColorStop(0.75, 'rgba(70,240,190,0.5)')
      gradient.addColorStop(0.93, 'rgba(150,255,215,0.62)')
      gradient.addColorStop(1, 'rgba(120,255,205,0)')
      context.fillStyle = gradient
      context.fillRect(-20, -150, 40, 300)
      const soft = context.createLinearGradient(-20, 0, 20, 0)
      ;[0, 0.12, 0.5, 0.88, 1].forEach((offset, index) => soft.addColorStop(offset, `rgba(0,0,0,${[0, 0.1, 1, 0.1, 0][index]})`))
      context.globalCompositeOperation = 'destination-in'
      context.fillStyle = soft
      context.fillRect(-20, -150, 40, 300)
    }, 1)
    const searchlight = createSprite(100, 400, (context) => {
      for (let index = 0; index < 10; index += 1) {
        const spread = 1 - index / 10
        const gradient = context.createLinearGradient(0, -200, 0, 200)
        gradient.addColorStop(0, 'rgba(255,240,205,0.13)')
        gradient.addColorStop(1, 'rgba(255,240,205,0)')
        context.fillStyle = gradient
        context.beginPath()
        context.moveTo(-3, -200)
        context.lineTo(3, -200)
        context.lineTo(50 * spread, 200)
        context.lineTo(-50 * spread, 200)
        context.fill()
      }
    }, 1)

    let time = 0
    let energy = 0
    let party = 0
    let sinceWrong = 99
    let sinceCorrect = 99
    let sinceOpen = 99
    let volleys = 0
    let nextVolley = 0
    let nextHorn = 14
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        sinceWrong += delta
        sinceCorrect += delta
        sinceOpen += delta
        energy *= Math.exp(-0.3 * delta)
        party += (energy - party) * (1 - Math.exp(-7 * delta))
        nextVolley -= delta
        nextHorn -= delta
        if (nextHorn <= 0) {
          nextHorn = 26 + random() * 14
          emitAudioEvent?.({ cue: 'deck-swell', x: 0.3, intensity: 0.4 })
        }
        if (volleys > 0 && nextVolley <= 0 && current) {
          volleys -= 1
          nextVolley = 0.4
          const { width, height } = current
          fireworks.launch(width * (0.3 + random() * 0.66), height * 0.72, height * (0.08 + random() * 0.26), 150 + random() * 80)
        }
        for (let index = flares.length - 1; index >= 0; index -= 1) {
          flares[index].age += delta
          if (flares[index].age > 6.5) flares.splice(index, 1)
        }
        fireworks.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') sinceOpen = 0
        if (moment === 'wrong') {
          sinceWrong = 0
          emitAudioEvent?.({ cue: 'ice-crack', x: 0.82, intensity: 0.5 })
        }
        if (moment === 'correct' || moment === 'game-end') {
          const grand = moment === 'game-end'
          energy = 1
          sinceCorrect = 0
          volleys = grand ? 18 : 7
          nextVolley = 0.5
          const colors = ['#ff5a4a', '#ffd06a', '#ff5a4a', '#a8e6ff', '#ffd06a']
          for (let index = 0; index < (grand ? 5 : 3); index += 1) {
            flares.push({ x: grand ? 0.12 + index * 0.19 : 0.2 + index * 0.3, age: -index * 0.25, color: colors[index], peak: 0.16 + random() * 0.14, lean: random() - 0.5 })
          }
          emitAudioEvent?.({ cue: 'flare', x: 0.5, intensity: 0.6 })
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const art = mapArt(viewport, FOCUS)

        stars.slice(0, Math.round(stars.length * viewport.density)).forEach((star) => {
          const light = 0.35 + Math.sin(time * 1.6 + star.phase) * 0.35
          if (star.x < 0.38 && star.y > 0.22) return
          context.fillStyle = `rgba(220,235,255,${light})`
          context.beginPath()
          context.arc(star.x * width, star.y * height, star.size * (0.7 + light * 0.6), 0, TAU)
          context.fill()
        })
        drawAurora(context, viewport, art, curtain, time, party)
        drawShootingStars(context, viewport, time, sinceOpen, scale)
        drawGlow(context, art.x(MOON[0]), art.y(MOON[1]), (230 + Math.sin(time * 0.5) * 22) * art.scale, '#a9cdf5', 0.42)

        const sweep = Math.sin(time * 0.27 + 0.6)
        const lampX = art.x(0.255)
        const lampY = art.y(0.45)
        const reach = (Math.max(width, height) * 1.15) / 400
        const angle = -1.28 + sweep * 0.36
        searchlight(context, lampX - Math.sin(angle) * reach * 200, lampY + Math.cos(angle) * reach * 200, reach, angle, 0.8, 0.75)
        drawGlow(context, lampX, lampY, 52 * art.scale, '#fff1c9', 0.95)

        drawSmoke(context, art, time, party)
        drawIce(context, art, time, sinceWrong, sweep)
        drawWaterGlints(context, art.x(0.565), art.y(HORIZON), art.x(0.775) - art.x(0.565), height, time * 1.4, '#e3f1ff', 1.25)
        drawWaterGlints(context, art.x(0.05), art.y(0.8), art.x(0.42) - art.x(0.05), height, time * 1.2, '#ffb25a', 0.8 + party * 0.5)
        drawShipLights(context, art, time, party)
        drawDeckParty(context, art, time, party)
        drawBowWave(context, art, spray, time)
        drawWhaleTail(context, viewport, time, scale)
        fireworks.draw(context)
        flares.forEach((flare) => drawFlare(context, viewport, flare, time, scale))

        drawSwell(context, viewport, art, 0, time, scale)
        drawDolphins(context, viewport, time, sinceCorrect, scale)
        drawSwell(context, viewport, art, 1, time, scale)
        drawBoat(context, viewport, time, party, sinceWrong, scale)
        drawSwell(context, viewport, art, 2, time, scale)
      },
    }
  },
}

function drawAurora(context: Context, { width, height, density }: LivingSceneViewport, art: Art, curtain: ReturnType<typeof createSprite>, time: number, party: number) {
  const left = Math.max(-20, art.x(0.35))
  const span = width + 40 - left
  const columns = Math.round(54 * (0.4 + density * 0.6))
  const step = span / columns
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let ribbon = 0; ribbon < 2; ribbon += 1) {
    for (let index = 0; index <= columns; index += 1) {
      const u = index / columns
      const fold = Math.sin(u * 7 + time * 0.24 + ribbon * 2) + Math.sin(u * 15 - time * 0.4 + ribbon) * 0.4
      const base = height * (0.4 - ribbon * 0.13 + fold * 0.045 - u * 0.05)
      const tall = (height * (0.27 + Math.sin(u * 23 + time * 0.8 + ribbon) * 0.05)) / 300
      const shimmer = 0.34 + Math.sin(u * 31 - time * 1.1) * 0.14 + Math.sin(u * 9 + time * 0.5) * 0.14
      const edge = smoothstep(u * 5)
      curtain(context, left + u * span, base - tall * 150, tall, 0, Math.max(0, shimmer) * edge * (0.6 + party * 0.5), (step * 4.2) / 40 / tall)
    }
  }
  context.restore()
}

function drawShootingStars(context: Context, { width, height }: LivingSceneViewport, time: number, sinceOpen: number, scale: number) {
  const streak = (progress: number, x: number, y: number) => {
    if (progress <= 0 || progress >= 1) return
    const headX = x * width + progress * width * 0.34
    const headY = y * height + progress * height * 0.2
    const long = 190 * scale * Math.sin(progress * Math.PI)
    const gradient = context.createLinearGradient(headX, headY, headX - long, headY - long * 0.34)
    gradient.addColorStop(0, `rgba(255,255,255,${Math.sin(progress * Math.PI)})`)
    gradient.addColorStop(1, 'rgba(170,210,255,0)')
    context.strokeStyle = gradient
    context.lineCap = 'round'
    context.lineWidth = 3 * scale
    context.beginPath()
    context.moveTo(headX, headY)
    context.lineTo(headX - long, headY - long * 0.34)
    context.stroke()
    drawGlow(context, headX, headY, 22 * scale, '#dcecff', Math.sin(progress * Math.PI))
  }
  const turn = time / 8.5
  const cycle = Math.floor(turn)
  streak((turn - cycle) * 7, 0.3 + wrap(cycle * 0.37) * 0.4, 0.04 + wrap(cycle * 0.61) * 0.14)
  streak(sinceOpen / 1.1, 0.42, 0.05)
}

function drawSmoke(context: Context, art: Art, time: number, party: number) {
  FUNNELS.forEach(([u, v, size], funnel) => {
    for (let index = 0; index < 9; index += 1) {
      const age = wrap(time * 0.085 * (1 + party * 0.4) + index / 9 + funnel * 0.21)
      const x = u - age * 0.17 - age ** 2 * 0.06 + Math.sin(age * 9 + funnel + index) * 0.008
      const y = v - (age ** 0.75) * 0.25
      const radius = (34 + age * 150) * size * art.scale
      const fade = Math.sin(age ** 0.6 * Math.PI)
      drawGlow(context, art.x(x), art.y(y), radius, '#52637a', fade * 0.55, false)
      drawGlow(context, art.x(x + 0.008), art.y(y - 0.012), radius * 0.6, '#9db4cf', fade * 0.2, false)
      if (age < 0.16) drawGlow(context, art.x(x), art.y(y), radius * 0.8, '#ff9a4a', (0.16 - age) * 2.6)
    }
  })
}

function drawShipLights(context: Context, art: Art, time: number, party: number) {
  WINDOWS.forEach(([fromU, toU, fromV, toV, count], row) => {
    for (let index = 0; index < count; index += 1) {
      const at = index / (count - 1)
      // Uma onda de luz corre pelas janelas, mais forte na comemoração.
      const wave = Math.max(0, Math.sin(time * (1.1 + party * 2) - at * 6 + row * 1.3)) ** 2
      const light = 0.2 + Math.sin(time * 0.9 + index * 2.7 + row) * 0.08 + wave * (0.16 + party * 0.45)
      drawGlow(context, art.x(lerp(fromU, toU, at)), art.y(lerp(fromV, toV, at)), (row > 2 ? 15 : 25) * art.scale, WARM, light)
    }
  })
  drawGlow(context, art.x(0.25), art.y(0.57), 330 * art.scale, '#ff9b45', 0.16 + Math.sin(time * 0.8) * 0.03 + party * 0.2)
  const colors = ['#ffd889', '#ffb35c', '#ffe9bd']
  STRINGS.forEach(([fromU, fromV, toU, toV, sag], cord) => {
    const swing = Math.sin(time * 0.9 + cord * 2)
    context.strokeStyle = 'rgba(20,16,18,0.8)'
    context.lineWidth = 1.6 * art.scale
    context.beginPath()
    for (let index = 0; index <= 16; index += 1) {
      const at = index / 16
      const x = art.x(lerp(fromU, toU, at) + Math.sin(at * Math.PI) * swing * 0.004)
      const y = art.y(lerp(fromV, toV, at) + Math.sin(at * Math.PI) * (sag + swing * 0.005))
      if (index) context.lineTo(x, y)
      else context.moveTo(x, y)
    }
    context.stroke()
    for (let index = 1; index < 16; index += 1) {
      const at = index / 16
      const x = art.x(lerp(fromU, toU, at) + Math.sin(at * Math.PI) * swing * 0.004)
      const y = art.y(lerp(fromV, toV, at) + Math.sin(at * Math.PI) * (sag + swing * 0.005)) + 4 * art.scale
      const light = 0.62 + Math.sin(time * (1.5 + party * 4) + index * 1.9 + cord) * 0.3
      drawGlow(context, x, y, 21 * art.scale, colors[index % 3], light)
      context.fillStyle = withAlpha('#fff3d2', 0.6 + light * 0.4)
      context.beginPath()
      context.arc(x, y, 3.1 * art.scale, 0, TAU)
      context.fill()
    }
  })
  drawGlow(context, art.x(0.3405), art.y(0.275), 44 * art.scale, '#fff0cf', 0.6 + Math.sin(time * 1.3) * 0.2)
}

function drawDeckParty(context: Context, art: Art, time: number, party: number) {
  const beat = time * 2.6
  DANCERS.forEach(([u, v, tall], index) => {
    const size = tall * art.scale * 1.12
    const phase = beat + index * 1.3
    const step = Math.sin(phase)
    const facing = Math.sin(phase * 0.5) > 0 ? 1 : -1
    const x = art.x(u) + step * size * 0.16
    const y = art.y(v) - Math.max(0, Math.sin(beat * 2 + index)) * party * size * 0.22
    const lead: Pose = blendPose({ lean: 0.05, hip: 0, armL: [1.35, 0.4], armR: [1.1, 0.8], legL: [0.2 + step * 0.3, -0.1], legR: [-0.2 + step * 0.2, -0.1] }, POSES.cheer, party)
    const follow: Pose = blendPose({ lean: 0.03 - Math.max(0, step) * 0.3, hip: 0, armL: [1.5, 0.3], armR: [1.2, 0.6], legL: [0.12 - step * 0.3, -0.1], legR: [-0.2 - step * 0.2, -0.2] }, POSES.cheer, party)
    const gown = ['#b8323f', '#e7d7bd', '#3d7f8f', '#c98a35'][index % 4]
    drawFigure(context, x + facing * size * 0.19, y, size * 0.94, follow, { skin: '#d9a47c', hair: '#3a1d12', shirt: gown, shorts: gown, socks: gown, sleeve: 'short' }, -facing)
    context.fillStyle = gown
    context.beginPath()
    context.moveTo(x + facing * size * 0.15, y - size * 0.52)
    context.lineTo(x + facing * size * 0.24, y - size * 0.52)
    context.lineTo(x + facing * size * (0.36 + step * 0.07), y - size * 0.07)
    context.lineTo(x + facing * size * (0.05 + step * 0.07), y - size * 0.07)
    context.fill()
    drawFigure(context, x - facing * size * 0.1, y, size, lead, { skin: '#c98f66', hair: '#120d0c', shirt: '#0d1018', shorts: '#0d1018', socks: '#0d1018', sleeve: 'long' }, facing)
  })
}

function drawBowWave(context: Context, art: Art, spray: ReadonlyArray<{ at: number; phase: number; size: number; lift: number }>, time: number) {
  for (let index = 0; index < 44; index += 1) {
    const at = wrap(index / 44 + time * 0.035)
    const churn = Math.sin(index * 7.3 + time * 2.4)
    const x = art.x(0.432 - at * 0.37)
    const y = art.y(0.812 - at * 0.062 + (index % 3) * 0.006 + churn * 0.003)
    drawGlow(context, x, y, (15 + (index % 4) * 6 + churn * 3) * (1.15 - at * 0.6) * art.scale, '#dcebf7', Math.sin(at * Math.PI) ** 0.4 * 0.5, false)
  }
  const plunge = 0.75 + Math.sin(time * 0.9) * 0.25
  spray.forEach((drop) => {
    const age = wrap(time * 0.75 + drop.phase)
    const along = drop.at ** 2
    const x = 0.43 - along * 0.13 + (drop.at < 0.4 ? age * 0.025 : -age * 0.03)
    const y = 0.808 - along * 0.026 - (age - age ** 2) * 0.16 * drop.lift * plunge
    context.fillStyle = `rgba(232,244,255,${(1 - age) * 0.75})`
    context.beginPath()
    context.arc(art.x(x), art.y(y), drop.size * (0.7 + age) * art.scale, 0, TAU)
    context.fill()
  })
}

/** Brilho no iceberg, foca no bloco de gelo e o pedaço que se solta no erro. */
function drawIce(context: Context, art: Art, time: number, sinceWrong: number, sweep: number) {
  const lit = Math.max(0, 1 - Math.abs(sweep + 0.42) * 3)
  drawGlow(context, art.x(0.83), art.y(0.62), 190 * art.scale, '#bfe2ff', 0.13 + Math.sin(time * 0.6) * 0.03 + lit * 0.3)
  for (let index = 0; index < 9; index += 1) {
    const light = Math.max(0, Math.sin(time * 1.1 + index * 2.4)) ** 6
    const x = art.x(0.775 + ((index * 37) % 100) * 0.00125)
    const y = art.y(0.56 + ((index * 53) % 100) * 0.0014)
    drawGlow(context, x, y, 24 * art.scale, '#eef9ff', light)
    context.strokeStyle = `rgba(255,255,255,${light})`
    context.lineWidth = 1.5 * art.scale
    context.beginPath()
    context.moveTo(x - 11 * art.scale * light, y)
    context.lineTo(x + 11 * art.scale * light, y)
    context.moveTo(x, y - 11 * art.scale * light)
    context.lineTo(x, y + 11 * art.scale * light)
    context.stroke()
  }
  const fall = sinceWrong / 1.1
  if (fall < 1) {
    context.save()
    context.translate(art.x(0.772 - fall * 0.018), art.y(lerp(0.6, 0.745, fall ** 2)))
    context.rotate(-fall * 1.9)
    context.scale(art.scale, art.scale)
    context.fillStyle = '#cfe4f4'
    context.beginPath()
    context.moveTo(-26, -34)
    context.lineTo(14, -40)
    context.lineTo(28, 6)
    context.lineTo(8, 38)
    context.lineTo(-22, 24)
    context.fill()
    context.fillStyle = '#87abc9'
    context.beginPath()
    context.moveTo(14, -40)
    context.lineTo(28, 6)
    context.lineTo(8, 38)
    context.lineTo(2, -4)
    context.fill()
    context.restore()
  }
  splash(context, art.x(0.752), art.y(0.75), 120 * art.scale, (sinceWrong - 1) / 1.5)

  const hide = smoothstep(sinceWrong / 0.3) * (1 - smoothstep((sinceWrong - 2) / 0.8))
  const look = Math.sin(time * 0.7)
  context.save()
  context.translate(art.x(0.881), art.y(0.89) + Math.sin(time * 1.1) * 3 * art.scale)
  context.scale(art.scale * 1.25, art.scale * 1.25)
  const headY = lerp(-33 - look * 3, -13, hide)
  const flick = Math.max(0, Math.sin(time * 2.4)) * 8
  const fur = context.createLinearGradient(0, headY - 14, 0, 8)
  fur.addColorStop(0, '#8fa6ba')
  fur.addColorStop(0.45, '#4d6378')
  fur.addColorStop(1, '#263647')
  context.fillStyle = fur
  context.beginPath()
  context.moveTo(-37, headY + 1)
  context.quadraticCurveTo(-34, headY - 14, -18, headY - 13)
  context.quadraticCurveTo(-2, headY - 11, 6, -23)
  context.quadraticCurveTo(34, -22, 56, -5)
  context.quadraticCurveTo(66, -9 - flick, 76, -11 - flick)
  context.quadraticCurveTo(72, -2, 78, 5)
  context.quadraticCurveTo(66, 5, 56, 3)
  context.quadraticCurveTo(12, 11, -22, 5)
  context.quadraticCurveTo(-31, -4, -29, headY + 10)
  context.quadraticCurveTo(-36, headY + 9, -37, headY + 1)
  context.fill()
  context.fillStyle = '#2b3d4f'
  context.beginPath()
  context.ellipse(-9, 3, 17, 5.5, 0.35 + look * 0.15, 0, TAU)
  context.fill()
  context.fillStyle = '#0a1018'
  context.beginPath()
  context.arc(-26, headY - 4, 2.3, 0, TAU)
  context.arc(-36, headY, 2.4, 0, TAU)
  context.fill()
  context.restore()
}

/** Coroa de água; `progress` de 0 a 1. */
function splash(context: Context, x: number, y: number, size: number, progress: number) {
  if (progress <= 0 || progress >= 1) return
  context.fillStyle = `rgba(226,241,255,${(1 - progress) * 0.85})`
  context.beginPath()
  for (let index = 0; index < 26; index += 1) {
    const side = (index / 25 - 0.5) * 2
    const lift = (1.15 - Math.abs(side) * 0.6 + ((index * 7) % 5) * 0.13) * size
    const px = x + side * size * (0.25 + progress * 0.7)
    const py = y - lift * 4 * (progress * 0.9) * (1 - progress)
    const radius = size * 0.026 * (1 + ((index * 3) % 4) * 0.4) * (1 - progress * 0.5)
    context.moveTo(px + radius, py)
    context.arc(px, py, radius, 0, TAU)
  }
  context.fill()
  context.strokeStyle = `rgba(214,234,250,${(1 - progress) * 0.6})`
  context.lineWidth = size * 0.035
  context.beginPath()
  context.ellipse(x, y, size * (0.2 + progress * 0.9), size * (0.04 + progress * 0.14), 0, 0, TAU)
  context.stroke()
}

/** A baleia sopra, mostra a cauda e mergulha. */
function drawWhaleTail(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  const turn = (time + 13) / 19
  const cycle = Math.floor(turn)
  const age = (turn - cycle) * 19
  if (age > 7.4) return
  const x = width * [0.6, 0.86, 0.72][cycle % 3]
  const y = height * 0.835
  const size = 120 * scale
  const blow = age / 2.4
  if (blow < 1) {
    for (let index = 0; index < 8; index += 1) {
      const at = clamp(blow * 1.5 - index * 0.06)
      drawGlow(context, x - size * 0.9 + (index - 4) * at * 7 * scale, y - at * size * (0.5 + index * 0.1), (12 + at * 30) * scale, '#cfe6fa', Math.sin(at * Math.PI) * 0.7, false)
    }
  }
  const lift = Math.sin(clamp((age - 1.6) / 5.2) * Math.PI)
  if (lift <= 0) return
  const curl = Math.cos(clamp((age - 1.6) / 5.2) * Math.PI)
  context.save()
  context.beginPath()
  context.rect(x - size * 2, y - size * 3, size * 4, size * 3)
  context.clip()
  context.translate(x, y + size * 1.35 * (1 - lift ** 0.7))
  context.rotate(curl * 0.16)
  const skin = context.createLinearGradient(-size, 0, size, 0)
  skin.addColorStop(0, '#2c4a66')
  skin.addColorStop(0.5, '#12263a')
  skin.addColorStop(1, '#0a1826')
  context.fillStyle = skin
  const dip = curl * size * 0.22
  context.beginPath()
  context.moveTo(-size * 0.62, size * 0.4)
  context.quadraticCurveTo(-size * 0.16, -size * 0.1, -size * 0.1, -size * 0.76)
  context.bezierCurveTo(-size * 0.3, -size * 1.02, -size * 0.74, -size * 1.05 + dip, -size * 1.02, -size * 0.8 + dip)
  context.bezierCurveTo(-size * 0.78, -size * 1.26 + dip, -size * 0.3, -size * 1.34, 0, -size * 1.02)
  context.bezierCurveTo(size * 0.3, -size * 1.34, size * 0.78, -size * 1.26 + dip, size * 1.02, -size * 0.8 + dip)
  context.bezierCurveTo(size * 0.74, -size * 1.05 + dip, size * 0.3, -size * 1.02, size * 0.1, -size * 0.76)
  context.quadraticCurveTo(size * 0.16, -size * 0.1, size * 0.62, size * 0.4)
  context.fill()
  context.strokeStyle = 'rgba(190,222,248,0.6)'
  context.lineWidth = 2.2 * scale
  context.beginPath()
  context.moveTo(-size * 1.02, -size * 0.8 + dip)
  context.bezierCurveTo(-size * 0.78, -size * 1.26 + dip, -size * 0.3, -size * 1.34, 0, -size * 1.02)
  context.bezierCurveTo(size * 0.3, -size * 1.34, size * 0.78, -size * 1.26 + dip, size * 1.02, -size * 0.8 + dip)
  context.stroke()
  context.fillStyle = 'rgba(200,226,248,0.35)'
  for (let index = 0; index < 7; index += 1) {
    const drip = wrap(time * 0.9 + index * 0.37)
    context.fillRect((index / 6 - 0.5) * size * 1.6, -size * 0.85 + drip * size * 0.9, 2.4 * scale, 13 * scale * (1 - drip))
  }
  context.restore()
  splash(context, x, y, size * 1.1, (age - 1.6) / 1.5)
  splash(context, x, y, size * 1.5, (age - 6) / 1.4)
}

function swellY(x: number, layer: number, time: number, height: number, scale: number) {
  const reach = [300, 420, 600][layer] * scale
  const phase = (x / reach) * TAU - time * [0.75, 0.95, 1.15][layer] + layer * 2
  return height * [0.868, 0.918, 0.968][layer] + (Math.sin(phase) + Math.sin(phase * 2 + 1.2) * 0.3) * [8, 13, 19][layer] * scale
}

/** Ondas da frente, cada fileira mais alta e mais rápida que a anterior. */
function drawSwell(context: Context, { width, height }: LivingSceneViewport, art: Art, layer: number, time: number, scale: number) {
  const step = 14 * scale
  const trace = (offset: number) => {
    context.beginPath()
    for (let x = -step; x <= width + step; x += step) context.lineTo(x, swellY(x, layer, time, height, scale) + offset)
  }
  trace(0)
  context.lineTo(width + step, height + 4)
  context.lineTo(-step, height + 4)
  const water = context.createLinearGradient(0, height * (0.85 + layer * 0.05), 0, height)
  water.addColorStop(0, ['rgba(20,46,74,0.62)', 'rgba(14,35,58,0.82)', 'rgba(8,23,41,0.94)'][layer])
  water.addColorStop(1, 'rgba(4,12,24,0.96)')
  context.fillStyle = water
  context.fill()
  const shine = context.createLinearGradient(0, 0, width, 0)
  const moon = clamp(art.x(MOON[0]) / width, 0.05, 0.95)
  shine.addColorStop(0, 'rgba(255,184,104,0.36)')
  shine.addColorStop(moon * 0.55, 'rgba(120,164,204,0.32)')
  shine.addColorStop(moon, 'rgba(222,240,255,0.75)')
  shine.addColorStop(1, 'rgba(120,164,204,0.4)')
  context.strokeStyle = shine
  context.lineCap = 'round'
  context.lineWidth = (1.6 + layer * 0.7) * scale
  trace(0)
  context.stroke()
  context.setLineDash([60 * scale, 34 * scale, 22 * scale, 70 * scale])
  for (let line = 1; line < 4; line += 1) {
    context.globalAlpha = 0.5 / line
    context.lineDashOffset = -(time * (34 + layer * 20) + line * 57) * scale
    trace(line * (9 + layer * 3) * scale)
    context.stroke()
  }
  context.globalAlpha = 1
  context.setLineDash([])
}

/** O corpo segue a curva do salto: cada ponto é a trajetória um pouco antes. */
function drawDolphins(context: Context, { width, height }: LivingSceneViewport, time: number, sinceCorrect: number, scale: number) {
  const pod = (age: number, startX: number, direction: number, count: number) => {
    for (let index = 0; index < count; index += 1) {
      const local = age - index * 0.34
      if (local < 0 || local > 5.4) continue
      const hop = local / 1.8
      const leap = Math.floor(hop)
      const progress = (hop - leap) * 1.5
      const size = (120 + (index % 2) * 22) * scale
      const distance = 270 * scale
      const originX = startX + direction * (leap * distance * 1.25 - index * 62 * scale)
      const surface = height * (0.885 + (index % 3) * 0.012)
      const jump = height * (0.2 + (index % 2) * 0.05)
      const path = (at: number) => [originX + direction * at * distance, surface - Math.sin(at * Math.PI) * jump + (at < 0 || at > 1 ? Math.abs(at < 0 ? at : at - 1) * 60 * scale : 0)] as const
      if (progress < 1.3) drawDolphin(context, path, progress, size, Math.hypot(distance, Math.PI * jump * Math.cos(clamp(progress) * Math.PI)), surface)
      splash(context, originX, surface, 62 * scale, progress / 0.55)
      splash(context, originX + direction * distance, surface, 76 * scale, (progress - 0.94) / 0.55)
    }
  }
  const turn = (time + 8) / 15
  const cycle = Math.floor(turn)
  const direction = cycle % 2 ? -1 : 1
  pod((turn - cycle) * 15, width * (direction > 0 ? 0.42 : 0.94), direction, 3)
  pod(sinceCorrect, width * 0.04, 1, 4)
  pod(sinceCorrect - 0.25, width * 0.98, -1, 4)
}

function drawDolphin(context: Context, path: (at: number) => readonly [number, number], progress: number, size: number, pace: number, surface: number) {
  const long = (size / pace) * 1.1
  const upper: Array<readonly [number, number]> = []
  const lower: Array<readonly [number, number]> = []
  let fin: ReadonlyArray<readonly [number, number]> = []
  let flipper: ReadonlyArray<readonly [number, number]> = []
  let fluke: ReadonlyArray<readonly [number, number]> = []
  let eye: readonly [number, number] = [0, 0]
  for (let index = 0; index <= 12; index += 1) {
    const u = index / 12
    const at = progress - 0.12 - u * long + long * 0.5
    const [x, y] = path(at)
    const [nextX, nextY] = path(at + 0.02)
    const norm = Math.hypot(nextX - x, nextY - y) || 1
    const forwardX = (nextX - x) / norm
    const forwardY = (nextY - y) / norm
    // O dorso fica sempre do lado de fora da curva.
    const flip = forwardX < 0 ? -1 : 1
    const upX = forwardY * flip
    const upY = -forwardX * flip
    const put = (up: number, forward: number) => [x + (upX * up + forwardX * forward) * size, y + (upY * up + forwardY * forward) * size] as const
    const girth = u < 0.14 ? 0.022 + u * 0.32 : 0.135 * Math.cos(((u - 0.32) / 0.7) * 1.45) ** 0.9
    const half = Math.max(0.018, Number.isNaN(girth) ? 0 : girth)
    upper.push(put(half * 1.05, 0))
    lower.unshift(put(-half, 0))
    if (index === 5) fin = [put(half, 0.09), put(half + 0.15, -0.1), put(half * 0.9, -0.07)]
    if (index === 4) flipper = [put(-half * 0.6, 0.06), put(-half - 0.13, -0.12), put(-half * 0.7, -0.04)]
    if (index === 12) fluke = [put(0.01, 0.05), put(0.13, -0.13), put(0.01, -0.07), put(-0.11, -0.13)]
    if (index === 2) eye = put(0.012, 0)
  }
  const shape = (points: ReadonlyArray<readonly [number, number]>) => {
    context.beginPath()
    points.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
    context.fill()
  }
  context.save()
  context.beginPath()
  context.rect(-9999, -9999, 19998, 9999 + surface)
  context.clip()
  context.fillStyle = '#14293d'
  shape(fin)
  shape(fluke)
  context.fillStyle = '#1f3d57'
  shape([...upper, ...lower])
  context.fillStyle = 'rgba(170,200,224,0.42)'
  const middle = lower.map(([x, y], index) => {
    const [topX, topY] = upper[upper.length - 1 - index]
    return [lerp(x, topX, 0.3), lerp(y, topY, 0.3)] as const
  })
  shape([...lower.slice(2, 12), ...middle.slice(2, 12).reverse()])
  context.fillStyle = '#12263a'
  shape(flipper)
  context.strokeStyle = 'rgba(205,230,252,0.8)'
  context.lineWidth = size * 0.014
  context.lineJoin = 'round'
  context.beginPath()
  upper.forEach(([x, y]) => context.lineTo(x, y))
  context.stroke()
  context.fillStyle = '#050b12'
  context.beginPath()
  context.arc(eye[0], eye[1], size * 0.014, 0, TAU)
  context.fill()
  context.restore()
}

/** Bote a remo com lanterna: rema, balança e o vigia acena. */
function drawBoat(context: Context, { width, height }: LivingSceneViewport, time: number, party: number, sinceWrong: number, scale: number) {
  const size = 250 * scale
  const turn = (time + 29) / 74
  const cycle = Math.floor(turn)
  const facing = cycle % 2 ? 1 : -1
  const travel = lerp(-size, width + size, turn - cycle)
  const x = facing > 0 ? travel : width - travel
  const front = swellY(x + size * 0.3, 1, time, height, scale)
  const back = swellY(x - size * 0.3, 1, time, height, scale)
  const scare = Math.exp(-sinceWrong * 0.9)
  const row = time * 2.1
  const pull = Math.sin(row)
  context.save()
  context.translate(x, (front + back) / 2 + 4 * scale)
  context.rotate(Math.atan2(front - back, size * 0.6) + Math.sin(sinceWrong * 7) * scare * 0.13)
  context.scale(facing, 1)
  drawGlow(context, size * 0.36, -size * 0.3, size * 0.75, '#ffb052', 0.55 + Math.sin(time * 3.1) * 0.05)

  const seated: Pose = { lean: -pull * 0.3 - 0.05, hip: 0, armL: [1.35 + pull * 0.12, 0.3 - pull * 0.55], armR: [1.35 + pull * 0.12, 0.3 - pull * 0.55], legL: [1.35, -0.75], legR: [1.25, -0.7] }
  const lady: Pose = blendPose({ lean: 0.05, hip: 0, armL: [0.7, 0.9], armR: [0.6, 0.9], legL: [1.4, -1.3], legR: [1.3, -1.3] }, { lean: -0.05, hip: 0, armL: [2.6, 0.3 + Math.sin(time * 9) * 0.3], armR: [2.8, -0.2], legL: [1.4, -1.3], legR: [1.3, -1.3] }, party)
  const wave = 2.35 + Math.sin(time * 5) * 0.3
  const watch: Pose = blendPose({ lean: 0.06, hip: 0, armL: [1.5, 0.35], armR: [-0.2, 0.3], legL: [0.24, -0.1], legR: [-0.24, 0] }, { lean: -0.05, hip: 0, armL: [1.7, 0.3], armR: [wave, 0.35], legL: [0.24, -0.1], legR: [-0.24, 0] }, Math.max(party, smoothstep(Math.sin(time * 0.4) * 3 - 1.6)))
  const coat = { skin: '#d79f74', hair: '#1a100c', sleeve: 'long' as const }
  drawFigure(context, -size * 0.3, size * 0.06, size * 0.44, lady, { ...coat, shirt: '#8d2f3e', shorts: '#6f2431', socks: '#6f2431' })
  context.fillStyle = '#e8d7b6'
  context.beginPath()
  context.ellipse(-size * 0.3, -size * 0.335, size * 0.062, size * 0.014, 0.05, 0, TAU)
  context.ellipse(-size * 0.3, -size * 0.345, size * 0.034, size * 0.028, 0, 0, TAU)
  context.fill()
  drawFigure(context, size * 0.03, size * 0.06, size * 0.47, seated, { ...coat, shirt: '#3c4c5e', shorts: '#26313f', socks: '#26313f' }, -1)
  drawFigure(context, size * 0.24, size * 0.03, size * 0.46, watch, { ...coat, shirt: '#22364d', shorts: '#182536', socks: '#182536' })
  context.fillStyle = '#122033'
  context.beginPath()
  context.ellipse(size * 0.246, -size * 0.385, size * 0.034, size * 0.02, 0, Math.PI, TAU)
  context.rect(size * 0.212, -size * 0.387, size * 0.085, size * 0.008)
  context.fill()

  const hull = context.createLinearGradient(0, -size * 0.09, 0, size * 0.12)
  hull.addColorStop(0, '#8a5630')
  hull.addColorStop(0.4, '#52301b')
  hull.addColorStop(1, '#24150f')
  context.fillStyle = hull
  context.beginPath()
  context.moveTo(-size * 0.5, -size * 0.115)
  context.quadraticCurveTo(0, -size * 0.02, size * 0.54, -size * 0.15)
  context.quadraticCurveTo(size * 0.46, size * 0.1, size * 0.3, size * 0.12)
  context.lineTo(-size * 0.36, size * 0.12)
  context.quadraticCurveTo(-size * 0.48, size * 0.06, -size * 0.5, -size * 0.115)
  context.fill()
  context.lineCap = 'round'
  context.strokeStyle = '#efc58b'
  context.lineWidth = size * 0.014
  context.beginPath()
  context.moveTo(-size * 0.5, -size * 0.115)
  context.quadraticCurveTo(0, -size * 0.02, size * 0.54, -size * 0.15)
  context.stroke()
  context.strokeStyle = 'rgba(30,16,8,0.6)'
  context.lineWidth = size * 0.007
  context.beginPath()
  context.moveTo(-size * 0.485, -size * 0.045)
  context.quadraticCurveTo(0, size * 0.045, size * 0.51, -size * 0.07)
  context.stroke()

  const dip = Math.cos(row)
  const bladeX = size * (-0.02 + pull * 0.17)
  const bladeY = size * (0.17 - Math.max(0, dip) * 0.11)
  context.strokeStyle = '#d9a866'
  context.lineWidth = size * 0.017
  context.beginPath()
  context.moveTo(-size * (0.13 + pull * 0.05), -size * (0.17 - dip * 0.015))
  context.lineTo(bladeX, bladeY)
  context.stroke()
  context.lineWidth = size * 0.036
  context.beginPath()
  context.moveTo(lerp(-size * 0.13, bladeX, 0.8), lerp(-size * 0.17, bladeY, 0.8))
  context.lineTo(bladeX, bladeY)
  context.stroke()

  const swing = Math.sin(time * 1.7) * 0.12
  const lampX = size * 0.385
  const lampY = -size * 0.185
  context.save()
  context.translate(lampX, lampY - size * 0.03)
  context.rotate(swing)
  context.fillStyle = '#1b1512'
  context.fillRect(-size * 0.024, 0, size * 0.048, size * 0.012)
  context.fillRect(-size * 0.024, size * 0.07, size * 0.048, size * 0.012)
  context.fillStyle = '#ffe3a0'
  context.fillRect(-size * 0.018, size * 0.012, size * 0.036, size * 0.058)
  context.restore()
  drawGlow(context, lampX, lampY + size * 0.01, size * 0.16, '#ffd080', 0.95)
  context.restore()
}

/** Sinalizador: sobe, abre o paraquedas e desce brilhando, com reflexo no mar. */
function drawFlare(context: Context, { width, height }: LivingSceneViewport, flare: { x: number; age: number; color: string; peak: number; lean: number }, time: number, scale: number) {
  if (flare.age < 0) return
  const rise = clamp(flare.age / 1.1)
  const hang = Math.max(0, flare.age - 1.1)
  const x = width * (flare.x + flare.lean * 0.1 * rise) + Math.sin(hang * 1.3) * 16 * scale
  const y = height * (lerp(0.86, flare.peak, 1 - (1 - rise) ** 2.4) + hang * 0.024)
  const light = smoothstep(flare.age / 0.3) * (1 - smoothstep((flare.age - 4.6) / 1.9))
  context.lineCap = 'round'
  if (rise < 1) {
    context.strokeStyle = withAlpha(flare.color, 0.8)
    context.lineWidth = 4 * scale
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x - flare.lean * 20 * scale, y + 70 * scale * (1 - rise))
    context.stroke()
  }
  for (let index = 1; index < 7; index += 1) drawGlow(context, x + Math.sin(index * 1.4 + time) * index * 3 * scale, y - index * 20 * scale * smoothstep(hang), (13 + index * 6) * scale, '#c3ccd8', light * 0.22, false)
  drawGlow(context, x, y, 210 * scale, flare.color, light * 0.55)
  drawGlow(context, x, y, 58 * scale, flare.color, light)
  drawGlow(context, x, y, 22 * scale, '#ffffff', light)
  for (let index = 0; index < 7; index += 1) {
    const depth = index / 6
    const half = (16 + depth * 46) * (0.7 + Math.sin(time * 3 + index * 2) * 0.3) * scale
    context.strokeStyle = withAlpha(flare.color, light * (0.65 - depth * 0.3))
    context.lineWidth = (2 + depth * 3) * scale
    context.beginPath()
    context.moveTo(x - half, height * (0.73 + depth * 0.15))
    context.lineTo(x + half, height * (0.73 + depth * 0.15))
    context.stroke()
  }
}
