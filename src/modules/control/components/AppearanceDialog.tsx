import { Palette, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { Modal } from '@/components/ui/Modal'
import { SoundSettingsPanel } from '@/components/ui/SoundSettingsModal'
import { ThemePicker } from '@/shared/components/ThemePicker'
import { useTranslation } from '@/shared/i18n'

type AppearanceTab = 'themes' | 'sounds'

type AppearanceDialogProps = {
  initialTab?: AppearanceTab
  onClose: () => void
}

export function AppearanceDialog({ initialTab = 'themes', onClose }: AppearanceDialogProps) {
  const { t } = useTranslation('play')
  const { theme, setTheme } = useThemeMode()
  const [tab, setTab] = useState<AppearanceTab>(initialTab)
  const tabs = [
    { id: 'themes' as const, label: t('appearance.themes'), icon: Palette },
    { id: 'sounds' as const, label: t('appearance.sounds'), icon: Volume2 },
  ]

  return (
    <Modal isOpen title={t('appearance.title')} onClose={onClose} size="lg">
      <div role="group" className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-raised p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`pressable flex min-h-11 items-center justify-center gap-2 rounded-lg font-semibold ${tab === id ? 'bg-accent text-on-accent' : 'text-soft hover:text-ink'}`}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      {tab === 'themes'
        ? <ThemePicker value={theme} onChange={setTheme} />
        : <SoundSettingsPanel currentTheme={theme} />}
    </Modal>
  )
}
