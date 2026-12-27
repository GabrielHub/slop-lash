import type { Match } from "../../../../convex/slopserve/tables";

export type MatchFrame = {
  match: Match;
  phase: string;
  step: number;
  start: number;
  winner: number | null;
  reduced: boolean;
};

// Finish the bounce before the first legal reply. The timing ring continues
// to track the phone clock independently all the way to perfect contact.
export function shotProgress(progress: number, opensAt: number) {
  const travel = Math.min(1, progress / opensAt);
  const approach = Math.max(0, (travel - 0.75) * 4);
  return 0.95 * (travel + 0.25 * approach ** 2 * (1 - approach)) + 0.05 * progress;
}
