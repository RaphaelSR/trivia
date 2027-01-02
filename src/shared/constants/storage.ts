import type { GameMode } from '../types/game'

export const STORAGE_KEYS = {
  language: 'trivia-language',
  themeMode: 'trivia-theme-mode',
  soundSettings: 'trivia-sound-settings',
  pace: 'trivia-pace',
  remoteRoom: 'trivia-remote-room',
  /** No celular: a última partida controlada, para voltar depois que o app fecha. */
  lastRemoteRoom: 'trivia-last-remote-room',
  audienceRoom: 'trivia-audience-room',
  /** No celular da turma: quem a pessoa disse ser nesta partida. */
  audienceIdentity: 'trivia-audience-identity',
  audiencePhone: 'trivia-audience-phone',
  mimicaWords: 'trivia-mimica-words',
  onboardingSeen: 'trivia-onboarding-seen',
  customFilms: 'trivia-custom-films',
  rouletteHistory: 'trivia-roulette-history',
  activeSession: 'trivia-active-session',
  sessionHistory: 'trivia-session-history',
  onlineActiveSession: 'trivia-online-active-session',
  onlineSessionHistory: 'trivia-online-session-history',
  pinByMode: (mode: GameMode) => `trivia-pin-${mode}`,
  sessionById: (sessionId: string) => `trivia-session-${sessionId}`,
  /** Partidas finalizadas que ainda não entraram no histórico da conta. */
  pendingHistory: 'trivia-pending-history',
  /** Cópia de um registro que não pôde ser lido, guardada para recuperação. */
  unreadableRecord: (key: string) => `trivia-unreadable-${key}`,
  onlineSessionById: (sessionId: string) => `trivia-online-session-${sessionId}`,
} as const
