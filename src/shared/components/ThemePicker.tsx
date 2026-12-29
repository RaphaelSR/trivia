import { Check } from 'lucide-react'
import { THEME_OPTIONS } from '@/shared/constants/theme'
import { useTranslation } from '@/shared/i18n'
import type { ThemeMode } from '@/shared/types/game'

type ThemePickerProps = {
  value: ThemeMode
  onChange: (theme: ThemeMode) => void
}

const groups = ['classic', 'animated', 'game', 'cinema'] as const

export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const { t } = useTranslation('game')

  return (
    <div className="grid gap-6">
      {groups.map((group) => (
        <section key={group} aria-labelledby={`theme-group-${group}`}>
          <h3 id={`theme-group-${group}`} className="mb-2 text-lg font-bold">{t(`themes.groups.${group}`)}</h3>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 md:grid-cols-4">
            {THEME_OPTIONS.filter(({ category }) => category === group).map(({ id, translationKey }) => {
              const selected = id === value
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange(id)}
                  className={`pressable rounded-2xl p-1.5 text-left ${selected ? 'bg-accent/15 text-accent-ink' : 'hover:bg-raised'}`}
                >
                  <span className="theme-preview relative block h-16 overflow-hidden rounded-xl" data-theme-preview={id} aria-hidden="true">
                    <span className="theme-preview__shape theme-preview__shape--one" />
                    <span className="theme-preview__shape theme-preview__shape--two" />
                    <span className="theme-preview__shape theme-preview__shape--three" />
                  </span>
                  <span className="flex min-h-10 items-center gap-1.5 px-1 pt-1 text-sm font-semibold leading-tight">
                    <span className="min-w-0 flex-1">{t(`themes.names.${translationKey}`)}</span>
                    {selected ? <Check size={18} className="shrink-0" /> : null}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
