import { Camera, ClipboardPaste, House, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { buttonClasses } from '@/components/ui/button-classes'
import { useTranslation } from '@/shared/i18n'
import { isAudienceLink, loadLastRoom, roomFromText } from '../infrastructure/remote-room'
import { RemoteFrame } from './RemoteFrame'

/**
 * Entrada do controle para quem abriu o Trivia já instalado: no iPhone, a câmera
 * do sistema abre o link no navegador, não no app. Aqui o app lê o código sozinho.
 */
export function RemoteConnect({ badLink }: { badLink: boolean }) {
  const { t } = useTranslation(['remote', 'common'])
  const navigate = useNavigate()
  const [scanning, setScanning] = useState(false)
  const [problem, setProblem] = useState<'blocked' | 'otherCode' | null>(null)
  const [link, setLink] = useState('')
  const [last] = useState(loadLastRoom)

  // Só o código é aproveitado: o endereço que veio no QR nunca é aberto.
  const enter = (text: string) => {
    const room = roomFromText(text)
    if (room) navigate(`/${isAudienceLink(text) ? 'turma' : 'remote'}#${room}`)
    else setProblem('otherCode')
  }

  return (
    <RemoteFrame>
      <header className="flex shrink-0 items-center gap-1 px-2 py-2">
        <Link to="/" aria-label={t('connect.home')} className={buttonClasses('ghost', 'icon')}><House size={22} /></Link>
        <h1 className="text-xl font-bold">{t('connect.title')}</h1>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {badLink && !scanning ? <p role="alert" className="font-semibold text-bad">{t('status.invalid')}</p> : null}
        {scanning ? (
          <QrCamera onText={enter} onProblem={() => { setScanning(false); setProblem('blocked') }} />
        ) : (
          <p className="text-lg text-soft">{t('connect.how')}</p>
        )}
        {problem ? <p role="alert" className="text-bad">{t(`connect.${problem}`)}</p> : null}
        {scanning ? (
          <Button variant="secondary" size="lg" onClick={() => setScanning(false)}>{t('common:actions.cancel')}</Button>
        ) : (
          <Button size="lg" onClick={() => { setProblem(null); setScanning(true) }}><Camera size={22} />{t('connect.scan')}</Button>
        )}
        {last && !scanning ? (
          <Button variant="secondary" size="lg" onClick={() => navigate(`/remote#${last}`)}><RotateCcw size={20} />{t('connect.last')}</Button>
        ) : null}
        <form className="mt-2 grid gap-2" onSubmit={(event) => { event.preventDefault(); enter(link) }}>
          <label htmlFor="remote-link" className="text-sm font-semibold text-soft">{t('connect.paste')}</label>
          <div className="flex gap-2">
            <input
              id="remote-link"
              type="url"
              inputMode="url"
              autoComplete="off"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              className="field flex-1"
            />
            <Button type="submit" variant="outline" disabled={!link.trim()}><ClipboardPaste size={18} />{t('connect.enter')}</Button>
          </div>
        </form>
      </main>
    </RemoteFrame>
  )
}

function QrCamera({ onText, onProblem }: { onText: (text: string) => void; onProblem: () => void }) {
  const { t } = useTranslation('remote')
  const videoRef = useRef<HTMLVideoElement>(null)
  const handlers = useRef({ onText, onProblem })
  useEffect(() => { handlers.current = { onText, onProblem } })

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const leaving = new AbortController()
    import('../infrastructure/qr-reader')
      .then(({ readQrFromCamera }) => readQrFromCamera(video, (text) => handlers.current.onText(text), leaving.signal))
      .catch(() => { if (!leaving.signal.aborted) handlers.current.onProblem() })
    return () => leaving.abort()
  }, [])

  return <video ref={videoRef} aria-label={t('connect.camera')} muted playsInline className="aspect-square w-full rounded-3xl bg-raised object-cover" />
}
