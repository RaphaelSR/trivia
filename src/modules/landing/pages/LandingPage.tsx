import { CirclePlay, CircleUser, Cloud, Palette, Play, Plus, Smartphone } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { buttonClasses } from '@/components/ui/button-classes'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useMyProfileIdentity } from '@/modules/auth/hooks/useMyProfileIdentity'
import { summarizeSessionStart } from '@/modules/game/domain/session-start'
import { findResumableSessions } from '@/modules/game/infrastructure/resumable-sessions'
import { createSessionRepository } from '@/modules/game/infrastructure/repository.factory'
import { subscribeSessionStore } from '@/modules/game/infrastructure/session-store-events'
import type { SessionRecord } from '@/modules/game/infrastructure/session.repository'
import type { TriviaSession } from '@/modules/trivia/types'
import { isRemoteAvailable } from '@/modules/remote/infrastructure/remote-link'
import { InstallButton } from '@/shared/components/InstallButton'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { OtherGamesLink } from '@/shared/components/OtherGamesLink'
import { PrivacyFooter } from '@/shared/components/PrivacyFooter'
import { ThemeBackground } from '@/shared/components/ThemeBackground'
import { useTranslation } from '@/shared/i18n'
import { isSupabaseConfigured } from '@/shared/services/supabase.client'
import { FILM_PALETTE } from '@/shared/theme/interface-tokens'
import { readableOn } from '@/shared/theme/color'
import { DemoOptions } from '../components/DemoOptions'

const AccountDialog = lazy(() => import('@/modules/auth/components/AccountDialog').then((m) => ({ default: m.AccountDialog })))
const PromoDialog = lazy(() => import('@/shared/components/PromoDialog').then((m) => ({ default: m.PromoDialog })))
const AppearanceDialog = lazy(() => import('@/modules/control/components/AppearanceDialog').then((m) => ({ default: m.AppearanceDialog })))

const GAME = '/control?mode=offline'

export function LandingPage() {
  const { t, i18n } = useTranslation(['play', 'common', 'help', 'remote'])
  const navigate = useNavigate()
  const { theme } = useThemeMode()
  const accountEnabled = isSupabaseConfigured()
  const { user } = useAuth()
  const { identity, setIdentity } = useMyProfileIdentity(user?.id ?? null, accountEnabled)
  const [dialog, setDialog] = useState<'account' | 'appearance' | 'promo' | null>(null)

  const accountName = identity?.accountDisplayName
    ?? (user?.user_metadata as Record<string, string> | undefined)?.display_name
    ?? user?.email?.split('@')[0]
    ?? t('common:account.label')

  const [resumable, setResumable] = useState(findResumableSessions)
  const saved = resumable.length > 0
  // Ao sair do jogo, a última gravação pode terminar depois desta tela abrir.
  useEffect(() => {
    const refresh = () => setResumable(findResumableSessions())
    refresh()
    return subscribeSessionStore(refresh)
  }, [])

  // A cópia de uma partida do histórico vira a partida ativa deste aparelho.
  const openHistoricalCopy = (session: TriviaSession): boolean => {
    if (!createSessionRepository('offline').saveSession(session, 'offline', session.title, null)) return false
    navigate(GAME, { state: { start: 'continue' } })
    return true
  }

  return (
    <div className="safe-x relative isolate flex min-h-dvh flex-col overflow-x-hidden bg-ground text-ink">
      <ThemeBackground theme={theme} />

      <header className="relative z-10 flex justify-end px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8 sm:pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-1 rounded-2xl bg-panel/90 p-1">
        <Button variant="ghost" size="icon" aria-label={t('home.look')} onClick={() => setDialog('appearance')}>
          <Palette size={22} />
        </Button>
        {accountEnabled ? (
          user ? (
            <button
              type="button"
              aria-label={t('home.myAccount', { name: accountName })}
              onClick={() => setDialog('account')}
              className="pressable flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold hover:bg-raised"
            >
              <ParticipantAvatar name={accountName} src={identity?.avatarUrl} size={32} />
              <span className="max-w-40 truncate">{accountName}</span>
            </button>
          ) : (
            <Button variant="ghost" onClick={() => setDialog('account')}><CircleUser size={20} />{t('home.account')}</Button>
          )
        ) : null}
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 pb-10 pt-4 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="rounded-3xl bg-panel/90 p-6 sm:p-8">
          <h1 className="display-font text-[clamp(4rem,14vw,9rem)] font-extrabold leading-[0.85] tracking-[-0.05em]">{t('home.title')}</h1>
          <p className="mt-5 max-w-[24ch] text-balance text-xl leading-snug text-soft sm:text-2xl">{t('home.tagline')}</p>

          <div className="-ml-3 mt-3 flex flex-wrap">
            <Button variant="ghost" onClick={() => setDialog('promo')} className="text-accent-ink">
              <CirclePlay size={22} />{t('help:promo.open')}
            </Button>
            <InstallButton className="text-accent-ink" />
          </div>

          <div className="mt-5 grid max-w-md gap-3">
            {resumable.map((record) => <ContinueGame key={record.session.id} record={record} locale={i18n.resolvedLanguage} />)}
            <Link
              to={GAME}
              state={{ start: 'new' }}
              className={buttonClasses(saved ? 'secondary' : 'primary', 'lg')}
            >
              <Plus size={22} />{t('home.new')}
            </Link>
            {user && !saved ? (
              <Link to={GAME} className={buttonClasses('secondary', 'lg')}>
                <Cloud size={22} />{t('home.fromAccount')}
              </Link>
            ) : null}
            {/* Só faz sentido em tela de toque: o notebook é quem mostra o código. */}
            {isRemoteAvailable() ? (
              <Link to="/remote" className={`${buttonClasses('ghost', 'lg')} [@media(pointer:fine)]:hidden`}>
                <Smartphone size={22} />{t('remote:connect.open')}
              </Link>
            ) : null}
            <DemoOptions />
            <OtherGamesLink className="justify-self-start text-soft" />
          </div>
        </div>
        <PosterWall />
      </main>
      <PrivacyFooter />

      <Suspense fallback={null}>
        {dialog === 'appearance' ? <AppearanceDialog onClose={() => setDialog(null)} /> : null}
        {dialog === 'promo' ? <PromoDialog onClose={() => setDialog(null)} /> : null}
        {dialog === 'account' ? (
          <AccountDialog
            onClose={() => setDialog(null)}
            onOpenHistoricalCopy={openHistoricalCopy}
            onProfileIdentityChange={setIdentity}
          />
        ) : null}
      </Suspense>
    </div>
  )
}

type ContinueGameProps = { record: SessionRecord; locale?: string }

function ContinueGame({ record, locale }: ContinueGameProps) {
  const { session, metadata: { lastModified: updatedAt } } = record
  const { t } = useTranslation(['play', 'common'])
  const { answered, totalQuestions } = summarizeSessionStart(session)
  const date = new Date(updatedAt)
  const when = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale, { day: 'numeric', month: 'long' })

  return (
    <Link
      to={GAME}
      state={{ start: 'continue' }}
      onClick={(event) => {
        const repository = createSessionRepository('offline')
        const isActive = repository.loadActiveSession()?.session.id === session.id
        if (!isActive && !repository.saveCompleteSession(record)) event.preventDefault()
      }}
      aria-label={t('home.continueTitle', { title: session.title })}
      className="pressable group rounded-3xl bg-accent p-5 text-on-accent"
    >
      <span className="flex items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t('home.continue')}</span>
          <span className="display-font block truncate text-2xl font-bold leading-tight">{session.title}</span>
        </span>
        <Play size={30} className="shrink-0" fill="currentColor" />
      </span>
      <span className="mt-3 flex flex-wrap gap-x-4 text-sm">
        {totalQuestions ? <span>{t('progressLabel', { answered, total: totalQuestions })}</span> : null}
        {when ? <span>{t('home.lastPlayed', { when })}</span> : null}
      </span>
    </Link>
  )
}

const WALL = [10, 20, 30, 50]

/** Um pedaço do quadro: a primeira coisa que se vê é o que se vai jogar. */
function PosterWall() {
  return (
    <div aria-hidden="true" className="hidden grid-cols-4 gap-2.5 lg:grid">
      {FILM_PALETTE.slice(0, 4).map((color, column) => (
        <div key={color} className="grid gap-2.5" style={{ transform: `translateY(${[0, 2.5, -1, 1.5][column]}rem)` }}>
          <span className="h-5 rounded-md" style={{ backgroundColor: color }} />
          {WALL.map((points, row) => (
            <span
              key={points}
              className="display-font flex aspect-[4/5] items-center justify-center rounded-xl text-3xl font-bold"
              style={(column + row) % 3 === 1
                ? { backgroundColor: color, color: readableOn(color) }
                : { backgroundColor: 'var(--color-raised)', color: 'var(--color-text)' }}
            >
              {points}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}
