import { ArrowLeft, CircleHelp, Play } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { countTotalTiles } from '@/modules/game/domain/board.utils'
import type { TriviaColumn } from '@/modules/trivia/types'
import { useTranslation } from '@/shared/i18n'
import type { useTeamManagement } from '../hooks/useTeamManagement'
import type { ImportedFilm } from '../hooks/useQuestionLibrary'
import { SetupQuestions } from './SetupQuestions'
import { SetupTeams } from './SetupTeams'

type SetupScreenProps = {
  title: string
  onTitleChange: (title: string) => void
  management: ReturnType<typeof useTeamManagement>
  board: TriviaColumn[]
  onImport: (films: ImportedFilm[], options?: { silent?: boolean }) => void
  onRemoveFilm: (columnId: string, film: string) => void
  onPaste: () => void
  onEditQuestions: () => void
  onStart: (pin: string) => void
  onExit: () => void
  onHelp: () => void
}

/** Times e perguntas numa tela só. O rodapé diz o que falta para começar. */
export function SetupScreen({
  title,
  onTitleChange,
  management,
  board,
  onImport,
  onRemoveFilm,
  onPaste,
  onEditQuestions,
  onStart,
  onExit,
  onHelp,
}: SetupScreenProps) {
  const { t } = useTranslation(['play', 'common'])
  const [pin, setPin] = useState('')
  const { teamDrafts } = management
  const questions = countTotalTiles(board)
  const players = teamDrafts.reduce((sum, team) => sum + team.members.length, 0)
  const withPlayers = teamDrafts.filter((team) => team.members.length > 0)
  const empty = teamDrafts.find((team) => team.members.length === 0)

  const missing = withPlayers.length < 2
    ? t('setup.needTeams')
    : empty
      ? t('setup.needPlayers', { name: empty.name })
      : questions === 0
        ? t('setup.needQuestions')
        : null

  return (
    <div className="relative z-10 flex h-full flex-col bg-ground/90">
      <header className="flex shrink-0 items-center gap-1 px-2 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
        <Button variant="ghost" size="icon" aria-label={t('setup.exit')} onClick={onExit}><ArrowLeft size={22} /></Button>
        <h1 className="sr-only">{t('setup.title')}</h1>
        <input
          value={title}
          aria-label={t('setup.name')}
          onChange={(event) => onTitleChange(event.target.value)}
          className="display-font min-h-12 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-2xl font-bold hover:bg-raised focus:bg-raised sm:!text-4xl"
        />
        <Button variant="ghost" size="icon" aria-label={t('setup.help')} onClick={onHelp}><CircleHelp size={22} /></Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-8 px-4 pb-8 pt-4 sm:px-8 lg:grid-cols-[repeat(2,minmax(0,1fr))] lg:gap-12">
          <SetupTeams management={management} />
          <div>
            <SetupQuestions
              board={board}
              onImport={onImport}
              onRemoveFilm={onRemoveFilm}
              onPaste={onPaste}
              onEdit={onEditQuestions}
            />
            <details className="mt-6">
              <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-soft hover:text-ink">{t('setup.protect')}</summary>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                aria-label={t('setup.protect')}
                onChange={(event) => setPin(event.target.value)}
                className="field max-w-48"
              />
              <p className="mt-1.5 text-sm text-soft">{t('setup.pinHint')}</p>
            </details>
          </div>
        </div>
      </div>

      <footer className="bar-surface flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
        <p aria-live="polite" className="min-w-0 flex-1 text-soft max-sm:basis-full max-sm:text-sm">
          {missing ?? t('setup.summary', {
            players: t('common:entities.player', { count: players }),
            questions: t('common:entities.question', { count: questions }),
          })}
        </p>
        {missing && questions === 0 && withPlayers.length >= 2 && !empty ? (
          <Button variant="ghost" size="lg" onClick={() => onStart(pin)}>{t('setup.onlyMimica')}</Button>
        ) : null}
        <Button size="lg" className="max-sm:flex-1" disabled={missing !== null} onClick={() => onStart(pin)}>
          <Play size={20} />{t('setup.start')}
        </Button>
      </footer>
    </div>
  )
}
