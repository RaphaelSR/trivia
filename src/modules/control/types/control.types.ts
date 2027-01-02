import type { TriviaParticipant } from '../../trivia/types'

export type ParticipantDraft = {
  id: string
  name: string
  role: TriviaParticipant['role']
  /** E-mail opcional para vinculação quando os recursos conectados estão ativos. */
  email?: string
}

export type TeamDraft = {
  id: string
  name: string
  color: string
  members: ParticipantDraft[]
}

export type PointDistribution = {
  teamId: string
  /** Ausente quando os pontos vão para o time inteiro. */
  participantId?: string
  points: number
}

/** Janela aberta no painel. Só uma por vez. */
export type DialogId =
  | 'menu'
  | 'teams'
  | 'order'
  | 'library'
  | 'import'
  | 'pin'
  | 'roulette'
  | 'scoreboard'
  | 'sessions'
  | 'versions'
  | 'reset'
  | 'themes'
  | 'sounds'
  | 'account'
  | 'help'
  | 'mimica'
  | 'remote'
  | 'end'

export type ResetGameOptions = {
  cards: boolean
  teams: boolean
  participants: boolean
  questions: boolean
  themes: boolean
  points: boolean
  films: boolean
}
