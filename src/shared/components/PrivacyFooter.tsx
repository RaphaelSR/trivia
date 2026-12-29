import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import { hasPrivacyChoices, openPrivacyChoices } from '@/shared/services/privacy.service'

/** Substitui o botão flutuante do script, que cobria os botões do topo. */
export function PrivacyFooter() {
  const { t } = useTranslation('common')
  if (!hasPrivacyChoices()) return null

  return (
    <footer className="relative z-10 flex justify-center px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <Button variant="ghost" size="sm" className="bg-panel/90" onClick={openPrivacyChoices}>{t('privacy')}</Button>
    </footer>
  )
}
