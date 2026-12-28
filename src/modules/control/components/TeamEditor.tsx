import { ArrowDown, ArrowUp, Ellipsis, Trash2, UserPlus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import type { TriviaParticipant } from '@/modules/trivia/types'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import { useTranslation } from '@/shared/i18n'
import { isValidEmail } from '@/shared/utils/email'
import type { ParticipantDraft, TeamDraft } from '../types/control.types'

export type TeamEditorActions = {
  onRemoveTeam: (teamId: string) => void
  onUpdateTeam: (teamId: string, updates: Partial<Omit<TeamDraft, 'id' | 'members'>>) => void
  onMoveTeam: (teamId: string, direction: -1 | 1) => void
  onAddParticipant: (teamId: string) => void
  onRemoveParticipant: (teamId: string, participantId: string) => void
  onUpdateParticipant: (
    teamId: string,
    participantId: string,
    updates: Partial<{ id: string; name: string; role: TriviaParticipant['role']; email: string }>
  ) => void
  onMoveParticipant: (teamId: string, participantId: string, direction: -1 | 1) => void
}

type TeamEditorProps = {
  team: TeamDraft
  index: number
  isLast: boolean
  actions: TeamEditorActions
  identities: Record<string, ParticipantIdentity>
  /** Lista de sugestões de e-mail. Ausente: a partida não usa conta. */
  emailListId?: string
}

export function TeamEditor({ team, index, isLast, actions, identities, emailListId }: TeamEditorProps) {
  const { t } = useTranslation(['control', 'play'])
  const [addedIndex, setAddedIndex] = useState<number | null>(null)

  return (
    <li className="py-5 first:pt-0">
      <div className="flex items-center">
        <input
          type="color"
          value={team.color}
          aria-label={t('setup.teamColor', { ns: 'play', name: team.name })}
          onChange={(event) => actions.onUpdateTeam(team.id, { color: event.target.value })}
          className="color-dot"
        />
        <input
          value={team.name}
          aria-label={t('setup.teamName', { ns: 'play', number: index + 1 })}
          onChange={(event) => actions.onUpdateTeam(team.id, { name: event.target.value })}
          onFocus={(event) => event.target.select()}
          className="display-font min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-xl font-bold hover:bg-raised focus:bg-raised"
        />
        <MoveButtons
          name={team.name}
          isFirst={index === 0}
          isLast={isLast}
          onMove={(direction) => actions.onMoveTeam(team.id, direction)}
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('setup.removeTeam', { ns: 'play', name: team.name })}
          onClick={() => actions.onRemoveTeam(team.id)}
        >
          <X size={18} />
        </Button>
      </div>
      <ul className="mt-1 grid gap-1">
        {team.members.map((member, memberIndex) => (
          <MemberEditor
            key={member.id}
            member={member}
            index={memberIndex}
            isLast={memberIndex === team.members.length - 1}
            autoFocus={memberIndex === addedIndex}
            avatarUrl={identities[member.id]?.avatarUrl}
            emailListId={emailListId}
            onUpdate={(updates) => actions.onUpdateParticipant(team.id, member.id, updates)}
            onMove={(direction) => actions.onMoveParticipant(team.id, member.id, direction)}
            onRemove={() => actions.onRemoveParticipant(team.id, member.id)}
          />
        ))}
      </ul>
      <Button
        variant="ghost"
        className="mt-1"
        onClick={() => {
          setAddedIndex(team.members.length)
          actions.onAddParticipant(team.id)
        }}
      >
        <UserPlus size={18} />{t('teams.addParticipant')}
      </Button>
    </li>
  )
}

type MemberEditorProps = {
  member: ParticipantDraft
  index: number
  isLast: boolean
  autoFocus: boolean
  avatarUrl?: string | null
  emailListId?: string
  onUpdate: (updates: Partial<ParticipantDraft>) => void
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
}

function MemberEditor({ member, index, isLast, autoFocus, avatarUrl, emailListId, onUpdate, onMove, onRemove }: MemberEditorProps) {
  const { t } = useTranslation(['control', 'play'])
  const name = member.name || t('teams.defaults.participant')
  const email = member.email ?? ''
  const [open, setOpen] = useState(() => email !== '' && !isValidEmail(email))
  const detailsId = useId()

  return (
    <li>
      <div className="flex items-center">
        <span className="flex w-11 shrink-0 justify-center">
          <ParticipantAvatar name={name} src={avatarUrl} size={32} />
        </span>
        <input
          value={member.name}
          autoFocus={autoFocus}
          aria-label={t('teams.playerName', { number: index + 1 })}
          onChange={(event) => onUpdate({ name: event.target.value })}
          onFocus={(event) => event.target.select()}
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 font-medium hover:bg-raised focus:bg-raised"
        />
        <MoveButtons name={name} isFirst={index === 0} isLast={isLast} onMove={onMove} />
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('teams.more', { name })}
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((current) => !current)}
        >
          <Ellipsis size={18} />
        </Button>
      </div>
      <div id={detailsId} hidden={!open} className="pb-3 pl-11 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={member.role}
            aria-label={t('teams.role', { name })}
            onChange={(event) => onUpdate({ role: event.target.value as TriviaParticipant['role'] })}
            className="field w-auto"
          >
            <option value="host">{t('teams.roles.host')}</option>
            <option value="assistant">{t('teams.roles.assistant')}</option>
            <option value="player">{t('teams.roles.player')}</option>
          </select>
          {emailListId ? (
            <input
              type="email"
              list={emailListId}
              value={email}
              onChange={(event) => onUpdate({ email: event.target.value })}
              placeholder={t('teams.emailPlaceholder')}
              aria-label={t('teams.emailLabel', { name })}
              className="field min-w-[12rem] flex-1"
            />
          ) : null}
          <Button variant="ghost" onClick={onRemove}>
            <Trash2 size={18} />{t('setup.removePlayer', { ns: 'play', name })}
          </Button>
        </div>
        {emailListId && email !== '' ? (
          <p className={`mt-1.5 text-sm ${isValidEmail(email) ? 'text-soft' : 'text-warn'}`}>
            {isValidEmail(email) ? t('teams.validEmail') : t('teams.invalidEmail')}
          </p>
        ) : null}
      </div>
    </li>
  )
}

type MoveButtonsProps = {
  name: string
  isFirst: boolean
  isLast: boolean
  onMove: (direction: -1 | 1) => void
}

function MoveButtons({ name, isFirst, isLast, onMove }: MoveButtonsProps) {
  const { t } = useTranslation('control')
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t('teams.moveUp', { name })} disabled={isFirst} onClick={() => onMove(-1)}>
        <ArrowUp size={18} />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t('teams.moveDown', { name })} disabled={isLast} onClick={() => onMove(1)}>
        <ArrowDown size={18} />
      </Button>
    </>
  )
}
