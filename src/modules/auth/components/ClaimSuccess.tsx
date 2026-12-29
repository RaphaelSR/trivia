import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { useTranslation } from '@/shared/i18n'
import { ClaimStep } from './ClaimLayout'
import { ProfileAvatarEditor } from './ProfileAvatarEditor'

type ClaimSuccessProps = {
  user: User
  participant?: { name: string; team: string | null }
  alreadyLinked?: boolean
}

/** Vínculo feito. A foto é a única decisão que resta, e é opcional. */
export function ClaimSuccess({ user, participant, alreadyLinked = false }: ClaimSuccessProps) {
  const { t } = useTranslation('auth')
  const [choosingPhoto, setChoosingPhoto] = useState(true)
  const [photoChanged, setPhotoChanged] = useState(false)
  const profileName = (user.user_metadata as Record<string, string> | undefined)?.display_name
    ?? user.email?.split('@')[0]
    ?? t('claim.playerFallback')

  return (
    <ClaimStep title={alreadyLinked ? t('claim.alreadyYoursTitle') : t('claim.successTitle')}>
      {participant ? (
        <div className="mb-6">
          <p className="text-xl font-semibold">{participant.name}</p>
          {participant.team ? <p className="text-soft">{participant.team}</p> : null}
        </div>
      ) : null}
      {choosingPhoto ? (
        <div className="border-t border-line pt-6">
          <h2 className="mb-4 text-lg font-bold">{t('claim.photoQuestion')}</h2>
          <ProfileAvatarEditor name={profileName} onChanged={() => setPhotoChanged(true)} />
          <Button variant="outline" className="mt-6 w-full" onClick={() => setChoosingPhoto(false)}>
            {photoChanged ? t('claim.photoDone') : t('claim.notNow')}
          </Button>
        </div>
      ) : (
        <div className="grid gap-2">
          <Link to="/" className={buttonClasses('primary')}>{t('claim.backHome')}</Link>
          <Button variant="ghost" onClick={() => setChoosingPhoto(true)}>{t('claim.managePhoto')}</Button>
        </div>
      )}
    </ClaimStep>
  )
}
