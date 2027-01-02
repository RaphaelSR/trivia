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

/** O que a carta aberta vale a mais, por sorteio ou por valer o dobro; quem conduz pode tirar. */
export type CardBonus = { points: number; active: boolean; double?: boolean }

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
  | 'rules'
  | 'mimica'
  | 'remote'
  | 'audience'
  | 'bet'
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
