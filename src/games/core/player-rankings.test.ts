import { describe, expect, it } from "vite-plus/test";
import { sortPlayersByScore } from "./player-rankings";

describe("player rankings", () => {
  it("sorts by score descending with id as the tiebreaker", () => {
    const players = [
      { id: "b", score: 10 },
      { id: "a", score: 10 },
      { id: "c", score: 12 },
    ];

    expect(sortPlayersByScore(players).map((player) => player.id)).toEqual(["c", "a", "b"]);
  });
});
