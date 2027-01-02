import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import chapters from '@/shared/constants/promo-chapters.json'
import { useTranslation } from '@/shared/i18n'
import type { help } from '@/shared/i18n/locales/pt-BR/help'

type Chapter = keyof typeof help.promo.chapter

/** Abertura e encerramento não são assunto de ninguém. */
const CHAPTERS = chapters.filter(({ id }) => id !== 'intro' && id !== 'end') as Array<{ id: Chapter; start: number }>

/** Uma partida inteira em poucos minutos, gravada por scripts/record-promo.mjs. */
export function PromoDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('help')
  const videoRef = useRef<HTMLVideoElement>(null)
  const [current, setCurrent] = useState<Chapter | null>(null)
  const [failed, setFailed] = useState(false)
  const [calm] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

  const open = ({ id, start }: { id: Chapter; start: number }) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = start + 0.1
    setCurrent(id)
    void video.play().catch(() => undefined)
  }

  return (
    <Modal isOpen title={t('promo.title')} onClose={onClose} size="xl">
      {failed ? <p role="alert" className="py-10 text-center text-lg">{t('promo.failed')}</p> : (
        <>
          <video
            ref={videoRef}
            src="/promo/trivia.mp4"
            poster="/promo/trivia.jpg"
            aria-label={t('promo.video')}
            className="mx-auto aspect-video w-full max-w-[calc(62dvh*16/9)] rounded-2xl bg-raised"
            autoPlay={!calm}
            muted
            playsInline
            controls
            onError={() => setFailed(true)}
            onTimeUpdate={({ currentTarget }) => (
              setCurrent(CHAPTERS.filter(({ start }) => start <= currentTarget.currentTime).at(-1)?.id ?? null)
            )}
          />
          <div role="group" aria-label={t('promo.chapters')} className="mt-3 flex flex-wrap justify-center gap-1.5">
            {CHAPTERS.map((chapter) => (
              <Button
                key={chapter.id}
                size="sm"
                variant={chapter.id === current ? 'primary' : 'secondary'}
                aria-pressed={chapter.id === current}
                onClick={() => open(chapter)}
                className="min-h-11"
              >
                {t(`promo.chapter.${chapter.id}`)}
              </Button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
