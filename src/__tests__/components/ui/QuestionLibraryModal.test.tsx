import '@testing-library/jest-dom'
import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { QuestionLibraryModal } from '@/components/ui/QuestionLibraryModal'
import type { TriviaColumn } from '@/modules/trivia/types'

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const film = (id: string, name: string, questions: Array<[id: string, points: number, question: string]>): TriviaColumn => ({
  id,
  film: name,
  filmId: id,
  tiles: questions.map(([tileId, points, question]) => ({
    id: tileId, film: name, points, question, answer: `Resposta ${tileId}`, state: 'available',
  })),
})

const board = [
  film('col-1', 'Matrix', [['tile-1', 10, 'Pergunta 1?'], ['tile-2', 20, 'Pergunta 2?']]),
  film('col-2', 'Titanic', [['tile-3', 5, 'Navio?']]),
]

const handlers = {
  onClose: jest.fn(),
  onUpdateColumnTitle: jest.fn(),
  onAddQuestion: jest.fn(),
  onRemoveQuestion: jest.fn(),
  onUpdateTileContent: jest.fn(),
  onAddFilm: jest.fn(),
  onRemoveFilm: jest.fn(),
  onPasteText: jest.fn(),
  onImportFilms: jest.fn(),
}

const renderLibrary = (props: Partial<React.ComponentProps<typeof QuestionLibraryModal>> = {}) =>
  render(<QuestionLibraryModal isOpen board={board} {...handlers} {...props} />)

/** Biblioteca com o quadro de verdade mudando, como no jogo. */
function LiveLibrary({ initial }: { initial: TriviaColumn[] }) {
  const [columns, setColumns] = useState(initial)
  return (
    <QuestionLibraryModal
      isOpen
      board={columns}
      {...handlers}
      onUpdateColumnTitle={(id, name) => setColumns((all) => all.map((column) => (column.id === id ? { ...column, film: name } : column)))}
      onUpdateTileContent={(id, updates) => setColumns((all) => all.map((column) => ({
        ...column,
        tiles: column.tiles.map((tile) => (tile.id === id ? { ...tile, ...updates } : tile)),
      })))}
      onAddFilm={() => setColumns((all) => [...all, film('novo', 'Novo filme', [])])}
      onAddQuestion={(id) => setColumns((all) => all.map((column) => (column.id === id
        ? {
            ...column,
            tiles: [...column.tiles, ...film('x', column.film, [['nova', 10, 'Nova pergunta']]).tiles]
              .sort((a, b) => a.points - b.points),
          }
        : column)))}
    />
  )
}

const filmList = () => screen.getByRole('region', { name: 'Filmes' })
const points = () => screen.getAllByRole('spinbutton').map((input) => (input as HTMLInputElement).value)
const openFile = (content: unknown) => fireEvent.change(screen.getByTestId('library-file'), {
  target: { files: [{ text: async () => (typeof content === 'string' ? content : JSON.stringify(content)) }] },
})

beforeEach(() => jest.clearAllMocks())

describe('QuestionLibraryModal', () => {
  it('lista os filmes e abre as perguntas do primeiro', () => {
    renderLibrary()
    expect(screen.getByRole('dialog', { name: 'Filmes e perguntas' })).toBeInTheDocument()
    expect(within(filmList()).getByText('Titanic')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Pergunta 1?')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Navio?')).not.toBeInTheDocument()
  })

  it('não aparece quando fechada', () => {
    renderLibrary({ isOpen: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('troca de filme e volta à lista', () => {
    renderLibrary()
    fireEvent.click(within(filmList()).getByRole('button', { name: /Titanic/ }))
    expect(screen.getByDisplayValue('Navio?')).toBeInTheDocument()
    expect(filmList()).toHaveClass('hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos filmes' }))
    expect(filmList()).not.toHaveClass('hidden')
  })

  it('busca por filme, pergunta ou resposta', () => {
    renderLibrary()
    const search = screen.getByRole('searchbox', { name: 'Buscar' })
    fireEvent.change(search, { target: { value: 'matrix' } })
    expect(within(filmList()).queryByText('Titanic')).not.toBeInTheDocument()
    expect(points()).toEqual(['10', '20'])

    fireEvent.change(search, { target: { value: 'resposta tile-2' } })
    expect(points()).toEqual(['20'])
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar as 2 perguntas' }))
    expect(points()).toEqual(['10', '20'])

    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(screen.getByText('Nada encontrado.')).toBeInTheDocument()
  })

  it('o filme em edição não some da busca enquanto o nome muda', () => {
    render(<LiveLibrary initial={board} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'matrix' } })
    fireEvent.change(screen.getByLabelText('Nome do filme'), { target: { value: 'Duna' } })
    expect(screen.getByLabelText('Nome do filme')).toHaveValue('Duna')
  })

  it('edita nome, pergunta, resposta e pontos no lugar', () => {
    renderLibrary()
    fireEvent.change(screen.getByLabelText('Nome do filme'), { target: { value: 'Matrix Reloaded' } })
    expect(handlers.onUpdateColumnTitle).toHaveBeenCalledWith('col-1', 'Matrix Reloaded')
    fireEvent.change(screen.getByDisplayValue('Pergunta 1?'), { target: { value: 'Outra?' } })
    expect(handlers.onUpdateTileContent).toHaveBeenLastCalledWith('tile-1', { question: 'Outra?' })
    fireEvent.change(screen.getByDisplayValue('Resposta tile-1'), { target: { value: 'Neo' } })
    expect(handlers.onUpdateTileContent).toHaveBeenLastCalledWith('tile-1', { answer: 'Neo' })
    fireEvent.change(screen.getAllByLabelText('Pontos')[0], { target: { value: '15' } })
    expect(handlers.onUpdateTileContent).toHaveBeenLastCalledWith('tile-1', { points: 15 })
  })

  it('apagar o número para digitar outro não zera a carta', () => {
    renderLibrary()
    const input = screen.getAllByLabelText('Pontos')[0]
    fireEvent.change(input, { target: { value: '' } })
    expect(handlers.onUpdateTileContent).not.toHaveBeenCalled()
    fireEvent.blur(input)
    expect(input).toHaveValue(10)
  })

  it('mudar pontos ou adicionar pergunta não tira as outras do lugar', () => {
    render(<LiveLibrary initial={board} />)
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '25' } })
    expect(points()).toEqual(['25', '20'])
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar pergunta' }))
    expect(points()).toEqual(['25', '20', '10'])
    expect(screen.getByDisplayValue('Nova pergunta')).toHaveFocus()
  })

  it.each([['vazio', []], ['com filmes', board]])('adicionar filme já abre o nome para escrever (quadro %s)', (_, initial) => {
    render(<LiveLibrary initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar filme' }))
    expect(screen.getByLabelText('Nome do filme')).toHaveValue('Novo filme')
    expect(screen.getByLabelText('Nome do filme')).toHaveFocus()
    expect(filmList()).toHaveClass('hidden')
  })

  // A confirmação é de quem recebe a chamada.
  it('pede para adicionar pergunta e remover filme ou pergunta', () => {
    renderLibrary()
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar pergunta' }))
    expect(handlers.onAddQuestion).toHaveBeenCalledWith('col-1')
    fireEvent.click(screen.getByRole('button', { name: 'Remover filme' }))
    expect(handlers.onRemoveFilm).toHaveBeenCalledWith('col-1', 'Matrix')
    fireEvent.click(screen.getAllByRole('button', { name: 'Remover pergunta' })[1])
    expect(handlers.onRemoveQuestion).toHaveBeenCalledWith('col-1', 'tile-2')
  })

  it('oferece colar texto, abrir arquivo e exportar', () => {
    renderLibrary()
    fireEvent.click(screen.getByRole('button', { name: 'Colar texto' }))
    expect(handlers.onPasteText).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Abrir arquivo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeEnabled()
  })
})

describe('abrir arquivo', () => {
  const question = { points: 10, question: 'Q?', answer: 'A' }

  it('sem avisos, importa direto', async () => {
    renderLibrary()
    openFile({ version: '1.0', films: [{ name: 'Duna', questions: [question] }] })
    await waitFor(() => expect(handlers.onImportFilms).toHaveBeenCalledWith([
      expect.objectContaining({ column: expect.objectContaining({ film: 'Duna' }) }),
    ]))
  })

  it('avisa antes de trocar as perguntas de um filme que já existe', async () => {
    renderLibrary()
    openFile({ version: '1.0', films: [{ name: 'Matrix', questions: [question] }] })
    const preview = await screen.findByRole('dialog', { name: 'Conferir arquivo' })
    expect(within(preview).getByText(/já está no quadro/)).toBeInTheDocument()
    expect(handlers.onImportFilms).not.toHaveBeenCalled()
    fireEvent.click(within(preview).getByRole('button', { name: 'Adicionar ao quadro' }))
    expect(handlers.onImportFilms).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Conferir arquivo' })).not.toBeInTheDocument()
  })

  it('com erro no arquivo, mostra o problema e não deixa importar', async () => {
    renderLibrary()
    openFile({ version: '1.0', films: [{ name: ' ', questions: [question] }, { name: 'Duna', questions: [question] }] })
    expect(await screen.findByRole('alert')).toHaveTextContent('Há um filme sem nome.')
    expect(screen.getByRole('button', { name: 'Adicionar ao quadro' })).toBeDisabled()
  })

  it.each([['texto solto', 'não é json'], ['outro formato', { a: 1 }]])('recusa %s', async (_, content) => {
    renderLibrary()
    openFile(content)
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(handlers.onImportFilms).not.toHaveBeenCalled()
  })
})
