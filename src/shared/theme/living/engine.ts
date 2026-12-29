import type { ThemeMoment } from '../theme-moments'
import { getSceneDensity, seededRandom } from './core'
import type {
  LivingSceneAudioEvent,
  LivingSceneDefinition,
  LivingSceneViewport,
} from './types'

export const LIVING_SCENE_MAX_STEP_SECONDS = 1 / 30
export const LIVING_SCENE_MAX_DELTA_SECONDS = 0.1
export const LIVING_SCENE_MAX_DPR = 1.5
export const LIVING_SCENE_MAX_PIXELS = 3_686_400

/** Telas de 120 Hz ou mais desenham um quadro sim, um não. */
const MIN_FRAME_MS = 10
/** A cena já aparece povoada, inclusive quando fica parada. */
const WARM_UP_STEPS = 60
const AMBIENT_SPEED = 0.58

const SAMPLE_FRAMES = 50
const SLOW_FRAME_MS = 21
const QUALITY_LEVELS = [1, 0.75, 0.55]

export type LivingSceneMotion = 'full' | 'ambient' | 'still'

export function createLivingSceneViewport(
  width: number,
  height: number,
  devicePixelRatio: number,
  quality = 1,
): LivingSceneViewport {
  const safeWidth = Math.max(1, Number.isFinite(width) ? width : 1)
  const safeHeight = Math.max(1, Number.isFinite(height) ? height : 1)
  const requestedDpr = Math.min(
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
      ? devicePixelRatio
      : 1,
    LIVING_SCENE_MAX_DPR,
  )
  const pixelLimitedDpr = Math.sqrt(
    LIVING_SCENE_MAX_PIXELS / (safeWidth * safeHeight),
  )

  return {
    width: safeWidth,
    height: safeHeight,
    dpr: Math.min(requestedDpr, pixelLimitedDpr) * quality,
    density: getSceneDensity(safeWidth),
  }
}

/**
 * Observa o intervalo entre quadros e baixa a resolução em aparelhos lentos.
 * Se baixar não ajudar (uma TV de 30 Hz, por exemplo), volta à resolução anterior e para.
 */
export function createQualityMonitor(onChange: (quality: number) => void) {
  let level = 0
  let settled = false
  let samples: number[] = []
  let previousMedian: number | null = null

  return {
    sample(frameMs: number) {
      if (settled) return
      samples.push(frameMs)
      if (samples.length < SAMPLE_FRAMES) return
      const median = samples.sort((a, b) => a - b)[SAMPLE_FRAMES / 2]
      samples = []
      if (previousMedian !== null && median > previousMedian * 0.9) {
        level -= 1
        settled = true
        onChange(QUALITY_LEVELS[level])
        return
      }
      previousMedian = null
      if (median <= SLOW_FRAME_MS) return
      if (level === QUALITY_LEVELS.length - 1) {
        settled = true
        return
      }
      previousMedian = median
      level += 1
      onChange(QUALITY_LEVELS[level])
    },
  }
}

export function mountLivingScene(
  canvas: HTMLCanvasElement,
  definition: LivingSceneDefinition,
  options: {
    motionMode?: LivingSceneMotion
    onAudioEvent?: (event: LivingSceneAudioEvent) => void
    subscribeMoments?: (listener: (moment: ThemeMoment) => void) => () => void
  } = {},
) {
  const canvasContext = canvas.getContext('2d')
  if (!canvasContext) return () => undefined
  const context: CanvasRenderingContext2D = canvasContext
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  const speed = options.motionMode === 'ambient' ? AMBIENT_SPEED : 1

  let quality = 1
  let frozen = options.motionMode === 'still' || motionQuery.matches
  let viewport = readViewport()
  let disposed = false
  let warmingUp = true
  const scene = definition.renderer.create({
    viewport,
    seed: definition.seed,
    random: seededRandom(definition.seed),
    emitAudioEvent: (event) => {
      if (disposed || document.hidden || frozen || warmingUp) return
      options.onAudioEvent?.({
        ...event,
        x: event.x === undefined ? undefined : Math.min(1, Math.max(0, event.x)),
        intensity: event.intensity === undefined
          ? undefined
          : Math.min(1, Math.max(0, event.intensity)),
      })
    },
  })
  const monitor = createQualityMonitor((nextQuality) => {
    quality = nextQuality
    resize()
  })
  let frameId = 0
  let lastFrameMs: number | null = null
  let elapsedSeconds = 0

  function readViewport() {
    return createLivingSceneViewport(
      window.innerWidth,
      window.innerHeight,
      window.devicePixelRatio || 1,
      quality,
    )
  }

  function sizeCanvas() {
    canvas.width = Math.max(1, Math.floor(viewport.width * viewport.dpr))
    canvas.height = Math.max(1, Math.floor(viewport.height * viewport.dpr))
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`
  }

  function advance(seconds: number) {
    let remaining = seconds
    while (remaining > 0.0001) {
      const step = Math.min(remaining, LIVING_SCENE_MAX_STEP_SECONDS)
      scene.update(step)
      elapsedSeconds += step
      remaining -= step
    }
  }

  function render() {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0)
    scene.render(context, viewport, elapsedSeconds)
  }

  function resize() {
    viewport = readViewport()
    sizeCanvas()
    scene.resize(viewport)
    render()
  }

  function animate(timeMs: number) {
    if (disposed || document.hidden || frozen) return
    frameId = window.requestAnimationFrame(animate)
    if (lastFrameMs === null) {
      lastFrameMs = timeMs
      return
    }
    const frameMs = timeMs - lastFrameMs
    if (frameMs < MIN_FRAME_MS) return
    lastFrameMs = timeMs
    advance(Math.min(frameMs / 1000, LIVING_SCENE_MAX_DELTA_SECONDS) * speed)
    render()
    monitor.sample(frameMs)
  }

  function stopFrame() {
    window.cancelAnimationFrame(frameId)
    frameId = 0
    lastFrameMs = null
  }

  function start() {
    stopFrame()
    if (disposed || document.hidden) return
    if (frozen) render()
    else frameId = window.requestAnimationFrame(animate)
  }

  function handleVisibility() {
    if (document.hidden) stopFrame()
    else start()
  }

  function handleMotionChange(event: MediaQueryListEvent) {
    frozen = options.motionMode === 'still' || event.matches
    start()
  }

  const unsubscribeMoments = options.subscribeMoments?.((moment) => {
    if (!frozen && !document.hidden) scene.react?.(moment)
  })

  sizeCanvas()
  scene.resize(viewport)
  advance(WARM_UP_STEPS * LIVING_SCENE_MAX_STEP_SECONDS)
  warmingUp = false
  render()
  start()
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', handleVisibility)
  motionQuery.addEventListener('change', handleMotionChange)

  return () => {
    disposed = true
    stopFrame()
    unsubscribeMoments?.()
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', handleVisibility)
    motionQuery.removeEventListener('change', handleMotionChange)
    scene.dispose?.()
  }
}
