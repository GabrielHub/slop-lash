// @vitest-environment edge-runtime

import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { api, internal } from "../_generated/api";
import { setup as createBackend } from "../test.harness";
import {
  BATTLE_MS,
  OPEN_RIM_MS,
  TOTAL_ROUNDS,
  ULT_READY_MS,
} from "../../src/games/slopspin/constants";
import { advanceBattle, outcome, startBattle, type Move } from "../../src/games/slopspin/battle";
import { DEFAULT_LOADOUT, type Loadout } from "../../src/games/slopspin/abilities";

const custom: Loadout = { basic: "hook", skill: "burst", ult: "vortex" };

beforeEach(() => {
  vi.stubEnv("HOST_SECRET", "secret");
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function setup(third = false) {
  const t = createBackend();
  const { roomCode, capability } = await t.action(api.rooms.create, {
    gameType: "SLOPSPIN",
    hostName: "Blue",
    hostSecret: "secret",
    timersDisabled: true,
  });
  const guest = await t.action(api.rooms.join, { roomCode, name: "Red" });
  const seats = [capability, guest.capability];
  if (third) seats.push((await t.action(api.rooms.join, { roomCode, name: "Lime" })).capability);
  await t.mutation(api.engine.start, { capability });
  async function view() {
    const { room, mode, players } = await t.query(api.views.room, { capability });
    if (mode.kind !== "SLOPSPIN") throw new Error("Wrong mode");
    return { room, mode, players };
  }
  const { room } = await view();
  const build = { gameId: room.id, generation: room.phaseGeneration };
  async function equip(hostKit = DEFAULT_LOADOUT) {
    for (const seat of seats) {
      await t.mutation(api.slopspin.play.equip, {
        ...build,
        capability: seat,
        loadout: seat === capability ? hostKit : DEFAULT_LOADOUT,
      });
    }
    const { room: ready } = await view();
    expect(ready.phase).toBe("LAUNCH");
    return { gameId: room.id, capability, generation: ready.phaseGeneration, aim: { x: 0, y: -1 } };
  }
  return { t, capability, guest, seats, view, build, equip, roomCode };
}

test("only the owner sees a locked build until the deadline, then missing seats get the starter kit", async () => {
  const { t, capability, guest, view, build, roomCode } = await setup();
  const { equip } = api.slopspin.play;
  await t.mutation(equip, { ...build, capability, loadout: custom });
  await t.mutation(equip, { ...build, capability, loadout: DEFAULT_LOADOUT });
  const { room, mode } = await view();
  expect(mode.loadouts[0]).toEqual(custom);
  const hidden = { ready: [true, false], loadouts: [DEFAULT_LOADOUT, DEFAULT_LOADOUT] };
  expect((await t.query(api.views.watch, { roomCode })).mode).toMatchObject(hidden);
  expect((await t.query(api.views.room, { capability: guest.capability })).mode).toMatchObject(
    hidden,
  );
  vi.setSystemTime(room.phaseDeadline!);
  await t.mutation(equip, { ...build, capability: guest.capability, loadout: custom });
  await t.mutation(internal.engine.tick, { gameId: room.id, phaseGeneration: build.generation });
  const ready = await view();
  expect(ready.room.phase).toBe("LAUNCH");
  expect(ready.mode.loadouts).toEqual([custom, DEFAULT_LOADOUT]);
});

test("private launches, cooldowns and stale moves agree with the equipped server replay", async () => {
  const { t, capability, guest, view, equip, roomCode } = await setup();
  const launch = await equip(custom);
  const { steer, events } = api.slopspin.play;
  await expect(t.mutation(steer, { ...launch, aim: { x: 2, y: 0 } })).rejects.toThrow("Swipe");
  await t.mutation(steer, { ...launch, aim: "skill" });
  await t.mutation(steer, launch);
  await t.mutation(steer, { ...launch, aim: { x: 1, y: 0 } });
  expect((await view()).mode.launches).toEqual([launch.aim, null]);
  expect((await t.query(api.views.watch, { roomCode })).mode).toMatchObject({
    launches: [null, null],
    ready: [true, false],
  });
  await t.mutation(steer, { ...launch, capability: guest.capability, aim: { x: 0, y: 1 } });
  const battle = await view();
  expect(battle.room.phase).toBe("BATTLE");
  const feed = { gameId: launch.gameId, generation: battle.room.phaseGeneration, roomCode };
  const action = (aim: Move) => t.mutation(steer, { ...launch, generation: feed.generation, aim });
  await action("basic");
  vi.setSystemTime(battle.room.phaseStartedAt + 850);
  await t.mutation(steer, { ...launch, aim: "skill" });
  await action("basic");
  await action("skill");
  vi.setSystemTime(Date.now() + 400);
  await action("basic");
  await action("skill");
  vi.setSystemTime(Date.now() + 1500);
  await action("skill");
  await action("ult");
  vi.setSystemTime(battle.room.phaseStartedAt + ULT_READY_MS + 10);
  await action("ult");
  vi.setSystemTime(Date.now() + 300);
  await action("basic");
  vi.setSystemTime(Date.now() + 1000);
  await action("ult");
  expect(await t.query(events, { ...feed, roomCode: "WRONG" })).toEqual([]);
  const inputs = await t.query(events, feed);
  expect(inputs).toEqual([
    { seat: 0, at: 860, move: "basic" },
    { seat: 0, at: 1260, move: "skill" },
    { seat: 0, at: ULT_READY_MS + 20, move: "ult" },
  ]);
  await t.mutation(internal.slopspin.play.knockout, {
    gameId: launch.gameId,
    generation: feed.generation,
    count: 0,
  });
  expect((await view()).room.phase).toBe("BATTLE");
  vi.setSystemTime(battle.room.phaseDeadline!);
  await action("basic");
  expect(await t.query(events, feed)).toEqual(inputs);
  const tick = { gameId: launch.gameId, phaseGeneration: feed.generation };
  await t.mutation(internal.engine.tick, tick);
  await t.mutation(api.engine.advanceByHost, {
    capability,
    expectedPhaseGeneration: feed.generation,
  });
  const expected = outcome(
    advanceBattle(startBattle(battle.mode.launches, 1, battle.mode.loadouts), inputs, BATTLE_MS),
  );
  const result = await view();
  expect(result.room.phase).toBe("RESULT");
  expect(result.mode).toMatchObject(expected);
  expect(result.players.map((player) => player.score)).toEqual(
    result.mode.seats.map((_, i) => Number(expected.winners.includes(i))),
  );
  expect(await t.query(events, feed)).toEqual([]);
});

test("only a knocked-out seat can pulse, and late inputs cannot undo the final ring-out", async () => {
  const { t, seats, view, equip, roomCode } = await setup(true);
  const launch = await equip();
  const { steer, events } = api.slopspin.play;
  await t.mutation(steer, launch);
  await t.mutation(steer, { ...launch, capability: seats[1], aim: { x: 0, y: 1 } });
  await t.mutation(steer, { ...launch, capability: seats[2], aim: { x: 1, y: 0 } });
  const { room } = await view();
  const feed = { gameId: room.id, generation: room.phaseGeneration, roomCode };
  const action = (seat: number, aim: Move) =>
    t.mutation(steer, { ...launch, generation: feed.generation, capability: seats[seat], aim });
  const tap = { x: 120, y: 0 };
  const opens = room.phaseStartedAt + OPEN_RIM_MS;
  vi.setSystemTime(opens - 10);
  await action(2, tap);
  await action(0, "basic");
  vi.setSystemTime(opens + 790);
  await action(2, "skill");
  await action(2, { x: 999, y: 999 });
  await action(2, tap);
  vi.setSystemTime(opens + 1790);
  await action(2, tap);
  await action(0, "basic");
  vi.setSystemTime(opens + 2850);
  await action(1, "skill");
  expect(await t.query(events, feed)).toEqual([
    { seat: 0, at: OPEN_RIM_MS, move: "basic" },
    { seat: 2, at: OPEN_RIM_MS + 800, move: tap },
    { seat: 0, at: OPEN_RIM_MS + 1800, move: "basic" },
  ]);
  await t.mutation(internal.slopspin.play.knockout, {
    gameId: room.id,
    generation: feed.generation,
    count: 3,
  });
  const result = await view();
  expect(result.room.phase).toBe("RESULT");
  expect(result.mode.winners).toEqual([0]);
});

test("closing launch early cannot buy the host a walkover", async () => {
  const { t, capability, view, equip } = await setup();
  const launch = await equip();
  await t.mutation(api.slopspin.play.steer, launch);
  await t.mutation(api.engine.advanceByHost, {
    capability,
    expectedPhaseGeneration: launch.generation,
  });
  const result = await view();
  expect(result.room.phase).toBe("RESULT");
  expect(result.mode.winners).toEqual([]);
  expect(result.players.map((player) => player.score)).toEqual([0, 0]);
});

test("a lone launch scores immediately on timeout, then a rematch starts clean", async () => {
  const { t, capability, view, equip, roomCode } = await setup();
  const launch = await equip(custom);
  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const { room, mode } = await view();
    expect(mode.loadouts[0]).toEqual(custom);
    expect(mode.launches).toEqual([null, null]);
    await t.mutation(api.slopspin.play.steer, { ...launch, generation: room.phaseGeneration });
    vi.setSystemTime(room.phaseDeadline!);
    await t.mutation(internal.engine.tick, {
      gameId: room.id,
      phaseGeneration: room.phaseGeneration,
    });
    const result = await view();
    expect(result.room.phase).toBe("RESULT");
    expect(result.players[0].score).toBe(round);
    await t.mutation(api.engine.advanceByHost, {
      capability,
      expectedPhaseGeneration: result.room.phaseGeneration,
    });
  }
  expect((await view()).room.status).toBe("FINISHED");
  await t.mutation(api.rooms.playAgain, { capability, gameId: launch.gameId });
  await t.action(api.rooms.join, { roomCode, name: "Violet" });
  await t.mutation(api.engine.start, { capability });
  expect((await view()).mode.ready).toEqual([false, false]);
  expect((await view()).players.map((p) => p.score)).toEqual([0, 0]);
  await expect(t.mutation(api.slopspin.play.steer, launch)).rejects.toThrow("expired");
});
