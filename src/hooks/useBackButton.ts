import { useEffect, useRef } from 'react'

/** Ausente nos tipos do DOM. */
type CloseWatcher = EventTarget & { destroy: () => void }
type WithCloseWatcher = { CloseWatcher?: new () => CloseWatcher }

/**
 * No Android, o botão ou gesto de voltar fecha o que está aberto em vez de sair da
 * partida. Nos outros, a tecla Esc já faz isso. `onBack` pode recusar e continuar aberto.
 */
export function useBackButton(active: boolean, onBack: () => void) {
  const latest = useRef(onBack)
  latest.current = onBack

  useEffect(() => {
    const { CloseWatcher } = window as WithCloseWatcher
    if (!active || !CloseWatcher || !/Android/.test(navigator.userAgent)) return
    let watcher: CloseWatcher | null = null
    const watch = () => {
      watcher = new CloseWatcher()
      // Cada aviso vale uma vez; se a janela continuar aberta, é preciso outro.
      watcher.addEventListener('close', () => {
        latest.current()
        watch()
      })
    }
    watch()
    return () => watcher?.destroy()
  }, [active])
}
