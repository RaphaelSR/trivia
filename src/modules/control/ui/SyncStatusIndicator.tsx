/**
 * SyncStatusIndicator
 *
 * Compact Google-Docs-style sync status badge for the control topbar.
 * Purely presentational — driven by CloudSyncStatus from useCloudSync.
 *
 * Only rendered when gameMode !== 'demo' (enforced by the caller).
 */

import { CheckCheck, CloudAlert, CloudUpload, HardDrive, RefreshCw, TriangleAlert } from 'lucide-react'
import type { CloudSyncStatus } from '@/modules/game/application/useCloudSync'
import { useTranslation } from '@/shared/i18n'
import type { TFunction } from 'i18next'

interface SyncStatusIndicatorProps {
  status: CloudSyncStatus
  /** When provided and status !== 'syncing', the pill becomes a clickable button. */
  onForceSync?: () => void | Promise<unknown>
  /** ISO do último sync bem-sucedido — vira "· 13:42" no texto. */
  lastSyncedAt?: string | null
  /** As últimas jogadas não couberam neste navegador. */
  saveFailed?: boolean
}

interface StatusConfig {
  icon: React.ReactNode
  text: string
  /** Tooltip nativo (title) que explica o estado — responde "o que isso significa?". */
  title: string
  className: string
}

function formatSyncTime(iso: string, locale: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
}

function getConfig(status: CloudSyncStatus, t: TFunction<'control'>, locale: string, lastSyncedAt?: string | null): StatusConfig {
  const syncTime = lastSyncedAt ? formatSyncTime(lastSyncedAt, locale) : ''
  switch (status) {
    case 'syncing':
      return {
        icon: <RefreshCw size={16} className="animate-spin shrink-0" />,
        text: t('syncStatus.saving'),
        title: t('syncStatus.savingTitle'),
        className: 'text-soft',
      }
    case 'synced':
      return {
        // Check duplo verde = "tudo salvo na nuvem", inequivocamente positivo.
        icon: <CheckCheck size={16} className="shrink-0" />,
        text: syncTime ? t('syncStatus.savedAt', { time: syncTime }) : t('syncStatus.saved'),
        title: syncTime
          ? t('syncStatus.savedAtTitle', { time: syncTime })
          : t('syncStatus.savedTitle'),
        className: 'text-good',
      }
    case 'pending':
      return {
        // Âmbar = atenção (ainda não sincronizou), não erro. O jogo está salvo localmente.
        icon: <CloudUpload size={16} className="shrink-0" />,
        text: syncTime
          ? t('syncStatus.pendingAt', { time: syncTime })
          : t('syncStatus.pending'),
        title: syncTime
          ? t('syncStatus.pendingAtTitle', { time: syncTime })
          : t('syncStatus.pendingTitle'),
        className: 'text-warn',
      }
    case 'review-needed':
      return {
        icon: <CloudAlert size={16} className="shrink-0" />,
        text: t('syncStatus.reviewNeeded'),
        title: t('syncStatus.reviewNeededTitle'),
        className: 'text-warn',
      }
    case 'local-only':
    default:
      return {
        // HardDrive = "salvo no aparelho"; estado normal (deslogado), não é falha.
        icon: <HardDrive size={16} className="shrink-0" />,
        text: t('syncStatus.local'),
        title: t('syncStatus.localTitle'),
        className: 'text-soft',
      }
  }
}

export function SyncStatusIndicator({ status, onForceSync, lastSyncedAt, saveFailed = false }: SyncStatusIndicatorProps) {
  const { t, i18n } = useTranslation('control')
  const config = getConfig(status, t, i18n.resolvedLanguage ?? i18n.language, lastSyncedAt)
  if (saveFailed) {
    return (
      <div role="status" className="flex min-h-9 items-center gap-1.5 text-sm font-semibold text-bad">
        <TriangleAlert size={16} className="shrink-0" />
        <span>{t('syncStatus.notSaved')}</span>
      </div>
    )
  }

  const isClickable = onForceSync !== undefined && status !== 'syncing'
  const sharedClassName = `flex min-h-9 items-center gap-1.5 text-sm ${isClickable ? 'min-h-11 ' : ''}${config.className}${isClickable ? ' pressable rounded-lg px-2 hover:bg-raised' : ''}`

  if (isClickable) {
    const actionLabel = status === 'review-needed'
      ? t('syncStatus.reviewAction')
      : t('syncStatus.syncNow')
    return (
      <button
        type="button"
        aria-live="polite"
        aria-atomic="true"
        title={actionLabel}
        aria-label={actionLabel}
        onClick={() => { void onForceSync() }}
        className={sharedClassName}
      >
        {config.icon}
        <span>{config.text}</span>
      </button>
    )
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      title={config.title}
      className={sharedClassName}
    >
      {config.icon}
      <span>{config.text}</span>
    </div>
  )
}
