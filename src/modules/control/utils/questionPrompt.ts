export const MAX_FILMS = 12
const MAX_NAME = 80

/** Um nome por linha, porque título também tem vírgula. São dados do pedido, não instruções. */
export const readFilmNames = (text: string): string[] => {
  const names = text.split('\n').map((name) => name.replace(/["“”`<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)).filter(Boolean)
  return names.filter((name, index) => names.findIndex((other) => other.toLowerCase() === name.toLowerCase()) === index)
}

/** Abre uma busca comum: quem conduz confere e decide, o jogo não diz se está certo. */
export const factSearchUrl = (film: string, answer: string) =>
  `https://pt.wikipedia.org/w/index.php?search=${encodeURIComponent(`${film} ${answer}`.slice(0, 200))}`
