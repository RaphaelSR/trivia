import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CELEBRATIONS, type CelebrationShape } from '@/shared/theme/celebrations'
import { onThemeMoment } from '@/shared/theme/theme-moments'
import type { ThemeMode } from '@/shared/types/game'

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  angle: number
  spin: number
  phase: number
  age: number
  ttl: number
  delay: number
  color: string
  shape: CelebrationShape
}

const MAX_PIECES = 260
const TAU = Math.PI * 2

/**
 * Papel picado, pétalas ou bolhas do tema na frente do jogo, só nos momentos de
 * festa. Sem peças no ar, não há nenhum quadro sendo desenhado.
 */
export function ThemeCelebration({ theme }: { theme: ThemeMode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const { shapes, colors } = CELEBRATIONS[theme]
    const pick = <T,>(values: readonly T[]) => values[Math.floor(Math.random() * values.length)]
    let pieces: Piece[] = []
    let frame = 0
    let last = 0
    let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 }

    const add = (x: number, y: number, angle: number, speed: number, delay = 0) => {
      if (pieces.length >= MAX_PIECES) return
      pieces.push({
        x, y, delay,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 7 + Math.random() * 9,
        angle: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 7,
        phase: Math.random() * TAU,
        age: 0,
        ttl: 2.4 + Math.random() * 1.6,
        color: pick(colors),
        shape: pick(shapes),
      })
    }

    const cannons = (delay: number, amount: number) => {
      const { innerWidth: width, innerHeight: height } = window
      const power = Math.min(1500, height * 1.55)
      for (let index = 0; index < amount; index += 1) {
        const left = index % 2 === 0
        const angle = left ? -Math.PI * (0.24 + Math.random() * 0.2) : -Math.PI * (0.56 + Math.random() * 0.2)
        add(left ? -10 : width + 10, height * 0.92, angle, power * (0.55 + Math.random() * 0.6), delay + Math.random() * 0.12)
      }
    }

    const draw = (time: number) => {
      const context = canvas?.getContext('2d')
      if (!canvas || !context) return
      const delta = Math.min(0.05, (time - last) / 1000)
      last = time
      const ratio = Math.min(1.5, window.devicePixelRatio || 1)
      const width = Math.round(window.innerWidth * ratio)
      const height = Math.round(window.innerHeight * ratio)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      pieces = pieces.filter((piece) => piece.age < piece.ttl && piece.y < window.innerHeight + 40)
      pieces.forEach((piece) => {
        if (piece.delay > 0) {
          piece.delay -= delta
          return
        }
        const floats = piece.shape === 'bubble'
        const drag = Math.exp(-(floats ? 2.4 : 1.7) * delta)
        piece.age += delta
        piece.vx *= drag
        piece.vy = piece.vy * drag + (floats ? -120 : 520) * delta
        piece.x += (piece.vx + Math.sin(piece.age * 3 + piece.phase) * 34) * delta
        piece.y += piece.vy * delta
        piece.angle += piece.spin * delta
        context.save()
        context.globalAlpha = Math.min(1, (piece.ttl - piece.age) * 2)
        context.translate(piece.x, piece.y)
        if (piece.shape !== 'note' && piece.shape !== 'glyph') context.rotate(piece.angle)
        drawPiece(context, piece)
        context.restore()
      })
      if (pieces.length > 0) {
        frame = window.requestAnimationFrame(draw)
      } else {
        frame = 0
        context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      }
    }

    const start = () => {
      if (frame) return
      last = performance.now()
      frame = window.requestAnimationFrame(draw)
    }

    const unsubscribe = onThemeMoment((moment, place = pointer) => {
      if (reducedMotion.matches || document.hidden || moment === 'wrong') return
      if (moment === 'card-open') {
        for (let index = 0; index < 14; index += 1) {
          add(place.x, place.y, (index / 14) * TAU, 220 + Math.random() * 240)
        }
      } else if (moment === 'correct') {
        cannons(0, 90)
      } else {
        [0.2, 1.1, 2.1].forEach((delay) => cannons(delay, 84))
      }
      start()
    })
    const track = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
    }
    window.addEventListener('pointerdown', track, { capture: true, passive: true })

    return () => {
      unsubscribe()
      window.removeEventListener('pointerdown', track, { capture: true })
      window.cancelAnimationFrame(frame)
    }
  }, [theme])

  // Fora da tela do jogo, para passar também na frente da janela de fim de partida.
  return createPortal(
    <canvas
      ref={canvasRef}
      data-theme-celebration={theme}
      className="pointer-events-none fixed inset-0 z-[60] h-full w-full"
      aria-hidden="true"
    />,
    document.body,
  )
}

function drawPiece(context: CanvasRenderingContext2D, { shape, size, color, age, phase }: Piece) {
  context.fillStyle = color
  context.strokeStyle = color
  context.beginPath()
  switch (shape) {
    case 'confetti':
      context.scale(1, Math.cos(age * 9 + phase))
      context.fillRect(-size * 0.5, -size * 0.3, size, size * 0.6)
      break
    case 'heart':
      context.moveTo(0, size * 0.6)
      context.bezierCurveTo(-size * 1.1, -size * 0.1, -size * 0.5, -size * 0.9, 0, -size * 0.3)
      context.bezierCurveTo(size * 0.5, -size * 0.9, size * 1.1, -size * 0.1, 0, size * 0.6)
      context.fill()
      break
    case 'star':
      for (let index = 0; index < 10; index += 1) {
        const radius = index % 2 ? size * 0.32 : size * 0.75
        const angle = (index / 10) * TAU - Math.PI / 2
        context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
      }
      context.fill()
      break
    case 'petal':
    case 'leaf':
      context.scale(1, 0.55 + Math.abs(Math.cos(age * 4 + phase)) * 0.45)
      context.moveTo(-size * 0.8, 0)
      context.quadraticCurveTo(0, -size * 0.75, size * 0.8, 0)
      context.quadraticCurveTo(0, size * 0.75, -size * 0.8, 0)
      context.fill()
      if (shape === 'leaf') {
        context.strokeStyle = 'rgba(0,0,0,0.25)'
        context.lineWidth = 1
        context.beginPath()
        context.moveTo(-size * 0.7, 0)
        context.lineTo(size * 0.7, 0)
        context.stroke()
      }
      break
    case 'ball':
      context.arc(0, 0, size * 0.7, 0, TAU)
      context.fill()
      context.strokeStyle = 'rgba(0,0,0,0.35)'
      context.lineWidth = 1.2
      context.stroke()
      context.beginPath()
      context.moveTo(-size * 0.7, 0)
      context.quadraticCurveTo(0, size * 0.4, size * 0.7, 0)
      context.moveTo(0, -size * 0.7)
      context.quadraticCurveTo(size * 0.4, 0, 0, size * 0.7)
      context.stroke()
      break
    case 'snow':
      context.lineWidth = 1.6
      for (let arm = 0; arm < 6; arm += 1) {
        const angle = (arm / 6) * TAU
        context.moveTo(0, 0)
        context.lineTo(Math.cos(angle) * size * 0.7, Math.sin(angle) * size * 0.7)
      }
      context.stroke()
      break
    case 'bubble':
      context.arc(0, 0, size * 0.8, 0, TAU)
      context.lineWidth = 1.6
      context.stroke()
      context.globalAlpha *= 0.22
      context.fill()
      context.globalAlpha *= 3
      context.beginPath()
      context.arc(-size * 0.28, -size * 0.3, size * 0.16, 0, TAU)
      context.fill()
      break
    case 'coin':
      context.scale(Math.cos(age * 7 + phase), 1)
      context.arc(0, 0, size * 0.65, 0, TAU)
      context.fill()
      context.strokeStyle = 'rgba(0,0,0,0.3)'
      context.stroke()
      break
    case 'spark':
      context.lineWidth = 2.4
      context.lineCap = 'round'
      context.moveTo(-size * 0.8, 0)
      context.lineTo(size * 0.8, 0)
      context.moveTo(0, -size * 0.4)
      context.lineTo(0, size * 0.4)
      context.stroke()
      break
    case 'note':
      context.ellipse(-size * 0.2, size * 0.5, size * 0.36, size * 0.26, -0.4, 0, TAU)
      context.fill()
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(size * 0.12, size * 0.45)
      context.lineTo(size * 0.12, -size * 0.8)
      context.quadraticCurveTo(size * 0.7, -size * 0.5, size * 0.55, 0)
      context.stroke()
      break
    case 'popcorn':
      for (let index = 0; index < 4; index += 1) {
        const angle = (index / 4) * TAU
        context.moveTo(Math.cos(angle) * size * 0.35 + size * 0.42, Math.sin(angle) * size * 0.35)
        context.arc(Math.cos(angle) * size * 0.35, Math.sin(angle) * size * 0.35, size * 0.42, 0, TAU)
      }
      context.fill()
      break
    case 'pixel':
      context.fillRect(-size * 0.45, -size * 0.45, size * 0.9, size * 0.9)
      break
    case 'glyph':
      context.font = `700 ${size * 1.7}px monospace`
      context.fillText(String.fromCharCode(0x30a0 + Math.floor((phase * 97 + age * 6) % 90)), 0, 0)
      break
  }
}
