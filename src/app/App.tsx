import { Toaster } from 'sonner'
import { AppRouter } from './router/AppRouter'
import { PasswordRecoveryModal } from '../modules/auth/components/PasswordRecoveryModal'
import { colorSchemeOf } from './providers/themeTokens'
import { useThemeMode } from './providers/useThemeMode'
import { InterfaceSoundBridge } from '../shared/components/InterfaceSoundBridge'

function App() {
  const { theme } = useThemeMode()
  return (
    <div className="min-h-dvh bg-[var(--color-surface)] text-[var(--color-text)]">
      <InterfaceSoundBridge />
      <AppRouter />
      {/* Global: assume em qualquer rota quando o usuário chega pelo link de redefinição de senha */}
      <PasswordRecoveryModal />
      <Toaster
        position="bottom-center"
        theme={colorSchemeOf(theme)}
        // Acima da barra de ações do jogo.
        offset={{ bottom: 84 }}
        mobileOffset={{ top: 'calc(16px + env(safe-area-inset-top))', bottom: 'calc(84px + env(safe-area-inset-bottom))' }}
        toastOptions={{ className: '!rounded-2xl !border-line !bg-panel !font-sans !text-base !text-ink' }}
      />
    </div>
  )
}

export default App
