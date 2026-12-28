import { expect, test } from "vite-plus/test";
import {
  advanceBattle,
  canMove,
  outcome,
  RADIUS,
  RIM,
  startBattle,
  STEP_MS,
  type Input,
} from "./battle";
import {
  BATTLE_MS,
  GHOST_DELAY_MS,
  OPEN_RIM_MS,
  TOTAL_ROUNDS,
  ULT_DELAY_MS,
  ULT_READY_MS,
} from "./constants";

import { DEFAULT_LOADOUT, type Loadout } from "./abilities";
import { counterWindow, pressTime } from "./controls";

const custom: Loadout = { basic: "hook", skill: "burst", ult: "vortex" };
const up = { x: 0, y: -1 };
const down = { x: 0, y: 1 };

test("a phone joining late and an irregular animation loop replay the referee's four-way battle", () => {
  const launch = () =>
    startBattle([up, down, { x: 0.8, y: 0.6 }, { x: -0.6, y: 0.8 }], 2, [custom]);
  const inputs: Input[] = [
    { seat: 2, at: 760, move: "basic" },
    { seat: 0, at: 760, move: "basic" },
    { seat: 1, at: 1660, move: "skill" },
    { seat: 3, at: 3200, move: null },
    { seat: 0, at: 6400, move: "ult" },
    { seat: 1, at: 6900, move: "ult" },
  ];
  const live = launch();
  for (let t = 0; t < BATTLE_MS; t += 37) advanceBattle(live, inputs, t);
  advanceBattle(live, inputs, BATTLE_MS);
  const late = advanceBattle(launch(), inputs, 5133);
  const referee = advanceBattle(launch(), inputs, BATTLE_MS);
  expect(advanceBattle(late, inputs, BATTLE_MS)).toEqual(referee);
  expect(live).toEqual(referee);
  expect(live.impacts.some((hit) => hit.kind === "hit")).toBe(true);
  expect(live.tops[3].spin).toBe(0);
});

function closeDuel() {
  const duel = startBattle([up, down], 1);
  duel.at = 1000;
  Object.assign(duel.tops[0], { y: RADIUS + 10, vy: 0 });
  Object.assign(duel.tops[1], { y: -RADIUS - 10, vy: 0 });
  return duel;
}

test("a rush into a resting rival transfers momentum and does more damage to the target", () => {
  const duel = closeDuel();
  advanceBattle(duel, [{ seat: 0, at: 1020, move: "basic" }], 1020);
  expect(duel.tops[1].vy).toBeLessThan(duel.tops[0].vy);
  expect(duel.tops[0].spin).toBe(100);
  expect(duel.tops[1].spin).toBeLessThan(duel.tops[0].spin);
  expect(outcome(duel).winners).toEqual([0]);
});

test("a timely counter reflects the incoming rush, even while recharging", () => {
  const duel = closeDuel();
  duel.tops[1].nextBasic = 1800;
  advanceBattle(
    duel,
    [
      { seat: 0, at: 1020, move: "basic" },
      { seat: 1, at: 1020, move: "skill" },
    ],
    1020,
  );
  expect(duel.tops[0].vy).toBeGreaterThan(0);
  expect(duel.tops[0].spin).toBeLessThan(100);
  expect(duel.tops[1]).toMatchObject({ spin: 100, nextBasic: 1800 });
  expect(duel.impacts.at(-1)).toMatchObject({ seat: 1, kind: "counter" });
});

test("Hook curves while Rush commits to a line, and Burst only hits nearby rivals", () => {
  const run = (kit: Loadout) => {
    const state = startBattle([up, down], 1, [kit]);
    state.at = 1000;
    advanceBattle(state, [{ seat: 0, at: 1020, move: "basic" }], 1020);
    return state.tops[0];
  };
  expect(Math.abs(run(custom).vx)).toBeGreaterThan(Math.abs(run(DEFAULT_LOADOUT).vx) + 20);
  const state = startBattle([up, down, up], 1, [custom]);
  state.at = 1000;
  Object.assign(state.tops[0], { x: 0, y: 0, vx: 0, vy: 0 });
  Object.assign(state.tops[1], { x: 350, y: 0, vx: 0, vy: 0 });
  Object.assign(state.tops[2], { x: -700, y: 0, vx: 0, vy: 0 });
  advanceBattle(state, [{ seat: 0, at: 1020, move: "skill" }], 1020);
  expect(state.tops[1].spin).toBeLessThan(100);
  expect(state.tops[1].vx).toBeGreaterThan(0);
  expect(state.tops[2].spin).toBe(100);
});

test.each([DEFAULT_LOADOUT, custom])(
  "$ult warns rivals, can be reflected and fires only once",
  (kit) => {
    const state = startBattle([up, down], 1, [kit]);
    const release = ULT_READY_MS + ULT_DELAY_MS;
    state.at = ULT_READY_MS - STEP_MS;
    Object.assign(state.tops[0], { y: 315, vy: 0 });
    Object.assign(state.tops[1], { y: -315, vy: 0 });
    const inputs: Input[] = [
      { seat: 0, at: ULT_READY_MS, move: "ult" },
      { seat: 1, at: release - 2 * STEP_MS, move: "skill" },
    ];
    const caster = state.tops[0];
    expect(canMove(caster, state.at, "ult")).toBe(false);
    advanceBattle(state, inputs, ULT_READY_MS);
    expect(state.impacts).toMatchObject([{ kind: kit.ult, at: ULT_READY_MS, seat: 0 }]);
    expect(canMove(caster, release - STEP_MS, "basic")).toBe(false);
    if (kit.ult === "vortex") expect(state.tops[1].vy).toBeGreaterThan(1);
    advanceBattle(state, inputs, release + 400);
    const reflected = state.impacts.find((hit) => hit.kind === "counter");
    expect(reflected?.seat).toBe(1);
    expect(reflected!.at).toBeGreaterThanOrEqual(release);
    expect(caster.spin).toBeLessThan(state.tops[1].spin);
    expect(canMove(caster, release + 1000, "ult")).toBe(false);
  },
);

test("a ghost pulse telegraphs before pushing without damage or ring-out credit", () => {
  const state = startBattle([up, down, up, null], 1);
  state.at = 1000;
  Object.assign(state.tops[0], { x: 360, y: 0, vx: 0, vy: 0 });
  Object.assign(state.tops[1], { x: -770, y: 0, vx: 0, vy: 0 });
  Object.assign(state.tops[2], { spin: 0, nextGhost: 1020 });
  const pulse = { seat: 2, at: 1020, move: { x: 0, y: 0 } };
  expect(canMove(state.tops[3], 1020, pulse.move)).toBe(false);
  const release = pulse.at + GHOST_DELAY_MS;
  advanceBattle(state, [pulse], release - STEP_MS);
  expect(state.impacts).toMatchObject([{ kind: "ghost", at: 1020, seat: 2 }]);
  expect(state.tops[0].vx).toBeLessThan(0);
  advanceBattle(state, [pulse], release);
  expect(state.tops[0].vx).toBeGreaterThan(0);
  expect(state.impacts.at(-1)).toMatchObject({ kind: "shove", seat: 2, at: release });
  expect(state.tops[0]).toMatchObject({ spin: 100, struckAt: -1000 });
  expect(canMove(state.tops[2], release, pulse.move)).toBe(false);
  expect(canMove(state.tops[2], state.tops[2].nextGhost, pulse.move)).toBe(true);
});

test("the final two tops in a double knockout share a point, earlier eliminations do not", () => {
  const duel = closeDuel();
  duel.tops[0].spin = duel.tops[1].spin = 4;
  duel.tops.push({ ...duel.tops[0], spin: 0 });
  duel.impacts.push({ seat: 2, kind: "out", at: 980, x: 0, y: 550 });
  advanceBattle(
    duel,
    [
      { seat: 0, at: 1020, move: "basic" },
      { seat: 1, at: 1020, move: "basic" },
    ],
    1020,
  );
  expect(outcome(duel)).toEqual({ spin: [0, 0, 0], winners: [0, 1] });
});

test("only a rival's recent hit can break the red rim, so a bank shot is still safe", () => {
  function edge(at: number, struck: boolean) {
    const duel = startBattle([up, down], 1);
    duel.at = at - STEP_MS;
    Object.assign(duel.tops[0], {
      y: RIM - RADIUS - 1,
      vy: 40,
      struckAt: struck ? at - 100 : -1000,
    });
    return advanceBattle(duel, [], at);
  }
  expect(edge(OPEN_RIM_MS - STEP_MS, true).tops[0].vy).toBeLessThan(0);
  expect(edge(OPEN_RIM_MS, false).tops[0].vy).toBeLessThan(0);
  const knockedOut = edge(OPEN_RIM_MS, true);
  expect(knockedOut.over).toBe(true);
  expect(outcome(knockedOut).winners).toEqual([1]);
});

test.each([2, 3, 4])(
  "identical center launches share the win in every %i-player starting rotation",
  (count) => {
    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      const { tops } = startBattle(
        Array.from({ length: count }, () => null),
        round,
      );
      const launches = tops.map(({ x, y }) => ({
        x: -x / Math.hypot(x, y),
        y: -y / Math.hypot(x, y),
      }));
      const simultaneous: Input[] = tops.map((_, seat) => ({ seat, at: 680, move: "basic" }));
      const replay = advanceBattle(startBattle(launches, round), simultaneous, BATTLE_MS);
      expect(replay.impacts.some((hit) => hit.kind === "hit")).toBe(true);
      expect(outcome(replay).winners).toEqual(tops.map((_, seat) => seat));
    }
  },
);

test("two forfeits award nothing", () => {
  expect(outcome(startBattle([null, null], 1)).winners).toEqual([]);
});

test("an early press can bridge a short lockout but cannot spend a late or used ult", () => {
  const {
    tops: [top],
  } = closeDuel();
  top.guardUntil = 2200;
  expect(pressTime(top, "basic", 1800)).toBeNull();
  expect(pressTime(top, "basic", 2100)).toBe(2200);
  expect(pressTime(top, "basic", 2400)).toBe(2400);
  expect(pressTime(top, "ult", ULT_READY_MS - 90)).toBe(ULT_READY_MS);
  expect(pressTime(top, "ult", BATTLE_MS - ULT_DELAY_MS + 1)).toBeNull();
  top.ultAt = ULT_READY_MS;
  expect(pressTime(top, "ult", ULT_READY_MS + 2000)).toBeNull();
  expect(pressTime(top, "skill", ULT_READY_MS + ULT_DELAY_MS)).toBeNull();
  top.spin = 0;
  expect(pressTime(top, "basic", ULT_READY_MS + 2000)).toBeNull();
});

test("the counter cue comes late enough to reflect a real Vortex and vanishes on interruption", () => {
  const state = startBattle([up, down], 1, [custom]);
  state.at = ULT_READY_MS - STEP_MS;
  Object.assign(state.tops[0], { y: 315, vy: 0 });
  Object.assign(state.tops[1], { y: -315, vy: 0 });
  const ult: Input = { seat: 0, at: ULT_READY_MS, move: "ult" };
  advanceBattle(state, [ult], ULT_READY_MS);
  expect(counterWindow(state, 1, state.at)).toBe(false);
  advanceBattle(state, [ult], ULT_READY_MS + 340);
  expect(counterWindow(state, 0, state.at)).toBe(false);
  expect(counterWindow(state, 1, state.at)).toBe(true);
  state.tops[0].spin = 0;
  expect(counterWindow(state, 1, state.at)).toBe(false);
  state.tops[0].spin = 90;
  advanceBattle(
    state,
    [ult, { seat: 1, at: state.at + STEP_MS, move: "skill" }],
    ULT_READY_MS + ULT_DELAY_MS,
  );
  expect(state.impacts.some((hit) => hit.seat === 1 && hit.kind === "counter")).toBe(true);
  expect(counterWindow(state, 1, state.at)).toBe(false);
});
