import { Component, type ErrorInfo, type ReactNode } from 'react'
import { i18n } from '@/shared/i18n'

type ErrorBoundaryProps = { children: ReactNode }
type ErrorBoundaryState = { failed: boolean }

/** Última proteção: troca a tela branca por um aviso com saída. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro inesperado na interface:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children

    const buttonClass = 'min-h-11 rounded-xl px-5 text-sm font-semibold'
    return (
      <main
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--color-surface)] p-6 text-center text-[var(--color-text)]"
      >
        <h1 className="text-2xl font-bold">{i18n.t('common:crash.title')}</h1>
        <p className="max-w-md text-base">{i18n.t('common:crash.description')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className={`${buttonClass} bg-[var(--color-primary)] text-[var(--color-on-primary)]`}
            onClick={() => window.location.reload()}
          >
            {i18n.t('common:crash.reload')}
          </button>
          <button
            type="button"
            className={`${buttonClass} border border-[var(--color-border)]`}
            onClick={() => window.location.assign(import.meta.env.BASE_URL)}
          >
            {i18n.t('common:crash.home')}
          </button>
        </div>
      </main>
    )
  }
}
