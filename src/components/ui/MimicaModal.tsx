import { ListOrdered } from 'lucide-react'
import { useRef, useState } from 'react'
import { useStagePart } from '@/modules/remote/application/stage'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import { QuestionTimer } from '@/modules/control/components/QuestionTimer'
import { TurnOrderList } from '@/modules/control/components/TurnOrderList'
import {
  buildMimicaTurnSequence,
  getMimicaStartIndex,
  type MimicaOrderMode,
  type MimicaStartMode,
} from '@/modules/game/domain/mimica-turn-order'
import { calculateMimicaPoints } from '@/modules/game/domain/scoring'
import type { MimicaScore, TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import type { MimicaScoringMode } from '@/shared/types/game'
import { Button } from './Button'
import { MimicaScoring } from './MimicaScoring'
import { Modal } from './Modal'

type MimicaModalProps = {
  isOpen: boolean
  onClose: () => void
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  /** Mímicas já pontuadas: a vez continua depois da última. */
  mimicaScores?: MimicaScore[]
  triviaActiveParticipantId: string | null
  triviaActiveTurnIndex: number
  participantIdentities?: Record<string, ParticipantIdentity>
  onScore: (
    participantId: string,
    mode: MimicaScoringMode,
    targetTeamId: string | undefined,
    points: number,
    turnNumber: number,
    roundNumber: number,
  ) => boolean | void
}

/** Um segundo toque logo depois de pontuar é engano: a vez já é de outra pessoa. */
const DOUBLE_TAP_MS = 700

/** O maior tamanho em que a palavra mais longa cabe inteira e o nome não passa da altura. */
function nameSize(name: string): string {
  const longestWord = Math.max(4, ...name.split(/\s+/).map((word) => word.length))
  const lines = Math.max(Math.ceil(name.length / 12), Math.min(2, name.trim().split(/\s+/).length))
  return `clamp(1.5rem, min(11rem, ${Math.round(100 / (longestWord * 0.66))}cqw, calc((100dvh - 27rem) / ${lines})), 11rem)`
}
const DEFAULT_POINTS = 50
const DEFAULT_SECONDS = 60

function turnAfter(last: MimicaScore, sequence: string[]) {
  const recorded = (last.turnNumber - 1) % sequence.length
  const played = sequence[recorded] === last.participantId ? recorded : sequence.indexOf(last.participantId)
  return played + 1 < sequence.length
    ? { index: played + 1, round: last.roundNumber }
    : { index: 0, round: last.roundNumber + 1 }
}

export function MimicaModal({
  isOpen,
  onClose,
  teams,
  participants,
  mimicaScores = [],
  triviaActiveParticipantId,
  triviaActiveTurnIndex,
  participantIdentities = {},
  onScore,
}: MimicaModalProps) {
  const { t } = useTranslation(['game', 'play'])
  const [points, setPoints] = useState(DEFAULT_POINTS)
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS)
  const [orderOpen, setOrderOpen] = useState(false)
  const lockedUntil = useRef(0)

  const roster = JSON.stringify([
    teams.map(({ id, order, members }) => [id, order, members]),
    participants.map(({ id }) => id),
  ])
  const arrange = (mode: MimicaOrderMode) => ({
    mode,
    roster,
    sequence: buildMimicaTurnSequence(teams, participants, mode),
  })
  const [savedOrder, setOrder] = useState(() => arrange('alternate'))
  let order = savedOrder
  if (order.roster !== roster) {
    order = arrange(order.mode)
    setOrder(order)
  }
  const { mode: orderMode, sequence } = order

  // O ponto de partida vale até a próxima mímica pontuada. Daí em diante a vez
  // vem do registro, então fechar, recarregar ou desfazer não perde o lugar.
  const last = mimicaScores.at(-1)
  const [start, setStart] = useState<{ mode: MimicaStartMode; after?: string }>({ mode: 'continue' })
  const { index, round } = last && last.id !== start.after && sequence.length
    ? turnAfter(last, sequence)
    : {
        index: getMimicaStartIndex(sequence, start.mode, triviaActiveParticipantId, triviaActiveTurnIndex),
        round: 1,
      }
  const turnNumber = (round - 1) * sequence.length + index + 1

  const find = (id: string | undefined) => participants.find((participant) => participant.id === id)
  const active = find(sequence[index])
  const next = find(sequence[(index + 1) % sequence.length])
  const activeTeam = teams.find(({ id }) => id === active?.teamId)

  /** Falso quando o toque não valeu. */
  const score = (mode: MimicaScoringMode, targetTeamId?: string): boolean => {
    const now = Date.now()
    if (!active || now < lockedUntil.current) return false
    lockedUntil.current = now + DOUBLE_TAP_MS
    return onScore(active.id, mode, targetTeamId, calculateMimicaPoints(points, mode, teams.length), turnNumber, round) !== false
  }
  useStagePart('mimica', isOpen && active ? {
    participantId: active.id,
    teamId: activeTeam?.id ?? null,
    nextParticipantId: next?.id ?? null,
    points,
    setPoints,
    score,
  } : null)
  useStagePart('editing', isOpen && orderOpen ? true : null)

  const scoring = active ? (
    <MimicaScoring points={points} teams={teams} activeTeamId={activeTeam?.id ?? null} onPoints={setPoints} onScore={score} />
  ) : undefined

  return (
    <>
      <Modal
        isOpen={isOpen}
        title={t('mimica.title')}
        onClose={onClose}
        placement="full"
        footer={scoring}
        headerExtra={active ? (
          <Button variant="ghost" onClick={() => setOrderOpen(true)}>
            <ListOrdered size={20} />{t('mimica.order')}
          </Button>
        ) : undefined}
      >
        {active ? (
          <div className="mx-auto grid min-h-full max-w-7xl grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto] gap-4 lg:grid-cols-[1.7fr_1fr] lg:grid-rows-1 [@media(max-height:600px)]:gap-2 [@media(max-height:480px)_and_(min-width:560px)]:grid-cols-[1.7fr_1fr] [@media(max-height:480px)_and_(min-width:560px)]:grid-rows-1">
            <div
              key={turnNumber}
              className="enter-rise flex min-w-0 flex-col items-center justify-center gap-3 rounded-3xl px-4 py-6 text-center [container-type:inline-size] [@media(max-height:600px)]:gap-0 [@media(max-height:600px)]:py-2"
              style={activeTeam ? { backgroundColor: activeTeam.color, color: readableOn(activeTeam.color) } : undefined}
            >
              {participantIdentities[active.id]?.avatarUrl ? (
                <ParticipantAvatar name={active.name} src={participantIdentities[active.id]?.avatarUrl} size={112} />
              ) : null}
              <p
                data-testid="mimica-active-participant"
                className="display-font max-w-full text-balance font-bold leading-none [overflow-wrap:anywhere]"
                style={{ fontSize: nameSize(active.name) }}
              >
                {active.name}
              </p>
              <p className="max-w-full truncate text-xl font-semibold sm:text-3xl [@media(max-height:600px)]:text-base">{activeTeam?.name}</p>
            </div>
            <div className="flex min-w-0 flex-col items-center justify-center gap-4 text-center [@media(max-height:600px)]:gap-1">
              <QuestionTimer key={turnNumber} large initialSeconds={seconds} onTimeEdit={setSeconds} />
              <div>
                {next ? <p className="text-lg font-semibold sm:text-xl">{t('mimica.next', { name: next.name })}</p> : null}
                <p className="text-soft">{t('mimica.round', { round, turn: index + 1, total: sequence.length })}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="py-16 text-center text-lg text-soft">{t('mimica.empty')}</p>
        )}
      </Modal>

      <Modal
        isOpen={isOpen && orderOpen}
        title={t('mimica.orderTitle')}
        onClose={() => setOrderOpen(false)}
        placement="side"
        footer={(['continue', 'restart'] as const).map((mode) => (
          <Button key={mode} variant="outline" className="w-full" onClick={() => setStart({ mode, after: last?.id })}>
            {t(`mimica.start.${mode}`)}
          </Button>
        ))}
      >
        <div role="group" aria-label={t('mimica.orderTitle')} className="mb-4 grid gap-1 rounded-xl bg-raised p-1">
          {(['alternate', 'team-shuffle', 'shuffle'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={orderMode === mode}
              onClick={() => {
                // Alternar já em uso não tem o que mudar; embaralhar de novo, sim.
                if (mode === orderMode && mode === 'alternate') return
                setOrder(arrange(mode))
                setStart({ mode: start.mode, after: last?.id })
              }}
              className={`pressable min-h-11 rounded-lg px-3 font-semibold ${orderMode === mode ? 'bg-accent text-on-accent' : 'text-soft hover:text-ink'}`}
            >
              {t(`mimica.organize.${mode}`)}
            </button>
          ))}
        </div>
        <TurnOrderList
          teams={teams}
          participants={participants}
          turnSequence={[...sequence.slice(index), ...sequence.slice(0, index)]}
          activeTurnIndex={0}
        />
      </Modal>
    </>
  )
}
