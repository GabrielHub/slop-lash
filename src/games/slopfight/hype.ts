import type { FightEvent } from "./sim/types";
import type { FightSide } from "./scoring";

/** Three chances at most. Leave room to watch the fight between cheers. */
export const MAX_HYPE_BEATS = 3;
export const HYPE_POINTS = 25;
export const HYPE_READY_MS = 900;
export const HYPE_WINDOW_MS = 1_000;
const HYPE_GAP_MS = 3_500;
const NETWORK_GRACE_MS = 250;

export interface HypeBeat {
  t: number;
  side: FightSide;
}

/** Keep a chance for the finish, even when a bout opens with a long combo. */
export function hypeBeats(events: readonly FightEvent[]): HypeBeat[] {
  const hits: HypeBeat[] = [];
  for (const event of events) {
    if (event.kind !== "hit" && event.kind !== "throw") continue;
    if (event.damage > 0) hits.push({ t: event.t, side: event.side });
  }
  const first = hits[0];
  const last = hits.at(-1);
  if (!first || !last) return [];
  if (last.t - first.t < HYPE_GAP_MS) return [first];

  const midpoint = (first.t + last.t) / 2;
  let middle: HypeBeat | undefined;
  for (const hit of hits) {
    if (hit.t - first.t < HYPE_GAP_MS || last.t - hit.t < HYPE_GAP_MS) continue;
    if (!middle || Math.abs(hit.t - midpoint) < Math.abs(middle.t - midpoint)) middle = hit;
  }
  return middle ? [first, middle, last] : [first, last];
}

/** Server arrival time only. An early or wrong tap spends this chance. */
export function judgeHype(beat: HypeBeat, ms: number, side: FightSide) {
  const elapsed = ms - beat.t;
  if (elapsed < -HYPE_READY_MS || elapsed >= HYPE_WINDOW_MS + NETWORK_GRACE_MS) return null;
  if (elapsed < 0) return "EARLY";
  return beat.side === side ? "HIT" : "MISS";
}
