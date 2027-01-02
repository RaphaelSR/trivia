import { moveWord, parseWords, replaceWords, shuffleRemaining } from '@/modules/remote/domain/mimica-words'

describe('lista secreta de mímica', () => {
  const list = { words: ['a', 'b', 'c'], index: 1 }

  it('lê uma mímica por linha e ignora espaços e linhas vazias', () => {
    expect(parseWords('  O  Rei Leão \r\n\n Titanic\n')).toEqual(['O Rei Leão', 'Titanic'])
  })

  it('para depois da última e não volta antes da primeira', () => {
    expect(moveWord({ ...list, index: 2 }, 1).index).toBe(3)
    expect(moveWord({ ...list, index: 3 }, 1).index).toBe(3)
    expect(moveWord({ ...list, index: 0 }, -1).index).toBe(0)
  })

  it('editar mantém a palavra da vez; lista nova começa do início', () => {
    expect(replaceWords(list, ['z', 'a', 'b'])).toEqual({ words: ['z', 'a', 'b'], index: 2 })
    expect(replaceWords(list, ['x', 'y'])).toEqual({ words: ['x', 'y'], index: 0 })
    expect(replaceWords({ ...list, index: 3 }, ['a', 'b', 'c', 'd']).index).toBe(3)
  })

  it('embaralha só as que faltam', () => {
    const shuffled = shuffleRemaining({ words: ['a', 'b', 'c', 'd'], index: 2 }, () => 0)
    expect(shuffled).toEqual({ words: ['a', 'b', 'd', 'c'], index: 2 })
  })
})
