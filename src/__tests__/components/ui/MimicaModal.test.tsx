import '@testing-library/jest-dom'
import { act, render, screen, fireEvent, within } from '@testing-library/react'
import { useState } from 'react'
import { MimicaModal } from '@/components/ui/MimicaModal'
import type { MimicaScore, TriviaTeam, TriviaParticipant } from '@/modules/trivia/types'

const mockTeams: TriviaTeam[] = [
  {
    id: 'team-1',
    name: 'Time 1',
    color: '#000',
    order: 0,
    members: ['participant-1', 'participant-2'],
    score: 0,
  },
  {
    id: 'team-2',
    name: 'Time 2',
    color: '#fff',
    order: 1,
    members: ['participant-3'],
    score: 0,
  },
]

const mockParticipants: TriviaParticipant[] = [
  {
    id: 'participant-1',
    name: 'Participante 1',
    role: 'player',
    teamId: 'team-1',
  },
  {
    id: 'participant-2',
    name: 'Participante 2',
    role: 'player',
    teamId: 'team-1',
  },
  {
    id: 'participant-3',
    name: 'Participante 3',
    role: 'player',
    teamId: 'team-2',
  },
]

const onScore = jest.fn()

type GameProps = {
  isOpen?: boolean
  teams?: TriviaTeam[]
  triviaActiveParticipantId?: string
  triviaActiveTurnIndex?: number
  initialScores?: MimicaScore[]
}

/** Registra as mímicas como a partida faz: uma linha por time que recebeu pontos. */
function Game({
  isOpen = true,
  teams = mockTeams,
  triviaActiveParticipantId = 'participant-1',
  triviaActiveTurnIndex = 0,
  initialScores = [],
}: GameProps) {
  const [scores, setScores] = useState(initialScores)
  return (
    <>
      <button type="button" onClick={() => setScores(scores.slice(0, -1))}>desfazer</button>
      <MimicaModal
        isOpen={isOpen}
        onClose={jest.fn()}
        teams={teams}
        participants={mockParticipants}
        mimicaScores={scores}
        triviaActiveParticipantId={triviaActiveParticipantId}
        triviaActiveTurnIndex={triviaActiveTurnIndex}
        onScore={(...args) => {
          onScore(...args)
          const [participantId, mode, targetTeamId, pointsAwarded, turnNumber, roundNumber] = args
          const teamIds = mode === 'everyone' ? teams.map(({ id }) => id) : [targetTeamId ?? 'team-1']
          setScores((current) => [...current, ...teamIds.map((teamId, index) => ({
            id: `score-${current.length + index}`,
            participantId,
            teamId,
            pointsAwarded,
            timestamp: '2026-01-01T00:00:00.000Z',
            turnNumber,
            roundNumber,
            mode,
          }))])
        }}
      />
    </>
  )
}

// A ordem alternada destes times é 1, 3, 2, 3.
const active = () => screen.getByTestId('mimica-active-participant').textContent
const tap = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }))
const score = (name: RegExp | string) => {
  tap(name)
  act(() => jest.advanceTimersByTime(1000))
}

describe('MimicaModal', () => {
  beforeEach(() => {
    onScore.mockClear()
    jest.useFakeTimers()
  })

  afterEach(() => jest.useRealTimers())

  it.each([
    [/^Acertou/, 'full-current', undefined, 50],
    [/^Parcial/, 'half-current', undefined, 25],
    ['Time 2', 'steal', 'team-2', 50],
    [/^Todos/, 'everyone', undefined, 25],
    [/^Anular/, 'void', undefined, 0],
  ])('%s pontua em um toque', (name, mode, targetTeamId, points) => {
    render(<Game />)
    tap(name)
    expect(onScore).toHaveBeenCalledTimes(1)
    expect(onScore).toHaveBeenCalledWith('participant-1', mode, targetTeamId, points, 1, 1)
    expect(active()).toBe('Participante 3')
  })

  it('usa o valor escolhido para a mímica', () => {
    render(<Game />)
    tap('Aumentar 10 pontos')
    tap(/^Parcial/)
    expect(onScore).toHaveBeenCalledWith('participant-1', 'half-current', undefined, 30, 1, 1)
  })

  it('ignora o segundo toque de um clique duplo', () => {
    render(<Game />)
    tap(/^Acertou/)
    tap(/^Acertou/)
    expect(onScore).toHaveBeenCalledTimes(1)
    act(() => jest.advanceTimersByTime(1000))
    tap(/^Acertou/)
    expect(onScore).toHaveBeenLastCalledWith('participant-3', 'full-current', undefined, 50, 2, 1)
  })

  it('segue aberta e começa outra rodada depois do último participante', () => {
    render(<Game triviaActiveParticipantId="participant-3" triviaActiveTurnIndex={3} />)
    expect(screen.getByText('Rodada 1, vez 4 de 4')).toBeInTheDocument()
    score(/^Todos/)
    expect(active()).toBe('Participante 1')
    expect(screen.getByText('Rodada 2, vez 1 de 4')).toBeInTheDocument()
    score(/^Acertou/)
    expect(onScore).toHaveBeenLastCalledWith('participant-1', 'full-current', undefined, 50, 5, 2)
  })

  it('retoma de onde parou ao fechar e abrir', () => {
    const { rerender } = render(<Game />)
    score(/^Acertou/)
    score(/^Acertou/)
    rerender(<Game isOpen={false} />)
    rerender(<Game triviaActiveParticipantId="participant-3" triviaActiveTurnIndex={1} />)
    expect(active()).toBe('Participante 2')
    expect(screen.getByText('Rodada 1, vez 3 de 4')).toBeInTheDocument()
  })

  it('retoma pelo registro da partida depois de recarregar', () => {
    render(<Game initialScores={[{
      id: 'saved', participantId: 'participant-3', teamId: 'team-2', pointsAwarded: 50,
      timestamp: '2026-01-01T00:00:00.000Z', turnNumber: 8, roundNumber: 2, mode: 'full-current',
    }]} />)
    expect(active()).toBe('Participante 1')
    expect(screen.getByText('Rodada 3, vez 1 de 4')).toBeInTheDocument()
  })

  it('desfazer devolve a vez a quem fez a mímica', () => {
    render(<Game />)
    score(/^Acertou/)
    expect(active()).toBe('Participante 3')
    tap('desfazer')
    expect(active()).toBe('Participante 1')
  })

  it('permite escolher entre continuar do trivia e começar do primeiro', () => {
    render(<Game triviaActiveParticipantId="participant-3" triviaActiveTurnIndex={3} />)
    expect(active()).toBe('Participante 3')
    tap('Ordem')
    tap('Começar do primeiro')
    expect(active()).toBe('Participante 1')
    tap('Continuar do trivia')
    expect(active()).toBe('Participante 3')
  })

  it('pode recomeçar do primeiro no meio da mímica', () => {
    render(<Game />)
    score(/^Acertou/)
    tap('Ordem')
    tap('Começar do primeiro')
    expect(active()).toBe('Participante 1')
    score(/^Acertou/)
    expect(active()).toBe('Participante 3')
  })

  it('mostra a ordem e os modos de organização', () => {
    render(<Game />)
    tap('Ordem')
    const dialog = within(screen.getByRole('dialog', { name: 'Ordem da mímica' }))
    expect(dialog.getByRole('button', { name: 'Alternar times' })).toHaveAttribute('aria-pressed', 'true')
    expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Participante 1'),
      expect.stringContaining('Participante 3'),
      expect.stringContaining('Participante 2'),
      expect.stringContaining('Participante 3'),
    ])
    fireEvent.click(dialog.getByRole('button', { name: 'Embaralhar todos' }))
    expect(dialog.getAllByRole('listitem')).toHaveLength(3)
  })

  it('não refaz a ordem embaralhada quando só a pontuação dos times muda', () => {
    const { rerender } = render(<Game />)
    tap('Ordem')
    tap('Embaralhar todos')
    const order = () => within(screen.getByRole('dialog', { name: 'Ordem da mímica' }))
      .getAllByRole('listitem').map((item) => item.textContent)
    const before = order()
    rerender(<Game teams={mockTeams.map((team) => ({ ...team, score: team.score + 50 }))} />)
    expect(order()).toEqual(before)
  })

  it('explica o que falta quando não há jogadores', () => {
    render(<Game teams={[]} />)
    expect(screen.getByText(/Adicione jogadores aos times/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Acertou/ })).not.toBeInTheDocument()
  })
})
