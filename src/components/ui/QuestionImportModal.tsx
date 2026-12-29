import { useMemo, useState } from 'react'
import type { ImportedFilm } from '@/modules/control/hooks/useQuestionLibrary'
import { parseQuestionText } from '@/modules/control/utils/questionText'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { Modal } from './Modal'

type QuestionImportModalProps = {
  isOpen: boolean
  onClose: () => void
  onImport: (films: ImportedFilm[]) => void
}

/** Colar perguntas prontas. O que foi entendido aparece enquanto se cola. */
export function QuestionImportModal({ isOpen, onClose, onImport }: QuestionImportModalProps) {
  const { t } = useTranslation(['play', 'common'])
  const [text, setText] = useState('')
  const { films, unanswered } = useMemo(() => parseQuestionText(text), [text])

  const add = () => {
    onImport(films.map(({ film, questions }) => ({
      column: { film },
      tiles: questions.map((question) => ({ ...question, film, state: 'available' as const })),
    })))
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('paste.title')}
      size="lg"
      footer={<Button disabled={!films.length} onClick={add}>{t('paste.add')}</Button>}
    >
      <textarea
        autoFocus
        value={text}
        aria-label={t('paste.title')}
        placeholder={t('paste.example')}
        onChange={(event) => setText(event.target.value)}
        className="field h-[38dvh] min-h-40 resize-none leading-relaxed"
      />
      <div aria-live="polite" className="mt-3">
        {films.length ? (
          <ul className="grid gap-1">
            {films.map(({ film, questions }) => (
              <li key={film} className="flex justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{film}</span>
                <span className="shrink-0 text-soft">{t('common:entities.question', { count: questions.length })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">{text.trim() ? t('paste.nothing') : t('paste.hint')}</p>
        )}
        {unanswered.length ? (
          <p className="mt-2 text-sm text-warn">
            {t('paste.unanswered', { count: unanswered.length, list: unanswered.map(({ question }) => question).join(' ') })}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
