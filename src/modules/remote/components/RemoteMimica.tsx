import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, ListPlus, RotateCcw, Shuffle, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { MimicaScoring } from '@/components/ui/MimicaScoring'
import { Modal } from '@/components/ui/Modal'
import { useTranslation } from '@/shared/i18n'
import { parseWords } from '../domain/mimica-words'
import type { useMimicaWords } from '../hooks/useMimicaWords'
import type { RemoteScreenProps } from './remote-screen'
import { RemoteTimer } from './RemoteTimer'

type RemoteMimicaProps = RemoteScreenProps & {
  list: ReturnType<typeof useMimicaWords>
  onUndo: () => void
}

/** O celular vai para quem faz a mímica: a palavra está aqui, e só aqui. */
export function RemoteMimica({ state, receivedAt, list, onSend, onUndo }: RemoteMimicaProps) {
  const { t } = useTranslation(['remote', 'game', 'play'])
  const [draft, setDraft] = useState<string | null>(null)
  const { mimica, timer } = state
  const team = state.teams.find(({ id }) => id === mimica?.teamId)
  const nameOf = (id: string | null | undefined) => state.participants.find((person) => person.id === id)?.name ?? ''
  const total = list.words.length

  /** Fechar também guarda: ninguém digita uma lista para perdê-la. */
  const saveDraft = () => {
    if (draft !== null) list.replace(parseWords(draft))
    setDraft(null)
    // O Safari deixa a página deslocada depois do teclado.
    window.scrollTo(0, 0)
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 py-1.5">
        <Button variant="ghost" size="icon" aria-label={t('play:question.back')} onClick={() => onSend({ type: 'board' })}>
          <ArrowLeft size={22} />
        </Button>
        <div className="min-w-0 flex-1 leading-tight">
          <p data-testid="remote-performer" className="display-font flex items-center gap-2 text-xl font-bold">
            {team ? <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} /> : null}
            <span className="truncate">{nameOf(mimica?.participantId) || t('play:turn.none')}</span>
          </p>
          {mimica?.nextParticipantId ? <p className="truncate text-sm text-soft">{t('mimica.next', { name: nameOf(mimica.nextParticipantId) })}</p> : null}
        </div>
        {timer ? <RemoteTimer timer={timer} receivedAt={receivedAt} onSend={onSend} /> : null}
        <Button variant="ghost" size="icon" aria-label={t('play:actions.undo')} disabled={state.moves === 0} onClick={onUndo}>
          <Undo2 size={20} />
        </Button>
      </div>

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3">
        {total === 0 ? (
          <div className="my-auto grid justify-items-center gap-4 text-center">
            <p className="text-balance text-lg text-soft">{t('mimica.empty')}</p>
            <Button onClick={() => setDraft('')}><ListPlus size={20} />{t('mimica.create')}</Button>
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={list.word === undefined}
              onClick={() => list.setVisible(!list.visible)}
              className="pressable flex min-h-36 flex-1 flex-col items-center justify-center gap-3 rounded-3xl bg-accent/15 px-4 py-4 text-center"
            >
              {list.word === undefined ? (
                <span className="text-lg font-semibold">{t('mimica.over')}</span>
              ) : list.visible ? (
                <>
                  <span data-testid="secret-word" className="display-font max-w-full text-balance text-4xl font-bold leading-tight [overflow-wrap:anywhere]">{list.word}</span>
                  <span className="flex items-center gap-2 text-sm text-soft"><EyeOff size={16} />{t('mimica.hide')}</span>
                </>
              ) : (
                <>
                  <Eye size={32} />
                  <span className="text-xl font-bold">{t('mimica.show')}</span>
                  <span className="text-sm text-soft">{t('mimica.secret')}</span>
                </>
              )}
            </button>
            <div className="flex shrink-0 items-center justify-between gap-1">
              <Button variant="ghost" size="icon" aria-label={t('mimica.previous')} disabled={list.index === 0} onClick={list.previous}><ChevronLeft size={22} /></Button>
              {list.word === undefined ? (
                <Button variant="secondary" size="sm" onClick={list.restart}><RotateCcw size={16} />{t('mimica.restart')}</Button>
              ) : (
                <span className="text-sm tabular-nums text-soft">{t('mimica.position', { position: list.index + 1, total })}</span>
              )}
              <Button variant="ghost" size="sm" onClick={() => setDraft(list.words.join('\n'))}>{t('mimica.edit')}</Button>
              <Button variant="ghost" size="icon" aria-label={t('mimica.skip')} disabled={list.word === undefined} onClick={list.next}><ChevronRight size={22} /></Button>
            </div>
          </>
        )}
        {list.saved ? null : <p role="alert" className="text-sm text-bad">{t('mimica.notSaved')}</p>}
      </main>

      {mimica ? (
        <div className="grid shrink-0 gap-2 border-t border-line bg-panel px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <MimicaScoring
            points={mimica.points}
            teams={state.teams}
            activeTeamId={mimica.teamId}
            onPoints={(points) => onSend({ type: 'mimica-points', points })}
            onScore={(mode, targetTeamId) => onSend({ type: 'mimica-score', mode, targetTeamId })}
          />
        </div>
      ) : null}

      <Modal
        isOpen={draft !== null}
        title={t('mimica.listTitle')}
        placement="full"
        onClose={saveDraft}
        // No topo: o teclado que se fecha moveria um botão no rodapé e o toque se perderia.
        headerExtra={<Button size="sm" onClick={saveDraft}>{t('mimica.save')}</Button>}
      >
        <div className="grid gap-3">
          <p className="text-sm text-soft">{t('mimica.listHint')}</p>
          <textarea
            aria-label={t('mimica.listLabel')}
            value={draft ?? ''}
            placeholder={t('mimica.listPlaceholder')}
            onChange={(event) => setDraft(event.target.value)}
            className="field h-[26dvh] resize-none py-3 text-base leading-relaxed"
          />
          {total - list.index > 1 ? (
            <Button variant="outline" onClick={() => { saveDraft(); list.shuffle() }}><Shuffle size={18} />{t('mimica.shuffle')}</Button>
          ) : null}
        </div>
      </Modal>
    </>
  )
}
