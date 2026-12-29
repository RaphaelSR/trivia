import { ArrowLeft, History, Minus, Plus, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CustomFilm } from '@/data/customFilms'
import { useSoundSettings } from '@/hooks/useSoundSettings'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { drawUniqueFilms, type RouletteResult } from '@/modules/trivia/utils/drawUniqueFilms'
import { MAX_ROULETTE_HISTORY } from '@/shared/constants/game'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { useTranslation } from '@/shared/i18n'
import { playSound, unlockAudio } from '@/shared/services/audio.service'
import { storageService } from '@/shared/services/storage.service'
import { readableOn } from '@/shared/theme/color'
import { filmColor } from '@/shared/theme/interface-tokens'
import { Button } from './Button'
import { Modal } from './Modal'
import { RouletteFilmPicker, type RouletteFilm } from './RouletteFilmPicker'

type FilmRouletteProps = {
  isOpen: boolean
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
}

type RouletteHistory = {
  id: string
  timestamp: string
  config: { maxFilms: number; allowMultiplePerPerson: boolean }
  results: RouletteResult[]
  participantCount: number
  uniqueFilms: number
}

const SPIN_MS = 5000
const SPIN_TURNS = 8
const DEFAULT_DRAW = 5

const normalize = (text: string) => text.toLowerCase().trim()

/** Quantos filmes o sorteio consegue entregar sem repetir título nem, se for a regra, pessoa. */
function drawLimit(films: RouletteFilm[], allowMultiplePerPerson: boolean): number {
  const titles = new Set(films.map(({ name }) => normalize(name))).size
  if (allowMultiplePerPerson) return titles
  const people = new Set(films.flatMap(({ addedBy }) => addedBy ? [normalize(addedBy)] : [])).size
  return Math.min(titles, people + films.filter(({ addedBy }) => !addedBy).length)
}

export function FilmRoulette({ isOpen, onClose, teams, participants }: FilmRouletteProps) {
  const { t, i18n } = useTranslation(['game', 'common'])
  const { settings: sound, update: updateSound } = useSoundSettings()
  const [films, setFilms] = useState<RouletteFilm[]>([])
  const [maxFilms, setMaxFilms] = useState(DEFAULT_DRAW)
  const [allowMultiplePerPerson, setAllowMultiplePerPerson] = useState(false)
  const [spinning, setSpinning] = useState(false)
  const [results, setResults] = useState<RouletteResult[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [history, setHistory] = useState(() => storageService.getJson<RouletteHistory[]>(STORAGE_KEYS.rouletteHistory, []))
  const wheelRef = useRef<SVGSVGElement>(null)
  const frame = useRef(0)
  const soundOn = sound.mode === 'all' && sound.roulette

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const limit = drawLimit(films, allowMultiplePerPerson)
  const amount = Math.min(maxFilms, limit)

  const finish = (drawn: RouletteResult[]) => {
    const entry: RouletteHistory = {
      id: `roulette-${Date.now()}`,
      timestamp: new Date().toISOString(),
      config: { maxFilms: amount, allowMultiplePerPerson },
      results: drawn,
      participantCount: drawn.length,
      uniqueFilms: drawn.length,
    }
    const nextHistory = [entry, ...history].slice(0, MAX_ROULETTE_HISTORY)
    setHistory(nextHistory)
    storageService.setJson(STORAGE_KEYS.rouletteHistory, nextHistory)
    setResults(drawn)
    setSpinning(false)
    if (soundOn) playSound('rouletteVictory')
  }

  const spin = () => {
    if (!amount || spinning) return
    const players = new Map(participants.filter(({ role }) => role === 'player').map(({ name, id, teamId }) => [
      id,
      { name, teamName: teams.find((team) => team.id === teamId)?.name ?? t('roulette.noTeam') },
    ]))
    const addedAt = new Date().toISOString()
    const drawn = drawUniqueFilms(
      films.map((film): CustomFilm => ({ ...film, addedAt })),
      players,
      amount,
      allowMultiplePerPerson,
      { unknownParticipant: t('roulettePicker.nobody'), noTeam: t('roulette.noTeam') },
    )
    if (soundOn) void unlockAudio()
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      finish(drawn)
      return
    }

    setResults([])
    setSpinning(true)
    const segment = 360 / films.length
    const winner = films.findIndex(({ id }) => id === drawn[0].film.id)
    const target = 360 * SPIN_TURNS - segment * (winner + 0.5)
    const startedAt = performance.now()
    let lastSegment = -1

    const animate = (now: number) => {
      const progress = Math.min(Math.max(now - startedAt, 0) / SPIN_MS, 1)
      const rotation = target * (1 - (1 - progress) ** 4)
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${rotation}deg)`
      const crossed = Math.floor(rotation / segment)
      if (soundOn && crossed !== lastSegment) playSound('rouletteTick')
      lastSegment = crossed
      if (progress < 1) frame.current = requestAnimationFrame(animate)
      else finish(drawn)
    }
    frame.current = requestAnimationFrame(animate)
  }

  const soundLabel = t(soundOn ? 'roulette.soundOff' : 'roulette.soundOn')
  const headerExtra = (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={soundLabel}
        title={soundLabel}
        onClick={() => {
          updateSound(soundOn ? { roulette: false } : { mode: 'all', roulette: true })
          if (!soundOn) void unlockAudio()
        }}
      >
        {soundOn ? <Volume2 size={20} /> : <VolumeX size={20} />}
      </Button>
      {history.length && !historyOpen && !spinning ? (
        <Button variant="ghost" size="icon" aria-label={t('roulette.history')} title={t('roulette.history')} onClick={() => setHistoryOpen(true)}>
          <History size={20} />
        </Button>
      ) : null}
    </>
  )

  if (historyOpen) {
    return (
      <Modal
        isOpen={isOpen}
        title={t('roulette.history')}
        onClose={onClose}
        size="lg"
        footer={<Button variant="outline" onClick={() => setHistoryOpen(false)}><ArrowLeft size={18} />{t('common:actions.back')}</Button>}
      >
        <ul className="divide-y divide-line">
          {history.map(({ id, timestamp, results: past }) => (
            <li key={id} className="py-3">
              <p className="text-sm text-soft">
                {new Date(timestamp).toLocaleString(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
              </p>
              <p className="font-semibold">{past.map(({ film }) => film.name).join(', ')}</p>
            </li>
          ))}
        </ul>
      </Modal>
    )
  }

  if (spinning) {
    return (
      <Modal isOpen={isOpen} title={t('roulette.spinning')} onClose={onClose} size="lg" headerExtra={headerExtra}>
        <Wheel films={films} wheelRef={wheelRef} />
      </Modal>
    )
  }

  if (results.length) {
    return (
      <Modal
        isOpen={isOpen}
        title={t('roulette.result', { count: results.length })}
        onClose={onClose}
        size="lg"
        headerExtra={headerExtra}
        footer={(
          <>
            <Button variant="outline" onClick={() => setResults([])}>{t('roulette.changeFilms')}</Button>
            <Button onClick={spin}>{t('roulette.spinAgain')}</Button>
          </>
        )}
      >
        <ol className="grid gap-2" aria-live="polite">
          {results.map(({ film }, index) => {
            const color = filmColor(undefined, films.findIndex(({ id }) => id === film.id))
            const only = results.length === 1
            return (
              <li
                key={film.id}
                className={`enter-rise rounded-2xl px-5 text-center ${only ? 'py-14' : 'py-5'}`}
                style={{ backgroundColor: color, color: readableOn(color), animationDelay: `${index * 350}ms` }}
              >
                <p className={`display-font text-balance font-bold leading-none [overflow-wrap:anywhere] ${only ? 'text-[clamp(2.5rem,7vw,5rem)]' : 'text-3xl sm:text-4xl'}`}>
                  {film.name}
                </p>
                <p className="mt-2 text-lg empty:hidden">{[film.year, film.addedBy].filter(Boolean).join(', ')}</p>
              </li>
            )
          })}
        </ol>
      </Modal>
    )
  }

  return (
    <Modal
      isOpen={isOpen}
      title={t('roulette.title')}
      onClose={onClose}
      size="lg"
      headerExtra={headerExtra}
      footer={films.length ? (
        <>
          <div className="mr-auto flex flex-wrap items-center gap-x-6 max-sm:w-full">
            <div className="flex items-center">
              <Button variant="ghost" size="icon" aria-label={t('roulette.fewer')} disabled={amount <= 1} onClick={() => setMaxFilms(amount - 1)}>
                <Minus size={18} />
              </Button>
              <span className="min-w-32 text-center font-semibold tabular-nums">{t('roulette.draw', { count: amount })}</span>
              <Button variant="ghost" size="icon" aria-label={t('roulette.more')} disabled={amount >= limit} onClick={() => setMaxFilms(amount + 1)}>
                <Plus size={18} />
              </Button>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={!allowMultiplePerPerson}
                onChange={(event) => setAllowMultiplePerPerson(!event.target.checked)}
                className="h-5 w-5 accent-accent"
              />
              {t('roulette.onePerPerson')}
            </label>
          </div>
          <Button className="max-sm:w-full" onClick={spin}>{t('roulette.spin')}</Button>
        </>
      ) : undefined}
    >
      <RouletteFilmPicker films={films} participants={participants} onFilmsChange={setFilms} />
    </Modal>
  )
}

type WheelProps = {
  films: RouletteFilm[]
  wheelRef: React.RefObject<SVGSVGElement | null>
}

/** A fatia sorteada para embaixo do ponteiro, no topo. */
function Wheel({ films, wheelRef }: WheelProps) {
  const segment = 360 / films.length
  const point = (angle: number) => {
    const radians = ((angle - 90) * Math.PI) / 180
    return `${100 + 98 * Math.cos(radians)} ${100 + 98 * Math.sin(radians)}`
  }
  const maxLetters = films.length > 12 ? 14 : 18

  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[min(30rem,62dvh)] overflow-hidden pt-3">
      <svg viewBox="0 0 24 20" className="absolute left-1/2 top-0 z-10 w-8 -translate-x-1/2 text-ink">
        <path d="M0 0h24L12 20z" fill="currentColor" />
      </svg>
      <svg ref={wheelRef} viewBox="0 0 200 200" className="aspect-square w-full will-change-transform">
        {films.map(({ id, name }, index) => {
          const color = filmColor(undefined, index)
          return (
            <g key={id}>
              {films.length === 1
                ? <circle cx="100" cy="100" r="98" fill={color} />
                : <path d={`M100 100 L${point(segment * index)} A98 98 0 ${segment > 180 ? 1 : 0} 1 ${point(segment * (index + 1))} Z`} fill={color} />}
              <text
                x="190"
                y="100"
                textAnchor="end"
                dominantBaseline="central"
                fill={readableOn(color)}
                fontSize={films.length > 12 ? 7 : 9}
                fontWeight="700"
                transform={`rotate(${segment * (index + 0.5) - 90} 100 100)`}
              >
                {name.length > maxLetters ? `${name.slice(0, maxLetters - 1)}…` : name}
              </text>
            </g>
          )
        })}
        <circle cx="100" cy="100" r="9" className="fill-panel" />
      </svg>
    </div>
  )
}
