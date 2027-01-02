import { Download } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { askToInstall, installWay, subscribeInstall, type InstallWay } from '@/shared/services/install.service'
import { useTranslation } from '@/shared/i18n'

type Steps = Exclude<InstallWay, 'prompt' | null>

/** Some quando o jogo já está instalado ou o navegador não instala nada. */
export function InstallButton({ className }: { className?: string }) {
  const { t } = useTranslation('common')
  const way = useSyncExternalStore(subscribeInstall, installWay)
  const [steps, setSteps] = useState<Steps | null>(null)

  return (
    <>
      {way ? (
        <Button variant="ghost" className={className} onClick={() => { if (way === 'prompt') void askToInstall(); else setSteps(way) }}>
          <Download size={20} />{t('install.open')}
        </Button>
      ) : null}
      {steps ? (
        <Modal isOpen title={t('install.title')} onClose={() => setSteps(null)}>
          <p className="text-soft">{t('install.why')}</p>
          <ol className="mt-4 grid list-decimal gap-3 pl-6 text-lg">
            {t(`install.steps.${steps}`).split('\n').map((step) => <li key={step}>{step}</li>)}
          </ol>
        </Modal>
      ) : null}
    </>
  )
}
