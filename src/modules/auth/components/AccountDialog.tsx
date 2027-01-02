import { createPortal } from 'react-dom'
import type { ComponentProps } from 'react'
import { portalRoot } from '@/components/ui/portal-root'
import { useDialogBehavior } from '@/components/ui/useDialogBehavior'
import { useTranslation } from '@/shared/i18n'
import { AuthPanel } from './AuthPanel'

/** A conta em janela própria: Esc e clique fora fecham, e o foco volta. */
export function AccountDialog(props: ComponentProps<typeof AuthPanel>) {
  const { t } = useTranslation('common')
  const ref = useDialogBehavior({ isOpen: true, onClose: props.onClose })

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t('account.label')}
      tabIndex={-1}
      className="enter-fade fixed inset-0 z-50 flex items-end justify-center bg-[rgba(2,6,23,0.62)] text-ink outline-none sm:items-center sm:py-6 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) props.onClose()
      }}
    >
      <AuthPanel {...props} />
    </div>,
    portalRoot(),
  )
}
