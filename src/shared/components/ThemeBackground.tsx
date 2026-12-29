import { useSoundSettings } from '@/hooks/useSoundSettings'
import { LIVING_SCENE_REGISTRY } from '@/shared/theme/living/registry'
import type { ThemeMode } from '@/shared/types/game'
import { LivingThemeCanvas } from './LivingThemeCanvas'
import { ThemeAudioController } from './ThemeAudioController'
import { ThemeCelebration } from './ThemeCelebration'

type ThemeBackgroundProps = {
  theme: ThemeMode
  audioEnabled?: boolean
}

/** Cenários são decorativos: ficam atrás de tudo, sem foco nem toque. */
export function ThemeBackground({ theme, audioEnabled = false }: ThemeBackgroundProps) {
  const { settings: { visualEffects } } = useSoundSettings()

  return (
    <>
      {audioEnabled ? <ThemeAudioController theme={theme} /> : null}
      <div
        className="theme-scene pointer-events-none fixed inset-0 z-0 overflow-hidden"
        data-theme-scene={theme}
        data-theme-art={LIVING_SCENE_REGISTRY[theme].art ? '' : undefined}
        data-theme-motion={visualEffects}
        style={{ background: 'var(--theme-backdrop)' }}
        aria-hidden="true"
      >
        <div className="theme-scene__camera">
          <LivingThemeCanvas theme={theme} />
        </div>
      </div>
      {visualEffects === 'full' ? <ThemeCelebration theme={theme} /> : null}
    </>
  )
}
