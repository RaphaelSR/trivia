import type { QuestionRating, RatingValue, TriviaSession } from '../../trivia/types'

export const RATING_VALUES: readonly RatingValue[] = ['good', 'hard', 'unclear']

/** Quanto cada avaliação vale na nota de 0 a 10 de quem conduziu. */
const WORTH: Record<RatingValue, number> = { good: 10, hard: 5, unclear: 0 }
/** Com menos que isso, a nota diria mais sobre uma pessoa do que sobre as perguntas. */
export const MIN_RATINGS = 3

const isRating = (value: unknown): value is QuestionRating => {
  const rating = value as QuestionRating | null
  return typeof rating?.tileId === 'string' && typeof rating.voter === 'string' && RATING_VALUES.includes(rating.value)
}

const ratingsOf = (session: Pick<TriviaSession, 'ratings'>) => (Array.isArray(session.ratings) ? session.ratings.filter(isRating) : [])

/** Cada pessoa tem uma avaliação por pergunta: mudar de ideia troca a anterior. */
export function addRating(session: TriviaSession, rating: QuestionRating): TriviaSession {
  const others = ratingsOf(session).filter(({ tileId, voter }) => tileId !== rating.tileId || voter !== rating.voter)
  return { ...session, ratings: [...others, rating] }
}

export type RatedQuestion = { tileId: string; answeringTeamId: string | null }

/** A última pergunta jogada e o time que respondeu, mesmo depois de recarregar. */
export function findLastQuestion({ eventLog = [], participants }: Pick<TriviaSession, 'eventLog' | 'participants'>): RatedQuestion | null {
  const event = [...eventLog].reverse().find(({ type, tileId }) => type !== 'mimica-award' && tileId)
  if (!event?.tileId) return null
  const actor = event.actorId ?? event.participantId
  return { tileId: event.tileId, answeringTeamId: participants.find(({ id }) => id === actor)?.teamId ?? null }
}

export type HostGrade = {
  votes: number
  /** De 0 a 10, com uma casa; nulo enquanto houver poucas avaliações. */
  grade: number | null
  favorite: { film: string; question: string } | null
}

/** A nota sai das perguntas que ainda estão no quadro. */
export function gradeHost(session: Pick<TriviaSession, 'ratings' | 'board'>): HostGrade {
  const tiles = new Map(session.board.flatMap(({ film, tiles: list }) => list.map((tile) => [tile.id, { film, question: tile.question }] as const)))
  const ratings = ratingsOf(session).filter(({ tileId }) => tiles.has(tileId))
  const votes = ratings.length
  if (votes < MIN_RATINGS) return { votes, grade: null, favorite: null }

  const byTile = new Map<string, number>()
  for (const { tileId, value } of ratings) if (value === 'good') byTile.set(tileId, (byTile.get(tileId) ?? 0) + 1)
  const ranked = [...byTile.entries()].sort(([, a], [, b]) => b - a)
  // Empate no topo não elege favorita.
  const favorite = ranked.length && ranked[0][1] >= 2 && ranked[0][1] !== ranked[1]?.[1] ? tiles.get(ranked[0][0]) ?? null : null
  const total = ratings.reduce((sum, { value }) => sum + WORTH[value], 0)
  return { votes, grade: Math.round((total / votes) * 10) / 10, favorite }
}
