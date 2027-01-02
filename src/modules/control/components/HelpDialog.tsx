import { ArrowLeft, ChevronRight, CirclePlay } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import { PromoDialog } from '@/shared/components/PromoDialog'
import { HELP_GROUPS, hasHelpVideo, type HelpTopic } from './help-topics'

const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('help')
  const [topic, setTopic] = useState<HelpTopic | null>(null)
  const [search, setSearch] = useState('')
  const [promo, setPromo] = useState(false)
  const lastTopicRef = useRef<HelpTopic | null>(null)

  // Ao voltar para a lista, o foco e a rolagem voltam ao assunto que estava aberto.
  useEffect(() => {
    if (topic || !lastTopicRef.current) return
    document.getElementById(`help-${lastTopicRef.current}`)?.focus()
  }, [topic])

  if (promo) return <PromoDialog onClose={() => setPromo(false)} />

  if (topic) {
    return (
      <Modal isOpen title={t(`topics.${topic}.title`)} onClose={onClose} size="lg">
        <HelpArticle key={topic} topic={topic} onBack={() => setTopic(null)} />
      </Modal>
    )
  }

  const words = plain(search).split(/\s+/).filter(Boolean)
  const matches = (id: HelpTopic) => {
    const content = plain([t(`topics.${id}.title`), t(`topics.${id}.text`), t(`topics.${id}.steps`)].join(' '))
    return words.every((word) => content.includes(word))
  }
  const groups = HELP_GROUPS
    .map((group) => ({ ...group, topics: group.topics.filter(matches) }))
    .filter(({ topics }) => topics.length > 0)

  return (
    <Modal isOpen title={t('title')} onClose={onClose} size="lg">
      <input
        type="search"
        value={search}
        aria-label={t('search')}
        placeholder={t('search')}
        onChange={(event) => setSearch(event.target.value)}
        className="field mb-3"
      />
      {words.length ? null : (
        <Button variant="secondary" onClick={() => setPromo(true)} className="mb-4 w-full"><CirclePlay size={20} />{t('promo.open')}</Button>
      )}
      {groups.length ? (
        <div className="grid items-start gap-x-8 gap-y-5 sm:grid-cols-2">
          {groups.map((group) => (
            <section key={group.id}>
              <h3 className="px-3 pb-1 text-sm font-semibold text-soft">{t(`groups.${group.id}`)}</h3>
              <ul>
                {group.topics.map((id) => (
                  <li key={id}>
                    <button
                      id={`help-${id}`}
                      type="button"
                      onClick={() => {
                        lastTopicRef.current = id
                        setTopic(id)
                      }}
                      className="pressable flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left font-medium hover:bg-raised"
                    >
                      <span className="min-w-0 flex-1">{t(`topics.${id}.title`)}</span>
                      {hasHelpVideo(id) ? <CirclePlay size={18} role="img" aria-label={t('hasVideo')} className="shrink-0 text-accent-ink" /> : null}
                      <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-soft" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : <p role="status" className="py-8 text-center text-soft">{t('nothing')}</p>}
    </Modal>
  )
}

function HelpArticle({ topic, onBack }: { topic: HelpTopic; onBack: () => void }) {
  const { t } = useTranslation('help')
  const steps: string[] = t(`topics.${topic}.steps`).split('\n').filter(Boolean)

  return (
    <article>
      <Button variant="ghost" size="sm" autoFocus onClick={onBack} className="-ml-3 mb-2"><ArrowLeft size={18} />{t('back')}</Button>
      <p className="whitespace-pre-line text-lg">{t(`topics.${topic}.text`)}</p>
      {hasHelpVideo(topic) ? <HelpVideo topic={topic} /> : null}
      {steps.length ? (
        <ol className="mt-5 grid gap-3">
          {steps.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent-ink">{index + 1}</span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </article>
  )
}

/** Sem internet o vídeo some; os passos escritos bastam. */
function HelpVideo({ topic }: { topic: HelpTopic }) {
  const { t } = useTranslation('help')
  const [failed, setFailed] = useState(false)
  const [calm] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  if (failed) return null

  return (
    <video
      src={`/help/${topic}.mp4`}
      poster={`/help/${topic}.jpg`}
      aria-label={t('video', { title: t(`topics.${topic}.title`) })}
      className="mt-4 aspect-[8/5] w-full rounded-2xl border border-line bg-raised"
      autoPlay={!calm}
      muted
      loop
      playsInline
      controls
      onError={() => setFailed(true)}
    />
  )
}
