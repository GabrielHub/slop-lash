// @vitest-environment edge-runtime
import { afterEach, expect, test, vi } from "vite-plus/test";
import { api, internal } from "../_generated/api";
import { setup } from "../test.harness";
import { HOLD_REFRESH_MS } from "../../src/games/slophaul/constants";
import type { Power } from "../../src/games/slophaul/rig";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("two cables can land a load, but an interrupted landing and late controls cannot score", async () => {
  vi.useFakeTimers();
  vi.stubEnv("HOST_SECRET", "secret");
  const t = setup();
  const { capability, roomCode } = await t.action(api.rooms.create, {
    gameType: "SLOPHAUL",
    hostSecret: "secret",
    hostName: "Jules",
  });
  const guest = await t.action(api.rooms.join, { roomCode, name: "River" });
  await t.mutation(api.engine.start, { capability });
  const view = () => t.query(api.views.watch, { roomCode });
  const initial = await view();
  const { id: gameId, phaseGeneration: generation, phaseStartedAt } = initial.room;
  const phase = { gameId, generation };
  const move = (ms: number, capability: string, power: Power) => {
    vi.setSystemTime(phaseStartedAt + ms);
    return t.mutation(api.slophaul.play.winch, { ...phase, capability, power });
  };
  await move(0, capability, -1);
  await move(0, guest.capability, 1);
  await move(100, guest.capability, 1);
  expect((await t.query(api.slophaul.play.rig, { ...phase, roomCode }))?.at).toBe(0);
  await move(HOLD_REFRESH_MS, guest.capability, 1);
  await move(1400, capability, 0);
  // The second cable stays live past the cutoff because its hold was refreshed.
  const live = await t.query(api.slophaul.play.rig, { ...phase, roomCode });
  expect(live?.expires[1]).toBeGreaterThan(2200);
  await move(2200, guest.capability, 0);
  expect((await view()).mode).toEqual(initial.mode);
  expect(await t.query(api.slophaul.play.rig, { ...phase, roomCode: "wrong" })).toBeNull();

  // Break the original hold before its scheduled check. Brake, then try again.
  await move(2720, guest.capability, -1);
  await move(3000, guest.capability, 0);
  vi.setSystemTime(phaseStartedAt + 3220);
  await t.mutation(internal.slophaul.play.land, phase);
  expect((await view()).room.phase).toBe("HAUL");
  await move(3400, guest.capability, 1);
  await move(3700, guest.capability, 0);
  vi.setSystemTime(phaseStartedAt + 5400);
  await t.mutation(internal.slophaul.play.land, phase);
  await t.mutation(internal.slophaul.play.land, phase);
  const delivered = await view();
  expect(delivered.room.phase).toBe("RESULT");
  const score = delivered.players[0].score;
  expect(score).toBeGreaterThan(100);
  expect(delivered.players[1].score).toBe(score);
  expect(delivered.mode).toMatchObject({ deliveries: 1, points: score });
  await t.mutation(internal.engine.runAdvance, {
    gameId,
    phaseGeneration: delivered.room.phaseGeneration,
    reason: "deadline",
  });
  await move(6000, capability, 1);
  const next = await view();
  expect(next.room).toMatchObject({ round: 2, phase: "HAUL" });
  expect(
    await t.query(api.slophaul.play.rig, {
      gameId,
      generation: next.room.phaseGeneration,
      roomCode,
    }),
  ).toMatchObject({ power: [0, 0] });
});
