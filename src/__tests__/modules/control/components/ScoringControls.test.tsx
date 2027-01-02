import { fireEvent, render, screen } from '@testing-library/react'
import { ScoringControls } from '@/modules/control/components/ScoringControls'
import type { TriviaTeam } from '@/modules/trivia/types'

const team = (id: string, name: string, order: number): TriviaTeam => (
  { id, name, color: '#818cf8', order, score: 0, members: [] }
)

function setup(bonus?: number) {
  const onScore = jest.fn()
  render(
    <ScoringControls
      teams={[team('t1', 'Time 1', 0), team('t2', 'Time 2', 1), team('t3', 'Time 3', 2)]}
      participants={[{ id: 'p1', name: 'Japa', teamId: 't2', role: 'player' }]}
      activeTeamId="t2"
      activeParticipantId="p1"
      basePoints={15}
      bonus={bonus}
      onScore={onScore}
    />,
  )
  const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  return { onScore, press }
}

it.each([
  [/^Acertou/, [{ teamId: 't2', points: 15, participantId: 'p1' }]],
  [/^Parcial/, [{ teamId: 't2', points: 8, participantId: 'p1' }]],
  [/^Errou/, [{ teamId: 't1', points: 8 }, { teamId: 't3', points: 8 }]],
  [/^Anular/, []],
])('%s aplica em um toque', (name, distributions) => {
  const { onScore, press } = setup()
  press(name)
  expect(onScore.mock.calls).toEqual([[distributions]])
})

it('bônus do sorteio soma só em Acertou', () => {
  const { onScore, press } = setup(10)
  press(/^Acertou/)
  press(/^Parcial/)
  press(/^Errou/)
  expect(onScore.mock.calls.map(([distributions]) => distributions[0].points)).toEqual([25, 8, 8])
})

it('dividir pontos: metade para os outros times', () => {
  const { onScore, press } = setup()
  press(/^Dividir pontos/)
  press(/Metade para os outros/)
  press(/^Dar pontos/)
  expect(onScore).toHaveBeenCalledWith([{ teamId: 't1', points: 8 }, { teamId: 't3', points: 8 }])
})

it('dividir pontos: valor livre, creditado a uma pessoa', () => {
  const { onScore, press } = setup()
  press(/^Dividir pontos/)
  expect(screen.getByRole('button', { name: /^Dar pontos/ })).toBeDisabled()
  fireEvent.change(screen.getByRole('spinbutton', { name: /Time 2/ }), { target: { value: '4' } })
  fireEvent.change(screen.getByRole('combobox', { name: /Time 2/ }), { target: { value: 'p1' } })
  press(/^Dar pontos/)
  expect(onScore).toHaveBeenCalledWith([{ teamId: 't2', points: 4, participantId: 'p1' }])
})
