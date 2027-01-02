import { useEffect, useRef, useState } from 'react'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { storageService } from '@/shared/services/storage.service'
import { moveWord, NO_WORDS, replaceWords, shuffleRemaining, type MimicaWords } from '../domain/mimica-words'

function load(): MimicaWords {
  const saved = storageService.getJson<Partial<MimicaWords> | null>(STORAGE_KEYS.mimicaWords, null)
  if (!Array.isArray(saved?.words) || !saved.words.every((word) => typeof word === 'string')) return NO_WORDS
  const index = Number.isInteger(saved.index) ? Number(saved.index) : 0
  return { words: saved.words, index: Math.min(saved.words.length, Math.max(0, index)) }
}

/**
 * A lista secreta, que nunca sai deste celular. Pontuar passa para a próxima
 * palavra e desfazer volta uma, mesmo que o celular estivesse dormindo; em qualquer
 * troca ela fica escondida. `plays` conta as mímicas pontuadas na partida.
 */
export function useMimicaWords(plays: number | null, open: boolean) {
  const [list, setList] = useState(load)
  const [visible, setVisible] = useState(false)
  const [saved, setSaved] = useState(true)
  const lastPlays = useRef(plays)

  const change = (update: (current: MimicaWords) => MimicaWords) => {
    setVisible(false)
    setList((current) => update(current))
  }

  // Sair da mímica ou guardar o celular esconde a palavra de quem o pegar depois.
  useEffect(() => { if (!open) setVisible(false) }, [open])
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') setVisible(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  useEffect(() => {
    const previous = lastPlays.current
    if (plays === null || previous === plays) return
    lastPlays.current = plays
    if (previous === null) return
    setVisible(false)
    // Zerar os pontos não devolve as palavras que já saíram.
    if (plays === 0 && previous > 1) return
    setList((current) => moveWord(current, plays - previous))
  }, [plays])

  useEffect(() => {
    if (list !== NO_WORDS) setSaved(storageService.setJson(STORAGE_KEYS.mimicaWords, list))
  }, [list])

  return {
    ...list,
    word: list.words[list.index],
    visible,
    saved,
    setVisible,
    next: () => change((current) => moveWord(current, 1)),
    previous: () => change((current) => moveWord(current, -1)),
    restart: () => change(({ words }) => ({ words, index: 0 })),
    replace: (words: string[]) => change((current) => replaceWords(current, words)),
    shuffle: () => change((current) => shuffleRemaining(current)),
  }
}
