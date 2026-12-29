import {
  POSES,
  blendPose,
  createCrowd,
  createFalling,
  createFireworks,
  createFlag,
  createLayer,
  drawGlow,
  fillGradient,
  ridgePath,
  runPose,
  shade,
  walkPose,
  withAlpha,
  type FigureStyle,
  type Pose,
} from '../scene-kit'
import type { LivingSceneRenderer, LivingSceneViewport } from '../types'
import {
  createBeam, drawActor, drawBall, drawPonytail, drawShadow, festiveScale, follow, paintArgentina, paintBrazil, paintJapan, paintNordic, paintPitch, paintStripes,
} from './festive-figures'
import { TAU, clamp, lerp, smoothstep } from './scene-utils'

type Context = CanvasRenderingContext2D
type Track = ReadonlyArray<readonly [number, number]>

const YELLOW = '#ffd43b'
const GREEN = '#2fd27a'
const RIBBONS = ['#ffd43b', '#2fd27a', '#ff4f8b', '#3aa0ff', '#ff8a3d']
const FIELD = 0.66

/* Roteiro da jogada, em segundos. */
const LOOP = 11.8
const PASS = 2.3
const RECEIVE = 3.1
const SHOT = 4.45
const GOAL = 5
const KICKOFF: Pose = { lean: 0.12, hip: 0, armL: [0.5, 0.8], armR: [-0.5, 0.9], legL: [0.3, -0.35], legR: [-0.25, -0.25] }
const HEAD_IN_HANDS: Pose = { ...POSES.stand, lean: 0.12, armL: [2.2, 1.5], armR: [-2.2, -1.5] }
const REACH: Pose = { lean: -0.12, hip: 0, armL: [2.9, 0.15], armR: [-3, -0.1], legL: [0.3, -0.5], legR: [-0.4, -0.7] }

/** Final noturna: corrida, passe, chute, rede balançando e a comemoração das jogadoras. */
export const renderer: LivingSceneRenderer = {
  create({ random, emitAudioEvent }) {
    const crowd = createCrowd({ random, colors: [YELLOW, GREEN, '#ffffff', '#ff5c8a', '#3a8dff', '#ff8a3d', '#8a5cff'], size: 10, rows: 6 })
    const backdrop = createLayer(paintStadium, 40)
    const pitch = createLayer(paintField)
    const beam = createBeam('rgba(214,255,236,0.62)')
    const fireworks = createFireworks(random, [YELLOW, GREEN, '#ff6fa5', '#7cc4ff'])
    const confetti = createFalling({
      random,
      count: 110,
      flip: true,
      speed: [0.05, 0.14],
      draw(context, index) {
        context.fillStyle = RIBBONS[index % 5]
        context.fillRect(-6, -3.5, 12, 7)
      },
    })
    const painters: Array<(context: Context, width: number, height: number) => void> = [
      paintBrazil,
      (context, width, height) => paintStripes(context, width, height, [['#002395', 1], ['#ffffff', 1], ['#ed2939', 1]], true),
      paintJapan,
      (context, width, height) => paintStripes(context, width, height, [['#008751', 1], ['#ffffff', 1], ['#008751', 1]], true),
      (context, width, height) => paintNordic(context, width, height, '#006aa7', '#fecc02'),
      (context, width, height) => paintStripes(context, width, height, [['#fcd116', 2], ['#003893', 1], ['#ce1126', 1]]),
      (context, width, height) => paintStripes(context, width, height, [['#000000', 1], ['#dd0000', 1], ['#ffce00', 1]]),
      paintArgentina,
      (context, width, height) => paintStripes(context, width, height, [['#009246', 1], ['#ffffff', 1], ['#ce2b37', 1]], true),
      (context, width, height) => paintStripes(context, width, height, [['#ae1c28', 1], ['#ffffff', 1], ['#21468b', 1]]),
    ]
    const flags = painters.map((paint, index) => ({
      wave: createFlag(108, 72, (context) => paint(context, 108, 72)),
      x: (index + 0.3 + random() * 0.4) / painters.length,
      row: index % 2,
      phase: random() * TAU,
    }))
    const sparkles = Array.from({ length: 34 }, () => ({ x: random(), y: random(), phase: random() * TAU }))

    let time = 0
    let play = 1.1
    let cheer = 0
    let party = 0
    let rush = false
    let miss = false
    let sigh = 0
    let rocketIn = 5
    let current: LivingSceneViewport | null = null

    return {
      resize(viewport) {
        current = viewport
      },
      update(delta) {
        time += delta
        const before = play
        play += delta * (rush && play < GOAL ? 1.7 : 1)
        if (before < GOAL && play >= GOAL) {
          rush = false
          cheer = miss ? 0 : 1
          if (!miss) emitAudioEvent?.({ cue: 'flare', x: 0.85, intensity: 0.35 })
        }
        if (play >= LOOP) {
          play -= LOOP
          miss = false
        }
        cheer *= Math.exp(-0.28 * delta)
        party *= Math.exp(-0.35 * delta)
        sigh = Math.max(0, sigh - delta)
        rocketIn -= delta * (1 + party * 9 + cheer * 3)
        if (rocketIn <= 0 && current) {
          fireworks.launch((0.08 + random() * 0.84) * current.width, current.height * 0.34, current.height * (0.08 + random() * 0.14), 130 + random() * 90)
          rocketIn = 3.6
        }
        fireworks.update(delta)
        confetti.update(delta)
      },
      react(moment) {
        if (moment === 'card-open') confetti.gust()
        if (moment === 'wrong') {
          miss = play < SHOT
          rush = miss
          sigh = 3
        }
        if (moment === 'correct' || moment === 'game-end') {
          party = moment === 'correct' ? 1 : 1.7
          rocketIn = 0
          miss = false
          rush = play < GOAL
          confetti.gust()
        }
      },
      render(context, viewport) {
        const { width, height } = viewport
        const scale = festiveScale(viewport)
        // A torcida murcha por um instante depois de um erro.
        const energy = clamp(0.35 + cheer * 0.7 + party * 0.6, 0, 1.3) * (1 - Math.sin((sigh / 3) * Math.PI) * 0.85)
        const sway = Math.sin(time * 0.1) * 12

        backdrop.draw(context, viewport, sway)
        fireworks.draw(context)
        drawRibbons(context, viewport, time, energy)

        crowd.draw(context, 0, height * 0.415, width, time, energy, height * 0.00148)
        sparkles.forEach((spark) => {
          const pulse = Math.sin(time * 1.6 + spark.phase) ** 12
          if (pulse > 0.05) drawGlow(context, spark.x * width, height * lerp(0.28, 0.6, spark.y), 15 * scale, '#ffffff', pulse * 0.85)
        })
        flags.forEach((flag) => {
          const x = flag.x * width
          const y = height * (flag.row ? 0.585 : 0.475)
          const size = scale * (flag.row ? 1.15 : 0.95)
          context.save()
          context.translate(x, y - Math.max(0, Math.sin(time * 3 + flag.phase)) * 12 * energy * scale)
          context.rotate(Math.sin(time * 1.7 + flag.phase) * (0.16 + energy * 0.1))
          context.fillStyle = '#d9c9a3'
          context.fillRect(-2 * size, -104 * size, 4 * size, 122 * size)
          flag.wave(context, 1, -102 * size, size, time + flag.phase, 1.1)
          context.restore()
        })

        pitch.draw(context, viewport)
        drawBoards(context, viewport, time, energy)
        drawPlay(context, viewport, play, time, miss, party)

        ;[0.06, 0.34, 0.66, 0.94].forEach((place, index) => {
          const x = place * width + sway
          const y = height * (index % 3 ? 0.165 : 0.2)
          const previous = context.globalCompositeOperation
          context.globalCompositeOperation = 'lighter'
          beam(context, x, y, height / 620, (0.5 - place) * 0.7 + Math.sin(time * 0.35 + index * 1.6) * 0.2, 0.5 + energy * 0.12)
          context.globalCompositeOperation = previous
          drawGlow(context, x, y, 95 * scale, '#e6fff4', 0.8)
        })
        context.save()
        context.globalAlpha = clamp(0.3 + cheer + party)
        confetti.draw(context, viewport)
        context.restore()
      },
    }
  },
}

function paintStadium(context: Context, { width, height }: LivingSceneViewport) {
  fillGradient(context, -40, 0, width + 80, height * 0.5, [[0, '#041a24'], [0.6, '#0a3d44'], [1, '#13705a']])
  for (let star = 0; star < 70; star += 1) {
    const u = Math.abs((Math.sin(star * 12.99) * 43758.5) % 1)
    const v = Math.abs((Math.sin(star * 39.42) * 24634.6) % 1)
    context.fillStyle = `rgba(225,255,245,${0.25 + v * 0.5})`
    context.fillRect(u * width, v * height * 0.2, 1.8, 1.8)
  }
  ridgePath(context, width + 80, height * 0.4, height * 0.26, 2.2, 1, -40)
  context.fillStyle = '#07302f'
  context.fill()
  // Anel superior em curva, com a cobertura iluminada por baixo.
  const rim = (x: number, level: number, bow: number) => height * level + ((x / width - 0.5) * 2) ** 2 * -height * bow
  const band = (top: number, bottom: number, bowTop: number, bowBottom: number, color: string) => {
    context.fillStyle = color
    context.beginPath()
    for (let x = -40; x <= width + 60; x += 20) context.lineTo(x, rim(x, top, bowTop))
    for (let x = width + 60; x >= -40; x -= 20) context.lineTo(x, rim(x, bottom, bowBottom))
    context.fill()
  }
  band(0.25, 0.7, 0.07, 0, '#0b2f33')
  const unit = Math.max(0.7, height / 760)
  const shirts = [YELLOW, '#ffffff', GREEN, '#ff5c8a', '#3a8dff', '#ff8a3d']
  for (let row = 0; row < 11; row += 1) {
    for (let x = -40, seat = row * 13; x < width + 40; x += 8.6 * unit, seat += 1) {
      const pick = Math.abs((Math.sin(seat * 12.99 + row * 7.7) * 43758.5) % 1)
      if (pick < 0.12) continue
      const y = rim(x, 0.275 + row * 0.0135, 0.066 - row * 0.004) + pick * 3
      context.fillStyle = shade(shirts[Math.floor(pick * 97) % 6], -0.5 + row * 0.022)
      context.fillRect(x, y, 6 * unit, 7 * unit)
      context.fillStyle = shade(['#e8bd94', '#a86d43', '#6f4326'][seat % 3], -0.35)
      context.beginPath()
      context.arc(x + 3 * unit, y - 1.5 * unit, 2.6 * unit, 0, TAU)
      context.fill()
    }
  }
  band(0.195, 0.262, 0.075, 0.068, '#0f4a4d')
  band(0.254, 0.264, 0.069, 0.068, '#bfffe3')
  band(0.193, 0.2, 0.075, 0.075, '#2f9a86')
  context.strokeStyle = 'rgba(150,240,210,0.25)'
  context.lineWidth = 2
  for (let x = -40; x < width + 40; x += 46 * unit) {
    context.beginPath()
    context.moveTo(x, rim(x, 0.2, 0.075))
    context.lineTo(x + 23 * unit, rim(x, 0.254, 0.069))
    context.lineTo(x + 46 * unit, rim(x, 0.2, 0.075))
    context.stroke()
  }
  band(0.415, 0.445, 0.012, 0.012, '#072327')
  band(0.413, 0.42, 0.012, 0.012, '#3bbf98')
  // Mastros dos refletores.
  const lampUnit = Math.min(unit, Math.max(0.5, width / 1100))
  ;[0.06, 0.34, 0.66, 0.94].forEach((place, index) => {
    const x = place * width
    const y = height * (index % 3 ? 0.165 : 0.2)
    context.fillStyle = '#0a2c30'
    context.fillRect(x - 4 * lampUnit, y, 8 * lampUnit, height * 0.07)
    context.beginPath()
    context.roundRect(x - 44 * lampUnit, y - 17 * lampUnit, 88 * lampUnit, 34 * lampUnit, 6)
    context.fill()
    context.fillStyle = '#f4fff9'
    for (let lamp = 0; lamp < 10; lamp += 1) {
      context.beginPath()
      context.arc(x + (-34 + (lamp % 5) * 17) * lampUnit, y + (lamp < 5 ? -7 : 8) * lampUnit, 5.6 * lampUnit, 0, TAU)
      context.fill()
    }
  })
}

function paintField(context: Context, { width, height }: LivingSceneViewport) {
  const top = height * FIELD
  paintPitch(context, width, top, height, '#2ea556', '#14753f')
  context.strokeStyle = 'rgba(240,255,245,0.75)'
  context.lineWidth = Math.max(2, height * 0.005)
  context.beginPath()
  context.moveTo(0, height * 0.725)
  context.lineTo(width, height * 0.725)
  context.moveTo(width * 0.63, height * 0.725)
  context.lineTo(width * 0.52, height * 0.965)
  context.lineTo(width, height * 0.965)
  context.stroke()
  context.beginPath()
  context.ellipse(width * 0.08, height * 0.86, width * 0.13, height * 0.075, 0, 0, TAU)
  context.stroke()
}

/** Fitas largas que serpenteiam no céu do estádio. */
function drawRibbons(context: Context, { width, height }: LivingSceneViewport, time: number, energy: number) {
  RIBBONS.forEach((color, index) => {
    const thick = height * 0.024
    const center = (x: number) => {
      const u = x / Math.max(700, width)
      return height * (0.055 + index * 0.027)
        + Math.sin(u * 7 - time * 0.9 + index * 0.75) * height * (0.035 + energy * 0.012)
        + Math.sin(u * 15 - time * 1.4 + index) * height * 0.012
    }
    for (let pass = 0; pass < 2; pass += 1) {
      context.fillStyle = pass ? 'rgba(255,255,255,0.22)' : withAlpha(color, 0.9)
      context.beginPath()
      for (let x = -20; x <= width + 20; x += 16) context.lineTo(x, center(x))
      for (let x = width + 28; x >= -20; x -= 16) {
        context.lineTo(x, center(x) + (pass ? thick * 0.22 : thick * (0.75 + Math.sin(x * 0.008 - time * 1.1 + index) * 0.42)))
      }
      context.fill()
    }
  })
}

function drawBoards(context: Context, { width, height }: LivingSceneViewport, time: number, energy: number) {
  const top = height * (FIELD - 0.018)
  const tall = height * 0.042
  context.fillStyle = '#06201f'
  context.fillRect(0, top, width, tall)
  const step = tall * 2.1
  const shift = (time * 60 * (0.6 + energy)) % (step * 5)
  for (let x = -shift - step, index = 0; x < width + step; x += step, index += 1) {
    context.fillStyle = withAlpha(RIBBONS[index % 5], 0.92)
    context.beginPath()
    context.moveTo(x, top + tall * 0.14)
    context.lineTo(x + step * 0.6, top + tall * 0.14)
    context.lineTo(x + step * 0.92, top + tall * 0.5)
    context.lineTo(x + step * 0.6, top + tall * 0.86)
    context.lineTo(x, top + tall * 0.86)
    context.lineTo(x + step * 0.32, top + tall * 0.5)
    context.fill()
  }
}

/** Gol visto de lado: a rede do fundo cede no ponto em que a bola bate. */
function drawGoal(context: Context, x: number, ground: number, size: number, ripple: number, front: boolean) {
  const tall = size * 1.34
  const depthX = size * 0.34
  const depthY = size * 0.42
  const back = size * 0.62
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (!front) {
    context.strokeStyle = 'rgba(235,255,245,0.62)'
    context.lineWidth = 1.3
    // u: da trave de perto à de longe; v: do travessão ao chão, lá atrás.
    const net = (u: number, v: number) => {
      const bump = Math.exp(-((u - 0.5) ** 2 + (v - 0.36) ** 2) * 9) * ripple * size
      return [
        x + u * depthX + (0.22 + 0.78 * v ** 0.8) * back * (v > 0 ? 1 : 0) + bump * 0.3,
        ground - u * depthY - tall * (1 - v) - bump * 0.12,
      ] as const
    }
    context.beginPath()
    for (let line = 0; line <= 11; line += 1) {
      for (let step = 0; step <= 10; step += 1) {
        const [px, py] = net(line / 11, step / 10)
        if (step) context.lineTo(px, py)
        else context.moveTo(px, py)
      }
      for (let step = 0; step <= 8; step += 1) {
        const [px, py] = net(step / 8, (line + 0.5) / 11.5)
        if (step) context.lineTo(px, py)
        else context.moveTo(px, py)
      }
    }
    context.stroke()
    context.strokeStyle = '#ffffff'
    context.lineWidth = size * 0.035
    context.beginPath()
    context.moveTo(x + depthX, ground - depthY)
    context.lineTo(x + depthX, ground - depthY - tall)
    context.lineTo(x, ground - tall)
    context.stroke()
    return
  }
  context.strokeStyle = 'rgba(235,255,245,0.4)'
  context.lineWidth = 1.2
  context.beginPath()
  for (let line = 1; line < 11; line += 1) {
    const v = line / 11
    const edge = (0.22 + 0.78 * v ** 0.8) * back
    context.moveTo(x, ground - tall * (1 - v))
    context.lineTo(x + edge, ground - tall * (1 - v))
    context.moveTo(x + back * v, ground)
    context.lineTo(x + back * v, ground - tall * (1 - clamp((v - 0.22) / 0.78) ** 1.25))
  }
  context.stroke()
  context.strokeStyle = '#ffffff'
  context.lineWidth = size * 0.045
  context.beginPath()
  context.moveTo(x, ground)
  context.lineTo(x, ground - tall)
  context.stroke()
}

type Player = { track: Track; ground: number; style: FigureStyle & { hair: string }; role: 'maker' | 'striker' | 'mate' | 'rival' }

const HOME = { shirt: YELLOW, shorts: '#1f56c4', socks: '#ffffff', numberColor: '#0c7a3d' }
const AWAY = { shirt: '#f4f1ff', shorts: '#5a2bb8', socks: '#5a2bb8', numberColor: '#5a2bb8' }
const PLAYERS: Player[] = [
  { role: 'mate', ground: 0.79, track: [[0, -0.2], [1, -0.05], [4.6, 0.4], [6.8, 0.33], [9.6, 0.34], [11.6, -0.2]], style: { ...HOME, skin: '#e9bd94', hair: '#b9773a', number: '8' } },
  { role: 'rival', ground: 0.835, track: [[0, 0.52], [2, 0.44], [4.4, 0.61], [5.4, 0.63], [7.5, 0.63], [10.8, 0.52]], style: { ...AWAY, skin: '#c98f62', hair: '#2a1712', number: '4' } },
  { role: 'striker', ground: 0.885, track: [[0, -0.18], [1, 0.08], [RECEIVE, 0.42], [4.2, 0.55], [5.1, 0.57], [7, 0.43], [9.7, 0.42], [11.5, -0.2]], style: { ...HOME, skin: '#6f4326', hair: '#1a100c', number: '10' } },
  { role: 'maker', ground: 0.935, track: [[0, -0.2], [PASS, 0.15], [4.6, 0.32], [7, 0.31], [9.6, 0.3], [11.5, -0.2]], style: { ...HOME, skin: '#a86d43', hair: '#3b1d10', number: '7' } },
]

function drawPlay(context: Context, viewport: LivingSceneViewport, play: number, time: number, miss: boolean, party: number) {
  const { width, height } = viewport
  const scale = festiveScale(viewport)
  const size = 214 * scale * (width < height ? 0.9 : 1)
  const goalX = width * (width < height ? 0.74 : 0.8)
  const goalGround = height * 0.955
  const at = (role: Player['role'], moment: number) => follow(PLAYERS.find((player) => player.role === role)?.track ?? [], moment) * width
  const radius = size * 0.062
  const foot = size * 0.26
  const striker = height * 0.885 - radius
  const maker = height * 0.935 - radius

  let ballX = at('maker', play) + foot + Math.sin(play * 9) * size * 0.07
  let ballY = maker
  let ballAlpha = 1
  if (play >= PASS) {
    const flight = clamp((play - PASS) / (RECEIVE - PASS))
    ballX = lerp(at('maker', PASS) + foot, at('striker', RECEIVE) + foot, flight)
    ballY = lerp(maker, striker, flight) - Math.sin(flight * Math.PI) * size * 0.5
  }
  if (play >= RECEIVE) {
    ballX = at('striker', play) + foot + Math.sin((play - RECEIVE) * 9) * size * 0.07
    ballY = striker
  }
  if (play >= SHOT) {
    const flight = clamp((play - SHOT) / (GOAL - SHOT))
    const startX = at('striker', SHOT) + foot
    const hitX = goalX + size * 0.62
    const hitY = goalGround - size * 1.05
    ballX = lerp(startX, miss ? width * 1.12 : hitX, flight)
    ballY = lerp(striker, miss ? goalGround - size * 1.95 : hitY, Math.sin(flight * Math.PI * 0.5))
    if (play > GOAL && !miss) {
      const drop = clamp((play - GOAL) / 0.75)
      const settle = Math.max(0, play - GOAL - 0.75)
      ballX = hitX + Math.sin(drop * Math.PI) * size * 0.12 - smoothstep(drop) * size * 0.05
      ballY = lerp(hitY, height * 0.9 - radius, drop * drop) - Math.abs(Math.sin(settle * 7)) * Math.exp(-settle * 3) * size * 0.16
      ballAlpha = clamp((11.5 - play) * 1.2)
    }
  }
  const after = play - GOAL
  const ripple = after > 0 && !miss ? Math.exp(-after * 1.7) * Math.cos(after * 13) : Math.sin(time * 1.3) * 0.03

  drawGoal(context, goalX, goalGround, size, ripple, false)

  const drawPlayer = (player: Player) => {
    const x = follow(player.track, play) * width
    const speed = (follow(player.track, play + 0.05) - follow(player.track, play - 0.05)) * width * 10
    const pace = clamp(Math.abs(speed) / (size * 1.25))
    const stride = (x / (size * 1.15)) * TAU
    let facing = Math.abs(speed) < size * 0.1 ? (after > 1.5 && player.role === 'striker' ? -1 : 1) : Math.sign(speed)
    let pose = blendPose(KICKOFF, pace > 0.55 ? runPose(stride * facing, clamp(pace, 0.6, 1)) : walkPose(stride * facing), clamp(pace * 3))
    let lift = pace > 0.6 ? Math.abs(Math.cos(stride)) * size * 0.03 : 0
    if (player.role === 'maker') pose = kickAt(pose, play, PASS)
    if (player.role === 'striker') pose = kickAt(pose, play, SHOT)
    if (player.role === 'rival') {
      facing = play < 2 || play > 7.6 ? facing : -1
      if (play > SHOT - 0.35 && play < GOAL + 0.5) pose = blendPose(pose, { lean: -0.2, hip: 0, armL: [1.5, 0.2], armR: [-1.5, 0.2], legL: [1.1, -0.2], legR: [-0.45, -0.5] }, Math.sin(clamp((play - SHOT + 0.35) / 1.4) * Math.PI) * 1.3)
      if (!miss) pose = blendPose(pose, HEAD_IN_HANDS, Math.sin(clamp((after - 0.6) / 3) * Math.PI) * 1.5)
    } else if (after > 0.15) {
      const mood = clamp((after - 0.15) * 2.5) * clamp((9.9 - play) * 2)
      if (miss) pose = blendPose(pose, HEAD_IN_HANDS, mood * clamp((8 - play) * 2))
      else {
        // Corre de braços abertos e depois pula com as companheiras.
        const wings: Pose = { ...pose, lean: 0.05, armL: [1.75 + Math.sin(time * 5) * 0.2, 0.1], armR: [-1.75 - Math.sin(time * 5) * 0.2, -0.1] }
        const hop = clamp(1 - pace * 1.6) * mood
        pose = blendPose(blendPose(pose, wings, mood), POSES.cheer, hop)
        lift = Math.max(0, Math.sin(time * 7.5 + player.ground * 20)) * size * 0.2 * hop
      }
    }
    if (party > 0.15 && after <= 0 && player.role !== 'rival' && pace < 0.3) pose = blendPose(pose, POSES.cheer, party)
    const ground = player.ground * height
    drawShadow(context, x, ground + 2, size * 0.19, 0.3)
    const joints = drawActor(context, x, ground, size, pose, player.style, facing, lift)
    drawPonytail(context, joints.head, size, facing, Math.sin(stride * 2 + time * 1.5) * (0.3 + pace * 0.7) + lift / size * 5, pace * 0.8, player.style.hair)
  }

  // Goleira: acompanha a bola, salta e não alcança.
  const leap = clamp((play - SHOT - 0.12) / 0.4)
  const land = clamp((play - GOAL - 0.15) / 0.4)
  const keeperGround = height * 0.86
  const keeperX = goalX + size * 0.06 + Math.sin(time * 1.2) * size * 0.05
  const keeperLift = Math.sin(smoothstep(leap) * Math.PI * 0.5) * (1 - land * land) * size * 0.26
  let keeperPose = blendPose({ ...KICKOFF, armL: [1.1, 0.5], armR: [-0.7, 0.9] }, REACH, leap * (1 - land))
  if (!miss) keeperPose = blendPose(keeperPose, HEAD_IN_HANDS, Math.sin(clamp((after - 0.8) / 4) * Math.PI) * 1.4)
  drawShadow(context, keeperX, keeperGround + 2, size * 0.18, 0.3)
  const keeper = drawActor(context, keeperX, keeperGround, size, keeperPose, { skin: '#d9a273', hair: '#5a2f1a', shirt: '#ff5c8a', shorts: '#2b1840', socks: '#ff5c8a', sleeve: 'long', number: '1' }, -1, keeperLift)
  drawPonytail(context, keeper.head, size, -1, Math.sin(time * 2.4) * 0.4 - keeperLift / size * 3, leap * (1 - land) * 0.5, '#5a2f1a')

  PLAYERS.slice(0, 3).forEach(drawPlayer)
  const inFront = play < RECEIVE
  if (inFront) drawPlayer(PLAYERS[3])
  context.save()
  context.globalAlpha = ballAlpha
  if (play < SHOT || play > GOAL + 0.6) drawShadow(context, ballX, (play < PASS ? maker : play < RECEIVE ? lerp(maker, striker, 0.5) : play > GOAL ? height * 0.9 - radius : striker) + radius, radius * 1.1, 0.3)
  if (play > SHOT && play < GOAL + 0.1) {
    for (let trail = 1; trail < 7; trail += 1) drawGlow(context, ballX - trail * size * 0.09, ballY + trail * size * 0.03, radius * (2 - trail * 0.2), '#fff3b0', 0.4 - trail * 0.05)
  }
  drawBall(context, ballX, ballY, radius / 20, ballX / radius * 0.5)
  context.restore()
  if (!inFront) drawPlayer(PLAYERS[3])
  drawGoal(context, goalX, goalGround, size, ripple, true)
}

/** Prepara, chuta e acompanha o movimento em volta do instante `moment`. */
function kickAt(pose: Pose, play: number, moment: number) {
  if (play < moment - 0.35 || play > moment + 0.55) return pose
  const windup = blendPose(pose, POSES.windup, clamp((play - moment + 0.35) / 0.24))
  const strike = blendPose(windup, POSES.kick, clamp((play - moment + 0.1) / 0.13))
  return blendPose(strike, pose, clamp((play - moment - 0.15) / 0.4))
}
