import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import type { TriviaParticipant } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { searchMovieSuggestions, type MovieSuggestion } from '@/shared/services/movie-search.service'
import { Button } from './Button'

export type RouletteFilm = {
  id: string
  name: string
  year?: number
  addedBy?: string
}

type RouletteFilmPickerProps = {
  films: RouletteFilm[]
  participants: TriviaParticipant[]
  onFilmsChange: (films: RouletteFilm[]) => void
}

export function RouletteFilmPicker({ films, participants, onFilmsChange }: RouletteFilmPickerProps) {
  const { t } = useTranslation('game')
  const players = participants.filter(({ role }) => role === 'player')
  const [title, setTitle] = useState('')
  const [year, setYear] = useState<number | undefined>()
  const [participantId, setParticipantId] = useState(players[0]?.id ?? '')
  const [suggestions, setSuggestions] = useState<MovieSuggestion[]>([])
  const titleRef = useRef<HTMLInputElement>(null)
  const chosenTitle = useRef('')

  useEffect(() => {
    const query = title.trim()
    setSuggestions([])
    if (query.length < 3 || query === chosenTitle.current) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const matches = await searchMovieSuggestions(query, controller.signal)
      if (!controller.signal.aborted) setSuggestions(matches)
    }, 600)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [title])

  const addFilm = (event: FormEvent) => {
    event.preventDefault()
    const name = title.trim()
    if (!name) return
    onFilmsChange([...films, {
      id: `roulette-film-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      name,
      year,
      addedBy: players.find(({ id }) => id === participantId)?.name,
    }])
    setTitle('')
    setYear(undefined)
    titleRef.current?.focus()
  }

  const applySuggestion = (suggestion: MovieSuggestion) => {
    chosenTitle.current = suggestion.title
    setTitle(suggestion.title)
    setYear(suggestion.year)
    titleRef.current?.focus()
  }

  return (
    <>
      <form onSubmit={addFilm} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_11rem_auto]">
        <div className="relative max-sm:col-span-3">
          <label htmlFor="roulette-film-title" className="mb-1 block text-sm font-semibold">{t('roulettePicker.film')}</label>
          <input
            ref={titleRef}
            id="roulette-film-title"
            autoFocus
            value={title}
            onChange={(event) => {
              chosenTitle.current = ''
              setTitle(event.target.value)
            }}
            autoComplete="off"
            enterKeyHint="enter"
            placeholder={t('roulettePicker.placeholder')}
            className="field"
          />
          {suggestions.length ? (
            <ul aria-label={t('roulettePicker.suggestions')} className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-line bg-panel p-1 shadow-2xl">
              {suggestions.map((suggestion) => (
                <li key={suggestion.id}>
                  <button
                    type="button"
                    onClick={() => applySuggestion(suggestion)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-raised"
                  >
                    <span className="min-w-0 flex-1 truncate">{suggestion.title}</span>
                    <span className="text-sm text-soft">{suggestion.year}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div>
          <label htmlFor="roulette-film-year" className="mb-1 block text-sm font-semibold">{t('roulettePicker.year')}</label>
          <input
            id="roulette-film-year"
            type="number"
            inputMode="numeric"
            min="1888"
            max={new Date().getFullYear() + 2}
            value={year ?? ''}
            onChange={(event) => setYear(event.target.value ? Number(event.target.value) : undefined)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="roulette-film-participant" className="mb-1 block text-sm font-semibold">{t('roulettePicker.addedBy')}</label>
          <select
            id="roulette-film-participant"
            value={participantId}
            onChange={(event) => setParticipantId(event.target.value)}
            className="field"
          >
            <option value="">{t('roulettePicker.nobody')}</option>
            {players.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <Button type="submit" size="icon" variant="secondary" aria-label={t('roulettePicker.add')} disabled={!title.trim()}>
          <Plus size={20} />
        </Button>
      </form>

      {films.length ? (
        <ul className="mt-4 divide-y divide-line">
          {films.map(({ id, name, year: filmYear, addedBy }) => (
            <li key={id} className="flex min-h-12 items-center gap-3">
              <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
              <span className="max-w-[45%] truncate text-sm text-soft">{[addedBy, filmYear].filter(Boolean).join(', ')}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('roulettePicker.remove', { name })}
                onClick={() => onFilmsChange(films.filter((film) => film.id !== id))}
              >
                <X size={18} />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-soft">{t('roulettePicker.empty')}</p>
      )}
    </>
  )
}
