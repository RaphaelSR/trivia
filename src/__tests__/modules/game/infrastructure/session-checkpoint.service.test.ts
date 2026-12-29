/**
 * Tests for session-checkpoint.service — ring buffer local de estados
 * por jogada (localStorage via jsdom).
 */

import {
  saveCheckpoint,
  listCheckpoints,
  clearCheckpoints,
  describeMove,
} from '@/modules/game/infrastructure/session-checkpoint.service'
import type { GameEvent, TriviaSession } from '@/modules/trivia/types'

function makeSession(id: string, overrides: Partial<TriviaSession> = {}): TriviaSession {
  return {
    id,
    title: 'Partida teste',
    scheduledAt: '2026-07-06T00:00:00.000Z',
    theme: {
      id: 'd',
      name: 'D',
      palette: { background: '#000', primary: '#fff', secondary: '#a', accent: '#b', surface: '#c' },
    },
    teams: [],
    participants: [],
    board: [],
    activeTeamId: '',
    activeParticipantId: null,
    activeTurnIndex: 0,
    turnSequence: [],
    mimicaScores: [],
    ...overrides,
  }
}

function makeEvent(overrides: Partial<GameEvent> = {}): GameEvent {
  return {
    id: 'ev-1',
    type: 'trivia-award',
    timestamp: '2026-07-06T00:00:00.000Z',
    source: 'trivia',
    film: 'Matrix',
    pointsAwarded: 10,
    teamId: 'team-1',
    ...overrides,
  }
}

beforeEach(() => {
  localStorage.clear()
})

describe('session-checkpoint.service', () => {
  it('lista vazia quando não há checkpoints', () => {
    expect(listCheckpoints('sess-1')).toEqual([])
  })

  it('salva e lista com o mais recente primeiro', () => {
    saveCheckpoint(makeSession('sess-1', { title: 'Estado A' }), 'Antes da jogada 1')
    saveCheckpoint(makeSession('sess-1', { title: 'Estado B' }), 'Antes da jogada 2')

    const list = listCheckpoints('sess-1')
    expect(list).toHaveLength(2)
    expect(list[0].label).toBe('Antes da jogada 2')
    expect(list[0].session.title).toBe('Estado B')
    expect(list[1].label).toBe('Antes da jogada 1')
  })

  it('ring buffer: mantém no máximo 30 estados', () => {
    for (let i = 0; i < 40; i++) {
      // títulos diferentes para não cair no dedup de estados idênticos
      saveCheckpoint(makeSession('sess-1', { title: `Estado ${i}` }), `Antes da jogada ${i}`)
    }
    const list = listCheckpoints('sess-1')
    expect(list).toHaveLength(30)
    expect(list[0].label).toBe('Antes da jogada 39')
    expect(list[29].label).toBe('Antes da jogada 10')
  })

  it('dedup: estado idêntico ao checkpoint mais recente não é guardado de novo', () => {
    const session = makeSession('sess-1', { title: 'Mesmo estado' })
    saveCheckpoint(session, 'Antes de remover Interestelar')
    saveCheckpoint(session, 'Antes de um ajuste no placar') // detector automático, mesma foto
    const list = listCheckpoints('sess-1')
    expect(list).toHaveLength(1)
    expect(list[0].label).toBe('Antes de remover Interestelar')
  })

  it('da partida anterior guarda só os últimos retornos; das mais antigas, nenhum', () => {
    let now = Date.parse('2026-01-01T00:00:00.000Z')
    const clock = jest.spyOn(Date.prototype, 'toISOString').mockImplementation(() => String((now += 1)))
    saveCheckpoint(makeSession('sess-velha'), 'Antes')
    for (let move = 0; move < 8; move += 1) {
      saveCheckpoint({ ...makeSession('sess-anterior'), title: `jogada ${move}` }, `Antes ${move}`)
    }
    saveCheckpoint(makeSession('sess-nova'), 'Antes de outra coisa')
    clock.mockRestore()

    expect(listCheckpoints('sess-nova')).toHaveLength(1)
    expect(listCheckpoints('sess-anterior').map(({ label }) => label)).toEqual(['Antes 7', 'Antes 6', 'Antes 5', 'Antes 4', 'Antes 3'])
    expect(listCheckpoints('sess-velha')).toEqual([])
  })

  it('clearCheckpoints remove o buffer da sessão', () => {
    saveCheckpoint(makeSession('sess-1'), 'Antes')
    clearCheckpoints('sess-1')
    expect(listCheckpoints('sess-1')).toEqual([])
  })

  it('não mistura buffers de sessões diferentes na leitura', () => {
    saveCheckpoint(makeSession('sess-1'), 'Da sessão 1')
    expect(listCheckpoints('sess-2')).toEqual([])
  })
})

describe('describeMove', () => {
  it('acerto de trivia: filme e pontos', () => {
    expect(describeMove(makeEvent())).toEqual({
      type: 'trivia-answer',
      film: 'Matrix',
      points: 10,
    })
  })

  it('anulação: sem pontos no rótulo', () => {
    expect(describeMove(makeEvent({ type: 'trivia-void', pointsAwarded: 0 }))).toEqual({
      type: 'trivia-void',
      film: 'Matrix',
    })
  })

  it('mímica: rótulo próprio', () => {
    expect(describeMove(makeEvent({ source: 'mimica', type: 'mimica-award', film: undefined, pointsAwarded: 15 }))).toEqual({
      type: 'mimica',
      points: 15,
    })
  })

  it('sem filme: fallback genérico', () => {
    expect(describeMove(makeEvent({ film: undefined }))).toEqual({
      type: 'trivia-answer',
      film: null,
      points: 10,
    })
  })

  it('sem evento (ajuste manual): fallback', () => {
    expect(describeMove(undefined)).toEqual({ type: 'score-adjustment' })
  })
})
