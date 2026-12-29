import { TriangleAlert } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useThemeMode } from '@/app/providers/useThemeMode'
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal'
import { ConflictResolutionModal } from '@/components/ui/ConflictResolutionModal'
import { FinishedGameCopyModal } from '@/components/ui/FinishedGameCopyModal'
import { TriviaBoard } from '@/components/ui/TriviaBoard'
import { useGameMode } from '@/hooks/useGameMode'
import { useOfflineSession } from '@/hooks/useOfflineSession'
import { usePinManagement } from '@/hooks/usePinManagement'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useLiveParticipantIdentities } from '@/modules/auth/hooks/useLiveParticipantIdentities'
import { countAnsweredTiles, countTotalTiles, isGameFinished, releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { buildScoreEntries } from '@/modules/game/domain/score-entries'
import { canDrawTeamsBeforePlay } from '@/modules/game/domain/team-draw'
import { getDefaultTimerForPoints } from '@/modules/game/domain/timer'
import { saveCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import { useTriviaSession } from '@/modules/trivia/hooks/useTriviaSession'
import { ThemeBackground } from '@/shared/components/ThemeBackground'
import { STORAGE_KEYS } from '@/shared/constants/storage'
import { useTranslation } from '@/shared/i18n'
import { storageService } from '@/shared/services/storage.service'
import { isSupabaseConfigured } from '@/shared/services/supabase.client'
import { PinDialog } from '../components/PinDialog'
import { QuestionDialog } from '../components/QuestionDialog'
import { ScoreboardDialog } from '../components/ScoreboardDialog'
import { SessionStartModal } from '../components/SessionStartModal'
import { applyUpcomingTurns, currentTurnIndex } from '@/modules/game/domain/turn-order-edit'
import { TurnOrderDialog } from '../components/TurnOrderDialog'
import { dismissLastMove, ORDER_TOAST, useGamePlay } from '../hooks/useGamePlay'
import { useGameStart } from '../hooks/useGameStart'
import { useGameSwitching } from '../hooks/useGameSwitching'
import { useGameSync } from '../hooks/useGameSync'
import { useQuestionLibrary, type AskConfirmation } from '../hooks/useQuestionLibrary'
import { useSessionManagement } from '../hooks/useSessionManagement'
import { useTeamManagement } from '../hooks/useTeamManagement'
import { useVersionHistory } from '../hooks/useVersionHistory'
import type { DialogId, ResetGameOptions } from '../types/control.types'
import { GameActions } from '../ui/GameActions'
import { GameHeader } from '../ui/GameHeader'
import { GameMenu } from '../ui/GameMenu'
import { SyncStatusIndicator } from '../ui/SyncStatusIndicator'
import { hasRosterChanges } from '../utils/teamUtils'

const AccountDialog = lazy(() => import('@/modules/auth/components/AccountDialog').then((m) => ({ default: m.AccountDialog })))
const AppearanceDialog = lazy(() => import('../components/AppearanceDialog').then((m) => ({ default: m.AppearanceDialog })))
const FilmRoulette = lazy(() => import('@/components/ui/FilmRoulette').then((m) => ({ default: m.FilmRoulette })))
const GameEndModal = lazy(() => import('@/components/ui/GameEndModal').then((m) => ({ default: m.GameEndModal })))
const HelpDialog = lazy(() => import('../components/HelpDialog').then((m) => ({ default: m.HelpDialog })))
const MimicaModal = lazy(() => import('@/components/ui/MimicaModal').then((m) => ({ default: m.MimicaModal })))
const QuestionImportModal = lazy(() => import('@/components/ui/QuestionImportModal').then((m) => ({ default: m.QuestionImportModal })))
const QuestionLibraryModal = lazy(() => import('@/components/ui/QuestionLibraryModal').then((m) => ({ default: m.QuestionLibraryModal })))
const ResetGameModal = lazy(() => import('@/components/ui/ResetGameModal').then((m) => ({ default: m.ResetGameModal })))
const ScoreDetailView = lazy(() => import('@/components/ui/ScoreDetailView').then((m) => ({ default: m.ScoreDetailView })))
const SessionManager = lazy(() => import('@/components/ui/SessionManager').then((m) => ({ default: m.SessionManager })))
const SetupScreen = lazy(() => import('../components/SetupScreen').then((m) => ({ default: m.SetupScreen })))
const TeamsManagementModal = lazy(() => import('../components/TeamsManagementModal').then((m) => ({ default: m.TeamsManagementModal })))
const VersionHistoryModal = lazy(() => import('@/components/ui/VersionHistoryModal').then((m) => ({ default: m.VersionHistoryModal })))

export function ControlDashboard() {
  const { t } = useTranslation(['control', 'play', 'game', 'common'])
  const navigate = useNavigate()
  const { theme, setTheme } = useThemeMode()
  const { gameMode } = useGameMode()
  const isDemo = gameMode === 'demo'
  const { user, loading: authLoading = false } = useAuth()
  const { verifyPin, saveCustomPin, clearCustomPin, hasCustomPin } = usePinManagement()
  const storage = useOfflineSession()
  const {
    session,
    orderedTeams,
    participants,
    activeTeam,
    activeParticipant,
    nextParticipant,
    updateTileContent,
    updateColumnTitle,
    updateTeamsAndParticipants,
    updateSessionInfo,
    advanceTurn,
    restoreSession,
  } = useTriviaSession()

  const [dialog, setDialog] = useState<DialogId | null>(null)
  const [participantId, setParticipantId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Parameters<AskConfirmation>[0] | null>(null)
  const [timerOverrides, setTimerOverrides] = useState<Record<number, number>>({})
  const [libraryUnlocked, setLibraryUnlocked] = useState(false)
  const [endNotified, setEndNotified] = useState(false)
  const closeDialog = useCallback(() => setDialog(null), [])
  // Depois de aberta, a mímica guarda ordem, tempo e valor até a partida mudar.
  const mimicaOpened = useRef(false)
  if (dialog === 'mimica') mimicaOpened.current = true

  const sync = useGameSync({
    gameMode,
    user,
    authLoading,
    session,
    restoreSession,
    storage,
    onNeedAccount: () => setDialog('account'),
  })
  const { identities } = useLiveParticipantIdentities(session.id, sync.enabled)
  const play = useGamePlay(gameMode)
  const library = useQuestionLibrary(gameMode, setConfirmation)
  const teams = useTeamManagement(session.id, orderedTeams, participants, session.board, updateTeamsAndParticipants)
  const { loadSessionById, resetGame, regenerateTurnSequence } = useSessionManagement(
    orderedTeams,
    participants,
    session.board,
    updateTeamsAndParticipants,
    session,
    setTheme,
    storage.loadSession,
    restoreSession,
    setEndNotified,
  )

  const openSession = (next: typeof session) => {
    restoreSession(next)
    storage.saveSession(next, next.title)
  }
  const versions = useVersionHistory({
    isOpen: dialog === 'versions',
    onClose: closeDialog,
    session,
    openSession,
    keepOtherVersions: sync.keepOtherVersions,
  })
  const switching = useGameSwitching({
    gameMode,
    session,
    restoreSession,
    storage,
    startup: sync.startup,
    keepOtherVersions: sync.keepOtherVersions,
    clearPin: () => {
      clearCustomPin()
      setLibraryUnlocked(false)
    },
    loadSessionById,
    onSwitched: ({ finished }) => {
      play.closeCard()
      setEndNotified(finished)
      setDialog(null)
    },
  })
  const start = useGameStart({ gameMode, session, startup: sync.startup, switching })
  const { settingUp, setSettingUp } = start

  // Na preparação, times e jogadores são guardados enquanto a pessoa digita.
  const { startWithTwoTeams, saveTeams, teamDrafts } = teams
  useEffect(() => {
    if (settingUp) startWithTwoTeams()
  }, [settingUp, session.id, startWithTwoTeams])
  const saveDraftsRef = useRef(saveTeams)
  saveDraftsRef.current = saveTeams
  const hasDraftPlayers = teamDrafts.some((team) => team.members.length > 0)
  useEffect(() => {
    if (settingUp && hasDraftPlayers) saveDraftsRef.current({ silent: true })
  }, [hasDraftPlayers, settingUp, teamDrafts])

  const answered = countAnsweredTiles(session.board)
  const total = countTotalTiles(session.board)
  const finished = isGameFinished(session.board)
  const entries = useMemo(() => buildScoreEntries(session), [session])

  // O resultado aparece sozinho uma vez, um segundo depois da última carta.
  useEffect(() => {
    if (!finished) {
      if (endNotified) setEndNotified(false)
      return
    }
    if (endNotified || dialog || settingUp || sync.startup.status !== 'resolved') return
    const timer = window.setTimeout(() => {
      setEndNotified(true)
      setDialog('end')
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [dialog, endNotified, finished, settingUp, sync.startup.status])

  // O aviso da última jogada cobriria os botões da janela; Desfazer segue na barra.
  useEffect(() => {
    if (dialog) dismissLastMove()
  }, [dialog])

  const openDialog = (next: DialogId) => {
    const protectedDialog = next === 'library' || next === 'import'
    setDialog(protectedDialog && hasCustomPin() && !libraryUnlocked ? 'pin' : next)
  }

  const finishSetup = (pin: string) => {
    saveTeams({ silent: true })
    if (pin.trim()) {
      saveCustomPin(pin)
      setLibraryUnlocked(false)
    }
    storageService.set(STORAGE_KEYS.onboardingSeen, 'true')
    setSettingUp(false)
  }

  const saveRoster = () => {
    if (!isDemo && orderedTeams.length > 0 && hasRosterChanges(orderedTeams, participants, teams.previewTeams, teams.previewParticipants)) {
      saveCheckpoint(releaseActiveTiles(session), t('dashboard.checkpoints.beforeRosterChange'))
    }
    saveTeams()
    closeDialog()
  }

  const reset = (options: ResetGameOptions) => {
    if (!isDemo) saveCheckpoint(releaseActiveTiles(session), t('dashboard.checkpoints.beforeReset'))
    resetGame(options, !isDemo && finished ? switching.replay : undefined)
    if (isDemo) return
    if (options.teams) teams.reset()
    if (options.teams || options.films || options.participants) setSettingUp(true)
  }

  /** Muda só a ordem, com a volta a um toque de distância. */
  const changeOrder = (change: () => void, message: string) => {
    const { turnSequence, activeTurnIndex, activeTeamId, activeParticipantId } = session
    if (!isDemo) saveCheckpoint(releaseActiveTiles(session), t('dashboard.checkpoints.beforeOrderChange'))
    change()
    closeDialog()
    toast.success(message, {
      id: ORDER_TOAST,
      action: {
        label: t('play:actions.undo'),
        onClick: () => restoreSession({
          ...sessionRef.current,
          turnSequence,
          activeTurnIndex,
          activeTeamId,
          activeParticipantId,
        }),
      },
    })
  }
  const askOrderChange = (title: string, description: string, change: () => void, message: string) => setConfirmation({
    title,
    description,
    confirmLabel: title,
    onConfirm: () => changeOrder(change, message),
  })
  const sessionRef = useRef(session)
  sessionRef.current = session

  const accountAvailable = isSupabaseConfigured()
  const selectedParticipant = participants.find(({ id }) => id === participantId)
  const status = sync.status
    ? <SyncStatusIndicator status={sync.status} lastSyncedAt={sync.lastSyncedAt} onForceSync={sync.syncNow} saveFailed={storage.saveFailed} />
    : null

  return (
    <div className="relative isolate flex h-dvh flex-col overflow-hidden bg-ground text-ink">
      <ThemeBackground theme={theme} audioEnabled />

      {sync.otherTabOpen ? (
        <p role="alert" className="relative z-10 flex shrink-0 items-center justify-center gap-2 bg-warn px-4 py-1.5 text-sm font-semibold text-black">
          <TriangleAlert size={16} className="shrink-0" />
          {t('dashboard.tabWarning')}
        </p>
      ) : null}

      <Suspense fallback={null}>
        {settingUp ? (
          <SetupScreen
            title={session.title}
            onTitleChange={(title) => updateSessionInfo({ title })}
            management={teams}
            board={session.board}
            onImport={library.importFilms}
            onRemoveFilm={library.removeFilm}
            onPaste={() => openDialog('import')}
            onEditQuestions={() => openDialog('library')}
            onStart={finishSetup}
            onExit={() => navigate('/')}
            onHelp={() => setDialog('help')}
          />
        ) : (
          <>
            <h1 className="sr-only">{session.title}</h1>
            <GameHeader
              activeParticipant={activeParticipant}
              activeTeam={activeTeam}
              nextParticipant={nextParticipant}
              teams={orderedTeams}
              participantIdentities={identities}
              onOpenOrder={() => setDialog('order')}
              onOpenScoreboard={() => setDialog('scoreboard')}
            />
            <main className="relative z-10 min-h-0 flex-1 overflow-auto p-2 md:p-4">
              <TriviaBoard
                columns={session.board}
                teams={orderedTeams}
                onSelectTile={play.openCard}
                onAddQuestions={() => openDialog('library')}
              />
            </main>
            <GameActions
              answered={answered}
              total={total}
              canUndo={play.canUndo}
              onDraw={play.drawCard}
              onMimica={() => setDialog('mimica')}
              onUndo={play.undo}
              onMenu={() => setDialog('menu')}
              onResult={() => setDialog('end')}
              status={status}
            />
          </>
        )}
      </Suspense>

      {play.selected ? (
        <QuestionDialog
          key={play.selected.tile.id}
          column={play.selected.column}
          columnIndex={session.board.findIndex(({ id }) => id === play.selected?.column.id)}
          tile={play.selected.tile}
          teams={orderedTeams}
          participants={participants}
          activeTeam={activeTeam}
          activeParticipant={activeParticipant}
          timerSeconds={timerOverrides[play.selected.tile.points] ?? getDefaultTimerForPoints(play.selected.tile.points)}
          onTimeEdit={(seconds) => {
            const points = play.selected?.tile.points
            if (points !== undefined) setTimerOverrides((current) => ({ ...current, [points]: seconds }))
          }}
          onScore={play.score}
          onClose={play.closeCard}
        />
      ) : null}

      <GameMenu
        isOpen={dialog === 'menu'}
        title={session.title}
        isDemo={isDemo}
        accountAvailable={accountAvailable}
        onClose={closeDialog}
        onOpen={openDialog}
        onExit={() => navigate('/')}
        status={status}
      />

      {dialog === 'scoreboard' ? (
        <ScoreboardDialog
          onClose={closeDialog}
          teams={orderedTeams}
          participants={participants}
          entries={entries}
          participantIdentities={identities}
          onOpenParticipant={setParticipantId}
        />
      ) : null}
      {dialog === 'order' ? (
        <TurnOrderDialog
          onClose={closeDialog}
          teams={orderedTeams}
          participants={participants}
          turnSequence={session.turnSequence}
          activeTurnIndex={currentTurnIndex(session)}
          canEdit={!finished}
          onSkip={() => askOrderChange(
            t('play:order.skip'),
            t('play:order.skipConfirm', { current: activeParticipant?.name ?? '', next: nextParticipant?.name ?? '' }),
            advanceTurn,
            t('play:order.skipped', { name: nextParticipant?.name ?? '' }),
          )}
          onReshuffle={() => askOrderChange(
            t('play:order.shuffle'),
            t('play:order.shuffleConfirm'),
            regenerateTurnSequence,
            t('dashboard.notifications.turnsRegenerated'),
          )}
          onSave={(upcoming) => changeOrder(
            () => restoreSession(applyUpcomingTurns(sessionRef.current, upcoming)),
            t('play:order.saved'),
          )}
        />
      ) : null}
      {dialog === 'pin' ? (
        <PinDialog
          onClose={closeDialog}
          onUnlock={(pin) => {
            if (!verifyPin(pin)) return false
            setLibraryUnlocked(true)
            setDialog('library')
            return true
          }}
        />
      ) : null}

      <Suspense fallback={null}>
        {dialog === 'teams' ? (
          <TeamsManagementModal
            isOpen
            onClose={() => {
              teams.discard()
              closeDialog()
            }}
            teamDrafts={teamDrafts}
            canSave={teams.canSave}
            onAddTeam={teams.addTeam}
            onRemoveTeam={teams.removeTeam}
            onUpdateTeam={teams.updateTeam}
            onMoveTeam={teams.moveTeam}
            onAddParticipant={teams.addParticipant}
            onRemoveParticipant={teams.removeParticipant}
            onUpdateParticipant={teams.updateParticipant}
            onMoveParticipant={teams.moveParticipant}
            previewTeams={teams.previewTeams}
            previewParticipants={teams.previewParticipants}
            previewTurnSequence={teams.previewTurnSequence}
            previewQuestionCount={teams.previewQuestionCount}
            onSave={saveRoster}
            onReplaceDrafts={teams.replaceTeamDrafts}
            canRandomizeRoster={canDrawTeamsBeforePlay(session)}
            connectedFeaturesEnabled={sync.enabled}
            canInviteLivePlayers={sync.enabled}
            hasUnsavedLiveRosterChanges={hasRosterChanges(orderedTeams, participants, teams.previewTeams, teams.previewParticipants)}
            sessionClientId={session.id}
            onPrepareLiveInvite={sync.prepareInvite}
            participantIdentities={identities}
          />
        ) : null}
        {dialog === 'library' ? (
          <QuestionLibraryModal
            isOpen
            onClose={closeDialog}
            board={session.board}
            onUpdateColumnTitle={updateColumnTitle}
            onAddQuestion={library.addQuestion}
            onRemoveQuestion={library.removeQuestion}
            onUpdateTileContent={updateTileContent}
            onAddFilm={library.addFilm}
            onRemoveFilm={library.removeFilm}
            onImportFilms={library.importFilms}
            onPasteText={() => setDialog('import')}
          />
        ) : null}
        {dialog === 'import' ? (
          <QuestionImportModal isOpen onClose={closeDialog} onImport={library.importFilms} />
        ) : null}
        {dialog === 'roulette' ? (
          <FilmRoulette isOpen onClose={closeDialog} teams={orderedTeams} participants={participants} />
        ) : null}
        {mimicaOpened.current ? (
          <MimicaModal
            key={session.id}
            isOpen={dialog === 'mimica'}
            onClose={closeDialog}
            teams={orderedTeams}
            participants={participants}
            mimicaScores={session.mimicaScores}
            triviaActiveParticipantId={session.activeParticipantId}
            triviaActiveTurnIndex={session.activeTurnIndex}
            participantIdentities={identities}
            onScore={play.scoreMimica}
          />
        ) : null}
        {dialog === 'sessions' ? (
          <SessionManager
            isOpen
            onClose={closeDialog}
            cloudStatus={sync.status}
            cloudLastSyncedAt={sync.lastSyncedAt}
            onReviewSessionSources={user ? sync.startup.retry : undefined}
            onLoadSession={switching.load}
            onNewSession={switching.startFresh}
          />
        ) : null}
        {dialog === 'versions' ? (
          <VersionHistoryModal
            isOpen
            onClose={closeDialog}
            snapshots={versions.snapshots}
            loading={versions.loading}
            onRestore={versions.restoreSnapshot}
            checkpoints={versions.checkpoints}
            onRestoreCheckpoint={versions.restoreCheckpoint}
            cloudAvailable={sync.enabled}
          />
        ) : null}
        {dialog === 'reset' ? <ResetGameModal isOpen onClose={closeDialog} onConfirmReset={reset} /> : null}
        {dialog === 'themes' || dialog === 'sounds' ? <AppearanceDialog initialTab={dialog} onClose={closeDialog} /> : null}
        {dialog === 'help' ? <HelpDialog onClose={closeDialog} /> : null}
        {dialog === 'account' && accountAvailable ? (
          <AccountDialog onClose={closeDialog} onOpenHistoricalCopy={switching.openCopy} />
        ) : null}
        {dialog === 'end' ? (
          <GameEndModal
            isOpen
            onClose={closeDialog}
            teams={orderedTeams}
            participants={participants}
            entries={entries}
            onShowMimica={() => setDialog('mimica')}
          />
        ) : null}
        {selectedParticipant ? (
          <ScoreDetailView
            isOpen
            onClose={() => setParticipantId(null)}
            participant={selectedParticipant}
            team={orderedTeams.find(({ id }) => id === selectedParticipant.teamId) ?? orderedTeams[0]}
            entries={entries}
          />
        ) : null}
      </Suspense>

      {!start.automatic && (sync.startup.status === 'decision' || (sync.startup.status === 'checking' && user)) ? (
        <SessionStartModal
          status={sync.startup.status}
          candidates={sync.startup.candidates}
          activeDevice={sync.startup.activeDevice}
          activeCloud={sync.startup.activeCloud}
          cloudUnavailable={sync.startup.cloudUnavailable}
          busy={switching.busy}
          onRetry={sync.startup.retry}
          onChoose={switching.choose}
          onNew={switching.startFresh}
        />
      ) : null}
      <ConflictResolutionModal isOpen={sync.conflict !== null} conflict={sync.conflict} onChoose={sync.resolveConflict} />
      {switching.copyTarget ? (
        <FinishedGameCopyModal
          isOpen
          sourceTitle={switching.copyTarget.title}
          busy={switching.busy}
          error={switching.copyError}
          onClose={switching.cancelCopy}
          onChoose={switching.chooseCopy}
        />
      ) : null}
      {confirmation ? <ConfirmActionModal isOpen onClose={() => setConfirmation(null)} {...confirmation} /> : null}
    </div>
  )
}
