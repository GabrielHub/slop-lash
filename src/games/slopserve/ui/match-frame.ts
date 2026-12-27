import type { Match } from "../../../../convex/slopserve/tables";

export type MatchFrame = {
  match: Match;
  phase: string;
  step: number;
  start: number;
  winner: number | null;
  reduced: boolean;
};

export const BOUNCE = 0.75;
const IMPACT = 0.035;

// A few frames of compression at the strings, then a fast flight, a bounce
// and a short stretch of slow motion in the legal return window.
export function shotProgress(progress: number, opensAt: number) {
  const travel = Math.max(0, (progress - IMPACT) / (opensAt - IMPACT));
  if (travel < BOUNCE) return travel;
  if (progress >= 1) return 1;
  if (travel >= 1) return 0.97 + (0.03 * (progress - opensAt)) / (1 - opensAt);
  const t = (travel - BOUNCE) / (1 - BOUNCE);
  return BOUNCE + 0.22 * t * (1 + t * (1 - t));
}

export function bounceAt(flightMs: number, early: number) {
  const hold = IMPACT * flightMs;
  return hold + BOUNCE * (flightMs - hold - early);
}
