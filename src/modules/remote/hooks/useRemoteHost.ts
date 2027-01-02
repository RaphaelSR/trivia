import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createId } from '@/shared/utils/id'
import { readPhoneMessage, type RemoteCommand, type RemoteState } from '../domain/protocol'
import { openRemoteLink, type RemoteLink } from '../infrastructure/remote-link'
import { createRoom, forgetRoom, holdRoom, loadRoom } from '../infrastructure/remote-room'
import { subscribeStage } from '../application/stage'

/** Três sinais perdidos: o celular dormiu ou saiu. */
export const PHONE_GONE_MS = 13_000
const REMEMBERED_COMMANDS = 200

/** O retrato sem a versão, que é dada aqui. */
export type RemotePicture = Omit<RemoteState, 'version'>

type UseRemoteHostOptions = {
  /** A partida aberta; `null` enquanto ainda se decide qual será. */
  game: string | null
  buildState: () => RemotePicture
  /** Falso quando o pedido não vale mais para a tela atual. */
  execute: (command: RemoteCommand) => boolean
  onPhoneJoined: () => void
}

/** O relógio anda sozinho no celular: cada segundo não precisa de mensagem. */
const signature = (state: RemotePicture) =>
  JSON.stringify({ ...state, timer: state.timer && { ...state.timer, seconds: state.timer.running ? 0 : state.timer.seconds } })
/** O tempo acabar não invalida o toque em "Acertou" dado no mesmo instante. */
const moment = (state: RemotePicture) => JSON.stringify({ ...state, timer: null, theme: null })

const NOTHING_SHOWN = { signature: '', moment: '', version: '', sent: false }

/** O lado do notebook: recebe pedidos, decide e conta como ficou. */
export function useRemoteHost(options: UseRemoteHostOptions) {
  const { game } = options
  const [room, setRoom] = useState(loadRoom)
  const [held, setHeld] = useState(false)
  const [phones, setPhones] = useState(0)
  const latest = useRef(options)
  latest.current = options
  const link = useRef<RemoteLink | null>(null)
  const shown = useRef(NOTHING_SHOWN)

  const publish = useCallback((force = false) => {
    if (!link.current) return
    const picture = latest.current.buildState()
    const next = signature(picture)
    if (next !== shown.current.signature) {
      const now = moment(picture)
      shown.current = {
        signature: next,
        moment: now,
        version: now === shown.current.moment ? shown.current.version : createId('view'),
        sent: false,
      }
    }
    if (!force && shown.current.sent) return
    shown.current.sent = link.current.send({ from: 'host', kind: 'state', state: { ...picture, version: shown.current.version } })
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
    const known = new Set<string>()
    const answered = new Map<string, boolean>()
    const count = () => {
      const limit = Date.now() - PHONE_GONE_MS
      seen.forEach((at, phone) => { if (at < limit) seen.delete(phone) })
      setPhones(seen.size)
    }
    shown.current = NOTHING_SHOWN
    const opened = openRemoteLink(code, {
      onReady: () => publish(true),
      onMessage: (raw) => {
        const message = readPhoneMessage(raw)
        if (!message) return
        seen.set(message.phone, Date.now())
        count()
        if (!known.has(message.phone)) {
          known.add(message.phone)
          latest.current.onPhoneJoined()
        }
        if (message.kind === 'ping') {
          publish(true)
          return
        }
        // O celular repete o pedido até ouvir resposta; aqui ele só vale uma vez.
        let accepted = answered.get(message.id)
        if (accepted === undefined) {
          // A tela é redesenhada antes de ler o próximo pedido: dois celulares
          // tocando juntos não pontuam a mesma carta.
          accepted = message.seen === shown.current.version
            && flushSync(() => latest.current.execute(message.command))
          answered.set(message.id, accepted)
          if (answered.size > REMEMBERED_COMMANDS) answered.delete(answered.keys().next().value as string)
        }
        opened.send({ from: 'host', kind: 'ack', id: message.id, accepted })
        if (!accepted) publish(true)
      },
    })
    link.current = opened
    const timer = window.setInterval(count, 3000)
    const unsubscribe = subscribeStage(publish)
    return () => {
      unsubscribe()
      window.clearInterval(timer)
      link.current = null
      // Outra partida nesta tela: quem controlava a anterior não controla esta.
      const now = latest.current.game
      if (now !== null && now !== openedFor) opened.send({ from: 'host', kind: 'bye' })
      opened.close()
      setPhones(0)
    }
  }, [code, held, publish])

  useEffect(() => {
    if (!room || game === null || room.game === game) return
    forgetRoom()
    setRoom(null)
  }, [game, room])

  // Depois de cada mudança na tela, conta ao celular se algo que ele vê mudou.
  useEffect(() => publish())

  const attending = useRef(false)
  attending.current = code !== null && held
  const start = useCallback(() => {
    // Sala presa em outra aba: esta ganha um código só dela.
    if (latest.current.game !== null && !attending.current) setRoom(createRoom(latest.current.game))
  }, [])
  /** O código antigo deixa de valer; um novo só nasce quando alguém pedir. */
  const stop = useCallback(() => {
    link.current?.send({ from: 'host', kind: 'bye' })
    forgetRoom()
    setRoom(null)
  }, [])

  return { room: held ? code : null, phones, start, stop }
}
