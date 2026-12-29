import { blendPose, drawFigure, type FigureStyle, type Pose } from '../scene-kit'
import { TAU, clamp } from './scene-utils'

type Context = CanvasRenderingContext2D

/** Ruído fixo de 0 a 1 para pinturas em camada, que não podem gastar o `random` da cena. */
export function hash(value: number) {
  const noise = Math.sin(value * 127.1 + 11.7) * 43758.5453
  return noise - Math.floor(noise)
}

/** Avanço de 0 a 1 entre dois instantes. */
export function span(time: number, from: number, to: number) {
  return clamp((time - from) / (to - from))
}

/** Ajusta o quadril para o pé mais baixo tocar o chão; `air` ergue o corpo em alturas da pessoa. */
export function plant(pose: Pose, air = 0): Pose {
  const reach = ([hip, knee]: [number, number]) => 0.24 * (Math.cos(hip) + Math.cos(hip + knee))
  return { ...pose, hip: 0.48 - Math.max(reach(pose.legL), reach(pose.legR)) - air }
}

/** Interpola poses-chave ordenadas no tempo. */
export function poseAt(time: number, keys: ReadonlyArray<readonly [number, Pose]>): Pose {
  const next = keys.findIndex(([at]) => at > time)
  if (next === 0) return keys[0][1]
  if (next < 0) return keys[keys.length - 1][1]
  const [from, before] = keys[next - 1]
  const [to, after] = keys[next]
  return blendPose(before, after, (time - from) / (to - from))
}

/** Troca só os braços de uma pose, para quem corre com a bola. */
export function withArms(pose: Pose, armL: [number, number], armR: [number, number]): Pose {
  return { ...pose, armL, armR }
}

/** Posição da mão na tela para uma figura desenhada com `drawFigure`. */
export function handAt(x: number, y: number, size: number, pose: Pose, facing = 1, side: 'armL' | 'armR' = 'armL') {
  const [shoulder, elbow] = pose[side]
  const reachX = Math.sin(pose.lean) * 0.3 + Math.sin(shoulder) * 0.15 + Math.sin(shoulder + elbow) * 0.17
  const reachY = -0.47 + pose.hip - Math.cos(pose.lean) * 0.3 + Math.cos(shoulder) * 0.15 + Math.cos(shoulder + elbow) * 0.17
  return { x: x + reachX * size * facing, y: y + reachY * size }
}

/** Figura girada em torno do quadril, que fica em (x, y): mergulhos, saltos e quedas. */
export function drawTumble(
  context: Context,
  x: number,
  y: number,
  size: number,
  angle: number,
  pose: Pose,
  style: FigureStyle,
  facing = 1,
) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  drawFigure(context, 0, size * 0.5, size, { ...pose, hip: 0 }, style, facing)
  context.restore()
}

export function drawShadow(context: Context, x: number, y: number, radius: number, alpha = 0.3) {
  context.fillStyle = `rgba(10,4,16,${alpha})`
  context.beginPath()
  context.ellipse(x, y, radius, radius * 0.16, 0, 0, TAU)
  context.fill()
}
