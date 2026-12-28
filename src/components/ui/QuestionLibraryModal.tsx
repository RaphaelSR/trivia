import { ArrowLeft, ClipboardPaste, Download, FileUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type Ref } from 'react'
import { toast } from 'sonner'
import {
  convertImportToColumns,
  downloadJsonFile,
  exportFilmsWithQuestions,
  importFilmsWithQuestions,
  type FilmImportResult,
} from '@/modules/control/utils/filmExportUtils'
import type { TriviaColumn, TriviaQuestionTile } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'
import { Modal } from './Modal'

type TileUpdates = Partial<Pick<TriviaQuestionTile, 'question' | 'answer' | 'points'>>

type QuestionLibraryModalProps = {
  isOpen: boolean
  onClose: () => void
  board: TriviaColumn[]
  onUpdateColumnTitle: (columnId: string, film: string) => void
  onAddQuestion: (columnId: string) => void
  onRemoveQuestion: (columnId: string, tileId: string) => void
  onUpdateTileContent: (tileId: string, updates: TileUpdates) => void
  onAddFilm: () => void
  onRemoveFilm: (columnId: string, filmName: string) => void
  onPasteText?: () => void
  onImportFilms?: (
    importData: Array<{
      column: Omit<TriviaColumn, 'id' | 'tiles'>
      tiles: Array<Omit<TriviaQuestionTile, 'id'>>
    }>,
  ) => void
}

/** Filmes e perguntas que não combinam com a busca. */
function findHidden(board: TriviaColumn[], search: string): Set<string> {
  const query = search.trim().toLowerCase()
  const hidden = new Set<string>()
  if (!query) return hidden
  const matches = (text: string) => text.toLowerCase().includes(query)
  board.forEach((column) => {
    if (matches(column.film)) return
    const others = column.tiles.filter(({ question, answer }) => !matches(question) && !matches(answer))
    others.forEach(({ id }) => hidden.add(id))
    if (others.length === column.tiles.length) hidden.add(column.id)
  })
  return hidden
}

export function QuestionLibraryModal({
  isOpen,
  onClose,
  board,
  onUpdateColumnTitle,
  onAddQuestion,
  onRemoveQuestion,
  onUpdateTileContent,
  onAddFilm,
  onRemoveFilm,
  onPasteText,
  onImportFilms,
}: QuestionLibraryModalProps) {
  const { t } = useTranslation(['game', 'common'])
  const [filmId, setFilmId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // Calculado só ao mudar a busca: o que está sendo editado não some da lista.
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState<FilmImportResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const editorRef = useRef<HTMLElement>(null)
  const adding = useRef<'film' | 'question' | null>(null)

  const films = board.filter(({ id }) => !hidden.has(id))
  const chosen = films.find(({ id }) => id === filmId)
  // No celular a lista fica na tela até alguém escolher; no computador já abre o primeiro.
  const film = chosen ?? films[0]

  const changeSearch = (value: string) => {
    setSearch(value)
    setHidden(findHidden(board, value))
  }

  const addFilm = () => {
    changeSearch('')
    adding.current = 'film'
    onAddFilm()
  }

  const addQuestion = (columnId: string) => {
    adding.current = 'question'
    onAddQuestion(columnId)
  }

  // O que acabou de ser criado já abre com o texto selecionado para escrever por cima.
  const lastFilmId = board.at(-1)?.id
  useEffect(() => {
    if (adding.current === 'film' && lastFilmId) setFilmId(lastFilmId)
  }, [lastFilmId])
  useEffect(() => {
    if (!adding.current || (adding.current === 'film' && filmId !== lastFilmId)) return
    const selector = adding.current === 'film' ? '[data-field="film"]' : 'li:last-child [data-field="question"]'
    adding.current = null
    const field = editorRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)
    field?.focus()
    field?.select()
  }, [film?.tiles.length, filmId, lastFilmId])

  const importFilms = (result: FilmImportResult) => {
    onImportFilms?.(convertImportToColumns(result, () => ''))
    setPreview(null)
  }

  const openFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const result = importFilmsWithQuestions(JSON.parse(await file.text()), board)
      if (!result.films.length) toast.error(result.errors[0] ?? t('library.invalidFile'))
      else if (result.errors.length || result.warnings.length) setPreview(result)
      else importFilms(result)
    } catch {
      toast.error(t('library.invalidFile'))
    }
  }

  const tool = 'flex-1 px-2 text-sm sm:flex-none sm:px-4 sm:text-base'

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('library.title')}
      size="xl"
      footer={
        <>
          <div className={`mr-auto flex-1 gap-2 ${chosen ? 'hidden md:flex' : 'flex'}`}>
            {onPasteText ? (
              <Button variant="outline" className={tool} onClick={onPasteText}>
                <ClipboardPaste size={18} className="hidden sm:block" />{t('library.paste')}
              </Button>
            ) : null}
            {onImportFilms ? (
              <Button variant="outline" className={tool} onClick={() => fileRef.current?.click()}>
                <FileUp size={18} className="hidden sm:block" />{t('library.file')}
              </Button>
            ) : null}
            <Button
              variant="outline"
              className={tool}
              disabled={!board.length}
              onClick={() => downloadJsonFile(
                exportFilmsWithQuestions(board),
                `trivia-films-${new Date().toISOString().split('T')[0]}.json`,
              )}
            >
              <Download size={18} className="hidden sm:block" />{t('library.export')}
            </Button>
          </div>
          {film ? (
            <Button className={chosen ? 'w-full md:w-auto' : 'hidden md:inline-flex'} onClick={() => addQuestion(film.id)}>
              <Plus size={18} />{t('library.addQuestion')}
            </Button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept=".json,.txt,application/json"
            hidden
            data-testid="library-file"
            onChange={(event) => {
              void openFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </>
      }
    >
      <div className="grid h-[calc(92dvh-11rem-2*env(safe-area-inset-bottom))] grid-cols-[minmax(0,1fr)] sm:h-[calc(88dvh-11rem)] md:grid-cols-[17rem_minmax(0,1fr)] md:gap-6">
        <section aria-label={t('library.films')} className={`min-h-0 flex-col gap-2 ${chosen ? 'hidden md:flex' : 'flex'}`}>
          {board.length ? (
            <input
              type="search"
              value={search}
              placeholder={t('library.search')}
              aria-label={t('library.search')}
              onChange={(event) => changeSearch(event.target.value)}
              className="field shrink-0"
            />
          ) : null}
          {films.length ? (
            <ul className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
              {films.map((column) => (
                <li key={column.id}>
                  <button
                    type="button"
                    aria-current={column.id === film?.id || undefined}
                    onClick={() => setFilmId(column.id)}
                    className={`pressable flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-raised ${column.id === film?.id ? 'md:bg-accent/15 md:text-accent-ink' : ''}`}
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold">{column.film || t('library.untitled')}</span>
                    <span className="shrink-0 text-sm tabular-nums text-soft" aria-label={t('common:entities.question', { count: column.tiles.length })}>
                      {column.tiles.length}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex-1 py-2 text-soft">{board.length ? t('library.nothingFound') : t('library.empty')}</p>
          )}
          <Button variant="secondary" onClick={addFilm}><Plus size={18} />{t('library.addFilm')}</Button>
        </section>

        {film ? (
          <FilmEditor
            key={film.id}
            ref={editorRef}
            className={chosen ? 'flex' : 'hidden md:flex'}
            film={film}
            hidden={hidden}
            onShowAll={() => changeSearch('')}
            onBack={() => setFilmId(null)}
            onRename={(name) => onUpdateColumnTitle(film.id, name)}
            onRemove={() => onRemoveFilm(film.id, film.film)}
            onRemoveQuestion={(tileId) => onRemoveQuestion(film.id, tileId)}
            onUpdateQuestion={onUpdateTileContent}
          />
        ) : null}
      </div>

      {preview ? <ImportPreview result={preview} onClose={() => setPreview(null)} onImport={() => importFilms(preview)} /> : null}
    </Modal>
  )
}

type FilmEditorProps = {
  ref: Ref<HTMLElement>
  className: string
  film: TriviaColumn
  hidden: Set<string>
  onShowAll: () => void
  onBack: () => void
  onRename: (name: string) => void
  onRemove: () => void
  onRemoveQuestion: (tileId: string) => void
  onUpdateQuestion: (tileId: string, updates: TileUpdates) => void
}

function FilmEditor({
  ref,
  className,
  film,
  hidden,
  onShowAll,
  onBack,
  onRename,
  onRemove,
  onRemoveQuestion,
  onUpdateQuestion,
}: FilmEditorProps) {
  const { t } = useTranslation(['game', 'common'])
  // Ordem por pontos fixada ao abrir o filme: mudar os pontos não faz a pergunta
  // pular de lugar enquanto se digita. As novas entram no fim.
  const [order, setOrder] = useState<string[]>([])
  const newcomers = film.tiles.filter(({ id }) => !order.includes(id)).sort((a, b) => a.points - b.points)
  if (newcomers.length) setOrder([...order, ...newcomers.map(({ id }) => id)])
  const tiles = order
    .map((id) => film.tiles.find((tile) => tile.id === id))
    .filter((tile) => tile !== undefined)
  const visible = tiles.filter(({ id }) => !hidden.has(id))

  return (
    <section ref={ref} aria-label={film.film} className={`min-h-0 min-w-0 flex-col ${className}`}>
      <div className="mb-1 flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="icon" aria-label={t('library.back')} onClick={onBack} className="-ml-2 md:hidden">
          <ArrowLeft size={22} />
        </Button>
        <input
          data-field="film"
          value={film.film}
          aria-label={t('library.filmName')}
          placeholder={t('library.filmName')}
          onChange={(event) => onRename(event.target.value)}
          className="display-font min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-xl font-bold hover:bg-raised focus:bg-raised"
        />
        <Button variant="ghost" size="icon" aria-label={t('library.removeFilm')} title={t('library.removeFilm')} onClick={onRemove}>
          <Trash2 size={18} />
        </Button>
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
        {tiles.length ? null : <p className="px-2 py-3 text-soft">{t('library.noQuestions')}</p>}
        <ul className="divide-y divide-line">
          {visible.map((tile) => (
            <QuestionRow
              key={tile.id}
              tile={tile}
              onUpdate={(updates) => onUpdateQuestion(tile.id, updates)}
              onRemove={() => onRemoveQuestion(tile.id)}
            />
          ))}
        </ul>
        {visible.length < tiles.length ? (
          <Button variant="ghost" className="my-2" onClick={onShowAll}>{t('library.showAll', { count: tiles.length })}</Button>
        ) : null}
      </div>
    </section>
  )
}

type QuestionRowProps = {
  tile: TriviaQuestionTile
  onUpdate: (updates: TileUpdates) => void
  onRemove: () => void
}

function QuestionRow({ tile, onUpdate, onRemove }: QuestionRowProps) {
  const { t } = useTranslation('game')
  // Apagar o número para digitar outro não pode zerar a carta no caminho.
  const [points, setPoints] = useState<string | null>(null)
  const text = 'min-h-11 w-full resize-none [field-sizing:content]'

  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)_2.75rem] items-start gap-2 py-3 md:py-2.5">
      <input
        type="number"
        inputMode="numeric"
        min={1}
        step={5}
        value={points ?? tile.points}
        aria-label={t('library.points')}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setPoints(event.target.value)
          const value = Number(event.target.value)
          if (Number.isInteger(value) && value > 0) onUpdate({ points: value })
        }}
        onBlur={() => setPoints(null)}
        className="field px-2 text-center font-bold tabular-nums [appearance:textfield]"
      />
      <span className="self-center text-soft md:hidden" aria-hidden>{t('library.pointsUnit')}</span>
      <div className="col-span-3 grid gap-1.5 md:col-span-1">
        <textarea
          data-field="question"
          rows={1}
          value={tile.question}
          aria-label={t('library.question')}
          placeholder={t('library.question')}
          onChange={(event) => onUpdate({ question: event.target.value })}
          className={`field font-medium ${text}`}
        />
        <textarea
          rows={1}
          value={tile.answer}
          aria-label={t('library.answer')}
          placeholder={t('library.answer')}
          onChange={(event) => onUpdate({ answer: event.target.value })}
          className={`field ${text}`}
        />
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('library.removeQuestion')}
        onClick={onRemove}
        className="col-start-3 row-start-1"
      >
        <Trash2 size={18} />
      </Button>
    </li>
  )
}

type ImportPreviewProps = {
  result: FilmImportResult
  onClose: () => void
  onImport: () => void
}

function ImportPreview({ result, onClose, onImport }: ImportPreviewProps) {
  const { t } = useTranslation(['game', 'common'])
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('library.previewTitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button disabled={!result.success} onClick={onImport}>{t('library.import')}</Button>
        </>
      }
    >
      {result.errors.length ? (
        <div role="alert" className="mb-4 text-bad">
          <p className="font-semibold">{t('library.importErrors')}</p>
          <ul>{result.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
        </div>
      ) : null}
      {result.warnings.length ? (
        <ul className="mb-4 grid gap-1 text-warn">
          {result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
        </ul>
      ) : null}
      <ul className="divide-y divide-line">
        {result.films.map((film, index) => (
          <li key={index} className="flex justify-between gap-3 py-2">
            <span className="min-w-0 truncate font-semibold">{film.name}</span>
            <span className="shrink-0 text-soft">{t('common:entities.question', { count: film.questions.length })}</span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
