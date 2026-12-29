import { createLayer, createSprite, drawFigure, drawGlow, fillGradient, runPose, withAlpha } from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { createActor, createChips, createPuffs, drawBelow, envelope, fillPolygon, fillSoft, joint, softPath, taper, tubePath, type ActorLight, type Point } from './film-kit'
import { TAU, clamp, lerp, viewportScale, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D

const ICE = '#5cd6ff'
const EMBER = '#ff8a3d'
const CYCLE = 24
const LEFT_LIGHT: ActorLight = { rim: '#9be6ff', dx: -2.6, dy: -2.2, alpha: 0.75, detail: 0.75, tint: [[0, 'rgba(110,170,220,0.12)'], [0.55, 'rgba(10,20,40,0.12)'], [1, 'rgba(255,120,50,0.34)']] }
const RIGHT_LIGHT: ActorLight = { rim: '#ffc08a', dx: 2.6, dy: -2.2, alpha: 0.8, detail: 0.75, tint: [[0, 'rgba(255,200,150,0.08)'], [0.55, 'rgba(20,14,34,0.16)'], [1, 'rgba(255,110,40,0.36)']] }

/** Duelo de colossos na baía: réptil abissal contra mariposa-carneiro, sob chuva e holofotes. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const sky = createLayer(paintSky, 30)
    const far = createLayer((context, viewport) => paintCity(context, viewport, 0), 40)
    const near = createLayer((context, viewport) => paintCity(context, viewport, 1), 50)
    const pier = createLayer(paintPier, 60)
    const reptile = createActor(760, 660, 340, 640)
    const moth = createActor(560, 620, 300, 600)
    const wing = createSprite(360, 420, paintWing)
    const hindWing = createSprite(260, 280, paintHindWing)
    const dust = createPuffs(70)
    const rubble = createChips(random, 130)
    const runners = Array.from({ length: 7 }, (_, index) => ({
      offset: index * 0.19 + random() * 0.05,
      side: index % 3 === 1 ? -1 : 1,
      speed: 0.085 + random() * 0.03,
      phase: random() * TAU,
      size: 0.9 + random() * 0.18,
      index,
    }))
    const rain = Array.from({ length: 120 }, () => ({ x: random(), y: random(), depth: 0.4 + random() * 0.6 }))

    let time = 0
    let fight = 3
    let clash = 99
    let clashLength = 3.4
    let hiccup = 99
    let swell = 0.2
    let shake = 0
    let storm = 3
    let struck = false
    let current: LivingSceneViewport | null = null

    const quake = (place: number, power: number) => {
      if (!current) return
      const scale = viewportScale(current)
      const y = current.height * 0.8
      shake = Math.max(shake, power)
      swell = Math.max(swell, power * 1.3)
      rubble.burst(place * current.width, y - 90 * scale, Math.round(24 * power), 330 * scale, 5 * scale, ['#4a5262', '#2c3342', '#7a6a62'], 1.1, 2.2)
      for (let index = 0; index < 8; index += 1) dust.emit(place * current.width + (random() - 0.5) * 240 * scale, y - 20 * scale, (random() - 0.5) * 130 * scale, -70 * scale, 46 * scale, index % 2 ? '#6a6470' : '#a0705a', { ttl: 2.6, alpha: 0.5 })
      emitAudioEvent?.({ cue: 'impact', x: place, intensity: 0.45 })
    }

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        clash += delta
        hiccup += delta
        storm += delta
        shake *= Math.exp(-1.8 * delta)
        swell = lerp(swell, 0.2, 1 - Math.exp(-0.45 * delta))
        if (clash > clashLength + 0.6) fight += delta
        if (fight > CYCLE) {
          fight -= CYCLE
          struck = false
        }
        if (!struck && fight > 17.1) {
          struck = true
          quake(0.5, 1)
          quake(0.36, 0.6)
        }
        if (storm > 9) {
          storm = 0
          emitAudioEvent?.({ cue: 'thunder', x: random(), intensity: 0.3 })
        }
        dust.update(delta)
        if (!current) return
        const scale = viewportScale(current)
        rubble.update(delta, 420 * scale)
        rain.forEach((drop) => {
          drop.y += delta * (0.9 + drop.depth * 0.9)
          drop.x -= delta * 0.16 * drop.depth
          if (drop.y > 1.05) {
            drop.y -= 1.1
            drop.x = random()
          }
          if (drop.x < -0.05) drop.x += 1.1
        })
        const beaming = fight > 7 && fight < 10.2
        if ((beaming || clash < clashLength) && random() < delta * 16) {
          const place = clash < clashLength ? 0.5 : 0.68
          rubble.burst(place * current.width, current.height * 0.38, 2, 260 * scale, 2.6 * scale, ['#d8f6ff', '#ffd9a0', '#ffffff'], Math.PI, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') quake(random() < 0.5 ? 0.24 : 0.78, 0.4)
        if (moment === 'correct' || moment === 'game-end') {
          clash = 0
          clashLength = moment === 'correct' ? 3.4 : 5.6
          quake(0.5, 0.9)
          emitAudioEvent?.({ cue: 'laser', x: 0.5, intensity: 0.5 })
        }
        if (moment === 'wrong' && clash > clashLength) {
          hiccup = 0
          if (fight > 4 && fight < 10.4) fight = 10.4
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = viewportScale(viewport)
        const upright = height > width
        const size = Math.min(0.98 * scale, width / 800)
        const pan = Math.sin(time * 0.11)
        const tremor = Math.sin(time * 31) * shake * 3.5 * scale
        const clashing = envelope(clash, 0.7, clashLength - 1.2, 0.5) * Number(clash < clashLength)
        const beam = Math.max(clashing, envelope(fight - 7, 0.35, 2.4, 0.4) * Number(fight > 7))
        const charge = Math.max(clashing, clamp((fight - 4.6) / 2.4) * Number(fight < 10.2))
        const lunge = envelope(fight - 16, 1.1, 1.3, 2.4) * Number(fight > 16)
        const fury = Math.max(clashing, envelope(fight - 12.4, 0.7, 2.2, 0.6) * Number(fight > 12.4))
        const hurt = beam * (1 - clashing)

        sky.draw(context, viewport, pan * 4)
        drawStorm(context, viewport, time, storm, scale)
        drawBelow(context, viewport, height * 0.3, () => far.draw(context, viewport, pan * 8))
        drawFires(context, viewport, time, scale)
        drawSearchlights(context, viewport, time)

        const ground = height * 0.845 + tremor
        const leftX = width * (upright ? 0.2 : 0.255) + lunge * width * 0.05 + pan * 11
        const rightX = width * (upright ? 0.86 : 0.765) - lunge * width * 0.135 + hurt * 26 * scale + pan * 11
        const breath = Math.sin(time * 1.25)
        const hop = hiccup < 2.6 ? Math.sin(clamp((hiccup - 0.5) / 0.35) * Math.PI) : 0

        // Mariposa-carneiro: as asas ficam atrás do corpo.
        const flap = Math.sin(time * (2.1 + fury * 2.4))
        const spread = 0.8 + flap * 0.16 + fury * 0.12
        const backX = rightX + 14 * size
        const backY = ground - (365 - hurt * 14) * size
        for (const side of [1, -1]) {
          hindWing(context, backX + side * 112 * size * spread, backY + 118 * size, 1.12 * size, side * (0.18 - flap * 0.06), 1, side * spread)
          wing(context, backX + side * 158 * size * spread, backY - 78 * size, 1.16 * size, side * (0.05 + flap * 0.07 - hurt * 0.1), 1, side * spread)
        }
        const mothPose = { lean: 0.1 * breath * 0.3 - hurt * 0.16 + lunge * 0.3 + fury * 0.06, open: Math.max(fury, lunge, hurt * 0.6), reach: Math.max(lunge, hurt * 0.8, fury * 0.4) }
        moth(context, viewport, rightX, ground, size, -1, RIGHT_LIGHT, (target) => drawMoth(target, mothPose, time))

        const reptilePose = { lean: 0.03 * breath - lunge * 0.14 - charge * 0.08 * (1 - beam) + beam * 0.08 - hop * 0.12, open: Math.max(beam, lunge * 0.8, hop, 0.12 + 0.06 * breath), reach: Math.max(lunge, 0.25 + 0.15 * breath) }
        const glow = clamp(0.3 + 0.12 * Math.sin(time * 1.6) + charge * 0.7)
        const plates = quillPlaces(reptilePose.lean, time)
        plates.forEach(([x, y], index) => {
          if (index % 3) return
          const wave = clamp(glow + 0.35 * Math.sin(time * 5 - index * 0.8) * charge)
          drawGlow(context, leftX + x * size, ground + y * size, (96 + wave * 74) * size, ICE, wave * 0.5)
        })
        reptile(context, viewport, leftX, ground, size, 1, LEFT_LIGHT, (target) => drawReptile(target, reptilePose, glow, time))
        plates.forEach(([x, y], index) => {
          const wave = clamp(glow * 0.6 + 0.4 * Math.sin(time * 5 - index * 0.8) * charge)
          drawGlow(context, leftX + x * size, ground + y * size, 40 * size, '#c4f4ff', wave * 0.4)
        })

        const mouth = reptileMouth(reptilePose.lean)
        const from: Point = [leftX + mouth[0] * size, ground + mouth[1] * size]
        const chest: Point = [rightX - 86 * size, ground - 330 * size]
        const jaws: Point = [rightX - 132 * size, ground - 446 * size]
        if (clashing > 0.02) {
          const meet: Point = [(from[0] + jaws[0]) / 2 + Math.sin(time * 2.6) * 26 * scale, (from[1] + jaws[1]) / 2 + Math.sin(time * 1.9) * 8 * scale]
          drawBeam(context, from, meet, clashing, 17 * size, ICE, '#e8fbff', time)
          drawBeam(context, jaws, meet, clashing, 17 * size, EMBER, '#fff0d2', time + 3)
          drawBurst(context, meet[0], meet[1], Math.min((120 + 24 * Math.sin(time * 6)) * size, (jaws[0] - from[0]) * 0.32) * clashing, time)
        } else if (beam > 0.02) {
          drawBeam(context, from, chest, beam, 15 * size, ICE, '#e8fbff', time)
          drawBurst(context, chest[0], chest[1], 74 * size * beam, time)
        } else if (fury > 0.05) {
          drawScales(context, jaws, [leftX + 60 * size, ground - 300 * size], fury, size, time)
        }
        if (hiccup > 0.5 && hiccup < 3.4) drawHiccup(context, from, hiccup - 0.5, size)

        for (let index = 0; index < 3; index += 1) drawHelicopter(context, viewport, index, time, scale, index % 2 ? [leftX + 30 * size, ground - 380 * size] : [rightX, ground - 360 * size])

        drawBelow(context, viewport, height * 0.45, () => near.draw(context, viewport, pan * 15, tremor * 0.6))
        dust.draw(context)
        rubble.draw(context)
        drawSea(context, viewport, time, swell, scale, beam, Math.max(fury, clashing))
        drawBelow(context, viewport, height * 0.62, () => pier.draw(context, viewport, pan * 22))
        runners.forEach((runner) => {
          const travel = wrap(time * runner.speed + runner.offset, 1.4) - 0.2
          const x = (runner.side > 0 ? travel : 1 - travel) * width
          drawRunner(context, x, height * (0.955 + (runner.index % 3) * 0.017), 112 * scale * runner.size, runner.side, (travel * width) / scale / 17 + runner.phase, runner.index)
        })
        context.strokeStyle = 'rgba(186,216,244,0.34)'
        context.lineWidth = 1.3 * scale
        context.beginPath()
        const drops = Math.round(rain.length * viewport.density)
        for (let index = 0; index < drops; index += 1) {
          const drop = rain[index]
          const long = (13 + drop.depth * 24) * scale
          context.moveTo(drop.x * width, drop.y * height)
          context.lineTo(drop.x * width - long * 0.13, drop.y * height + long)
        }
        context.stroke()
      },
    }
  },
}

/* ── Cidade ── */

function paintSky(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -30, 0, width + 60, height, [[0, '#0a1020'], [0.25, '#1b2942'], [0.5, '#4a4458'], [0.66, '#a3533c'], [0.8, '#e88746'], [1, '#2a1c26']])
  for (let index = 0; index < 26; index += 1) {
    const x = wrap(index * 0.618 + 0.05) * width
    const y = height * (0.02 + wrap(index * 0.37) * 0.44)
    context.save()
    context.translate(x, y)
    context.scale(1, 0.26 + (index % 3) * 0.06)
    const radius = Math.max(width, 700) * (0.1 + (index % 4) * 0.035)
    const cloud = context.createRadialGradient(0, radius * 0.25, 0, 0, 0, radius)
    const warm = y > height * 0.26
    cloud.addColorStop(0, index % 2 ? (warm ? 'rgba(214,112,72,0.4)' : 'rgba(88,112,150,0.42)') : 'rgba(12,18,34,0.62)')
    cloud.addColorStop(1, 'rgba(20,26,44,0)')
    context.fillStyle = cloud
    context.fillRect(-radius, -radius, radius * 2, radius * 2)
    context.restore()
  }
}

function paintCity(context: Context, { width, height }: LivingSceneViewport, depth: number) {
  const scale = viewportScale({ width, height, dpr: 1, density: 1 })
  const ground = height * 0.86
  let x = -50
  for (let index = 0; x < width + 50; index += 1) {
    const wide = (depth ? 66 + ((index * 37) % 46) : 38 + ((index * 29) % 34)) * scale
    const noise = wrap(Math.sin((index + depth * 40) * 12.99) * 4375.5)
    const u = (x + wide / 2) / width
    // Prédios baixos diante dos monstros e altos nas bordas e no meio.
    const open = depth ? Math.min(1, Math.min(Math.abs(u - 0.26), Math.abs(u - 0.76)) * 5) : 1
    const tall = depth ? (70 + noise * 60 + open ** 2 * 120) * scale : (150 + noise * 190) * scale
    const top = ground - tall
    const face = context.createLinearGradient(x, 0, x + wide, 0)
    face.addColorStop(0, depth ? '#1e2738' : '#4e4858')
    face.addColorStop(0.7, depth ? '#141b2a' : '#3f3c4e')
    face.addColorStop(1, depth ? '#3a2a30' : '#7a5350')
    context.fillStyle = face
    context.fillRect(x, top, wide, tall + 20)
    if (index % 3 === 0) context.fillRect(x + wide * 0.2, top - 16 * scale, wide * 0.6, 17 * scale)
    if (index % 4 === 1) context.fillRect(x + wide * 0.48, top - 40 * scale, 3 * scale, 41 * scale)
    if (index % 5 === 2) fillPolygon(context, face, [[x, top + 1], [x + wide * 0.5, top - 30 * scale], [x + wide, top + 1]])
    context.fillStyle = depth ? 'rgba(255,176,112,0.55)' : 'rgba(255,190,130,0.35)'
    context.fillRect(x + wide - 1.8 * scale, top, 1.8 * scale, tall)
    context.fillRect(x, top, wide, 1.6 * scale)
    const cell = (depth ? 11 : 8) * scale
    const columns = Math.max(2, Math.floor((wide - cell * 0.6) / cell))
    for (let row = 0; row < tall / (cell * 1.35) - 1; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const lit = wrap(Math.sin(row * 78.2 + column * 12.9 + index * 41.3 + depth) * 4375.5)
        if (lit > (depth ? 0.5 : 0.4)) continue
        const color = lit < 0.08 ? '#9be0ff' : lit < 0.3 ? '#ffd587' : '#ff9f5a'
        context.fillStyle = withAlpha(color, depth ? 0.55 + lit : 0.4 + lit * 0.6)
        context.fillRect(x + cell * 0.5 + column * cell, top + cell * 0.8 + row * cell * 1.35, cell * 0.52, cell * 0.74)
      }
    }
    if (depth && noise > 0.72) {
      const color = index % 2 ? '#ff4f7a' : '#4fe0d0'
      context.fillStyle = color
      context.fillRect(x + wide * 0.12, top + 18 * scale, 9 * scale, tall * 0.4)
      drawGlow(context, x + wide * 0.12 + 4 * scale, top + 18 * scale + tall * 0.2, 60 * scale, color, 0.4)
    }
    x += wide + (depth ? 5 : 2) * scale
  }
  if (!depth) fillGradient(context, -40, height * 0.55, width + 80, height * 0.32, [[0, 'rgba(232,130,70,0)'], [0.6, 'rgba(232,130,70,0.42)'], [1, 'rgba(255,160,90,0.6)']])
}

function paintPier(context: Context, { width, height }: LivingSceneViewport) {
  const scale = viewportScale({ width, height, dpr: 1, density: 1 })
  const top = height * 0.925
  fillGradient(context, -60, top, width + 120, height - top, [[0, '#39404f'], [0.12, '#232a39'], [1, '#0b101a']])
  context.fillStyle = 'rgba(255,190,130,0.5)'
  context.fillRect(-60, top, width + 120, 2 * scale)
  for (let x = -40; x < width + 60; x += 230 * scale) {
    // Reflexo da lâmpada no calçamento molhado.
    context.save()
    context.beginPath()
    context.rect(-60, top + 2, width + 120, height)
    context.clip()
    for (let streak = 0; streak < 7; streak += 1) {
      const y = top + (4 + streak * 8) * scale
      context.fillStyle = `rgba(255,206,130,${0.42 - streak * 0.05})`
      context.beginPath()
      context.ellipse(x + Math.sin(streak * 2.6) * 5 * scale, y, (38 - streak * 3) * scale, 2.2 * scale, 0, 0, TAU)
      context.fill()
    }
    context.restore()
    context.fillStyle = '#10151f'
    context.fillRect(x - 3 * scale, top - 132 * scale, 6 * scale, 134 * scale)
    context.fillRect(x - 24 * scale, top - 134 * scale, 48 * scale, 5 * scale)
    for (const side of [-1, 1]) {
      context.fillStyle = '#ffe6ae'
      context.beginPath()
      context.ellipse(x + side * 22 * scale, top - 125 * scale, 8 * scale, 5 * scale, 0, 0, TAU)
      context.fill()
      drawGlow(context, x + side * 22 * scale, top - 124 * scale, 62 * scale, '#ffcf80', 0.65)
    }
  }
  context.strokeStyle = '#151b27'
  context.lineWidth = 3.4 * scale
  context.beginPath()
  for (const rail of [34, 20]) {
    context.moveTo(-60, top - rail * scale)
    context.lineTo(width + 60, top - rail * scale)
  }
  for (let x = -60; x < width + 60; x += 32 * scale) {
    context.moveTo(x, top)
    context.lineTo(x, top - 36 * scale)
  }
  context.stroke()
}

function drawStorm(context: Context, { width, height }: LivingSceneViewport, time: number, storm: number, scale: number) {
  for (let index = 0; index < 3; index += 1) {
    const x = (wrap(index * 0.45 + time * 0.007, 1.4) - 0.2) * width
    drawGlow(context, x, height * (0.08 + (index % 3) * 0.08), 250 * scale, '#141d30', 0.45, false)
  }
  if (storm > 1.8) return
  const fade = Math.sin((storm / 1.8) * Math.PI) ** 2
  const x = width * (0.42 + 0.16 * Math.sin(Math.floor(time / 9) * 4.1))
  drawGlow(context, x, height * 0.1, 330 * scale, '#9cc4f4', fade * 0.5)
  context.strokeStyle = `rgba(220,238,255,${fade * 0.85})`
  context.lineWidth = 2.4 * scale
  context.lineJoin = 'round'
  context.beginPath()
  let px = x
  let py = 0
  context.moveTo(px, py)
  for (let step = 0; step < 11; step += 1) {
    px += Math.sin(step * 5.3 + Math.floor(time / 9) * 2) * 24 * scale
    py += height * 0.043
    context.lineTo(px, py)
    if (step === 5) {
      context.lineTo(px + 44 * scale, py + 52 * scale)
      context.moveTo(px, py)
    }
  }
  context.stroke()
}

function drawFires(context: Context, { width, height }: LivingSceneViewport, time: number, scale: number) {
  ;[0.06, 0.45, 0.58, 0.93].forEach((place, index) => {
    const x = place * width
    const y = height * (0.6 + (index % 2) * 0.05)
    drawGlow(context, x, y, (110 + 14 * Math.sin(time * 3.1 + index * 2) + 9 * Math.sin(time * 5.3 + index)) * scale, '#ff7a30', 0.6)
    for (let puff = 0; puff < 7; puff += 1) {
      const life = wrap(time * 0.07 + puff / 7 + index * 0.2)
      drawGlow(context, x + (life * 90 + Math.sin(puff * 3 + time * 0.4) * 14) * scale, y - life * 290 * scale, (22 + life * 74) * scale, life < 0.25 ? '#8a4a38' : '#262c3c', 0.5 * Math.sin(Math.min(1, life + 0.08) * Math.PI), false)
    }
  })
}

function drawSearchlights(context: Context, { width, height }: LivingSceneViewport, time: number) {
  const reach = height * 0.95
  context.save()
  context.globalCompositeOperation = 'lighter'
  for (let index = 0; index < 4; index += 1) {
    const x = width * [0.05, 0.42, 0.56, 0.96][index]
    const y = height * 0.82
    const angle = -Math.PI / 2 + [0.34, -0.3, 0.26, -0.36][index] + Math.sin(time * (0.32 + index * 0.05) + index * 1.9) * 0.24
    const light = context.createRadialGradient(x, y, 0, x, y, reach)
    light.addColorStop(0, 'rgba(190,222,255,0.34)')
    light.addColorStop(1, 'rgba(190,222,255,0)')
    context.fillStyle = light
    for (const wide of [0.05, 0.026]) {
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + Math.cos(angle - wide) * reach, y + Math.sin(angle - wide) * reach)
      context.lineTo(x + Math.cos(angle + wide) * reach, y + Math.sin(angle + wide) * reach)
      context.fill()
    }
  }
  context.restore()
}

/* ── Réptil abissal ── */

type BeastPose = { lean: number; open: number; reach: number }

function turned([x, y]: Point, lean: number): Point {
  // O tronco gira em torno do quadril.
  const cosine = Math.cos(lean)
  const sine = Math.sin(lean)
  return [x * cosine - (y + 190) * sine, -190 + x * sine + (y + 190) * cosine]
}

function reptileSpine(lean: number, time: number): Point[] {
  const sway = (offset: number) => Math.sin(time * 1.1 + offset)
  return [
    [-318, -150 + sway(1.8) * 40], [-286, -108 + sway(1.3) * 28], [-236, -78 + sway(0.9) * 16], [-176, -76 + sway(0.5) * 8], [-112, -106], [-52, -164],
    ...([[-12, -238], [8, -312], [24, -384], [52, -444], [92, -486], [132, -504]] as Point[]).map((point) => turned(point, lean)),
  ]
}

const REPTILE_RADII = [3, 14, 26, 42, 64, 92, 104, 100, 84, 60, 46, 40]

function quillPlaces(lean: number, time: number): Point[] {
  const spine = reptileSpine(lean, time)
  const places: Point[] = []
  for (let index = 1; index < 11; index += 1) {
    const [x, y] = spine[index]
    const [nextX, nextY] = spine[index + 1]
    const length = Math.hypot(nextX - x, nextY - y) || 1
    const reach = REPTILE_RADII[index] * 0.95 + 16
    places.push([x + ((nextY - y) / length) * reach, y - ((nextX - x) / length) * reach])
  }
  return places
}

function reptileMouth(lean: number): Point {
  return turned([236, -486], lean)
}

function drawReptile(context: Context, pose: BeastPose, glow: number, time: number) {
  const { lean, open, reach } = pose
  const body = '#2f5260'
  const dark = '#1b3340'
  const leg = (x: number, color: string, step: number) => {
    taper(context, color, x, -176, 66, x + 28, -92, 47)
    taper(context, color, x + 28, -92, 47, x + 6 + step, -26, 34)
    fillSoft(context, color, [[x - 34 + step, 2], [x - 26 + step, -34], [x + 26 + step, -38], [x + 74 + step, -16], [x + 86 + step, 2], [x + 20 + step, 5]])
    for (let claw = 0; claw < 3; claw += 1) fillPolygon(context, '#d8dcc8', [[x + 48 + claw * 16 + step, -10], [x + 72 + claw * 16 + step, 4], [x + 46 + claw * 16 + step, 4]])
  }
  const arm = (near: boolean) => {
    const [x, y] = turned([near ? 62 : 84, -376], lean)
    const wave = Math.sin(time * 1.6 + (near ? 0 : 1.4)) * 9
    const handX = x + lerp(84, 146, reach)
    const handY = y + lerp(74, 10, reach) + wave
    const [elbowX, elbowY] = joint(x, y, handX, handY, 84, 82, 1)
    const color = near ? '#3a6270' : dark
    taper(context, color, x, y, 36, elbowX, elbowY, 24)
    taper(context, color, elbowX, elbowY, 24, handX, handY, 16)
    fillSoft(context, near ? '#4fa8b8' : '#2c6a7a', [[elbowX - 6, elbowY + 14], [elbowX - 34, elbowY + 50], [elbowX + 6, elbowY + 38], [handX - 20, handY + 14]])
    for (let finger = 0; finger < 4; finger += 1) {
      const angle = -0.75 + finger * 0.5
      taper(context, color, handX, handY, 9, handX + Math.cos(angle) * 34, handY + Math.sin(angle) * 34, 5)
      taper(context, '#dfe6d2', handX + Math.cos(angle) * 34, handY + Math.sin(angle) * 34, 5, handX + Math.cos(angle + 0.2) * 52, handY + Math.sin(angle + 0.2) * 52, 1)
    }
  }
  const spine = reptileSpine(lean, time)
  const radius = (index: number) => REPTILE_RADII[index]

  leg(26, dark, 10)
  arm(false)
  // Duas nadadeiras na ponta da cauda.
  const [tipX, tipY] = spine[0]
  fillSoft(context, '#3f8fa2', [[tipX + 22, tipY + 26], [tipX - 6, tipY - 48], [tipX - 26, tipY - 58], [tipX - 14, tipY + 4], [tipX - 30, tipY + 30], [tipX - 8, tipY + 34]])

  // Cristais do dorso, do mais escuro na base ao claro na ponta.
  for (let index = 1; index < 11; index += 1) {
    for (const half of [0, 0.5]) {
      const [ax, ay] = spine[index]
      const [bx, by] = spine[index + 1]
      const angle = Math.atan2(by - ay, bx - ax)
      const thick = lerp(radius(index), radius(index + 1), half) * 0.86
      const x = lerp(ax, bx, half) + Math.sin(angle) * thick
      const y = lerp(ay, by, half) - Math.cos(angle) * thick
      const tall = (half ? 36 : 62) * (0.5 + Math.sin((index / 11) * Math.PI) * 0.95)
      const shine = glow * (0.75 + 0.25 * Math.sin(time * 4 - index))
      context.save()
      context.translate(x, y)
      context.rotate(angle)
      const crystal = context.createLinearGradient(0, 6, 0, -tall)
      crystal.addColorStop(0, '#1f5a78')
      crystal.addColorStop(0.45, shine > 0.6 ? '#7fe6ff' : '#3fa6cc')
      crystal.addColorStop(1, shine > 0.5 ? '#f2fdff' : '#a4e8fa')
      fillPolygon(context, crystal, [[-19, 10], [-28, -tall * 0.5], [-22, -tall], [-6, -tall * 0.66], [2, -tall * 0.74], [17, 10]])
      fillPolygon(context, 'rgba(10,50,80,0.35)', [[-19, 10], [-22, -tall], [-6, 8]])
      context.restore()
    }
  }
  tubePath(context, spine, radius)
  context.fillStyle = body
  context.fill()
  context.save()
  context.clip()
  tubePath(context, spine, radius, 0.7, 0.55)
  context.fillStyle = '#1f3c4a'
  context.fill()
  tubePath(context, spine, radius, -0.82, 0.42)
  context.fillStyle = '#8fae9c'
  context.fill()
  context.strokeStyle = 'rgba(24,52,60,0.6)'
  context.lineWidth = 4
  for (let band = 0; band < 18; band += 1) {
    const place = 3 + (band / 18) * 7.6
    const index = Math.floor(place)
    const x = lerp(spine[index][0], spine[index + 1][0], place - index)
    const y = lerp(spine[index][1], spine[index + 1][1], place - index)
    const angle = Math.atan2(spine[index + 1][1] - spine[index][1], spine[index + 1][0] - spine[index][0]) + Math.PI / 2
    context.beginPath()
    context.moveTo(x + Math.cos(angle) * radius(index) * 0.36, y + Math.sin(angle) * radius(index) * 0.36)
    context.lineTo(x + Math.cos(angle + 0.12) * radius(index) * 1.05, y + Math.sin(angle + 0.12) * radius(index) * 1.05)
    context.stroke()
  }
  for (let scute = 0; scute < 90; scute += 1) {
    const index = 2 + (scute % 9)
    const across = wrap(scute * 0.618) * 1.25 - 0.95
    const [x, y] = spine[index]
    const [nextX, nextY] = spine[index + 1]
    const along = wrap(scute * 0.37)
    const angle = Math.atan2(nextY - y, nextX - x)
    context.fillStyle = scute % 3 ? 'rgba(120,186,196,0.26)' : 'rgba(10,28,38,0.36)'
    context.beginPath()
    context.ellipse(lerp(x, nextX, along) - Math.sin(angle) * across * radius(index), lerp(y, nextY, along) + Math.cos(angle) * across * radius(index), 9, 6, angle, 0, TAU)
    context.fill()
  }
  for (let spot = 0; spot < 9; spot += 1) {
    const [x, y] = spine[2 + spot]
    context.fillStyle = `rgba(150,240,255,${0.25 + glow * 0.7})`
    context.beginPath()
    context.ellipse(x + 8, y + radius(2 + spot) * 0.1, 7, 4.4, 0.3, 0, TAU)
    context.fill()
  }
  context.restore()
  leg(-30, '#36606e', -8)
  arm(true)

  const [headX, headY] = turned([138, -508], lean)
  context.save()
  context.translate(headX, headY)
  context.rotate(lean + 0.08 - open * 0.16)
  // Isca luminosa de peixe abissal.
  const bob = Math.sin(time * 1.5) * 12
  context.strokeStyle = '#2b7488'
  context.lineWidth = 6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(34, -38)
  context.bezierCurveTo(48, -104, 118, -122, 158, -74 + bob)
  context.stroke()
  context.fillStyle = '#e4fcff'
  context.beginPath()
  context.ellipse(159, -62 + bob, 11, 15, 0.1, 0, TAU)
  context.fill()
  drawGlow(context, 159, -62 + bob, 52 + glow * 18, ICE, 0.9)
  // Presas laterais.
  fillSoft(context, '#dfe6d2', [[-14, 24], [2, 30], [34, 62], [62, 66], [30, 76], [-8, 52]])
  // Guelras em leque.
  for (let ray = 0; ray < 5; ray += 1) {
    const angle = 2.2 + ray * 0.42 + Math.sin(time * 2 + ray) * 0.05 - open * 0.14
    fillPolygon(context, ray % 2 ? '#3f9fb4' : '#2b7488', [[-6, -6], [Math.cos(angle - 0.12) * 84, Math.sin(angle - 0.12) * 78], [Math.cos(angle + 0.06) * 100, Math.sin(angle + 0.06) * 94], [Math.cos(angle + 0.25) * 74, Math.sin(angle + 0.25) * 70]])
  }
  context.save()
  context.translate(-4, 16)
  context.rotate(0.08 + open * 0.52)
  fillSoft(context, '#2b4c5a', [[-28, -10], [20, 2], [70, 0], [110, -8], [118, 4], [98, 20], [44, 30], [-6, 32], [-34, 18]])
  fillSoft(context, open > 0.5 ? '#9be8ff' : '#7a3548', [[4, 2], [60, 0], [98, -5], [80, 9], [24, 13]])
  context.fillStyle = '#eef4e2'
  context.beginPath()
  for (let tooth = 0; tooth < 9; tooth += 1) {
    const x = 20 + tooth * 11
    context.moveTo(x - 4, 3)
    context.lineTo(x + 2, -13 - (tooth % 3) * 4)
    context.lineTo(x + 5, 3)
  }
  context.fill()
  context.restore()
  context.fillStyle = '#eef4e2'
  context.beginPath()
  for (let tooth = 0; tooth < 10; tooth += 1) {
    const x = 26 + tooth * 10.4
    context.moveTo(x - 4, 9)
    context.lineTo(x, 23 + (tooth % 2) * 6)
    context.lineTo(x + 5, 9)
  }
  context.fill()
  fillSoft(context, body, [[-52, 24], [-54, -18], [-26, -44], [16, -46], [48, -30], [92, -26], [132, -18], [138, 2], [120, 15], [60, 14], [10, 18], [-20, 34]])
  fillSoft(context, '#1f3c4a', [[-50, -16], [-24, -44], [16, -46], [48, -31], [94, -27], [128, -18], [84, -16], [40, -18], [0, -22]])
  fillPolygon(context, '#a4e8fa', [[-18, -40], [-46, -92], [2, -46]])
  fillPolygon(context, '#7fd4ec', [[8, -44], [-6, -84], [26, -42]])
  context.fillStyle = '#06121a'
  context.beginPath()
  context.ellipse(26, -20, 15, 9, 0.24, 0, TAU)
  context.ellipse(124, -9, 4, 2.6, 0.4, 0, TAU)
  context.fill()
  context.fillStyle = '#c9f7ff'
  context.beginPath()
  context.ellipse(28, -19, 8, 5.4, 0.24, 0, TAU)
  context.fill()
  context.fillStyle = '#06121a'
  context.fillRect(28, -25, 3, 11)
  context.restore()
}

/* ── Mariposa-carneiro ── */

/** Tufo de pelo: contorno em pontas caídas e fios por dentro. */
function fur(context: Context, color: string, strand: string, x: number, y: number, wide: number, tall: number, turn: number, seed: number, time: number) {
  const count = 30
  context.save()
  context.translate(x, y)
  context.rotate(turn)
  context.fillStyle = color
  context.beginPath()
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * TAU
    const spike = 1.12 + 0.07 * Math.sin(index * 7.3 + seed) + 0.018 * Math.sin(time * 3 + index)
    const x0 = Math.cos(angle) * wide * 0.97
    const y0 = Math.sin(angle) * tall * 0.97
    if (index) context.lineTo(x0, y0)
    else context.moveTo(x0, y0)
    context.lineTo(Math.cos(angle + 0.12) * wide * spike, Math.sin(angle + 0.12) * tall * spike + tall * 0.05)
  }
  context.closePath()
  context.fill()
  context.strokeStyle = strand
  context.lineWidth = 2.6
  context.lineCap = 'round'
  context.beginPath()
  for (let index = 0; index < 26; index += 1) {
    const angle = index * 2.4 + seed
    const reach = Math.sqrt(wrap(index * 0.618)) * 0.84
    const px = Math.cos(angle) * wide * reach
    const py = Math.sin(angle) * tall * reach
    context.moveTo(px, py)
    context.quadraticCurveTo(px - 2, py + tall * 0.1, px - 7, py + tall * 0.17)
  }
  context.stroke()
  context.restore()
}

function drawMoth(context: Context, pose: BeastPose, time: number) {
  const { lean, open, reach } = pose
  const spin = (point: Point) => turned(point, lean)
  const breath = Math.sin(time * 1.4) * 3
  const leg = (x: number, color: string, strand: string) => {
    fur(context, color, strand, x, -138, 62, 86, 0.1, x, time)
    fur(context, color, strand, x + 4, -56, 40, 56, 0, x + 2, time)
    fillSoft(context, '#2a1a22', [[x - 30, 2], [x - 26, -26], [x + 26, -28], [x + 62, -10], [x + 66, 3]])
  }
  const arm = (near: boolean) => {
    const [x, y] = spin([near ? 46 : 78, -372])
    const wave = Math.sin(time * 1.5 + (near ? 0.6 : 2)) * 10
    const handX = x + lerp(70, 150, reach)
    const handY = y + lerp(168, -8, reach) + wave
    const [elbowX, elbowY] = joint(x, y, handX, handY, 100, 98, 1)
    const color = near ? '#a8623c' : '#6a3a30'
    const strand = near ? 'rgba(255,206,150,0.35)' : 'rgba(240,170,120,0.2)'
    fur(context, color, strand, (x + elbowX) / 2, (y + elbowY) / 2, 46, 72, Math.atan2(elbowY - y, elbowX - x) - Math.PI / 2, 3, time)
    fur(context, color, strand, (elbowX + handX) / 2, (elbowY + handY) / 2, 38, 66, Math.atan2(handY - elbowY, handX - elbowX) - Math.PI / 2, 5, time)
    for (let claw = 0; claw < 4; claw += 1) {
      const angle = Math.atan2(handY - elbowY, handX - elbowX) - 0.6 + claw * 0.36
      taper(context, '#2a1a22', handX, handY, 13, handX + Math.cos(angle) * 34, handY + Math.sin(angle) * 34, 8)
      taper(context, '#ffe6c0', handX + Math.cos(angle) * 34, handY + Math.sin(angle) * 34, 7, handX + Math.cos(angle + 0.25) * 62, handY + Math.sin(angle + 0.25) * 62, 1)
    }
  }

  leg(44, '#6a3a30', 'rgba(240,170,120,0.2)')
  arm(false)
  leg(-26, '#8f5236', 'rgba(255,206,150,0.3)')
  const belly = spin([0, -232])
  const chest = spin([14, -334])
  const mane = spin([34, -402])
  fur(context, '#8f5236', 'rgba(255,206,150,0.32)', belly[0], belly[1], 98, 98 + breath, lean, 1, time)
  fur(context, '#a8623c', 'rgba(255,214,160,0.35)', chest[0], chest[1], 104 + breath, 92, lean, 2, time)
  fur(context, '#f0d2a4', 'rgba(140,84,52,0.5)', mane[0] + 12, mane[1] + 12, 86, 70 + breath, lean + 0.2, 4, time)

  const [headX, headY] = spin([74, -462])
  context.save()
  context.translate(headX, headY)
  context.rotate(lean + 0.06 - open * 0.14)
  // Antenas de pluma.
  for (const side of [0, 1]) {
    const bend = Math.sin(time * 1.8 + side) * 10
    context.strokeStyle = side ? '#f6c987' : '#a86a4a'
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(6 + side * 14, -40)
    context.quadraticCurveTo(20 + side * 26, -96, 74 + side * 30 + bend, -118 + side * 16)
    context.stroke()
    context.lineWidth = 3
    context.beginPath()
    for (let barb = 2; barb < 10; barb += 1) {
      const t = barb / 10
      const x = (1 - t) ** 2 * (6 + side * 14) + 2 * (1 - t) * t * (20 + side * 26) + t * t * (74 + side * 30 + bend)
      const y = (1 - t) ** 2 * -40 + 2 * (1 - t) * t * -96 + t * t * (-118 + side * 16)
      const long = 22 * Math.sin(t * Math.PI)
      context.moveTo(x - long * 0.7, y - long)
      context.lineTo(x, y)
      context.lineTo(x + long, y + long * 0.5)
    }
    context.stroke()
  }
  const horn = (offset: number, light: string, dark: string) => {
    const points: Point[] = []
    for (let index = 0; index <= 18; index += 1) {
      const angle = -1.1 - (index / 18) * 5
      const size = 76 - (index / 18) * 44
      points.push([-30 + offset + Math.cos(angle) * size, -12 + Math.sin(angle) * size])
    }
    tubePath(context, points, (index) => 24 * (1 - index / 19) + 2)
    context.fillStyle = light
    context.fill()
    context.save()
    context.clip()
    tubePath(context, points, (index) => 24 * (1 - index / 19) + 2, -0.7, 0.5)
    context.fillStyle = dark
    context.fill()
    context.strokeStyle = 'rgba(70,36,30,0.55)'
    context.lineWidth = 3
    context.beginPath()
    for (let index = 1; index < 18; index += 1) {
      const angle = -1.1 - (index / 18) * 5
      context.moveTo(-30 + offset + Math.cos(angle) * 20, -12 + Math.sin(angle) * 20)
      context.lineTo(-30 + offset + Math.cos(angle) * 110, -12 + Math.sin(angle) * 110)
    }
    context.stroke()
    context.restore()
  }
  horn(26, '#a88a6a', '#6a4c42')
  fur(context, '#a8623c', 'rgba(255,214,160,0.35)', -2, -2, 58, 52, 0, 6, time)
  context.save()
  context.translate(18, 22)
  context.rotate(open * 0.5)
  fillSoft(context, '#7a4232', [[-20, -6], [30, 0], [64, -4], [66, 10], [40, 24], [0, 24], [-22, 12]])
  if (open > 0.15) fillSoft(context, '#ffb45a', [[2, -2], [36, 2], [56, -2], [40, 10], [10, 11]])
  context.fillStyle = '#fff0d4'
  context.beginPath()
  for (const x of [26, 42, 56]) {
    context.moveTo(x - 5, 4)
    context.lineTo(x + 2, -13)
    context.lineTo(x + 6, 4)
  }
  context.fill()
  context.restore()
  fillSoft(context, '#8f5236', [[-24, -26], [14, -38], [44, -20], [76, -8], [84, 8], [70, 22], [30, 20], [-8, 24]])
  fillSoft(context, '#4a2630', [[62, -10], [80, -8], [86, 6], [72, 8]])
  context.fillStyle = '#fff0d4'
  context.beginPath()
  for (const x of [38, 52, 66]) {
    context.moveTo(x - 5, 16)
    context.lineTo(x + 1, 34)
    context.lineTo(x + 6, 16)
  }
  context.fill()
  // Dois pares de olhos em brasa.
  for (const [x, y, size] of [[26, -14, 10], [44, -10, 6]] as const) {
    context.fillStyle = '#2a0f14'
    context.beginPath()
    context.ellipse(x, y, size * 1.4, size, 0.3, 0, TAU)
    context.fill()
    context.fillStyle = '#ffd05a'
    context.beginPath()
    context.ellipse(x + 1, y, size * 0.95, size * 0.62, 0.3, 0, TAU)
    context.fill()
  }
  horn(-6, '#e6c79a', '#9a7256')
  context.restore()
  arm(true)
}

function wingShape(context: Context) {
  softPath(context, [[-172, 150], [-168, 60], [-110, -60], [0, -170], [120, -204], [176, -176], [160, -90], [128, -20], [138, 40], [92, 92], [20, 120], [-80, 176]])
}

/** Asa superior, presa pelo canto de baixo à esquerda. */
function paintWing(context: Context) {
  wingShape(context)
  const base = context.createRadialGradient(-170, 150, 20, -100, 60, 420)
  base.addColorStop(0, '#5a2a34')
  base.addColorStop(0.35, '#b8542f')
  base.addColorStop(0.6, '#e8924a')
  base.addColorStop(0.78, '#6a2c44')
  base.addColorStop(1, '#2a1830')
  context.fillStyle = base
  context.fill()
  context.save()
  context.clip()
  context.strokeStyle = 'rgba(40,14,28,0.6)'
  context.lineWidth = 4
  context.beginPath()
  for (let vein = 0; vein < 9; vein += 1) {
    const angle = -1.35 + vein * 0.17
    context.moveTo(-170, 150)
    context.quadraticCurveTo(-60 + vein * 8, -20 + vein * 12, -170 + Math.cos(angle) * 440, 150 + Math.sin(angle) * 440)
  }
  context.stroke()
  paintWingEye(context, 62, -84, 48)
  for (let spot = 0; spot < 8; spot += 1) {
    context.fillStyle = 'rgba(255,226,170,0.8)'
    context.beginPath()
    context.ellipse(150 - spot * 31 + (spot > 3 ? 0 : 4), -150 + spot * 38 - Math.max(0, spot - 4) * 4, 7, 11, 0.6, 0, TAU)
    context.fill()
  }
  context.restore()
  wingShape(context)
  context.strokeStyle = 'rgba(255,196,130,0.75)'
  context.lineWidth = 3
  context.stroke()
}

function paintWingEye(context: Context, x: number, y: number, size: number) {
  ;([[1, '#2a1230'], [0.8, '#ffd28a'], [0.58, '#c8402f'], [0.38, '#1c0e20'], [0.14, '#ffe9c0']] as const).forEach(([part, color]) => {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(x - (part < 0.2 ? size * 0.12 : 0), y - (part < 0.2 ? size * 0.12 : 0), size * part, size * part * 0.88, -0.4, 0, TAU)
    context.fill()
  })
}

function paintHindWing(context: Context) {
  const outline: Point[] = [[-122, -96], [-20, -124], [84, -88], [118, -10], [82, 60], [96, 120], [40, 128], [-10, 92], [-80, 40]]
  const base = context.createRadialGradient(-122, -96, 10, -60, -40, 260)
  base.addColorStop(0, '#4a2430')
  base.addColorStop(0.5, '#c0623a')
  base.addColorStop(1, '#34183a')
  fillSoft(context, base, outline)
  context.save()
  context.clip()
  paintWingEye(context, 34, 0, 36)
  context.restore()
  softPath(context, outline)
  context.strokeStyle = 'rgba(255,190,124,0.6)'
  context.lineWidth = 3
  context.stroke()
}

/* ── Energia ── */

function drawBeam(context: Context, from: Point, to: Point, power: number, width: number, color: string, core: string, time: number) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
  context.save()
  context.translate(from[0], from[1])
  context.rotate(angle)
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  const reach = length * clamp(power * 1.4)
  for (const [wide, tone, alpha] of [[3.6, color, 0.14], [2.2, color, 0.26], [1.15, color, 0.7], [0.5, core, 1]] as const) {
    context.strokeStyle = withAlpha(tone, alpha * power)
    context.lineWidth = width * wide * (0.94 + 0.06 * Math.sin(time * 11))
    context.beginPath()
    context.moveTo(0, 0)
    for (let step = 1; step <= 12; step += 1) context.lineTo((step / 12) * reach, Math.sin(step * 1.3 - time * 13) * width * 0.12)
    context.stroke()
  }
  context.strokeStyle = withAlpha(core, 0.6 * power)
  context.lineWidth = width * 0.14
  for (const twist of [0, Math.PI]) {
    context.beginPath()
    for (let step = 0; step <= 40; step += 1) context.lineTo((step / 40) * reach, Math.sin(step * 0.6 - time * 12 + twist) * width * 1.05)
    context.stroke()
  }
  context.restore()
  drawGlow(context, from[0], from[1], width * 5, color, power * 0.8)
}

function drawBurst(context: Context, x: number, y: number, radius: number, time: number) {
  if (radius < 1) return
  drawGlow(context, x, y, radius * 2.4, ICE, 0.45)
  drawGlow(context, x, y, radius * 1.7, EMBER, 0.5)
  drawGlow(context, x, y, radius, '#ffffff', 0.95)
  context.save()
  context.globalCompositeOperation = 'lighter'
  context.translate(x, y)
  context.lineCap = 'round'
  for (let ray = 0; ray < 14; ray += 1) {
    const life = wrap(time * 1.3 + ray * 0.37)
    const angle = ray * 2.4 + Math.floor(time * 1.3 + ray * 0.37) * 1.7
    context.strokeStyle = withAlpha(ray % 2 ? '#9be8ff' : '#ffc890', (1 - life) * 0.85)
    context.lineWidth = radius * 0.05 * (1 - life)
    context.beginPath()
    context.moveTo(Math.cos(angle) * radius * (0.3 + life * 0.8), Math.sin(angle) * radius * (0.3 + life * 0.8))
    context.lineTo(Math.cos(angle) * radius * (0.6 + life * 1.3), Math.sin(angle) * radius * (0.6 + life * 1.3))
    context.stroke()
  }
  context.restore()
}

/** Pó de asa em brasa soprado contra o rival. */
function drawScales(context: Context, from: Point, to: Point, power: number, scale: number, time: number) {
  for (let index = 0; index < 34; index += 1) {
    const life = wrap(time * 0.62 + index * 0.0294 * 7)
    const x = lerp(from[0], to[0], life)
    const y = lerp(from[1], to[1], life ** 1.4) + Math.sin(index * 4.1 + life * 7) * life * 74 * scale
    drawGlow(context, x, y, (12 + life * 32) * scale, index % 3 ? EMBER : '#ffe0a0', power * Math.sin(life * Math.PI) * 0.75)
  }
}

/** O sopro falha: soluço, anel de fumaça e bolhas. */
function drawHiccup(context: Context, from: Point, age: number, scale: number) {
  const fade = clamp((2.9 - age) / 1.2)
  context.strokeStyle = `rgba(206,232,244,${0.75 * fade})`
  context.lineWidth = 9 * scale * fade
  context.beginPath()
  context.ellipse(from[0] + age * 62 * scale, from[1] - age * 26 * scale, (12 + age * 16) * scale, (18 + age * 25) * scale, 0.2, 0, TAU)
  context.stroke()
  for (let bubble = 0; bubble < 7; bubble += 1) {
    const life = age - bubble * 0.12
    if (life < 0) continue
    const x = from[0] + (life * (34 + bubble * 13) + Math.sin(life * 4 + bubble) * 9) * scale
    const y = from[1] - life * (30 + bubble * 12) * scale
    const radius = (7 + (bubble % 3) * 6) * scale
    context.strokeStyle = `rgba(190,240,255,${0.9 * fade})`
    context.lineWidth = 2 * scale
    context.beginPath()
    context.arc(x, y, radius, 0, TAU)
    context.stroke()
    context.fillStyle = `rgba(255,255,255,${0.8 * fade})`
    context.beginPath()
    context.arc(x - radius * 0.35, y - radius * 0.35, radius * 0.2, 0, TAU)
    context.fill()
  }
}

/* ── Primeiro plano ── */

function drawHelicopter(context: Context, { width, height }: LivingSceneViewport, index: number, time: number, scale: number, aim: Point) {
  const x = width * ([0.5, 0.1, 0.9][index] + 0.09 * Math.sin(time * (0.26 + index * 0.05) + index * 2.2))
  const y = height * ([0.13, 0.24, 0.12][index] + 0.035 * Math.sin(time * 0.6 + index))
  const facing = aim[0] > x ? 1 : -1
  const size = scale * [0.95, 0.72, 0.66][index]
  const noseX = x + facing * 34 * size
  const noseY = y + 14 * size
  const angle = Math.atan2(aim[1] - noseY, aim[0] - noseX) + Math.sin(time * 0.9 + index) * 0.1
  const reach = Math.hypot(aim[0] - noseX, aim[1] - noseY) + 60 * scale
  context.save()
  context.globalCompositeOperation = 'lighter'
  const light = context.createRadialGradient(noseX, noseY, 0, noseX, noseY, reach)
  light.addColorStop(0, 'rgba(255,248,214,0.6)')
  light.addColorStop(1, 'rgba(255,248,214,0.03)')
  context.fillStyle = light
  context.beginPath()
  context.moveTo(noseX, noseY)
  context.arc(noseX, noseY, reach, angle - 0.09, angle + 0.09)
  context.fill()
  context.restore()
  context.save()
  context.translate(x, y)
  context.scale(facing * size, size)
  context.rotate(0.12 + Math.sin(time * 0.7 + index) * 0.06)
  taper(context, '#1a2230', -10, -4, 9, -84, -14, 3)
  fillPolygon(context, '#1a2230', [[-80, -12], [-96, -36], [-86, -36], [-70, -12]])
  fillSoft(context, '#232e40', [[-26, 6], [-26, -16], [4, -24], [32, -14], [44, 4], [30, 17], [-10, 18]])
  fillSoft(context, '#9cd2ee', [[14, -15], [30, -11], [39, 2], [20, 2]])
  context.strokeStyle = '#1a2230'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(-22, 28)
  context.lineTo(34, 28)
  context.moveTo(-8, 17)
  context.lineTo(-12, 28)
  context.moveTo(18, 17)
  context.lineTo(22, 28)
  context.moveTo(2, -22)
  context.lineTo(2, -33)
  context.stroke()
  context.fillStyle = 'rgba(200,222,244,0.22)'
  context.beginPath()
  context.ellipse(2, -34, 74, 6, 0, 0, TAU)
  context.fill()
  const spin = Math.cos(time * 17 + index)
  context.fillStyle = '#4a5a72'
  context.fillRect(2 - 72 * spin, -35.5, 144 * spin, 3)
  context.beginPath()
  context.ellipse(-90, -25, 13 * Math.abs(Math.sin(time * 14)) + 2, 13, 0, 0, TAU)
  context.fillStyle = 'rgba(200,222,244,0.3)'
  context.fill()
  context.restore()
  drawGlow(context, noseX, noseY, 26 * size, '#fff4cc', 0.9)
  drawGlow(context, x - facing * 88 * size, y - 30 * size, 20 * size, '#ff4a4a', 0.25 + 0.6 * Math.max(0, Math.sin(time * 3 + index)))
}

function drawSea(context: Context, { width, height }: LivingSceneViewport, time: number, swell: number, scale: number, cold: number, warm: number) {
  for (let layer = 0; layer < 3; layer += 1) {
    const base = height * (0.832 + layer * 0.034)
    const tall = (9 + layer * 4 + swell * (34 - layer * 5)) * scale
    const top: Point[] = []
    for (let x = -20; x <= width + 20; x += 14) {
      const u = x / (230 * scale) + time * (0.6 + layer * 0.22) * (layer % 2 ? -1 : 1) + layer * 1.7
      const crest = Math.abs(Math.sin(u * 0.9)) ** 0.7
      top.push([x, base - tall * (1 - crest) * (1 + 0.3 * Math.sin(u * 0.37)) - Math.sin(u * 3.1) * 2.4 * scale])
    }
    const water = context.createLinearGradient(0, base - tall, 0, base + 46 * scale)
    water.addColorStop(0, ['#6d6878', '#3f5570', '#2a4058'][layer])
    water.addColorStop(0.5, ['#3a4660', '#22344e', '#15263a'][layer])
    water.addColorStop(1, '#0a1626')
    fillPolygon(context, water, [...top, [width + 20, height], [-20, height]])
    context.strokeStyle = `rgba(226,240,250,${0.35 + swell * 0.4})`
    context.lineWidth = (1.6 + swell * 2.6) * scale
    context.lineJoin = 'round'
    context.beginPath()
    top.forEach(([x, y]) => context.lineTo(x, y))
    context.stroke()
    // Luz do duelo e do incêndio na água.
    for (let glint = 0; glint < 22; glint += 1) {
      const place = wrap(Math.sin(glint * 12.9 + layer * 7) * 4375.5)
      const shine = Math.sin(time * (1.4 + place) + glint * 2)
      if (shine < 0) continue
      const left = place < 0.5
      const boost = left ? cold : warm
      context.fillStyle = withAlpha(left ? '#8fe2ff' : '#ffb070', shine * (0.28 + boost * 0.5))
      context.fillRect(place * width, base + (6 + (glint % 5) * 6) * scale, (26 + (glint % 4) * 18) * scale, 1.8 * scale)
    }
    if (swell > 0.35) {
      for (let foam = 0; foam < 6; foam += 1) {
        const point = top[Math.floor(wrap(foam * 0.17 + layer * 0.1 + time * 0.04) * (top.length - 1))]
        drawGlow(context, point[0], point[1] - 8 * scale, (18 + swell * 30) * scale, '#dfeefa', (swell - 0.35) * 0.8, false)
      }
    }
  }
}

const COATS = ['#d8a03a', '#4a7a9c', '#b8483c', '#5a8a62', '#7a5a92']
const UMBRELLAS = ['#e5483a', '#ffcf4a', '#38b8b0', '#f08a3a', '#c85a9a', '#4a8ae0']

function drawRunner(context: Context, x: number, y: number, size: number, facing: number, phase: number, index: number) {
  const pose = runPose(phase, 0.85)
  const covered = index % 4 !== 3
  if (covered) {
    pose.armL = [2.35 + Math.sin(phase) * 0.06, 0.55]
  } else {
    pose.armL = [2.5, 0.9]
    pose.armR = [2.3, 1]
  }
  context.fillStyle = 'rgba(4,8,16,0.5)'
  context.beginPath()
  context.ellipse(x, y + 2, size * 0.24, size * 0.03, 0, 0, TAU)
  context.fill()
  drawFigure(context, x, y, size, pose, {
    skin: ['#d9a273', '#8a5836', '#f0c8a0', '#a86d43'][index % 4], hair: ['#1c1512', '#4a2c1c', '#20181a'][index % 3],
    shirt: COATS[index % 5], shorts: '#222a3a', socks: '#222a3a', sleeve: 'long',
  }, facing)
  if (!covered) return
  const color = UMBRELLAS[index % 6]
  context.save()
  context.translate(x + facing * size * 0.2, y - size * 0.93 + pose.hip * size)
  context.rotate(facing * (0.2 + Math.sin(phase * 2) * 0.05))
  context.strokeStyle = '#d5dce6'
  context.lineWidth = size * 0.016
  context.beginPath()
  context.moveTo(0, size * 0.12)
  context.lineTo(0, -size * 0.24)
  context.stroke()
  const wide = size * 0.36
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-wide, -size * 0.02)
  context.bezierCurveTo(-wide * 0.9, -size * 0.32, wide * 0.9, -size * 0.32, wide, -size * 0.02)
  for (let rib = 3; rib >= 0; rib -= 1) {
    const right = -wide + ((rib + 1) / 4) * wide * 2
    context.quadraticCurveTo(right - wide * 0.25, -size * 0.075, right - wide * 0.5, -size * 0.02)
  }
  context.fill()
  context.strokeStyle = 'rgba(10,14,30,0.35)'
  context.lineWidth = size * 0.01
  context.beginPath()
  for (const rib of [-0.5, 0, 0.5]) {
    context.moveTo(0, -size * 0.24)
    context.quadraticCurveTo(rib * wide * 1.1, -size * 0.2, rib * wide, -size * 0.02)
  }
  context.stroke()
  context.fillStyle = 'rgba(255,230,190,0.4)'
  context.beginPath()
  context.ellipse(-wide * 0.35, -size * 0.17, wide * 0.3, size * 0.028, -0.5, 0, TAU)
  context.fill()
  context.restore()
}
