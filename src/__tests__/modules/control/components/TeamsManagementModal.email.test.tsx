/**
 * Testes de gate dos recursos conectados em TeamsManagementModal.
 *
 * Garante:
 *  - O campo de e-mail POR PARTICIPANTE aparece quando os recursos conectados estão ativos
 *  - Demo nunca acessa esses recursos, mesmo que uma flag incorreta seja recebida
 *  - O legado gameMode === 'online' continua compatível durante a migração
 *  - datalist de autocomplete segue a capacidade, não o estilo de partida
 *  - Helper text correto por validade do e-mail
 *  - canSave NÃO depende de e-mail (salvar funciona com e-mail vazio ou inválido)
 *  - Rodapé não-bloqueante exibido quando ≥1 e-mail válido em modo online
 */

jest.mock('@/modules/auth/services/normalized-history.service', () => ({
  listMyInvitedContacts: jest.fn().mockResolvedValue([]),
}))

import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { TeamsManagementModal } from '@/modules/control/components/TeamsManagementModal'
import type { TeamDraft } from '@/modules/control/types/control.types'

// Modal usa Portal/Dialog — nenhum mock de router necessário aqui.

const memberDraft = { id: 'p1', name: 'Alice', role: 'player' as const }
const teamDraft: TeamDraft = { id: 'team-1', name: 'Time 1', color: '#000', members: [memberDraft] }

const baseProps = {
  isOpen: true,
  onClose: jest.fn(),
  teamDrafts: [teamDraft],
  canSave: true,
  onAddTeam: jest.fn(),
  onRemoveTeam: jest.fn(),
  onUpdateTeam: jest.fn(),
  onMoveTeam: jest.fn(),
  onAddParticipant: jest.fn(),
  onRemoveParticipant: jest.fn(),
  onUpdateParticipant: jest.fn(),
  onMoveParticipant: jest.fn(),
  previewTeams: [],
  previewParticipants: [],
  previewTurnSequence: [],
  previewQuestionCount: 0,
  onSave: jest.fn(),
  onReplaceDrafts: jest.fn(),
  canRandomizeRoster: true,
}

describe('TeamsManagementModal — campo de e-mail (gate por capacidade)', () => {
  it('mantém compatibilidade com gameMode === "online"', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="online" />)
    expect(
      screen.getByPlaceholderText('E-mail (opcional)'),
    ).toBeInTheDocument()
  })

  it('exibe o campo na partida completa quando os recursos conectados estão ativos', () => {
    render(
      <TeamsManagementModal
        {...baseProps}
        gameMode="offline"
        connectedFeaturesEnabled
      />,
    )
    expect(
      screen.getByPlaceholderText('E-mail (opcional)'),
    ).toBeInTheDocument()
  })

  it('NÃO exibe o campo em demo, mesmo que uma flag incorreta tente ativá-lo', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="demo" connectedFeaturesEnabled />)
    expect(
      screen.queryByPlaceholderText('E-mail (opcional)'),
    ).not.toBeInTheDocument()
  })

  it('NÃO exibe o campo sem recursos conectados', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="offline" />)
    expect(
      screen.queryByPlaceholderText('E-mail (opcional)'),
    ).not.toBeInTheDocument()
  })

  it('exibe um campo de e-mail por participante (múltiplos) em modo online', () => {
    const twoMemberTeam: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [
        { id: 'p1', name: 'Alice', role: 'player' },
        { id: 'p2', name: 'Bob', role: 'player' },
      ],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[twoMemberTeam]} gameMode="online" />)
    const emailInputs = screen.getAllByPlaceholderText('E-mail (opcional)')
    expect(emailInputs).toHaveLength(2)
  })

  it('preenche o campo com o e-mail existente do membro em modo online', () => {
    const memberWithEmail: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'alice@example.com' }],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[memberWithEmail]} gameMode="online" />)
    expect(screen.getByDisplayValue('alice@example.com')).toBeInTheDocument()
  })
})

describe('TeamsManagementModal — avatar fora do estado do jogo', () => {
  it.each(['demo', 'offline'])('usa apenas iniciais locais no modo %s', (gameMode) => {
    render(<TeamsManagementModal {...baseProps} gameMode={gameMode} />)
    expect(screen.getByRole('img', { name: 'Iniciais de Alice' })).toHaveTextContent('AL')
  })

  it('mostra URL escopada quando a identidade online foi carregada', () => {
    render(
      <TeamsManagementModal
        {...baseProps}
        gameMode="online"
        participantIdentities={{
          p1: {
            participantClientId: 'p1',
            profileId: 'u1',
            accountDisplayName: 'Alice conta',
            avatarPath: 'u1/avatar.webp',
            avatarUpdatedAt: null,
            avatarUrl: 'https://cdn.test/alice.webp',
          },
        }}
      />,
    )
    expect(screen.getByRole('img', { name: 'Avatar de Alice' })).toHaveAttribute(
      'src',
      'https://cdn.test/alice.webp',
    )
  })
})

describe('TeamsManagementModal — datalist de autocomplete', () => {
  it('renderiza datalist#invite-contacts em modo online', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="online" />)
    const datalist = document.getElementById('invite-contacts')
    expect(datalist).not.toBeNull()
    expect(datalist!.tagName.toLowerCase()).toBe('datalist')
  })

  it('NÃO renderiza datalist em modo demo', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="demo" />)
    expect(document.getElementById('invite-contacts')).toBeNull()
  })

  it('NÃO renderiza datalist em modo offline', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="offline" />)
    expect(document.getElementById('invite-contacts')).toBeNull()
  })

  it('input de e-mail conectado ao datalist via list="invite-contacts"', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="online" />)
    const input = screen.getByPlaceholderText('E-mail (opcional)')
    expect(input).toHaveAttribute('list', 'invite-contacts')
  })
})

describe('TeamsManagementModal — helper text por validade do e-mail', () => {
  it('exibe mensagem positiva para e-mail válido', () => {
    const draftWithValid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'alice@example.com' }],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[draftWithValid]} gameMode="online" />)
    expect(
      screen.getByText('A partida será vinculada à conta com este e-mail.'),
    ).toBeInTheDocument()
  })

  it('exibe aviso para e-mail inválido preenchido', () => {
    const draftWithInvalid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'invalido' }],
    }
    render(
      <TeamsManagementModal {...baseProps} teamDrafts={[draftWithInvalid]} gameMode="online" />,
    )
    expect(
      screen.getByText('Confira o e-mail. Sem ele, dá para jogar do mesmo jeito.'),
    ).toBeInTheDocument()
  })

  it('NÃO exibe helper text quando e-mail está vazio', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="online" />)
    expect(
      screen.queryByText('A partida será vinculada à conta com este e-mail.'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Confira o e-mail. Sem ele, dá para jogar do mesmo jeito.'),
    ).not.toBeInTheDocument()
  })

  it('NÃO exibe helper text em modo demo mesmo com e-mail válido preenchido', () => {
    const draftWithValid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'alice@example.com' }],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[draftWithValid]} gameMode="demo" />)
    expect(
      screen.queryByText('A partida será vinculada à conta com este e-mail.'),
    ).not.toBeInTheDocument()
  })
})

describe('TeamsManagementModal — canSave não depende de e-mail', () => {
  it('botão Salvar habilitado mesmo sem e-mail preenchido', () => {
    render(<TeamsManagementModal {...baseProps} canSave={true} gameMode="online" />)
    const saveBtn = screen.getByRole('button', { name: 'Salvar' })
    expect(saveBtn).not.toBeDisabled()
  })

  it('botão Salvar habilitado com e-mail inválido', () => {
    const draftWithInvalid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'invalido' }],
    }
    render(
      <TeamsManagementModal
        {...baseProps}
        teamDrafts={[draftWithInvalid]}
        canSave={true}
        gameMode="online"
      />,
    )
    const saveBtn = screen.getByRole('button', { name: 'Salvar' })
    expect(saveBtn).not.toBeDisabled()
  })

  it('botão Salvar desabilitado apenas quando canSave=false (independente de e-mail)', () => {
    render(<TeamsManagementModal {...baseProps} canSave={false} gameMode="online" />)
    const saveBtn = screen.getByRole('button', { name: 'Salvar' })
    expect(saveBtn).toBeDisabled()
  })
})

describe('TeamsManagementModal — rodapé não-bloqueante', () => {
  it('exibe rodapé quando há ≥1 e-mail válido em modo online', () => {
    const draftWithValid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'alice@example.com' }],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[draftWithValid]} gameMode="online" />)
    expect(screen.getByText(/vinculados por e-mail/i)).toBeInTheDocument()
  })

  it('NÃO exibe rodapé sem e-mails válidos', () => {
    render(<TeamsManagementModal {...baseProps} gameMode="online" />)
    expect(screen.queryByText(/vinculados por e-mail/i)).not.toBeInTheDocument()
  })

  it('NÃO exibe rodapé em modo demo mesmo com e-mail válido', () => {
    const draftWithValid: TeamDraft = {
      id: 'team-1',
      name: 'Time 1',
      color: '#000',
      members: [{ id: 'p1', name: 'Alice', role: 'player', email: 'alice@example.com' }],
    }
    render(<TeamsManagementModal {...baseProps} teamDrafts={[draftWithValid]} gameMode="demo" />)
    expect(screen.queryByText(/vinculados por e-mail/i)).not.toBeInTheDocument()
  })
})

describe('TeamsManagementModal — gate do convite ao vivo', () => {
  it('aparece somente no modo online autenticado/sincronizável', () => {
    render(
      <TeamsManagementModal
        {...baseProps}
        gameMode="online"
        canInviteLivePlayers
        sessionClientId="session-1"
      />,
    )
    expect(screen.getByRole('button', { name: 'Convidar jogadores' })).toBeInTheDocument()
  })

  it.each(['demo', 'offline'])('não aparece nem inicia rede no modo %s', (gameMode) => {
    const prepare = jest.fn()
    render(
      <TeamsManagementModal
        {...baseProps}
        gameMode={gameMode}
        canInviteLivePlayers
        sessionClientId="session-1"
        onPrepareLiveInvite={prepare}
      />,
    )
    expect(screen.queryByText('Convidar jogadores')).not.toBeInTheDocument()
    expect(prepare).not.toHaveBeenCalled()
  })

  it('exige salvar o draft antes de sincronizar o QR', () => {
    render(
      <TeamsManagementModal
        {...baseProps}
        gameMode="online"
        canInviteLivePlayers
        hasUnsavedLiveRosterChanges
        sessionClientId="session-1"
      />,
    )
    expect(screen.getByText(/salve os times para convidar/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Convidar jogadores' })).toBeDisabled()
  })
})

describe('TeamsManagementModal — edição dos times', () => {
  const teamDrafts: TeamDraft[] = [
    { id: 'a', name: 'Azul', color: '#0000ff', members: [memberDraft, { id: 'p2', name: 'Bob', role: 'host' }] },
    { id: 'b', name: 'Rosa', color: '#ff00ff', members: [{ id: 'p3', name: 'Caio', role: 'player' }] },
  ]

  beforeEach(() => jest.clearAllMocks())

  it('reordena times e jogadores', () => {
    render(<TeamsManagementModal {...baseProps} teamDrafts={teamDrafts} />)

    expect(screen.getByRole('button', { name: 'Subir Azul' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Descer Azul' }))
    expect(baseProps.onMoveTeam).toHaveBeenCalledWith('a', 1)
    fireEvent.click(screen.getByRole('button', { name: 'Subir Bob' }))
    expect(baseProps.onMoveParticipant).toHaveBeenCalledWith('a', 'p2', -1)
  })

  it('muda a função e remove o jogador pelas opções dele', () => {
    render(<TeamsManagementModal {...baseProps} teamDrafts={teamDrafts} />)

    fireEvent.click(screen.getByRole('button', { name: 'Mais opções de Alice' }))
    fireEvent.change(screen.getByLabelText('Função de Alice'), { target: { value: 'host' } })
    expect(baseProps.onUpdateParticipant).toHaveBeenCalledWith('a', 'p1', { role: 'host' })
    fireEvent.click(screen.getByRole('button', { name: 'Remover Alice' }))
    expect(baseProps.onRemoveParticipant).toHaveBeenCalledWith('a', 'p1')
  })

  it('só oferece o sorteio antes da primeira jogada', () => {
    const { rerender } = render(<TeamsManagementModal {...baseProps} teamDrafts={teamDrafts} />)
    expect(screen.getByRole('button', { name: 'Sortear times' })).toBeInTheDocument()
    rerender(<TeamsManagementModal {...baseProps} teamDrafts={teamDrafts} canRandomizeRoster={false} />)
    expect(screen.queryByRole('button', { name: 'Sortear times' })).not.toBeInTheDocument()
  })

  it('sorteia, mostra o resultado e só aplica depois de confirmar', () => {
    render(<TeamsManagementModal {...baseProps} teamDrafts={teamDrafts} />)

    fireEvent.click(screen.getByRole('button', { name: 'Sortear times' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sortear' }))
    expect(screen.getByRole('dialog', { name: 'Times sorteados' })).toBeInTheDocument()
    expect(baseProps.onReplaceDrafts).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Usar estes times' }))
    const drawn = baseProps.onReplaceDrafts.mock.calls[0][0] as TeamDraft[]
    expect(drawn).toHaveLength(2)
    expect(drawn.flatMap(({ members }) => members.map(({ id }) => id)).sort()).toEqual(['p1', 'p2', 'p3'])
    expect(drawn.flatMap(({ members }) => members).find(({ id }) => id === 'p2')?.role).toBe('host')
  })
})
