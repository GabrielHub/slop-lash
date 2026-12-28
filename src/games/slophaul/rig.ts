import { CARGO_RADIUS, HAUL_MS, HOLD_MS, SETTLE_MS } from "./constants";

export type Point = { x: number; y: number };
export type Power = -1 | 0 | 1;
export type Rig = Point & {
  at: number;
  vx: number;
  vy: number;
  height: number;
  rise: number;
  power: number[];
  expires: number[];
  bumps: number;
  lastBump: number;
  settled: number;
  delivered: boolean;
};

const STEP_MS = 20;
export const CLEARANCE = 46;
export const HOIST = 92;
export const CENTER_RATIO = 0.5;
const d = Math.SQRT1_2;
const corners = [
  { x: -d, y: -d },
  { x: d, y: -d },
  { x: d, y: d },
  { x: -d, y: d },
];
const pairs = corners.slice(0, 2);
// 120° between cables. Equal pulls balance and the two angled pulls
// together match the horizontal winch's strength.
const triangle = [
  { x: -1, y: 0 },
  { x: 0.5, y: -Math.sqrt(3) / 2 },
  { x: 0.5, y: Math.sqrt(3) / 2 },
];

export function cables(count: number) {
  return count === 2 ? pairs : count === 3 ? triangle : corners;
}

const courses = [
  {
    name: "Rubber Duck",
    start: { x: 220, y: 350 },
    target: { x: 770, y: 230 },
    radius: 96,
    thrust: 16,
    bumpers: [],
  },
  {
    name: "Wedding Cake",
    start: { x: 800, y: 398 },
    target: { x: 225, y: 170 },
    radius: 83,
    thrust: 14,
    bumpers: [{ x: 535, y: 310, r: 68 }],
  },
  {
    name: "UFO",
    start: { x: 175, y: 145 },
    target: { x: 832, y: 365 },
    radius: 76,
    thrust: 12,
    bumpers: [
      { x: 365, y: 182, r: 72 },
      { x: 633, y: 365, r: 72 },
    ],
  },
];

export function course(round: number) {
  return courses[round - 1] ?? courses[0];
}

export function startRig(count: number, round: number): Rig {
  return {
    ...course(round).start,
    at: 0,
    vx: 0,
    vy: 0,
    height: 0,
    rise: 0,
    power: Array(count).fill(0),
    expires: Array(count).fill(0),
    bumps: 0,
    lastBump: -1000,
    settled: 0,
    delivered: false,
  };
}

export function setPower(rig: Rig, seat: number, power: Power) {
  rig.power[seat] = power;
  rig.expires[seat] = power ? rig.at + HOLD_MS : 0;
}

function rebound(rig: Rig, nx: number, ny: number, depth: number) {
  rig.x += depth * nx;
  rig.y += depth * ny;
  const speed = -(rig.vx * nx + rig.vy * ny);
  if (speed <= 0) return;
  const impulse = 1.58 * speed;
  rig.vx += impulse * nx;
  rig.vy += impulse * ny;
  // One bump per impact, even when the crew keeps pushing against a wall.
  if (speed > 42 && rig.at - rig.lastBump > 400) {
    rig.lastBump = rig.at;
    rig.bumps++;
  }
}

/** Same fixed-size steps on the server and every screen. Velocity in dock units per second. */
export function advanceRig(rig: Rig, round: number, elapsed: number): Rig {
  const { target, radius, bumpers, thrust } = course(round);
  const directions = cables(rig.power.length);
  const until = Math.min(elapsed, HAUL_MS);
  while (!rig.delivered && rig.at + STEP_MS <= until) {
    let ax = 0;
    let ay = 0;
    let active = 0;
    for (let i = 0; i < rig.power.length; i++) {
      if (!rig.power[i]) continue;
      active++;
      ax += directions[i].x * rig.power[i];
      ay += directions[i].y * rig.power[i];
      if (rig.at + STEP_MS >= rig.expires[i]) setPower(rig, i, 0);
    }
    // Any two engaged winches tension the lifting sling. Spool up under
    // load, then fall under gravity when the crew lets off the controls.
    const overhead = rig.height >= CLEARANCE;
    rig.rise = active >= 2 ? rig.rise * 0.79 + (HOIST - rig.height) * 0.86 : rig.rise - 19;
    rig.height += rig.rise * (STEP_MS / 1000);
    if (rig.height <= 0) rig.height = rig.rise = 0;
    // Cap combined thrust to keep a four-person rig steerable.
    const drive = thrust / Math.max(1, Math.sqrt(ax * ax + ay * ay) / 1.55);
    // The brakes bite harder when every player releases near the pad.
    const brake = !active && (rig.x - target.x) ** 2 + (rig.y - target.y) ** 2 < (radius * 2) ** 2;
    const friction = brake ? 0.84 : ax || ay ? 0.925 : 0.9;
    rig.vx = rig.vx * friction + drive * ax;
    rig.vy = rig.vy * friction + drive * ay;
    // End sub-pixel coasting so idle screens can stop requesting frames.
    if (!rig.height && !overhead && Math.abs(rig.vx) + Math.abs(rig.vy) < 0.01 && !active) {
      rig.vx = rig.vy = 0;
      if ((rig.x - target.x) ** 2 + (rig.y - target.y) ** 2 > radius ** 2) {
        rig.at = Math.floor(until / STEP_MS) * STEP_MS;
        rig.settled = 0;
        break;
      }
    }
    rig.x += (rig.vx * STEP_MS) / 1000;
    rig.y += (rig.vy * STEP_MS) / 1000;
    rig.at += STEP_MS;
    const margin = CARGO_RADIUS + 12;
    if (rig.x < margin) rebound(rig, 1, 0, margin - rig.x);
    if (rig.x > 1000 - margin) rebound(rig, -1, 0, rig.x - 1000 + margin);
    if (rig.y < margin) rebound(rig, 0, 1, margin - rig.y);
    if (rig.y > 560 - margin) rebound(rig, 0, -1, rig.y - 560 + margin);
    for (const obstacle of bumpers) {
      if (rig.height >= CLEARANCE) continue;
      const dx = rig.x - obstacle.x,
        dy = rig.y - obstacle.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const depth = obstacle.r + CARGO_RADIUS - distance;
      if (depth <= 0) continue;
      // Dropping right on the cap kicks the load off, even from rest.
      // At dead center the bumper launches it toward the near edge.
      const nx = distance ? dx / distance : 0;
      const ny = distance ? dy / distance : 1;
      if (overhead) {
        rig.rise = 128;
        if (rig.at - rig.lastBump > 400) {
          rig.lastBump = rig.at;
          rig.bumps++;
        }
        const kick = Math.max(0, 142 - (nx * rig.vx + ny * rig.vy));
        rig.vx += nx * kick;
        rig.vy += ny * kick;
      }
      rebound(rig, nx, ny, depth);
    }
    const close = (rig.x - target.x) ** 2 + (rig.y - target.y) ** 2 <= radius ** 2;
    const slow = rig.vx ** 2 + rig.vy ** 2 <= 65 ** 2;
    rig.settled = close && slow && !active && !rig.height ? rig.settled + STEP_MS : 0;
    if (rig.settled >= SETTLE_MS) rig.delivered = true;
  }
  return rig;
}

export function onCenter(rig: Rig, round: number) {
  const { target, radius } = course(round);
  return Math.hypot(rig.x - target.x, rig.y - target.y) <= radius * CENTER_RATIO;
}

export function deliveryPoints(rig: Rig, round: number) {
  if (!rig.delivered) return 0;
  const bonus = !rig.bumps || onCenter(rig, round) ? 50 : 0;
  return 100 + Math.floor((HAUL_MS - rig.at) / 1000) * 5 + bonus;
}
