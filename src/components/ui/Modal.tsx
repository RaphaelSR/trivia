import { X } from 'lucide-react'
import clsx from 'clsx'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { portalRoot } from './portal-root'
import { useDialogBehavior } from './useDialogBehavior'

const sizeClasses = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
}

type ModalProps = {
  isOpen: boolean
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** center: janela (folha no celular). side: painel lateral. full: tela inteira. */
  placement?: 'center' | 'side' | 'full'
  /** Ações sempre visíveis no rodapé. */
  footer?: ReactNode
  /** Conteúdo extra ao lado do título. */
  headerExtra?: ReactNode
  /** Impede fechar por X/Escape quando uma decisão explícita é obrigatória. */
  dismissible?: boolean
}

export function Modal({
  isOpen,
  title,
  description,
  children,
  onClose,
  size = 'md',
  placement = 'center',
  footer,
  headerExtra,
  dismissible = true,
}: ModalProps) {
  const { t } = useTranslation('common')
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useDialogBehavior({ isOpen, onClose, dismissible })

  if (!isOpen) return null

  return createPortal(
    <div
      className={clsx(
        'enter-fade fixed inset-0 z-50 flex',
        placement === 'full' ? 'bg-ground' : 'bg-[rgba(2,6,23,0.62)]',
        placement === 'center' && 'items-end justify-center sm:items-center sm:py-6 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]',
        placement === 'side' && 'items-end justify-end sm:items-stretch',
      )}
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={clsx(
          'flex w-full flex-col overflow-hidden bg-panel text-ink outline-none',
          placement === 'center' && [
            'enter-rise max-h-[92dvh] rounded-t-3xl sm:max-h-[88dvh] sm:rounded-3xl sm:shadow-2xl',
            sizeClasses[size],
          ],
          placement === 'side' && 'enter-rise max-h-[88dvh] rounded-t-3xl sm:enter-side sm:max-h-none sm:w-[calc(26rem+env(safe-area-inset-right))] sm:rounded-none sm:pr-[env(safe-area-inset-right)] sm:pt-[env(safe-area-inset-top)]',
          placement === 'full' && 'safe-x enter-rise h-dvh bg-ground pt-[env(safe-area-inset-top)]',
        )}
      >
        <header className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-4 sm:px-6 sm:pt-5 [@media(max-height:480px)]:pb-0 [@media(max-height:480px)]:pt-1">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-xl font-bold leading-tight sm:text-2xl">{title}</h2>
            {description ? <p id={descriptionId} className="mt-1 text-sm text-soft">{description}</p> : null}
          </div>
          {headerExtra}
          {dismissible ? (
            <Button variant="ghost" size="icon" aria-label={t('actions.close')} onClick={onClose} className="-mr-2">
              <X size={22} />
            </Button>
          ) : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
          {children}
        </div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 [@media(max-height:480px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:pt-2">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    portalRoot(),
  )
}
