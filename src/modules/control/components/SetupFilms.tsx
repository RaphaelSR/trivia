import { ChevronDown, ClipboardPaste, FileUp, Lock, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { QuestionRow, type TileUpdates } from '@/components/ui/QuestionRow'
import type { TriviaColumn } from '@/modules/trivia/types'
import { filmColor } from '@/shared/theme/interface-tokens'
import { useTranslation } from '@/shared/i18n'
import type { ImportedFilm } from '../hooks/useQuestionLibrary'
import { importFilmsWithQuestions } from '../utils/filmExportUtils'

export type SetupFilmActions = {
  board: TriviaColumn[]
  /** Com PIN, as perguntas só abrem depois de digitar o número. */
  locked: boolean
  onUnlock: () => void
  onAddFilm: (name: string) => void
  onRenameFilm: (columnId: string, film: string) => void
  onRemoveFilm: (columnId: string, film: string) => void
  onAddQuestion: (columnId: string) => void
  onUpdateQuestion: (tileId: string, updates: TileUpdates) => void
  onRemoveQuestion: (columnId: string, tileId: string) => void
  onImport: (films: ImportedFilm[]) => void
  onPaste: () => void
}

const MAX_FILM = 80

const countQuestions = (films: Array<{ questions: unknown[] }>) =>
  films.reduce((sum, { questions }) => sum + questions.length, 0)

const sameFilm = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Primeiro os filmes; as perguntas de cada um entram aqui ou durante a partida. */
export function SetupFilms(actions: SetupFilmActions) {
  const { board, locked, onUnlock, onAddFilm, onImport, onPaste } = actions
  const { t } = useTranslation(['play', 'common'])
  const [name, setName] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFilm = () => {
    const film = name.trim()
    if (!film) return
    if (board.some((column) => sameFilm(column.film, film))) toast.info(t('setup.filmExists', { film }))
    else onAddFilm(film)
    setName('')
  }

  const openFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const films = importFilmsWithQuestions(data, board).films.filter(({ questions }) => questions.length > 0)
      if (!films.length) throw new Error('empty')
      onImport(films.map(({ name: film, questions }) => ({
        column: { film },
        tiles: questions.map((question) => ({ ...question, film, state: 'available' as const })),
      })))
      const skipped = countQuestions(data.films) - countQuestions(films)
      if (skipped > 0) toast.warning(t('setup.fileSkipped', { count: skipped }))
    } catch {
      toast.error(t('setup.fileError'))
    }
  }

  return (
    <section aria-label={t('setup.films')}>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          addFilm()
        }}
      >
        <input
          value={name}
          maxLength={MAX_FILM}
          enterKeyHint="enter"
          placeholder={t('setup.filmPlaceholder')}
          aria-label={t('setup.filmName')}
          onChange={(event) => setName(event.target.value)}
          className="field min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary" disabled={!name.trim()}><Plus size={18} />{t('setup.addFilm')}</Button>
      </form>

      {board.length ? (
        <ul className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-2">
          {board.map((column, index) => (
            <SetupFilm
              key={column.id}
              column={column}
              color={filmColor(column.theme?.primary, index)}
              open={openId === column.id && !locked}
              onToggle={(open) => setOpenId(open ? column.id : null)}
              actions={actions}
            />
          ))}
        </ul>
      ) : null}

      <h3 className="mb-2 font-semibold text-soft">{t('setup.bring')}</h3>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onPaste}><ClipboardPaste size={18} />{t('setup.paste')}</Button>
        <Button variant="outline" onClick={() => { if (locked) onUnlock(); else fileRef.current?.click() }}><FileUp size={18} />{t('setup.file')}</Button>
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

type SetupFilmProps = {
  column: TriviaColumn
  color: string
  open: boolean
  onToggle: (open: boolean) => void
  actions: SetupFilmActions
}

function SetupFilm({ column, color, open, onToggle, actions }: SetupFilmProps) {
  const { t } = useTranslation(['play', 'common'])
  const { locked, onUnlock, onRenameFilm, onRemoveFilm, onAddQuestion, onUpdateQuestion, onRemoveQuestion } = actions
  const listRef = useRef<HTMLUListElement>(null)
  const adding = useRef(false)
  const { id, film, tiles } = column

  const addQuestion = () => {
    adding.current = true
    onAddQuestion(id)
  }

  // A pergunta nova já abre com o texto selecionado para escrever por cima.
  useEffect(() => {
    if (!adding.current || !open) return
    adding.current = false
    const field = listRef.current?.querySelector<HTMLTextAreaElement>('li:last-child [data-field="question"]')
    field?.focus()
    field?.select()
  }, [open, tiles.length])

  const toggle = () => {
    if (locked) {
      onUnlock()
      return
    }
    if (!tiles.length) addQuestion()
    onToggle(!tiles.length || !open)
  }

  return (
    <li className="rounded-2xl bg-panel">
      <div className="flex flex-wrap items-center gap-x-1 py-1 pl-4 pr-1">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <input
          value={film}
          maxLength={MAX_FILM}
          aria-label={t('setup.renameFilm', { film })}
          onChange={(event) => onRenameFilm(id, event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 font-semibold hover:bg-raised focus:bg-raised"
        />
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 shrink-0"
          aria-expanded={open}
          aria-label={t(tiles.length ? 'setup.openQuestions' : 'setup.addQuestionsTo', { film })}
          onClick={toggle}
        >
          {locked ? <Lock size={16} /> : tiles.length ? null : <Plus size={16} />}
          {tiles.length ? t('common:entities.question', { count: tiles.length }) : t('setup.questions')}
          {tiles.length && !locked ? <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} /> : null}
        </Button>
        <Button variant="ghost" size="icon" aria-label={t('setup.removeFilm', { film })} onClick={() => { if (locked && tiles.length) onUnlock(); else onRemoveFilm(id, film) }}>
          <X size={18} />
        </Button>
      </div>
      {open ? (
        <div className="border-t border-line px-4 pb-3">
          <ul ref={listRef} className="divide-y divide-line">
            {tiles.map((tile) => (
              <QuestionRow
                key={tile.id}
                tile={tile}
                onUpdate={(updates) => onUpdateQuestion(tile.id, updates)}
                onRemove={() => onRemoveQuestion(id, tile.id)}
              />
            ))}
          </ul>
          <Button variant="outline" className="mt-1 w-full" onClick={addQuestion}><Plus size={18} />{t('setup.addQuestion')}</Button>
        </div>
      ) : null}
    </li>
  )
}
