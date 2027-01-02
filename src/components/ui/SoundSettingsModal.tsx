import { ChevronDown, Play } from 'lucide-react'
import { useId, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useSoundSettings } from '@/hooks/useSoundSettings'
import { useTranslation } from '@/shared/i18n'
import { playSound, previewThemeAudio, unlockAudio } from '@/shared/services/audio.service'
import type { SoundMode, VisualEffectsMode } from '@/shared/services/sound-settings'
import { getPace, PACES, setPace, subscribePace } from '@/shared/theme/pace'
import type { ThemeMode } from '@/shared/types/game'
import { Button } from './Button'

const soundModes: readonly SoundMode[] = ['off', 'theme', 'all']
const visualModes: readonly VisualEffectsMode[] = ['full', 'ambient', 'still']
const themeSwitches = ['ambience', 'sceneEffects'] as const
const gameSwitches = ['ui', 'timer', 'feedback', 'roulette'] as const

type ChoiceProps<T extends string> = {
  title: string
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
}

function Choice<T extends string>({ title, value, options, onChange }: ChoiceProps<T>) {
  const titleId = useId()

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    const next = (target + options.length) % options.length
    event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
    onChange(options[next].value)
  }

  return (
    <section>
      <h3 id={titleId} className="mb-2 text-lg font-bold">{title}</h3>
      <div role="radiogroup" aria-labelledby={titleId} className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1">
        {options.map((option, index) => {
          const selected = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => move(event, index)}
              className={`pressable min-h-11 rounded-lg px-2 font-semibold leading-tight ${selected ? 'bg-accent text-on-accent' : 'text-soft hover:text-ink'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

type VolumeProps = {
  label: string
  value: number
  disabled: boolean
  onChange: (value: number) => void
}

function Volume({ label, value, disabled, onChange }: VolumeProps) {
  return (
    <label className={`flex min-h-11 flex-1 items-center gap-4 ${disabled ? 'opacity-45' : ''}`}>
      <span className="shrink-0 font-medium sm:w-32">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        disabled={disabled}
        value={Math.round(value * 100)}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="h-11 w-full min-w-0 accent-accent disabled:cursor-not-allowed"
      />
    </label>
  )
}

type SwitchProps = {
  label: string
  checked: boolean
  disabled: boolean
  onChange: (value: boolean) => void
}

function Switch({ label, checked, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 text-left font-medium disabled:cursor-not-allowed disabled:opacity-45"
    >
      {label}
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${checked ? 'bg-accent' : 'bg-line'}`}>
        <span className={`h-5 w-5 rounded-full transition-transform ${checked ? 'translate-x-5 bg-on-accent' : 'bg-ink'}`} />
      </span>
    </button>
  )
}

export function SoundSettingsPanel({ currentTheme }: { currentTheme: ThemeMode }) {
  const { t } = useTranslation('control')
  const { settings, update } = useSoundSettings()
  const pace = useSyncExternalStore(subscribePace, getPace)
  const themeOff = settings.mode === 'off'
  const gameOff = settings.mode !== 'all'

  const test = () => {
    if (gameOff || !settings.feedback) previewThemeAudio(currentTheme)
    else void unlockAudio().then((ready) => { if (ready) playSound('correct') })
  }

  return (
    <div className="grid gap-6">
      <div>
        <Choice
          title={t('sound.mode')}
          value={settings.mode}
          options={soundModes.map((value) => ({ value, label: t(`sound.modes.${value}`) }))}
          onChange={(mode) => {
            update({ mode })
            if (mode !== 'off') void unlockAudio()
          }}
        />
        <div className="mt-2 flex items-center gap-4">
          <Volume label={t('sound.volume')} value={settings.volume} disabled={themeOff} onChange={(volume) => update({ volume })} />
          <Button variant="outline" disabled={themeOff} onClick={test}><Play size={18} />{t('sound.test')}</Button>
        </div>
      </div>

      <Choice
        title={t('sound.motion')}
        value={settings.visualEffects}
        options={visualModes.map((value) => ({ value, label: t(`sound.motionModes.${value}`) }))}
        onChange={(visualEffects) => update({ visualEffects })}
      />

      <Choice
        title={t('sound.pace')}
        value={pace}
        options={PACES.map((value) => ({ value, label: t(`sound.paces.${value}`) }))}
        onChange={setPace}
      />

      <details className="group border-t border-line">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-lg font-bold [&::-webkit-details-marker]:hidden">
          {t('sound.fineTune')}
          <ChevronDown size={20} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-x-10 gap-y-5 pb-2 sm:grid-cols-2">
          <section aria-label={t('sound.theme')}>
            <Volume label={t('sound.theme')} value={settings.themeVolume} disabled={themeOff} onChange={(themeVolume) => update({ themeVolume })} />
            {themeSwitches.map((key) => (
              <Switch key={key} label={t(`sound.${key}`)} checked={settings[key]} disabled={themeOff} onChange={(value) => update({ [key]: value })} />
            ))}
          </section>
          <section aria-label={t('sound.game')}>
            <Volume label={t('sound.game')} value={settings.gameVolume} disabled={gameOff} onChange={(gameVolume) => update({ gameVolume })} />
            {gameSwitches.map((key) => (
              <Switch key={key} label={t(`sound.${key}`)} checked={settings[key]} disabled={gameOff} onChange={(value) => update({ [key]: value })} />
            ))}
          </section>
        </div>
      </details>
    </div>
  )
}
