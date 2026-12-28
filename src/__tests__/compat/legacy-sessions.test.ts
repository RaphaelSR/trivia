import {
  importFilmsWithQuestions,
  planImport,
  convertImportToColumns,
} from "@/modules/control/utils/filmExportUtils";
import {
  countAnsweredTiles,
  countTotalTiles,
} from "@/modules/game/domain/board.utils";
import { restorePersistedSession } from "@/modules/game/domain/session";
import { createSessionRepository } from "@/modules/game/infrastructure/repository.factory";
import { listCheckpoints } from "@/modules/game/infrastructure/session-checkpoint.service";
import { buildNormalizedGamePayload } from "@/modules/auth/services/normalized-history.service";
import type { TriviaSession } from "@/modules/trivia/types";
import libraryExport from "../fixtures/legacy-library-export.json";
import {
  LEGACY_FIXTURES,
  seedStorage,
  type LegacyFixture,
} from "../fixtures/legacy";

function storedSession(fixture: LegacyFixture): TriviaSession {
  const prefix = fixture.mode === "online" ? "trivia-online-" : "trivia-";
  return (
    fixture.storage[`${prefix}active-session`] as { session: TriviaSession }
  ).session;
}

function open(fixture: LegacyFixture): TriviaSession {
  const record = createSessionRepository(fixture.mode).loadActiveSession();
  return restorePersistedSession(record!.session, fixture.mode);
}

/** IDs de carta duplicados e estado `active` são reparados de propósito. */
function comparableBoard(session: TriviaSession) {
  return session.board.map((column) => ({
    ...column,
    tiles: column.tiles.map((tile) => ({
      ...tile,
      id: null,
      state: tile.state === "active" ? "available" : tile.state,
    })),
  }));
}

describe.each(Object.entries(LEGACY_FIXTURES))(
  "partida antiga: %s",
  (_name, fixture) => {
    beforeEach(() => {
      localStorage.clear();
      seedStorage(fixture);
    });

    it("abre com placar, progresso e vez preservados", () => {
      const session = open(fixture);
      const { expected } = fixture;

      expect(session.title).toBe(expected.title);
      expect(
        Object.fromEntries(
          session.teams.map((team) => [team.name, team.score]),
        ),
      ).toEqual(expected.scores);
      expect(countAnsweredTiles(session.board)).toBe(expected.answered);
      expect(countTotalTiles(session.board)).toBe(expected.total);
      const active = session.participants.find(
        ({ id }) => id === session.activeParticipantId,
      );
      expect(active?.name ?? null).toBe(expected.activePlayer);
      if (expected.turnIndex !== undefined)
        expect(session.activeTurnIndex).toBe(expected.turnIndex);
      expect(session.mimicaScores ?? []).toHaveLength(expected.mimica ?? 0);
      expect(session.eventLog ?? []).toHaveLength(expected.events ?? 0);
    });

    it("não perde nenhum campo ao abrir", () => {
      const original = storedSession(fixture);
      const session = open(fixture);

      expect(comparableBoard(session)).toEqual(comparableBoard(original));
      expect(session.teams).toEqual(original.teams);
      expect(session.participants).toEqual(original.participants);
      expect(session.turnSequence).toEqual(original.turnSequence);
      expect(session.mimicaScores).toEqual(original.mimicaScores);
      expect(session.eventLog).toEqual(original.eventLog);
      expect(session.scheduledAt).toBe(original.scheduledAt);
    });

    it("fica com cartas únicas e nenhuma presa em aberto", () => {
      const tiles = open(fixture).board.flatMap((column) => column.tiles);
      expect(new Set(tiles.map(({ id }) => id)).size).toBe(tiles.length);
      expect(tiles.some(({ state }) => state === "active")).toBe(false);
    });

    it("continua igual depois de salvar e recarregar", () => {
      const repository = createSessionRepository(fixture.mode);
      const session = open(fixture);
      const saved = repository.saveSession(
        session,
        fixture.mode,
        session.title,
        repository.loadActiveSession(),
      );

      expect(saved).not.toBeNull();
      expect(open(fixture)).toEqual(session);
      expect(repository.loadSession(session.id)).toEqual(session);
      expect(repository.loadSessionHistory().map(({ id }) => id)).toEqual([
        session.id,
      ]);
    });

    it("continua gerando o histórico da conta", () => {
      const session = open(fixture);
      const payload = buildNormalizedGamePayload(session, {
        source: "live",
        nowIso: "2026-12-01T00:00:00.000Z",
      });

      expect(
        payload.teams.map(({ name, final_score }) => [name, final_score]),
      ).toEqual(Object.entries(fixture.expected.scores));
      expect(payload.questions).toHaveLength(fixture.expected.total);
      expect(payload.participants.map(({ client_id }) => client_id)).toEqual(
        session.participants.map(({ id }) => id),
      );
    });
  },
);

describe("identidade das partidas antigas", () => {
  // O ID calculado é a chave de sincronização. Mudar o cálculo faria a mesma
  // partida virar duas (aparelho e conta).
  it("mantém congelado o ID calculado para empty-session", () => {
    const ids = Object.fromEntries(
      Object.entries(LEGACY_FIXTURES).map(([name, fixture]) => {
        localStorage.clear();
        seedStorage(fixture);
        return [name, open(fixture).id];
      }),
    );
    expect(ids).toMatchInlineSnapshot(`
     {
       "boardWithoutTeams": "legacy-moorn280-07c59bfc42b27750",
       "brokenTiles": "legacy-mrckaao0-c32bb469d8bfd22d",
       "finishedMimica": "3f2b8c1e-7a4d-4a55-9d0e-2f6c1b7a9e10",
       "firstOffline": "legacy-mi0pny80-3fbcb1c291594df6",
       "v1Offline": "legacy-mnte3hc0-cde5b3af88c0dbe3",
       "v1Online": "legacy-mnte3hc0-cde5b3af88c0dbe3",
     }
    `);
  });

  it("continua lendo os pontos de retorno gravados com o ID antigo", () => {
    localStorage.clear();
    seedStorage(LEGACY_FIXTURES.brokenTiles);
    const [checkpoint] = listCheckpoints("empty-session");
    expect(countAnsweredTiles(checkpoint.session.board)).toBe(0);
    expect(restorePersistedSession(checkpoint.session, "offline").id).toBe(
      open(LEGACY_FIXTURES.brokenTiles).id,
    );
  });
});

describe("arquivo antigo da Biblioteca", () => {
  it("importa filmes novos e atualiza os que já existem", () => {
    const board = storedSession(LEGACY_FIXTURES.v1Offline).board;
    const result = importFilmsWithQuestions(libraryExport, board);
    expect(result.success).toBe(true);

    const plan = planImport(
      board,
      convertImportToColumns(result, () => "unused"),
    );
    expect(plan.updates.map(({ film, tiles }) => [film, tiles.length])).toEqual(
      [["Matrix", 2]],
    );
    expect(
      plan.additions.map(({ film, tiles }) => [film, tiles.length]),
    ).toEqual([["Central do Brasil", 1]]);
  });
});
