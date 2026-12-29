import type { TriviaParticipant, TriviaTeam } from '../../trivia/types'
import type { ScoreEntry } from '../../game/domain/score-entries'

export type TeamScoreboardEntry = {
  team: TriviaTeam
  position: number
  points: number
}

export type ParticipantScoreBreakdown = {
  participant: TriviaParticipant
  points: number
  triviaPoints: number
  mimicaPoints: number
}

export function buildTeamScoreboard(teams: TriviaTeam[]): TeamScoreboardEntry[] {
  return [...teams]
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .map((team, index) => ({
      team,
      position: index + 1,
      points: team.score || 0,
    }))
}

export function buildParticipantScoreBreakdown(
  team: TriviaTeam,
  participants: TriviaParticipant[],
  entries: ScoreEntry[],
): ParticipantScoreBreakdown[] {
  const pointsOf = (participantId: string, kind: ScoreEntry['kind']) => entries
    .filter((entry) => entry.participantId === participantId && entry.kind === kind)
    .reduce((sum, entry) => sum + entry.points, 0)

  return team.members.flatMap((memberId) => {
    const participant = participants.find((item) => item.id === memberId)
    if (!participant) {
      return []
    }

    const triviaPoints = pointsOf(memberId, 'trivia')
    const mimicaPoints = pointsOf(memberId, 'mimica')

    return [
      {
        participant,
        points: triviaPoints + mimicaPoints,
        triviaPoints,
        mimicaPoints,
      },
    ]
  })
}
