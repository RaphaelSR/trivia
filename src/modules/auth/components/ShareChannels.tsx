import { Check, Copy, Mail, QrCode } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { LocalQrCode } from '@/shared/components/LocalQrCode'
import { useTranslation } from '@/shared/i18n'

type ShareChannelsProps = {
  url: string
  /** Completa os rótulos: "de Bob", "da partida". */
  label: string
}

/** Copiar, WhatsApp, e-mail e QR. O QR é gerado aqui: o convite não sai do app. */
export function ShareChannels({ url, label }: ShareChannelsProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const message = t('sharing.message', { url })
  const link = buttonClasses('outline')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void copy()} aria-label={t('sharing.copyLabel', { label })}>
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? t('sharing.copied') : t('sharing.copy')}
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('sharing.whatsappLabel', { label })}
          className={link}
        >
          <WhatsAppIcon />
          {t('channels.whatsapp', { ns: 'common' })}
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(t('sharing.emailSubject'))}&body=${encodeURIComponent(message)}`}
          aria-label={t('sharing.emailLabel', { label })}
          className={link}
        >
          <Mail size={18} />
          {t('channels.email', { ns: 'common' })}
        </a>
        <Button
          variant="outline"
          onClick={() => setShowQr((current) => !current)}
          aria-label={showQr ? t('sharing.hideQr') : t('sharing.showQr', { label })}
          aria-expanded={showQr}
        >
          <QrCode size={18} />
          {t('channels.qr', { ns: 'common' })}
        </Button>
      </div>
      {copyFailed ? (
        <input
          readOnly
          autoFocus
          value={url}
          aria-label={t('sharing.fallbackUrl')}
          onFocus={(event) => event.target.select()}
          className="field mt-2"
        />
      ) : null}
      {showQr ? (
        <div className="mt-4 flex justify-center">
          <LocalQrCode value={url} label={t('sharing.qrLabel', { label })} size={220} />
        </div>
      ) : null}
    </div>
  )
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 fill-current" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}
