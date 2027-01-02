import { Loader2, Theater, Trophy, WifiOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { applyTheme } from '@/app/providers/themeTokens'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal'
import { useWakeLock } from '@/hooks/useWakeLock'
import { useBackButton } from '@/hooks/useBackButton'
import { useTranslation } from '@/shared/i18n'
import { RemoteBoard } from '../components/RemoteBoard'
import { RemoteConnect } from '../components/RemoteConnect'
import { RemoteFrame } from '../components/RemoteFrame'
import { RemoteMimica } from '../components/RemoteMimica'
import { RemoteQuestion } from '../components/RemoteQuestion'
import { RemoteTimer } from '../components/RemoteTimer'
import type { RemoteScreenProps } from '../components/remote-screen'
import type { RemoteCommand } from '../domain/protocol'
import { useMimicaWords } from '../hooks/useMimicaWords'
import { useRemotePhone } from '../hooks/useRemotePhone'
import { isRemoteAvailable } from '../infrastructure/remote-link'
import { forgetLastRoom, rememberLastRoom, roomFromHash } from '../infrastructure/remote-room'

const PROBLEM_TOAST = 'remote-problem'

/** O celular de quem conduz, aberto pelo QR do notebook ou pelo app instalado. */
export function RemotePage() {
  const { t } = useTranslation('remote')
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const scanned = roomFromHash(hash)
  const room = scanned ?? roomFromHash(String((state as { room?: unknown } | null)?.room ?? ''))
  // O código sai do endereço assim que é lido: não fica no histórico nem em quem copiar o link.
  useEffect(() => { if (scanned) navigate('/remote', { replace: true, state: { room: scanned } }) }, [navigate, scanned])
  useEffect(() => { document.title = t('board.title') }, [t])
  if (!isRemoteAvailable()) return <Notice title={t('status.unavailable')} />
  if (!room) return <RemoteConnect badLink={hash.length > 1} />
  return <RemoteControl key={room} room={room} />
}

function RemoteControl({ room }: { room: string }) {
  const { t } = useTranslation(['remote', 'play'])
  const { state, receivedAt, status, sending, send } = useRemotePhone(room)
  const [asking, setAsking] = useState<'undo' | 'final' | null>(null)
  const list = useMimicaWords(state?.plays ?? null, state?.screen === 'mimica')
  useWakeLock(status !== 'ended')

  // Guardado só depois que a partida respondeu: se o app fechar, dá para voltar.
  const joined = state !== null
  useEffect(() => {
    if (status === 'ended') forgetLastRoom(room)
    else if (joined) rememberLastRoom(room)
  }, [joined, room, status])

  const theme = state?.theme
  const { theme: ownTheme } = useThemeMode()
  useEffect(() => {
    if (!theme) return
    applyTheme(theme)
    return () => applyTheme(ownTheme)
  }, [ownTheme, theme])

  // Uma pergunta aberta aqui não vale para a tela seguinte do notebook.
  const version = state?.version
  useEffect(() => setAsking(null), [version])

  const back: RemoteCommand | null = state?.screen === 'question' && state.question
    ? { type: 'close', tileId: state.question.tileId }
    : state?.screen === 'mimica' || state?.screen === 'end' ? { type: 'board' } : null
  useBackButton(back !== null, () => { if (back) void send(back) })

  const otherCode = <Link to="/remote" className={buttonClasses('secondary', 'lg')}>{t('connect.other')}</Link>
  if (status === 'ended') return <RemoteFrame><Notice title={t('status.ended')} hint={t('status.endedHint')} action={otherCode} /></RemoteFrame>
  if (!state) {
    return (
      <RemoteFrame>
        <Notice title={t('status.connecting')} hint={t('status.connectingHint')} action={otherCode}>
          <Loader2 size={32} className="animate-spin text-accent-ink" aria-hidden="true" />
        </Notice>
      </RemoteFrame>
    )
  }

  const onSend = (command: RemoteCommand) => {
    const sent = send(command)
    if (!sent) toast.info(t('status.waiting'), { id: PROBLEM_TOAST, position: 'top-center' })
    void sent?.then((result) => {
      if (result === 'accepted') toast.dismiss(PROBLEM_TOAST)
      else toast.error(t(`status.${result}`), { id: PROBLEM_TOAST, position: 'top-center' })
    })
  }
  const nameOf = (id: string | null) => state.participants.find((person) => person.id === id)?.name
  const team = state.teams.find(({ id }) => id === state.activeTeamId)
  const left = state.board.reduce((sum, { tiles }) => sum + tiles.filter((tile) => tile.state !== 'answered').length, 0)
  const props: RemoteScreenProps = { state, receivedAt, onSend }

  return (
    <RemoteFrame busy={sending}>
      <h1 className="sr-only">{t('board.title')}</h1>
      {status === 'lost' ? (
        <p role="alert" className="flex shrink-0 items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm font-semibold text-ground">
          <WifiOff size={16} className="shrink-0" />{t('status.lost')}
          <Link to="/remote" className="flex min-h-11 items-center px-2 underline">{t('connect.other')}</Link>
        </p>
      ) : null}
      {state.screen === 'board' || state.screen === 'question' ? (
        <header className="flex shrink-0 items-center gap-2.5 px-4 pb-2 pt-3">
          {team ? <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: team.color }} /> : null}
          <p className="min-w-0 flex-1 leading-tight">
            <span data-testid="remote-active" className="display-font block truncate text-2xl font-bold">{nameOf(state.activeParticipantId) ?? t('play:turn.none')}</span>
            <span className="block truncate text-sm text-soft">{team?.name}</span>
          </p>
          {state.timer ? <RemoteTimer timer={state.timer} receivedAt={receivedAt} onSend={onSend} /> : state.nextParticipantId ? <p className="max-w-[40%] truncate text-sm text-soft">{t('board.next', { name: nameOf(state.nextParticipantId) ?? '' })}</p> : null}
        </header>
      ) : null}

      {state.screen === 'board' ? <RemoteBoard {...props} onUndo={() => setAsking('undo')} onFinal={() => setAsking('final')} /> : null}
      {state.screen === 'question' ? <RemoteQuestion key={state.question?.tileId} {...props} /> : null}
      {state.screen === 'mimica' ? <RemoteMimica {...props} list={list} onUndo={() => setAsking('undo')} /> : null}
      {state.screen === 'end' ? <RemoteEnd {...props} /> : null}
      {state.screen === 'busy' ? <Notice title={t('status.busy')} hint={t('status.busyHint')} /> : null}

      <ConfirmActionModal
        isOpen={asking === 'undo'}
        onClose={() => setAsking(null)}
        onConfirm={() => onSend({ type: 'undo' })}
        title={t('board.undoTitle')}
        description={t('board.undoHint')}
        confirmLabel={t('play:actions.undo')}
      />
      <ConfirmActionModal
        isOpen={asking === 'final'}
        onClose={() => setAsking(null)}
        onConfirm={() => onSend({ type: 'final' })}
        title={t('play:final.title')}
        description={left ? t('play:final.early', { count: left }) : t('play:final.ready')}
        confirmLabel={t('play:final.confirm')}
        cancelLabel={t('play:final.wait')}
      />
    </RemoteFrame>
  )
}

/** O resultado é da TV: quem conduz também joga e não pode saber antes. */
function RemoteEnd({ onSend }: RemoteScreenProps) {
  const { t } = useTranslation(['remote', 'game', 'common'])
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <Trophy size={56} className="text-accent-ink" />
        <h2 className="text-balance text-2xl font-bold">{t('end.onTv')}</h2>
      </main>
      <nav className="grid shrink-0 grid-cols-2 gap-2 border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Button variant="secondary" size="lg" className="px-2 text-base" onClick={() => onSend({ type: 'mimica' })}><Theater size={20} />{t('game:end.playMimica')}</Button>
        <Button size="lg" className="px-2 text-base" onClick={() => onSend({ type: 'board' })}>{t('game:end.close')}</Button>
      </nav>
    </>
  )
}

function Notice({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-ground px-8 text-center text-ink">
      {children}
      <h1 className="text-balance text-2xl font-bold">{title}</h1>
      {hint ? <p className="max-w-prose text-balance text-soft">{hint}</p> : null}
      {action}
    </main>
  )
}
