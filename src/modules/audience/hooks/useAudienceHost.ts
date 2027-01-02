import { useCallback, useEffect, useRef, useState } from 'react'
import { openRemoteLink, type RemoteLink } from '@/modules/remote/infrastructure/remote-link'
import { createRoom, forgetRoom, holdRoom, loadRoom } from '@/modules/remote/infrastructure/remote-room'
import type { QuestionRating } from '@/modules/trivia/types'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { readAudienceMessage, type AudienceState } from '../domain/audience-protocol'

/** Cada mensagem chega a todos da sala: com muita gente, sinal frequente custa caro. */
export const AUDIENCE_BEAT_MS = 30_000
export const AUDIENCE_GONE_MS = 75_000
const MAX_PHONES = 100

type UseAudienceHostOptions = {
  /** A partida aberta; `null` enquanto ainda se decide qual será. */
  game: string | null
  state: AudienceState
  onRate: (rating: QuestionRating) => void
}

/** O lado da TV na plateia: conta o que está na tela e recebe avaliações, nada além disso. */
export function useAudienceHost(options: UseAudienceHostOptions) {
  const { game } = options
  const [room, setRoom] = useState(() => loadRoom(STORAGE_KEYS.audienceRoom))
  const [held, setHeld] = useState(false)
  const [phones, setPhones] = useState(0)
  const latest = useRef(options)
  latest.current = options
  const link = useRef<RemoteLink | null>(null)
  const sent = useRef('')

  const publish = useCallback((force = false) => {
    if (!link.current) return
    const { state } = latest.current
    const picture = JSON.stringify(state)
    if (!force && picture === sent.current) return
    if (link.current.send({ from: 'host', kind: 'state', state })) sent.current = picture
  }, [])

  const code = room && room.game === game ? room.code : null
  useEffect(() => {
    if (!code) return
    const release = holdRoom(code, () => setHeld(true))
    return () => {
      release()
      setHeld(false)
    }
  }, [code])

  useEffect(() => {
    if (!code || !held) return
    const openedFor = latest.current.game
    const seen = new Map<string, number>()
    const count = () => {
      const limit = Date.now() - AUDIENCE_GONE_MS
      seen.forEach((at, phone) => { if (at < limit) seen.delete(phone) })
      setPhones(seen.size)
    }
    const opened = openRemoteLink(code, {
      onReady: () => publish(true),
      onMessage: (raw) => {
        const message = readAudienceMessage(raw)
        if (!message || (!seen.has(message.phone) && seen.size >= MAX_PHONES)) return
        const isNew = !seen.has(message.phone)
        seen.set(message.phone, Date.now())
        if (isNew) count()
        if (message.kind === 'hello') {
          publish(true)
          return
        }
        const { phone, participantId, tileId, value } = message
        const { question, participants } = latest.current.state
        const person = participants.find(({ id }) => id === participantId)
        const accepted = question?.tileId === tileId
          && (participantId === null || person !== undefined)
          && (!person?.teamId || person.teamId !== question.answeringTeamId)
        if (accepted) latest.current.onRate({ tileId, voter: participantId ?? phone, value })
        opened.send({ from: 'host', kind: 'rated', phone, tileId, value, accepted })
      },
    })
    link.current = opened
    const timer = window.setInterval(() => { count(); publish(true) }, AUDIENCE_BEAT_MS)
    return () => {
      window.clearInterval(timer)
      link.current = null
      sent.current = ''
      const now = latest.current.game
      if (now !== null && now !== openedFor) opened.send({ from: 'host', kind: 'bye' })
      opened.close()
      setPhones(0)
    }
  }, [code, held, publish])

  useEffect(() => {
    if (!room || game === null || room.game === game) return
    forgetRoom(STORAGE_KEYS.audienceRoom)
    setRoom(null)
  }, [game, room])

  useEffect(() => publish())

  const attending = useRef(false)
  attending.current = code !== null && held
  const start = useCallback(() => {
    if (latest.current.game !== null && !attending.current) setRoom(createRoom(latest.current.game, STORAGE_KEYS.audienceRoom))
  }, [])
  const stop = useCallback(() => {
    link.current?.send({ from: 'host', kind: 'bye' })
    forgetRoom(STORAGE_KEYS.audienceRoom)
    setRoom(null)
  }, [])

  return { room: held ? code : null, phones, start, stop }
}
