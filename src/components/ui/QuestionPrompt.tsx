import { Check, ChevronDown, Copy, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import { MAX_FILMS, readFilmNames } from '@/modules/control/utils/questionPrompt'
import { useTranslation } from '@/shared/i18n'
import { Button } from './Button'

const LEVELS = [5, 10, 15, 20]
const AMOUNTS = [1, 2, 3]

const choice = (on: boolean) => `pressable min-h-11 min-w-11 rounded-xl px-3 font-semibold tabular-nums ${on ? 'bg-accent text-on-accent' : 'bg-raised'}`

/** Monta um pedido para a IA que a pessoa já usa. O jogo não fala com IA nenhuma. */
export function QuestionPrompt({ films }: { films: string[] }) {
  const { t } = useTranslation('play')
  const id = useId()
  const [names, setNames] = useState(films.join('\n'))
  const [levels, setLevels] = useState([5, 10, 20])
  const [perLevel, setPerLevel] = useState(2)
  const [result, setResult] = useState<'copied' | 'manual' | null>(null)

  const all = readFilmNames(names)
  const list = all.slice(0, MAX_FILMS)
  const prompt = [
    t('ai.prompt.intro', { count: perLevel, levels: levels.join(', ') }),
    t('ai.prompt.rules'),
    t('ai.prompt.format'),
    `${t('ai.prompt.films')}\n${list.map((film) => `- ${film}`).join('\n')}`,
  ].join('\n\n')
  const change = (update: () => void) => { update(); setResult(null) }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setResult('copied')
    } catch {
      setResult('manual')
    }
  }

  return (
    <details className="group mb-3 rounded-2xl bg-raised/60 px-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 font-semibold"><Sparkles size={18} className="shrink-0 text-accent-ink" /><span className="flex-1">{t('ai.title')}</span><ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" /></summary>
      <div className="grid gap-4 pb-4">
        <p className="text-soft">{t('ai.how')}</p>
        <div>
          <label htmlFor={id} className="mb-1 block font-semibold">{t('ai.films')}</label>
          <textarea id={id} rows={3} value={names} placeholder={t('ai.filmsExample')} onChange={(event) => change(() => setNames(event.target.value))} className="field min-h-24 resize-none bg-panel" />
          {all.length > MAX_FILMS ? <p role="status" className="mt-1 text-sm text-warn">{t('ai.limit', { count: MAX_FILMS })}</p> : null}
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div role="group" aria-label={t('ai.levels')}>
            <p className="mb-1 font-semibold">{t('ai.levels')}</p>
            <div className="flex gap-1.5">
              {LEVELS.map((level) => {
                const on = levels.includes(level)
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={on}
                    className={choice(on)}
                    onClick={() => change(() => setLevels((current) => on ? (current.length > 1 ? current.filter((item) => item !== level) : current) : [...current, level].sort((a, b) => a - b)))}
                  >{level}</button>
                )
              })}
            </div>
          </div>
          <div role="group" aria-label={t('ai.amount')}>
            <p className="mb-1 font-semibold">{t('ai.amount')}</p>
            <div className="flex gap-1.5">
              {AMOUNTS.map((amount) => (
                <button key={amount} type="button" aria-pressed={amount === perLevel} className={choice(amount === perLevel)} onClick={() => change(() => setPerLevel(amount))}>{amount}</button>
              ))}
            </div>
          </div>
        </div>
        <Button variant="secondary" disabled={!list.length} onClick={() => void copy()}>
          {result === 'copied' ? <Check size={18} /> : <Copy size={18} />}{t(result === 'copied' ? 'ai.copied' : 'ai.copy')}
        </Button>
        {result === 'copied' ? <p role="status" className="text-soft">{t('ai.next')}</p> : null}
        {result === 'manual' ? <textarea readOnly autoFocus rows={6} aria-label={t('ai.manual')} value={prompt} onFocus={(event) => event.target.select()} className="field bg-panel text-sm" /> : null}
      </div>
    </details>
  )
}
