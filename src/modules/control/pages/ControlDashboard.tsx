import { Smartphone, TriangleAlert, Users } from 'lucide-react'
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
import { useWakeLock } from '@/hooks/useWakeLock'
import { usePinManagement } from '@/hooks/usePinManagement'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useLiveParticipantIdentities } from '@/modules/auth/hooks/useLiveParticipantIdentities'
import { countAnsweredTiles, countTotalTiles, isGameFinished, releaseActiveTiles } from '@/modules/game/domain/board.utils'
import { isHistoryPending } from '@/modules/auth/services/pending-history.service'
import { isSpokenBet } from '@/modules/game/domain/final-bet'
import { getDoubleCards } from '@/modules/game/domain/double-cards'
import { getDrawBonus } from '@/modules/game/domain/draw-bonus'
import { gradeHost } from '@/modules/game/domain/question-ratings'
import { buildScoreEntries } from '@/modules/game/domain/score-entries'
import { needsTeams } from '@/modules/game/domain/session-start'
import { canDrawTeamsBeforePlay } from '@/modules/game/domain/team-draw'
import { getDefaultTimerForPoints } from '@/modules/game/domain/timer'
import { saveCheckpoint } from '@/modules/game/infrastructure/session-checkpoint.service'
import { useTriviaSession } from '@/modules/trivia/hooks/useTriviaSession'
import { AudienceDialog } from '@/modules/audience/components/AudienceDialog'
import { useAudienceHost } from '@/modules/audience/hooks/useAudienceHost'
import { buildAudienceState } from '@/modules/audience/domain/audience-state'
import { RemoteDialog } from '@/modules/remote/components/RemoteDialog'
import { useRemoteHosting } from '@/modules/remote/hooks/useRemoteHosting'
import { isRemoteAvailable } from '@/modules/remote/infrastructure/remote-link'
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
const RulesDialog = lazy(() => import('../components/RulesDialog').then((m) => ({ default: m.RulesDialog })))
const ScoreDetailView = lazy(() => import('@/components/ui/ScoreDetailView').then((m) => ({ default: m.ScoreDetailView })))
const SessionManager = lazy(() => import('@/components/ui/SessionManager').then((m) => ({ default: m.SessionManager })))
const FinalBetDialog = lazy(() => import('../components/FinalBetDialog').then((m) => ({ default: m.FinalBetDialog })))
const SetupScreen = lazy(() => import('../components/SetupScreen').then((m) => ({ default: m.SetupScreen })))
const TeamsManagementModal = lazy(() => import('../components/TeamsManagementModal').then((m) => ({ default: m.TeamsManagementModal })))
const VersionHistoryModal = lazy(() => import('@/components/ui/VersionHistoryModal').then((m) => ({ default: m.VersionHistoryModal })))

export function ControlDashboard() {
  const { t } = useTranslation(['control', 'play', 'game', 'common', 'remote', 'audience'])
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
    rateQuestion,
    restoreSession,
  } = useTriviaSession()

  const [dialog, setDialog] = useState<DialogId | null>(null)
  const [participantId, setParticipantId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Parameters<AskConfirmation>[0] | null>(null)
  const [timerOverrides, setTimerOverrides] = useState<Record<number, number>>({})
  const [libraryFilmId, setLibraryFilmId] = useState<string | null>(null)
  const [libraryUnlocked, setLibraryUnlocked] = useState(false)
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
    onSwitched: () => {
      play.closeCard()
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
  // Apagar o último jogador também precisa ficar guardado.
  const filledSession = useRef('')
  useEffect(() => {
    if (!settingUp) return
    if (hasDraftPlayers) filledSession.current = session.id
    if (filledSession.current === session.id) saveDraftsRef.current({ silent: true })
  }, [hasDraftPlayers, session.id, settingUp, teamDrafts])

  const drawBonus = getDrawBonus(session)
  const doubleCards = getDoubleCards(session)
  const changeDoubleCards = (count: number) => updateSessionInfo({ doubleCards: count })
  const changeDrawBonus = (points: number) => updateSessionInfo({ drawBonus: points })
  const answered = countAnsweredTiles(session.board)
  const total = countTotalTiles(session.board)
  const finished = isGameFinished(session.board)
  const entries = useMemo(() => buildScoreEntries(session), [session])

  // O aviso da última jogada cobriria os botões da janela; Desfazer segue na barra.
  const { cancelDraw } = play
  const windowOpen = dialog !== null || confirmation !== null
  useEffect(() => {
    if (!windowOpen) return
    dismissLastMove()
    cancelDraw()
  }, [cancelDraw, windowOpen])

  useWakeLock(!settingUp)

  /** O placar final é de quem conduz: pode haver mímica antes dele. */
  const askFinalScore = () => {
    setDialog(null)
    setConfirmation({
      title: t('play:final.title'),
      description: finished || total === 0
        ? t('play:final.ready')
        : t('play:final.early', { count: total - answered }),
      confirmLabel: t('play:final.confirm'),
      cancelLabel: t('play:final.wait'),
      onConfirm: () => setDialog('end'),
    })
  }

  const questionsLocked = hasCustomPin() && !libraryUnlocked
  const openDialog = (next: DialogId, filmId: string | null = null) => {
    if (next === 'end') {
      askFinalScore()
      return
    }
    const protectedDialog = next === 'library' || next === 'import'
    setLibraryFilmId(filmId)
    setDialog(protectedDialog && questionsLocked ? 'pin' : next)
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

  const choosingStart = !start.automatic
    && (sync.startup.status === 'decision' || (sync.startup.status === 'checking' && Boolean(user)))
  // Enquanto se descobre qual partida abrir, jogar nela seria perder a jogada.
  const opening = !isDemo && sync.startup.status === 'checking'
  const game = isDemo || sync.startup.status === 'resolved' ? `${gameMode}:${session.id}` : null
  const audience = useAudienceHost({
    game,
    state: buildAudienceState({ theme, session, teams: orderedTeams, activeParticipant, open: play.selected }),
    onRate: rateQuestion,
  })
  const remote = useRemoteHosting({
    game,
    blocked: settingUp
      || opening
      || choosingStart
      || confirmation !== null
      || participantId !== null
      || sync.conflict !== null
      || Boolean(switching.copyTarget),
    dialog,
    setDialog,
    theme,
    session,
    teams: orderedTeams,
    participants,
    activeTeam,
    activeParticipant,
    nextParticipant,
    play,
  })

  const accountAvailable = isSupabaseConfigured()
  const selectedParticipant = participants.find(({ id }) => id === participantId)
  const status = (
    <>
      {sync.status ? (
        <SyncStatusIndicator status={sync.status} lastSyncedAt={sync.lastSyncedAt} onForceSync={sync.syncNow} saveFailed={storage.saveFailed} />
      ) : null}
      {remote.phones > 0 ? (
        <span className="flex items-center gap-1.5" data-testid="remote-connected">
          <Smartphone size={16} className="text-good" />{t('remote:host.badge')}
        </span>
      ) : null}
      {audience.phones > 0 ? (
        <span className="flex items-center gap-1.5" data-testid="audience-connected">
          <Users size={16} className="text-good" />{t('audience:host.badge', { count: audience.phones })}
        </span>
      ) : null}
    </>
  )

  return (
    <div className="safe-x relative isolate flex h-dvh flex-col overflow-hidden bg-ground text-ink">
      <ThemeBackground theme={theme} audioEnabled />

      {sync.otherTabOpen ? (
        <p role="alert" className="relative z-10 flex shrink-0 items-center justify-center gap-2 bg-warn px-4 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] text-sm font-semibold text-black">
          <TriangleAlert size={16} className="shrink-0" />
          {t('dashboard.tabWarning')}
        </p>
      ) : null}

      <div className="contents" inert={opening}>
      <Suspense fallback={null}>
        {settingUp ? (
          <SetupScreen
            key={session.id}
            initialStep={needsTeams(session) ? 'teams' : 'films'}
            title={session.title}
            onTitleChange={(title) => updateSessionInfo({ title })}
            management={teams}
            films={{
              board: session.board,
              locked: questionsLocked,
              onUnlock: () => openDialog('library'),
              onAddFilm: library.addFilm,
              onRenameFilm: updateColumnTitle,
              onRemoveFilm: library.removeFilm,
              onAddQuestion: library.addQuestion,
              onUpdateQuestion: updateTileContent,
              onRemoveQuestion: library.removeQuestion,
              onImport: library.importFilms,
              onPaste: () => openDialog('import'),
            }}
            drawBonus={drawBonus}
            onDrawBonusChange={changeDrawBonus}
            doubleCards={doubleCards}
            onDoubleCardsChange={changeDoubleCards}
            onRules={() => setDialog('rules')}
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
              beat={play.beat}
              scoresVisible={play.scoresVisible}
              onScoresVisibleChange={play.setScoresVisible}
              onOpenOrder={() => setDialog('order')}
              onOpenScoreboard={() => setDialog('scoreboard')}
            />
            <main className="relative z-10 min-h-0 flex-1 overflow-auto p-2 md:p-4">
              <TriviaBoard
                columns={session.board}
                teams={orderedTeams}
                litTileId={play.litTileId}
                onSelectTile={play.openCard}
                onAddQuestions={(filmId) => openDialog('library', filmId)}
              />
            </main>
            <GameActions
              answered={answered}
              total={total}
              drawBonus={drawBonus}
              canUndo={play.canUndo}
              onDraw={play.drawCard}
              onMimica={() => setDialog('mimica')}
              onUndo={play.undo}
              onMenu={() => setDialog('menu')}
              onResult={askFinalScore}
              status={status}
            />
          </>
        )}
      </Suspense>
      </div>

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
          bonus={play.bonus}
          onBonusChange={play.setBonusActive}
          openedFrom={play.openedFrom}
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
        remoteAvailable={isRemoteAvailable()}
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
      {dialog === 'remote' ? (
        <RemoteDialog
          room={remote.room}
          phones={remote.phones}
          onStart={remote.start}
          onStop={remote.stop}
          onClose={closeDialog}
        />
      ) : null}
      {dialog === 'audience' ? (
        <AudienceDialog room={audience.room} phones={audience.phones} onStart={audience.start} onStop={audience.stop} onClose={closeDialog} />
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
            initialFilmId={libraryFilmId}
            onUpdateColumnTitle={updateColumnTitle}
            onAddQuestion={library.addQuestion}
            onRemoveQuestion={library.removeQuestion}
            onUpdateTileContent={updateTileContent}
            onAddFilm={() => library.addFilm()}
            onRemoveFilm={library.removeFilm}
            onImportFilms={library.importFilms}
            onPasteText={() => setDialog('import')}
          />
        ) : null}
        {dialog === 'import' ? (
          <QuestionImportModal isOpen boardFilms={session.board.filter(({ id }) => !isSpokenBet(id)).map(({ film }) => film)} onClose={closeDialog} onImport={(films) => library.importFilms(films, { append: true })} />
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
        {dialog === 'rules' ? <RulesDialog drawBonus={drawBonus} onDrawBonusChange={changeDrawBonus} doubleCards={doubleCards} onDoubleCardsChange={changeDoubleCards} onClose={closeDialog} /> : null}
        {dialog === 'bet' ? (
          <FinalBetDialog
            board={session.board}
            teams={orderedTeams}
            archived={!isDemo && accountAvailable && user !== null && finished && !isHistoryPending(session.id, user.id)}
            onApply={(bet) => { closeDialog(); play.closeBet(bet) }}
            onClose={closeDialog}
          />
        ) : null}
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
            hostGrade={gradeHost(session)}
            onShowMimica={() => setDialog('mimica')}
            sessionClientId={sync.enabled ? session.id : undefined}
            onPrepareInvite={sync.prepareInvite}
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

      {choosingStart && sync.startup.status !== 'resolved' ? (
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
