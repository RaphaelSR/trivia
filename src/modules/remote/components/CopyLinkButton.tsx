import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'

export function CopyLinkButton({ url }: { url: string }) {
  const { t } = useTranslation('remote')
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <Button variant="ghost" onClick={() => void copy()}>
      {copied ? <Check size={18} /> : <Copy size={18} />}{t(copied ? 'host.copied' : 'host.copy')}
    </Button>
  )
}
