import { act, renderHook } from '@testing-library/react'
import { useMimicaWords } from '@/modules/remote/hooks/useMimicaWords'

beforeEach(() => localStorage.clear())
type Props = { plays: number | null; open?: boolean }
const setup = (plays: number | null, open = true) => {
  const view = renderHook(({ plays: count, open: shown = true }: Props) => useMimicaWords(count, shown), { initialProps: { plays, open } as Props })
  act(() => view.result.current.replace(['a', 'b', 'c', 'd']))
  return view
}

it('pontuar passa para a próxima, escondida; desfazer volta uma', () => {
  const { result, rerender } = setup(1)
  act(() => result.current.setVisible(true))
  rerender({ plays: 2 })
  expect(result.current).toMatchObject({ word: 'b', visible: false })
  rerender({ plays: 1 })
  expect(result.current.word).toBe('a')
})

it('celular que dormiu durante duas mímicas acorda na palavra certa', () => {
  const { result, rerender } = setup(1)
  rerender({ plays: 3 })
  expect(result.current.word).toBe('c')
  rerender({ plays: 1 })
  expect(result.current.word).toBe('a')
})

it('zerar os pontos não devolve as palavras que já saíram', () => {
  const { result, rerender } = setup(0)
  rerender({ plays: 2 })
  rerender({ plays: 0 })
  expect(result.current.word).toBe('c')
})

it('sair da mímica ou guardar o celular esconde a palavra e guarda o lugar', () => {
  const { result, rerender } = setup(3)
  act(() => result.current.setVisible(true))
  rerender({ plays: 3, open: false })
  rerender({ plays: 3 })
  expect(result.current).toMatchObject({ word: 'a', visible: false })

  act(() => result.current.setVisible(true))
  const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  visibility.mockRestore()
  expect(result.current.visible).toBe(false)
})

it('a partida que termina de chegar não esconde a palavra já aberta', () => {
  const { result, rerender } = setup(null)
  act(() => result.current.setVisible(true))
  rerender({ plays: 1 })
  expect(result.current.visible).toBe(true)
})

it('a lista continua depois de recarregar', () => {
  const first = setup(1)
  first.rerender({ plays: 2 })
  first.unmount()
  expect(renderHook(() => useMimicaWords(null, true)).result.current).toMatchObject({ word: 'b', index: 1 })
})
