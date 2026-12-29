import { parseQuestionText } from '@/modules/control/utils/questionText'

it('lê vários filmes, níveis e respostas de mais de uma linha', () => {
  const { films, unanswered } = parseQuestionText(`
🎬 Tróia

Nível 5
1. Quem mata Heitor?
Aquiles
2. Onde fica Troia?
R: Na atual
Turquia

Nível 20
1. Pergunta sem resposta?

**O Rei Leão:**
Level 10
1) Qual o nome do pai de Simba?
Mufasa
`)
  expect(films).toEqual([
    { film: 'Tróia', questions: [
      { points: 5, question: 'Quem mata Heitor?', answer: 'Aquiles' },
      { points: 5, question: 'Onde fica Troia?', answer: 'Na atual Turquia' },
    ] },
    { film: 'O Rei Leão', questions: [{ points: 10, question: 'Qual o nome do pai de Simba?', answer: 'Mufasa' }] },
  ])
  expect(unanswered).toEqual([{ film: 'Tróia', question: 'Pergunta sem resposta?' }])
})

it('aceita nome de filme que começa com número, mesmo depois de uma resposta', () => {
  const { films } = parseQuestionText('Up\nNível 5\n1. A?\nB\n101 Dálmatas\nNível 5\n1. C?\nD')
  expect(films.map(({ film }) => film)).toEqual(['Up', '101 Dálmatas'])
  expect(films[0].questions[0].answer).toBe('B')
})

it('não inventa filme quando o texto não segue o formato', () => {
  expect(parseQuestionText('qualquer coisa\n1. pergunta\nresposta').films).toEqual([])
})

it('número decimal na resposta não vira outra pergunta', () => {
  const { films, unanswered } = parseQuestionText('Pi\n\nNível 10\n1. Quanto é pi?\n3.14 aproximadamente\n2.Sem espaço?\nSim')
  expect(films[0].questions).toEqual([
    { points: 10, question: 'Quanto é pi?', answer: '3.14 aproximadamente' },
    { points: 10, question: 'Sem espaço?', answer: 'Sim' },
  ])
  expect(unanswered).toEqual([])
})
