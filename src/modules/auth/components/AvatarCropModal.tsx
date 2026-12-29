import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Loader2, Minus, Plus, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import {
  calculateAvatarCrop,
  DEFAULT_AVATAR_CROP,
  normalizeAvatarCrop,
  PROFILE_AVATAR_MAX_ZOOM,
  type AvatarCrop,
} from '../services/profile-avatar.service'
import { useTranslation } from '@/shared/i18n'

type AvatarCropModalProps = {
  file: File
  busy: boolean
  error?: string | null
  onCancel: () => void
  onConfirm: (crop: AvatarCrop) => void
}

type ImageDimensions = {
  width: number
  height: number
}

export function AvatarCropModal({ file, busy, error, onCancel, onConfirm }: AvatarCropModalProps) {
  const { t } = useTranslation(['auth', 'common'])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const [dimensions, setDimensions] = useState<ImageDimensions | null>(null)
  const [crop, setCrop] = useState<AvatarCrop>(DEFAULT_AVATAR_CROP)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      imageRef.current = image
      setDimensions({ width: image.naturalWidth, height: image.naturalHeight })
      setLoadError(image.naturalWidth <= 0 || image.naturalHeight <= 0)
    }
    image.onerror = () => setLoadError(true)
    image.src = objectUrl

    return () => {
      imageRef.current = null
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  useEffect(() => {
    const canvas = canvasRef.current
    const image = imageRef.current
    if (!canvas || !image || !dimensions) return
    const context = canvas.getContext('2d')
    if (!context) return

    const cropRect = calculateAvatarCrop(dimensions.width, dimensions.height, crop)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.drawImage(
      image,
      cropRect.sourceX,
      cropRect.sourceY,
      cropRect.sourceSize,
      cropRect.sourceSize,
      0,
      0,
      canvas.width,
      canvas.height,
    )
  }, [crop, dimensions])

  function updateZoom(nextZoom: number) {
    if (!dimensions) return
    setCrop((current) => normalizeAvatarCrop(dimensions.width, dimensions.height, {
      ...current,
      zoom: nextZoom,
    }))
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!dimensions || busy) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const previousPointer = pointerRef.current
    const canvas = canvasRef.current
    if (!previousPointer || previousPointer.id !== event.pointerId || !dimensions || !canvas) return

    const viewportSize = Math.max(1, canvas.getBoundingClientRect().width)
    const deltaX = event.clientX - previousPointer.x
    const deltaY = event.clientY - previousPointer.y
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }

    setCrop((current) => {
      const normalized = normalizeAvatarCrop(dimensions.width, dimensions.height, current)
      const sourceSize = Math.min(dimensions.width, dimensions.height) / normalized.zoom
      return normalizeAvatarCrop(dimensions.width, dimensions.height, {
        ...normalized,
        // A imagem acompanha o dedo: arrastar para a direita desloca o ponto
        // focal para a esquerda na imagem original.
        focusX: normalized.focusX - (deltaX * sourceSize) / (viewportSize * dimensions.width),
        focusY: normalized.focusY - (deltaY * sourceSize) / (viewportSize * dimensions.height),
      })
    })
  }

  function releasePointer(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (pointerRef.current?.id === event.pointerId) pointerRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const ready = Boolean(dimensions && !loadError)

  return (
    <Modal
      isOpen
      onClose={onCancel}
      dismissible={!busy}
      title={t('avatar.crop.title')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>{t('actions.cancel', { ns: 'common' })}</Button>
          <Button disabled={!ready || busy} onClick={() => onConfirm(crop)}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : null}
            {busy ? t('avatar.crop.saving') : t('avatar.crop.use')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="relative mx-auto aspect-square w-full max-w-[min(74vw,20rem)] overflow-hidden rounded-2xl bg-raised">
          <canvas
            ref={canvasRef}
            width={512}
            height={512}
            aria-label={t('avatar.crop.preview')}
            className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={releasePointer}
            onPointerCancel={releasePointer}
          />
          {ready ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_var(--color-overlay)]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
              {loadError
                ? <p role="alert">{t('avatar.crop.loadError')}</p>
                : <Loader2 size={28} className="animate-spin" aria-label={t('avatar.crop.loading')} />}
            </div>
          )}
        </div>
        <p className="text-center text-sm text-soft">{t('avatar.crop.dragHint')}</p>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            disabled={!ready || busy || crop.zoom <= 1}
            aria-label={t('avatar.crop.zoomOut')}
            onClick={() => updateZoom(crop.zoom - 0.1)}
          >
            <Minus size={18} />
          </Button>
          <input
            type="range"
            min="1"
            max={PROFILE_AVATAR_MAX_ZOOM}
            step="0.01"
            value={crop.zoom}
            aria-label={t('avatar.crop.zoom')}
            disabled={!ready || busy}
            onChange={(event) => updateZoom(Number(event.target.value))}
            className="h-11 min-w-0 flex-1 accent-[var(--color-primary)]"
          />
          <Button
            variant="ghost"
            size="icon"
            disabled={!ready || busy || crop.zoom >= PROFILE_AVATAR_MAX_ZOOM}
            aria-label={t('avatar.crop.zoomIn')}
            onClick={() => updateZoom(crop.zoom + 0.1)}
          >
            <Plus size={18} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={!ready || busy}
            aria-label={t('avatar.crop.reset')}
            onClick={() => setCrop(DEFAULT_AVATAR_CROP)}
          >
            <RotateCcw size={18} />
          </Button>
        </div>
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      </div>
    </Modal>
  )
}
