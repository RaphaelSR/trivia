import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { ScoreDetailView } from '@/components/ui/ScoreDetailView'
import { buildScoreEntries } from '@/modules/game/domain/score-entries'
import type { TriviaParticipant, TriviaTeam, TriviaColumn, MimicaScore } from '@/modules/trivia/types'

const mockParticipant: TriviaParticipant = {
  id: 'participant-1',
  name: 'Participante 1',
  role: 'player',
  teamId: 'team-1',
}

const mockTeam: TriviaTeam = {
  id: 'team-1',
  name: 'Time 1',
  color: '#000',
  order: 0,
  members: ['participant-1'],
  score: 100,
}

const mockBoard: TriviaColumn[] = [
  {
    id: 'col-1',
    filmId: 'film-1',
    film: 'Matrix',
    tiles: [
      {
        id: 'tile-1',
        film: 'Matrix',
        points: 10,
        question: 'Pergunta 1?',
        answer: 'Resposta 1',
        state: 'answered',
        answeredBy: {
          participantId: 'participant-1',
          teamId: 'team-1',
          pointsAwarded: 10,
          timestamp: new Date('2024-01-01T10:00:00').toISOString(),
          source: 'trivia',
          turnNumber: 1,
          roundNumber: 1,
        },
      },
      {
        id: 'tile-2',
        film: 'Matrix',
        points: 20,
        question: 'Pergunta 2?',
        answer: 'Resposta 2',
        state: 'answered',
        answeredBy: {
          participantId: 'participant-1',
          teamId: 'team-1',
          pointsAwarded: 20,
          timestamp: new Date('2024-01-01T10:05:00').toISOString(),
          source: 'trivia',
          turnNumber: 2,
          roundNumber: 1,
        },
      },
    ],
  },
]

const mockMimicaScores: MimicaScore[] = [
  {
    id: 'mimica-1',
    participantId: 'participant-1',
    teamId: 'team-1',
    pointsAwarded: 50,
    timestamp: new Date('2024-01-01T11:00:00').toISOString(),
    turnNumber: 1,
    roundNumber: 1,
    mode: 'full-current',
  },
  {
    id: 'mimica-2',
    participantId: 'participant-1',
    teamId: 'team-1',
    pointsAwarded: 25,
    timestamp: new Date('2024-01-01T11:05:00').toISOString(),
    turnNumber: 2,
    roundNumber: 1,
    mode: 'half-current',
  },
]

const entriesOf = (board: TriviaColumn[], mimicaScores: MimicaScore[]) => (
  buildScoreEntries({ board, mimicaScores, participants: [mockParticipant], eventLog: [] })
)

const show = (board: TriviaColumn[], mimicaScores: MimicaScore[]) => render(
  <ScoreDetailView
    isOpen
    onClose={jest.fn()}
    participant={mockParticipant}
    team={mockTeam}
    entries={entriesOf(board, mimicaScores)}
  />,
)

describe('ScoreDetailView', () => {
  it('mostra a pessoa, o time e a soma de perguntas e mímica', () => {
    show(mockBoard, mockMimicaScores)
    expect(screen.getByRole('dialog', { name: 'Participante 1' })).toBeInTheDocument()
    expect(screen.getByText('Time 1, 105 pontos')).toBeInTheDocument()
  })

  it('lista perguntas e mímicas na ordem em que aconteceram', () => {
    show(mockBoard, mockMimicaScores)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Pergunta 1?Matrix: Resposta 1+10',
      'Pergunta 2?Matrix: Resposta 2+20',
      'MímicaAcertou+50',
      'MímicaParcial+25',
    ])
  })

  it('avisa quando ainda não há pontos', () => {
    show([], [])
    expect(screen.getByText('Nenhum ponto ainda.')).toBeInTheDocument()
    expect(screen.getByText('Time 1, 0 ponto')).toBeInTheDocument()
  })

  it('não credita à pessoa os pontos de mímica que foram para outro time', () => {
    show([], [{ ...mockMimicaScores[0], teamId: 'team-2', mode: 'steal', targetTeamId: 'team-2' }])
    expect(screen.getByText('Time 1, 0 ponto')).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })
})
