/** `index` igual ao tamanho da lista: todas já foram usadas. */
export type MimicaWords = { words: string[]; index: number }

export const NO_WORDS: MimicaWords = { words: [], index: 0 }

/** Uma mímica por linha. */
export const parseWords = (text: string): string[] =>
  text.split('\n').map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean)

export const moveWord = ({ words, index }: MimicaWords, step: number): MimicaWords => ({
  words,
  index: Math.min(words.length, Math.max(0, index + step)),
})

/** Troca a lista sem perder o lugar: continua na mesma palavra, se ela ficou. */
export function replaceWords({ words: before, index }: MimicaWords, words: string[]): MimicaWords {
  const current = before[index]
  const kept = current === undefined ? -1 : words.indexOf(current)
  // Lista que tinha acabado e ganhou palavras no fim segue nas novas.
  const grown = before.every((word, position) => words[position] === word)
  return { words, index: kept >= 0 ? kept : grown ? Math.min(index, words.length) : 0 }
}

/** Embaralha só o que ainda não saiu. */
export function shuffleRemaining({ words, index }: MimicaWords, random: () => number = Math.random): MimicaWords {
  const rest = words.slice(index)
  for (let last = rest.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1))
    ;[rest[last], rest[other]] = [rest[other], rest[last]]
  }
  return { words: [...words.slice(0, index), ...rest], index }
}
