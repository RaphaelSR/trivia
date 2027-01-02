import { ChevronDown, ExternalLink } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ImportedFilm } from '@/modules/control/hooks/useQuestionLibrary'
import { parseQuestionText } from '@/modules/control/utils/questionText'
import { factSearchUrl } from '@/modules/control/utils/questionPrompt'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { Modal } from './Modal'
import { QuestionPrompt } from './QuestionPrompt'

type QuestionImportModalProps = {
  isOpen: boolean
  /** Filmes que já estão no quadro, para o pedido de ideias começar preenchido. */
  boardFilms?: string[]
  onClose: () => void
  onImport: (films: ImportedFilm[]) => void
}

/** Colar perguntas prontas. O que foi entendido aparece enquanto se cola. */
export function QuestionImportModal({ isOpen, boardFilms = [], onClose, onImport }: QuestionImportModalProps) {
  const { t } = useTranslation(['play', 'common'])
  const [text, setText] = useState('')
  const { films, unanswered } = useMemo(() => parseQuestionText(text), [text])
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const keyOf = (film: string, question: string) => `${film}\n${question}`
  const chosen = films
    .map(({ film, questions }) => ({ film, questions: questions.filter(({ question }) => !skipped.has(keyOf(film, question))) }))
    .filter(({ questions }) => questions.length > 0)
  const toggle = (key: string) => setSkipped((current) => {
    const next = new Set(current)
    if (!next.delete(key)) next.add(key)
    return next
  })

  const add = () => {
    onImport(chosen.map(({ film, questions }) => ({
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
      footer={<Button disabled={!chosen.length} onClick={add}>{t('paste.add')}</Button>}
    >
      <QuestionPrompt films={boardFilms} />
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
          <>
            <p className="mb-1 text-sm text-soft">{t('paste.review')}</p>
            {films.map(({ film, questions }) => (
              <details key={film} className="group border-b border-line last:border-0">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
                  <span className="min-w-0 flex-1 truncate font-semibold">{film}</span>
                  <span className="shrink-0 text-soft">{t('common:entities.question', { count: chosen.find((item) => item.film === film)?.questions.length ?? 0 })}</span>
                  <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <ul className="grid gap-1 pb-3">
                  {questions.map(({ question, answer, points }, index) => {
                    const key = keyOf(film, question)
                    return (
                      <li key={`${key}-${index}`} className="flex items-start gap-3 py-1.5">
                        <input type="checkbox" checked={!skipped.has(key)} aria-label={t('paste.use', { question })} onChange={() => toggle(key)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-accent-ink)]" />
                        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <p>{question}</p>
                          <p className="text-soft">{answer}</p>
                        </div>
                        <span className="shrink-0 tabular-nums text-soft">{points}</span>
                        <a href={factSearchUrl(film, answer)} target="_blank" rel="noopener noreferrer" aria-label={t('paste.check')} title={t('paste.check')} className="pressable -my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-soft hover:bg-raised"><ExternalLink size={18} /></a>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </>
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
