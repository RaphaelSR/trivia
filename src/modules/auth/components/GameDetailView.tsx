import { ChevronDown, CopyPlus, Loader2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { FinishedGameCopyModal } from '@/components/ui/FinishedGameCopyModal'
import { createFinishedGameCopy, type FinishedGameCopyMode } from '@/modules/game/domain/historical-game-copy'
import type { TriviaSession } from '@/modules/trivia/types'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import {
  buildSessionClaimUrl,
  getGameDetail,
  getNormalizedGameSnapshot,
  type GameDetail,
  type TimelineEntry,
} from '../services/normalized-history.service'
import { listGameParticipantIdentities, type ParticipantIdentity } from '../services/profile-avatar.service'
import { formatGameDate } from '../utils/format-game-date'
import { InviteShare } from './InviteShare'
import { PanelShell } from './PanelShell'
import { ShareChannels } from './ShareChannels'

type GameDetailViewProps = {
  gameId: string
  onBack: () => void
  onClose?: () => void
  onOpenCopy?: (session: TriviaSession) => boolean | Promise<boolean>
}

function getDuration(startedAt: string | null, endedAt: string | null) {
  if (!startedAt || !endedAt) return null
  const seconds = Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000)
  if (!(seconds > 0)) return null
  return { hours: Math.floor(seconds / 3600), minutes: Math.floor((seconds % 3600) / 60), seconds: seconds % 60 }
}

/** Uma partida encerrada, só para consulta. Continuar abre sempre uma cópia. */
export function GameDetailView({ gameId, onBack, onClose, onOpenCopy }: GameDetailViewProps) {
  const { t, i18n } = useTranslation(['auth', 'game'])
  const locale = i18n.resolvedLanguage ?? i18n.language
  const [detail, setDetail] = useState<GameDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [identities, setIdentities] = useState<Record<string, ParticipantIdentity>>({})
  const [copySource, setCopySource] = useState<TriviaSession | null>(null)
  const [copyLoading, setCopyLoading] = useState(false)
  const [copyOpening, setCopyOpening] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)

    Promise.all([getGameDetail(gameId), listGameParticipantIdentities(gameId)])
      .then(([result, identityRows]) => {
        if (!cancelled) {
          setIdentities(Object.fromEntries(identityRows.map((identity) => [identity.participantClientId, identity])))
          if (result === null) {
            setError(true)
          } else {
            setDetail(result)
          }
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [gameId])

  async function handlePrepareCopy() {
    if (!onOpenCopy || copyLoading) return
    setCopyLoading(true)
    setCopyError(null)
    const snapshot = await getNormalizedGameSnapshot(gameId)
    setCopyLoading(false)
    if (!snapshot) {
      setCopyError(t('finishedCopy.loadError', { ns: 'game' }))
      return
    }
    setCopySource(snapshot)
  }

  async function handleOpenCopy(mode: FinishedGameCopyMode) {
    if (!copySource || !onOpenCopy || copyOpening) return
    setCopyOpening(true)
    setCopyError(null)
    const copy = createFinishedGameCopy(copySource, mode, {
      title: t('finishedCopy.copySuffix', { ns: 'game', title: copySource.title }),
    })
    try {
      const opened = await onOpenCopy(copy)
      if (!opened) {
        setCopyError(t('finishedCopy.saveError', { ns: 'game' }))
        setCopyOpening(false)
        return
      }
      setCopySource(null)
    } catch {
      setCopyError(t('finishedCopy.saveError', { ns: 'game' }))
      setCopyOpening(false)
    }
  }

  const duration = detail ? getDuration(detail.started_at, detail.ended_at) : null
  const durationLabel = () => {
    if (!duration) return null
    if (duration.hours) return t('gameDetail.durationHours', duration)
    if (duration.minutes) return t('gameDetail.durationMinutes', duration)
    return t('gameDetail.durationSeconds', duration)
  }
  const canInvitePeople = detail?.participants.some((person) => person.profile_id === null && person.claim_token !== null)

  return (
    <PanelShell
      wide
      title={detail?.title ?? t('gameDetail.fallbackTitle')}
      onBack={onBack}
      onClose={onClose}
      footer={detail && onOpenCopy ? (
        <>
          {copyError && !copySource ? (
            <p role="alert" className="min-w-0 flex-1 self-center text-sm text-bad">{copyError}</p>
          ) : null}
          <Button disabled={copyLoading} onClick={() => void handlePrepareCopy()}>
            {copyLoading ? <Loader2 size={18} className="animate-spin" /> : <CopyPlus size={18} />}
            {copyLoading ? t('gameDetail.preparingCopy') : t('gameDetail.openCopy')}
          </Button>
        </>
      ) : undefined}
    >
      {loading ? <p role="status" className="py-6 text-soft">{t('gameDetail.loadingDetails')}</p> : null}
      {!loading && error ? <p role="alert" className="py-6 text-bad">{t('gameDetail.loadError')}</p> : null}
      {!loading && !error && detail ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <section aria-label={t('gameDetail.information')}>
            {detail.winner_team_name || detail.teams.length ? (
              <p className="text-lg font-bold">
                {detail.winner_team_name ? t('gameDetail.winner', { name: detail.winner_team_name }) : t('gameDetail.tie')}
              </p>
            ) : null}
            <p className="flex flex-wrap gap-x-3 text-sm text-soft">
              <span>{formatGameDate(detail.played_at ?? detail.ended_at, locale)}</span>
              {duration ? <span>{durationLabel()}</span> : null}
              {detail.source === 'import' ? <span>{t('panel.imported')}</span> : null}
            </p>
          </section>

          {detail.teams.length ? (
            <Section title={t('gameDetail.scoreboard')}>
              <ul className="divide-y divide-line">
                {[...detail.teams].sort((a, b) => b.final_score - a.final_score).map((team) => (
                  <li key={team.id} className="flex min-h-12 items-center gap-3">
                    <span className="h-3 w-3 shrink-0 rounded-full bg-line" style={{ backgroundColor: team.color ?? undefined }} />
                    <span className="min-w-0 flex-1 truncate font-medium">{team.name}</span>
                    <span className="display-font text-2xl font-bold tabular-nums">{team.final_score}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {detail.ranking.length ? (
            <Section title={t('gameDetail.ranking')}>
              <ul className="divide-y divide-line">
                {detail.ranking.map((person) => (
                  <li key={person.participant_id} className="flex min-h-14 items-center gap-3 py-1.5">
                    <ParticipantAvatar
                      name={person.display_name}
                      src={person.participant_client_id ? identities[person.participant_client_id]?.avatarUrl : null}
                      size={32}
                    />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate font-medium">{person.display_name}</p>
                      <p className="flex flex-wrap gap-x-3 text-sm text-soft">
                        {person.team_name ? <span>{person.team_name}</span> : null}
                        {person.mimica_points ? (
                          <span>
                            {t('gameDetail.pointsSplit', { trivia: person.trivia_points, mimica: person.mimica_points })}
                          </span>
                        ) : null}
                        {person.profile_id ? <span className="text-good">{t('gameDetail.linked')}</span> : null}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums">
                      {t('gameDetail.pointsShort', { points: person.total_points })}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {detail.isOwner && detail.joinToken ? (
            <Section title={t('gameDetail.inviteTitle')}>
              <p className="mb-3 text-soft">{t('gameDetail.inviteDescription')}</p>
              <ShareChannels url={buildSessionClaimUrl(detail.joinToken)} label={t('gameDetail.sessionShareLabel')} />
            </Section>
          ) : null}

          <div className="divide-y divide-line border-t border-line">
            {canInvitePeople ? (
              <Disclosure title={t('gameDetail.participantInviteTitle')}>
                <ul className="grid gap-5">
                  {detail.participants.map((person) => <li key={person.id}><InviteShare participant={person} /></li>)}
                </ul>
              </Disclosure>
            ) : null}
            {detail.questions.length ? (
              <Disclosure title={t('gameDetail.questions')}>
                <QuestionsByFilm detail={detail} />
              </Disclosure>
            ) : null}
            {detail.timeline.length ? (
              <Disclosure title={t('gameDetail.timeline')}>
                <ul className="divide-y divide-line">
                  {detail.timeline.map((entry) => <TimelineRow key={entry.event_id} entry={entry} locale={locale} />)}
                </ul>
              </Disclosure>
            ) : null}
          </div>
        </div>
      ) : null}

      {copySource ? (
        <FinishedGameCopyModal
          isOpen
          sourceTitle={copySource.title}
          busy={copyOpening}
          error={copyError}
          onClose={() => {
            if (copyOpening) return
            setCopySource(null)
            setCopyError(null)
          }}
          onChoose={(mode) => void handleOpenCopy(mode)}
        />
      ) : null}
    </PanelShell>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1 text-lg font-bold">{title}</h3>
      {children}
    </section>
  )
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold">
        {title}
        <ChevronDown size={18} className="shrink-0 text-soft transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}

function QuestionsByFilm({ detail }: { detail: GameDetail }) {
  const { t } = useTranslation('auth')
  const films = [...detail.films]
    .sort((a, b) => a.order - b.order)
    .map((film) => ({ ...film, questions: detail.questions.filter((question) => question.film_id === film.id) }))
    .filter((film) => film.questions.length)

  return (
    <div className="grid gap-4">
      {films.map((film) => (
        <section key={film.id}>
          <h4 className="font-bold">{film.name}</h4>
          <ul className="divide-y divide-line">
            {film.questions.map((question) => {
              const scorer = detail.timeline.find((entry) => entry.question_id === question.id && !entry.voided)?.actor_name
              return (
                <li key={question.id} className="flex gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p>{question.question ?? '—'}</p>
                    {question.answer ? <p className="text-sm text-soft">{question.answer}</p> : null}
                    {scorer ? <p className="text-sm text-good">{t('gameDetail.answeredBy', { name: scorer })}</p> : null}
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-soft">
                    {t('gameDetail.pointsShort', { points: question.points })}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

function TimelineRow({ entry, locale }: { entry: TimelineEntry; locale: string }) {
  const { t } = useTranslation('auth')
  return (
    <li className={`flex gap-3 py-2 ${entry.voided ? 'text-soft' : ''}`}>
      <span className="shrink-0 text-sm tabular-nums text-soft">
        {new Date(entry.occurred_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="font-medium">{entry.actor_name ?? entry.team_name ?? '—'}</span>
        <span className="block text-sm text-soft">
          {entry.question_text ?? (entry.type === 'mimica' ? t('gameDetail.mimica') : null)}
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold">
        {entry.voided ? t('gameDetail.voided') : `${entry.points < 0 ? '' : '+'}${t('gameDetail.pointsShort', { points: entry.points })}`}
      </span>
    </li>
  )
}
