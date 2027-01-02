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
import { usePace } from '@/hooks/usePace'
import type { MimicaScoringMode } from '@/shared/types/game'
import { useTranslation } from '@/shared/i18n'
import { isDoubleCard } from '@/modules/game/domain/double-cards'
import type { FinalBet } from '@/modules/game/domain/final-bet'
import { getDrawBonus } from '@/modules/game/domain/draw-bonus'
import type { CardBonus, PointDistribution } from '../types/control.types'
import { useCardDraw } from './useCardDraw'
import { useTurnBeat } from './useTurnBeat'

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
    nextParticipant,
    updateTileState,
    awardTile,
    voidQuestion,
    awardMimicaPoints,
    advanceTurn,
    restoreSession,
    playFinalBet,
  } = useTriviaSession()
  const pace = usePace()
  const { beat, startBeat, finishBeat } = useTurnBeat(pace)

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

  /** Falso quando não há para onde voltar. */
  const undo = (): boolean => {
    const current = sessionRef.current
    // Do mais recente para o mais antigo: zerar os pontos deixa dois momentos com
    // o mesmo histórico, e só o mais novo vale.
    const target = findUndoTarget(current, [
      ...[...pastRef.current].reverse(),
      ...(gameMode === 'demo' ? [] : listCheckpoints(current.id).map((checkpoint) => checkpoint.session)),
    ])
    dismissLastMove()
    cancelDraw()
    finishBeat()
    if (!target) {
      toast.info(t('undo.nothing'))
      return false
    }
    setSelectedIds(null)
    restoreSession(undoLastMove(current, target))
    toast.success(t('undo.done'), { id: UNDONE_TOAST })
    return true
  }

  const [scoresVisible, setScoresVisible] = useState(true)
  /** Com o placar escondido, o aviso confirma a jogada sem contar quem ganhou o quê. */
  const announce = (message: string, position?: 'top-center') => toast.success(scoresVisible ? message : t('score.noted'), {
    id: LAST_MOVE_TOAST,
    duration: 7000,
    position,
    action: { label: t('actions.undo'), onClick: () => { undo() } },
  })

  const openedAtRef = useRef(0)
  const [openedFrom, setOpenedFrom] = useState<DOMRect | null>(null)
  const [selectedIds, setSelectedIds] = useState<{ tileId: string; columnId: string } | null>(null)
  const selected = useMemo(() => {
    const column = session.board.find(({ id }) => id === selectedIds?.columnId)
    const tile = column?.tiles.find(({ id }) => id === selectedIds?.tileId)
    return column && tile ? { column, tile } : null
  }, [selectedIds, session.board])

  /** Carta sorteada e carta em dobro somam o que valem a mais. */
  const [bonus, setBonus] = useState<CardBonus | null>(null)
  const setBonusActive = (active: boolean) => setBonus((current) => current && { ...current, active })

  const { litTileId, draw, cancelDraw } = useCardDraw(pace, (tileId) => {
    const column = sessionRef.current.board.find(({ tiles }) => tiles.some(({ id }) => id === tileId))
    const tile = column?.tiles.find(({ id }) => id === tileId)
    if (column && tile?.state === 'available') showCard(tile, column, getDrawBonus(sessionRef.current))
  })

  const showCard = (tile: TriviaQuestionTile, column: TriviaColumn, bonusPoints: number) => {
    dismissLastMove()
    cancelDraw()
    finishBeat()
    openedAtRef.current = Date.now()
    const card = [...document.querySelectorAll<HTMLElement>('[data-tile-id]')].find(({ dataset }) => dataset.tileId === tile.id)
    const place = card?.getBoundingClientRect()
    setOpenedFrom(pace === 'bold' ? place ?? null : null)
    emitThemeMoment('card-open', place && { x: place.left + place.width / 2, y: place.top + place.height / 2 })
    updateTileState(tile.id, 'active')
    const double = isDoubleCard(sessionRef.current, tile.id)
    const extra = bonusPoints + (double ? tile.points : 0)
    setBonus(extra ? { points: extra, active: true, ...(double ? { double } : {}) } : null)
    setSelectedIds({ tileId: tile.id, columnId: column.id })
  }
  const openCard = (tile: TriviaQuestionTile, column: TriviaColumn) => showCard(tile, column, 0)

  const closeCard = () => {
    if (selected) updateTileState(selected.tile.id, 'available')
    setSelectedIds(null)
  }

  const drawCard = () => {
    finishBeat()
    const available = session.board.flatMap(({ tiles }) => tiles.filter(({ state }) => state === 'available').map(({ id }) => id))
    if (available.length) draw(available)
    else toast.info(t('control:dashboard.notifications.noAvailableCards'))
  }

  /** Falso quando o toque não valeu. */
  const score = (distributions: PointDistribution[]): boolean => {
    if (!openedAtRef.current || Date.now() - openedAtRef.current < DOUBLE_TAP_MS) return false
    if (!selected || !activeParticipant) {
      toast.info(t('control:dashboard.notifications.noScoringContext'))
      return false
    }
    // Cada carta aberta pontua uma vez só.
    openedAtRef.current = 0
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
    startBeat({
      tileId: selected.tile.id,
      gains: distributions.map(({ teamId, points }) => ({ teamId, points })),
      before: {
        participant: activeParticipant,
        team: activeTeam,
        next: nextParticipant,
        scores: Object.fromEntries(orderedTeams.map(({ id, score: total }) => [id, total])),
      },
    })
    advanceTurn()
    setSelectedIds(null)
    return true
  }

  const scoreMimica = (
    participantId: string,
    mode: MimicaScoringMode,
    targetTeamId: string | undefined,
    points: number,
    turnNumber: number,
    roundNumber: number,
  ): boolean => {
    const performer = participants.find(({ id }) => id === participantId)
    const team = orderedTeams.find(({ id }) => id === performer?.teamId)
    if (!team) {
      toast.error(t('control:dashboard.notifications.noMimicaParticipant'))
      return false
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
        if (!target) return false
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
    return true
  }

  const closeBet = (bet: FinalBet) => {
    playFinalBet(bet)
    emitThemeMoment(bet.bets.some(({ correct }) => correct) ? 'correct' : 'wrong')
    announce(t('bet.done'))
  }

  return {
    closeBet,
    scoresVisible,
    setScoresVisible,
    selected,
    bonus,
    setBonusActive,
    openedFrom,
    beat,
    litTileId,
    cancelDraw,
    openCard,
    closeCard,
    drawCard,
    score,
    scoreMimica,
    undo,
    canUndo: (session.eventLog?.length ?? 0) > 0,
  }
}
