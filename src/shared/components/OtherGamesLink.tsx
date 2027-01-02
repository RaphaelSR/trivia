import { ArrowUpRight, Gamepad2 } from 'lucide-react'
import { buttonClasses } from '@/components/ui/button-classes'
import { OTHER_GAMES_URL } from '@/shared/constants/links'
import { useTranslation } from '@/shared/i18n'

/** Indicação de outros jogos para a mesma turma. Abre em outra aba: a partida daqui continua aberta. */
export function OtherGamesLink({ className = '' }: { className?: string }) {
  const { t } = useTranslation('play')
  return (
    <a href={OTHER_GAMES_URL} target="_blank" rel="noopener noreferrer" className={`${buttonClasses('ghost')} ${className}`}>
      <Gamepad2 size={20} className="shrink-0" />{t('otherGames')}<ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
    </a>
  )
}
