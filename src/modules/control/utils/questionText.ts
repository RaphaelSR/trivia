export type ParsedFilm = {
  film: string
  questions: Array<{ points: number; question: string; answer: string }>
}

export type ParsedQuestionText = {
  films: ParsedFilm[]
  /** Perguntas que ficaram sem resposta no texto. */
  unanswered: Array<{ film: string; question: string }>
}

// Aceita os três idiomas previstos: o texto pode ter sido escrito em outro.
const LEVEL = /^(?:nível|nivel|level)\s+(\d{1,3})\b/i
// "3.14" é um número dentro da resposta, não a pergunta 3.
const QUESTION = /^\d+[.)](?!\d)\s*\u2060?\s*(.+)/
const ANSWER_PREFIX = /^(?:r|resposta|respuesta|answer)\s*[:.]\s*/i
/** Marcas de lista, negrito e emoji antes do nome do filme. */
const DECORATION = /^[^\p{L}\p{N}]+|[\s*_:]+$/gu

/**
 * Lê perguntas de um texto corrido: nome do filme, "Nível 10", pergunta
 * numerada e a resposta nas linhas seguintes. A linha antes de um nível é nome
 * de filme, a não ser que ainda faça parte da resposta anterior.
 */
export function parseQuestionText(text: string): ParsedQuestionText {
  const rows = text.split(/\r?\n/).map((line) => line.trim())
  const lines = rows.flatMap((line, index) => line ? [{ line, afterBlank: !rows[index - 1] }] : [])
  const films: ParsedFilm[] = []
  const unanswered: ParsedQuestionText['unanswered'] = []
  let film: ParsedFilm | null = null
  let points: number | null = null
  let pending: ParsedFilm['questions'][number] | null = null

  const finishQuestion = () => {
    if (pending && film) {
      if (pending.answer) film.questions.push(pending)
      else unanswered.push({ film: film.film, question: pending.question })
    }
    pending = null
  }

  lines.forEach(({ line, afterBlank }, index) => {
    const plain = line.replace(/^[*_#\s]+/, '')
    const level = plain.match(LEVEL)
    if (level) {
      finishQuestion()
      points = Number(level[1]) || null
      return
    }
    const question = plain.match(QUESTION)
    if (question && film && points) {
      finishQuestion()
      pending = { points, question: question[1].trim(), answer: '' }
      return
    }
    const nextLevel = lines[index + 1]?.line.replace(/^[*_#\s]+/, '').match(LEVEL)
    const levelGoesUp = pending !== null && Number(nextLevel?.[1]) > pending.points
    const isAnswer = pending && (pending.answer ? !afterBlank && levelGoesUp : !afterBlank || levelGoesUp)
    if (nextLevel && !isAnswer) {
      const name = line.replace(DECORATION, '').trim()
      if (name) {
        finishQuestion()
        film = films.find((item) => item.film.toLowerCase() === name.toLowerCase()) ?? null
        if (!film) {
          film = { film: name, questions: [] }
          films.push(film)
        }
        points = null
        return
      }
    }
    if (pending) pending.answer = [pending.answer, line.replace(ANSWER_PREFIX, '')].filter(Boolean).join(' ')
  })
  finishQuestion()

  return { films: films.filter((item) => item.questions.length > 0), unanswered }
}
