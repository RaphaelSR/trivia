import type { ThemeMode } from '@/shared/types/game'
import type { ThemeMoment } from '../theme-moments'

export type LivingSceneViewport = {
  width: number
  height: number
  dpr: number
  /** 0,58 no celular, 0,78 em telas médias e 1 em telas grandes. */
  density: number
}

export type SceneAudioCue =
  | 'race-boost'
  | 'race-lap'
  | 'bomb-place'
  | 'explosion'
  | 'combat-strike'
  | 'thunder'
  | 'drone-scan'
  | 'flare'
  | 'magic'
  | 'flyby'
  | 'laser'
  | 'impact'
  | 'jump-in'
  | 'broadside'
  | 'deck-swell'
  | 'ice-crack'
  | 'ocean-accent'
  | 'fire-gust'
  | 'vehicle-pass'
  | 'lamp-flicker'

export type LivingSceneAudioEvent = {
  cue: SceneAudioCue
  sourceId?: string
  x?: number
  intensity?: number
}

export type LivingSceneInit = {
  viewport: LivingSceneViewport
  seed: number
  random: () => number
  emitAudioEvent?: (event: LivingSceneAudioEvent) => void
}

/**
 * Uma instância mantém todo o estado da cena. O motor nunca a recria em resize;
 * apenas entrega o novo viewport.
 */
export type LivingSceneInstance = {
  resize: (viewport: LivingSceneViewport) => void
  /** Passo variável, de no máximo 1/30 s: use sempre `deltaSeconds`, nunca um valor por quadro. */
  update: (deltaSeconds: number) => void
  render: (
    context: CanvasRenderingContext2D,
    viewport: LivingSceneViewport,
    elapsedSeconds: number,
  ) => void
  /** Reação a um momento da partida, como uma carta acertada. */
  react?: (moment: ThemeMoment) => void
  dispose?: () => void
}

export type LivingSceneRenderer = {
  create: (init: LivingSceneInit) => LivingSceneInstance
}

export type LivingSceneRegistration = {
  seed: number
  /** Tem uma pintura em `src/assets/themes`; o canvas anima por cima dela. */
  art?: boolean
  loadRenderer: () => Promise<LivingSceneRenderer>
}

export type LivingSceneDefinition = {
  seed: number
  renderer: LivingSceneRenderer
}

export type LivingTheme = ThemeMode
