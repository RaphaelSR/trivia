import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { GameMode } from '@/shared/types/game'
import type { TriviaColumn, TriviaQuestionTile, TriviaSession } from '@/modules/trivia/types'
import { useTriviaSession } from '@/modules/trivia/hooks/useTriviaSession'
import { releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { findUndoTarget, undoLastMove } from '@/modules/game/domain/undo'
import { listCheckpoints } from '@/modules/game/infrastructure/session-checkpoint.service'
import { playSound } from '@/shared/services/audio.service'
import { emitThemeMoment } from '@/shared/theme/theme-moments'
import type { MimicaScoringMode } from '@/shared/types/game'
import { useTranslation } from '@/shared/i18n'
import type { PointDistribution } from '../types/control.types'

/** O segundo clique de um duplo clique cairia em um botão de pontos. */
const DOUBLE_TAP_MS = 400
const LAST_MOVE_TOAST = 'last-move'
const UNDONE_TOAST = 'move-undone'
export const ORDER_TOAST = 'order-changed'
export const dismissLastMove = () => {
  toast.dismiss(LAST_MOVE_TOAST)
  toast.dismiss(UNDONE_TOAST)
  toast.dismiss(ORDER_TOAST)
}

/** O que acontece durante a rodada: abrir carta, pontuar, sortear e desfazer. */
export function useGamePlay(gameMode: GameMode) {
  const { t } = useTranslation(['play', 'control', 'common'])
  const {
    session,
    orderedTeams,
    participants,
    activeTeam,
    activeParticipant,
    updateTileState,
    awardTile,
    voidQuestion,
    awardMimicaPoints,
    advanceTurn,
    restoreSession,
  } = useTriviaSession()

  // Estados antes de cada jogada. Na demo é a única memória; nas partidas
  // salvas, os pontos de retorno cobrem também o que veio antes de recarregar.
  const pastRef = useRef<TriviaSession[]>([])
  const previousRef = useRef(session)
  const sessionRef = useRef(session)
  sessionRef.current = session
  useEffect(() => {
    const previous = previousRef.current
    previousRef.current = session
    if (previous.id !== session.id) {
      pastRef.current = []
    } else if ((session.eventLog?.length ?? 0) > (previous.eventLog?.length ?? 0)) {
      pastRef.current = [...pastRef.current, releaseActiveTiles(previous)]
    }
  }, [session])

  const undo = () => {
    const current = sessionRef.current
    const target = findUndoTarget(current, [
      ...pastRef.current,
      ...(gameMode === 'demo' ? [] : listCheckpoints(current.id).map((checkpoint) => checkpoint.session)),
    ])
    dismissLastMove()
    if (!target) {
      toast.info(t('undo.nothing'))
      return
    }
    setSelectedIds(null)
    restoreSession(undoLastMove(current, target))
    toast.success(t('undo.done'), { id: UNDONE_TOAST })
  }

  const announce = (message: string, position?: 'top-center') => toast.success(message, {
    id: LAST_MOVE_TOAST,
    duration: 7000,
    position,
    action: { label: t('actions.undo'), onClick: undo },
  })

  const openedAtRef = useRef(0)
  const [selectedIds, setSelectedIds] = useState<{ tileId: string; columnId: string } | null>(null)
  const selected = useMemo(() => {
    const column = session.board.find(({ id }) => id === selectedIds?.columnId)
    const tile = column?.tiles.find(({ id }) => id === selectedIds?.tileId)
    return column && tile ? { column, tile } : null
  }, [selectedIds, session.board])

  const openCard = (tile: TriviaQuestionTile, column: TriviaColumn) => {
    dismissLastMove()
    openedAtRef.current = Date.now()
    emitThemeMoment('card-open')
    updateTileState(tile.id, 'active')
    setSelectedIds({ tileId: tile.id, columnId: column.id })
  }

  const closeCard = () => {
    if (selected) updateTileState(selected.tile.id, 'available')
    setSelectedIds(null)
  }

  const drawCard = () => {
    const available = session.board.flatMap((column) => (
      column.tiles.filter((tile) => tile.state === 'available').map((tile) => ({ tile, column }))
    ))
    const drawn = available[Math.floor(Math.random() * available.length)]
    if (drawn) openCard(drawn.tile, drawn.column)
    else toast.info(t('control:dashboard.notifications.noAvailableCards'))
  }

  const score = (distributions: PointDistribution[]) => {
    if (Date.now() - openedAtRef.current < DOUBLE_TAP_MS) return
    if (!selected || !activeParticipant) {
      toast.info(t('control:dashboard.notifications.noScoringContext'))
      return
    }
    if (distributions.length === 0) {
      voidQuestion(selected.tile.id, activeParticipant.id, activeParticipant.teamId ?? activeTeam?.id ?? '')
      playSound('wrong')
      emitThemeMoment('wrong')
      announce(t('question.voided'))
    } else {
      awardTile(selected.tile.id, distributions, activeParticipant.id)
      const outcome = distributions.some(({ teamId }) => teamId === activeTeam?.id) ? 'correct' : 'wrong'
      playSound(outcome)
      emitThemeMoment(outcome)
      announce(distributions.map(({ teamId, participantId, points }) => t('question.awarded', {
        points,
        recipient: participants.find(({ id }) => id === participantId)?.name
          ?? orderedTeams.find(({ id }) => id === teamId)?.name
          ?? '',
      })).join(' · '))
    }
    advanceTurn()
    setSelectedIds(null)
  }

  const scoreMimica = (
    participantId: string,
    mode: MimicaScoringMode,
    targetTeamId: string | undefined,
    points: number,
    turnNumber: number,
    roundNumber: number,
  ) => {
    const performer = participants.find(({ id }) => id === participantId)
    const team = orderedTeams.find(({ id }) => id === performer?.teamId)
    if (!team) {
      toast.error(t('control:dashboard.notifications.noMimicaParticipant'))
      return
    }
    const award = (teamId: string, value: number, target?: string) =>
      awardMimicaPoints(participantId, teamId, value, turnNumber, roundNumber, mode, target)
    const amount = t('common:entities.point', { count: points })
    // Embaixo ficam os botões de pontuar a próxima mímica.
    const announceMimica = (message: string) => announce(message, 'top-center')
    emitThemeMoment(mode === 'void' ? 'wrong' : 'correct')

    switch (mode) {
      case 'full-current':
      case 'half-current':
        award(team.id, points)
        announceMimica(t('control:dashboard.notifications.mimicaPoints', { points: amount, team: team.name }))
        break
      case 'steal': {
        const target = orderedTeams.find(({ id }) => id === targetTeamId)
        if (!target) return
        award(target.id, points, target.id)
        announceMimica(t('control:dashboard.notifications.mimicaTransferred', { points: amount, team: target.name }))
        break
      }
      case 'everyone':
        orderedTeams.forEach(({ id }) => award(id, points))
        announceMimica(t('control:dashboard.notifications.mimicaEveryone', { points: amount }))
        break
      case 'void':
        award(team.id, 0)
        announceMimica(t('control:dashboard.notifications.mimicaVoid'))
        break
    }
  }

  return {
    selected,
    openCard,
    closeCard,
    drawCard,
    score,
    scoreMimica,
    undo,
    canUndo: (session.eventLog?.length ?? 0) > 0,
  }
}
