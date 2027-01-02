import { useCallback, useEffect, useRef, useState } from 'react'
import { openRemoteLink, type RemoteLink } from '@/modules/remote/infrastructure/remote-link'
import type { RatingValue } from '@/modules/trivia/types'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { storageService } from '@/shared/services/storage.service'
import { createId } from '@/shared/utils/id'
import { readAudienceHostMessage, type AudienceState } from '../domain/audience-protocol'
import { AUDIENCE_BEAT_MS, AUDIENCE_GONE_MS } from './useAudienceHost'

const FIRST_TRY_MS = 4000
const RETRY_MS = 1500
const TRIES = 4

export type AudienceStatus = 'connecting' | 'live' | 'lost' | 'ended'
type Rating = { tileId: string; value: RatingValue; status: 'sending' | 'saved' | 'failed' }

/** O mesmo aparelho é sempre a mesma pessoa: recarregar não dá outro voto. */
function phoneFor(room: string): string {
  const saved = storageService.getJson<{ room?: unknown; phone?: unknown } | null>(STORAGE_KEYS.audiencePhone, null)
  if (saved?.room === room && typeof saved.phone === 'string' && saved.phone) return saved.phone
  const phone = createId('audience')
  storageService.setJson(STORAGE_KEYS.audiencePhone, { room, phone })
  return phone
}

/** O lado de quem está na turma: acompanha a pergunta e envia a avaliação. */
export function useAudiencePhone(room: string) {
  const [phone] = useState(() => phoneFor(room))
  const [state, setState] = useState<AudienceState | null>(null)
  const [status, setStatus] = useState<AudienceStatus>('connecting')
  const [rating, setRating] = useState<Rating | null>(null)
  const link = useRef<RemoteLink | null>(null)
  const retry = useRef<number | undefined>(undefined)

  useEffect(() => {
    let heardAt = 0
    let ended = false
    const hello = () => link.current?.send({ from: 'audience', kind: 'hello', phone })
    const open = () => {
      link.current?.close()
      link.current = openRemoteLink(room, {
        onReady: hello,
        onMessage: (raw) => {
          const message = readAudienceHostMessage(raw)
          if (!message || ended) return
          heardAt = Date.now()
          if (message.kind === 'bye') {
            ended = true
            setStatus('ended')
            return
          }
          setStatus('live')
          if (message.kind === 'state') setState(message.state)
          else if (message.phone === phone) {
            setRating((current) => {
              if (current?.tileId !== message.tileId || current.value !== message.value) return current
              window.clearTimeout(retry.current)
              return { ...current, status: message.accepted ? 'saved' : 'failed' }
            })
          }
        },
      })
    }
    open()
    // Até a TV responder pela primeira vez, chama com mais frequência.
    const first = window.setInterval(() => {
      if (heardAt) window.clearInterval(first)
      else hello()
    }, FIRST_TRY_MS)
    const timer = window.setInterval(() => {
      if (ended) return
      if (heardAt && Date.now() - heardAt > AUDIENCE_GONE_MS) {
        setStatus('lost')
        open()
      } else hello()
    }, AUDIENCE_BEAT_MS)
    let waking: number | undefined
    const wake = () => {
      if (document.visibilityState !== 'visible' || ended) return
      const wokeAt = Date.now()
      hello()
      window.clearTimeout(waking)
      waking = window.setTimeout(() => { if (heardAt < wokeAt) open() }, 2500)
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      window.clearInterval(first)
      window.clearInterval(timer)
      window.clearTimeout(waking)
      window.clearTimeout(retry.current)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      link.current?.close()
      link.current = null
    }
  }, [phone, room])

  const rate = useCallback((tileId: string, value: RatingValue, participantId: string | null) => {
    window.clearTimeout(retry.current)
    setRating({ tileId, value, status: 'sending' })
    let tries = 0
    const attempt = () => {
      if (tries === TRIES) {
        setRating((current) => current && { ...current, status: 'failed' })
        return
      }
      tries += 1
      link.current?.send({ from: 'audience', kind: 'rate', phone, participantId, tileId, value })
      retry.current = window.setTimeout(attempt, RETRY_MS)
    }
    attempt()
  }, [phone])

  return { state, status, rating, rate }
}
