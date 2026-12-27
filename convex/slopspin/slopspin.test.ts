// @vitest-environment edge-runtime

import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { api, internal } from "../_generated/api";
import { setup as createBackend } from "../test.harness";
import { BATTLE_MS, TOTAL_ROUNDS } from "../../src/games/slopspin/constants";
import { advanceBattle, outcome, startBattle } from "../../src/games/slopspin/battle";

beforeEach(() => {
  vi.stubEnv("HOST_SECRET", "secret");
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function setup() {
  const t = createBackend();
  const { roomCode, capability } = await t.action(api.rooms.create, {
    gameType: "SLOPSPIN",
    hostName: "Blue",
    hostSecret: "secret",
    timersDisabled: true,
  });
  const guest = await t.action(api.rooms.join, { roomCode, name: "Red" });
  await t.mutation(api.engine.start, { capability });
  async function view() {
    const { room, mode, players } = await t.query(api.views.room, { capability });
    if (mode.kind !== "SLOPSPIN") throw new Error("Wrong mode");
    return { room, mode, players };
  }
  const { room } = await view();
  const launch = {
    gameId: room.id,
    capability,
    generation: room.phaseGeneration,
    aim: { x: 0, y: -1 },
  };
  return { t, capability, guest, view, launch, roomCode };
}

test("private launches, rate-limited dashes and generation guards agree with the final replay", async () => {
  const { t, capability, guest, view, launch, roomCode } = await setup();
  const { steer, events } = api.slopspin.play;
  await expect(t.mutation(steer, { ...launch, aim: { x: 2, y: 0 } })).rejects.toThrow("Swipe");
  await t.mutation(steer, { ...launch, aim: "guard" });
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
  const dash = { ...launch, generation: feed.generation, aim: { x: 1, y: 0 } };
  await t.mutation(steer, dash);
  vi.setSystemTime(battle.room.phaseStartedAt + 850);
  await t.mutation(steer, launch);
  await t.mutation(steer, dash);
  await t.mutation(steer, dash);
  vi.setSystemTime(Date.now() + 400);
  await t.mutation(steer, dash);
  const counter = { ...dash, aim: "guard" as const };
  await t.mutation(steer, counter);
  vi.setSystemTime(Date.now() + 1500);
  await t.mutation(steer, counter);
  expect(await t.query(events, { ...feed, roomCode: "WRONG" })).toEqual([]);
  const inputs = await t.query(events, feed);
  expect(inputs).toEqual([
    { seat: 0, at: 860, dash: dash.aim },
    { seat: 0, at: 1260, dash: "guard" },
  ]);
  await t.mutation(internal.slopspin.play.knockout, {
    gameId: launch.gameId,
    generation: feed.generation,
    count: 0,
  });
  expect((await view()).room.phase).toBe("BATTLE");
  vi.setSystemTime(battle.room.phaseDeadline!);
  await t.mutation(steer, dash);
  expect(await t.query(events, feed)).toEqual(inputs);
  const tick = { gameId: launch.gameId, phaseGeneration: feed.generation };
  await t.mutation(internal.engine.tick, tick);
  await t.mutation(api.engine.advanceByHost, {
    capability,
    expectedPhaseGeneration: feed.generation,
  });
  const expected = outcome(advanceBattle(startBattle(battle.mode.launches, 1), inputs, BATTLE_MS));
  const result = await view();
  expect(result.room.phase).toBe("RESULT");
  expect(result.mode).toMatchObject(expected);
  expect(result.players.map((player) => player.score)).toEqual(
    result.mode.seats.map((_, i) => Number(expected.winners.includes(i))),
  );
  expect(await t.query(events, feed)).toEqual([]);
});

test("an in-flight dash arriving during a ring-out cannot undo or delay the knockout", async () => {
  const { t, guest, view, launch, roomCode } = await setup();
  const { steer, events } = api.slopspin.play;
  await t.mutation(steer, launch);
  await t.mutation(steer, { ...launch, capability: guest.capability, aim: { x: 0, y: 1 } });
  const { room } = await view();
  const feed = { gameId: room.id, generation: room.phaseGeneration, roomCode };
  vi.setSystemTime(room.phaseStartedAt + 6960);
  await t.mutation(steer, { ...launch, generation: feed.generation, aim: { x: -1, y: 0 } });
  vi.setSystemTime(room.phaseStartedAt + 7700);
  await t.mutation(steer, { ...launch, generation: feed.generation, capability: guest.capability });
  expect(await t.query(events, feed)).toHaveLength(1);
  vi.setSystemTime(room.phaseStartedAt + 8100);
  await t.mutation(internal.slopspin.play.knockout, {
    gameId: room.id,
    generation: feed.generation,
    count: 1,
  });
  const result = await view();
  expect(result.room.phase).toBe("RESULT");
  expect(result.mode.winners).toEqual([0]);
});

test("closing launch early cannot buy the host a walkover", async () => {
  const { t, capability, view, launch } = await setup();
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
  const { t, capability, view, launch, roomCode } = await setup();
  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const { room, mode } = await view();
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
  expect((await view()).players.map((p) => p.score)).toEqual([0, 0]);
  await expect(t.mutation(api.slopspin.play.steer, launch)).rejects.toThrow("expired");
});
