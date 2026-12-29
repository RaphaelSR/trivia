import { THEME_MODES } from '@/shared/constants/theme'
import { seededRandom } from '@/shared/theme/living/core'
import { createLivingSceneViewport } from '@/shared/theme/living/engine'
import { LIVING_SCENE_REGISTRY } from '@/shared/theme/living/registry'
import type { ThemeMoment } from '@/shared/theme/theme-moments'

const MOMENTS: ThemeMoment[] = ['card-open', 'correct', 'wrong', 'game-end']

/** Aceita qualquer desenho e reprova medidas inválidas, que o navegador ignora em silêncio. */
function createContext() {
  const gradient = { addColorStop: jest.fn() }
  const problems: string[] = []
  const context = new Proxy({} as Record<string, unknown>, {
    get(target, property: string) {
      if (property in target) return target[property]
      if (property.startsWith('create')) return () => gradient
      if (property === 'measureText') return () => ({ width: 40 })
      return (...values: unknown[]) => {
        if (values.some((value) => typeof value === 'number' && !Number.isFinite(value))) problems.push(property)
        if ((property === 'arc' && Number(values[2]) < 0) || (property === 'ellipse' && Math.min(Number(values[2]), Number(values[3])) < 0)) {
          problems.push(`${property} com raio negativo`)
        }
      }
    },
  })
  return { context: context as unknown as CanvasRenderingContext2D, problems }
}

describe('cenas dos temas', () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext
  })

  it('há uma cena para cada tema do catálogo', () => {
    expect(Object.keys(LIVING_SCENE_REGISTRY).sort()).toEqual([...THEME_MODES].sort())
  })

  it.each(THEME_MODES)('%s anima, muda de tamanho e reage à partida sem falhar', async (theme) => {
    const { context, problems } = createContext()
    HTMLCanvasElement.prototype.getContext = jest.fn(() => context) as unknown as typeof HTMLCanvasElement.prototype.getContext
    const { seed, loadRenderer } = LIVING_SCENE_REGISTRY[theme]
    const desktop = createLivingSceneViewport(1280, 720, 1)
    const phone = createLivingSceneViewport(375, 812, 2)
    const scene = (await loadRenderer()).create({ viewport: desktop, seed, random: seededRandom(seed) })

    scene.resize(desktop)
    for (let second = 0; second < 40; second += 1) {
      const viewport = second < 20 ? desktop : phone
      if (second === 20) scene.resize(phone)
      if (second % 9 === 4) scene.react?.(MOMENTS[(second - 4) / 9 % MOMENTS.length])
      for (let step = 0; step < 30; step += 1) scene.update(1 / 30)
      scene.render(context, viewport, second)
    }
    scene.dispose?.()

    expect(problems).toEqual([])
  })
})
