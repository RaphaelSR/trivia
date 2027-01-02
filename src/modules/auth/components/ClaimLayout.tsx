import { Loader2, Moon, Sun } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { themeTokens } from '@/app/providers/themeTokens'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { Button } from '@/components/ui/Button'
import { PrivacyFooter } from '@/shared/components/PrivacyFooter'
import { useTranslation } from '@/shared/i18n'
import { interfaceTokens } from '@/shared/theme/interface-tokens'

/** Página do convite: só clara ou escura, qualquer que seja o cenário escolhido no jogo. */
export function ClaimLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation('auth')
  const { theme, setTheme } = useThemeMode()
  const mode = theme === 'dark' ? 'dark' : 'light'
  const tokens = themeTokens[mode]

  return (
    <div
      className="safe-x flex min-h-dvh flex-col bg-panel text-ink sm:bg-ground"
      style={{ ...tokens, ...interfaceTokens(tokens), colorScheme: mode } as CSSProperties}
    >
      <header className="flex items-center justify-between px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pb-4 sm:pt-[max(1rem,env(safe-area-inset-top))]">
        <Link to="/" className="display-font flex min-h-11 items-center text-xl font-bold">{t('claim.brand')}</Link>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2"
          aria-label={mode === 'dark' ? t('claim.useLightTheme') : t('claim.useDarkTheme')}
          onClick={() => setTheme(mode === 'dark' ? 'light' : 'dark')}
        >
          {mode === 'dark' ? <Sun size={22} /> : <Moon size={22} />}
        </Button>
      </header>
      <main className="flex flex-1 items-start justify-center sm:items-center sm:px-6 sm:pb-24">{children}</main>
      <PrivacyFooter />
    </div>
  )
}

/** Uma etapa do convite. No celular ocupa a página; no computador é uma janela. */
export function ClaimStep({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <section className="w-full px-4 pb-10 pt-6 sm:max-w-md sm:rounded-3xl sm:bg-panel sm:p-8">
      <h1 className="text-3xl font-bold leading-tight">{title}</h1>
      {description ? <p className="mt-2 text-lg text-soft">{description}</p> : null}
      {children ? <div className="mt-6">{children}</div> : null}
    </section>
  )
}

export function ClaimLoading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-3 px-4 pt-16 text-lg text-soft sm:pt-0">
      <Loader2 size={24} className="animate-spin text-accent-ink" aria-hidden="true" />
      {label}
    </p>
  )
}
