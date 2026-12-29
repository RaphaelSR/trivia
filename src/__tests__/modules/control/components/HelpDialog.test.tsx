import '@testing-library/jest-dom'
import { existsSync } from 'fs'
import { fireEvent, render, screen } from '@testing-library/react'
import { HelpDialog } from '@/modules/control/components/HelpDialog'
import { HELP_GROUPS, HELP_VIDEOS } from '@/modules/control/components/help-topics'
import { help } from '@/shared/i18n/locales/pt-BR/help'

describe('HelpDialog', () => {
  it('lista todos os assuntos escritos, uma vez cada', () => {
    const listed = HELP_GROUPS.flatMap(({ topics }) => topics)
    expect([...listed].sort()).toEqual(Object.keys(help.topics).sort())
    expect(new Set(listed).size).toBe(listed.length)
  })

  it.each(HELP_VIDEOS)('o vídeo de %s existe com sua capa', (topic) => {
    expect(existsSync(`public/help/${topic}.mp4`)).toBe(true)
    expect(existsSync(`public/help/${topic}.jpg`)).toBe(true)
  })

  it('busca sem depender de acento, abre o assunto e volta para ele', () => {
    render(<HelpDialog onClose={jest.fn()} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'mimica placar' } })
    fireEvent.click(screen.getByRole('button', { name: /Jogar mímica/ }))
    expect(screen.getByRole('heading', { name: 'Jogar mímica' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(2)

    fireEvent.click(screen.getByRole('button', { name: 'Todos os assuntos' }))
    expect(screen.getByRole('button', { name: /Jogar mímica/ })).toHaveFocus()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText(/Nada encontrado/)).toBeInTheDocument()
  })

  it('esconde o vídeo que não carrega e mantém os passos', () => {
    render(<HelpDialog onClose={jest.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Mudar a ordem/ }))
    fireEvent.error(screen.getByLabelText(/Vídeo:/))
    expect(screen.queryByLabelText(/Vídeo:/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })
})
