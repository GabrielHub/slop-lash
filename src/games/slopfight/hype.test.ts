import { expect, test } from "vite-plus/test";
import { hypeBeats, judgeHype } from "./hype";
import { scoreFight } from "./scoring";
import type { FightEvent } from "./sim/types";

const toss = (t: number, side: "A" | "B"): FightEvent => ({
  kind: "throw",
  side,
  t,
  move: 0,
  damage: 8,
  knockback: 3,
  point: [0, 0, 0],
  health: 60,
});

test("a flurry lights once and a short fight leaves room between chances", () => {
  expect(hypeBeats([])).toEqual([]);
  const flurry = [toss(500, "A"), toss(700, "B"), toss(1_500, "B")];
  expect(hypeBeats(flurry)).toEqual([{ t: 500, side: "A" }]);
  expect(hypeBeats([...flurry, toss(4_200, "B")])).toEqual([
    { t: 500, side: "A" },
    { t: 4_200, side: "B" },
  ]);
});

test("Hype spans the opening, middle and last attack, excluding self-damage", () => {
  const beats = hypeBeats([
    { kind: "selfDamage", side: "B", damage: 10, health: 25, t: 500 },
    toss(1_000, "A"),
    toss(1_100, "B"),
    toss(5_000, "B"),
    toss(10_000, "B"),
    toss(23_000, "A"),
  ]);
  expect(beats).toEqual([
    { t: 1_000, side: "A" },
    { t: 10_000, side: "B" },
    { t: 23_000, side: "A" },
  ]);
  // An in-flight tap has a little slack at the end of the window.
  expect(judgeHype(beats[1]!, 11_150, "B")).toBe("HIT");
  expect(judgeHype(beats[1]!, 11_300, "B")).toBeNull();
});

test("Hype pays once per beat and stays separate from the Final's double bets", () => {
  expect(
    scoreFight({
      isFinal: true,
      winner: "A",
      method: "KO",
      owners: { A: null, B: null },
      bets: [{ playerId: "Jo", side: "A" }],
      cheers: [["Jo", "Jo"], ["Jo", "Kim"], ["Jo"]],
    }),
  ).toEqual([
    { playerId: "Jo", reason: "BET", points: 200 },
    { playerId: "Jo", reason: "HYPE", points: 75 },
    { playerId: "Kim", reason: "HYPE", points: 25 },
  ]);
});
