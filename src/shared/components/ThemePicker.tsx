import { Check } from 'lucide-react'
import { useState } from 'react'
import { THEME_CATEGORIES, THEME_OPTIONS, type ThemeCategory } from '@/shared/constants/theme'
import { useTranslation } from '@/shared/i18n'
import type { ThemeMode } from '@/shared/types/game'

type ThemePickerProps = {
  value: ThemeMode
  onChange: (theme: ThemeMode) => void
}

export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const { t } = useTranslation('game')
  const [filter, setFilter] = useState<ThemeCategory | 'all'>('all')
  const groups = filter === 'all' ? THEME_CATEGORIES : [filter]

  return (
    <div>
      <div role="group" aria-label={t('themes.filter')} className="mb-5 flex flex-wrap gap-1.5">
        {(['all', ...THEME_CATEGORIES] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`pressable min-h-11 rounded-full px-4 text-sm font-semibold ${filter === id ? 'bg-accent text-on-accent' : 'bg-raised text-soft hover:text-ink'}`}
          >
            {id === 'all' ? t('themes.all') : t(`themes.groups.${id}`)}
          </button>
        ))}
      </div>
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
                    data-theme-option={id}
                    onClick={() => onChange(id)}
                    className={`pressable rounded-2xl p-1.5 text-left ${selected ? 'bg-accent/15 text-accent-ink' : 'hover:bg-raised'}`}
                  >
                    <img
                      src={`/theme-previews/${id}.webp`}
                      alt=""
                      data-theme-preview={id}
                      width={320}
                      height={180}
                      loading="lazy"
                      decoding="async"
                      className="block aspect-video w-full rounded-xl bg-raised object-cover"
                    />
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
    </div>
  )
}
