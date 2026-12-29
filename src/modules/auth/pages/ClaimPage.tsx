import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { useTranslation } from '@/shared/i18n'
import { isSupabaseConfigured } from '../../../shared/services/supabase.client'
import { AuthPanel } from '../components/AuthPanel'
import { ClaimLayout, ClaimLoading, ClaimStep } from '../components/ClaimLayout'
import { ClaimParticipantPicker, type ClaimOption } from '../components/ClaimParticipantPicker'
import { ClaimSuccess } from '../components/ClaimSuccess'
import { useAuth, type AuthActions } from '../hooks/useAuth'
import {
  claimLiveSessionParticipant,
  listLiveSessionParticipants,
  type LiveSessionParticipant,
} from '../services/live-session-claim.service'
import {
  claimParticipantByGame,
  listClaimableParticipants,
  type ClaimableParticipant,
} from '../services/normalized-history.service'

/**
 * Convites que continuam valendo:
 *  - ?session= convite permanente, durante o jogo ou depois (migration 0009)
 *  - ?game= um link para todos, de partida encerrada (migration 0006)
 *  - ?token= um link por jogador (migration 0005)
 */
export function ClaimPage() {
  const { t } = useTranslation('auth')
  const [searchParams] = useSearchParams()
  const session = searchParams.get('session') ?? ''
  const game = searchParams.get('game') ?? ''
  const token = searchParams.get('token') ?? ''

  const content = () => {
    if (!isSupabaseConfigured()) {
      return <ClaimStep title={t('claim.unavailable')} description={t('claim.unavailableDescription')} />
    }
    if (!session && !game && !token) {
      return <ClaimStep title={t('claim.invalidLink')} description={t('claim.invalidLinkDescription')} />
    }
    return <SignedInClaim session={session} game={game} token={token} />
  }

  return <ClaimLayout>{content()}</ClaimLayout>
}

function SignedInClaim({ session, game, token }: { session: string; game: string; token: string }) {
  const { t } = useTranslation('auth')
  const { user, loading, claim } = useAuth()

  if (loading) return <ClaimLoading label={t('claim.checkingSession')} />
  if (!user) return <AuthGate />
  if (session) return <LiveClaim user={user} joinToken={session} />
  if (game) return <GameClaim user={user} gameToken={game} />
  return <TokenClaim user={user} token={token} claim={claim} />
}

function AuthGate() {
  const { t } = useTranslation('auth')
  const [open, setOpen] = useState(false)

  if (open) return <AuthPanel onClose={() => setOpen(false)} initialTab="signin" context="claim" />

  return (
    <ClaimStep title={t('claim.authTitle')} description={t('claim.authDescription')}>
      <Button size="lg" className="w-full" onClick={() => setOpen(true)}>{t('claim.authAction')}</Button>
      <p className="mt-4 text-sm text-soft">{t('claim.authPrivacy')}</p>
    </ClaimStep>
  )
}

function liveOption(participant: LiveSessionParticipant): ClaimOption {
  return {
    id: participant.participantClientId,
    name: participant.displayName,
    team: participant.teamName,
    status: participant.claimed ? 'linked' : participant.claimable ? 'free' : 'reserved',
  }
}

function LiveClaim({ user, joinToken }: { user: User; joinToken: string }) {
  const { t } = useTranslation('auth')
  const [participants, setParticipants] = useState<LiveSessionParticipant[]>([])
  const [loading, setLoading] = useState(true)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [claimed, setClaimed] = useState<ClaimOption | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fetchedRef = useRef(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const result = await listLiveSessionParticipants(joinToken)
      setParticipants(result.participants)
      setError(result.error)
    } catch {
      setError(t('services.liveClaim.refreshFailed'))
    } finally {
      setLoading(false)
    }
  }, [joinToken, t])

  useEffect(() => {
    if (fetchedRef.current) return
    fetchedRef.current = true
    void refresh()
  }, [refresh])

  const claim = async (option: ClaimOption) => {
    if (claimingId) return
    setClaimingId(option.id)
    setError(null)
    try {
      const result = await claimLiveSessionParticipant(joinToken, option.id)
      if (result.error) {
        // A lista nova não pode apagar o motivo da falha.
        await refresh()
        setError(result.error)
        return
      }
      setClaimed(option)
    } catch {
      setError(t('services.liveClaim.claimFailedRetry'))
    } finally {
      setClaimingId(null)
    }
  }

  if (claimed) return <ClaimSuccess user={user} participant={claimed} />
  const mine = participants.find((participant) => participant.claimedByMe)
  if (mine) return <ClaimSuccess user={user} participant={liveOption(mine)} alreadyLinked />
  if (loading) return <ClaimLoading label={t('claim.loadingParticipants')} />

  return (
    <ClaimParticipantPicker
      options={participants.map(liveOption)}
      claimingId={claimingId}
      error={error}
      onClaim={(option) => void claim(option)}
      onRefresh={() => void refresh()}
    />
  )
}

function GameClaim({ user, gameToken }: { user: User; gameToken: string }) {
  const { t } = useTranslation('auth')
  const [participants, setParticipants] = useState<ClaimableParticipant[] | null>(null)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [claimed, setClaimed] = useState<ClaimOption | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fetchedRef = useRef(false)

  useEffect(() => {
    if (fetchedRef.current) return
    fetchedRef.current = true
    void listClaimableParticipants(gameToken).then(setParticipants)
  }, [gameToken])

  const claim = async (option: ClaimOption) => {
    if (claimingId) return
    setClaimingId(option.id)
    setError(null)
    const result = await claimParticipantByGame(gameToken, option.id)
    setClaimingId(null)
    if (result.error) {
      setError(result.error)
      void listClaimableParticipants(gameToken).then(setParticipants)
    } else {
      setClaimed(option)
    }
  }

  if (claimed) return <ClaimSuccess user={user} participant={claimed} />
  if (!participants) return <ClaimLoading label={t('claim.loadingParticipants')} />

  return (
    <ClaimParticipantPicker
      options={participants.map((participant) => ({
        id: participant.participantId,
        name: participant.displayName,
        team: participant.teamName,
        status: participant.claimed ? 'linked' : 'free',
      }))}
      claimingId={claimingId}
      error={error}
      onClaim={(option) => void claim(option)}
    />
  )
}

function TokenClaim({ user, token, claim }: { user: User; token: string; claim: AuthActions['claim'] }) {
  const { t } = useTranslation('auth')
  const [result, setResult] = useState<{ error: string | null } | null>(null)
  const claimedRef = useRef(false)

  useEffect(() => {
    if (claimedRef.current) return
    claimedRef.current = true
    void claim(token).then(setResult)
  }, [claim, token])

  if (!result) return <ClaimLoading label={t('claim.linking')} />
  if (!result.error) return <ClaimSuccess user={user} />

  return (
    <ClaimStep title={t('claim.failureTitle')} description={result.error}>
      <Link to="/" className={`${buttonClasses('primary')} w-full`}>{t('claim.backHome')}</Link>
    </ClaimStep>
  )
}
