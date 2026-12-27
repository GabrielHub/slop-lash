import { expect, test } from "vite-plus/test";
import { EARLY_MS, FULL_HEAT, LATE_MS } from "./constants";
import { gradeSwing, newMatch, playShot } from "./rally";

test("contact is measured against flight, including the server's late allowance", () => {
  expect(gradeSwing(-EARLY_MS - 1)).toBe("early");
  expect(gradeSwing(-EARLY_MS)).toBe("drive");
  expect(gradeSwing(90)).toBe("perfect");
  expect(gradeSwing(LATE_MS - 1)).toBe("drive");
  expect(gradeSwing(LATE_MS)).toBe("late");
  expect(gradeSwing(-EARLY_MS, 13)).toBe("early");
  expect(gradeSwing(LATE_MS - 1, 13)).toBe("late");
  expect(gradeSwing(75, 13)).toBe("perfect");
});

test("switching lanes makes an opponent stretch and heat powers one smash", () => {
  let match = newMatch([]);
  for (let i = 0; i < 5; i++) match = playShot(match, i, 0, 0);
  expect(match.teams[match.turn].heat).toBe(FULL_HEAT);
  const line = playShot(match, 5, 0, 0);
  const angled = playShot(match, 5, 1, 0);
  expect(angled.flightMs).toBeLessThan(line.flightMs);
  expect(angled.shot).toBe("smash");
  expect(angled.teams[match.turn].heat).toBe(0);
  const second = playShot(angled, 6, 0, 0);
  const normal = playShot(second, 7, 0, 0);
  expect(normal.shot).toBe("perfect");
  expect(normal.flightMs).toBeGreaterThan(angled.flightMs);
});
