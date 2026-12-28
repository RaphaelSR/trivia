import type { ReactNode } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { TriviaSessionProvider } from '../../modules/trivia/providers/TriviaSessionProvider'
import { ErrorBoundary } from '../../shared/components/ErrorBoundary'
import { ThemeModeProvider } from './ThemeModeProvider'

type AppProvidersProps = {
  children: ReactNode
}

export function AppProviders({ children }: AppProvidersProps) {
  const basename = import.meta.env.BASE_URL

  return (
    <ThemeModeProvider>
      <BrowserRouter basename={basename}>
        <ErrorBoundary>
          <TriviaSessionProvider>{children}</TriviaSessionProvider>
        </ErrorBoundary>
      </BrowserRouter>
    </ThemeModeProvider>
  )
}
