import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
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

    return (
      <main
        role="alert"
        className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ground p-6 text-center text-ink"
      >
        <h1 className="text-3xl font-bold">{i18n.t('common:crash.title')}</h1>
        <p className="max-w-md text-soft">{i18n.t('common:crash.description')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.reload()}>{i18n.t('common:crash.reload')}</Button>
          <Button variant="outline" onClick={() => window.location.assign(import.meta.env.BASE_URL)}>
            {i18n.t('common:crash.home')}
          </Button>
        </div>
      </main>
    )
  }
}
