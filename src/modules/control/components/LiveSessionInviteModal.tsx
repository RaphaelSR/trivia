import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Loader2, RefreshCw, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal'
import { Modal } from '@/components/ui/Modal'
import { LocalQrCode } from '@/shared/components/LocalQrCode'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import {
  getLiveSessionInvite,
  listLiveSessionParticipants,
  revokeLiveSessionClaim,
  type LiveSessionInvite,
  type LiveSessionParticipant,
} from '@/modules/auth/services/live-session-claim.service'
import {
  listLiveParticipantIdentities,
  type ParticipantIdentity,
} from '@/modules/auth/services/profile-avatar.service'
import { useTranslation } from '@/shared/i18n'

type LiveSessionInviteModalProps = {
  isOpen: boolean
  onClose: () => void
  sessionClientId: string
  onPrepareSync: () => Promise<boolean>
}

export function LiveSessionInviteModal({
  isOpen,
  onClose,
  sessionClientId,
  onPrepareSync,
}: LiveSessionInviteModalProps) {
  const { t } = useTranslation(['control', 'common'])
  const [invite, setInvite] = useState<LiveSessionInvite | null>(null)
  const [participants, setParticipants] = useState<LiveSessionParticipant[]>([])
  const [identities, setIdentities] = useState<Record<string, ParticipantIdentity>>({})
  const [preparing, setPreparing] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [pendingRevoke, setPendingRevoke] = useState<LiveSessionParticipant | null>(null)

  const refreshParticipants = useCallback(async (token: string, showSpinner = false) => {
    if (showSpinner) setRefreshing(true)
    const [result, identityRows] = await Promise.all([
      listLiveSessionParticipants(token),
      listLiveParticipantIdentities(sessionClientId),
    ])
    if (!result.error) setParticipants(result.participants)
    setIdentities(Object.fromEntries(identityRows.map((identity) => [identity.participantClientId, identity])))
    setError(result.error)
    if (showSpinner) setRefreshing(false)
  }, [sessionClientId])

  const prepare = useCallback(async () => {
    setPreparing(true)
    setError(null)
    const synced = await onPrepareSync()
    if (!synced) {
      setPreparing(false)
      setError(t('liveInvite.syncError'))
      return
    }

    const result = await getLiveSessionInvite(sessionClientId)
    setPreparing(false)
    setInvite(result.invite)
    setError(result.error)
    if (result.invite) {
      await refreshParticipants(result.invite.joinToken, true)
    }
  }, [onPrepareSync, refreshParticipants, sessionClientId, t])

  useEffect(() => {
    if (!isOpen) return
    setInvite(null)
    setParticipants([])
    setIdentities({})
    setCopied(false)
    setCopyFailed(false)
    void prepare()
  }, [isOpen, prepare])

  useEffect(() => {
    if (!isOpen || !invite) return
    const interval = window.setInterval(() => {
      void refreshParticipants(invite.joinToken)
    }, 5000)
    return () => window.clearInterval(interval)
  }, [invite, isOpen, refreshParticipants])

  async function copyLink() {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyFailed(true)
    }
  }

  async function confirmRevoke() {
    const participant = pendingRevoke
    setPendingRevoke(null)
    if (!participant?.claimId || !invite) return
    const result = await revokeLiveSessionClaim(participant.claimId)
    setError(result.error)
    await refreshParticipants(invite.joinToken, true)
  }

  return (
    <>
      <Modal isOpen={isOpen} title={t('liveInvite.title')} onClose={onClose} size="lg">
        {preparing ? (
          <div role="status" className="flex min-h-56 flex-col items-center justify-center gap-3 text-soft">
            <Loader2 size={28} className="animate-spin text-accent-ink" aria-hidden="true" />
            {t('liveInvite.syncingRoster')}
          </div>
        ) : invite ? (
          <div className="grid gap-6 pb-2 md:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="flex flex-col items-center gap-3">
              <LocalQrCode value={invite.url} label={t('liveInvite.qrLabel')} size={240} />
              <p className="text-center text-sm text-soft">{t('liveInvite.qrDescription')}</p>
              <Button variant="secondary" className="w-full" onClick={() => void copyLink()}>
                {copied ? <Check size={18} /> : <Copy size={18} />}
                {copied ? t('liveInvite.copied') : t('liveInvite.copy')}
              </Button>
              {copyFailed ? (
                <label className="w-full text-sm text-soft">
                  {t('liveInvite.manualCopy')}
                  <input
                    readOnly
                    autoFocus
                    value={invite.url}
                    onFocus={(event) => event.currentTarget.select()}
                    className="field mt-1"
                  />
                </label>
              ) : null}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h3 className="min-w-0 flex-1 text-lg font-bold">{t('liveInvite.rosterStatus')}</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('liveInvite.refreshStatus')}
                  disabled={refreshing}
                  onClick={() => void refreshParticipants(invite.joinToken, true)}
                >
                  <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
                </Button>
              </div>
              {error ? <p role="alert" className="mb-2 text-sm text-bad">{error}</p> : null}
              <ul className="divide-y divide-line">
                {participants.map((participant) => (
                  <li key={participant.participantClientId} className="flex min-h-14 items-center gap-3">
                    <ParticipantAvatar
                      name={participant.displayName}
                      src={identities[participant.participantClientId]?.avatarUrl}
                      size={32}
                    />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate font-medium">{participant.displayName}</p>
                      <p className="truncate text-sm text-soft">{participant.teamName ?? t('liveInvite.noTeam')}</p>
                    </div>
                    <span className={`shrink-0 text-sm ${participant.claimed ? 'font-semibold text-good' : 'text-soft'}`}>
                      {participant.claimed ? t('liveInvite.claimed') : t('liveInvite.waiting')}
                    </span>
                    {participant.claimed && participant.claimId ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('liveInvite.unlinkPerson', { name: participant.displayName })}
                        onClick={() => setPendingRevoke(participant)}
                      >
                        <Unlink size={18} />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="grid justify-items-center gap-4 py-10 text-center">
            <p role="alert">{error ?? t('liveInvite.prepareError')}</p>
            <Button onClick={() => void prepare()}>
              <RefreshCw size={18} />{t('actions.retry', { ns: 'common' })}
            </Button>
          </div>
        )}
      </Modal>

      <ConfirmActionModal
        isOpen={pendingRevoke !== null}
        onClose={() => setPendingRevoke(null)}
        onConfirm={() => void confirmRevoke()}
        title={t('liveInvite.unlinkTitle')}
        description={t('liveInvite.unlinkDescription', { name: pendingRevoke?.displayName ?? '' })}
        confirmLabel={t('liveInvite.unlink')}
        variant="warning"
      />
    </>
  )
}
