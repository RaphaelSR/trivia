import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { TurnOrderDialog } from "@/modules/control/components/TurnOrderDialog";
import { TurnOrderList } from "@/modules/control/components/TurnOrderList";
import type { TriviaParticipant, TriviaTeam } from "@/modules/trivia/types";

const teams: TriviaTeam[] = [
  {
    id: "team-a",
    name: "Time A",
    color: "#111",
    order: 0,
    members: ["a1"],
    score: 0,
  },
  {
    id: "team-b",
    name: "Time B",
    color: "#222",
    order: 1,
    members: ["b1", "b2"],
    score: 0,
  },
  {
    id: "team-c",
    name: "Time C",
    color: "#333",
    order: 2,
    members: ["c1", "c2", "c3"],
    score: 0,
  },
];

const participants: TriviaParticipant[] = teams.flatMap((team) =>
  team.members.map((id) => ({
    id,
    name: id.toUpperCase(),
    role: "player",
    teamId: team.id,
  })),
);

const sequence = ["a1", "b1", "c1", "a1", "b2", "c2", "a1", "b1", "c3"];

describe("TurnOrderList", () => {
  it("mostra a sequencia real a partir do turno atual e permite refazer o futuro", () => {
    const onReshuffle = jest.fn();

    render(
      <TurnOrderDialog
        onClose={jest.fn()}
        teams={teams}
        participants={participants}
        turnSequence={sequence}
        activeTurnIndex={4}
        onSkip={jest.fn()}
        onReshuffle={onReshuffle}
        onSave={jest.fn()}
      />,
    );

    expect(screen.getByText("4 jogadas feitas")).toBeInTheDocument();
    const turns = screen.getAllByRole("listitem");
    expect(turns).toHaveLength(5);
    expect(turns[0]).toHaveAttribute("aria-current", "step");
    expect(turns[0]).toHaveTextContent(/5B2Time B\s*agora/);

    fireEvent.click(screen.getByRole("button", { name: "Refazer a ordem" }));
    expect(onReshuffle).toHaveBeenCalledTimes(1);
  });

  it("distingue o rascunho da sequencia salva", () => {
    render(
      <TurnOrderList
        teams={teams}
        participants={participants}
        turnSequence={sequence}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(sequence.length);
    expect(screen.queryByText("agora")).not.toBeInTheDocument();
  });
});
