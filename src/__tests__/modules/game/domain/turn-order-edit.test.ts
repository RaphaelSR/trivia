import { undoLastMove } from '@/modules/game/domain/undo'
import { syncTurnSequenceWithBoard } from '@/modules/game/domain/session'
import {
  applyUpcomingTurns,
  insertTurn,
  moveTurn,
  removePlayer,
  removeTurn,
  repeatsTeam,
} from '@/modules/game/domain/turn-order-edit'
import { createLocalSession } from '@/modules/trivia/utils/createLocalSession'
import type { TriviaSession } from '@/modules/trivia/types'

const team = (id: string, order: number, members: string[]) => ({ id, name: id, color: '#111111', order, members, score: 0 })
const teams = [team('a', 0, ['a1', 'a2']), team('b', 1, ['b1'])]
const participants = [['a1', 'a'], ['a2', 'a'], ['b1', 'b']].map(([id, teamId]) => ({ id, name: id, role: 'player' as const, teamId }))
const roster = { teams, participants, past: ['a1', 'b1'] }
const upcoming = ['a2', 'b1', 'a1', 'b1']

function game(): TriviaSession {
  const base = createLocalSession()
  return {
    ...base,
    teams,
    participants,
    board: [{ ...base.board[0], tiles: Array.from({ length: 6 }, (_, index) => ({
      ...base.board[0].tiles[0], id: `t${index}`, state: index < 2 ? 'answered' as const : 'available' as const,
    })) }],
    turnSequence: [...roster.past, ...upcoming],
    activeTurnIndex: 2,
    activeParticipantId: 'a2',
    activeTeamId: 'a',
    eventLog: [],
  }
}

describe('ajuste manual da ordem', () => {
  it('move, encaixa e tira jogadas sem mudar o total', () => {
    expect(moveTurn(upcoming, 1, 0)).toEqual(['b1', 'a2', 'a1', 'b1'])
    expect(moveTurn(upcoming, 0, -1)).toBe(upcoming)
    expect(insertTurn(upcoming, 1, 'a1')).toEqual(['a2', 'a1', 'b1', 'a1'])
    const removed = removeTurn(upcoming, 0, roster)
    expect(removed).toHaveLength(4)
    expect(removed.slice(0, 3)).toEqual(['b1', 'a1', 'b1'])
    expect(removed[3]).toBe('a2')
  })

  it('quem sai é trocado por alguém do mesmo time', () => {
    expect(removePlayer(upcoming, 'a1', roster)).toEqual(['a2', 'b1', 'a2', 'b1'])
  })

  it('sem colegas, as jogadas vão para os outros times', () => {
    const next = removePlayer(upcoming, 'b1', roster)
    expect(next).toHaveLength(4)
    expect(next).not.toContain('b1')
  })

  it('nunca tira a única pessoa do jogo', () => {
    const alone = { teams: [teams[1]], participants: [participants[2]], past: [] }
    expect(removePlayer(['b1', 'b1'], 'b1', alone)).toEqual(['b1', 'b1'])
  })

  it('avisa quando um time joga duas vezes seguidas', () => {
    expect(repeatsTeam(upcoming, participants)).toBe(false)
    expect(repeatsTeam(['a1', 'a2', 'b1'], participants)).toBe(true)
  })

  it('aplica a partir da jogada atual e nunca toca no passado', () => {
    const next = applyUpcomingTurns(game(), ['b1', 'a2', 'a1', 'b1'])
    expect(next.turnSequence).toEqual(['a1', 'b1', 'b1', 'a2', 'a1', 'b1'])
    expect(next).toMatchObject({ activeTurnIndex: 2, activeParticipantId: 'b1', activeTeamId: 'b' })
  })

  it('ignora uma lista que não serve mais para a partida', () => {
    const session = game()
    expect(applyUpcomingTurns(session, ['a1'])).toBe(session)
    expect(applyUpcomingTurns(session, ['x', 'a2', 'a1', 'b1'])).toBe(session)
  })

  it('desfazer uma jogada mantém o ajuste feito depois dela', () => {
    const before = { ...game(), activeTurnIndex: 1, activeParticipantId: 'b1', activeTeamId: 'b' }
    const edited = applyUpcomingTurns(game(), ['b1', 'a2', 'a1', 'b1'])
    const undone = undoLastMove(edited, before)
    expect(undone.turnSequence).toEqual(edited.turnSequence)
    expect(undone).toMatchObject({ activeTurnIndex: 1, activeParticipantId: 'b1' })
  })

  it('adicionar perguntas antes da primeira jogada não apaga o ajuste', () => {
    const fresh = game()
    fresh.board = [{ ...fresh.board[0], tiles: fresh.board[0].tiles.map((tile) => ({ ...tile, state: 'available' as const })) }]
    const edited = applyUpcomingTurns({ ...fresh, activeTurnIndex: 0, activeParticipantId: 'a1' }, ['a2', 'a2', 'b1', 'a1', 'b1', 'a1'])
    const bigger = [{ ...edited.board[0], tiles: [...edited.board[0].tiles, { ...edited.board[0].tiles[0], id: 'extra' }] }]
    const next = syncTurnSequenceWithBoard(edited, bigger)
    expect(next.turnSequence).toHaveLength(7)
    expect(next.turnSequence.slice(0, 6)).toEqual(edited.turnSequence)
  })
})
