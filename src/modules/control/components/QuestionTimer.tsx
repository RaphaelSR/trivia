import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { usePace } from '@/hooks/usePace'
import { useStagePart } from '@/modules/remote/application/stage'
import { playSound } from '@/shared/services/audio.service'
import { useTranslation } from '@/shared/i18n'

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Aceita `45` ou `1:30`. */
function parseClock(value: string): number | null {
  const match = value.trim().match(/^(?:(\d{1,2}):)?(\d{1,3})$/)
  if (!match) return null
  const seconds = Number(match[1] ?? 0) * 60 + Number(match[2])
  return seconds > 0 ? seconds : null
}

type QuestionTimerProps = {
  initialSeconds: number
  onTimeEdit?: (seconds: number) => void
  /** Números enormes, com os botões embaixo. */
  large?: boolean
}

export function QuestionTimer({ initialSeconds, onTimeEdit, large = false }: QuestionTimerProps) {
  const { t } = useTranslation('play')
  const [seconds, setSeconds] = useState(initialSeconds)
  const [running, setRunning] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const pace = usePace()
  const over = seconds === 0
  const hurry = running && seconds <= 5
  const left = (running ? seconds - 1 : seconds) / initialSeconds

  useEffect(() => setSeconds(initialSeconds), [initialSeconds])

  useEffect(() => {
    if (!running) return
    if (seconds === 0) {
      playSound('timeUp')
      setRunning(false)
      return
    }
    if (seconds <= 5) playSound('tick')
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [running, seconds])

  const reset = () => {
    setSeconds(initialSeconds)
    setRunning(false)
  }
  useStagePart('timer', { seconds, running, run: (next) => setRunning(next && seconds > 0), reset })
  useStagePart('editing', draft !== null ? true : null)

  const commit = () => {
    const parsed = parseClock(draft ?? '')
    setDraft(null)
    if (!parsed) return
    setRunning(false)
    setSeconds(parsed)
    onTimeEdit?.(parsed)
  }

  return (
    <div className={`flex items-center ${large ? 'relative flex-wrap justify-center gap-2' : 'gap-1'}`}>
      {draft !== null ? (
        <input
          autoFocus
          value={draft}
          inputMode="numeric"
          aria-label={t('timer.edit')}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') {
              event.stopPropagation()
              setDraft(null)
            }
          }}
          className={large ? 'field display-font mx-6 h-24 text-center text-6xl font-bold' : 'field w-24 text-center'}
        />
      ) : (
        <button
          type="button"
          title={t('timer.edit')}
          onClick={() => setDraft(clock(seconds))}
          className={`display-font min-h-11 min-w-20 rounded-xl px-2 font-bold tabular-nums hover:bg-raised ${large ? 'w-full text-[clamp(4.5rem,9vw,10rem)] leading-none' : 'text-3xl lg:text-4xl'} ${seconds <= 5 ? 'text-bad' : ''}`}
        >
          {/* A chave recomeça a batida a cada segundo sem trocar o botão, que pode estar com o foco. */}
          <span key={hurry || over ? seconds : 'calm'} className={`inline-block ${pace === 'off' ? '' : over ? 'pace-stamp' : hurry ? `pace-beat-${pace}` : ''}`}>
            {over ? t('timer.over') : clock(seconds)}
          </span>
        </button>
      )}
      <Button
        variant="secondary"
        size="icon"
        disabled={seconds === 0}
        className={large ? 'h-16 w-28' : undefined}
        aria-label={running ? t('timer.pause') : t('timer.start')}
        onClick={() => setRunning((value) => !value)}
      >
        {running ? <Pause size={large ? 30 : 20} /> : <Play size={large ? 30 : 20} />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('timer.reset')}
        onClick={reset}
      >
        <RotateCcw size={18} />
      </Button>
      {pace === 'off' ? null : (
        <span
          aria-hidden="true"
          data-testid="timer-bar"
          className={`pointer-events-none absolute inset-x-0 top-full mt-1 h-1.5 overflow-hidden [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:h-1 rounded-full bg-raised transition-opacity ${running || seconds < initialSeconds ? '' : 'opacity-0'}`}
        >
          <span
            className={`block h-full origin-left rounded-full transition-transform ease-linear ${seconds <= 5 ? 'bg-bad' : 'bg-[var(--film,var(--color-primary))]'}`}
            style={{ transform: `scaleX(${Math.min(1, Math.max(0, left))})`, transitionDuration: running ? '1s' : '200ms' }}
          />
        </span>
      )}
      {over && pace !== 'off' ? <span aria-hidden="true" data-testid="time-over" className={`pace-alarm pace-alarm-${pace} pointer-events-none fixed inset-0 z-20`} /> : null}
    </div>
  )
}
