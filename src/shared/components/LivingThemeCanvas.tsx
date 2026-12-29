import { useEffect, useRef, useState } from 'react'
import { useSoundSettings } from '@/hooks/useSoundSettings'
import { playThemeAudioEvent } from '@/shared/services/audio.service'
import { mountLivingScene } from '@/shared/theme/living/engine'
import { LIVING_SCENE_REGISTRY } from '@/shared/theme/living/registry'
import type { LivingSceneRenderer } from '@/shared/theme/living/types'
import { onThemeMoment } from '@/shared/theme/theme-moments'
import type { ThemeMode } from '@/shared/types/game'

export function LivingThemeCanvas({ theme }: { theme: ThemeMode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { settings: { visualEffects } } = useSoundSettings()
  const [loaded, setLoaded] = useState<{ theme: ThemeMode; renderer: LivingSceneRenderer } | null>(null)
  const renderer = loaded?.theme === theme ? loaded.renderer : null

  useEffect(() => {
    let cancelled = false
    // Sem a cena, o fundo do tema continua no lugar.
    void LIVING_SCENE_REGISTRY[theme].loadRenderer().then(
      (next) => {
        if (!cancelled) setLoaded({ theme, renderer: next })
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [theme])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !renderer) return
    return mountLivingScene(canvas, { seed: LIVING_SCENE_REGISTRY[theme].seed, renderer }, {
      motionMode: visualEffects,
      onAudioEvent: (event) => playThemeAudioEvent(theme, event),
      subscribeMoments: onThemeMoment,
    })
  }, [renderer, theme, visualEffects])

  // A chave dá um canvas novo a cada tema: nada do cenário anterior fica no contexto.
  return renderer ? <canvas key={theme} ref={canvasRef} data-living-scene={theme} data-motion-mode={visualEffects} /> : null
}
