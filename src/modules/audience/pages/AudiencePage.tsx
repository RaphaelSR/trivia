import { CircleHelp, Loader2, Mountain, ThumbsUp, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { applyTheme } from '@/app/providers/themeTokens'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { RATING_VALUES } from '@/modules/game/domain/question-ratings'
import { RemoteFrame } from '@/modules/remote/components/RemoteFrame'
import { isRemoteAvailable } from '@/modules/remote/infrastructure/remote-link'
import { roomFromHash } from '@/modules/remote/infrastructure/remote-room'
import type { RatingValue } from '@/modules/trivia/types'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { useTranslation } from '@/shared/i18n'
import { storageService } from '@/shared/services/storage.service'
import { readableOn } from '@/shared/theme/color'
import type { AudienceState } from '../domain/audience-protocol'
import { useAudiencePhone } from '../hooks/useAudiencePhone'

/** Quem não está na lista avalia sem dizer o nome. */
type Identity = { participantId: string | null }
type Saved = { room: string; participantId: string | null }

const loadIdentity = (room: string): Identity | null => {
  const saved = storageService.getJson<Partial<Saved> | null>(STORAGE_KEYS.audienceIdentity, null)
  return saved?.room === room ? { participantId: typeof saved.participantId === 'string' ? saved.participantId : null } : null
}

/** O celular de quem está na turma, aberto pelo QR que fica na TV. */
export function AudiencePage() {
  const { t } = useTranslation('audience')
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const scanned = roomFromHash(hash)
  const room = scanned ?? roomFromHash(String((state as { room?: unknown } | null)?.room ?? ''))
  useEffect(() => { if (scanned) navigate('/turma', { replace: true, state: { room: scanned } }) }, [navigate, scanned])
  useEffect(() => { document.title = t('title') }, [t])
  if (!isRemoteAvailable() || !room) return <RemoteFrame><Notice title={t('status.invalid')} hint={t('status.invalidHint')} /></RemoteFrame>
  return <Audience key={room} room={room} />
}

function Audience({ room }: { room: string }) {
  const { t } = useTranslation(['audience', 'play'])
  const { state, status, rating, rate } = useAudiencePhone(room)
  const [identity, setIdentity] = useState(() => loadIdentity(room))

  const theme = state?.theme
  const { theme: ownTheme } = useThemeMode()
  useEffect(() => {
    if (!theme) return
    applyTheme(theme)
    return () => applyTheme(ownTheme)
  }, [ownTheme, theme])

  if (status === 'ended') return <RemoteFrame><Notice title={t('status.ended')} hint={t('status.endedHint')} /></RemoteFrame>
  if (!state) {
    return (
      <RemoteFrame>
        <Notice title={t('status.connecting')} hint={t('status.connectingHint')}>
          <Loader2 size={32} className="animate-spin text-accent-ink" aria-hidden="true" />
        </Notice>
      </RemoteFrame>
    )
  }

  // Alguém tirado do elenco no meio do jogo escolhe de novo.
  const person = state.participants.find(({ id }) => id === identity?.participantId)
  if (!identity || (identity.participantId && !person)) {
    return (
      <RemoteFrame>
        <ChooseName state={state} onChoose={(participantId) => {
          storageService.setJson(STORAGE_KEYS.audienceIdentity, { room, participantId })
          setIdentity({ participantId })
        }} />
      </RemoteFrame>
    )
  }

  const { question } = state
  const own = Boolean(person?.teamId && person.teamId === question?.answeringTeamId)
  const active = state.participants.find(({ id }) => id === state.activeParticipantId)
  const team = state.teams.find(({ id }) => id === person?.teamId)
  const mine = rating && rating.tileId === question?.tileId ? rating : null

  return (
    <RemoteFrame>
      <h1 className="sr-only">{t('title')}</h1>
      {status === 'lost' ? <p role="alert" className="shrink-0 bg-ink px-4 py-2 text-center text-sm font-semibold text-ground">{t('status.lost')}</p> : null}
      <header className="flex shrink-0 items-center gap-2 px-4 py-2">
        <p className="min-w-0 flex-1 truncate text-soft">{active ? t('turn', { name: active.name }) : null}</p>
        <Button variant="ghost" size="sm" className="min-h-11 max-w-[55%]" aria-label={t('changeName')} onClick={() => setIdentity(null)}>
          {team ? <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} /> : <UserRound size={16} />}
          <span className="truncate">{person?.name ?? t('guest')}</span>
        </Button>
      </header>
      {question ? (
        <>
          <div className="flex shrink-0 items-center gap-3 px-4 py-2.5" style={{ backgroundColor: question.color, color: readableOn(question.color) }}>
            <p className="display-font min-w-0 flex-1 truncate text-lg font-bold">{question.film}</p>
            <p className="display-font text-lg font-bold tabular-nums">{t('points', { count: question.points })}</p>
          </div>
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5">
            {question.open ? null : <p className="text-sm font-semibold text-soft">{t('last')}</p>}
            <p data-testid="audience-question" className="display-font my-auto whitespace-pre-line text-balance py-2 text-2xl font-bold leading-snug">{question.text || t('play:question.noQuestion')}</p>
          </main>
          <div className="shrink-0 border-t border-line bg-panel px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {own ? <p className="text-balance py-4 text-center text-lg">{t('ownTeam')}</p> : (
              <RatingButtons value={mine?.value ?? null} status={mine?.status ?? null} onRate={(value) => rate(question.tileId, value, identity.participantId)} />
            )}
          </div>
        </>
      ) : <Notice title={t('waiting')} hint={t('waitingHint')} />}
    </RemoteFrame>
  )
}

const ICONS: Record<RatingValue, LucideIcon> = { good: ThumbsUp, hard: Mountain, unclear: CircleHelp }

function RatingButtons({ value, status, onRate }: { value: RatingValue | null; status: 'sending' | 'saved' | 'failed' | null; onRate: (value: RatingValue) => void }) {
  const { t } = useTranslation('audience')
  return (
    <>
      <div role="group" aria-label={t('rate.title')} className="grid grid-cols-3 gap-2">
        {RATING_VALUES.map((option) => {
          const Icon = ICONS[option]
          const chosen = option === value
          return (
            <button
              key={option}
              type="button"
              aria-pressed={chosen}
              onClick={() => onRate(option)}
              className={`pressable flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl px-2 text-center font-bold leading-tight ${chosen ? 'bg-accent text-on-accent' : 'bg-raised hover:bg-line'}`}
            >
              <Icon size={26} aria-hidden="true" />{t(`rate.${option}`)}
            </button>
          )
        })}
      </div>
      <p role="status" className={`min-h-6 pt-2 text-center text-sm ${status === 'failed' ? 'text-bad' : 'text-soft'}`}>
        {t(status ? `rate.${status}` : 'rate.hint')}
      </p>
    </>
  )
}

function ChooseName({ state, onChoose }: { state: AudienceState; onChoose: (participantId: string | null) => void }) {
  const { t } = useTranslation('audience')
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
      <h1 className="text-3xl font-bold">{t('who')}</h1>
      <p className="mt-1 text-soft">{t('whoHint')}</p>
      {state.teams.map((team) => (
        <section key={team.id} className="mt-5">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} /><span className="truncate">{team.name}</span></h2>
          <div className="flex flex-wrap gap-2">
            {state.participants.filter(({ teamId }) => teamId === team.id).map(({ id, name }) => (
              <Button key={id} variant="secondary" className="max-w-full" onClick={() => onChoose(id)}><span className="truncate">{name}</span></Button>
            ))}
          </div>
        </section>
      ))}
      <Button variant="outline" className="mt-6 w-full" onClick={() => onChoose(null)}>{t('notPlaying')}</Button>
    </main>
  )
}

function Notice({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  const { t } = useTranslation('audience')
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-8 pb-[env(safe-area-inset-bottom)] text-center">
      {children}
      <h1 className="text-balance text-2xl font-bold">{title}</h1>
      <p className="max-w-prose text-balance text-soft">{hint}</p>
      <Link to="/" className={buttonClasses('ghost')}>{t('home')}</Link>
    </main>
  )
}
