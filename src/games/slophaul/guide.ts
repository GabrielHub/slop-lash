import { cables, course, type Power, type Rig } from "./rig";

type Call = { seat: number; power: Power };

/** Estimate where a release will coast to. Pick one or two lines whose
 * combined heading best closes that gap, favouring crew already working.
 * Calls are advice only. They never steer or release a player's winch. */
export function guide(rig: Rig, round: number, online: boolean[]) {
  const { target, radius } = course(round);
  const x = target.x - rig.x - 0.18 * rig.vx;
  const y = target.y - rig.y - 0.18 * rig.vy;
  const distance = Math.hypot(x, y);
  if (distance < radius * 0.94 || rig.settled) return [];
  const directions = cables(rig.power.length);
  let best = -Infinity;
  let calls: Call[] = [];
  for (let a = 0; a < directions.length; a++) {
    if (!online[a]) continue;
    for (let b = a; b < directions.length; b++) {
      if (!online[b]) continue;
      for (const pull of [1, -1] as const) {
        for (const other of a === b ? ([0] as const) : ([1, -1] as const)) {
          const dx = directions[a].x * pull + directions[b].x * other;
          const dy = directions[a].y * pull + directions[b].y * other;
          const length = Math.hypot(dx, dy);
          if (length < 0.5) continue;
          const heading = (dx * x + dy * y) / (length * distance);
          const working =
            Number(rig.power[a] === pull) + Number(other !== 0 && rig.power[b] === other);
          const score = heading + 0.06 * working + (other ? 0.095 : 0) + 0.001 * (pull + other);
          if (score <= best) continue;
          best = score;
          calls = [{ seat: a, power: pull }];
          if (other) calls.push({ seat: b, power: other });
        }
      }
    }
  }
  return calls;
}
