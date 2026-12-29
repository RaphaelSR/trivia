import { Plus, Shuffle, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/shared/i18n'
import type { useTeamManagement } from '../hooks/useTeamManagement'
import type { TeamDraft } from '../types/control.types'
import { TeamRandomizerModal } from './TeamRandomizerModal'

type SetupTeamsProps = {
  management: ReturnType<typeof useTeamManagement>
}

export function SetupTeams({ management }: SetupTeamsProps) {
  const { t } = useTranslation('play')
  const [drawing, setDrawing] = useState(false)
  const { teamDrafts } = management

  return (
    <section aria-label={t('setup.teams')}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="mr-auto text-2xl font-bold">{t('setup.teams')}</h2>
        <Button variant="ghost" size="sm" onClick={() => setDrawing(true)}>
          <Shuffle size={16} />{t('setup.drawTeams')}
        </Button>
      </div>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {teamDrafts.map((team, index) => (
          <SetupTeam key={team.id} team={team} number={index + 1} management={management} />
        ))}
      </ul>
      <Button variant="outline" className="mt-3 w-full" onClick={management.addTeam}>
        <Plus size={18} />{t('setup.addTeam')}
      </Button>
      <TeamRandomizerModal
        isOpen={drawing}
        onClose={() => setDrawing(false)}
        onApply={management.replaceTeamDrafts}
        teamDrafts={teamDrafts}
        connectedFeaturesEnabled={false}
        inviteContacts={[]}
        previewQuestionCount={management.previewQuestionCount}
      />
    </section>
  )
}

const MAX_NAME = 40

type SetupTeamProps = {
  team: TeamDraft
  number: number
  management: ReturnType<typeof useTeamManagement>
}

function SetupTeam({ team, number, management }: SetupTeamProps) {
  const { t } = useTranslation('play')
  const [name, setName] = useState('')

  /** Aceita vários nomes de uma vez, separados por vírgula. */
  const add = () => {
    const names = name.split(/[,;\n]/).map((item) => item.trim().slice(0, MAX_NAME)).filter(Boolean)
    if (names.length) management.addPlayers(team.id, names)
    setName('')
  }

  return (
    <li className="rounded-2xl bg-panel p-3">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={team.color.startsWith('#') ? team.color : '#4f46e5'}
          aria-label={t('setup.teamColor', { name: team.name })}
          onChange={(event) => management.updateTeam(team.id, { color: event.target.value })}
          className="color-dot"
        />
        <input
          value={team.name}
          maxLength={MAX_NAME}
          aria-label={t('setup.teamName', { number })}
          onChange={(event) => management.updateTeam(team.id, { name: event.target.value })}
          onFocus={(event) => event.target.select()}
          className="display-font min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-xl font-bold hover:bg-raised focus:bg-raised"
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('setup.removeTeam', { name: team.name })}
          onClick={() => management.removeTeam(team.id)}
        >
          <X size={18} />
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {team.members.map((member) => (
          <button
            key={member.id}
            type="button"
            title={t('setup.removePlayer', { name: member.name })}
            aria-label={t('setup.removePlayer', { name: member.name })}
            onClick={() => management.removeParticipant(team.id, member.id)}
            className="pressable flex min-h-11 max-w-full items-center gap-1.5 rounded-xl bg-raised px-3 font-medium hover:bg-line"
          >
            <span className="truncate">{member.name}</span>
            <X size={14} className="shrink-0 text-soft" />
          </button>
        ))}
        <input
          value={name}
          enterKeyHint="enter"
          placeholder={t('setup.playerPlaceholder')}
          aria-label={t('setup.addPlayer', { name: team.name })}
          onChange={(event) => setName(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault()
              add()
            }
          }}
          className="field min-w-[11rem] flex-1"
        />
      </div>
    </li>
  )
}
