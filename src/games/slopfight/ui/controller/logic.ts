// Pure helpers behind the phone screens: the stroke send queue, the
// upgrade's material starters and the waiting lines (champions, bets). No React, no Convex: tested in logic.test.ts.

import { HYPE_READY_MS, HYPE_WINDOW_MS, type HypeBeat } from "../../hype";
import { STROKES_PER_BATCH } from "../../constants";
import { takeStrokeBatch, type Stroke } from "../../strokes";
import type { Finish } from "../../vocab";

// ---------------------------------------------------------------------------
// Stroke queue
// ---------------------------------------------------------------------------

/**
 * What the canvas still has to tell the server, in order. Undo and clear go
 * through the queue too, so they land after the strokes drawn before them.
 */
export type QueueItem = { kind: "stroke"; stroke: Stroke } | { kind: "undo" } | { kind: "clear" };

/** One mutation's worth of work. */
export type QueueOp =
  | { kind: "add"; strokes: Stroke[] }
  | { kind: "undo" }
  | { kind: "clear" };

export const enqueueStroke = (items: readonly QueueItem[], stroke: Stroke): QueueItem[] => [
  ...items,
  { kind: "stroke", stroke },
];

/** Undo: a stroke that never left the phone is simply dropped; otherwise ask the server. */
export function enqueueUndo(items: readonly QueueItem[]): QueueItem[] {
  if (items.at(-1)?.kind === "stroke") return items.slice(0, -1);
  return [...items, { kind: "undo" }];
}

/** Clear: everything unsent is moot; the server wipes the layer. */
export function enqueueClear(): QueueItem[] {
  return [{ kind: "clear" }];
}

/**
 * The next mutation to send: an undo or a clear at once, or the leading run
 * of strokes as one batch (at most STROKES_PER_BATCH, at most one batch per
 * STROKE_COALESCE_MS). `waitMs` says when to ask again when nothing can go yet.
 */
export function takeOp(
  items: readonly QueueItem[],
  lastAddAt: number | null,
  now: number,
): { op: QueueOp | null; rest: QueueItem[]; waitMs: number } {
  const head = items[0];
  if (!head) return { op: null, rest: [], waitMs: 0 };
  if (head.kind !== "stroke") return { op: { kind: head.kind }, rest: items.slice(1), waitMs: 0 };
  const run: Stroke[] = [];
  for (const item of items) {
    if (item.kind !== "stroke" || run.length === STROKES_PER_BATCH) break;
    run.push(item.stroke);
  }
  const { batch, waitMs } = takeStrokeBatch(run, lastAddAt, now);
  if (batch.length === 0) return { op: null, rest: [...items], waitMs };
  return { op: { kind: "add", strokes: batch }, rest: items.slice(batch.length), waitMs: 0 };
}

/**
 * The seq for a new batch: increasing within a session and across reloads
 * (a wall-clock floor), so a fresh phone never reuses a seq the server already
 * holds (a reused seq is silently ignored as a retry).
 */
export function nextSeq(lastSeq: number, now: number): number {
  return Math.max(lastSeq + 1, Math.floor(now));
}

/** The layer strokes after an undo or a clear, as the server will have them. */
export function applyLocal(strokes: readonly Stroke[], item: QueueItem): Stroke[] {
  if (item.kind === "stroke") return [...strokes, item.stroke];
  if (item.kind === "undo") return strokes.slice(0, -1);
  return [];
}

// ---------------------------------------------------------------------------
// Material starters: a tap starts the upgrade's text, the player finishes it
// ---------------------------------------------------------------------------

export interface MaterialStarter {
  finish: Exclude<Finish, "vinyl">;
  label: string;
  /** Words ai/upgrade.ts reads as that finish, before the part the player names. */
  phrase: string;
}

/** The upgrade box's material chips, most fun first. */
export const MATERIAL_STARTERS: readonly MaterialStarter[] = [
  { finish: "gold", label: "Gold", phrase: "solid gold" },
  { finish: "crystal", label: "Diamond", phrase: "diamond" },
  { finish: "lava", label: "Lava", phrase: "lava" },
  { finish: "metal", label: "Chrome", phrase: "chrome" },
  { finish: "ice", label: "Ice", phrase: "ice" },
  { finish: "slime", label: "Slime", phrase: "slimy" },
  { finish: "glow", label: "Glow", phrase: "glowing" },
  { finish: "stone", label: "Stone", phrase: "stone" },
  { finish: "wood", label: "Wood", phrase: "wooden" },
];

/**
 * The text after tapping a starter, ending in a space for the player to name
 * what it makes ("solid gold " becomes "solid gold arms"). It replaces an
 * empty box or a lone starter, and follows anything the player wrote.
 */
export function withStarter(text: string, phrase: string): string {
  const written = text.trim();
  const lone = written === "" || MATERIAL_STARTERS.some((starter) => starter.phrase === written);
  return `${lone ? "" : `${written} `}${phrase} `;
}

// ---------------------------------------------------------------------------
// Waiting on the others
// ---------------------------------------------------------------------------

const count = (n: number, one: string, many: string) => (n === 1 ? `one more ${one}` : `${n} more ${many}`);

/** A finished champion's footer: how many are still coming (done means READY at `version`), then where to look. */
export function championsWaiting(fighters: readonly { status: string; version: number }[], version: number): string {
  const waiting = fighters.filter((fighter) => fighter.status !== "READY" || fighter.version < version).length;
  return waiting > 0 ? `Waiting on ${count(waiting, "champion", "champions")}` : "All forged. Eyes on the TV";
}

/** The face-off's footer: the players here who have not bet yet (the fight starts early once all have). */
export function betsWaiting(
  players: readonly { id: string; type: string; online: boolean }[],
  bets: { A: readonly string[]; B: readonly string[] },
): string {
  const backed = new Set([...bets.A, ...bets.B]);
  const waiting = players.filter((player) => player.type === "HUMAN" && player.online && !backed.has(player.id)).length;
  return waiting > 0 ? `Waiting on ${count(waiting, "bet", "bets")}` : "All bets in. Fight starts soon";
}

/** Leave time to read the last tap's outcome, including a knockout hit. */
export const HYPE_FEEDBACK_MS = 700;

/** The sim samples unchanged health too. Wake the phone only at visible changes. */
export function fightSchedule(
  health: readonly (readonly number[])[],
  beats: readonly HypeBeat[],
  endMs: number,
) {
  const times = new Set<number>();
  let previous: readonly number[] | undefined;
  for (const row of health) {
    if (!previous || row[1] !== previous[1] || row[2] !== previous[2]) times.add(row[0]);
    previous = row;
  }
  let verdictAt = endMs;
  for (const { t } of beats) {
    times.add(t - HYPE_READY_MS);
    times.add(t);
    times.add(t + HYPE_WINDOW_MS);
    const clearAt = t + HYPE_WINDOW_MS + HYPE_FEEDBACK_MS;
    times.add(clearAt);
    verdictAt = Math.max(verdictAt, clearAt);
  }
  times.add(verdictAt);
  return { times: [...times].sort((a, b) => a - b), verdictAt };
}
