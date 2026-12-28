import { expect, test } from "vite-plus/test";
import { EARLY_MS, FULL_HEAT, LATE_MS, PRESSURE_STEP } from "./constants";
import { contactWindow, gradeSwing, newMatch, playShot } from "./rally";

test("contact is measured against flight, including the server's late allowance", () => {
  expect(gradeSwing(-EARLY_MS - 1)).toBe("early");
  expect(gradeSwing(-EARLY_MS)).toBe("drive");
  expect(gradeSwing(90)).toBe("perfect");
  expect(gradeSwing(LATE_MS - 1)).toBe("drive");
  expect(gradeSwing(LATE_MS)).toBe("late");
  expect(gradeSwing(-EARLY_MS, 10)).toBe("early");
  expect(gradeSwing(LATE_MS - 1, 10)).toBe("late");
  expect(gradeSwing(75, 13)).toBe("perfect");
});

test("switching lanes makes an opponent stretch and heat powers one smash", () => {
  let match = newMatch([]);
  for (let i = 0; i < 5; i++) match = playShot(match, i, 0, 0);
  expect(match.teams[match.turn].heat).toBe(FULL_HEAT);
  const line = playShot(match, 5, 0, 0);
  const angled = playShot(match, 5, 1, 0);
  const read = playShot(match, 5, 1, 0, 1);
  const fooled = playShot(match, 5, 1, 0, 0);
  expect(read.flightMs).toBeGreaterThan(line.flightMs);
  expect(fooled.flightMs).toBe(angled.flightMs);
  expect(angled.flightMs).toBeLessThan(line.flightMs);
  expect(angled.shot).toBe("smash");
  expect(angled.teams[match.turn].heat).toBe(0);
  // At the same reaction speed in a long rally, reading the smash saves a point.
  const react = (shot: typeof match, afterCue: number) =>
    playShot(shot, PRESSURE_STEP - 1, 0, afterCue - contactWindow(PRESSURE_STEP - 1, shot).early);
  // Even without a read, reacting in 280 ms plus 100 ms in transit is playable.
  expect(react(angled, 380).miss).toBeNull();
  expect(react(angled, 480).miss).toBe("late");
  expect(react(read, 480).miss).toBeNull();
  const second = playShot(angled, 6, 0, 0);
  const normal = playShot(second, 7, 0, 0);
  expect(normal.shot).toBe("perfect");
  expect(normal.flightMs).toBeGreaterThan(angled.flightMs);
});

test("pressure requires a perfect swing unless the team read this particular ball", () => {
  let incoming = newMatch([]);
  for (let i = 0; i < PRESSURE_STEP; i++) incoming = playShot(incoming, i, 0, 0);
  const { early, late } = contactWindow(PRESSURE_STEP, incoming);
  expect(gradeSwing(-early, PRESSURE_STEP, incoming)).toBe("perfect");
  expect(gradeSwing(late - 1, PRESSURE_STEP, incoming)).toBe("perfect");
  expect(playShot(incoming, PRESSURE_STEP, 0, -early - 1).miss).toBe("early");
  expect(playShot(incoming, PRESSURE_STEP, 0, late).miss).toBe("late");
  const protectedShot = playShot(incoming, PRESSURE_STEP, 1, 0, 1);
  const saved = playShot(protectedShot, PRESSURE_STEP + 1, 0, late + 60);
  expect(saved.miss).toBeNull();
  expect(playShot(saved, PRESSURE_STEP + 2, 0, late + 60).miss).toBe("late");
});
