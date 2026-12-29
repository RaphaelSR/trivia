import {
  createLivingSceneViewport,
  createQualityMonitor,
  LIVING_SCENE_MAX_DELTA_SECONDS,
  LIVING_SCENE_MAX_DPR,
  LIVING_SCENE_MAX_PIXELS,
  LIVING_SCENE_MAX_STEP_SECONDS,
  mountLivingScene,
} from '@/shared/theme/living/engine'
import type { LivingSceneDefinition } from '@/shared/theme/living/types'

describe('qualidade adaptável', () => {
  const feed = (monitor: ReturnType<typeof createQualityMonitor>, frameMs: number) => {
    for (let frame = 0; frame < 50; frame += 1) monitor.sample(frameMs)
  }

  it('não mexe na resolução de um aparelho fluido', () => {
    const onChange = jest.fn()
    feed(createQualityMonitor(onChange), 16.7)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('baixa a resolução enquanto isso deixa a animação mais fluida', () => {
    const onChange = jest.fn()
    const monitor = createQualityMonitor(onChange)
    feed(monitor, 40)
    feed(monitor, 28)
    feed(monitor, 17)
    feed(monitor, 17)
    expect(onChange.mock.calls).toEqual([[0.75], [0.55]])
  })

  it('devolve a resolução a uma TV de 30 Hz, em que baixar não ajuda', () => {
    const onChange = jest.fn()
    const monitor = createQualityMonitor(onChange)
    feed(monitor, 33.3)
    feed(monitor, 33.3)
    feed(monitor, 33.3)
    expect(onChange.mock.calls).toEqual([[0.75], [1]])
  })
})

describe('living scene engine', () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext
  const originalMatchMedia = window.matchMedia
  const originalRequestAnimationFrame = window.requestAnimationFrame
  const originalCancelAnimationFrame = window.cancelAnimationFrame

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext
    window.matchMedia = originalMatchMedia
    window.requestAnimationFrame = originalRequestAnimationFrame
    window.cancelAnimationFrame = originalCancelAnimationFrame
    jest.restoreAllMocks()
  })

  it('limita DPR e o total de pixels do backing store', () => {
    const regular = createLivingSceneViewport(1280, 720, 3)
    const fourK = createLivingSceneViewport(3840, 2160, 2)

    expect(regular.dpr).toBe(LIVING_SCENE_MAX_DPR)
    expect(fourK.width * fourK.height * fourK.dpr ** 2).toBeLessThanOrEqual(
      LIVING_SCENE_MAX_PIXELS + 0.001,
    )
  })

  it('anima em passos curtos, limita saltos de tempo e preserva a instância no resize', () => {
    let scheduledFrame: FrameRequestCallback | undefined
    let frameId = 0
    const render = jest.fn()
    const update = jest.fn()
    const resize = jest.fn()
    const dispose = jest.fn()
    const create = jest.fn(() => ({ render, update, resize, dispose }))
    const definition: LivingSceneDefinition = {
      seed: 17,
      renderer: { create },
    }
    const context = {
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    } as unknown as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = jest.fn(
      () => context,
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(false)
    window.requestAnimationFrame = jest.fn((callback) => {
      scheduledFrame = callback
      frameId += 1
      return frameId
    })
    window.cancelAnimationFrame = jest.fn()

    const canvas = document.createElement('canvas')
    const unmount = mountLivingScene(canvas, definition)

    expect(create).toHaveBeenCalledTimes(1)
    expect(resize).toHaveBeenCalledTimes(1)

    update.mockClear()
    render.mockClear()
    scheduledFrame?.(0)
    scheduledFrame?.(16)
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith(0.016)
    scheduledFrame?.(20)
    expect(render).toHaveBeenCalledTimes(1)

    update.mockClear()
    scheduledFrame?.(5000)
    const steps = update.mock.calls.map(([seconds]) => seconds as number)
    expect(Math.max(...steps)).toBeLessThanOrEqual(LIVING_SCENE_MAX_STEP_SECONDS)
    expect(steps.reduce((total, step) => total + step, 0)).toBeCloseTo(LIVING_SCENE_MAX_DELTA_SECONDS)
    expect(render).toHaveBeenCalledTimes(2)

    window.dispatchEvent(new Event('resize'))
    expect(create).toHaveBeenCalledTimes(1)
    expect(resize).toHaveBeenCalledTimes(2)

    unmount()
    expect(dispose).toHaveBeenCalledTimes(1)
  })

  it('desenha um quadro já povoado e parado em movimento reduzido', () => {
    const render = jest.fn()
    const update = jest.fn()
    const definition = createDefinition({ render, update })
    const context = {
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    } as unknown as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = jest.fn(
      () => context,
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(true)
    window.requestAnimationFrame = jest.fn(() => 1)
    window.cancelAnimationFrame = jest.fn()

    const unmount = mountLivingScene(
      document.createElement('canvas'),
      definition,
    )

    expect(render).toHaveBeenCalled()
    expect(update).toHaveBeenCalled()
    expect(window.requestAnimationFrame).not.toHaveBeenCalled()

    unmount()
  })

  it('suprime eventos de áudio em movimento reduzido e depois do descarte', () => {
    const onAudioEvent = jest.fn()
    let emitAfterCreate: ((event: { cue: 'laser' }) => void) | undefined
    const definition: LivingSceneDefinition = {
      seed: 10,
      renderer: {
        create({ emitAudioEvent }) {
          emitAfterCreate = emitAudioEvent
          emitAudioEvent?.({ cue: 'laser' })
          return {
            resize() {},
            update() {},
            render() {},
          }
        },
      },
    }
    const context = {
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    } as unknown as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = jest.fn(() => context) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(true)
    window.requestAnimationFrame = jest.fn(() => 1)
    window.cancelAnimationFrame = jest.fn()

    const unmount = mountLivingScene(
      document.createElement('canvas'),
      definition,
      { onAudioEvent },
    )

    expect(onAudioEvent).not.toHaveBeenCalled()
    unmount()
    emitAfterCreate?.({ cue: 'laser' })
    expect(onAudioEvent).not.toHaveBeenCalled()
  })

  it('cancela o loop quando a aba fica oculta e retoma sem salto de tempo', () => {
    let scheduledFrame: FrameRequestCallback | undefined
    let hidden = false
    const update = jest.fn()
    const definition = createDefinition({ render: jest.fn(), update })
    const context = {
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    } as unknown as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = jest.fn(() => context) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(false)
    window.requestAnimationFrame = jest.fn((callback) => {
      scheduledFrame = callback
      return 27
    })
    window.cancelAnimationFrame = jest.fn()
    jest.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)

    const unmount = mountLivingScene(document.createElement('canvas'), definition)
    const cancelledFrame = scheduledFrame
    update.mockClear()

    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    cancelledFrame?.(5000)
    expect(update).not.toHaveBeenCalled()
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(27)

    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    scheduledFrame?.(9000)
    expect(update).not.toHaveBeenCalled()

    unmount()
  })

  it('repassa os momentos da partida e deixa de ouvir ao desmontar', () => {
    const react = jest.fn()
    const unsubscribe = jest.fn()
    let send: ((moment: 'correct') => void) | undefined
    HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(false)
    window.requestAnimationFrame = jest.fn(() => 5)
    window.cancelAnimationFrame = jest.fn()

    const unmount = mountLivingScene(document.createElement('canvas'), {
      seed: 3,
      renderer: { create: () => ({ resize() {}, update() {}, render() {}, react }) },
    }, {
      subscribeMoments: (listener) => {
        send = listener
        return unsubscribe
      },
    })
    send?.('correct')
    expect(react).toHaveBeenCalledWith('correct')
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })

  it('encaminha eventos de áudio uma vez pelo update e normaliza o payload', () => {
    let scheduledFrame: FrameRequestCallback | undefined
    const onAudioEvent = jest.fn()
    const definition: LivingSceneDefinition = {
      seed: 21,
      renderer: {
        create({ emitAudioEvent }) {
          return {
            resize() {},
            update() {
              emitAudioEvent?.({ cue: 'laser', x: 1.4, intensity: -0.2 })
            },
            render() {},
          }
        },
      },
    }
    const context = {
      clearRect: jest.fn(),
      setTransform: jest.fn(),
    } as unknown as CanvasRenderingContext2D
    HTMLCanvasElement.prototype.getContext = jest.fn(() => context) as unknown as typeof HTMLCanvasElement.prototype.getContext
    window.matchMedia = createMatchMedia(false)
    window.requestAnimationFrame = jest.fn((callback) => {
      scheduledFrame = callback
      return 33
    })
    window.cancelAnimationFrame = jest.fn()

    const unmount = mountLivingScene(
      document.createElement('canvas'),
      definition,
      { onAudioEvent },
    )
    scheduledFrame?.(0)
    scheduledFrame?.(40)

    expect(onAudioEvent).toHaveBeenCalledWith({ cue: 'laser', x: 1, intensity: 0 })
    unmount()
  })
})

function createDefinition({
  render,
  update,
}: {
  render: jest.Mock
  update: jest.Mock
}): LivingSceneDefinition {
  return {
    seed: 9,
    renderer: {
      create() {
        return {
          resize() {},
          update,
          render,
        }
      },
    },
  }
}

function createMatchMedia(matches: boolean): typeof window.matchMedia {
  return jest.fn(() => ({
    matches,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }))
}
