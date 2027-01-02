import type { help } from '@/shared/i18n/locales/pt-BR/help'

export type HelpTopic = keyof typeof help.topics
type HelpGroup = keyof typeof help.groups

export const HELP_GROUPS: ReadonlyArray<{ id: HelpGroup; topics: readonly HelpTopic[] }> = [
  { id: 'prepare', topics: ['setup', 'drawTeams', 'questions', 'ideas', 'pin', 'install'] },
  { id: 'play', topics: ['question', 'score', 'rules', 'double', 'bet', 'split', 'mimica', 'remote', 'audience', 'scoreboard', 'roulette'] },
  { id: 'order', topics: ['orderHow', 'orderEdit', 'playerLeft', 'playerJoined'] },
  { id: 'fix', topics: ['undo', 'versions', 'reset'] },
  { id: 'save', topics: ['saved', 'account', 'invite'] },
  { id: 'look', topics: ['theme', 'sounds', 'pace', 'tv'] },
]

/** Gravados por scripts/record-help-videos.mjs em public/help. */
export const HELP_VIDEOS = [
  'setup', 'drawTeams', 'questions', 'question', 'split', 'mimica', 'bet', 'orderEdit', 'playerLeft', 'playerJoined', 'undo', 'theme',
] as const satisfies readonly HelpTopic[]

export const hasHelpVideo = (topic: HelpTopic): boolean => (HELP_VIDEOS as readonly string[]).includes(topic)
