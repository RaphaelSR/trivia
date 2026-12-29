import { createSprite, drawGlow, mapArt } from '../scene-kit'
import type { LivingSceneRenderer } from '../types'
import { TAU, clamp, lerp, smoothstep, wrap } from './scene-utils'

type Context = CanvasRenderingContext2D
type Sprite = ReturnType<typeof createSprite>
type Cell = { column: number; row: number }
type Pixel = { x: number; y: number; vx: number; vy: number; gravity: number; age: number; ttl: number; size: number; color: string }
type Bomb = Cell & { fuse: number; age: number; owner: number }
type Flame = Cell & { age: number }
type Crate = Cell & { age: number }
type Gem = Cell & { age: number; kind: number }
type Rocket = { from: [number, number]; to: [number, number]; age: number; total: number; color: number }
type Hero = {
  id: number
  at: number
  next: number
  progress: number
  speed: number
  facing: number
  back: boolean
  rest: number
  stun: number
  hop: number
  steps: number
  bombIn: number
}

const SIZE = 7
/** Meia largura e meia altura de um piso, em pixels da pintura. */
const HALF_WIDTH = 60
const HALF_HEIGHT = 35
const CENTER = { x: 806, y: 522 }
const REACH = 2
const FUSE = 2.5
const FLAME_TIME = 0.62
const SIDES: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export const PIXEL_BOMB_ARENA_SPAWN_CELLS: Cell[] = [
  { column: 0, row: 0 },
  { column: SIZE - 1, row: 0 },
  { column: 0, row: SIZE - 1 },
  { column: SIZE - 1, row: SIZE - 1 },
]

export function isPixelBombArenaPillar({ column, row }: Cell) {
  return column % 2 === 1 && row % 2 === 1
}

const indexOf = ({ column, row }: Cell) => row * SIZE + column
const cellOf = (index: number): Cell => ({ column: index % SIZE, row: Math.floor(index / SIZE) })
const inside = (column: number, row: number) => column >= 0 && row >= 0 && column < SIZE && row < SIZE
const placeOf = ({ column, row }: Cell) => ({
  x: CENTER.x + (column - row) * HALF_WIDTH,
  y: CENTER.y + (column + row - SIZE + 1) * HALF_HEIGHT,
})

/** Arena em pixel art no meio da masmorra: heróis, bombas em cadeia e um rei gelatina. */
export const renderer: LivingSceneRenderer = {
  create({ viewport: initial, random, emitAudioEvent }) {
    const heroSprites = HEROES.map(createHeroSprites)
    const slime = pixelSprite(SLIME, SLIME_COLORS)
    const bat = [pixelSprite(BAT_UP, BAT_COLORS), pixelSprite(BAT_DOWN, BAT_COLORS)]
    const bombSprite = pixelSprite(BOMB, BOMB_COLORS)
    const gems = GEMS.map(({ rows, colors }) => pixelSprite(rows, colors))
    const pillar = createSprite(120, 140, (context) => paintBlock(context, 40, STONE, true), 0.25)
    const crate = createSprite(120, 140, (context) => paintBlock(context, 44, WOOD, false), 0.25)

    const bombs: Bomb[] = []
    const flames: Flame[] = []
    const crates: Crate[] = []
    const prizes: Gem[] = []
    const pixels: Pixel[] = []
    const rockets: Rocket[] = []
    const heroes: Hero[] = PIXEL_BOMB_ARENA_SPAWN_CELLS.map((cell, id) => ({
      id, at: indexOf(cell), next: indexOf(cell), progress: 1, speed: 2.1 + id * 0.12, facing: 1, back: false,
      rest: id * 0.15, stun: 0, hop: 0, steps: 0, bombIn: 0.2 + id * 0.5,
    }))
    const embers = Array.from({ length: 70 }, () => ({ x: random(), y: random(), speed: 0.03 + random() * 0.06, phase: random() * TAU, size: random() < 0.3 ? 6 : 4 }))
    const bats = Array.from({ length: 5 }, (_, index) => ({ x: random() * 1.4 - 0.2, y: 0.06 + index * 0.05 + random() * 0.05, speed: 0.05 + random() * 0.04, phase: random() * TAU }))
    const boss = { x: -240, wait: 1, hop: 0, hurt: 0, direction: 1 }

    let viewport = initial
    let time = 0
    let flare = 0
    let crateIn = 3
    let bombSound = 0
    let blastSound = 0

    const crateCells = new Set<number>()
    const free: number[] = []
    for (let index = 0; index < SIZE * SIZE; index += 1) {
      const cell = cellOf(index)
      const nearSpawn = PIXEL_BOMB_ARENA_SPAWN_CELLS.some((spawn) => Math.abs(spawn.column - cell.column) + Math.abs(spawn.row - cell.row) <= 2)
      if (!isPixelBombArenaPillar(cell) && !nearSpawn) free.push(index)
    }
    for (let count = 0; count < 7; count += 1) {
      const [index] = free.splice(Math.floor(random() * free.length), 1)
      crates.push({ ...cellOf(index), age: 9 })
      crateCells.add(index)
    }

    const burst = (x: number, y: number, count: number, colors: readonly string[], power: number, gravity = 620) => {
      for (let index = 0; index < count && pixels.length < 460; index += 1) {
        const angle = random() * TAU
        const speed = power * (0.3 + random() * 0.8)
        pixels.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.8 - power * 0.45, gravity,
          age: 0, ttl: 0.5 + random() * 0.8, size: 5 + Math.floor(random() * 3) * 4, color: colors[Math.floor(random() * colors.length)],
        })
      }
    }
    const blastCells = (origin: Cell) => {
      const cells = [{ ...origin, distance: 0 }]
      SIDES.forEach(([dx, dy]) => {
        for (let distance = 1; distance <= REACH; distance += 1) {
          const cell = { column: origin.column + dx * distance, row: origin.row + dy * distance, distance }
          if (!inside(cell.column, cell.row) || isPixelBombArenaPillar(cell)) return
          cells.push(cell)
          if (crateCells.has(indexOf(cell))) return
        }
      })
      return cells
    }
    const dangerCells = (extra?: Cell) => {
      const danger = new Set<number>(flames.map(indexOf))
      ;(extra ? [...bombs, extra] : bombs).forEach((bomb) => blastCells(bomb).forEach((cell) => danger.add(indexOf(cell))))
      return danger
    }
    /** Primeiro passo até a casa mais próxima que satisfaz `wanted`, ou null. */
    const route = (from: number, wanted: (index: number) => boolean, blocked: Set<number>, limit = 7) => {
      const origin = new Map<number, number>([[from, from]])
      let edge = [from]
      for (let depth = 0; depth < limit && edge.length; depth += 1) {
        const following: number[] = []
        for (const current of edge) {
          const cell = cellOf(current)
          for (const [dx, dy] of SIDES) {
            const column = cell.column + dx
            const row = cell.row + dy
            const index = row * SIZE + column
            if (!inside(column, row) || origin.has(index) || blocked.has(index) || crateCells.has(index) || isPixelBombArenaPillar({ column, row })) continue
            origin.set(index, current)
            if (wanted(index)) {
              let step = index
              while (origin.get(step) !== from) step = origin.get(step) ?? from
              return step
            }
            following.push(index)
          }
        }
        edge = following
      }
      return null
    }
    const walk = (hero: Hero, step: number) => {
      const from = placeOf(cellOf(hero.at))
      const to = placeOf(cellOf(step))
      hero.next = step
      hero.progress = 0
      hero.facing = to.x >= from.x ? 1 : -1
      hero.back = to.y < from.y
    }
    const decide = (hero: Hero) => {
      const occupied = new Set<number>(bombs.map(indexOf))
      const danger = dangerCells()
      if (danger.has(hero.at)) {
        const step = route(hero.at, (index) => !danger.has(index), new Set([...occupied, ...flames.map(indexOf)]))
        if (step === null) hero.rest = 0.12
        else walk(hero, step)
        return
      }
      const here = cellOf(hero.at)
      if (hero.bombIn <= 0 && bombs.length < 4) {
        const trap = dangerCells(here)
        const escape = route(hero.at, (index) => !trap.has(index), occupied, 4)
        const useful = blastCells(here).some((cell) => crateCells.has(indexOf(cell))) || random() < 0.45
        if (escape !== null && useful) {
          bombs.push({ ...here, fuse: FUSE, age: 0, owner: hero.id })
          hero.bombIn = 2.6 + random() * 3
          if (bombSound <= 0) {
            bombSound = 6
            emitAudioEvent?.({ cue: 'bomb-place', x: placeOf(here).x / 1672, intensity: 0.4 })
          }
          walk(hero, escape)
          return
        }
      }
      const blocked = new Set([...occupied, ...danger])
      const prize = prizes.length ? route(hero.at, (index) => prizes.some((gem) => indexOf(gem) === index), blocked) : null
      if (prize !== null) return walk(hero, prize)
      const options = SIDES.map(([dx, dy]) => ({ column: here.column + dx, row: here.row + dy }))
        .filter((cell) => inside(cell.column, cell.row) && !isPixelBombArenaPillar(cell) && !crateCells.has(indexOf(cell)) && !blocked.has(indexOf(cell)))
      if (!options.length || random() < 0.12) hero.rest = 0.25 + random() * 0.5
      else walk(hero, indexOf(options[Math.floor(random() * options.length)]))
    }
    const explode = (bomb: Bomb) => {
      const cells = blastCells(bomb)
      cells.forEach(({ distance, ...cell }) => {
        flames.push({ ...cell, age: -distance * 0.06 })
        const index = indexOf(cell)
        const place = placeOf(cell)
        if (crateCells.has(index)) {
          crateCells.delete(index)
          crates.splice(crates.findIndex((item) => indexOf(item) === index), 1)
          burst(place.x, place.y - 26, 16, ['#c98549', '#8a5330', '#5b3421', '#ffcf7a'], 300)
          if (random() < 0.6) prizes.push({ ...cell, age: -0.35, kind: Math.floor(random() * gems.length) })
        }
        bombs.forEach((other) => { if (indexOf(other) === index) other.fuse = Math.min(other.fuse, 0.14 + distance * 0.05) })
        heroes.forEach((hero) => {
          if (hero.stun <= 0 && (hero.progress > 0.5 ? hero.next : hero.at) === index) hero.stun = 1.7
        })
      })
      const place = placeOf(bomb)
      burst(place.x, place.y - 24, 20, ['#fff3b0', '#ffb52e', '#ff6a2b', '#ff5492'], 380)
      if (blastSound <= 0) {
        blastSound = 5
        emitAudioEvent?.({ cue: 'explosion', x: place.x / 1672, intensity: 0.45 })
      }
      if (Math.abs(bossPlace(boss).x - place.x) < 420) boss.hurt = 0.9
    }
    const salute = (count: number) => {
      heroes.forEach((hero) => { hero.hop = 2.6 })
      for (let index = 0; index < count; index += 1) {
        const spread = (index * 0.618) % 1
        rockets.push({
          from: [CENTER.x + (random() - 0.5) * 300, CENTER.y],
          to: [lerp(90, 1580, spread), 110 + random() * 420],
          age: -index * 0.2, total: 0.75, color: index % PARTY.length,
        })
      }
    }

    return {
      resize(next) {
        viewport = next
      },
      update(delta) {
        time += delta
        bombSound -= delta
        blastSound -= delta
        flare *= Math.exp(-1.2 * delta)
        for (let index = bombs.length - 1; index >= 0; index -= 1) {
          const bomb = bombs[index]
          bomb.fuse -= delta
          bomb.age += delta
          if (bomb.fuse <= 0) {
            bombs.splice(index, 1)
            explode(bomb)
          }
        }
        for (let index = flames.length - 1; index >= 0; index -= 1) {
          flames[index].age += delta
          if (flames[index].age > FLAME_TIME) flames.splice(index, 1)
        }
        crates.forEach((item) => { item.age += delta })
        crateIn -= delta
        if (crateIn <= 0) {
          crateIn = 1.6 + random() * 1.4
          const index = Math.floor(random() * SIZE * SIZE)
          const cell = cellOf(index)
          const busy = crateCells.has(index) || isPixelBombArenaPillar(cell) || bombs.some((bomb) => indexOf(bomb) === index)
            || prizes.some((gem) => indexOf(gem) === index)
            || heroes.some((hero) => Math.abs(cellOf(hero.next).column - cell.column) + Math.abs(cellOf(hero.next).row - cell.row) < 2 || hero.at === index)
          if (!busy && crates.length < 8) {
            crates.push({ ...cell, age: 0 })
            crateCells.add(index)
          }
        }
        for (let index = prizes.length - 1; index >= 0; index -= 1) {
          const gem = prizes[index]
          gem.age += delta
          const owner = heroes.find((hero) => hero.stun <= 0 && hero.next === indexOf(gem) && hero.progress > 0.7)
          if (owner && gem.age > 0) {
            owner.hop = 0.55
            const place = placeOf(gem)
            burst(place.x, place.y - 40, 12, ['#fff8dc', '#5cf2c2', '#ffc83d'], 210, 260)
            prizes.splice(index, 1)
          }
        }
        heroes.forEach((hero) => {
          hero.bombIn -= delta
          hero.stun = Math.max(0, hero.stun - delta)
          hero.hop = Math.max(0, hero.hop - delta)
          if (hero.stun > 0) return
          if (hero.progress < 1) {
            hero.progress = Math.min(1, hero.progress + hero.speed * delta)
            hero.steps += delta * hero.speed * 2
            if (hero.progress >= 1) hero.at = hero.next
          } else if (hero.rest > 0) hero.rest -= delta
          else decide(hero)
        })
        embers.forEach((ember) => {
          ember.y -= ember.speed * delta
          if (ember.y < -0.03) {
            ember.y += 1.06
            ember.x = random()
          }
        })
        bats.forEach((item) => { item.x = wrap(item.x + 0.2 + item.speed * delta, 1.4) - 0.2 })
        if (boss.wait > 0) boss.wait -= delta
        else {
          boss.hurt = Math.max(0, boss.hurt - delta)
          const before = boss.hop
          boss.hop += delta * 0.95
          const phase = wrap(boss.hop)
          if (phase > 0.3) boss.x += delta * 235
          if (Math.floor(before) !== Math.floor(boss.hop)) {
            const place = bossPlace(boss)
            burst(place.x, place.y - 4, 12, ['#7dffcf', '#36c998', '#d4fff0'], 210)
          }
          if (boss.x > 1940) {
            boss.x = -240
            boss.wait = 6 + random() * 5
            boss.direction *= -1
          }
        }
        for (let index = rockets.length - 1; index >= 0; index -= 1) {
          const rocket = rockets[index]
          rocket.age += delta
          if (rocket.age >= rocket.total) {
            burst(rocket.to[0], rocket.to[1], 34, PARTY[rocket.color], 430, 260)
            rockets.splice(index, 1)
          }
        }
        for (let index = pixels.length - 1; index >= 0; index -= 1) {
          const pixel = pixels[index]
          pixel.age += delta
          pixel.vx *= Math.exp(-1.3 * delta)
          pixel.vy = pixel.vy * Math.exp(-1.3 * delta) + pixel.gravity * delta
          pixel.x += pixel.vx * delta
          pixel.y += pixel.vy * delta
          if (pixel.age > pixel.ttl) pixels.splice(index, 1)
        }
      },
      react(moment) {
        if (moment === 'card-open') {
          flare = 1
          heroes.forEach((hero) => { hero.hop = 0.55 })
        }
        if (moment === 'correct' || moment === 'game-end') {
          flare = 1
          salute(moment === 'correct' ? 9 : 26)
          boss.hurt = 1.2
        }
        if (moment === 'wrong') {
          heroes.forEach((hero) => { hero.stun = 1.5 + hero.id * 0.12 })
          boss.wait = 0
          burst(CENTER.x, CENTER.y - 20, 26, ['#8b86a3', '#625c7d', '#b9b4cc'], 190, -60)
        }
      },
      render(context) {
        const art = mapArt(viewport)
        context.save()
        context.translate(art.x(0), art.y(0))
        context.scale(art.scale, art.scale)
        context.imageSmoothingEnabled = false

        drawDungeon(context, time, flare)
        drawFloor(context, time)

        const blinkFrame = Math.floor(time * 7) % 2
        bats.forEach((item) => {
          const x = item.x * 1672
          const y = (item.y + Math.sin(time * 1.6 + item.phase) * 0.025) * 941
          bat[(blinkFrame + Math.floor(item.phase)) % 2](context, x, y, 4)
        })

        flames.forEach((flame) => {
          if (flame.age < 0) return
          const place = placeOf(flame)
          glow(context, place.x, place.y - 10, 120, '#ff8a2b', 0.55 * (1 - flame.age / FLAME_TIME))
        })

        // Tudo que fica em pé na arena é desenhado do fundo para a frente.
        for (let layer = 0; layer < SIZE * 2 - 1; layer += 1) {
          for (let column = Math.max(0, layer - SIZE + 1); column <= Math.min(layer, SIZE - 1); column += 1) {
            const cell = { column, row: layer - column }
            if (!isPixelBombArenaPillar(cell)) continue
            const place = placeOf(cell)
            pillar(context, place.x, place.y - 30)
            glow(context, place.x, place.y - 40, 32, '#5ce8ff', 0.24 + 0.2 * Math.sin(time * 1.8 + column + layer))
          }
          crates.forEach((item) => {
            if (item.column + item.row !== layer) return
            const place = placeOf(item)
            const land = clamp(item.age / 0.5)
            const squash = item.age > 0.5 && item.age < 0.75 ? Math.sin(((item.age - 0.5) / 0.25) * Math.PI) * 0.12 : 0
            context.save()
            context.translate(place.x, place.y + HALF_HEIGHT - (1 - land * land) * 330)
            context.scale(1 + squash, 1 - squash)
            crate(context, 0, -30 - HALF_HEIGHT, 1, 0, smoothstep(land * 2))
            context.restore()
          })
          prizes.forEach((gem) => {
            if (gem.column + gem.row !== layer || gem.age < 0) return
            const place = placeOf(gem)
            const lift = Math.round(Math.sin(gem.age * 3.4) * 2) * 4
            shadow(context, place.x, place.y, 24)
            glow(context, place.x, place.y - 34 + lift, 56, GEMS[gem.kind].light, 0.6)
            gems[gem.kind](context, place.x, place.y - 34 + lift, 4.4 * smoothstep(gem.age * 4))
          })
          bombs.forEach((bomb) => {
            if (bomb.column + bomb.row !== layer) return
            const place = placeOf(bomb)
            const beat = 1 + Math.sin(bomb.age * (5 + bomb.age * 2.4)) * 0.09
            const pop = smoothstep(bomb.age * 6)
            shadow(context, place.x, place.y + 4, 34)
            bombSprite(context, place.x, place.y - 26, 4.6 * beat * pop)
            const sway = Math.floor(time * 12) % 2 ? 4 : -4
            glow(context, place.x + 18, place.y - 66, 44, '#ffb52e', 0.9)
            context.fillStyle = '#fff3b0'
            context.fillRect(place.x + 14, place.y - 70 + sway, 8, 8)
            context.fillStyle = '#ff7a2b'
            context.fillRect(place.x + 18 + sway, place.y - 80, 5, 5)
          })
          flames.forEach((flame) => {
            if (flame.column + flame.row === layer && flame.age >= 0) drawFlame(context, flame)
          })
          heroes.forEach((hero) => {
            const from = cellOf(hero.at)
            const to = cellOf(hero.next)
            const cell = { column: lerp(from.column, to.column, hero.progress), row: lerp(from.row, to.row, hero.progress) }
            if (Math.round(cell.column + cell.row) !== layer) return
            drawHero(context, heroSprites[hero.id], hero, placeOf(cell), time)
          })
        }

        if (boss.wait <= 0) drawBoss(context, slime, boss)

        rockets.forEach((rocket) => {
          if (rocket.age < 0) return
          const progress = rocket.age / rocket.total
          const x = lerp(rocket.from[0], rocket.to[0], progress)
          const y = lerp(rocket.from[1], rocket.to[1], progress) - Math.sin(progress * Math.PI) * 170
          glow(context, x, y, 60, '#ffc83d', 0.7)
          bombSprite(context, x, y, 4, progress * 9)
        })
        pixels.forEach((pixel) => {
          const size = pixel.size * (1 - (pixel.age / pixel.ttl) ** 3)
          context.fillStyle = pixel.color
          context.fillRect(Math.round(pixel.x / 4) * 4 - size / 2, Math.round(pixel.y / 4) * 4 - size / 2, size, size)
        })
        embers.forEach((ember, index) => {
          const alpha = 0.45 + 0.4 * Math.sin(time * 2.3 + ember.phase)
          context.globalAlpha = Math.max(0, alpha) * smoothstep(ember.y * 6)
          context.fillStyle = index % 4 ? '#ffae45' : '#62f0c8'
          context.fillRect(Math.round((ember.x * 1672 + Math.sin(time * 0.8 + ember.phase) * 26) / 4) * 4, Math.round((ember.y * 941) / 4) * 4, ember.size, ember.size)
        })
        context.restore()
      },
    }
  },
}

/* ── Desenho ──────────────────────────────────────────────────────────────── */

/** O brilho precisa de suavização; o resto da cena, de pixels duros. */
function glow(context: Context, x: number, y: number, radius: number, color: string, alpha: number) {
  context.imageSmoothingEnabled = true
  drawGlow(context, x, y, radius, color, clamp(alpha))
  context.imageSmoothingEnabled = false
}

function shadow(context: Context, x: number, y: number, radius: number) {
  context.fillStyle = 'rgba(4,6,24,0.45)'
  context.fillRect(x - radius, y - 4, radius * 2, 8)
  context.fillRect(x - radius * 0.75, y - 8, radius * 1.5, 16)
}

function drawFloor(context: Context, time: number) {
  context.fillStyle = 'rgba(126,160,255,0.075)'
  context.beginPath()
  for (let index = 0; index < SIZE * SIZE; index += 2) {
    const { x, y } = placeOf(cellOf(index))
    context.moveTo(x, y - HALF_HEIGHT)
    context.lineTo(x + HALF_WIDTH, y)
    context.lineTo(x, y + HALF_HEIGHT)
    context.lineTo(x - HALF_WIDTH, y)
    context.closePath()
  }
  context.fill()
  const wide = SIZE * HALF_WIDTH + 6
  const tall = SIZE * HALF_HEIGHT + 4
  context.strokeStyle = `rgba(92,232,255,${0.26 + Math.sin(time * 1.4) * 0.08})`
  context.lineWidth = 4
  context.setLineDash([28, 12])
  context.lineDashOffset = -time * 16
  context.beginPath()
  context.moveTo(CENTER.x, CENTER.y - tall)
  context.lineTo(CENTER.x + wide, CENTER.y)
  context.lineTo(CENTER.x, CENTER.y + tall)
  context.lineTo(CENTER.x - wide, CENTER.y)
  context.closePath()
  context.stroke()
  context.setLineDash([])
}

/** Fogos, lava, correntes e cristais já pintados na masmorra: posição e tamanho. */
const FIRES: Array<[number, number, number]> = [
  [1003, 84, 1.25], [360, 234, 1.05], [391, 668, 0.75], [1390, 176, 0.95], [1436, 182, 0.95], [1412, 204, 0.95],
  [398, 84, 0.6], [398, 136, 0.7], [1113, 140, 0.8], [447, 36, 0.7], [1640, 752, 0.8], [676, 938, 1.2], [704, 938, 1.2],
]
const CRYSTALS: Array<[number, number, string]> = [
  [478, 203, '#36f0dc'], [990, 246, '#54f25a'], [1165, 398, '#3aa8ff'], [1402, 582, '#3ac4ff'], [1580, 568, '#54f25a'],
  [1182, 706, '#7dff5a'], [137, 592, '#7dff5a'], [1062, 836, '#7dff5a'], [1105, 822, '#7dff5a'], [1560, 298, '#36f0dc'], [1640, 380, '#3aa8ff'],
]
const CHAINS: Array<Array<[number, number]>> = [
  [[1180, 513], [1240, 478], [1420, 357], [1575, 437]],
  [[1166, 306], [1240, 250], [1420, 357]],
]

function drawDungeon(context: Context, time: number, flare: number) {
  FIRES.forEach(([x, y, size], index) => {
    const flicker = 0.5 + Math.sin(time * 6.3 + index * 2.1) * 0.08 + Math.sin(time * 9.7 + index) * 0.07
    glow(context, x, y - 14 * size, 105 * size * (1 + flare * 0.4), '#ff8a2b', flicker + flare * 0.3)
    for (let tongue = 0; tongue < 9; tongue += 1) {
      const age = wrap(time * (1.5 + (tongue % 3) * 0.2) + tongue / 9 + index * 0.37)
      const side = Math.sin(tongue * 5.3 + index + time * 3) * 11 * (1 - age * 0.6)
      const block = Math.max(4, Math.round(((0.95 - age * 0.8) * 11 * size) / 4) * 4)
      context.fillStyle = age < 0.22 ? '#fff6c2' : age < 0.5 ? '#ffc23d' : age < 0.78 ? '#ff7a26' : '#d23a2a'
      context.fillRect(Math.round((x + side * size - block / 2) / 4) * 4, Math.round((y - age * 50 * size * (1 + flare * 0.5)) / 4) * 4, block, block)
    }
  })

  // Lava escorrendo da boca da estátua, com os olhos acesos.
  glow(context, 240, 275, 150, '#ff7a1f', 0.5 + Math.sin(time * 2.1) * 0.12)
  for (let drop = 0; drop < 14; drop += 1) {
    const age = wrap(time * 0.42 + drop / 14)
    const lane = ((drop * 7) % 5) - 2
    context.fillStyle = ['#fff0a0', '#ffc23d', '#ff8a26'][drop % 3]
    context.globalAlpha = Math.sin(age * Math.PI)
    context.fillRect(Math.round((214 + age * 62 + lane * 5) / 4) * 4, Math.round((250 + age * 52 + lane * 6) / 4) * 4, 12, 4)
  }
  context.globalAlpha = 1
  const stare = 0.45 + smoothstep(Math.sin(time * 0.9) * 1.6) * 0.45
  glow(context, 150, 191, 48, '#ffb52e', stare)
  glow(context, 243, 148, 48, '#ffb52e', stare)

  CRYSTALS.forEach(([x, y, color], index) => {
    glow(context, x, y, 74, color, 0.36 + Math.sin(time * 1.5 + index * 1.3) * 0.2)
    const age = wrap(time * 0.4 + index * 0.29)
    context.fillStyle = color
    context.globalAlpha = Math.sin(age * Math.PI)
    context.fillRect(Math.round((x + Math.sin(index * 4 + time) * 18) / 4) * 4, Math.round((y - 20 - age * 74) / 4) * 4, 5, 5)
    context.globalAlpha = 1
  })

  CHAINS.forEach((chain, index) => {
    const at = wrap(time * 0.3 + index * 0.5) * (chain.length - 1)
    const step = Math.min(chain.length - 2, Math.floor(at))
    const x = lerp(chain[step][0], chain[step + 1][0], at - step)
    const y = lerp(chain[step][1], chain[step + 1][1], at - step)
    glow(context, x, y, 66, '#ffc23d', 0.95)
    chain.forEach(([nodeX, nodeY], node) => {
      glow(context, nodeX, nodeY, 70, '#ff9a2b', 0.4 + 0.3 * Math.sin(time * 4 + node * 2 + index))
      for (let spark = 0; spark < 5; spark += 1) {
        const age = wrap(time * 1.3 + spark / 5 + node * 0.21)
        const angle = spark * 2.4 + node + Math.floor(time * 1.3 + spark / 5) * 1.7
        context.fillStyle = age < 0.5 ? '#fff0a0' : '#ff8a26'
        context.fillRect(Math.round((nodeX + Math.cos(angle) * age * 48) / 4) * 4, Math.round((nodeY + Math.sin(angle) * age * 34 + age * age * 26) / 4) * 4, 5, 5)
      }
    })
  })
}

function drawFlame(context: Context, flame: Flame) {
  const { x, y } = placeOf(flame)
  const progress = flame.age / FLAME_TIME
  const size = Math.sin(Math.min(1, progress * 1.25 + 0.18) * Math.PI)
  const layers: Array<[string, number, number]> = [['#c9302f', 1, 0], ['#ff7a26', 0.8, 5], ['#ffc23d', 0.56, 10], ['#fff6c8', 0.32, 14]]
  layers.forEach(([color, share, lift], layer) => {
    context.fillStyle = color
    for (let lobe = 0; lobe < 5; lobe += 1) {
      const angle = lobe * 1.257 + flame.column + layer * 0.5 + progress * 1.6
      const spread = 27 * share * size
      const block = Math.round((44 * share * size) / 4) * 4
      const px = Math.round((x + Math.cos(angle) * spread) / 4) * 4
      const py = Math.round((y - 20 - lift - progress * 26 + Math.sin(angle) * spread * 0.7) / 4) * 4
      context.fillRect(px - block / 2, py - block / 2 + 4, block, block - 8)
      context.fillRect(px - block / 2 + 4, py - block / 2, Math.max(0, block - 8), block)
    }
  })
}

type HeroSprites = Record<'front' | 'back', Sprite[]>

function drawHero(context: Context, sprites: HeroSprites, hero: Hero, { x, y }: { x: number; y: number }, time: number) {
  const moving = hero.progress < 1 && hero.stun <= 0
  const frames = hero.back && hero.stun <= 0 && hero.hop <= 0 ? sprites.back : sprites.front
  const cheering = hero.hop > 0
  const frame = moving ? [1, 0, 2, 0][Math.floor(hero.steps * 2) % 4] : cheering ? 3 : 0
  const jump = cheering ? Math.abs(Math.sin(hero.hop * 5.7)) * 46 : moving ? Math.abs(Math.sin(hero.steps * Math.PI)) * 6 : 0
  const breath = moving || cheering ? 0 : Math.sin(time * 3 + hero.id) * 0.025
  const dizzy = hero.stun > 0
  shadow(context, x, y + 3, 30 - jump * 0.2)
  context.save()
  context.translate(x, y + 6 - Math.round(jump / 4) * 4)
  if (dizzy) context.rotate(Math.sin(time * 7 + hero.id) * 0.14)
  context.scale(hero.facing * (1 - breath), 1 + breath)
  frames[frame](context, 0, -54, 5.4)
  context.restore()
  if (!dizzy) return
  for (let star = 0; star < 3; star += 1) {
    const angle = time * 4 + (star / 3) * TAU
    const px = x + Math.cos(angle) * 40
    const py = y - 122 + Math.sin(angle) * 12
    context.fillStyle = '#ffe27a'
    context.fillRect(px - 6, py - 2, 12, 4)
    context.fillRect(px - 2, py - 6, 4, 12)
  }
}

function bossPlace(boss: { x: number; direction: number }) {
  return { x: boss.direction > 0 ? boss.x : 1672 - boss.x, y: 822 }
}

/** Rei gelatina: agacha, salta e se achata ao cair. */
function drawBoss(context: Context, sprite: Sprite, boss: { x: number; hop: number; hurt: number; direction: number }) {
  const { x, y } = bossPlace(boss)
  const phase = wrap(boss.hop)
  const air = clamp((phase - 0.3) / 0.7)
  const height = Math.sin(air * Math.PI) * 120
  const crouch = phase < 0.3 ? Math.sin((phase / 0.3) * Math.PI) * 0.24 : -Math.sin(air * Math.PI) * 0.13
  const jelly = crouch + (boss.hurt > 0 ? Math.sin(boss.hurt * 24) * 0.1 : 0)
  shadow(context, x, y, 92 - height * 0.25)
  glow(context, x, y - 60 - height, 170, '#3df0b0', 0.3)
  context.save()
  context.translate(x, y - height)
  context.scale(boss.direction * (1 + jelly), 1 - jelly)
  sprite(context, 0, -66, 7.4)
  if (boss.hurt > 0) {
    context.fillStyle = '#0f3b3a'
    ;[-30, 30].forEach((eye) => {
      context.fillStyle = '#3fd9a0'
      context.fillRect(eye - 15, -74, 30, 30)
      context.fillStyle = '#0f3b3a'
      context.fillRect(eye - 14, -62, 28, 7)
    })
  }
  context.restore()
}

type BlockColors = { top: string; left: string; right: string; edge: string; mark: string }
const STONE: BlockColors = { top: '#5d6c99', left: '#33416c', right: '#212b50', edge: '#8fa3d6', mark: '#5ce8ff' }
const WOOD: BlockColors = { top: '#b87a45', left: '#81502f', right: '#5a3524', edge: '#f0ae63', mark: '#3c2217' }

/** Bloco isométrico; em baixa resolução, vira pixel art da mesma escala da pintura. */
function paintBlock(context: Context, tall: number, colors: BlockColors, rune: boolean) {
  const wide = 50
  const deep = 29
  const base = 30
  const face = (points: Array<[number, number]>, color: string) => {
    context.fillStyle = color
    context.beginPath()
    points.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
    context.fill()
  }
  face([[-wide, base], [0, base + deep], [0, base + deep - tall], [-wide, base - tall]], colors.left)
  face([[wide, base], [0, base + deep], [0, base + deep - tall], [wide, base - tall]], colors.right)
  face([[-wide, base - tall], [0, base + deep - tall], [wide, base - tall], [0, base - deep - tall]], colors.top)
  context.strokeStyle = colors.edge
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(-wide + 2, base - tall)
  context.lineTo(0, base + deep - tall)
  context.lineTo(wide - 2, base - tall)
  context.stroke()
  context.strokeStyle = colors.mark
  context.beginPath()
  if (rune) {
    context.moveTo(0, base - tall - 14)
    context.lineTo(22, base - tall)
    context.lineTo(0, base - tall + 14)
    context.lineTo(-22, base - tall)
    context.closePath()
    context.stroke()
    context.strokeStyle = '#1a2344'
    context.beginPath()
    context.moveTo(-wide, base - tall / 2)
    context.lineTo(0, base + deep - tall / 2)
    context.lineTo(wide, base - tall / 2)
    context.moveTo(-wide / 2, base + deep / 2 - tall / 2)
    context.lineTo(-wide / 2, base + deep / 2)
    context.moveTo(wide / 2, base + deep / 2 - tall / 2)
    context.lineTo(wide / 2, base + deep / 2 - tall)
  } else {
    context.moveTo(-wide + 4, base - 6)
    context.lineTo(-4, base + deep - tall + 10)
    context.moveTo(wide - 4, base - 6)
    context.lineTo(4, base + deep - tall + 10)
    context.moveTo(-wide / 2, base - tall - deep / 2)
    context.lineTo(wide / 2, base - tall + deep / 2)
    context.moveTo(wide / 2, base - tall - deep / 2)
    context.lineTo(-wide / 2, base - tall + deep / 2)
  }
  context.stroke()
}

/* ── Sprites ──────────────────────────────────────────────────────────────── */

type Palette = Record<string, string>

function pixelSprite(rows: readonly string[], palette: Palette) {
  const width = rows[0].length
  return createSprite(width, rows.length, (context) => {
    rows.forEach((row, y) => {
      ;[...row].forEach((key, x) => {
        if (key === '.') return
        context.fillStyle = palette[key]
        context.fillRect(x - width / 2, y - rows.length / 2, 1, 1)
      })
    })
  }, 1)
}

const flip = (rows: readonly string[]) => rows.map((row) => [...row].reverse().join(''))

const BODY_STAND = [
  '...oobbbbbboo...',
  '..obboBbbbobdo..',
  '..osoBbbbbdoso..',
  '..oooaaaaaaooo..',
  '....obbbbbbo....',
  '....okkookko....',
  '....okkookko....',
  '....oooooooo....',
]
const BODY_STEP = [
  '...oobbbbbboo...',
  '..osoBbbbbobdo..',
  '..oooBbbbbdoso..',
  '....oaaaaaaooo..',
  '....obbbbbbo....',
  '...okkoookko....',
  '...okko.oooo....',
  '...oooo.........',
]
const BODY_CHEER = [
  '.osobbbbbbbboso.',
  '.obboBbbbbdobbo.',
  '..oooBbbbbdooo..',
  '....oaaaaaao....',
  '....obbbbbbo....',
  '...okkoookkko...',
  '...oooo.ooooo...',
  '................',
]

type HeroArt = { head: string[]; colors: Palette }

/** Raposa, sapo, robô e cogumelo: aventureiros criados para esta arena. */
const HEROES: HeroArt[] = [
  {
    head: [
      '..oo........oo..',
      '.ohho......ohho.',
      '.ohaho....ohaho.',
      '.ohhhoooooohhho.',
      '.ohHHhhhhhhhhdo.',
      'ohHHhhhhhhhhhhdo',
      'ohHhhhhhhhhhhhdo',
      'ohhheehhhheehhdo',
      'owwweewwwweewwwo',
      'owpwwwweewwwwpwo',
      '.owwwwwwwwwwwwo.',
      '..oooooooooooo..',
    ],
    colors: { o: '#2a1226', h: '#ff8a34', H: '#ffc27a', d: '#d55d1f', w: '#fff1dc', e: '#2a1226', p: '#ff9fa6', a: '#ffd84d', b: '#c4314b', B: '#ee6a72', s: '#fff1dc', k: '#5b2a3a' },
  },
  {
    head: [
      '..ooo......ooo..',
      '.owwwo....owwwo.',
      '.oweeo....oweeo.',
      '.ohhhoooooohhho.',
      'ohHHhhhhhhhhhhdo',
      'ohHhsssssssshhdo',
      'ohhssssssssssdho',
      'ohhseesssseeshdo',
      'ohhseesssseeshdo',
      'ohhpsssssssspddo',
      '.ohhsssaassshdo.',
      '..oooooooooooo..',
    ],
    colors: { o: '#10262b', h: '#4fd05a', H: '#a8f58e', d: '#2b9a4b', w: '#fbfff0', e: '#10262b', p: '#ff9f8a', a: '#d9574f', b: '#2f7fd0', B: '#74bdf5', s: '#ffd9ae', k: '#20406b' },
  },
  {
    head: [
      '.......aa.......',
      '.......oo.......',
      '..oooooooooooo..',
      '.ohHHHhhhhhhhdo.',
      'ohHhhhhhhhhhhhdo',
      'ohhoooooooooohdo',
      'aohoccooooccohoa',
      'aohoccooooccohoa',
      'ohhoooooooooohdo',
      'ohhhhhhaahhhhhdo',
      '.ohhhhhhhhhhddo.',
      '..oooooooooooo..',
    ],
    colors: { o: '#1a1c38', h: '#b9c7e6', H: '#ffffff', d: '#7c8bb5', c: '#5cf2ff', a: '#ffc83d', b: '#6f5be0', B: '#a99bff', s: '#b9c7e6', k: '#3a3f6e' },
  },
  {
    head: [
      '....oooooooo....',
      '..oohhhwwhhhoo..',
      '.ohHhhwwwwhhhdo.',
      '.ohHhhhwwhhhhdo.',
      'ohwwhhhhhhhhwwdo',
      'owwwwhhhhhhwwwwo',
      'ohwwhhhhhhhhwwdo',
      '.oooooooooooooo.',
      '..oseesssseeso..',
      '..oseesssseeso..',
      '..opsssaassspo..',
      '...oooooooooo...',
    ],
    colors: { o: '#301033', h: '#ff5492', H: '#ff9fc4', d: '#c42f6f', w: '#fff8f2', e: '#301033', p: '#ff9f9f', a: '#d9574f', b: '#ffc83d', B: '#ffe99a', s: '#ffe3c4', k: '#7a3f2a' },
  },
]

function createHeroSprites({ head, colors }: HeroArt): HeroSprites {
  const bodies = [BODY_STAND, BODY_STEP, flip(BODY_STEP), BODY_CHEER]
  // De costas, o rosto some sob a cor da cabeça.
  const nape = head.map((row, index) => {
    if (index < 4 || index === head.length - 1) return row
    const start = row.indexOf('o') + 1
    const end = row.lastIndexOf('o')
    return row.slice(0, start) + row.slice(start, end).replace(index < 7 ? /[oseca]/g : /[osecapw]/g, 'h') + row.slice(end)
  })
  return {
    front: bodies.map((body) => pixelSprite([...head, ...body], colors)),
    back: bodies.map((body) => pixelSprite([...nape, ...body], colors)),
  }
}

const SLIME = [
  '........y..yy..y........',
  '........yy.yy.yy........',
  '........yyyyyyyy........',
  '......ooyryyyyryoo......',
  '....oogggggggggggggo....',
  '...oGGGGggggggggggggo...',
  '..oGGWWGgggggggggggggo..',
  '.oGGWWGggggggggggggggdo.',
  '.oGGWGgggggggggggggggdo.',
  '.oGGggeeegggggeeegggddo.',
  'oGGgggewegggggewegggdddo',
  'oGggggeeegggggeeegggdddo',
  'oGgpppggggeeeggggpppdddo',
  'oGgggggggggrgggggggddddo',
  'ogggggggggggggggggdddddo',
  'odgggggggggggggggddddddo',
  '.oddddddddddddddddddddo.',
  '..oooooooooooooooooooo..',
]
const SLIME_COLORS: Palette = { o: '#0f3b3a', g: '#3fd9a0', G: '#7dffcf', W: '#eafff8', d: '#24a07c', e: '#0f2a33', w: '#ffffff', p: '#ff9fb0', r: '#ff5470', y: '#ffd23d' }

const BOMB = [
  '........of..',
  '.......oo...',
  '...oooooo...',
  '..obbbbbbo..',
  '.obWWbbbbbo.',
  'obWWbbbbbbbo',
  'obWbbbbbbbbo',
  'obbbbbbbbbdo',
  'obbbbbbbbddo',
  '.obbbbbdddo.',
  '..obddddoo..',
  '...oooooo...',
]
const BOMB_COLORS: Palette = { o: '#0b0c1e', b: '#3a3f74', W: '#c9d4ff', d: '#23264d', f: '#ffc83d' }

const GEMS: Array<{ rows: string[]; colors: Palette; light: string }> = [
  {
    rows: ['..oooooo..', '.oWWlllgo.', 'oWWllllggo', 'olllllgggo', '.ollllggo.', '..ollggo..', '...olgo...', '....oo....'],
    colors: { o: '#123a5c', W: '#ffffff', l: '#6fe4ff', g: '#2c9fe0' },
    light: '#5ce8ff',
  },
  {
    rows: ['.ooo..ooo.', 'oWlloollgo', 'oWlllllllo', 'olllllllgo', '.olllllgo.', '..olllgo..', '...olgo...', '....oo....'],
    colors: { o: '#5a1030', W: '#ffffff', l: '#ff6f95', g: '#d4386b' },
    light: '#ff5492',
  },
  {
    rows: ['....oo....', '...olgo...', 'oooollgooo', 'oWllllllgo', '.ollllggo.', '..olllgo..', '.olgoolgo.', '.ooo..ooo.'],
    colors: { o: '#6b3a08', W: '#ffffff', l: '#ffe05a', g: '#f0a01e' },
    light: '#ffc83d',
  },
]

const BAT_UP = ['oo........oo', 'opo.o..o.opo', 'oppoooooopo.', '.opporrorpo.', '..ooooooo...', '....oooo....']
const BAT_DOWN = ['....o..o....', '...oooooo...', '.ooporrorpoo', 'opppoooopppo', 'opoo.oo.oopo', 'oo........oo']
const BAT_COLORS: Palette = { o: '#1b1236', p: '#5b3f8f', r: '#ffcf4a' }

const PARTY: string[][] = [
  ['#ffc83d', '#fff3b0', '#ff9a2b'],
  ['#ff5492', '#ffb0cf', '#ffffff'],
  ['#5cf2c2', '#c9fff0', '#36b8ff'],
]
