import { toast } from 'sonner'
import type { useGamePlay } from '@/modules/control/hooks/useGamePlay'
import type { DialogId, PointDistribution } from '@/modules/control/types/control.types'
import type { TriviaParticipant, TriviaSession, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { filmColor } from '@/shared/theme/interface-tokens'
import type { ThemeMode } from '@/shared/types/game'
import { getStage } from '../application/stage'
import { countMimicaPlays } from '@/modules/game/domain/scoring'
import type { RemoteCommand, RemoteScreen } from '../domain/protocol'
import { useRemoteHost, type RemotePicture } from './useRemoteHost'

/** Janelas só de leitura: uma jogada pelo celular pode fechá-las. */
const PASSIVE: readonly DialogId[] = ['menu', 'scoreboard', 'help', 'rules', 'remote', 'audience']

type UseRemoteHostingOptions = {
  /** A partida aberta; `null` enquanto ainda se decide qual será. */
  game: string | null
  /** Há uma decisão ou edição aberta no notebook. */
  blocked: boolean
  dialog: DialogId | null
  setDialog: (dialog: DialogId | null) => void
  theme: ThemeMode
  session: TriviaSession
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  activeTeam: TriviaTeam | null
  activeParticipant: TriviaParticipant | null
  nextParticipant: TriviaParticipant | null
  play: ReturnType<typeof useGamePlay>
}

/** Liga a partida do notebook ao celular de quem conduz. */
export function useRemoteHosting({
  game,
  blocked,
  dialog,
  setDialog,
  theme,
  session,
  teams,
  participants,
  activeTeam,
  activeParticipant,
  nextParticipant,
  play,
}: UseRemoteHostingOptions) {
  const { t } = useTranslation('remote')

  const screen = (): RemoteScreen => {
    if (blocked || getStage().editing) return 'busy'
    if (play.selected) return 'question'
    if (dialog === 'mimica' || dialog === 'end') return dialog
    return dialog === null || PASSIVE.includes(dialog) ? 'board' : 'busy'
  }

  const buildState = (): RemotePicture => {
    const { answer, timer, mimica } = getStage()
    const current = screen()
    return {
      screen: current,
      theme,
      teams: teams.map(({ id, name, color }) => ({ id, name, color })),
      participants: participants.map(({ id, name, role, teamId }) => ({ id, name, role, teamId })),
      activeParticipantId: activeParticipant?.id ?? null,
      activeTeamId: activeTeam?.id ?? null,
      nextParticipantId: nextParticipant?.id ?? null,
      board: session.board.map((column, index) => ({
        id: column.id,
        film: column.film,
        color: filmColor(column.theme?.primary, index),
        tiles: column.tiles.map(({ id, points, state }) => ({ id, points, state })),
      })),
      drawing: play.litTileId !== null,
      moves: session.eventLog?.length ?? 0,
      plays: countMimicaPlays(session.mimicaScores),
      question: current === 'question' && play.selected ? {
        tileId: play.selected.tile.id,
        text: play.selected.tile.question,
        answer: play.selected.tile.answer,
        answerVisible: answer?.visible ?? false,
        ...(play.bonus ? { bonus: play.bonus } : {}),
      } : null,
      timer: timer && (current === 'question' || current === 'mimica')
        ? { seconds: timer.seconds, running: timer.running }
        : null,
      mimica: current === 'mimica' && mimica ? {
        participantId: mimica.participantId,
        teamId: mimica.teamId,
        nextParticipantId: mimica.nextParticipantId,
        points: mimica.points,
      } : null,
    }
  }

  const canAward = (distributions: PointDistribution[]) => distributions.every(({ teamId, participantId }) => (
    teams.some(({ id }) => id === teamId)
    && (participantId === undefined || participants.some((person) => person.id === participantId && person.teamId === teamId))
  ))

  const execute = (command: RemoteCommand): boolean => {
    const { answer, timer, mimica } = getStage()
    const current = screen()
    const isOpen = (tileId: string) => current === 'question' && play.selected?.tile.id === tileId

    switch (command.type) {
      case 'draw':
        if (current !== 'board') return false
        setDialog(null)
        play.drawCard()
        return true
      case 'open': {
        const column = session.board.find(({ tiles }) => tiles.some(({ id }) => id === command.tileId))
        const tile = column?.tiles.find(({ id }) => id === command.tileId)
        if (current !== 'board' || !column || tile?.state !== 'available') return false
        setDialog(null)
        play.openCard(tile, column)
        return true
      }
      case 'close':
        if (!isOpen(command.tileId)) return false
        play.closeCard()
        return true
      case 'answer':
        if (!isOpen(command.tileId) || !answer) return false
        answer.show(command.visible)
        return true
      case 'bonus':
        if (!isOpen(command.tileId) || !play.bonus) return false
        play.setBonusActive(command.active)
        return true
      case 'score':
        if (!isOpen(command.tileId) || !canAward(command.distributions)) return false
        return play.score(command.distributions)
      case 'timer':
        if (!timer || (current !== 'question' && current !== 'mimica')) return false
        if (command.action === 'reset') timer.reset()
        else timer.run(command.action === 'start')
        return true
      case 'undo':
        if ((current !== 'board' && current !== 'mimica') || !play.canUndo) return false
        return play.undo()
      case 'mimica':
        if (current !== 'board' && current !== 'end') return false
        setDialog('mimica')
        return true
      case 'mimica-points':
        if (current !== 'mimica' || !mimica) return false
        mimica.setPoints(command.points)
        return true
      case 'mimica-score':
        if (current !== 'mimica' || !mimica) return false
        if (command.mode === 'steal' && (command.targetTeamId === mimica.teamId || !teams.some(({ id }) => id === command.targetTeamId))) return false
        return mimica.score(command.mode, command.targetTeamId)
      // A confirmação acontece no celular de quem conduz.
      case 'final':
        if (current !== 'board' && current !== 'mimica') return false
        setDialog('end')
        return true
      case 'board':
        if (current !== 'mimica' && current !== 'end') return false
        setDialog(null)
        return true
    }
  }

  return useRemoteHost({
    game,
    buildState,
    execute,
    onPhoneJoined: () => {
      toast.success(t('host.joined'), { id: 'remote-joined' })
      // O código sai da TV assim que o celular de quem conduz entra.
      if (dialog === 'remote') setDialog(null)
    },
  })
}
