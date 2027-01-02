import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './app/App.tsx'
import { AppProviders } from './app/providers/AppProviders.tsx'
import './shared/i18n'
import { startInstallService } from './shared/services/install.service'

startInstallService()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
)
