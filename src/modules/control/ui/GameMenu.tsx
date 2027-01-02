import {
  BookOpen,
  CircleHelp,
  CircleUser,
  Coins,
  Disc3,
  Flag,
  FolderOpen,
  History,
  ListOrdered,
  LogOut,
  Palette,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Trophy,
  Users,
  UsersRound,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import { hasPrivacyChoices, openPrivacyChoices } from '@/shared/services/privacy.service'
import type { DialogId } from '../types/control.types'

type GameMenuProps = {
  isOpen: boolean
  title: string
  isDemo: boolean
  accountAvailable: boolean
  remoteAvailable?: boolean
  onClose: () => void
  onOpen: (dialog: DialogId) => void
  onExit: () => void
  status?: ReactNode
}

/** Tudo o que não é a rodada, em quatro grupos. */
export function GameMenu({ isOpen, title, isDemo, accountAvailable, remoteAvailable = false, onClose, onOpen, onExit, status }: GameMenuProps) {
  const { t } = useTranslation(['play', 'common'])
  type Item = { icon: LucideIcon; label: string; dialog: DialogId; hidden?: boolean }
  const groups: Array<{ title: string; items: Item[] }> = [
    {
      title: t('menu.teams'),
      items: [
        { icon: UsersRound, label: t('menu.editTeams'), dialog: 'teams' },
        { icon: ListOrdered, label: t('menu.order'), dialog: 'order' },
      ],
    },
    {
      title: t('menu.questions'),
      items: [
        { icon: BookOpen, label: t('menu.library'), dialog: 'library' },
        { icon: Disc3, label: t('menu.roulette'), dialog: 'roulette' },
      ],
    },
    {
      title: t('menu.game'),
      items: [
        { icon: ScrollText, label: t('menu.rules'), dialog: 'rules' },
        { icon: Smartphone, label: t('menu.remote'), dialog: 'remote', hidden: !remoteAvailable },
        { icon: Users, label: t('menu.audience'), dialog: 'audience', hidden: !remoteAvailable },
        { icon: Trophy, label: t('menu.scoreboard'), dialog: 'scoreboard' },
        { icon: Coins, label: t('menu.bet'), dialog: 'bet' },
        { icon: Flag, label: t('menu.final'), dialog: 'end' },
        { icon: FolderOpen, label: t('menu.games'), dialog: 'sessions', hidden: isDemo },
        { icon: History, label: t('menu.versions'), dialog: 'versions', hidden: isDemo },
        { icon: RotateCcw, label: t('menu.reset'), dialog: 'reset' },
      ],
    },
    {
      title: t('menu.settings'),
      items: [
        { icon: Palette, label: t('menu.look'), dialog: 'themes' },
        { icon: Volume2, label: t('menu.sound'), dialog: 'sounds' },
        { icon: CircleUser, label: t('menu.account'), dialog: 'account', hidden: !accountAvailable },
        { icon: CircleHelp, label: t('menu.help'), dialog: 'help' },
      ],
    },
  ]
  const row = 'pressable flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-medium hover:bg-raised'

  return (
    <Modal isOpen={isOpen} title={title} onClose={onClose} placement="side">
      {status ? <div className="mb-2 text-sm">{status}</div> : null}
      <div className="grid gap-4">
        {groups.map((group) => (
          <section key={group.title}>
            <h3 className="px-3 pb-1 text-sm font-semibold text-soft">{group.title}</h3>
            {group.items.filter((item) => !item.hidden).map(({ icon: Icon, label, dialog }) => (
              <button key={dialog} type="button" className={row} onClick={() => onOpen(dialog)}>
                <Icon size={20} className="shrink-0 text-accent-ink" />
                {label}
              </button>
            ))}
          </section>
        ))}
        <div className="border-t border-line pt-3">
          {hasPrivacyChoices() ? (
            <button type="button" className={row} onClick={() => { onClose(); openPrivacyChoices() }}>
              <ShieldCheck size={20} className="shrink-0 text-soft" />
              {t('common:privacy')}
            </button>
          ) : null}
          <button type="button" className={row} onClick={onExit}>
            <LogOut size={20} className="shrink-0 text-soft" />
            {t('menu.exit')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
