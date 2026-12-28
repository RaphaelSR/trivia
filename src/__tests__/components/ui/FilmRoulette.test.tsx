import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilmRoulette } from '@/components/ui/FilmRoulette'
import { STORAGE_KEYS } from '@/shared/constants/storage'

const participants = [
  { id: 'p1', name: 'Ana', role: 'player' as const, teamId: 't1' },
  { id: 'p2', name: 'Caio', role: 'player' as const, teamId: 't1' },
]
const teams = [{ id: 't1', name: 'Pipoca', color: '#4f46e5', order: 0, members: ['p1', 'p2'], score: 0 }]

describe('FilmRoulette com movimento reduzido', () => {
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    localStorage.clear()
    window.matchMedia = jest.fn().mockReturnValue({ matches: true })
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('adiciona com Enter, sorteia sem girar e guarda no histórico', async () => {
    const user = userEvent.setup()
    render(<FilmRoulette isOpen onClose={jest.fn()} teams={teams} participants={participants} />)

    await user.type(screen.getByLabelText('Filme'), 'Up{Enter}')
    expect(screen.getByLabelText('Filme')).toHaveFocus()
    await user.type(screen.getByLabelText('Filme'), 'Ela{Enter}')
    expect(screen.getByText('Sortear 1')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'No máximo um filme por pessoa' }))
    expect(screen.getByText('Sortear 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Girar' }))
    expect(screen.getByRole('dialog', { name: 'Filmes sorteados' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.rouletteHistory) ?? '[]')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Mudar filmes' }))
    expect(screen.getByText('Up')).toBeInTheDocument()
  })
})
