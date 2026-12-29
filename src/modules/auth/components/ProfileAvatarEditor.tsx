import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ParticipantAvatar } from '@/shared/components/ParticipantAvatar'
import {
  getMyProfileIdentity,
  prepareAvatarImage,
  removeProfileAvatar,
  uploadPreparedAvatar,
  validateAvatarFile,
  type AvatarCrop,
  type AvatarMutationResult,
  type ProfileIdentity,
} from '../services/profile-avatar.service'
import { useTranslation } from '@/shared/i18n'
import { AvatarCropModal } from './AvatarCropModal'

type ProfileAvatarEditorProps = {
  name: string
  onChanged?: (identity: ProfileIdentity) => void
}

export function ProfileAvatarEditor({
  name,
  onChanged,
}: ProfileAvatarEditorProps) {
  const { t } = useTranslation(['auth', 'common'])
  const inputRef = useRef<HTMLInputElement>(null)
  const [identity, setIdentity] = useState<ProfileIdentity | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [cropError, setCropError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void getMyProfileIdentity().then((profile) => {
      if (!cancelled) {
        setIdentity(profile)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  function applyIdentity(profile: ProfileIdentity | null) {
    if (!profile) return
    setIdentity(profile)
    onChanged?.(profile)
  }

  function handleFile(file: File | undefined) {
    if (!file || busy) return
    const validationError = validateAvatarFile(file)
    if (validationError) {
      setError(validationError)
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    setError(null)
    setCropError(null)
    setCropFile(file)
  }

  async function handleCropConfirm(crop: AvatarCrop) {
    if (!cropFile || busy) return
    setBusy(true)
    setCropError(null)
    let result: AvatarMutationResult
    try {
      const prepared = await prepareAvatarImage(cropFile, crop)
      result = await uploadPreparedAvatar(prepared)
    } catch (processingError) {
      setBusy(false)
      setCropError(
        processingError instanceof Error
          ? processingError.message
          : t('services.avatar.processingFailed'),
      )
      return
    }
    setBusy(false)
    if (result.error) {
      setCropError(result.error)
      applyIdentity(result.identity)
      return
    }
    applyIdentity(result.identity)
    setCropFile(null)
    setCropError(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  function handleCropCancel() {
    if (busy) return
    setCropFile(null)
    setCropError(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function handleRemove() {
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await removeProfileAvatar()
    setBusy(false)
    if (result.error) setError(result.error)
    applyIdentity(result.identity)
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0" aria-busy={loading || busy}>
          <ParticipantAvatar name={name} src={identity?.avatarUrl} size={64} />
          {loading || busy ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-raised/80">
              <Loader2 size={22} className="animate-spin" aria-label={t('avatar.updating')} />
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={loading || busy} onClick={() => inputRef.current?.click()}>
            <Camera size={18} />{identity?.avatarPath ? t('avatar.change') : t('avatar.add')}
          </Button>
          {identity?.avatarPath ? (
            <Button variant="ghost" disabled={busy} onClick={() => void handleRemove()}>
              {t('actions.remove', { ns: 'common' })}
            </Button>
          ) : null}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label={t('avatar.select')}
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      {error ? <p role="alert" className="mt-2 text-sm text-bad">{error}</p> : null}
      {cropFile ? (
        <AvatarCropModal
          file={cropFile}
          busy={busy}
          error={cropError}
          onCancel={handleCropCancel}
          onConfirm={(crop) => void handleCropConfirm(crop)}
        />
      ) : null}
    </div>
  )
}
