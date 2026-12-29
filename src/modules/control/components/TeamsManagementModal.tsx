import { ListOrdered, Plus, QrCode, Shuffle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import {
  listMyInvitedContacts,
  type InvitedContact,
} from '@/modules/auth/services/normalized-history.service'
import type { ParticipantIdentity } from '@/modules/auth/services/profile-avatar.service'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import { isValidEmail } from '@/shared/utils/email'
import type { TeamDraft } from '../types/control.types'
import { LiveSessionInviteModal } from './LiveSessionInviteModal'
import { TeamEditor, type TeamEditorActions } from './TeamEditor'
import { TeamRandomizerModal } from './TeamRandomizerModal'
import { TurnOrderList } from './TurnOrderList'

const EMAIL_LIST_ID = 'invite-contacts'

type TeamsManagementModalProps = TeamEditorActions & {
  isOpen: boolean
  onClose: () => void
  teamDrafts: TeamDraft[]
  canSave: boolean
  onAddTeam: () => void
  previewTeams: TriviaTeam[]
  previewParticipants: TriviaParticipant[]
  previewTurnSequence: string[]
  previewQuestionCount: number
  onSave: () => void
  onReplaceDrafts: (drafts: TeamDraft[]) => void
  canRandomizeRoster: boolean
  canInviteLivePlayers?: boolean
  hasUnsavedLiveRosterChanges?: boolean
  sessionClientId?: string
  onPrepareLiveInvite?: () => Promise<boolean>
  participantIdentities?: Record<string, ParticipantIdentity>
  /** Recursos de conta disponíveis para esta partida (sync, convites e identidades). */
  connectedFeaturesEnabled?: boolean
  /** @deprecated Compatibilidade temporária com consumidores anteriores. */
  gameMode?: string
}

export function TeamsManagementModal({
  isOpen,
  onClose,
  teamDrafts,
  canSave,
  onAddTeam,
  previewTeams,
  previewParticipants,
  previewTurnSequence,
  previewQuestionCount,
  onSave,
  onReplaceDrafts,
  canRandomizeRoster,
  canInviteLivePlayers = false,
  hasUnsavedLiveRosterChanges = false,
  sessionClientId = '',
  onPrepareLiveInvite = async () => false,
  participantIdentities = {},
  connectedFeaturesEnabled,
  gameMode,
  ...actions
}: TeamsManagementModalProps) {
  const { t } = useTranslation(['control', 'play'])
  const connected = gameMode === 'demo'
    ? false
    : connectedFeaturesEnabled ?? gameMode === 'online'
  const canInvite = connected && canInviteLivePlayers
  const [previewOpen, setPreviewOpen] = useState(false)
  const [randomizerOpen, setRandomizerOpen] = useState(false)
  const [liveInviteOpen, setLiveInviteOpen] = useState(false)
  const [inviteContacts, setInviteContacts] = useState<InvitedContact[]>([])

  useEffect(() => {
    if (!connected || !isOpen) return
    listMyInvitedContacts().then(setInviteContacts).catch(() => undefined)
  }, [connected, isOpen])

  const canPreview = previewQuestionCount > 0 &&
    previewTurnSequence.length > 0 &&
    previewTeams.length >= 2 &&
    previewTeams.every((team) => team.members.length > 0)

  const members = teamDrafts.flatMap((team) => team.members)
  const linkedCount = connected ? members.filter(({ email }) => isValidEmail(email ?? '')).length : 0

  return (
    <>
      <Modal
        isOpen={isOpen}
        title={t('teams.title')}
        onClose={onClose}
        footer={<Button disabled={!canSave} onClick={onSave}>{t('teams.save')}</Button>}
      >
        {canRandomizeRoster || canPreview || canInvite ? (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {canRandomizeRoster ? (
              <Button variant="outline" onClick={() => setRandomizerOpen(true)}>
                <Shuffle size={18} />{t('teams.randomize')}
              </Button>
            ) : null}
            {canPreview ? (
              <Button variant="outline" onClick={() => setPreviewOpen(true)}>
                <ListOrdered size={18} />{t('teams.openPreview')}
              </Button>
            ) : null}
            {canInvite ? (
              <Button variant="outline" disabled={hasUnsavedLiveRosterChanges} onClick={() => setLiveInviteOpen(true)}>
                <QrCode size={18} />{t('teams.openInvite')}
              </Button>
            ) : null}
            {canInvite && hasUnsavedLiveRosterChanges ? (
              <p className="w-full text-sm text-soft">{t('teams.inviteUnsaved')}</p>
            ) : null}
          </div>
        ) : null}

        {teamDrafts.length ? (
          <ul className="divide-y divide-line">
            {teamDrafts.map((team, index) => (
              <TeamEditor
                key={team.id}
                team={team}
                index={index}
                isLast={index === teamDrafts.length - 1}
                actions={actions}
                identities={participantIdentities}
                emailListId={connected ? EMAIL_LIST_ID : undefined}
              />
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-soft">{t('teams.empty')}</p>
        )}
        <Button variant="outline" className="w-full" onClick={onAddTeam}>
          <Plus size={18} />{t('setup.addTeam', { ns: 'play' })}
        </Button>

        {/* Só e-mails que o próprio anfitrião já convidou (RPC owner-only). */}
        {connected ? (
          <datalist id={EMAIL_LIST_ID}>
            {inviteContacts.map(({ email, lastName }) => <option key={email} value={email} label={lastName} />)}
          </datalist>
        ) : null}
        {linkedCount ? (
          <p className="mt-4 text-sm text-soft">
            {t('teams.emailLinkSummary', { linked: linkedCount, total: members.length })}
          </p>
        ) : null}
      </Modal>

      <Modal
        isOpen={previewOpen}
        title={t('order.title', { ns: 'play' })}
        description={hasUnsavedLiveRosterChanges ? t('teams.previewUnsaved') : undefined}
        onClose={() => setPreviewOpen(false)}
      >
        <TurnOrderList teams={previewTeams} participants={previewParticipants} turnSequence={previewTurnSequence} />
      </Modal>

      <TeamRandomizerModal
        isOpen={randomizerOpen}
        onClose={() => setRandomizerOpen(false)}
        onApply={onReplaceDrafts}
        teamDrafts={teamDrafts}
        connectedFeaturesEnabled={connected}
        inviteContacts={inviteContacts}
        previewQuestionCount={previewQuestionCount}
      />

      {canInvite ? (
        <LiveSessionInviteModal
          isOpen={liveInviteOpen}
          onClose={() => setLiveInviteOpen(false)}
          sessionClientId={sessionClientId}
          onPrepareSync={onPrepareLiveInvite}
        />
      ) : null}
    </>
  )
}
