import { useState } from 'react'
import { Link } from 'react-router-dom'
import { buttonClasses } from '@/components/ui/button-classes'
import {
  DEFAULT_DEMO_SESSION_CONFIG,
  DEMO_MEMBERS_PER_TEAM_OPTIONS,
  DEMO_QUESTION_OPTIONS,
  DEMO_TEAM_OPTIONS,
} from '@/shared/constants/game'
import { useTranslation } from '@/shared/i18n'

/** Exemplo pronto em um toque; o tamanho dele fica em "Personalizar". */
export function DemoOptions() {
  const { t } = useTranslation('play')
  const [teams, setTeams] = useState(DEFAULT_DEMO_SESSION_CONFIG.teamCount)
  const [members, setMembers] = useState(DEFAULT_DEMO_SESSION_CONFIG.membersPerTeam)
  const [questions, setQuestions] = useState(DEFAULT_DEMO_SESSION_CONFIG.questionCount)
  const params = new URLSearchParams({
    mode: 'demo',
    demoTeams: String(teams),
    demoMembers: String(members),
    demoQuestions: String(questions),
  })
  const options = [
    { label: t('demo.teams'), value: teams, values: DEMO_TEAM_OPTIONS, onChange: setTeams },
    { label: t('demo.members'), value: members, values: DEMO_MEMBERS_PER_TEAM_OPTIONS, onChange: setMembers },
    { label: t('demo.questions'), value: questions, values: DEMO_QUESTION_OPTIONS, onChange: setQuestions },
  ]

  return (
    <div>
      <Link to={`/control?${params}`} className={`${buttonClasses('ghost', 'lg')} w-full`}>{t('home.demo')}</Link>
      <details>
        <summary className="mx-auto flex min-h-11 w-fit cursor-pointer items-center px-3 text-sm text-soft hover:text-ink">
          {t('demo.customize')}
        </summary>
        <div className="grid gap-2 pt-1">
          {options.map(({ label, value, values, onChange }) => (
            <div key={label} role="group" aria-label={label} className="flex items-center gap-2">
              <span className="flex-1 text-soft">{label}</span>
              {values.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === value}
                  onClick={() => onChange(option)}
                  className={`pressable min-h-11 min-w-12 rounded-xl font-semibold ${option === value ? 'bg-accent text-on-accent' : 'bg-raised hover:bg-line'}`}
                >
                  {option}
                </button>
              ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
