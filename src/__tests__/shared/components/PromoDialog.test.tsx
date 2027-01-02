import { fireEvent, render, screen } from '@testing-library/react'
import chapters from '@/shared/constants/promo-chapters.json'
import { PromoDialog } from '@/shared/components/PromoDialog'

const play = jest.fn(() => Promise.resolve())
beforeEach(() => {
  play.mockClear()
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play })
})
const startOf = (id: string) => chapters.find((chapter) => chapter.id === id)!.start

it('cada parte leva ao seu momento, e a parte em cena fica marcada', () => {
  render(<PromoDialog onClose={jest.fn()} />)
  const video = screen.getByLabelText<HTMLVideoElement>(/Vídeo sem som/)
  fireEvent.click(screen.getByRole('button', { name: 'Mímica' }))
  expect(video.currentTime).toBeCloseTo(startOf('mimica') + 0.1)
  expect(play).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Mímica' })).toHaveAttribute('aria-pressed', 'true')

  video.currentTime = startOf('final') + 1
  fireEvent.timeUpdate(video)
  expect(screen.getByRole('button', { name: 'Placar final' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Mímica' })).toHaveAttribute('aria-pressed', 'false')
})

it('sem internet, avisa em vez de mostrar um quadro vazio', () => {
  render(<PromoDialog onClose={jest.fn()} />)
  fireEvent.error(screen.getByLabelText(/Vídeo sem som/))
  expect(screen.getByRole('alert')).toHaveTextContent('O vídeo não abriu')
})
