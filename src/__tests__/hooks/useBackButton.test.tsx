import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'

const open: FakeWatcher[] = []
class FakeWatcher extends EventTarget {
  constructor() {
    super()
    open.push(this)
  }
  destroy() {
    const index = open.indexOf(this)
    if (index >= 0) open.splice(index, 1)
  }
}
/** O Android avisa só a janela de cima, e cada aviso gasta o observador. */
const pressBack = () => act(() => { open.pop()?.dispatchEvent(new Event('close')) })

function Windows({ firm = false }: { firm?: boolean }) {
  const [below, setBelow] = useState(true)
  const [above, setAbove] = useState(true)
  return (
    <>
      <Modal isOpen={below} title="Menu" onClose={() => setBelow(false)}>menu</Modal>
      <Modal isOpen={above} title="Aviso" dismissible={!firm} onClose={() => setAbove(false)}>aviso</Modal>
    </>
  )
}

const agent = jest.spyOn(navigator, 'userAgent', 'get')
beforeEach(() => {
  open.length = 0
  Object.assign(window, { CloseWatcher: FakeWatcher })
  agent.mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/150')
})
afterAll(() => { Reflect.deleteProperty(window, 'CloseWatcher') })

it('voltar fecha uma janela por vez, de cima para baixo', () => {
  render(<Windows />)
  pressBack()
  expect(screen.queryByText('aviso')).toBeNull()
  expect(screen.getByText('menu')).toBeTruthy()
  pressBack()
  expect(screen.queryByText('menu')).toBeNull()
  expect(open).toHaveLength(0)
})

it('janela que exige decisão continua aberta e continua segurando o voltar', () => {
  render(<Windows firm />)
  pressBack()
  expect(screen.getByText('aviso')).toBeTruthy()
  expect(screen.getByText('menu')).toBeTruthy()
  expect(open).toHaveLength(2)
})

it('fora do Android não interfere', () => {
  agent.mockReturnValue('Mozilla/5.0 (Macintosh) Chrome/150')
  render(<Windows />)
  expect(open).toHaveLength(0)
})
