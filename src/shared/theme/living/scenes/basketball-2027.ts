import {
  POSES,
  createCrowd,
  createFalling,
  createFireworks,
  createLayer,
  createSprite,
  blendPose,
  drawFigure,
  drawGlow,
  drawWaterGlints,
  fillGradient,
  runPose,
  shade,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import { TAU, clamp, lerp, viewportScale } from './scene-utils'
import { drawShadow, handAt, hash, plant, poseAt, span, withArms } from './sports-kit'

type Context = CanvasRenderingContext2D
type Play = 'bring' | 'pass' | 'settle' | 'drive' | 'shoot' | 'shot' | 'dunk' | 'loose'
type Player = { team: 0 | 1; slot: number; u: number; speed: number; facing: number; stride: number; row: number; style: FigureStyle }

const MAROON = '#8a1538'
/** Altura do aro e gravidade em alturas de jogador. */
const RIM = 1.52
const GRAVITY = 4.6
const BALL = 0.072

const READY: Pose = { lean: 0.22, hip: 0, armL: [0.7, 1.1], armR: [0.4, 1.2], legL: [0.55, -0.85], legR: [-0.12, -0.6] }
const GUARD: Pose = { lean: 0.2, hip: 0, armL: [2.1, 0.35], armR: [1.35, 0.5], legL: [0.62, -0.9], legR: [-0.2, -0.65] }
const HOLD: Pose = { lean: 0.16, hip: 0, armL: [1, 1.05], armR: [0.85, 1.15], legL: [0.5, -0.8], legR: [0, -0.6] }
const CROUCH: Pose = { lean: 0.3, hip: 0, armL: [0.9, 1.3], armR: [0.8, 1.35], legL: [0.85, -1.4], legR: [0.45, -1.25] }
const SHOOT: Pose = { lean: -0.05, hip: 0, armL: [2.75, 0.12], armR: [2.35, 0.55], legL: [0.12, -0.25], legR: [-0.08, -0.35] }
const COCK: Pose = { lean: -0.2, hip: 0, armL: [2.75, 0.75], armR: [1.4, 0.6], legL: [0.95, -1.35], legR: [-0.45, -1] }
const SLAM: Pose = { lean: 0.22, hip: 0, armL: [2.5, -0.1], armR: [0.9, 0.7], legL: [0.55, -0.9], legR: [-0.55, -0.9] }
const SWING: Pose = { lean: -0.08, hip: 0, armL: [2.95, 0], armR: [0.4, 0.7], legL: [0.75, -1.1], legR: [0.35, -1.2] }
const PASS: Pose = { lean: 0.2, hip: 0, armL: [1.5, 0.05], armR: [1.4, 0.05], legL: [0.6, -0.5], legR: [-0.45, -0.3] }

/** Final em Doha: ginásio aberto para a baía, com jogadas completas e bola que quica de verdade. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: [MAROON, '#ffffff', '#a62a50', '#f3e6e6', '#6d0f2b', '#ffffff'], size: 9, rows: 5 })
    const fireworks = createFireworks(random, ['#ff9147', '#ffffff', '#e2487f', '#ffd9a0'])
    const paper = createFalling({
      random, count: 90, flip: true, speed: [0.08, 0.17], size: [0.5, 1.3],
      draw(context, index) {
        context.fillStyle = ['#ffffff', MAROON, '#ff9147'][index % 3]
        context.fillRect(-6, -3, 12, 6)
      },
    })
    const bay = createLayer(paintBay, 30)
    const arena = createLayer(paintArena, 20)
    const floor = createLayer(paintFloor)
    const ballSprite = createSprite(44, 44, paintBall, 4)
    const dhows = Array.from({ length: 4 }, (_, index) => ({ x: (index + random() * 0.6) / 4, speed: (index % 2 ? 1 : -1) * (0.006 + random() * 0.006), size: 0.6 + index * 0.16, phase: random() * TAU }))
    const players: Player[] = Array.from({ length: 6 }, (_, index) => {
      const team = index < 3 ? 0 : 1
      return {
        team, slot: index % 3, u: [0.3, 0.58, 0.76, 0.42, 0.68, 0.84][index], speed: 0, facing: team ? -1 : 1, stride: random() * TAU,
        row: [0.55, 0.85, 0.2, 0.7, 1, 0.35][index],
        style: {
          skin: ['#7b4a2d', '#d9a273', '#4f301f', '#c08457', '#8f5b3a', '#eac09a'][index],
          hair: index === 5 ? '#8a5a2c' : '#17100f',
          shirt: team ? '#fbf3ea' : MAROON,
          shorts: team ? '#fbf3ea' : MAROON,
          shoes: team ? '#ff9147' : '#ffffff',
          socks: '#ffffff',
          number: String([7, 11, 23, 4, 9, 15][index]),
          numberColor: team ? MAROON : '#ffffff',
        },
      }
    })
    const ball = { u: 0.3, z: 0.4, row: 0.55, vu: 0, vz: 0, spin: 0 }
    const flight = { fromU: 0, fromZ: 0, toU: 0, toZ: 0, fromRow: 0, toRow: 0, arc: 0, length: 1 }
    const net = [0, 0]
    const strays = [0, 1].map(() => ({ x: 2, z: 0, vz: 0, speed: 0 }))

    let time = 0
    let play: Play = 'bring'
    let clock = 0
    let attack: 0 | 1 = 0
    let handler = players[0]
    let possessions = 0
    let takeoff = 0
    let miss = false
    let wantDunk = false
    let party = 0
    let rockets = 0
    let nextRocket = 0
    let viewport: LivingSceneViewport = { width: 1280, height: 720, dpr: 1, density: 1 }

    const playerSize = (view: LivingSceneViewport) => 205 * viewportScale(view)
    const unit = () => playerSize(viewport) / viewport.width
    const rimU = (team: 0 | 1) => (team ? 0.055 + unit() * 0.19 : 0.945 - unit() * 0.19)
    const change = (next: Play) => {
      play = next
      clock = 0
    }
    const throwBall = (next: 'pass' | 'shot', toU: number, toZ: number, toRow: number, arc: number, length: number) => {
      Object.assign(flight, { fromU: ball.u, fromZ: ball.z, fromRow: ball.row, toU, toZ, toRow, arc, length })
      change(next)
    }
    const score = (speedZ: number) => {
      net[attack] = 1
      ball.u = rimU(attack)
      ball.z = RIM - 0.08
      ball.row = 0.4
      ball.vu = (attack ? 1 : -1) * 0.28
      ball.vz = speedZ
      party = Math.max(party, 0.45)
      change('loose')
    }
    const poseOf = (player: Player): Pose => {
      const moving = clamp(Math.abs(player.speed) / 0.9)
      const defends = player.team !== attack
      const sway = Math.sin(time * 3.2 + player.slot * 2) * 0.12
      const base = defends ? { ...GUARD, armL: [GUARD.armL[0] + sway, 0.35] as [number, number] } : READY
      const idle = plant({ ...base, lean: base.lean + sway * 0.2 })
      let pose = blendPose(idle, plant(runPose(player.stride, 0.92), 0.03), moving)
      if (player !== handler) {
        if (play === 'loose' && player.team === attack && clock < 1.5 && !miss) return blendPose(pose, plant(POSES.cheer, Math.abs(Math.sin(clock * 7)) * 0.06), Math.sin(span(clock, 0, 1.5) * Math.PI))
        return pose
      }
      if (play === 'bring' || play === 'settle' || play === 'drive') {
        const press = Math.abs(Math.cos(clock * 5.2))
        pose = withArms(pose, [0.3 + press * 0.42, 0.62 + press * 0.3], pose.armR)
      }
      if (play === 'pass') return blendPose(plant(PASS), pose, span(clock, 0.2, 0.5))
      if (play === 'shoot') return plant(poseAt(clock, [[0, HOLD], [0.28, CROUCH], [0.62, SHOOT]]), airOf())
      if (play === 'shot') return plant(poseAt(clock, [[0.25, SHOOT], [0.6, CROUCH], [0.95, READY]]), airOf())
      if (play === 'dunk') return plant(poseAt(clock, [[0, pose], [0.3, COCK], [0.42, COCK], [0.56, SLAM], [0.75, SWING]]), airOf())
      if (play === 'loose' && takeoff) return plant(poseAt(clock, [[0, SLAM], [0.18, SWING], [0.5, SWING], [0.75, CROUCH], [1.1, POSES.cheer], [1.8, POSES.cheer], [2.2, READY]]), airOf())
      return pose
    }
    const airOf = () => {
      if (play === 'shoot') return Math.sin(span(clock, 0.3, 0.9) * Math.PI) * 0.3
      if (play === 'shot') return Math.sin(span(clock + 0.62, 0.3, 0.95) * Math.PI) * 0.3
      if (play === 'dunk') return Math.sin(span(clock, 0.1, 0.56) * Math.PI * 0.5) * 0.5
      if (play === 'loose' && takeoff) return clock < 0.42 ? lerp(0.5, 0.42, clock / 0.42) : 0.42 * (1 - span(clock, 0.42, 0.74) ** 2)
      return 0
    }
    /** Mão do dono da bola em unidades de quadra. */
    const grip = (player: Player) => {
      const hand = handAt(0, 0, 1, poseOf(player), player.facing)
      return { u: player.u + hand.x * unit(), z: -hand.y }
    }
    const targetOf = (player: Player) => {
      const dir = attack ? -1 : 1
      if (player.team === attack) {
        if (player === handler && (play === 'shoot' || play === 'shot' || play === 'dunk' || play === 'settle')) return player.u
        if (player === handler && play === 'drive') return rimU(attack) - dir * unit() * 1.05
        return 0.5 + dir * [-0.08, 0.23, 0.34][player.slot] + Math.sin(time * 0.6 + player.slot * 2) * 0.02
      }
      if (play === 'loose' && player.slot === 0 && clock > 0.7) return ball.u + dir * unit() * 0.24
      const mark = players.find((other) => other.team === attack && other.slot === player.slot) ?? player
      return clamp(mark.u + dir * Math.min(0.13, unit() * 0.75), 0.08, 0.92)
    }

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        clock += delta
        party *= Math.exp(-0.36 * delta)
        net[0] *= Math.exp(-1.7 * delta)
        net[1] *= Math.exp(-1.7 * delta)
        const k = unit()
        const dir = attack ? -1 : 1

        players.forEach((player) => {
          const airborne = player === handler && (play === 'dunk' || (play === 'loose' && takeoff && clock < 1.9) || play === 'shoot' || play === 'shot')
          const distance = (targetOf(player) - player.u) / k
          const top = player === handler ? 1.75 : 1.95
          const wanted = airborne ? 0 : clamp(distance * 2.6, -top, top)
          player.speed += clamp(wanted - player.speed, -7 * delta, 7 * delta)
          if (airborne) player.speed = 0
          player.u += player.speed * k * delta
          player.stride += player.speed * player.facing * delta * 4.1
          const look = Math.abs(player.speed) > 0.8 ? Math.sign(player.speed) : player.team === attack ? dir : -dir
          player.facing = clamp(player.facing + clamp(look - player.facing, -15 * delta, 15 * delta), -1, 1)
        })

        if (play === 'bring' || play === 'settle' || play === 'drive') {
          const hand = grip(handler)
          const press = Math.abs(Math.cos(clock * 5.2))
          ball.u = hand.u + handler.facing * 0.05 * k
          ball.z = BALL + (hand.z - BALL * 1.6) * (1 - (1 - press) ** 2)
          ball.row = handler.row
          ball.spin += handler.speed * delta * 3
        }
        if (play === 'bring' && clock > 0.8 && Math.abs(targetOf(handler) - handler.u) < 0.05) {
          const mate = players.find((player) => player.team === attack && player.slot === 1) ?? handler
          const hand = grip(handler)
          ball.u = hand.u
          ball.z = hand.z
          throwBall('pass', mate.u - dir * k * 0.2, 0.72, mate.row, 0.12, 0.5)
        } else if (play === 'pass' && clock >= flight.length) {
          handler = players.find((player) => player.team === attack && player.slot === 1) ?? handler
          takeoff = 0
          possessions += 1
          change(wantDunk || (possessions % 2 === 1 && !miss) ? 'drive' : 'settle')
          wantDunk = false
        } else if (play === 'settle' && clock > 0.62) change('shoot')
        else if (play === 'drive' && Math.abs(targetOf(handler) - handler.u) / k < 0.3) {
          takeoff = handler.u
          change('dunk')
        } else if (play === 'shoot') {
          const hand = grip(handler)
          ball.u = hand.u
          ball.z = hand.z + 0.05
          if (clock > 0.62) {
            const reach = Math.abs(rimU(attack) - ball.u) / k
            throwBall('shot', rimU(attack) - (miss ? dir * k * 0.12 : 0), RIM + 0.06, 0.4, 0.55 + reach * 0.12, 0.85 + reach * 0.1)
          }
        } else if (play === 'dunk') {
          const end = rimU(attack) - dir * k * 0.22
          handler.u = lerp(takeoff, end, Math.sin(span(clock, 0, 0.56) * Math.PI * 0.5))
          const hand = grip(handler)
          ball.u = hand.u
          ball.z = hand.z + 0.03
          ball.row = lerp(handler.row, 0.4, span(clock, 0, 0.5))
          if (clock > 0.56) {
            emitAudioEvent?.({ cue: 'impact', x: rimU(attack), intensity: 0.35 })
            score(-2.4)
          }
        } else if (play === 'shot' && clock >= flight.length) {
          takeoff = 0
          if (miss) {
            miss = false
            ball.vu = -dir * 0.95
            ball.vz = 1.5
            change('loose')
          } else score(-0.9)
        }
        if (play === 'pass' || play === 'shot') {
          const t = clamp(clock / flight.length)
          ball.u = lerp(flight.fromU, flight.toU, t)
          ball.z = lerp(flight.fromZ, flight.toZ, t) + 4 * t * (1 - t) * flight.arc
          ball.row = lerp(flight.fromRow, flight.toRow, t)
          ball.spin -= delta * 7 * dir
        }
        if (play === 'loose') {
          ball.vz -= GRAVITY * delta
          ball.z += ball.vz * delta
          ball.u = clamp(ball.u + ball.vu * k * delta, 0.03, 0.97)
          ball.spin += ball.vu * delta * 9
          if (ball.z < BALL) {
            ball.z = BALL
            ball.vz = Math.abs(ball.vz) * 0.74
          }
          const keeper = players.find((player) => player.team !== attack && player.slot === 0)
          if (keeper && clock > 1.9 && ball.z < 0.62 && Math.abs(keeper.u - ball.u) < k * 0.5) {
            attack = attack ? 0 : 1
            handler = keeper
            takeoff = 0
            change('bring')
          }
        }

        strays.forEach((stray) => {
          if (stray.x > 1.4) return
          stray.x += stray.speed * delta
          stray.vz -= GRAVITY * 0.8 * delta
          stray.z += stray.vz * delta
          if (stray.z < 0) {
            stray.z = 0
            stray.vz = Math.abs(stray.vz) * 0.86
          }
        })
        nextRocket -= delta
        if (rockets > 0 && nextRocket <= 0) {
          rockets -= 1
          nextRocket = 0.36
          fireworks.launch((0.18 + random() * 0.64) * viewport.width, viewport.height * 0.5, viewport.height * (0.17 + random() * 0.14), 110 + random() * 70)
        }
        fireworks.update(delta)
        paper.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') party = Math.max(party, 0.4)
        if (moment === 'wrong') {
          miss = true
          strays.forEach((stray, index) => Object.assign(stray, { x: -0.1 - index * 0.22, z: 1.1 + index * 0.3, vz: 0, speed: 0.36 }))
        }
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'game-end' ? 1.7 : 1.1
          rockets = moment === 'game-end' ? 14 : 6
          nextRocket = 0
          wantDunk = true
          miss = false
        }
      },
      render(context, view) {
        const { width, height } = view
        const scale = viewportScale(view)
        const size = playerSize(view)
        const drift = Math.sin(time * 0.11)
        const groundY = (row: number) => height * lerp(0.815, 0.925, row)

        bay.draw(context, view, drift * 6)
        fireworks.draw(context)
        dhows.forEach((dhow) => {
          const x = ((((dhow.x + time * dhow.speed) % 1.2) + 1.2) % 1.2 - 0.1) * width
          drawDhow(context, x, height * (0.475 + dhow.size * 0.03) + Math.sin(time * 1.1 + dhow.phase) * 2, dhow.size * 74 * scale, Math.sign(dhow.speed), Math.sin(time * 0.9 + dhow.phase) * 0.03)
        })
        drawWaterGlints(context, 0, height * 0.468, width, height * 0.57, time, '#ffc58f', 0.8)
        arena.draw(context, view, drift * 10)
        drawBeams(context, width, height, time, party)

        const standTop = height * 0.55
        crowd.draw(context, 0, standTop, width, time, 0.35 + party * 0.6, Math.max(scale, (height * 0.12) / 112))
        floor.draw(context, view)
        drawFloorLights(context, width, height, time, party)

        const order = players.map((player) => ({ player, pose: poseOf(player), y: groundY(player.row) })).sort((a, b) => a.y - b.y)
        context.save()
        context.globalAlpha = 0.24
        order.forEach(({ player, pose, y }) => {
          context.save()
          context.translate(0, y * 2 + size * 0.02)
          context.scale(1, -1)
          drawFigure(context, player.u * width, y, size, pose, player.style, player.facing)
          context.restore()
        })
        context.restore()

        drawHoop(context, width * 0.945, groundY(0.4), size, 1, net[0], time)
        drawHoop(context, width * 0.055, groundY(0.4), size, -1, net[1], time)
        const ballY = groundY(ball.row) - ball.z * size
        const paintBallNow = () => {
          drawShadow(context, ball.u * width, groundY(ball.row) + 2, size * (0.09 + ball.z * 0.02), 0.36 / (1 + ball.z))
          ballSprite(context, ball.u * width, ballY, (size * BALL) / 20, ball.spin)
        }
        order.forEach(({ player, pose, y }) => {
          drawShadow(context, player.u * width, y + 2, size * 0.2, 0.34)
          if (player === handler && play !== 'loose') paintBallNow()
          drawFigure(context, player.u * width, y, size, pose, player.style, player.facing)
        })
        if (play === 'loose') paintBallNow()

        strays.forEach((stray) => {
          if (stray.x > 1.2) return
          ballSprite(context, stray.x * width, height * 0.95 - 40 * scale - stray.z * 210 * scale, 1.9 * scale, stray.x * 14)
        })
        if (party > 0.2) {
          context.save()
          context.globalAlpha = clamp(party * 1.3 - 0.25)
          paper.draw(context, view)
          context.restore()
        }
      },
    }
  },
}

/** Baía de Doha à noite, com torres curvas e reflexos. */
function paintBay(context: Context, { width, height }: LivingSceneViewport) {
  const water = height * 0.465
  fillGradient(context, -30, 0, width + 60, water, [[0, '#0d0820'], [0.45, '#37113a'], [0.8, '#8c2c46'], [1, '#e0714a']])
  for (let star = 0; star < 90; star += 1) {
    context.fillStyle = `rgba(255,240,230,${0.25 + hash(star) * 0.6})`
    context.fillRect(hash(star + 31) * width, hash(star + 71) * height * 0.32, 1.7, 1.7)
  }
  const moonX = width * 0.29
  const moonY = height * 0.215
  drawGlow(context, moonX, moonY, height * 0.14, '#ffd9b0', 0.5)
  context.fillStyle = '#ffeed2'
  context.beginPath()
  context.arc(moonX, moonY, height * 0.036, 0.6, TAU * 0.5 + 1.4)
  context.quadraticCurveTo(moonX - height * 0.012, moonY + height * 0.004, moonX + height * 0.029, moonY + height * 0.021)
  context.fill()

  const step = Math.max(26, width / 34)
  let index = 0
  for (let x = -20; x < width + 30; x += step * (0.8 + hash(index) * 0.6)) {
    index += 1
    const cluster = Math.exp(-(((x / width - 0.6) / 0.24) ** 2)) + Math.exp(-(((x / width - 0.2) / 0.1) ** 2)) * 0.5
    const tall = height * (0.035 + cluster * 0.2 * (0.55 + hash(index + 9) * 0.6))
    paintTower(context, x, water, step * (0.62 + hash(index + 4) * 0.4), tall, index)
  }
  fillGradient(context, -30, water, width + 60, height * 0.12, [[0, '#c65c49'], [0.2, '#5b1f42'], [1, '#170a26']])
  context.save()
  context.globalAlpha = 0.28
  context.translate(0, water * 2)
  context.scale(1, -1)
  context.beginPath()
  context.rect(-30, water - height * 0.1, width + 60, height * 0.1)
  context.clip()
  index = 0
  for (let x = -20; x < width + 30; x += step * (0.8 + hash(index) * 0.6)) {
    index += 1
    paintTower(context, x, water, step * 0.7, height * 0.09, index)
  }
  context.restore()
  context.fillStyle = '#ffd08c'
  for (let x = -20; x < width + 20; x += 13) context.fillRect(x, water - 2, 3, 3)
}

function paintTower(context: Context, x: number, base: number, wide: number, tall: number, seed: number) {
  const kind = seed % 5
  const tone = ['#2c1440', '#38194a', '#231036'][seed % 3]
  const glow = ['#ffb36b', '#ff7fa0', '#ffe0a8', '#9ad7ff'][seed % 4]
  const top = base - tall
  context.save()
  context.beginPath()
  if (kind === 0) {
    context.moveTo(x, base)
    context.quadraticCurveTo(x - wide * 0.24, base - tall * 0.5, x + wide * 0.5, top - tall * 0.12)
    context.quadraticCurveTo(x + wide * 1.24, base - tall * 0.5, x + wide, base)
  } else if (kind === 1) {
    context.moveTo(x, base)
    context.lineTo(x, top + tall * 0.2)
    context.quadraticCurveTo(x + wide * 0.1, top, x + wide, top - tall * 0.08)
    context.quadraticCurveTo(x + wide * 0.72, base - tall * 0.4, x + wide, base)
  } else if (kind === 2) {
    context.moveTo(x + wide * 0.1, base)
    context.quadraticCurveTo(x + wide * 0.36, base - tall * 0.5, x, top)
    context.lineTo(x + wide, top)
    context.quadraticCurveTo(x + wide * 0.64, base - tall * 0.5, x + wide * 0.9, base)
  } else if (kind === 3) {
    context.moveTo(x, base)
    context.lineTo(x, top + wide * 0.4)
    context.arc(x + wide / 2, top + wide * 0.4, wide / 2, Math.PI, 0)
    context.lineTo(x + wide, base)
  } else {
    context.rect(x, top, wide, tall)
  }
  context.closePath()
  context.fillStyle = tone
  context.fill()
  context.strokeStyle = glow
  context.lineWidth = 1.3
  context.globalAlpha *= 0.75
  context.stroke()
  context.clip()
  for (let y = top - tall * 0.1, row = 0; y < base - 3; y += 6.5, row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if (hash(seed * 77 + row * 7 + column) < 0.42) continue
      context.fillStyle = hash(seed + row + column * 9) > 0.2 ? '#ffc987' : glow
      context.fillRect(x + (column + 0.25) * (wide / 5), y, wide / 9, 2.4)
    }
  }
  context.restore()
}

/** Moldura do ginásio: cobertura curva, costelas e faixa serrilhada. */
function paintArena(context: Context, { width, height }: LivingSceneViewport) {
  const left = width * 0.1
  const right = width * 0.9
  const top = height * 0.135
  const bottom = height * 0.6
  const opening = () => {
    context.moveTo(left, bottom)
    context.bezierCurveTo(left - width * 0.015, height * 0.3, left + width * 0.06, top, width * 0.5, top)
    context.bezierCurveTo(right - width * 0.06, top, right + width * 0.015, height * 0.3, right, bottom)
  }
  const roof = context.createLinearGradient(0, 0, 0, bottom)
  roof.addColorStop(0, '#1c0a18')
  roof.addColorStop(0.5, '#47122f')
  roof.addColorStop(1, '#270c1f')
  context.fillStyle = roof
  context.beginPath()
  context.rect(-20, 0, width + 40, bottom)
  opening()
  context.fill('evenodd')
  context.save()
  context.beginPath()
  context.rect(-20, 0, width + 40, bottom)
  opening()
  context.clip('evenodd')
  for (let rib = -9; rib <= 9; rib += 1) {
    context.strokeStyle = rib % 3 ? 'rgba(255,160,130,0.13)' : 'rgba(255,190,150,0.34)'
    context.lineWidth = rib % 3 ? 2 : 4
    context.beginPath()
    context.moveTo(width * (0.5 + rib * 0.044), top)
    context.quadraticCurveTo(width * (0.5 + rib * 0.07), height * 0.06, width * (0.5 + rib * 0.11), -20)
    context.stroke()
  }
  // Camarotes laterais com gente.
  ;[-1, 1].forEach((side) => {
    for (let row = 0; row < 11; row += 1) {
      const y = height * (0.27 + row * 0.028)
      context.fillStyle = row % 4 === 3 ? '#ff9b62' : '#1a0815'
      context.fillRect(side < 0 ? -20 : right - 10, y + height * 0.012, width * 0.1 + 30, row % 4 === 3 ? 2.5 : 4)
      if (row % 4 === 3) continue
      for (let seat = 0; seat < 13; seat += 1) {
        const pick = hash(seat + row * 19 + side * 5)
        context.fillStyle = pick > 0.55 ? '#c9a9b2' : pick > 0.25 ? '#7d1a3c' : '#4b2030'
        const x = side < 0 ? (seat / 13) * width * 0.12 - 10 : width - (seat / 13) * width * 0.12 + 5
        context.beginPath()
        context.arc(x, y, height * 0.0062, 0, TAU)
        context.fill()
      }
    }
  })
  context.restore()
  // Borda serrilhada em grená e branco.
  const arc = (u: number) => {
    const angle = Math.PI * (1 - u)
    return { x: width * 0.5 + Math.cos(angle) * width * 0.405, y: top + height * 0.27 - Math.sin(angle) ** 0.72 * height * 0.27 }
  }
  const teeth = Math.round(width / 26)
  context.fillStyle = '#fff4ea'
  context.beginPath()
  for (let index = 0; index <= teeth; index += 1) {
    const { x, y } = arc(index / teeth)
    context.lineTo(x, y - (index % 2 ? 2 : 15))
  }
  for (let index = teeth; index >= 0; index -= 1) {
    const { x, y } = arc(index / teeth)
    context.lineTo(x, y + 4)
  }
  context.fill()
  // Treliça de luz.
  const truss = height * 0.165
  context.strokeStyle = '#0f0710'
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(width * 0.14, truss)
  context.lineTo(width * 0.86, truss)
  context.moveTo(width * 0.14, truss + 17)
  context.lineTo(width * 0.86, truss + 17)
  context.lineWidth = 2.5
  for (let x = width * 0.14, up = false; x < width * 0.86; x += 17, up = !up) context.lineTo(x, truss + (up ? 0 : 17))
  context.stroke()
  // Parapeito da arquibancada.
  fillGradient(context, -20, height * 0.545, width + 40, height * 0.14, [[0, '#3a0f28'], [1, '#14060f']])
  context.fillStyle = '#ff9147'
  context.fillRect(-20, height * 0.543, width + 40, 3)
}

function paintFloor(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * 0.685
  fillGradient(context, 0, top, width, height - top, [[0, '#b06a35'], [0.4, '#cf8443'], [1, '#8a4a25']])
  const middle = width / 2
  for (let board = -34; board <= 34; board += 1) {
    context.fillStyle = `rgba(${board % 2 ? '70,24,10' : '255,205,140'},${0.05 + hash(board) * 0.09})`
    context.beginPath()
    context.moveTo(middle + board * width * 0.026, top)
    context.lineTo(middle + (board + 1) * width * 0.026, top)
    context.lineTo(middle + (board + 1) * width * 0.043, height)
    context.lineTo(middle + board * width * 0.043, height)
    context.fill()
  }
  const back = height * 0.725
  const front = height * 0.985
  const slope = (y: number) => 0.4 + ((y - back) / (front - back)) * 0.1
  ;[-1, 1].forEach((side) => {
    context.fillStyle = 'rgba(138,21,56,0.88)'
    context.beginPath()
    const upper = height * 0.785
    const lower = height * 0.905
    context.moveTo(middle + side * width * 0.56, upper)
    context.lineTo(middle + side * width * 0.265, upper)
    context.lineTo(middle + side * width * 0.3, lower)
    context.lineTo(middle + side * width * 0.6, lower)
    context.closePath()
    context.fill()
    context.strokeStyle = '#fff1e0'
    context.lineWidth = 3
    context.stroke()
    context.beginPath()
    context.ellipse(middle + side * width * 0.46, height * 0.845, width * 0.28, height * 0.095, 0, side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, side > 0 ? Math.PI * 1.5 : Math.PI * 0.5)
    context.stroke()
  })
  context.strokeStyle = '#fff1e0'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(middle - width * slope(back) * 1.18, back)
  context.lineTo(middle + width * slope(back) * 1.18, back)
  context.moveTo(-10, front)
  context.lineTo(width + 10, front)
  context.moveTo(middle, back)
  context.lineTo(middle, front)
  context.stroke()
  context.fillStyle = 'rgba(138,21,56,0.8)'
  context.beginPath()
  context.ellipse(middle, height * 0.85, width * 0.085, height * 0.05, 0, 0, TAU)
  context.fill()
  context.stroke()
  // Placas de led na beira da quadra.
  fillGradient(context, 0, top - height * 0.018, width, height * 0.028, [[0, '#2b0a1d'], [1, '#6b1431']])
  for (let x = 0; x < width; x += 46) {
    context.fillStyle = (x / 46) % 2 ? '#ff9147' : '#fff1e0'
    context.fillRect(x + 8, top - height * 0.008, 28, 3)
  }
}

function paintBall(context: Context) {
  const skin = context.createRadialGradient(-7, -8, 1, 0, 0, 21)
  skin.addColorStop(0, '#ffc07a')
  skin.addColorStop(0.5, '#ee7a2a')
  skin.addColorStop(1, '#9c3d12')
  context.fillStyle = skin
  context.beginPath()
  context.arc(0, 0, 20, 0, TAU)
  context.fill()
  context.strokeStyle = '#3a160c'
  context.lineWidth = 1.7
  context.stroke()
  context.beginPath()
  context.moveTo(-20, 0)
  context.lineTo(20, 0)
  context.moveTo(0, -20)
  context.lineTo(0, 20)
  context.moveTo(-14, -14)
  context.quadraticCurveTo(-3, 0, -14, 14)
  context.moveTo(14, -14)
  context.quadraticCurveTo(3, 0, 14, 14)
  context.stroke()
}

function drawDhow(context: Context, x: number, y: number, size: number, facing: number, tilt: number) {
  context.save()
  context.translate(x, y)
  context.scale(facing, 1)
  context.rotate(tilt)
  context.fillStyle = '#26101f'
  context.beginPath()
  context.moveTo(-size * 0.55, -size * 0.2)
  context.quadraticCurveTo(-size * 0.4, size * 0.1, 0, size * 0.09)
  context.quadraticCurveTo(size * 0.4, size * 0.08, size * 0.72, -size * 0.26)
  context.quadraticCurveTo(size * 0.2, -size * 0.04, -size * 0.55, -size * 0.2)
  context.fill()
  context.strokeStyle = '#ffb36b'
  context.lineWidth = Math.max(1, size * 0.02)
  context.beginPath()
  context.moveTo(-size * 0.55, -size * 0.2)
  context.quadraticCurveTo(size * 0.2, -size * 0.04, size * 0.72, -size * 0.26)
  context.stroke()
  context.strokeStyle = '#26101f'
  context.lineWidth = size * 0.035
  context.beginPath()
  context.moveTo(-size * 0.02, 0)
  context.lineTo(size * 0.04, -size * 0.95)
  context.stroke()
  context.fillStyle = '#ffe2c4'
  context.beginPath()
  context.moveTo(size * 0.62, -size * 0.32)
  context.quadraticCurveTo(size * 0.42, -size * 0.85, -size * 0.32, -size * 1.18)
  context.quadraticCurveTo(-size * 0.02, -size * 0.6, -size * 0.34, -size * 0.24)
  context.quadraticCurveTo(size * 0.1, -size * 0.32, size * 0.62, -size * 0.32)
  context.fill()
  context.fillStyle = 'rgba(138,21,56,0.35)'
  context.beginPath()
  context.moveTo(size * 0.62, -size * 0.32)
  context.quadraticCurveTo(size * 0.1, -size * 0.32, -size * 0.34, -size * 0.24)
  context.lineTo(-size * 0.2, -size * 0.5)
  context.fill()
  context.restore()
  drawGlow(context, x - facing * size * 0.4, y - size * 0.22, size * 0.24, '#ffc36b', 0.9)
}

function drawBeams(context: Context, width: number, height: number, time: number, party: number) {
  context.save()
  context.globalCompositeOperation = 'lighter'
  const count = width < 700 ? 4 : 6
  for (let index = 0; index < count; index += 1) {
    const x = width * lerp(0.17, 0.83, index / (count - 1))
    const y = height * 0.19
    const swing = Math.sin(time * (0.32 + (index % 3) * 0.07 + party * 0.05) + index * 1.3) * width * 0.12
    const foot = height * 0.9
    const wide = width * 0.05
    const color = index % 2 ? '255,210,170' : '255,140,120'
    const gradient = context.createLinearGradient(0, y, 0, foot)
    gradient.addColorStop(0, `rgba(${color},${0.24 + party * 0.1})`)
    gradient.addColorStop(1, `rgba(${color},0)`)
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(x - 6, y)
    context.lineTo(x + swing - wide, foot)
    context.lineTo(x + swing + wide, foot)
    context.lineTo(x + 6, y)
    context.fill()
    drawGlow(context, x, y, 34 * (height / 720), '#fff0dc', 0.95)
  }
  context.restore()
}

function drawFloorLights(context: Context, width: number, height: number, time: number, party: number) {
  const count = width < 700 ? 4 : 6
  for (let index = 0; index < count; index += 1) {
    const x = width * lerp(0.17, 0.83, index / (count - 1)) + Math.sin(time * (0.32 + (index % 3) * 0.07 + party * 0.05) + index * 1.3) * width * 0.12
    context.save()
    context.translate(x, height * 0.86)
    context.scale(1, 0.32)
    drawGlow(context, 0, 0, width * 0.1, index % 2 ? '#ffd2a8' : '#ff9a78', 0.32 + party * 0.1)
    context.restore()
  }
}

/** Tabela vista de lado, com aro à frente e rede que balança. */
function drawHoop(context: Context, x: number, floorY: number, size: number, side: number, swish: number, time: number) {
  const rimY = floorY - RIM * size
  const rimX = x - side * size * 0.19
  const shake = Math.sin(time * 19) * swish * size * 0.012
  context.strokeStyle = '#2a0c1e'
  context.lineCap = 'round'
  context.lineWidth = size * 0.075
  context.beginPath()
  context.moveTo(x + side * size * 0.5, floorY)
  context.lineTo(x + side * size * 0.46, floorY - size * 0.9)
  context.lineTo(x + side * size * 0.02, rimY - size * 0.1)
  context.stroke()
  context.strokeStyle = '#7d1a3c'
  context.lineWidth = size * 0.03
  context.stroke()

  context.beginPath()
  context.moveTo(x - side * size * 0.045, rimY + size * 0.1 + shake)
  context.lineTo(x - side * size * 0.045, rimY - size * 0.46 + shake)
  context.lineTo(x + side * size * 0.1, rimY - size * 0.4 + shake)
  context.lineTo(x + side * size * 0.1, rimY + size * 0.15 + shake)
  context.closePath()
  context.fillStyle = 'rgba(214,236,255,0.34)'
  context.fill()
  context.strokeStyle = '#fff4ea'
  context.lineWidth = size * 0.018
  context.stroke()

  const radius = size * 0.125
  const loop = size * 0.034
  const deep = size * (0.2 + Math.sin(time * 13) * swish * 0.045)
  context.strokeStyle = 'rgba(255,250,244,0.92)'
  context.lineWidth = size * 0.009
  context.beginPath()
  const strands = 8
  const knot = (index: number, level: number) => {
    const angle = ((index + (level % 2) * 0.5) / strands) * TAU
    const narrow = 1 - level * 0.13 + Math.sin(time * 15 - level * 1.4) * swish * 0.16
    return [
      rimX + Math.cos(angle) * radius * narrow + Math.sin(time * 11 - level) * swish * size * 0.02 * level * 0.5,
      rimY + shake + Math.sin(angle) * loop * narrow + (deep * level) / 4,
    ] as const
  }
  for (let level = 0; level < 4; level += 1) {
    for (let index = 0; index < strands; index += 1) {
      const [fromX, fromY] = knot(index, level)
      const next = level % 2 ? [index, index + 1] : [index - 1, index]
      next.forEach((target) => {
        const [toX, toY] = knot(target, level + 1)
        context.moveTo(fromX, fromY)
        context.lineTo(toX, toY)
      })
    }
  }
  context.stroke()
  context.strokeStyle = shade('#ff6a2b', swish * 0.3)
  context.lineWidth = size * 0.024
  context.beginPath()
  context.ellipse(rimX, rimY + shake, radius, loop, 0, 0, TAU)
  context.moveTo(rimX + side * radius, rimY + shake)
  context.lineTo(x - side * size * 0.03, rimY + shake)
  context.stroke()
}
