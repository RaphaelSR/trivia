import type { Pose } from '../scene-kit'

export type Point = readonly [number, number]

/**
 * Pontos do corpo de `drawFigure` (pés em 0, 0; olhando para a direita), para
 * prender chapéu, saia, instrumento ou o que a pessoa segura.
 */
export function figureAnchors(size: number, pose: Pose) {
  const hipY = -(0.5 - pose.hip) * size
  const sin = Math.sin(pose.lean) * size
  const cos = Math.cos(pose.lean) * size
  const hand = ([shoulder, elbow]: readonly [number, number]): Point => [
    sin * 0.3 + (Math.sin(shoulder) + Math.sin(shoulder + elbow)) * size * 0.15,
    hipY - cos * 0.3 + size * 0.03 + (Math.cos(shoulder) + Math.cos(shoulder + elbow)) * size * 0.15,
  ]
  return {
    hip: [0, hipY] as Point,
    chest: [sin * 0.19, hipY - cos * 0.19] as Point,
    head: [sin * 0.4, hipY - cos * 0.4] as Point,
    handL: hand(pose.armL),
    handR: hand(pose.armR),
  }
}

/** Ângulos do braço para a mão chegar em (x, y), medidos a partir do ombro, com o cotovelo para baixo. */
export function reachArm(size: number, x: number, y: number): [number, number] {
  const bone = size * 0.15
  const distance = Math.min(bone * 1.99, Math.max(bone * 0.3, Math.hypot(x, y)))
  const bend = Math.acos(distance / (bone * 2))
  return [Math.atan2(x, y) - bend, bend * 2]
}
