import { ChevronDown, ChevronRight, Loader2, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { GameVersionOption } from '@/components/ui/GameVersionOption'
import { Modal } from '@/components/ui/Modal'
import { useGameSummary } from '@/components/ui/useGameSummary'
import type { SessionStartCandidate, SessionStartupStatus } from '@/modules/game/application/useSessionStartup'
import { compareSessionVersions, type SessionVersionRelation } from '@/modules/game/domain/session-start'
import { useTranslation } from '@/shared/i18n'

type SessionStartModalProps = {
  status: SessionStartupStatus
  candidates: SessionStartCandidate[]
  activeDevice: SessionStartCandidate | null
  activeCloud: SessionStartCandidate | null
  cloudUnavailable: boolean
  busy?: boolean
  onRetry: () => void
  onChoose: (candidate: SessionStartCandidate) => void
  onNew: () => void
}

const RELATION_TEXT = {
  'different-sessions': 'sessionStart.differentSessions',
  conflict: 'sessionStart.diverged',
  'local-ahead': 'sessionStart.localAhead',
  'cloud-ahead': 'sessionStart.cloudAhead',
  same: 'sessionStart.same',
} as const satisfies Record<SessionVersionRelation, string>

const RECOMMENDED: Partial<Record<SessionVersionRelation, SessionStartCandidate['source']>> = {
  'local-ahead': 'device',
  'cloud-ahead': 'cloud',
  same: 'device',
}

const titleOf = ({ record }: SessionStartCandidate) => record.session.title || record.metadata.name

/** Só aparece quando não dá para saber sozinho qual partida abrir. */
export function SessionStartModal({
  status,
  candidates,
  activeDevice,
  activeCloud,
  cloudUnavailable,
  busy = false,
  onRetry,
  onChoose,
  onNew,
}: SessionStartModalProps) {
  const { t } = useTranslation('control')
  const { progress, stamp } = useGameSummary()
  const checking = status === 'checking'
  const relation = activeDevice && activeCloud
    ? compareSessionVersions(
        activeDevice.record.session,
        activeCloud.record.session,
        activeDevice.record.metadata.lastModified,
        activeCloud.record.metadata.lastModified,
      )
    : null
  const active = [activeDevice, activeCloud].filter((candidate) => candidate !== null)
  const others = candidates.filter(({ key }) => !active.some((candidate) => candidate.key === key))
  const sameGame = relation !== null && relation !== 'different-sessions'

  return (
    <Modal
      isOpen={status !== 'resolved'}
      onClose={() => undefined}
      dismissible={false}
      size={active.length > 1 && !checking ? 'lg' : 'md'}
      title={checking ? t('sessionStart.checking') : t('sessionStart.title')}
      description={checking || !relation ? undefined : `${t(RELATION_TEXT[relation])} ${t('sessionStart.safe')}`}
      footer={checking ? undefined : (
        <Button variant="outline" onClick={onNew} disabled={busy}>
          <Plus size={18} />{t('sessionStart.new')}
        </Button>
      )}
    >
      {checking ? (
        <Loader2 size={28} aria-hidden className="mx-auto my-6 animate-spin text-accent-ink" />
      ) : (
        <div className="grid gap-4">
          {cloudUnavailable ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-warn/15 p-4 sm:flex-row sm:items-center">
              <p className="flex-1">{t('sessionStart.cloudUnavailable')}</p>
              <Button variant="outline" onClick={onRetry} disabled={busy}>
                <RefreshCw size={18} />{t('sessionStart.retry')}
              </Button>
            </div>
          ) : null}

          {active.length ? (
            <div className={`grid gap-3 ${active.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {active.map((candidate) => (
                <GameVersionOption
                  key={candidate.key}
                  source={candidate.source}
                  session={candidate.record.session}
                  updatedAt={candidate.record.metadata.lastModified}
                  title={sameGame ? undefined : titleOf(candidate)}
                  recommended={relation !== null && RECOMMENDED[relation] === candidate.source}
                  only={active.length === 1}
                  busy={busy}
                  onChoose={() => onChoose(candidate)}
                />
              ))}
            </div>
          ) : null}

          {others.length ? (
            <details className="group" open={active.length === 0}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                {t('sessionStart.otherSessions', { count: others.length })}
                <ChevronDown size={18} className="shrink-0 text-soft transition-transform group-open:rotate-180" />
              </summary>
              <ul className="divide-y divide-line">
                {others.map((candidate) => (
                  <li key={candidate.key} className="py-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onChoose(candidate)}
                      className="pressable flex min-h-14 w-full items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-raised disabled:opacity-45"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{titleOf(candidate)}</span>
                        <span className="block text-sm text-soft">
                          {[
                            candidate.source === 'cloud' ? t('sessionStart.cloud') : t('sessionStart.device'),
                            progress(candidate.record.session),
                            stamp(candidate.record.metadata.lastModified),
                          ].join(' · ')}
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-soft" />
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}
    </Modal>
  )
}
