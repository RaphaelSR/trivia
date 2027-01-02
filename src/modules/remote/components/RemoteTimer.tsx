import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import type { RemoteCommand, RemoteTimer as Timer } from '../domain/protocol'

type RemoteTimerProps = {
  timer: Timer
  /** Quando o notebook contou este tempo; daí em diante o celular conta sozinho. */
  receivedAt: number
  onSend: (command: RemoteCommand) => void
}

export function RemoteTimer({ timer, receivedAt, onSend }: RemoteTimerProps) {
  const { t } = useTranslation('play')
  const [now, setNow] = useState(receivedAt)
  useEffect(() => {
    setNow(Date.now())
    if (!timer.running) return
    const tick = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(tick)
  }, [receivedAt, timer.running])
  const passed = timer.running ? Math.max(0, Math.floor((now - receivedAt) / 1000)) : 0
  const seconds = Math.max(0, timer.seconds - passed)

  return (
    <div className="flex items-center gap-1">
      <span data-testid="remote-timer" className={`display-font min-w-20 text-center text-3xl font-bold tabular-nums ${seconds <= 5 ? 'text-bad' : ''}`}>
        {seconds === 0 ? t('timer.over') : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
      </span>
      <Button
        variant="secondary"
        size="icon"
        disabled={seconds === 0}
        aria-label={t(timer.running ? 'timer.pause' : 'timer.start')}
        onClick={() => onSend({ type: 'timer', action: timer.running ? 'pause' : 'start' })}
      >
        {timer.running ? <Pause size={20} /> : <Play size={20} />}
      </Button>
      <Button variant="ghost" size="icon" aria-label={t('timer.reset')} onClick={() => onSend({ type: 'timer', action: 'reset' })}>
        <RotateCcw size={18} />
      </Button>
    </div>
  )
}
