import type { Slot } from "./abilities";
import { canMove, COMET_MS, GUARD_MS, type Battle } from "./battle";
import { ULT_DELAY_MS, ULT_READY_MS } from "./constants";

type Top = Battle["tops"][number];

// The lockout from a guard or an ultimate can outlast a pad's own cooldown.
export function nextReady(top: Top, slot: Slot) {
  const cast = top.ultAt
    ? top.ultAt + ULT_DELAY_MS + (top.loadout.ult === "comet" ? COMET_MS : 0)
    : 0;
  const cooldown =
    slot === "basic" ? top.nextBasic : slot === "skill" ? top.nextSkill : ULT_READY_MS;
  return Math.max(cast, top.guardUntil, cooldown);
}

// A slight lead on the beat is forgiving. A tap never queues an automatic
// follow-up through the whole cooldown, or spends an ult after the bell.
export function pressTime(top: Top, slot: Slot, now: number) {
  const due = Math.max(now, nextReady(top, slot));
  return due - now <= 220 && canMove(top, due, slot) ? due : null;
}

// A cue is a chance to defend, not a prediction of the ultimate's target.
export function counterWindow(state: Battle, seat: number, at: number) {
  const top = state.tops[seat];
  if (!top || state.over || top.loadout.skill !== "counter" || !canMove(top, at, "skill"))
    return false;
  return state.tops.some((rival, i) => {
    const left = rival.ultAt + ULT_DELAY_MS - at;
    return i !== seat && rival.spin > 0 && rival.ultAt > 0 && left > 0 && left < GUARD_MS - 80;
  });
}
