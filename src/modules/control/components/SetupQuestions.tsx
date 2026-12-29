import { Check, ClipboardPaste, FileUp, PencilLine, Plus, X } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import type { TriviaColumn } from '@/modules/trivia/types'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'
import type { ImportedFilm } from '../hooks/useQuestionLibrary'
import { importFilmsWithQuestions } from '../utils/filmExportUtils'
import { readyFilms } from '../utils/ready-films'

type SetupQuestionsProps = {
  board: TriviaColumn[]
  onImport: (films: ImportedFilm[], options?: { silent?: boolean }) => void
  onRemoveFilm: (columnId: string, film: string) => void
  onPaste: () => void
  onEdit: () => void
}

const countQuestions = (films: Array<{ questions: unknown[] }>) =>
  films.reduce((sum, { questions }) => sum + questions.length, 0)

const sameFilm = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function SetupQuestions({ board, onImport, onRemoveFilm, onPaste, onEdit }: SetupQuestionsProps) {
  const { t } = useTranslation(['play', 'common'])
  const fileRef = useRef<HTMLInputElement>(null)

  const openFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const films = importFilmsWithQuestions(data, board).films.filter(({ questions }) => questions.length > 0)
      if (!films.length) throw new Error('empty')
      onImport(films.map(({ name, questions }) => ({
        column: { film: name },
        tiles: questions.map((question) => ({ ...question, film: name, state: 'available' as const })),
      })))
      const skipped = countQuestions(data.films) - countQuestions(films)
      if (skipped > 0) toast.warning(t('setup.fileSkipped', { count: skipped }))
    } catch {
      toast.error(t('setup.fileError'))
    }
  }

  return (
    <section aria-label={t('setup.questions')}>
      <h2 className="mb-3 text-2xl font-bold">{t('setup.questions')}</h2>

      {board.length ? (
        <ul className="mb-4 grid gap-1.5">
          {board.map((column, index) => (
            <li key={column.id} className="flex items-center gap-3 rounded-2xl bg-panel py-1 pl-4 pr-1">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: filmColor(column.theme?.primary, index) }} />
              <span className="min-w-0 flex-1 truncate font-semibold">{column.film}</span>
              <span className="shrink-0 text-sm text-soft">{t('common:entities.question', { count: column.tiles.length })}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('setup.removeFilm', { film: column.film })}
                onClick={() => onRemoveFilm(column.id, column.film)}
              >
                <X size={18} />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <h3 className="mb-2 font-semibold text-soft">{t('setup.ready')}</h3>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {readyFilms.map((film) => {
          const added = board.some((column) => sameFilm(column.film, film.column.film))
          return (
            <button
              key={film.column.film}
              type="button"
              disabled={added}
              aria-label={t('setup.addReady', { film: film.column.film })}
              onClick={() => onImport([film], { silent: true })}
              className={`pressable flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-medium ${added ? 'bg-accent/15 text-accent-ink' : 'bg-panel hover:bg-raised'}`}
            >
              {added ? <Check size={16} /> : <Plus size={16} />}
              {film.column.film}
            </button>
          )
        })}
      </div>

      <h3 className="mb-2 font-semibold text-soft">{t('setup.own')}</h3>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onPaste}><ClipboardPaste size={18} />{t('setup.paste')}</Button>
        <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp size={18} />{t('setup.file')}</Button>
        <Button variant="outline" onClick={onEdit}>
          <PencilLine size={18} />{board.length ? t('setup.edit') : t('setup.write')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="questions-file"
          onChange={(event) => {
            void openFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </div>
    </section>
  )
}
