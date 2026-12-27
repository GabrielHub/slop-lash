import { BATTLE_MS, DASH_MS, OPEN_RIM_MS } from "./constants";

export type Vector = { x: number; y: number };
export type Input = { seat: number; at: number; dash: Vector | "guard" | null };

export const STEP_MS = 20;
export const RIM = 1000;
export const RADIUS = 121;
export const BOOST_MS = 380;
export const CAN_DASH_AT = 600;
export const GUARD_MS = 520;

type Top = Vector & {
  vx: number;
  vy: number;
  spin: number;
  nextDash: number;
  struckAt: number;
  guardUntil: number;
};

export type Impact = Vector & {
  at: number;
  seat: number;
  kind: "dash" | "hit" | "counter" | "rail" | "out";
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

export function startBattle(launches: (Vector | null)[], round: number): Battle {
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
      nextDash: CAN_DASH_AT,
      struckAt: -1000,
      guardUntil: 0,
    };
  });
  return { at: 0, tops, impacts: [], over: tops.filter((top) => top.spin > 0).length < 2 };
}

export function boosted(top: Top, at: number) {
  return top.guardUntil <= at && top.nextDash - DASH_MS + BOOST_MS > at;
}

function impact(state: Battle, seat: number, kind: Impact["kind"], { x, y }: Vector) {
  state.impacts.push({ seat, kind, x, y, at: state.at });
}

function drain(state: Battle, seat: number, amount: number) {
  const top = state.tops[seat];
  top.spin = Math.max(0, top.spin - amount);
  if (!top.spin) impact(state, seat, "out", top);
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
  if (state.at % 500 === 0) drain(state, seat, 1);
  if (!top.spin) return;
  const distance = Math.sqrt(top.x ** 2 + top.y ** 2);
  if (distance <= RIM - RADIUS) return;
  // Only a rival's recent impact can throw a top out. A player can
  // still bank a dash off the rim to set up a returning hit.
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
  return { x: 0, y: 0, vx: 0, vy: 0, damage: 0, struck: false };
}

type Impulse = ReturnType<typeof impulse>;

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
  // A counter stops a rush. Only a solid incoming hit earns the reflection.
  const guardA = a.guardUntil > state.at;
  const guardB = b.guardUntil > state.at;
  if (guardA !== guardB && (guardA ? right : left) > 8) {
    const sign = guardA ? 1 : -1;
    const target = guardA ? db : da;
    const impulse = sign * (Math.min(85, closing * 1.6) + 18);
    target.vx += nx * impulse;
    target.vy += ny * impulse;
    target.damage += Math.round(6 + closing * 0.27);
    target.struck = true;
    impact(state, guardA ? i : j, "counter", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return;
  }
  // Head-on hits transfer momentum. A well-timed boost punches through
  // passive opponents, but two simultaneous boosts cancel the advantage.
  const pushA = boosted(a, state.at) && left > 0 ? 1 : 0;
  const pushB = boosted(b, state.at) && right > 0 ? 1 : 0;
  const force = Math.max(12, closing * 0.94);
  const breakthrough = (pushA - pushB) * 13;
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
  // A clean dash protects the attacking top. Clashing boosts damage both.
  if (!guardA && pushB >= pushA)
    da.damage += Math.round(3 + Math.max(0, right) * 0.22 + (pushB - pushA) * 9);
  if (!guardB && pushA >= pushB)
    db.damage += Math.round(3 + Math.max(0, left) * 0.22 + (pushA - pushB) * 9);
}

export function canMove(top: Top, at: number, move: Vector | "guard") {
  return (
    top.spin > 0 && (move === "guard" ? !top.guardUntil && at >= CAN_DASH_AT : at >= top.nextDash)
  );
}

function applyInput(state: Battle, { seat, dash }: Input) {
  const top = state.tops[seat];
  if (!top.spin) return;
  if (!dash) {
    top.spin = 0;
    return;
  }
  if (!canMove(top, state.at, dash)) return;
  if (dash === "guard") {
    top.vx *= 0.15;
    top.vy *= 0.15;
    top.guardUntil = state.at + GUARD_MS;
    top.nextDash = Math.max(top.nextDash, top.guardUntil);
    top.struckAt = -1000;
    return;
  }
  top.nextDash = state.at + DASH_MS;
  const speed = 53 / Math.sqrt(dash.x ** 2 + dash.y ** 2);
  top.vx = top.vx * 0.24 + dash.x * speed;
  top.vy = top.vy * 0.24 + dash.y * speed;
  impact(state, seat, "dash", top);
}

/** In-place for animation. New inputs restart the short replay on every screen. */
export function advanceBattle(state: Battle, events: Input[], elapsed: number) {
  let next = events.findIndex((event) => event.at > state.at);
  const changes: Impulse[] = [];
  while (!state.over && state.at + STEP_MS <= elapsed) {
    state.at += STEP_MS;
    while (next >= 0 && events[next]?.at <= state.at) applyInput(state, events[next++]);
    let alive = 0;
    for (let i = 0; i < state.tops.length; i++) move(state, i);
    for (let i = 0; i < state.tops.length; i++) {
      for (let j = i + 1; j < state.tops.length; j++) collide(state, i, j, changes);
    }
    for (let i = 0; i < state.tops.length; i++) {
      const top = state.tops[i];
      const delta = changes[i];
      if (delta) {
        top.x += delta.x;
        top.y += delta.y;
        top.vx += delta.vx;
        top.vy += delta.vy;
        if (delta.struck) top.struckAt = state.at;
        drain(state, i, delta.damage);
      }
      if (top.spin) alive++;
    }
    changes.length = 0;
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
