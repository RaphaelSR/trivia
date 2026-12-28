import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { canResumeWithoutAsking, needsSetup } from '@/modules/game/domain/session-start'
import type { TriviaSession } from '@/modules/trivia/types'
import type { GameMode } from '@/shared/types/game'
import type { SessionStartCandidate, useSessionStartup } from '@/modules/game/application/useSessionStartup'
import type { useGameSwitching } from './useGameSwitching'

/** O que a pessoa pediu na tela inicial. Sem pedido, continua de onde parou. */
export type StartIntent = { start?: 'continue' | 'new' } | null

type UseGameStartOptions = {
  gameMode: GameMode
  session: TriviaSession
  startup: ReturnType<typeof useSessionStartup>
  switching: ReturnType<typeof useGameSwitching>
}

const versionOf = (candidate: SessionStartCandidate | null) => candidate && {
  session: candidate.record.session,
  updatedAt: candidate.record.metadata.lastModified,
}

/** Decide se dá para abrir direto, se é preciso perguntar ou preparar a partida. */
export function useGameStart({ gameMode, session, startup, switching }: UseGameStartOptions) {
  const navigate = useNavigate()
  const location = useLocation()
  const intentRef = useRef((location.state as StartIntent)?.start)
  const [settingUp, setSettingUp] = useState(false)

  const isNew = intentRef.current === 'new'
  const resumable = canResumeWithoutAsking(versionOf(startup.activeDevice), versionOf(startup.activeCloud))
  const automatic = startup.status === 'decision' && (isNew || resumable)

  useLayoutEffect(() => {
    if (startup.status === 'checking') return
    // O pedido vale uma vez: recarregar a página não cria outra partida.
    intentRef.current = undefined
    if (location.state) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
    if (!automatic) return
    if (isNew) switching.startFresh()
    else if (startup.activeDevice) switching.choose(startup.activeDevice)
    // Só a mudança de situação decide; as funções mudam a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startup.status])

  useLayoutEffect(() => {
    if (startup.status !== 'resolved') return
    setSettingUp(gameMode !== 'demo' && needsSetup(session))
    // Reavaliado ao trocar de partida, não a cada edição.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameMode, session.id, startup.status])

  return { settingUp, setSettingUp, automatic }
}
