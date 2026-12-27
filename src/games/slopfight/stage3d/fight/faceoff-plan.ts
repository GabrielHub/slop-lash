// The face-off's timing and content, as plain functions (unit-tested): the
// walk to the marks under the slam, The Voice's lines in turn, the walk arc
// from the roster mark to the face-off mark, which hazard card to hang, how a
// matchup note reads, and when each card takes the spotlight (big, one at a
// time) before it clears the frame.

import { MathUtils, type Vector3, type Vector3Tuple } from "three";
import { ARENAS, type ArenaId, type Hazard } from "../../arenas";
import { formatEffect, MODIFIER_SPECS, type ModifierKey, type Side } from "../../modifiers";
import { FACE_OFF_MIN_SECONDS } from "../../constants";
import { scheduleLines, speechMs, type TimedVoiceLine, type VoiceLine } from "../../narration";
import type { Champion } from "../../sheet";
import type { FightRow } from "./feed";

export interface FaceOffPlan {
  /** Seconds from the phase start: each champion's walk to its mark [start, end). */
  walk: Record<Side, [number, number]>;
  /** Both on their marks. */
  standAt: number;
  /** The hazard card takes the spotlight (once both stand); the notes follow (spotlightTimes). */
  cardsAt: number;
  /** The Voice's face-off call; the walk-on lines follow it in turn. */
  callAt: number;
}

export const SIDE_SWAP_S = 3.4;
/** Silence between The Voice's face-off lines. */
export const FACE_OFF_LINE_GAP_MS = 500;

/**
 * The face-off opens on the slam (the stage's entry for the phase): both
 * champions walk from their roster marks to the fight's spawns together,
 * under it, a step apart, and the cards follow once they stand. The low
 * face-off holds from the first frame.
 */
export const FACE_OFF_PLAN: FaceOffPlan = {
  walk: { A: [0.2, 1.8], B: [0.3, 1.9] },
  standAt: 1.9,
  cardsAt: 2.15,
  callAt: 0.35,
};

/**
 * What The Voice reads at a face-off: both champions' walk-on lines once the
 * matchup has written them (the slam already named the pair, and a call
 * first would push the second walk-on past an early close), else the call.
 * The Final and third place keep their call first: it says what is at stake.
 */
export function faceOffLines(lines: readonly VoiceLine[], stakes: boolean): VoiceLine[] {
  const walkOns = lines.filter((line) => line.beat === "walkOn");
  return walkOns.length === 2 && !stakes ? walkOns : [...lines];
}

/**
 * The face-off's lines laid end to end from `fromMs` (the call first, then
 * each walk-on), skipping lines already placed; `endMs` is where the next
 * line may start.
 */
export function chainFaceOffLines(
  lines: readonly VoiceLine[],
  placed: ReadonlySet<string>,
  fromMs: number,
): { timed: TimedVoiceLine[]; endMs: number } {
  const timed = scheduleLines(
    lines.filter((line) => !placed.has(line.key)),
    fromMs,
    FACE_OFF_LINE_GAP_MS,
  );
  const last = timed.at(-1);
  return { timed, endMs: last ? last.at + speechMs(last.text) + FACE_OFF_LINE_GAP_MS : fromMs };
}

// ---------------------------------------------------------------------------
// The spotlight: each card big in the middle of the frame, one at a time
// ---------------------------------------------------------------------------

/** A spotlit card slams in over this long... */
export const SPOTLIGHT_IN_S = 0.24;
/** ...and exits in this long. */
export const SPOTLIGHT_OUT_S = 0.18;
/** The next card slams in this long after the last one starts to fly. */
const SPOTLIGHT_STEP_S = SPOTLIGHT_OUT_S;
/** Holds shrink to fit the face-off, never under this (or the natural hold, if shorter). */
const SPOTLIGHT_MIN_HOLD_S = 1;
/** The spotlights land by then: the face-off may close once every bet is in. */
export const SPOTLIGHT_END_S = FACE_OFF_MIN_SECONDS - 0.3;

/** How long a card holds in the spotlight once in: long enough to read `text` (the hazard, a fact of the arena, is kept short). */
export function spotlightHold(text: string, hazard = false): number {
  return MathUtils.clamp(0.75 + 0.026 * text.length, 1.2, hazard ? 1.4 : 2.4);
}

/**
 * Each card's spotlight [at, until] in seconds (at: it slams in; until: it
 * starts to leave), back to back from `startAt`, with the holds
 * shortened alike (none under a second, or its natural hold if shorter) so
 * the last one clears the frame by `endBy`. Too many cards to fit even at
 * the shortest run past it.
 */
export function spotlightTimes(holds: readonly number[], startAt: number, endBy = SPOTLIGHT_END_S): Array<[number, number]> {
  const count = holds.length;
  if (count === 0) return [];
  const fixed = SPOTLIGHT_IN_S * count + SPOTLIGHT_STEP_S * (count - 1) + SPOTLIGHT_OUT_S;
  const room = endBy - startAt - fixed;
  const held = (k: number) => holds.map((hold) => Math.max(Math.min(hold, SPOTLIGHT_MIN_HOLD_S), hold * k));
  const total = (k: number) => held(k).reduce((sum, hold) => sum + hold, 0);
  // The largest shrink (k <= 1) whose holds fit the room, by bisection (total grows with k).
  let k = 1;
  if (total(1) > room) {
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 24; step += 1) {
      const mid = (lo + hi) / 2;
      if (total(mid) > room) hi = mid;
      else lo = mid;
    }
    k = lo;
  }
  const out: Array<[number, number]> = [];
  let t = startAt;
  for (const hold of held(k)) {
    const until = t + SPOTLIGHT_IN_S + hold;
    out.push([t, until]);
    t = until + SPOTLIGHT_STEP_S;
  }
  return out;
}

export interface SpotlightPlan {
  hazard: [number, number] | null;
  notes: Array<[number, number]>;
}

/**
 * The spotlight's windows: the hazard card right after the slam, then the
 * notes. Notes already in by then share the time with the hazard; notes that
 * arrive later (`notesAt`: the matchup call finishing) follow from then, the
 * hazard's window unchanged. `notes` is null while the call runs.
 */
export function spotlightPlan(hazard: string | null, notes: readonly string[] | null, cardsAt: number, notesAt: number, endBy = SPOTLIGHT_END_S): SpotlightPlan {
  const hazardHolds = hazard === null ? [] : [spotlightHold(hazard, true)];
  const noteHolds = (notes ?? []).map((text) => spotlightHold(text));
  if (notes !== null && notesAt <= cardsAt) {
    const all = spotlightTimes([...hazardHolds, ...noteHolds], cardsAt, endBy);
    return { hazard: hazard === null ? null : all[0]!, notes: all.slice(hazardHolds.length) };
  }
  const first = spotlightTimes(hazardHolds, cardsAt, endBy)[0] ?? null;
  const startAt = Math.max(first ? first[1] + SPOTLIGHT_STEP_S : cardsAt, notesAt);
  return { hazard: first, notes: spotlightTimes(noteHolds, startAt, endBy) };
}

export interface WalkPath {
  from: Vector3Tuple;
  control: Vector3Tuple;
  to: Vector3Tuple;
  /** Seconds from the phase start: walking [start, end]. */
  window: [number, number];
  /** Facing once on the mark (toward the rival). */
  restYaw: number;
}

/** Point and velocity on the walk at `t` seconds (a quadratic arc, eased in and out). */
export function walkAt(walk: WalkPath, t: number, outP: Vector3, outV: Vector3): number {
  const [start, end] = walk.window;
  const span = Math.max(0.1, end - start);
  const u = MathUtils.clamp((t - start) / span, 0, 1);
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  const de = u > 0 && u < 1 ? (0.5 * Math.PI * Math.sin(Math.PI * u)) / span : 0;
  const [ax, , az] = walk.from;
  const [cx, , cz] = walk.control;
  const [bx, , bz] = walk.to;
  const k = 1 - e;
  outP.set(k * k * ax + 2 * k * e * cx + e * e * bx, 0, k * k * az + 2 * k * e * cz + e * e * bz);
  outV.set(2 * k * (cx - ax) + 2 * e * (bx - cx), 0, 2 * k * (cz - az) + 2 * e * (bz - cz)).multiplyScalar(de);
  return u;
}

/** The arena hazard that touches one of these fighters, else the arena's first. */
export function relevantHazard(arena: ArenaId, a: Champion, b: Champion): Hazard | null {
  const hazards = ARENAS[arena].hazards;
  const touches = (champion: Champion, hazard: Hazard) =>
    hazard.rules.some(
      (rule) =>
        ("everyone" in rule.when && rule.when.everyone) ||
        ("trait" in rule.when && champion.traits.includes(rule.when.trait)) ||
        ("bodyPlan" in rule.when && champion.bodyPlan === rule.when.bodyPlan),
    ) ||
    (hazard.dynamic !== null &&
      ARENAS[arena].dynamic.some((dynamic) => {
        if (dynamic.id !== hazard.dynamic) return false;
        const when = dynamic.appliesTo;
        return ("everyone" in when && when.everyone) || ("bodyPlan" in when && champion.bodyPlan === when.bodyPlan) || ("trait" in when && champion.traits.includes(when.trait));
      }));
  return hazards.find((hazard) => touches(a, hazard) || touches(b, hazard)) ?? hazards[0] ?? null;
}

/**
 * A note's value as its card shows it. The applied value can be scaled down
 * by the favour cap (+14.83, +0.17): percents and HP read whole, power points
 * to one decimal, and a scaled-down note never reads as zero.
 */
export function shownNoteValue(key: ModifierKey, value: number): number {
  const kind = MODIFIER_SPECS[key].kind;
  if (kind === "flag" || value === 0) return value;
  const step = kind === "additive" ? 0.1 : 1;
  const rounded = Number((Math.round(value / step) * step).toFixed(1));
  return rounded !== 0 ? rounded : Math.sign(value) * step;
}

/** A note as its card reads: "Leaf blower is useless underwater: Strike -1". */
export function noteLine(note: { reason: string; modifies: ModifierKey; value: number }): string {
  return `${note.reason}: ${formatEffect({ key: note.modifies, value: shownNoteValue(note.modifies, note.value) })}`;
}

// ---------------------------------------------------------------------------
// The size of each card and where it appears on screen
// ---------------------------------------------------------------------------

export const NOTE_W = 0.8;
export const NOTE_H = 0.4;
export const HAZARD_W = 1.2;
export const HAZARD_H = 0.4;

/** The cards' body font advance per character, in ems (measured off a rendered card, a little generous). */
const EM_ADVANCE = 0.6;

/**
 * The largest body size up to `maxSize` at which `text` fits on a Card this
 * size, by ui3d/card's layout: a title band of min(30% of the height, 0.2)
 * on top, the body wrapped at 86% of the width with 1.12 line height in the
 * space under the band. The wrap is estimated word by word.
 */
export function cardBodySize(text: string, width: number, height: number, maxSize: number): number {
  const area = height - Math.min(height * 0.3, 0.2) - 0.072;
  const maxWidth = width * 0.86;
  const words = text.split(/\s+/).filter(Boolean);
  for (let size = maxSize; size > maxSize * 0.55; size *= 0.95) {
    const space = EM_ADVANCE * size;
    let lines = 1;
    let line = 0;
    for (const word of words) {
      const advance = word.length * EM_ADVANCE * size;
      const next = line === 0 ? advance : line + space + advance;
      if (next > maxWidth && line > 0) {
        lines += 1;
        line = advance;
      } else {
        line = next;
      }
    }
    if (lines * 1.12 * size <= area) return size;
  }
  return maxSize * 0.55;
}

/** A fighter on screen: its NDC x span and its distance from the camera. */
export interface ScreenSpan {
  minX: number;
  maxX: number;
  depth: number;
}

/** Which of cardGap's choices a span is. */
export type GapKind = "between" | "beyond" | "tightBetween" | "tightBeyond" | "widened" | "side";

export interface CardGap {
  from: number;
  to: number;
  kind: GapKind;
}

/**
 * The NDC x span the card hangs in: on the far side of the nearer
 * fighter (the big one in the foreground of a low face-off shot), between
 * the two fighters when the card fits there (`needed` wide), else beyond the
 * far fighter, else whichever of those still fits the card shrunk (`minimum`
 * wide), else between them reaching over the inner part of the near fighter
 * (it is the blurred foreground; up to 45% of it), else that whole side of
 * the frame (the cards then hang in front of the far fighter).
 *
 * `keep` is the choice already on screen: it holds until clearly worse and
 * the others need clearly more room, so a slow push-in cannot flip the card
 * back and forth across a fighter at a threshold.
 */
export function cardGap(a: ScreenSpan, b: ScreenSpan, needed: number, minimum = needed * 0.7, keep: GapKind | null = null, margin = 0.04): CardGap {
  const near = a.depth <= b.depth ? a : b;
  const far = near === a ? b : a;
  const toRight = (far.minX + far.maxX) / 2 >= (near.minX + near.maxX) / 2;
  const lo = toRight ? near.maxX + margin : -1 + margin;
  const hi = toRight ? 1 - margin : near.minX - margin;
  const between = toRight ? { from: lo, to: Math.min(hi, far.minX - margin) } : { from: Math.max(lo, far.maxX + margin), to: hi };
  const beyond = toRight ? { from: Math.max(lo, far.maxX + margin), to: hi } : { from: lo, to: Math.min(hi, far.minX - margin) };
  const width = (span: { from: number; to: number }) => span.to - span.from;
  const factor = (kind: GapKind) => (keep === null ? 1 : kind === keep ? 0.88 : 1.08);
  if (width(between) >= needed * factor("between")) return { ...between, kind: "between" };
  if (width(beyond) >= needed * factor("beyond")) return { ...beyond, kind: "beyond" };
  // Shrunk: the kept side first, else the roomier.
  const tight: [GapKind, { from: number; to: number }][] = [
    ["tightBetween", between],
    ["tightBeyond", beyond],
  ];
  tight.sort(([ka, a], [kb, b]) => (ka === keep ? -1 : kb === keep ? 1 : width(b) - width(a)));
  for (const [kind, span] of tight) if (width(span) >= minimum * factor(kind)) return { ...span, kind };
  const wanted = minimum * factor("widened");
  const into = Math.max(0, Math.min((near.maxX - near.minX) * 0.45, wanted - width(between)));
  const widened = toRight
    ? { from: Math.max(-1 + margin, between.from - into), to: between.to }
    : { from: between.from, to: Math.min(1 - margin, between.to + into) };
  // Widened by exactly the shortfall, so it is compared with a little slack (float noise flipped it frame to frame).
  if (width(widened) >= wanted - 1e-6) return { ...widened, kind: "widened" };
  return hi - lo > 0.2 ? { from: lo, to: hi, kind: "side" } : { from: -0.5, to: 0.5, kind: "side" };
}

export interface NoteView {
  key: string;
  side: Side;
  line: string;
}

export function notesOf(fight: Pick<FightRow, "applied" | "notes">): NoteView[] {
  // The face-off is a preview. One hook per fighter leaves time for the bet.
  const notes = fight.applied.length ? fight.applied.filter((note) => !note.dropped) : fight.notes;
  return notes
    .filter((note, index) => notes.findIndex((other) => other.side === note.side) === index)
    .map((note) => ({ key: `${note.side}:${note.reason}`, side: note.side, line: noteLine(note) }));
}
