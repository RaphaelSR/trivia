import type { TileAward } from '../../game/application/useScoreOperations'
import type { FinalBet } from '../../game/domain/final-bet'
import type {
  QuestionRating,
  TriviaParticipant,
  TriviaQuestionTile,
  TriviaSession,
  TriviaTeam
} from "../types";

export type TriviaSessionContextValue = {
  session: TriviaSession;
  teams: TriviaTeam[];
  participants: TriviaParticipant[];
  activeTeam: TriviaTeam | null;
  nextTeam: TriviaTeam | null;
  activeParticipant: TriviaParticipant | null;
  nextParticipant: TriviaParticipant | null;
  advanceTurn: () => void;
  setActiveTeam: (teamId: string) => void;
  updateTileState: (tileId: string, state: TriviaQuestionTile["state"]) => void;
  updateTileContent: (
    tileId: string,
    updates: Partial<Pick<TriviaQuestionTile, "question" | "answer" | "points">>
  ) => void;
  updateColumnTitle: (columnId: string, film: string) => void;
  addFilmColumn: (displayName?: string) => string;
  removeFilmColumn: (columnId: string) => void;
  replaceColumnTiles: (columnId: string, defaults: Array<Partial<TriviaQuestionTile>>) => void
  /** Atualiza título, data ou bônus do sorteio no estado (o autosave persiste em seguida). */
  updateSessionInfo: (updates: Partial<Pick<TriviaSession, "title" | "scheduledAt" | "drawBonus" | "doubleCards">>) => void
  addQuestionTile: (
    columnId: string,
    defaults?: Partial<TriviaQuestionTile>
  ) => string;
  removeQuestionTile: (columnId: string, tileId: string) => void;
  updateTeamsAndParticipants: (
    teams: TriviaTeam[],
    participants: TriviaParticipant[],
    turnSequence?: string[]
  ) => void;
  /** Pontua uma carta para um ou mais times numa única jogada. */
  awardTile: (tileId: string, awards: TileAward[], actorId: string | null) => void;
  voidQuestion: (
    tileId: string,
    participantId: string,
    teamId: string
  ) => void;
  awardMimicaPoints: (
    participantId: string,
    teamId: string,
    pointsAwarded: number,
    turnNumber: number,
    roundNumber: number,
    mode: 'full-current' | 'half-current' | 'steal' | 'everyone' | 'void',
    targetTeamId?: string
  ) => void;
  /** Fecha a aposta final: pontos de todos os times em uma jogada. */
  playFinalBet: (bet: FinalBet) => void;
  /** Guarda a avaliação de alguém da turma sobre uma pergunta. */
  rateQuestion: (rating: QuestionRating) => void;
  restoreSession: (session: TriviaSession) => void;
};
