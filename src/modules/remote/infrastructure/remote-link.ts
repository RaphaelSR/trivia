import { RealtimeClient } from '@supabase/supabase-js'
import { getSupabaseRealtimeConfig } from '@/shared/services/supabase.client'
import { readViteEnv } from '@/shared/services/vite-env'
import type { RemoteMessage } from '../domain/protocol'

export type RemoteLink = {
  /** Falso quando ainda não há conexão: quem chama decide se tenta de novo. */
  send: (message: RemoteMessage) => boolean
  close: () => void
}

type LinkHandlers = {
  onMessage: (message: unknown) => void
  onReady: () => void
}

const EVENT = 'remote'
const topic = (room: string) => `trivia-remote-${room}`

/** Em desenvolvimento sem Supabase, duas abas do mesmo navegador conversam entre si. */
const canUseTabs = () => Boolean(readViteEnv('DEV')) && typeof BroadcastChannel !== 'undefined'

export const isRemoteAvailable = (): boolean => getSupabaseRealtimeConfig() !== null || canUseTabs()

/**
 * Canal entre o notebook e os celulares. Usa o Broadcast do Supabase: as mensagens
 * passam, nada é gravado. A conexão é própria e anônima, separada da conta.
 */
export function openRemoteLink(room: string, { onMessage, onReady }: LinkHandlers): RemoteLink {
  const config = getSupabaseRealtimeConfig()
  if (!config) return openTabLink(room, { onMessage, onReady })

  const client = new RealtimeClient(config.url, {
    params: { apikey: config.anonKey },
    accessToken: async () => config.anonKey,
  })
  const channel = client.channel(topic(room), { config: { broadcast: { self: false } } })
  let ready = false
  let closed = false
  channel
    .on('broadcast', { event: EVENT }, ({ payload }) => {
      if (!closed) onMessage(payload)
    })
    .subscribe((status) => {
      ready = status === 'SUBSCRIBED'
      if (ready && !closed) onReady()
    })

  return {
    send: (message) => {
      if (!ready || closed) return false
      void channel.send({ type: 'broadcast', event: EVENT, payload: message })
      return true
    },
    close: () => {
      closed = true
      // Dá tempo de a última mensagem sair.
      window.setTimeout(() => { void client.disconnect() }, 200)
    },
  }
}

function openTabLink(room: string, { onMessage, onReady }: LinkHandlers): RemoteLink {
  const channel = new BroadcastChannel(topic(room))
  let closed = false
  channel.onmessage = ({ data }) => onMessage(data)
  queueMicrotask(() => {
    if (!closed) onReady()
  })
  return {
    send: (message) => {
      if (closed) return false
      channel.postMessage(message)
      return true
    },
    close: () => {
      closed = true
      channel.close()
    },
  }
}
