import { expect, test } from "vite-plus/test";
import { contactWindow, newMatch, playShot } from "../rally";
import { BOUNCE, bounceAt, shotProgress } from "./match-frame";

test("bounce sound follows the court mark and even the earliest legal return reaches the strings", () => {
  const start = newMatch([]);
  const serve = playShot(start, 0, 1, 0);
  serve.teams[1].heat = 4;
  const smash = playShot(serve, 12, 1, 0);
  const read = playShot(serve, 12, 1, 0, 1);
  for (const incoming of [serve, smash, read]) {
    const { flightMs } = incoming;
    const { early } = contactWindow(incoming === serve ? 1 : 13, incoming);
    const opens = 1 - early / flightMs;
    const bounce = bounceAt(flightMs, early) / flightMs;
    expect(shotProgress(bounce, opens)).toBeCloseTo(BOUNCE);
    expect(bounce).toBeLessThan(opens);
    expect(shotProgress(opens, opens)).toBeGreaterThan(0.95);
    expect(shotProgress(1, opens)).toBe(1);
  }
});
