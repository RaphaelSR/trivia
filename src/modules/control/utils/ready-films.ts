import { getFilmMetadata } from '@/data/films'
import { questionBank } from '@/data/questionBank'
import type { ImportedFilm } from '../hooks/useQuestionLibrary'

/** Filmes que acompanham o jogo, com uma pergunta de cada valor. */
export const readyFilms: ImportedFilm[] = Object.entries(questionBank).map(([id, entries]) => {
  const film = getFilmMetadata(id).displayName
  const byPoints = new Map([...entries].reverse().map((entry) => [entry.points, entry]))
  return {
    column: { film },
    tiles: [...byPoints.values()]
      .sort((a, b) => a.points - b.points)
      .map(({ points, question, answer }) => ({ film, points, question, answer, state: 'available' as const })),
  }
})
