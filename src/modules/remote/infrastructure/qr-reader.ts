import jsQR from 'jsqr'

/** Um quadro menor basta para o QR e poupa o celular. */
const LONGEST_SIDE = 720
const EVERY_MS = 160

/**
 * Lê QR pela câmera até `signal` ser cancelado. Cada texto encontrado vai para `onText`.
 * Nada sai do celular: a imagem é analisada aqui e descartada.
 */
export async function readQrFromCamera(video: HTMLVideoElement, onText: (text: string) => void, signal: AbortSignal): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } })
  const release = () => stream.getTracks().forEach((track) => track.stop())
  // A permissão pode demorar: quem desistiu nesse meio-tempo não liga a câmera.
  if (signal.aborted) {
    release()
    return
  }
  signal.addEventListener('abort', release, { once: true })
  video.srcObject = stream
  try {
    await video.play()
  } catch (error) {
    release()
    throw error
  }
  if (signal.aborted) return

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const timer = window.setInterval(() => {
    const { videoWidth, videoHeight } = video
    if (!context || !videoWidth) return
    const scale = Math.min(1, LONGEST_SIDE / Math.max(videoWidth, videoHeight))
    canvas.width = Math.round(videoWidth * scale)
    canvas.height = Math.round(videoHeight * scale)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
    if (found?.data) onText(found.data)
  }, EVERY_MS)
  signal.addEventListener('abort', () => window.clearInterval(timer), { once: true })
}
