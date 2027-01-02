import { useEffect, useId, useRef, type RefObject } from 'react'
import { useBackButton } from '@/hooks/useBackButton'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/** Janelas abertas, da primeira à última. O teclado só fala com a de cima. */
const openDialogs: string[] = []

type DialogBehavior = {
  isOpen: boolean
  onClose: () => void
  dismissible?: boolean
}

/** Esc ou o voltar do Android fecha, Tab não sai da janela e o foco volta para onde estava. */
export function useDialogBehavior({ isOpen, onClose, dismissible = true }: DialogBehavior): RefObject<HTMLDivElement | null> {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef({ onClose, dismissible })
  latest.current = { onClose, dismissible }

  useBackButton(isOpen, () => { if (openDialogs.at(-1) === id && dismissible) onClose() })

  useEffect(() => {
    if (!isOpen) return
    openDialogs.push(id)
    const panel = ref.current
    // Com autoFocus, o foco já está dentro da janela: não é para lá que se volta.
    const focused = document.activeElement as HTMLElement | null
    const previousFocus = panel?.contains(focused) ? null : focused
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openDialogs.at(-1) !== id) return
      if (event.key === 'Escape') {
        // Já tratado aqui: sem isto o navegador ainda fecharia a janela de baixo.
        event.preventDefault()
        if (latest.current.dismissible) latest.current.onClose()
        return
      }
      if (event.key !== 'Tab' || !ref.current) return
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
        .filter((item) => !item.closest('[hidden], details:not([open]) > :not(summary)'))
      const first = items[0]
      const last = items.at(-1)
      const active = document.activeElement
      if (!first || !last) {
        event.preventDefault()
      } else if (!ref.current.contains(active) || (event.shiftKey && (active === first || active === ref.current))) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      openDialogs.splice(openDialogs.indexOf(id), 1)
      const canReturn = previousFocus?.isConnected && previousFocus !== document.body && !previousFocus.matches(':disabled')
      // A carta respondida não recebe mais foco; a barra de ações recebe.
      const target = canReturn ? previousFocus : openDialogs.length ? null : document.querySelector<HTMLElement>('[data-focus-home]')
      target?.focus({ preventScroll: true })
    }
  }, [id, isOpen])

  return ref
}
