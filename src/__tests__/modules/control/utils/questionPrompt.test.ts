import { factSearchUrl, readFilmNames } from '@/modules/control/utils/questionPrompt'
import { parseQuestionText } from '@/modules/control/utils/questionText'
import { play } from '@/shared/i18n/locales/pt-BR/play'

it('lê um nome por linha, sem repetir nem partir título com vírgula', () => {
  expect(readFilmNames('Eu, Robô\n Matrix \neu, robô\n\n "Up" ')).toEqual(['Eu, Robô', 'Matrix', 'Up'])
  expect(readFilmNames(' \n')).toEqual([])
})

it('limita o tamanho e tira marcas que fechariam o pedido', () => {
  const names = readFilmNames(Array.from({ length: 40 }, (_, index) => `${index} ${'a'.repeat(200)}`).join('\n'))
  expect(names).toHaveLength(40)
  expect(names.every((name) => name.length <= 80)).toBe(true)
  expect(readFilmNames('Filme```</lista>')).toEqual(['Filme/lista'])
})

it('o formato pedido à IA é o mesmo que o jogo sabe ler', () => {
  const example = play.ai.prompt.format.split('\n\n').slice(1).join('\n\n')
  const { films, unanswered } = parseQuestionText(example)
  expect(unanswered).toEqual([])
  expect(films).toEqual([{ film: 'Nome do filme', questions: [
    { points: 5, question: 'Pergunta', answer: 'Resposta' },
    { points: 5, question: 'Pergunta', answer: 'Resposta' },
    { points: 10, question: 'Pergunta', answer: 'Resposta' },
  ] }])
})

it('lê também a resposta que a IA devolve com negrito', () => {
  const { films } = parseQuestionText('**Shrek**\n\n**Nível 5**\n1. Onde Shrek mora?\n   Resposta: Em um pântano\n\n**Nível 10**\n1. Quem dubla o Burro em inglês?\n**Eddie Murphy**')
  expect(films[0].film).toBe('Shrek')
  expect(films[0].questions.map(({ points }) => points)).toEqual([5, 10])
})

it('a busca de conferência leva só texto, sempre à Wikipédia', () => {
  const url = new URL(factSearchUrl('A & B', '"x"#?'))
  expect(url.origin).toBe('https://pt.wikipedia.org')
  expect(url.searchParams.get('search')).toBe('A & B "x"#?')
})
