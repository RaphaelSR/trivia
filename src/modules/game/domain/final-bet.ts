import { createId } from '@/shared/utils/id'
import type { GameEvent, TriviaQuestionTile, TriviaSession } from '../../trivia/types'

/** Quem tem pouco ainda pode arriscar: sem isto, quem está em zero só assistiria. */
export const SMALL_BET = 10
/** Marca o que foi criado pela própria aposta, para que desfazer leve junto. */
const SPOKEN = 'final-bet'

export type TeamBet = { teamId: string; wager: number; correct: boolean }
export type FinalBet = {
  /** Uma carta do quadro ou, na pergunta em voz alta, o que fica escrito no histórico. */
  card: { tileId: string } | { film: string; question: string; answer: string }
  bets: TeamBet[]
}

/** Coluna ou carta criada por uma pergunta em voz alta, não um filme da partida. */
export const isSpokenBet = (id: string) => id.startsWith(SPOKEN)

export const maxBet = (score: number) => Math.max(Math.floor(score), SMALL_BET)

/** Acertar soma a aposta; errar tira, sem deixar ninguém abaixo de zero. */
export function betResult(score: number, { wager, correct }: Pick<TeamBet, 'wager' | 'correct'>): number {
  const amount = Math.min(Math.max(Math.round(wager) || 0, 0), maxBet(score))
  return correct ? amount : -Math.min(amount, Math.max(score, 0)) || 0
}

/** A carta mais valiosa que sobrou no filme: a aposta pede a pergunta mais difícil. */
export const pickBetCard = (tiles: TriviaQuestionTile[]): TriviaQuestionTile | null =>
  tiles.filter(({ state, question }) => state === 'available' && question.trim())
    .reduce<TriviaQuestionTile | null>((best, tile) => (!best || tile.points > best.points ? tile : best), null)

/** Uma jogada só: todos os times de uma vez, e um desfazer devolve tudo. Não mexe na vez. */
export function applyFinalBet(session: TriviaSession, { card, bets }: FinalBet): TriviaSession {
  const timestamp = new Date().toISOString()
  const spoken = 'tileId' in card ? null : card
  const tileId = 'tileId' in card ? card.tileId : createId(SPOKEN)
  const known = session.board.flatMap(({ tiles }) => tiles).find(({ id }) => id === tileId)
  if (!spoken && known?.state !== 'available') return session

  const results = session.teams.flatMap((team) => {
    const bet = bets.find(({ teamId }) => teamId === team.id)
    const points = bet ? betResult(team.score || 0, bet) : 0
    return points ? [{ teamId: team.id, points }] : []
  }).sort((a, b) => b.points - a.points)

  const base = { timestamp, source: 'trivia' as const, tileId, film: spoken?.film ?? known?.film, basePoints: known?.points ?? 0 }
  const events: GameEvent[] = results.length
    ? results.map(({ teamId, points }) => ({ ...base, id: createId('evt'), type: 'trivia-award', teamId, pointsAwarded: points }))
    : [{ ...base, id: createId('evt'), type: 'trivia-void', teamId: session.activeTeamId, pointsAwarded: 0 }]
  const done = {
    state: 'answered' as const,
    // Perder aposta não é "ponto de" ninguém no quadro.
    answeredBy: results.length
      ? { teamId: results[0].teamId, pointsAwarded: Math.max(results[0].points, 0), timestamp, source: 'trivia' as const }
      : undefined,
  }

  const board = spoken
    ? addSpoken(session, { id: tileId, film: spoken.film, points: 0, question: spoken.question, answer: spoken.answer, ...done })
    : session.board.map((column) => ({ ...column, tiles: column.tiles.map((tile) => (tile.id === tileId ? { ...tile, ...done } : tile)) }))

  return {
    ...session,
    board,
    teams: session.teams.map((team) => ({
      ...team,
      score: (team.score || 0) + (results.find(({ teamId }) => teamId === team.id)?.points ?? 0),
    })),
    eventLog: [...(session.eventLog ?? []), ...events],
  }
}

function addSpoken(session: TriviaSession, tile: TriviaQuestionTile): TriviaSession['board'] {
  const column = session.board.find(({ id }) => isSpokenBet(id))
  return column
    ? session.board.map((item) => (item === column ? { ...item, tiles: [...item.tiles, tile] } : item))
    : [...session.board, { id: createId(SPOKEN), filmId: SPOKEN, film: tile.film, tiles: [tile] }]
}

/** Ao desfazer ou jogar de novo, o que a aposta em voz alta criou sai do quadro. */
export function dropSpokenBets(board: TriviaSession['board'], before: TriviaSession['board'] = []): TriviaSession['board'] {
  const existed = new Set(before.flatMap(({ tiles }) => tiles.map(({ id }) => id)))
  return board
    .map((column) => ({ ...column, tiles: column.tiles.filter(({ id }) => !isSpokenBet(id) || existed.has(id)) }))
    .filter(({ id, tiles }) => !isSpokenBet(id) || tiles.length > 0)
}
