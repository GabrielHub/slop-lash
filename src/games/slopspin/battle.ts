import { DEFAULT_LOADOUT, type Loadout, type Slot } from "./abilities";
import {
  BASIC_MS,
  BATTLE_MS,
  BURST_RADIUS,
  GHOST_DELAY_MS,
  GHOST_MS,
  GHOST_RADIUS,
  OPEN_RIM_MS,
  SKILL_MS,
  ULT_DELAY_MS,
  ULT_READY_MS,
  VORTEX_RADIUS,
} from "./constants";

export type Vector = { x: number; y: number };
export type Move = Slot | Vector;
export type Input = { seat: number; at: number; move: Move | null };

export const STEP_MS = 20;
export const RIM = 1000;
export const RADIUS = 121;
const READY_MS = 600;
export const COMET_MS = 480;
const HOOK_MS = 580;
const RUSH_MS = 460;
export const GUARD_MS = 660;

type Top = Vector & {
  vx: number;
  vy: number;
  spin: number;
  loadout: Loadout;
  nextBasic: number;
  nextSkill: number;
  ultAt: number;
  nextGhost: number;
  ghost: Vector | null;
  boostUntil: number;
  struckAt: number;
  guardUntil: number;
};

export type Impact = Vector & {
  at: number;
  seat: number;
  kind: Loadout[Slot] | "ghost" | "shove" | "hit" | "rail" | "out";
};

export type Battle = {
  at: number;
  tops: Top[];
  impacts: Impact[];
  over: boolean;
};

// Exact opposite starts in duels. No trig or variable frame steps in the
// simulation: all clients replay the same clocked moves as the referee.
const STARTS = [
  [
    [0, 678],
    [0, -678],
  ],
  [
    [0, 678],
    [-339 * Math.sqrt(3), -339],
    [339 * Math.sqrt(3), -339],
  ],
  [
    [-480, 480],
    [480, -480],
    [-480, -480],
    [480, 480],
  ],
];

export function startBattle(
  launches: (Vector | null)[],
  round: number,
  loadouts?: Loadout[],
): Battle {
  const starts = STARTS[launches.length - 2];
  const tops = launches.map((launch, index) => {
    const [x, y] = starts[(index + round - 1) % starts.length];
    const length = launch ? Math.sqrt(launch.x ** 2 + launch.y ** 2) : 0;
    const power = Math.min(1, length);
    const speed = (31 + power * 14) / (length || 1);
    return {
      x,
      y,
      vx: (launch?.x ?? 0) * speed,
      vy: (launch?.y ?? 0) * speed,
      spin: launch ? Math.round(78 + 22 * power) : 0,
      loadout: loadouts?.[index] ?? DEFAULT_LOADOUT,
      nextBasic: READY_MS,
      nextSkill: READY_MS,
      ultAt: 0,
      nextGhost: BATTLE_MS + 1,
      ghost: null,
      boostUntil: 0,
      struckAt: -1000,
      guardUntil: 0,
    };
  });
  return { at: 0, tops, impacts: [], over: tops.filter((top) => top.spin > 0).length < 2 };
}

export function boosted(top: Top, at: number) {
  return top.boostUntil > at;
}

function impact(state: Battle, seat: number, kind: Impact["kind"], { x, y }: Vector) {
  state.impacts.push({ seat, kind, x, y, at: state.at });
}

function drain(state: Battle, seat: number, amount: number) {
  const top = state.tops[seat];
  top.spin = Math.max(0, top.spin - amount);
  if (!top.spin) {
    top.nextGhost = state.at + 360;
    impact(state, seat, "out", top);
  }
}

function move(state: Battle, seat: number) {
  const top = state.tops[seat];
  if (!top.spin) return;
  // The bowl pulls inward. A little tangential precession keeps tops
  // orbiting between dashes; damping bleeds off the initial impulse.
  top.vx = top.vx * 0.985 - top.x * 0.00125 - top.y * 0.00035;
  top.vy = top.vy * 0.985 - top.y * 0.00125 + top.x * 0.00035;
  top.x += top.vx;
  top.y += top.vy;
  if (state.at % 1000 === 0) drain(state, seat, 1);
  if (!top.spin) return;
  const distance = Math.sqrt(top.x ** 2 + top.y ** 2);
  if (distance <= RIM - RADIUS) return;
  // Only a rival's recent impact can throw a top out. A player can
  // still bank a rush off the rim to set up a returning hit.
  if (state.at >= OPEN_RIM_MS && state.at - top.struckAt < 500) {
    drain(state, seat, top.spin);
    return;
  }
  const nx = top.x / distance;
  const ny = top.y / distance;
  const outward = top.vx * nx + top.vy * ny;
  top.x = nx * (RIM - RADIUS);
  top.y = ny * (RIM - RADIUS);
  if (outward <= 0) return;
  top.vx -= nx * outward * 1.86;
  top.vy -= ny * outward * 1.86;
  if (outward > 9) impact(state, seat, "rail", top);
}

// Evaluate every contact against the same post-movement positions and velocities.
// A three- or four-way hit must not favor whichever seat the loop visits last.
function impulse() {
  return { x: 0, y: 0, vx: 0, vy: 0, damage: 0, struck: false, stop: false };
}

type Impulse = ReturnType<typeof impulse>;

function applyChanges(state: Battle, changes: Impulse[]) {
  for (let i = 0; i < changes.length; i++) {
    const delta = changes[i];
    if (!delta) continue;
    const top = state.tops[i];
    top.x += delta.x;
    top.y += delta.y;
    top.vx += delta.vx;
    top.vy += delta.vy;
    if (delta.struck) top.struckAt = state.at;
    if (delta.stop) top.boostUntil = 0;
    if (delta.damage) drain(state, i, delta.damage);
  }
  changes.length = 0;
}

function collide(state: Battle, i: number, j: number, changes: Impulse[]) {
  const a = state.tops[i];
  const b = state.tops[j];
  if (!a.spin || !b.spin) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= (2 * RADIUS) ** 2) return;
  const d = Math.sqrt(d2);
  const nx = d ? dx / d : 1;
  const ny = d ? dy / d : 0;
  const overlap = RADIUS - d * 0.5;
  const da = (changes[i] ??= impulse());
  const db = (changes[j] ??= impulse());
  da.x -= nx * overlap;
  da.y -= ny * overlap;
  db.x += nx * overlap;
  db.y += ny * overlap;
  const left = a.vx * nx + a.vy * ny;
  const right = -(b.vx * nx + b.vy * ny);
  const closing = left + right;
  if (closing <= 0) return;
  da.stop = db.stop = true;
  // A counter stops a rush. Only a solid incoming hit earns the reflection.
  const guardA = a.guardUntil > state.at;
  const guardB = b.guardUntil > state.at;
  if (guardA !== guardB && (guardA ? right : left) > 8) {
    const sign = guardA ? 1 : -1;
    const target = guardA ? db : da;
    const force = sign * (Math.min(138, closing * 1.6) + 16);
    target.vx += nx * force;
    target.vy += ny * force;
    target.damage += Math.round(3 + closing * 0.1);
    target.struck = true;
    impact(state, guardA ? i : j, "counter", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return;
  }
  // Head-on hits transfer momentum. A well-timed boost punches through
  // passive opponents, but two simultaneous boosts cancel the advantage.
  const pushA = left > 0 ? attackPower(a, state.at) : 0;
  const pushB = right > 0 ? attackPower(b, state.at) : 0;
  const force = Math.max(12, closing * 0.94);
  const breakthrough = (pushA - pushB) * 10;
  da.vx -= nx * (force - breakthrough);
  da.vy -= ny * (force - breakthrough);
  db.vx += nx * (force + breakthrough);
  db.vy += ny * (force + breakthrough);
  if (closing < 6) return;
  if (left > 4 && !guardB) db.struck = true;
  if (right > 4 && !guardA) da.struck = true;
  impact(state, left >= right ? i : j, "hit", {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  // A clean strike protects the attacker. Clashing boosts damage both.
  if (!guardA && pushB >= pushA)
    da.damage += Math.round(0.75 + Math.max(0, right) * 0.055 + (pushB - pushA) * 4.5);
  if (!guardB && pushA >= pushB)
    db.damage += Math.round(0.75 + Math.max(0, left) * 0.055 + (pushA - pushB) * 4.5);
}

function cometActive(top: Top, at: number) {
  const elapsed = at - top.ultAt - ULT_DELAY_MS;
  return top.ultAt > 0 && top.loadout.ult === "comet" && elapsed >= 0 && elapsed < COMET_MS;
}

function attackPower(top: Top, at: number) {
  if (!boosted(top, at)) return 0;
  return cometActive(top, at) ? 3 : 1;
}

export function canMove(top: Top, at: number, move: Move) {
  if (typeof move !== "string") {
    return (
      !top.spin &&
      at >= top.nextGhost &&
      at + GHOST_DELAY_MS <= BATTLE_MS &&
      move.x ** 2 + move.y ** 2 <= RIM ** 2
    );
  }
  if (!top.spin || at > BATTLE_MS || at < top.guardUntil) return false;
  if (top.ultAt && (at < top.ultAt + ULT_DELAY_MS || cometActive(top, at))) return false;
  if (move === "basic") return at >= top.nextBasic;
  if (move === "skill") return at >= top.nextSkill;
  return !top.ultAt && at >= ULT_READY_MS && at + ULT_DELAY_MS <= BATTLE_MS;
}

function applyInput(state: Battle, { seat, move }: Input) {
  const top = state.tops[seat];
  if (!move) {
    // A forfeit never becomes a ghost, even if the player already went out.
    top.spin = 0;
    top.nextGhost = BATTLE_MS + 1;
    top.ghost = null;
    return;
  }
  if (!canMove(top, state.at, move)) return;
  if (typeof move !== "string") {
    top.nextGhost = state.at + GHOST_MS;
    top.ghost = move;
    impact(state, seat, "ghost", move);
    return;
  }
  const action = top.loadout[move];
  if (move === "basic") {
    top.nextBasic = state.at + BASIC_MS;
    top.boostUntil = state.at + (action === "hook" ? HOOK_MS : RUSH_MS);
  } else if (move === "skill") {
    top.nextSkill = state.at + SKILL_MS;
    if (action === "counter") {
      top.vx *= 0.15;
      top.vy *= 0.15;
      top.struckAt = -1000;
      top.boostUntil = 0;
      top.guardUntil = state.at + GUARD_MS;
      return; // The counter flare marks a successful reflection.
    }
  } else {
    top.ultAt = state.at;
    top.boostUntil = 0;
    top.vx *= 0.25;
    top.vy *= 0.25;
  }
  impact(state, seat, action, top);
}

// Select from the same positions for every seat. Break equal-distance ties
// in the direction of the bowl's rotation, independent of seat number.
export function nearest(state: Battle, top: Top) {
  let best = Infinity;
  let target: Top | undefined;
  for (const rival of state.tops) {
    if (!rival.spin || rival === top) continue;
    const dx = rival.x - top.x,
      dy = rival.y - top.y;
    const distance = dx * dx + dy * dy - (top.x * dy - top.y * dx) * 1e-5;
    if (distance < best) {
      best = distance;
      target = rival;
    }
  }
  return target;
}

function steer(state: Battle, top: Top) {
  const comet = cometActive(top, state.at);
  const age = state.at - (top.nextBasic - BASIC_MS);
  const hook = !comet && top.loadout.basic === "hook";
  if (!hook && !comet && age !== 0) return;
  const target = nearest(state, top);
  if (!target) return;
  const x = target.x - top.x,
    y = target.y - top.y;
  // Hook sweeps wide before curling into the target. Rush commits to the
  // initial line. Comet tracks at full speed until its first collision.
  const bend = hook ? Math.max(0, 1.3 - age / 200) : 0;
  const dx = x - y * bend,
    dy = y + x * bend;
  const speed = (comet ? 78 : hook ? 49 : 53) / (Math.sqrt(dx * dx + dy * dy) || 1);
  top.vx = dx * speed;
  top.vy = dy * speed;
}

function pulse(
  state: Battle,
  changes: Impulse[],
  seat: number,
  origin: Vector,
  radius: number,
  force: number,
  damage: number,
) {
  for (let i = 0; i < state.tops.length; i++) {
    const target = state.tops[i];
    if (i === seat || !target.spin) continue;
    const x = target.x - origin.x,
      y = target.y - origin.y;
    const d = Math.sqrt(x * x + y * y);
    if (d > radius) continue;
    if (target.guardUntil > state.at) {
      if (damage) {
        const reflected = (changes[seat] ??= impulse());
        reflected.vx -= (x / (d || 1)) * force * 0.7;
        reflected.vy -= (y / (d || 1)) * force * 0.7;
        reflected.damage += Math.round(damage * 0.7);
        reflected.struck = true;
        reflected.stop = true;
        impact(state, i, "counter", target);
      }
      continue;
    }
    const delta = (changes[i] ??= impulse());
    const strength = (force * (1 - (d / radius) * 0.4)) / (d || 1);
    delta.vx += x * strength;
    delta.vy += y * strength;
    if (damage) {
      delta.struck = true;
      delta.stop = true;
      delta.damage += damage;
      impact(state, seat, "hit", target);
    } else if (d > 0 && !state.tops[seat].spin) {
      // A ghost gets contact feedback only when its pulse actually moves a rival.
      impact(state, seat, "shove", target);
    }
  }
}

function abilities(state: Battle, changes: Impulse[]) {
  for (let i = 0; i < state.tops.length; i++) {
    const top = state.tops[i];
    if (!top.spin) {
      if (top.ghost && state.at === top.nextGhost - GHOST_MS + GHOST_DELAY_MS) {
        pulse(state, changes, i, top.ghost, GHOST_RADIUS, 22, 0);
        top.ghost = null;
      }
      continue;
    }
    if (top.ultAt) {
      const release = top.ultAt + ULT_DELAY_MS;
      if (top.loadout.ult === "vortex") {
        if (state.at < release) pulse(state, changes, i, top, RIM * 2, -2.1, 0);
        if (state.at === release) pulse(state, changes, i, top, VORTEX_RADIUS, 56, 14);
      } else if (state.at === release) {
        top.boostUntil = state.at + COMET_MS;
      }
    }
    if (top.loadout.skill === "burst" && state.at === top.nextSkill - SKILL_MS) {
      pulse(state, changes, i, top, BURST_RADIUS, 46, 9);
    }
    if (boosted(top, state.at)) steer(state, top);
  }
  applyChanges(state, changes);
}

/** In-place for animation. New inputs restart the short replay on every screen. */
export function advanceBattle(state: Battle, events: Input[], elapsed: number) {
  let next = events.findIndex((event) => event.at > state.at);
  const changes: Impulse[] = [];
  while (!state.over && state.at + STEP_MS <= elapsed) {
    state.at += STEP_MS;
    while (next >= 0 && events[next]?.at <= state.at) applyInput(state, events[next++]);
    abilities(state, changes);
    for (let i = 0; i < state.tops.length; i++) move(state, i);
    for (let i = 0; i < state.tops.length; i++) {
      for (let j = i + 1; j < state.tops.length; j++) collide(state, i, j, changes);
    }
    applyChanges(state, changes);
    let alive = 0;
    for (const top of state.tops) if (top.spin) alive++;
    state.over = alive < 2 || state.at >= BATTLE_MS;
  }
  return state;
}

export function outcome(state: Battle) {
  const spin = state.tops.map((top) => top.spin);
  const best = Math.max(...spin);
  const winners = spin.flatMap((value, seat) => (best > 0 && value === best ? [seat] : []));
  // Shared last impact, shared point. Forfeits never entered the arena.
  if (!best) {
    for (const hit of state.impacts)
      if (hit.kind === "out" && hit.at === state.at) winners.push(hit.seat);
  }
  return { spin, winners };
}
