import { describe, expect, test } from "vite-plus/test";
import { STAMP_IMPACT_MS } from "@/lib/animations";
import { answerBetTimes, explanationAt, finalTimes, REVEAL, revealBetTimes } from "./beats";

function monotonic(times: number[]) {
  return times.every((time, index) => index === 0 || time > times[index - 1]!);
}

describe("QuizSlop beats", () => {
  test("the final lands its last award within 6s of the anchor", () => {
    const { bars, winner, awards } = finalTimes(7, 3);
    expect(awards.at(-1)! + STAMP_IMPACT_MS).toBeLessThanOrEqual(6000);
    expect(winner).toBeGreaterThan(bars.at(-1)!);
  });

  test("a lone winner still gets a beat", () => {
    const { bars, winner, celebrate } = finalTimes(0, 0);
    expect(bars).toHaveLength(0);
    expect(winner).toBeGreaterThan(0);
    expect(celebrate).toBeGreaterThan(winner);
  });

  test("the explanation follows the last bet stamp within 4.8s", () => {
    expect(explanationAt(0)).toBe(REVEAL.bets);
    for (const count of [1, 2, 3, 8]) {
      expect(explanationAt(count)).toBeGreaterThan(revealBetTimes(count).at(-1)!);
      expect(explanationAt(count)).toBeLessThanOrEqual(4800);
    }
  });

  test("bet beats run in order", () => {
    for (const n of [1, 2, 3, 4, 5, 8]) {
      expect(monotonic(answerBetTimes(n))).toBe(true);
      expect(monotonic(revealBetTimes(n))).toBe(true);
      expect(answerBetTimes(n)).toHaveLength(n);
      expect(revealBetTimes(n)).toHaveLength(n);
    }
  });
});
