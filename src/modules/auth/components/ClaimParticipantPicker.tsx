import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { ClaimStep } from './ClaimLayout'

export type ClaimOption = {
  id: string
  name: string
  team: string | null
  status: 'free' | 'linked' | 'reserved'
}

type ClaimParticipantPickerProps = {
  options: ClaimOption[]
  claimingId: string | null
  error: string | null
  onClaim: (option: ClaimOption) => void
  onRefresh?: () => void
}

export function ClaimParticipantPicker({ options, claimingId, error, onClaim, onRefresh }: ClaimParticipantPickerProps) {
  const { t } = useTranslation('auth')
  return (
    <ClaimStep title={t('claim.question')}>
      {error ? <p role="alert" className="mb-3 text-bad">{error}</p> : null}
      {options.length ? (
        <ul className="divide-y divide-line">
          {options.map((option) => (
            <li key={option.id} className="flex min-h-16 items-center gap-3 py-2">
              <div className="min-w-0 flex-1 leading-tight">
                <p className={`truncate text-lg font-semibold ${option.status === 'free' ? '' : 'text-soft'}`}>{option.name}</p>
                {option.team ? <p className="truncate text-sm text-soft">{option.team}</p> : null}
              </div>
              {option.status === 'free' ? (
                <Button
                  disabled={claimingId !== null}
                  aria-label={t('claim.iAmName', { name: option.name })}
                  onClick={() => onClaim(option)}
                >
                  {claimingId === option.id ? <Loader2 size={18} className="animate-spin" /> : null}
                  {t('claim.iAm')}
                </Button>
              ) : (
                <span className="shrink-0 text-sm text-soft">
                  {option.status === 'linked' ? t('claim.linked') : t('claim.reserved')}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : error ? null : (
        <p className="text-soft">{t('claim.noParticipant')}</p>
      )}
      {options.some(({ status }) => status === 'reserved') ? (
        <p className="mt-3 text-sm text-soft">{t('claim.reservedHint')}</p>
      ) : null}
      {onRefresh ? (
        <Button variant="ghost" className="mt-4 w-full" disabled={claimingId !== null} onClick={onRefresh}>
          <RefreshCw size={18} />{t('claim.refreshParticipants')}
        </Button>
      ) : null}
    </ClaimStep>
  )
}
