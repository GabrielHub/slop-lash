import { expect, test } from "vite-plus/test";
import { advanceBattle, outcome, RADIUS, RIM, startBattle, STEP_MS } from "./battle";
import { BATTLE_MS, OPEN_RIM_MS, TOTAL_ROUNDS } from "./constants";

const up = { x: 0, y: -1 };
const down = { x: 0, y: 1 };

test("a phone joining late and an irregular animation loop replay the referee's four-way battle", () => {
  const launch = () => startBattle([up, down, { x: 0.8, y: 0.6 }, { x: -0.6, y: 0.8 }], 2);
  const inputs = [
    { seat: 2, at: 760, dash: down },
    { seat: 0, at: 760, dash: up },
    { seat: 1, at: 1660, dash: { x: 1, y: 0 } },
    { seat: 3, at: 3200, dash: null },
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

test("a dash into a resting rival transfers momentum and does more damage to the target", () => {
  const duel = closeDuel();
  advanceBattle(duel, [{ seat: 0, at: 1020, dash: up }], 1020);
  expect(duel.tops[1].vy).toBeLessThan(duel.tops[0].vy);
  expect(duel.tops[0].spin).toBe(100);
  expect(duel.tops[1].spin).toBeLessThan(duel.tops[0].spin);
  expect(outcome(duel).winners).toEqual([0]);
});

test("a timely counter reflects the incoming dash, even while recharging", () => {
  const duel = closeDuel();
  duel.tops[1].nextDash = 1800;
  advanceBattle(
    duel,
    [
      { seat: 0, at: 1020, dash: up },
      { seat: 1, at: 1020, dash: "guard" },
    ],
    1020,
  );
  expect(duel.tops[0].vy).toBeGreaterThan(0);
  expect(duel.tops[0].spin).toBeLessThan(100);
  expect(duel.tops[1]).toMatchObject({ spin: 100, nextDash: 1800 });
  expect(duel.impacts.at(-1)).toMatchObject({ seat: 1, kind: "counter" });
});

test("the final two tops in a double knockout share a point, earlier eliminations do not", () => {
  const duel = closeDuel();
  duel.tops[0].spin = duel.tops[1].spin = 4;
  duel.tops.push({ ...duel.tops[0], spin: 0 });
  duel.impacts.push({ seat: 2, kind: "out", at: 980, x: 0, y: 550 });
  advanceBattle(
    duel,
    [
      { seat: 0, at: 1020, dash: up },
      { seat: 1, at: 1020, dash: down },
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
      const replay = advanceBattle(startBattle(launches, round), [], BATTLE_MS);
      expect(replay.impacts.some((hit) => hit.kind === "hit")).toBe(true);
      expect(outcome(replay).winners).toEqual(tops.map((_, seat) => seat));
    }
  },
);

test("two forfeits award nothing", () => {
  expect(outcome(startBattle([null, null], 1)).winners).toEqual([]);
});
