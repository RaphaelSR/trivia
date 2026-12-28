import { fireEvent, render } from '@testing-library/react'
import { Modal } from '@/components/ui/Modal'

it('Esc fecha só a janela que está por cima', () => {
  const closeBack = jest.fn()
  const closeFront = jest.fn()
  const view = (frontOpen: boolean) => (
    <>
      <Modal isOpen title="Atrás" onClose={closeBack}>a</Modal>
      <Modal isOpen={frontOpen} title="Frente" onClose={closeFront}>b</Modal>
    </>
  )
  const { rerender } = render(view(true))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(closeFront).toHaveBeenCalledTimes(1)
  expect(closeBack).not.toHaveBeenCalled()

  rerender(view(false))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(closeBack).toHaveBeenCalledTimes(1)
})
