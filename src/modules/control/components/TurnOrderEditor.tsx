import { ArrowDown, ArrowUp, UserMinus, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal'
import { Modal } from '@/components/ui/Modal'
import { insertTurn, moveTurn, removePlayer, removeTurn, repeatsTeam } from '@/modules/game/domain/turn-order-edit'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'

type TurnOrderEditorProps = {
  teams: TriviaTeam[]
  participants: TriviaParticipant[]
  turnSequence: string[]
  activeTurnIndex: number
  onCancel: () => void
  onSave: (upcoming: string[]) => void
}

/** Rascunho das próximas jogadas. Nada vale antes de confirmar. */
export function TurnOrderEditor({ teams, participants, turnSequence, activeTurnIndex, onCancel, onSave }: TurnOrderEditorProps) {
  const { t } = useTranslation(['play', 'common'])
  const original = useMemo(() => turnSequence.slice(activeTurnIndex), [activeTurnIndex, turnSequence])
  const roster = useMemo(() => ({
    teams,
    participants,
    past: turnSequence.slice(0, activeTurnIndex),
  }), [activeTurnIndex, participants, teams, turnSequence])
  const [upcoming, setUpcoming] = useState(original)
  const [player, setPlayer] = useState('')
  const [asking, setAsking] = useState<'save' | 'discard' | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const focusRef = useRef<string | null>(null)

  const nameOf = (id: string | undefined) => participants.find((participant) => participant.id === id)?.name ?? ''
  const firstChange = upcoming.findIndex((id, index) => id !== original[index])
  const changed = firstChange !== -1

  // O foco acompanha a jogada que mudou de lugar.
  useEffect(() => {
    if (!focusRef.current) return
    const [position, direction] = focusRef.current.split(':')
    focusRef.current = null
    const buttons = listRef.current?.children[Number(position)]?.querySelectorAll<HTMLButtonElement>('[data-move]')
    const enabled = [...(buttons ?? [])].filter(({ disabled }) => !disabled)
    ;(enabled.find(({ dataset }) => dataset.move === direction) ?? enabled[0])?.focus()
  }, [upcoming])

  const move = (index: number, step: -1 | 1) => {
    focusRef.current = `${index + step}:${step}`
    setAnnouncement(t('order.moved', { name: nameOf(upcoming[index]), position: activeTurnIndex + index + step + 1 }))
    setUpcoming(moveTurn(upcoming, index, index + step))
  }

  const playerOptions = teams.map((team) => (
    <optgroup key={team.id} label={team.name}>
      {team.members.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
    </optgroup>
  ))

  return (
    <>
      <Modal
        isOpen
        title={t('order.editing')}
        onClose={() => changed ? setAsking('discard') : onCancel()}
        footer={(
          <>
            <Button variant="ghost" onClick={() => changed ? setAsking('discard') : onCancel()}>{t('common:actions.cancel')}</Button>
            <Button disabled={!changed} onClick={() => setAsking('save')}>{t('order.save')}</Button>
          </>
        )}
      >
        <p className="mb-3 text-sm text-soft">{t('order.editHint')}</p>
        <div className="mb-4 flex flex-wrap gap-2 rounded-2xl bg-raised p-2">
          <select
            aria-label={t('order.choosePlayer')}
            value={player}
            onChange={(event) => setPlayer(event.target.value)}
            className="field min-w-36 flex-1 max-sm:basis-full"
          >
            <option value="">{t('order.choosePlayer')}</option>
            {playerOptions}
          </select>
          <Button
            variant="secondary"
            size="sm"
            className="max-sm:flex-1"
            disabled={!player || upcoming.length < 2}
            onClick={() => setUpcoming(insertTurn(upcoming, 1, player))}
          >
            <UserPlus size={18} />{t('order.playNext')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="max-sm:flex-1"
            disabled={!player || !upcoming.includes(player)}
            onClick={() => setUpcoming(removePlayer(upcoming, player, roster))}
          >
            <UserMinus size={18} />{t('order.leave')}
          </Button>
        </div>
        <p role="status" className="sr-only">{announcement}</p>
        <ol ref={listRef} className="grid gap-1">
          {upcoming.map((id, index) => {
            const position = activeTurnIndex + index + 1
            const team = teams.find(({ members }) => members.includes(id))
            const label = { name: nameOf(id), position }
            return (
              <li
                key={position}
                aria-current={index === 0 ? 'step' : undefined}
                className={`flex items-center gap-1 rounded-xl pl-1 sm:gap-2 sm:pl-2 ${index === 0 ? 'bg-accent/15' : ''}`}
              >
                <span className="w-6 shrink-0 text-right text-sm tabular-nums text-soft">{position}</span>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team?.color }} />
                <select
                  aria-label={t('order.person', { position })}
                  value={id}
                  onChange={(event) => setUpcoming(upcoming.map((current, at) => at === index ? event.target.value : current))}
                  className={`field min-w-0 flex-1 ${id !== original[index] ? '!border-accent font-bold' : ''}`}
                >
                  {playerOptions}
                </select>
                <Button variant="ghost" size="icon" data-move="-1" disabled={index === 0} aria-label={t('order.up', label)} onClick={() => move(index, -1)}>
                  <ArrowUp size={18} />
                </Button>
                <Button variant="ghost" size="icon" data-move="1" disabled={index === upcoming.length - 1} aria-label={t('order.down', label)} onClick={() => move(index, 1)}>
                  <ArrowDown size={18} />
                </Button>
                <Button variant="ghost" size="icon" aria-label={t('order.remove', label)} onClick={() => setUpcoming(removeTurn(upcoming, index, roster))}>
                  <X size={18} />
                </Button>
              </li>
            )
          })}
        </ol>
      </Modal>
      <ConfirmActionModal
        isOpen={asking === 'save'}
        onClose={() => setAsking(null)}
        onConfirm={() => onSave(upcoming)}
        title={t('order.saveTitle')}
        description={[
          upcoming.length > 1
            ? t('order.saveNowNext', { now: nameOf(upcoming[0]), next: nameOf(upcoming[1]) })
            : t('order.saveNow', { now: nameOf(upcoming[0]) }),
          t('order.saveFrom', { position: activeTurnIndex + firstChange + 1 }),
          ...(repeatsTeam(upcoming, participants) && !repeatsTeam(original, participants) ? [t('order.saveRepeats')] : []),
          t('order.saveKeeps'),
        ].join(' ')}
      />
      <ConfirmActionModal
        isOpen={asking === 'discard'}
        onClose={() => setAsking(null)}
        onConfirm={onCancel}
        title={t('order.discardTitle')}
        description={t('order.discard')}
        confirmLabel={t('order.discardAction')}
        cancelLabel={t('order.keepEditing')}
      />
    </>
  )
}
