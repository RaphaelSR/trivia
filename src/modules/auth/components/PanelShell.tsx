import { ArrowLeft, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'

type PanelShellProps = {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  onBack?: () => void
  onClose?: () => void
  wide?: boolean
}

/** Folha no celular, janela no computador. O fundo escuro é de quem abre. */
export function PanelShell({ title, description, children, footer, onBack, onClose, wide = false }: PanelShellProps) {
  const { t } = useTranslation('common')
  return (
    <div className={`enter-rise flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-panel text-ink sm:max-h-[88dvh] sm:rounded-3xl sm:shadow-2xl ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'}`}>
      <header className="flex shrink-0 items-center gap-1 px-4 pb-2 pt-4 sm:px-6 sm:pt-5">
        {onBack ? (
          <Button variant="ghost" size="icon" aria-label={t('actions.back')} onClick={onBack} className="-ml-2">
            <ArrowLeft size={22} />
          </Button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-tight sm:text-2xl">{title}</h2>
          {description ? <p className="truncate text-sm text-soft">{description}</p> : null}
        </div>
        {onClose ? (
          <Button variant="ghost" size="icon" aria-label={t('actions.close')} onClick={onClose} className="-mr-2">
            <X size={22} />
          </Button>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        {children}
      </div>
      {footer ? (
        <footer className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </footer>
      ) : null}
    </div>
  )
}
