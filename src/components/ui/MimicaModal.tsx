import { Ban, Check, ListOrdered, Minus, Percent, Plus, Users, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import { QuestionTimer } from '@/modules/control/components/QuestionTimer'
import { TurnOrderList } from '@/modules/control/components/TurnOrderList'
import {
  buildMimicaTurnSequence,
  getMimicaStartIndex,
  type MimicaOrderMode,
  type MimicaStartMode,
} from '@/modules/game/domain/mimica-turn-order'
import type { MimicaScore, TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import { readableOn } from '@/shared/theme/color'
import type { MimicaScoringMode } from '@/shared/types/game'
import { Button } from './Button'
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
  ) => void
}

/** Um segundo toque logo depois de pontuar é engano: a vez já é de outra pessoa. */
const DOUBLE_TAP_MS = 700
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
  const others = teams.filter(({ id }) => id !== activeTeam?.id)
  const half = Math.round(points / 2)
  const each = Math.round(points / teams.length)

  const score = (mode: MimicaScoringMode, value: number, targetTeamId?: string) => {
    const now = Date.now()
    if (!active || now < lockedUntil.current) return
    lockedUntil.current = now + DOUBLE_TAP_MS
    onScore(active.id, mode, targetTeamId, value, turnNumber, round)
  }

  const outcomes: Array<{ mode: MimicaScoringMode; icon: LucideIcon; label: string; hint: string; value: number; tone: string }> = [
    { mode: 'full-current', icon: Check, label: t('play:outcome.full'), hint: t('play:outcome.plus', { points }), value: points, tone: 'bg-good text-on-good hover:bg-good/90' },
    { mode: 'half-current', icon: Percent, label: t('play:outcome.half'), hint: t('play:outcome.plus', { points: half }), value: half, tone: 'bg-good/15 text-ink hover:bg-good/25' },
    { mode: 'everyone', icon: Users, label: t('mimica.everyone'), hint: t('mimica.each', { points: each }), value: each, tone: 'bg-raised text-ink hover:bg-line' },
    { mode: 'void', icon: Ban, label: t('play:outcome.none'), hint: t('play:outcome.noPoints'), value: 0, tone: 'bg-raised text-ink hover:bg-line' },
  ]

  const scoring = active ? (
    <div className="mx-auto grid w-full max-w-7xl gap-2">
      <div role="group" aria-label={t('play:question.outcomeLabel')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {outcomes.map(({ mode, icon: Icon, label, hint, value, tone }) => (
          <button
            key={mode}
            type="button"
            onClick={() => score(mode, value)}
            className={`pressable flex min-h-16 items-center justify-center gap-2.5 rounded-2xl px-3 py-2 lg:min-h-20 ${tone}`}
          >
            <Icon size={22} className="shrink-0" />
            <span className="text-left leading-tight">
              <span className="block font-bold lg:text-lg">{label}</span>
              <span className="block text-sm">{hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {others.length ? (
          <div role="group" aria-label={t('mimica.stolen')} className="flex flex-wrap items-center gap-2">
            <span className="text-soft max-sm:w-full">{t('mimica.stolen')}</span>
            {others.map((team) => (
              <Button key={team.id} variant="outline" onClick={() => score('steal', points, team.id)} className="max-w-full">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                <span className="truncate">{team.name}</span>
              </Button>
            ))}
          </div>
        ) : null}
        <div className="flex items-center gap-1 sm:ml-auto">
          <Button variant="ghost" size="icon" aria-label={t('mimica.decreasePoints')} disabled={points <= 10} onClick={() => setPoints(points - 10)}>
            <Minus size={18} />
          </Button>
          <span className="min-w-28 text-center font-semibold tabular-nums">{t('mimica.worth', { points })}</span>
          <Button variant="ghost" size="icon" aria-label={t('mimica.increasePoints')} disabled={points >= 500} onClick={() => setPoints(points + 10)}>
            <Plus size={18} />
          </Button>
        </div>
      </div>
    </div>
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
          <div className="mx-auto grid min-h-full max-w-7xl grid-rows-[1fr_auto] gap-4 lg:grid-cols-[1.7fr_1fr] lg:grid-rows-1">
            <div
              key={turnNumber}
              className="enter-rise flex min-w-0 flex-col items-center justify-center gap-3 rounded-3xl px-4 py-6 text-center"
              style={activeTeam ? { backgroundColor: activeTeam.color, color: readableOn(activeTeam.color) } : undefined}
            >
              {participantIdentities[active.id]?.avatarUrl ? (
                <ParticipantAvatar name={active.name} src={participantIdentities[active.id]?.avatarUrl} size={112} />
              ) : null}
              <p
                data-testid="mimica-active-participant"
                className="display-font max-w-full text-balance text-[clamp(3.5rem,10vw,11rem)] font-bold leading-none [overflow-wrap:anywhere]"
              >
                {active.name}
              </p>
              <p className="text-xl font-semibold sm:text-3xl">{activeTeam?.name}</p>
            </div>
            <div className="flex min-w-0 flex-col items-center justify-center gap-4 text-center">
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
