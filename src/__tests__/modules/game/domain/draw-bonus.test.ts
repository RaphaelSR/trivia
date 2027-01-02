import { getDrawBonus } from '@/modules/game/domain/draw-bonus'

it.each([
  [undefined, 0],
  [0, 0],
  [15, 15],
  [500, 50],
  [-5, 0],
  [2.5, 0],
  ['10', 0],
])('bônus gravado como %j vale %i', (drawBonus, points) => {
  expect(getDrawBonus({ drawBonus: drawBonus as number })).toBe(points)
})
