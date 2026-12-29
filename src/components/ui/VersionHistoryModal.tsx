import { Loader2 } from 'lucide-react'
import type { SessionCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import type { SessionSnapshot } from '@/modules/game/infrastructure/session-snapshot.service'
import type { TriviaSession } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { Modal } from './Modal'
import { useGameSummary } from './useGameSummary'

type VersionHistoryModalProps = {
  isOpen: boolean
  onClose: () => void
  snapshots: SessionSnapshot[]
  loading: boolean
  onRestore: (snapshot: SessionSnapshot) => void
  /** Pontos de retorno deste aparelho, do mais recente ao mais antigo. */
  checkpoints: SessionCheckpoint[]
  onRestoreCheckpoint: (checkpoint: SessionCheckpoint) => void
  /** Conta conectada e salvando. */
  cloudAvailable: boolean
}

export function VersionHistoryModal({
  isOpen,
  onClose,
  snapshots,
  loading,
  onRestore,
  checkpoints,
  onRestoreCheckpoint,
  cloudAvailable,
}: VersionHistoryModalProps) {
  const { t } = useTranslation('game')
  const { stamp } = useGameSummary()

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('versions.title')} description={t('versions.description')}>
      <section>
        <h3 className="text-lg font-bold">{t('versions.device')}</h3>
        {checkpoints.length ? (
          <ul className="divide-y divide-line">
            {checkpoints.map((checkpoint) => (
              <Version
                key={checkpoint.id}
                name={checkpoint.label}
                when={stamp(checkpoint.createdAt)}
                session={checkpoint.session}
                onRestore={() => onRestoreCheckpoint(checkpoint)}
              />
            ))}
          </ul>
        ) : (
          <p className="py-2 text-soft">{t('versions.noCheckpoints')}</p>
        )}
      </section>

      <section className="mt-6">
        <h3 className="text-lg font-bold">{t('versions.account')}</h3>
        {loading ? (
          <p role="status" className="flex items-center gap-2 py-2 text-soft">
            <Loader2 size={18} className="animate-spin" />
            {t('versions.loading')}
          </p>
        ) : snapshots.length ? (
          <ul className="divide-y divide-line">
            {snapshots.map((snapshot) => (
              <Version
                key={snapshot.id}
                name={stamp(snapshot.createdAt)}
                session={snapshot.session}
                onRestore={() => onRestore(snapshot)}
              />
            ))}
          </ul>
        ) : (
          <p className="py-2 text-soft">{cloudAvailable ? t('versions.cloudReady') : t('versions.cloudSignIn')}</p>
        )}
      </section>
    </Modal>
  )
}

type VersionProps = {
  name: string
  when?: string
  session: TriviaSession
  onRestore: () => void
}

function Version({ name, when, session, onRestore }: VersionProps) {
  const { t } = useTranslation('game')
  const { progress, scores } = useGameSummary()

  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{name}</p>
        <p className="text-sm text-soft">{[when, progress(session)].filter(Boolean).join(' · ')}</p>
        <p className="truncate text-sm text-soft">{scores(session)}</p>
      </div>
      <Button variant="outline" aria-label={t('versions.restoreLabel', { name })} onClick={onRestore}>
        {t('versions.restore')}
      </Button>
    </li>
  )
}
