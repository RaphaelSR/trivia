import { Play, RotateCcw } from 'lucide-react'
import type { FinishedGameCopyMode } from '@/modules/game/domain/historical-game-copy'
import { useTranslation } from '@/shared/i18n'
import { Modal } from './Modal'

type FinishedGameCopyModalProps = {
  isOpen: boolean
  sourceTitle: string
  busy?: boolean
  error?: string | null
  onClose: () => void
  onChoose: (mode: FinishedGameCopyMode) => void
}

const CHOICES = [
  { mode: 'continue', icon: Play },
  { mode: 'restart', icon: RotateCcw },
] as const

export function FinishedGameCopyModal({ isOpen, sourceTitle, busy = false, error, onClose, onChoose }: FinishedGameCopyModalProps) {
  const { t } = useTranslation('game')

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      dismissible={!busy}
      title={t('finishedCopy.title')}
      description={t('finishedCopy.description', { title: sourceTitle })}
      size="sm"
    >
      <div className="grid gap-2" aria-busy={busy}>
        {CHOICES.map(({ mode, icon: Icon }) => (
          <button
            key={mode}
            type="button"
            disabled={busy}
            onClick={() => onChoose(mode)}
            className="pressable flex min-h-16 items-center gap-3 rounded-xl bg-raised px-4 py-3 text-left hover:bg-accent/15 disabled:opacity-45"
          >
            <Icon size={20} className="shrink-0 text-accent-ink" />
            <span>
              <span className="block font-semibold">{t(`finishedCopy.${mode}.title`)}</span>
              <span className="block text-sm text-soft">{t(`finishedCopy.${mode}.description`)}</span>
            </span>
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="mt-3 text-bad">{error}</p> : null}
    </Modal>
  )
}
