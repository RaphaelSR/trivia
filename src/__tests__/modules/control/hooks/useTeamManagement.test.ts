import { act, renderHook } from '@testing-library/react'
import { useTeamManagement } from '@/modules/control/hooks/useTeamManagement'
import type { TriviaParticipant, TriviaTeam } from '@/modules/trivia/types'

type Props = { id: string; teams: TriviaTeam[]; participants: TriviaParticipant[] }

const saved: Props = {
  id: 'antiga',
  teams: [{ id: 'a', name: 'Pipoca', color: '#f00', order: 0, score: 30, members: ['p1'] }],
  participants: [{ id: 'p1', name: 'Ana', teamId: 'a', role: 'player' }],
}
const empty: Props = { id: 'nova', teams: [], participants: [] }
const board: [] = []

function setup(initialProps: Props) {
  const update = jest.fn()
  const view = renderHook(
    ({ id, teams, participants }: Props) => useTeamManagement(id, teams, participants, board, update),
    { initialProps },
  )
  return { ...view, update, drafts: () => view.result.current.teamDrafts }
}

it('os times de uma partida nunca aparecem em outra', () => {
  const { rerender, drafts } = setup(saved)
  expect(drafts().map(({ name }) => name)).toEqual(['Pipoca'])
  rerender(empty)
  expect(drafts()).toEqual([])
})

it('guardar enquanto a pessoa digita não refaz o rascunho', () => {
  const { result, rerender, update, drafts } = setup(empty)
  act(() => result.current.startWithTwoTeams())
  const [first] = drafts()
  act(() => result.current.addPlayers(first.id, ['Ana']))
  act(() => result.current.saveTeams({ silent: true }))
  const [teams, participants] = update.mock.calls[0] as [TriviaTeam[], TriviaParticipant[]]

  // A pessoa segue digitando antes de o que foi guardado voltar pela sessão.
  act(() => result.current.updateTeam(first.id, { name: 'Pipoca doce ' }))
  rerender({ id: 'nova', teams, participants })
  expect(drafts()[0].name).toBe('Pipoca doce ')
  expect(drafts()).toHaveLength(2)
})

it('editar os nomes mantém os pontos', () => {
  const { result, update } = setup(saved)
  act(() => result.current.updateTeam('a', { name: 'Pipoca doce' }))
  act(() => result.current.saveTeams())
  expect(update.mock.calls[0][0][0]).toMatchObject({ id: 'a', name: 'Pipoca doce', score: 30 })
})

it('fechar sem salvar devolve o elenco da partida', () => {
  const { result, update, drafts } = setup(saved)
  act(() => result.current.removeTeam('a'))
  expect(drafts()).toEqual([])
  act(() => result.current.discard())
  expect(drafts().map(({ name, members }) => [name, members.length])).toEqual([['Pipoca', 1]])
  expect(update).not.toHaveBeenCalled()
})
