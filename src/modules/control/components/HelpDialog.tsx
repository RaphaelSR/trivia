import { ChevronDown } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'

const TOPICS = ['play', 'score', 'mimica', 'order', 'questions', 'save', 'undo'] as const

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('play')
  return (
    <Modal isOpen title={t('help.title')} onClose={onClose}>
      <div className="divide-y divide-line">
        {TOPICS.map((topic) => (
          <details key={topic} className="group" open={topic === 'play'}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 font-semibold">
              {t(`help.${topic}.title`)}
              <ChevronDown size={18} className="shrink-0 text-soft transition-transform group-open:rotate-180" />
            </summary>
            <p className="whitespace-pre-line pb-4 text-soft">{t(`help.${topic}.text`)}</p>
          </details>
        ))}
      </div>
    </Modal>
  )
}
