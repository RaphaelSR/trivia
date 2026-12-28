import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { ConflictResolutionModal } from '@/components/ui/ConflictResolutionModal'
import { FinishedGameCopyModal } from '@/components/ui/FinishedGameCopyModal'
import { ResetGameModal } from '@/components/ui/ResetGameModal'
import { SessionManager } from '@/components/ui/SessionManager'
import { createEmptySession } from '@/modules/trivia/utils/createEmptySession'

const mockDelete = jest.fn()
const mockSession = (id: string) => ({ ...createEmptySession({ title: id }), id })
const mockMetadata = (id: string) => ({
  id, name: id, createdAt: '2026-01-01T00:00:00.000Z', lastModified: '2026-01-01T00:00:00.000Z',
})
jest.mock('@/hooks/useOfflineSession', () => ({
  useOfflineSession: () => ({
    currentSession: { metadata: mockMetadata('atual'), session: mockSession('atual') },
    sessionHistory: [mockMetadata('atual'), mockMetadata('antiga')],
    loadSession: mockSession,
    deleteSession: mockDelete,
  }),
}))

beforeEach(() => jest.clearAllMocks())

describe('Minhas partidas', () => {
  it('abre uma guardada, começa outra e não repete a aberta na lista', () => {
    const onLoadSession = jest.fn()
    const onNewSession = jest.fn()
    render(<SessionManager isOpen onClose={jest.fn()} onLoadSession={onLoadSession} onNewSession={onNewSession} />)
    expect(screen.getAllByText('atual')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^antiga/ }))
    expect(onLoadSession).toHaveBeenCalledWith('antiga')
    fireEvent.click(screen.getByRole('button', { name: 'Nova partida' }))
    expect(onNewSession).toHaveBeenCalled()
  })

  it('só exclui depois de confirmar', () => {
    render(<SessionManager isOpen onClose={jest.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Excluir antiga' }))
    expect(mockDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Excluir partida' }))
    expect(mockDelete).toHaveBeenCalledWith('antiga')
  })

  it('compara com a conta só quando há conta', () => {
    const onReview = jest.fn()
    const { rerender } = render(<SessionManager isOpen onClose={jest.fn()} />)
    expect(screen.queryByRole('button', { name: 'Comparar com a conta' })).not.toBeInTheDocument()
    rerender(<SessionManager isOpen onClose={jest.fn()} onReviewSessionSources={onReview} />)
    fireEvent.click(screen.getByRole('button', { name: 'Comparar com a conta' }))
    expect(onReview).toHaveBeenCalled()
  })
})

it('zerar exige a confirmação marcada e ao menos um item', () => {
  const onConfirmReset = jest.fn()
  render(<ResetGameModal isOpen onClose={jest.fn()} onConfirmReset={onConfirmReset} />)
  const confirm = screen.getByRole('button', { name: 'Zerar partida' })
  fireEvent.click(confirm)
  expect(screen.getByRole('alert')).toHaveTextContent('Marque a confirmação')
  fireEvent.click(screen.getByLabelText(/Quero apagar/))
  // As perguntas nunca vêm marcadas para apagar.
  fireEvent.click(screen.getByLabelText(/^Jogar de novo/))
  fireEvent.click(confirm)
  expect(screen.getByRole('alert')).toHaveTextContent('pelo menos um item')
  expect(onConfirmReset).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText(/^Jogar de novo/))
  fireEvent.click(confirm)
  expect(onConfirmReset).toHaveBeenCalledWith(expect.objectContaining({ cards: true, questions: false, teams: false }))
})

it('no conflito, fechar mantém a versão deste aparelho', () => {
  const onChoose = jest.fn()
  render(
    <ConflictResolutionModal
      isOpen
      conflict={{ localSession: mockSession('a'), cloudSession: mockSession('a'), localUpdatedAt: null, cloudUpdatedAt: '' }}
      onChoose={onChoose}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Abrir a da conta' }))
  expect(onChoose).toHaveBeenLastCalledWith('cloud')
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
  expect(onChoose).toHaveBeenLastCalledWith('local')
})

it('cópia de partida encerrada: trava enquanto salva e mostra o erro', () => {
  const props = { isOpen: true, sourceTitle: 'Noite', onClose: jest.fn(), onChoose: jest.fn() }
  const { rerender } = render(<FinishedGameCopyModal {...props} busy />)
  expect(screen.getByRole('button', { name: /Jogar de novo/ })).toBeDisabled()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(props.onClose).not.toHaveBeenCalled()
  rerender(<FinishedGameCopyModal {...props} error="Falhou" />)
  expect(screen.getByRole('alert')).toHaveTextContent('Falhou')
  fireEvent.click(screen.getByRole('button', { name: /Jogar de novo/ }))
  expect(props.onChoose).toHaveBeenCalledWith('restart')
})
