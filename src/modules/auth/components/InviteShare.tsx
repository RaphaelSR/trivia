import { useTranslation } from '@/shared/i18n'
import { buildClaimUrl } from '../services/normalized-history.service'
import { ShareChannels } from './ShareChannels'

type InviteShareProps = {
  participant: {
    display_name: string
    profile_id: string | null
    claim_token: string | null
  }
}

/** Convite de um jogador. Sem token (quem lê não é o dono), nada aparece. */
export function InviteShare({ participant: { display_name: name, profile_id, claim_token } }: InviteShareProps) {
  const { t } = useTranslation('auth')

  if (profile_id !== null) {
    return (
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{name}</span>
        <span className="text-sm text-good">{t('sharing.linked')}</span>
      </div>
    )
  }
  if (!claim_token) return null

  return (
    <div role="group" aria-label={t('sharing.invitePerson', { name })}>
      <p className="mb-2 truncate font-semibold">{name}</p>
      <ShareChannels url={buildClaimUrl(claim_token)} label={t('sharing.ofPerson', { name })} />
    </div>
  )
}
