import '@testing-library/jest-dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { GameEndModal } from '@/components/ui/GameEndModal'
import type { ScoreEntry } from '@/modules/game/domain/score-entries'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'

const team = (id: string, name: string, score: number): TriviaTeam => (
  { id, name, score, color: '#4f46e5', order: 0, members: [`${id}-1`] }
)
const participants: TriviaParticipant[] = [
  { id: 'a-1', name: 'Ana', role: 'player', teamId: 'a' },
  { id: 'b-1', name: 'Caio', role: 'player', teamId: 'b' },
]
const entry = (participantId: string | null, teamId: string, points: number): ScoreEntry => ({
  id: `${teamId}-${points}`, kind: 'trivia', participantId, teamId, points, actorId: participantId, timestamp: '2026-01-01T00:00:00.000Z',
})

const show = (teams: TriviaTeam[], entries: ScoreEntry[] = []) => {
  const onShowMimica = jest.fn()
  render(<GameEndModal isOpen onClose={jest.fn()} teams={teams} participants={participants} entries={entries} onShowMimica={onShowMimica} />)
  return { onShowMimica }
}

describe('GameEndModal', () => {
  it('destaca o campeão, o ranking e o melhor jogador', () => {
    show([team('a', 'Pipoca', 30), team('b', 'Guaraná', 50), team('c', 'Cinema', 30)], [entry('b-1', 'b', 20), entry('a-1', 'a', 30), entry(null, 'b', 30)])
    expect(within(screen.getByRole('region', { name: 'Campeão' })).getByRole('heading')).toHaveTextContent('Guaraná')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['2ºPipoca30', '2ºCinema30'])
    expect(screen.getByText('Melhor jogador').parentElement).toHaveTextContent('Ana30 pontos')
  })

  it('mostra todos os times empatados na frente', () => {
    show([team('a', 'Pipoca', 40), team('b', 'Guaraná', 40), team('c', 'Cinema', 10)])
    const tie = within(screen.getByRole('region', { name: 'Empate' }))
    expect(tie.getAllByRole('heading').map((item) => item.textContent)).toEqual(['Pipoca', 'Guaraná'])
    expect(screen.getByRole('listitem')).toHaveTextContent('3ºCinema10')
    expect(screen.queryByText('Melhor jogador')).not.toBeInTheDocument()
  })

  it('leva à mímica', () => {
    const { onShowMimica } = show([team('a', 'Pipoca', 40)])
    fireEvent.click(screen.getByRole('button', { name: 'Jogar mímica' }))
    expect(onShowMimica).toHaveBeenCalledTimes(1)
  })
})
