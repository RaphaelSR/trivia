import { shade, withAlpha } from '../scene-kit'
import { TAU, clamp, lerp } from './scene-utils'

type Context = CanvasRenderingContext2D
type Point = readonly [number, number]

/** Saia rodada; `turn` gira os babados e `swing` joga a barra para o lado. */
export type Skirt = { colors: readonly string[]; length: number; flare: number; turn: number; swing?: number }

export type PersonLook = {
  skin: string
  top: string
  bottom: string
  hair?: string
  hairStyle?: 'short' | 'braids' | 'bun' | 'long' | 'none'
  hat?: 'sombrero' | 'straw' | 'boater' | 'beret' | 'chef' | 'flowers' | 'leather'
  hatColor?: string
  hatBand?: string
  shoes?: string
  shortSleeves?: boolean
  vest?: string
  apron?: string
  scarf?: string
  moustache?: boolean
  stripes?: string
  plaid?: string
  patches?: string
  studs?: string
  /** Caveira simpática, com flores no lugar dos olhos. */
  skull?: string
}

/** Medidas em centésimos da altura; (0, 0) é o chão entre os pés, y negativo sobe. */
export type PersonPose = {
  hands: readonly [Point, Point]
  feet?: readonly [Point, Point]
  /** Quanto o quadril desce, dobrando os joelhos. */
  crouch?: number
  lean?: number
  tilt?: number
  /** Solta a cabeça do pescoço, para o susto das caveiras. */
  headLift?: number
  /** Para onde olha: -1 esquerda, 1 direita. */
  look?: number
  /** Boca de 0 (sorriso) a 1 (cantando). */
  sing?: number
  blink?: boolean
  skirt?: Skirt
  /** Instrumento ou objeto entre o corpo e os braços. */
  prop?: (context: Context) => void
}

function joint(from: Point, to: Point, bone: number, side: number): readonly [Point, Point] {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const distance = Math.max(0.01, Math.hypot(dx, dy))
  const reach = Math.min(distance, bone * 1.995)
  const height = Math.sqrt(Math.max(0, bone * bone - (reach * reach) / 4))
  const end: Point = [from[0] + (dx / distance) * reach, from[1] + (dy / distance) * reach]
  return [[(from[0] + end[0]) / 2 + (-dy / distance) * height * side, (from[1] + end[1]) / 2 + (dx / distance) * height * side], end]
}

function bone(context: Context, from: Point, to: Point, width: number, color: string) {
  context.strokeStyle = color
  context.lineWidth = width
  context.beginPath()
  context.moveTo(from[0], from[1])
  context.lineTo(to[0], to[1])
  context.stroke()
}

function disc(context: Context, x: number, y: number, radius: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, TAU)
  context.fill()
}

/** Pessoa de frente, com braços e pernas que alcançam os pontos pedidos. */
export function drawPerson(context: Context, x: number, y: number, size: number, look: PersonLook, pose: PersonPose, facing = 1) {
  const { hands, feet = [[-6, 0], [6, 0]], crouch = 0, lean = 0, tilt = 0, headLift = 0, skirt } = pose
  const hip = -46 + crouch
  context.save()
  context.translate(x, y)
  context.scale((size / 100) * facing, size / 100)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  feet.forEach((foot, index) => {
    const side = index ? 1 : -1
    const [knee, ankle] = joint([side * 3.6, hip], [foot[0], foot[1] - 2.5], 22.4, -side)
    bone(context, [side * 3.6, hip], knee, 8.4, look.bottom)
    bone(context, knee, ankle, 6.8, look.bottom)
    if (look.studs) {
      ;[0.25, 0.6, 0.95].forEach((t) => {
        disc(context, side * 3.6 + (knee[0] - side * 3.6) * t + side * 2.6, hip + (knee[1] - hip) * t, 0.9, look.studs ?? '')
        disc(context, knee[0] + (ankle[0] - knee[0]) * t + side * 2, knee[1] + (ankle[1] - knee[1]) * t, 0.9, look.studs ?? '')
      })
    }
    if (look.patches && index) {
      context.fillStyle = look.patches
      context.fillRect(knee[0] - 3, knee[1] - 3.2, 6, 6)
    }
    context.fillStyle = look.shoes ?? '#1b1b22'
    context.beginPath()
    context.ellipse(ankle[0] + side * 1.6, ankle[1] + 1.2, 5, 2.7, 0, 0, TAU)
    context.fill()
  })
  if (skirt) drawSkirt(context, hip, skirt)

  context.translate(0, hip)
  context.rotate(lean)
  const torso = () => {
    context.beginPath()
    context.moveTo(-6.6, 1.5)
    context.quadraticCurveTo(-7, -14, -10.5, -27)
    context.quadraticCurveTo(-9.5, -31.5, -3, -32)
    context.lineTo(3, -32)
    context.quadraticCurveTo(9.5, -31.5, 10.5, -27)
    context.quadraticCurveTo(7, -14, 6.6, 1.5)
    context.closePath()
  }
  if (look.hairStyle === 'long') {
    context.fillStyle = look.hair ?? '#2a1a14'
    context.beginPath()
    context.ellipse(-tilt * 10, -35, 10.5, 14, tilt, 0, TAU)
    context.fill()
  }
  torso()
  context.fillStyle = look.top
  context.fill()
  if (look.stripes || look.plaid) {
    context.save()
    context.clip()
    context.fillStyle = look.stripes ?? withAlpha(look.plaid ?? '#000000', 0.55)
    for (let band = -30; band < 2; band += 5) context.fillRect(-12, band, 24, 2.1)
    if (look.plaid) for (let band = -11; band < 12; band += 5) context.fillRect(band, -33, 2.1, 36)
    context.restore()
  }
  if (look.vest) {
    context.fillStyle = look.vest
    ;[-1, 1].forEach((side) => {
      context.beginPath()
      context.moveTo(side * 6.8, 1.5)
      context.quadraticCurveTo(side * 7.2, -14, side * 10.6, -27)
      context.lineTo(side * 5.5, -31.6)
      context.lineTo(side * 2.2, -12)
      context.lineTo(side * 2.6, 1.5)
      context.fill()
    })
  }
  if (look.apron) {
    context.fillStyle = look.apron
    context.fillRect(-7, -4, 14, 24)
    context.fillRect(-5, -20, 10, 18)
  }
  if (look.studs) [-5, -11, -17, -23].forEach((at) => disc(context, 0, at, 1, look.studs ?? ''))
  context.fillStyle = 'rgba(0,0,0,0.1)'
  context.beginPath()
  context.moveTo(-6.6, 1.5)
  context.quadraticCurveTo(-7, -14, -10.5, -27)
  context.lineTo(-6, -28)
  context.quadraticCurveTo(-3.6, -14, -3.4, 1.5)
  context.fill()
  context.fillStyle = look.skull ?? shade(look.skin, -0.14)
  context.fillRect(-2.4, -36, 4.8, 6)
  if (look.scarf) {
    context.fillStyle = look.scarf
    context.beginPath()
    context.moveTo(-6, -32.5)
    context.quadraticCurveTo(0, -29, 6, -32.5)
    context.lineTo(1.4, -28)
    context.lineTo(4, -21.5)
    context.lineTo(0, -24)
    context.lineTo(-4, -21.5)
    context.lineTo(-1.4, -28)
    context.fill()
  }
  context.save()
  context.translate(0, -35 - headLift)
  context.rotate(tilt)
  drawHead(context, look, pose)
  context.restore()
  context.rotate(-lean)
  context.translate(0, -hip)
  pose.prop?.(context)

  const sin = Math.sin(lean)
  const cos = Math.cos(lean)
  hands.forEach((hand, index) => {
    const side = index ? 1 : -1
    const shoulder: Point = [side * 8.6 * cos + 28 * sin, hip + side * 8.6 * sin - 28 * cos]
    // O cotovelo cai para fora ou para baixo, sem salto quando a mão cruza a altura do ombro
    const bend = clamp(((hand[0] - shoulder[0]) * side * 0.6 - (hand[1] - shoulder[1])) / 5, -1, 1)
    const [elbow, wrist] = joint(shoulder, hand, 15.2, side * bend)
    const sleeve = shade(look.top, 0.06)
    bone(context, elbow, wrist, 4.4, look.shortSleeves ? look.skin : sleeve)
    bone(context, shoulder, elbow, 5.8, sleeve)
    disc(context, wrist[0], wrist[1], 2.9, look.skull ?? look.skin)
  })
  context.restore()
}

function drawHead(context: Context, look: PersonLook, { look: gaze = 0, sing = 0, blink = false }: PersonPose) {
  const hair = look.hair ?? '#2a1a14'
  const shift = gaze * 3
  if (look.hairStyle === 'braids') {
    context.strokeStyle = hair
    context.lineWidth = 3.4
    context.beginPath()
    ;[-1, 1].forEach((side) => {
      context.moveTo(side * 8, -8)
      context.quadraticCurveTo(side * 12, 0, side * 10.5, 9)
    })
    context.stroke()
    ;[-1, 1].forEach((side) => disc(context, side * 10.5, 8, 2, look.hatBand ?? '#ff5d73'))
  }
  if (look.hairStyle === 'bun') disc(context, -shift * 1.4, -20, 5, hair)
  context.fillStyle = look.skull ?? look.skin
  context.beginPath()
  context.ellipse(0, -9, 8.6, look.skull ? 8.8 : 9.6, 0, 0, TAU)
  context.fill()
  if (look.skull) {
    context.beginPath()
    context.rect(-5.2, -4, 10.4, 6.4 + sing * 2)
    context.fill()
    const petals = ['#ff5fa2', '#22c7b8']
    ;[-1, 1].forEach((side, index) => {
      const eye = side * 3.7 + shift * 0.7
      for (let petal = 0; petal < 7; petal += 1) {
        const angle = (petal / 7) * TAU
        disc(context, eye + Math.cos(angle) * 2.7, -9.6 + Math.sin(angle) * 2.7, 1.2, petals[index])
      }
      disc(context, eye, -9.6, 2.5, '#2a1230')
      if (!blink) disc(context, eye + shift * 0.2 + 0.5, -10.3, 0.8, '#fff6dc')
      disc(context, side * 6.1, -4.8, 1.1, '#ff9f1c')
    })
    context.fillStyle = '#2a1230'
    context.beginPath()
    context.moveTo(shift * 0.8, -7)
    context.lineTo(shift * 0.8 - 1.3, -4.6)
    context.lineTo(shift * 0.8 + 1.3, -4.6)
    context.fill()
    if (sing > 0.15) {
      context.beginPath()
      context.ellipse(shift * 0.5, -1, 3.2, 0.6 + sing * 2, 0, 0, TAU)
      context.fill()
    }
    context.strokeStyle = '#2a1230'
    context.lineWidth = 0.6
    context.beginPath()
    context.moveTo(shift * 0.5 - 5, -3.2)
    context.quadraticCurveTo(shift * 0.5, -0.4, shift * 0.5 + 5, -3.2)
    for (let tooth = -3; tooth <= 3; tooth += 1) {
      const drop = -1.9 - Math.abs(tooth) * 0.25
      context.moveTo(shift * 0.5 + tooth * 1.3, drop - 1.1)
      context.lineTo(shift * 0.5 + tooth * 1.3, drop + 1.1)
    }
    context.stroke()
    ;[0, 1, 2, 3, 4].forEach((index) => disc(context, 0, -16.6 + index * 0.1, 1.7 - index * 0.3, index % 2 ? '#ffd23f' : '#ff5fa2'))
  } else {
    if (look.hairStyle !== 'none') {
      context.fillStyle = hair
      context.beginPath()
      context.moveTo(-9, -8)
      context.quadraticCurveTo(-11, -20.5, 0, -20.5)
      context.quadraticCurveTo(11, -20.5, 9, -8)
      context.quadraticCurveTo(8, -14, 3 + shift, -15)
      context.quadraticCurveTo(-6 + shift, -15.5, -9, -8)
      context.fill()
    }
    context.strokeStyle = '#2b1a16'
    context.lineWidth = 0.9
    ;[-1, 1].forEach((side) => {
      const eye = side * 3.2 + shift
      if (blink) {
        context.beginPath()
        context.moveTo(eye - 1.4, -8.6)
        context.lineTo(eye + 1.4, -8.6)
        context.stroke()
      } else {
        context.fillStyle = '#2b1a16'
        context.beginPath()
        context.ellipse(eye, -8.8, 1.05, 1.45, 0, 0, TAU)
        context.fill()
      }
      context.beginPath()
      context.moveTo(eye - 1.7, -11.8)
      context.quadraticCurveTo(eye, -12.8, eye + 1.7, -11.8)
      context.stroke()
      disc(context, side * 5 + shift * 0.7, -5.4, 1.7, 'rgba(235,80,70,0.28)')
    })
    context.fillStyle = shade(look.skin, -0.2)
    context.beginPath()
    context.ellipse(shift * 1.15, -6.6, 1, 1.2, 0, 0, TAU)
    context.fill()
    context.fillStyle = '#7a2630'
    context.beginPath()
    if (sing > 0.15) context.ellipse(shift, -3, 1.6 + sing * 0.6, 0.6 + sing * 1.9, 0, 0, TAU)
    else {
      context.moveTo(shift - 3, -4)
      context.quadraticCurveTo(shift, -0.6, shift + 3, -4)
      context.quadraticCurveTo(shift, -2.8, shift - 3, -4)
    }
    context.fill()
  }
  if (look.moustache) {
    context.fillStyle = hair
    context.beginPath()
    context.moveTo(shift, -5.8)
    context.quadraticCurveTo(shift - 4, -6, shift - 5.6, -3.6)
    context.quadraticCurveTo(shift - 2.6, -3.4, shift, -4.6)
    context.quadraticCurveTo(shift + 2.6, -3.4, shift + 5.6, -3.6)
    context.quadraticCurveTo(shift + 4, -6, shift, -5.8)
    context.fill()
  }
  drawHat(context, look, shift)
}

function drawHat(context: Context, look: PersonLook, shift: number) {
  const { hat, hatColor = '#e5b95c', hatBand = '#c4312b' } = look
  if (!hat) return
  context.fillStyle = hatColor
  context.beginPath()
  if (hat === 'sombrero') {
    context.moveTo(-23, -19)
    context.quadraticCurveTo(-20, -10.5, 0, -11)
    context.quadraticCurveTo(20, -10.5, 23, -19)
    context.quadraticCurveTo(13, -15, 7, -16)
    context.quadraticCurveTo(5.5, -31, 0, -32)
    context.quadraticCurveTo(-5.5, -31, -7, -16)
    context.quadraticCurveTo(-13, -15, -23, -19)
    context.fill()
    context.strokeStyle = hatBand
    context.lineWidth = 1.5
    context.beginPath()
    context.moveTo(-22, -17.8)
    context.quadraticCurveTo(-19, -11.4, 0, -12)
    context.quadraticCurveTo(19, -11.4, 22, -17.8)
    context.moveTo(-6.7, -18.5)
    context.quadraticCurveTo(0, -16, 6.7, -18.5)
    context.stroke()
    ;[-15, -8, 0, 8, 15].forEach((at) => disc(context, at, -13 - Math.abs(at) * 0.1, 0.9, '#fff3c4'))
    return
  }
  if (hat === 'leather') {
    // Couro sertanejo: aba virada em meia-lua, com estrelas
    context.moveTo(-17, -12)
    context.quadraticCurveTo(-13, -30, 0, -30)
    context.quadraticCurveTo(13, -30, 17, -12)
    context.quadraticCurveTo(8, -18, 0, -17)
    context.quadraticCurveTo(-8, -18, -17, -12)
    context.fill()
    context.strokeStyle = hatBand
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(-14.6, -15.4)
    context.quadraticCurveTo(-11, -28, 0, -28)
    context.quadraticCurveTo(11, -28, 14.6, -15.4)
    context.stroke()
    ;[-7.5, 0, 7.5].forEach((at) => {
      context.fillStyle = hatBand
      context.beginPath()
      for (let point = 0; point < 10; point += 1) {
        const reach = point % 2 ? 1 : 2.3
        context.lineTo(at + Math.sin((point / 10) * TAU) * reach, -22.5 + Math.abs(at) * 0.25 - Math.cos((point / 10) * TAU) * reach)
      }
      context.fill()
    })
    return
  }
  if (hat === 'flowers') {
    ;[-7.6, -4, 0, 4, 7.6].forEach((at, index) => {
      const top = -19.6 + Math.abs(at) * 0.62
      const color = [hatBand, hatColor, '#ff5fa2'][index % 3]
      for (let petal = 0; petal < 6; petal += 1) disc(context, at + Math.cos(petal * 1.05) * 2, top + Math.sin(petal * 1.05) * 2, 1.5, color)
      disc(context, at, top, 1.3, '#fff0a8')
    })
    return
  }
  if (hat === 'beret') {
    context.ellipse(-3 + shift * 0.4, -18.4, 11.5, 5, -0.16, 0, TAU)
    context.fill()
    context.fillRect(-3.6, -25, 1.6, 3)
    return
  }
  if (hat === 'chef') {
    context.fillRect(-7.4, -23, 14.8, 8)
    ;[[-6, -26, 5.4], [0, -28.5, 6.4], [6, -26, 5.4]].forEach(([at, top, radius]) => disc(context, at, top, radius, hatColor))
    context.fillStyle = 'rgba(80,80,120,0.14)'
    context.fillRect(-7.4, -17.4, 14.8, 2)
    return
  }
  // Palha: aba larga (desfiada no arraial) ou palheta reta
  const straw = hat === 'straw'
  context.ellipse(0, -14.6, straw ? 16.5 : 13.5, straw ? 3.8 : 2.6, 0, 0, TAU)
  context.fill()
  context.beginPath()
  context.moveTo(-8, -14.6)
  context.lineTo(straw ? -6.4 : -7.8, -23)
  context.quadraticCurveTo(0, straw ? -26.5 : -23.6, straw ? 6.4 : 7.8, -23)
  context.lineTo(8, -14.6)
  context.fill()
  if (straw) {
    context.strokeStyle = hatColor
    context.lineWidth = 1
    context.beginPath()
    for (let tuft = -7; tuft <= 7; tuft += 1) {
      context.moveTo(tuft * 2.2, -14)
      context.lineTo(tuft * 2.5, -10.6 - Math.abs(tuft % 2) * 1.4 - Math.abs(tuft) * 0.3)
    }
    context.stroke()
  }
  context.fillStyle = hatBand
  context.fillRect(-7.9, -18.2, 15.8, 2.8)
}

function drawSkirt(context: Context, hip: number, { colors, length, flare, turn, swing = 0 }: Skirt) {
  const lobes = 9
  const ring = (reach: number, color: string) => {
    const hem = hip + length * reach
    const wide = 7 + (flare - 7) * reach ** 0.8
    context.fillStyle = color
    context.beginPath()
    context.moveTo(-6.4, hip - 2)
    context.quadraticCurveTo(-8, hip + length * reach * 0.35, -wide + swing * reach, hem - 2)
    for (let step = 1; step <= 36; step += 1) {
      const u = step / 36
      const angle = Math.PI * (1 - u)
      const ripple = Math.sin(u * lobes * Math.PI + turn) * 1.7 * reach
      context.lineTo(Math.cos(angle) * wide + swing * reach, hem + Math.sin(angle) * flare * 0.14 * reach + ripple - 2)
    }
    context.quadraticCurveTo(8, hip + length * reach * 0.35, 6.4, hip - 2)
    context.fill()
  }
  colors.forEach((color, index) => ring(1 - index / (colors.length + 0.6), color))
  context.strokeStyle = 'rgba(0,0,0,0.13)'
  context.lineWidth = 1.2
  context.beginPath()
  for (let fold = 0; fold < 6; fold += 1) {
    const angle = Math.PI * ((fold / 6 + turn / (TAU * 6) + 10) % 1)
    context.moveTo(Math.cos(angle) * 5, hip + 2)
    context.quadraticCurveTo(Math.cos(angle) * 8, hip + length * 0.4, Math.cos(angle) * flare * 0.93 + swing, hip + length * 0.94 + Math.sin(angle) * flare * 0.1)
  }
  context.stroke()
}

/** Sanfona na altura do peito; devolve onde ficam as mãos. `open` de 0 a 1. */
export function accordionPose(open: number, color: string, crouch = 0) {
  const spread = 7 + open * 11
  const y = -62 + crouch
  const angle = open * 0.16
  const right: Point = [9 + open * 2, y]
  const left: Point = [9 + open * 2 - spread * 1.35 - 9, y + open * 3]
  return {
    hands: [[left[0] - 2, left[1]], [right[0] + 4, right[1] + 2]] as readonly [Point, Point],
    prop(context: Context) {
      const from = left[0] + 3
      const to = right[0] - 3
      const folds = 9
      context.fillStyle = '#f6e7cc'
      context.beginPath()
      context.moveTo(from, left[1] - 10)
      for (let fold = 1; fold <= folds; fold += 1) context.lineTo(from + ((to - from) * fold) / folds, y - 10 + (fold % 2 ? 1.6 : -0.6) - Math.sin((fold / folds) * Math.PI) * open * 3)
      for (let fold = folds; fold >= 0; fold -= 1) context.lineTo(from + ((to - from) * fold) / folds, y + 10 + (fold % 2 ? -1.4 : 0.8) + open * 2)
      context.fill()
      context.strokeStyle = shade(color, -0.35)
      context.lineWidth = 0.9
      context.beginPath()
      for (let fold = 1; fold < folds; fold += 1) {
        const at = from + ((to - from) * fold) / folds
        context.moveTo(at, y - 10 - Math.sin((fold / folds) * Math.PI) * open * 3)
        context.lineTo(at, y + 10 + open * 2)
      }
      context.stroke()
      ;[left, right].forEach(([boxX, boxY], index) => {
        context.save()
        context.translate(boxX, boxY)
        context.rotate(index ? 0 : -angle)
        context.fillStyle = color
        context.fillRect(-4, -11.5, 8, 23)
        context.fillStyle = index ? '#fffaf0' : '#ffd97a'
        if (index) {
          context.fillRect(1, -10, 4, 20)
          context.fillStyle = '#20202a'
          for (let key = -9; key < 9; key += 3) context.fillRect(1, key, 2.4, 1.1)
        } else for (let row = -8; row <= 8; row += 4) disc(context, -1, row, 0.9, '#ffd97a')
        context.restore()
      })
    },
  }
}

/** Fecha e abre o fole com pausas curtas, como quem toca. */
export function bellows(time: number, speed = 2.1) {
  return clamp(0.5 + Math.sin(time * speed) * 0.42 + Math.sin(time * speed * 2.7) * 0.1)
}

/** Rastro de luz ou cor que ondula na água, de `top` a `bottom`. */
export function drawReflection(context: Context, x: number, top: number, bottom: number, half: number, color: string, alpha: number, time: number) {
  const rows = 11
  for (let row = 0; row < rows; row += 1) {
    const t = row / rows
    const wobble = Math.sin(time * 2.2 - row * 1.1) * half * (0.12 + t * 0.55)
    const wide = half * (1 - t * 0.35) * (0.72 + Math.sin(time * 1.7 + row * 2.3) * 0.28)
    context.fillStyle = withAlpha(color, alpha * (1 - t) * 0.9)
    context.fillRect(x + wobble - wide, lerp(top, bottom, t), wide * 2, ((bottom - top) / rows) * 0.56)
  }
}
