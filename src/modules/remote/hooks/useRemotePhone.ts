import { useCallback, useEffect, useRef, useState } from 'react'
import { createId } from '@/shared/utils/id'
import { readHostMessage, type RemoteCommand, type RemoteState } from '../domain/protocol'
import { openRemoteLink, type RemoteLink } from '../infrastructure/remote-link'

const PING_MS = 4000
const LOST_MS = 9000
const REOPEN_MS = 10_000
const WAKE_GRACE_MS = 2500
const RETRY_MS = 1200
const TRIES = 4

export type RemoteStatus = 'connecting' | 'live' | 'lost' | 'ended'
export type SendResult = 'accepted' | 'refused' | 'failed'

/** O lado do celular: mostra o que o notebook contou e envia pedidos. */
export function useRemotePhone(room: string) {
  const [phone] = useState(() => createId('phone'))
  const [state, setState] = useState<RemoteState | null>(null)
  const [receivedAt, setReceivedAt] = useState(0)
  const [status, setStatus] = useState<RemoteStatus>('connecting')
  const [sending, setSending] = useState(false)
  const seen = useRef('')
  const link = useRef<RemoteLink | null>(null)
  const waiting = useRef<{ id: string; finish: (result: SendResult) => void } | null>(null)

  useEffect(() => {
    let heardAt = 0
    let openedAt = 0
    let ended = false
    const ping = () => link.current?.send({ from: 'phone', kind: 'ping', phone })
    const open = () => {
      link.current?.close()
      openedAt = Date.now()
      link.current = openRemoteLink(room, {
        onReady: ping,
        onMessage: (raw) => {
          const message = readHostMessage(raw)
          if (!message || ended) return
          heardAt = Date.now()
          if (message.kind === 'bye') {
            ended = true
            setStatus('ended')
            return
          }
          setStatus('live')
          if (message.kind === 'state') {
            seen.current = message.state.version
            setState(message.state)
            setReceivedAt(heardAt)
          } else if (waiting.current?.id === message.id) {
            waiting.current.finish(message.accepted ? 'accepted' : 'refused')
          }
        },
      })
    }
    const check = () => {
      if (ended) return
      const now = Date.now()
      if (heardAt && now - heardAt > LOST_MS) setStatus('lost')
      if (now - Math.max(heardAt, openedAt) > REOPEN_MS) open()
      else ping()
    }
    open()
    const timer = window.setInterval(check, PING_MS)
    let waking: number | undefined
    // Tela apagada derruba a conexão sem avisar: ao voltar, confere na hora.
    const wake = () => {
      if (document.visibilityState !== 'visible' || ended) return
      const wokeAt = Date.now()
      ping()
      window.clearTimeout(waking)
      waking = window.setTimeout(() => { if (heardAt < wokeAt) open() }, WAKE_GRACE_MS)
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(waking)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      waiting.current?.finish('failed')
      link.current?.close()
      link.current = null
    }
  }, [phone, room])

  /** Um pedido por vez; `null` quando outro ainda espera resposta. */
  const send = useCallback((command: RemoteCommand): Promise<SendResult> | null => {
    if (waiting.current) return null
    const id = createId('command')
    setSending(true)
    return new Promise((resolve) => {
      const view = seen.current
      let tries = 0
      let timer: number | undefined
      const finish = (result: SendResult) => {
        window.clearTimeout(timer)
        waiting.current = null
        setSending(false)
        resolve(result)
      }
      waiting.current = { id, finish }
      const attempt = () => {
        if (tries === TRIES) {
          finish('failed')
          return
        }
        tries += 1
        link.current?.send({ from: 'phone', kind: 'command', phone, id, seen: view, command })
        timer = window.setTimeout(attempt, RETRY_MS)
      }
      attempt()
    })
  }, [phone])

  return { state, receivedAt, status, sending, send }
}
