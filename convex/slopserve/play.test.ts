// @vitest-environment edge-runtime
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { api, internal } from "../_generated/api";
import { heartbeat, setup, view } from "../test.harness";
import { OPENING_MS } from "../../src/games/slopserve/constants";
import { receiver, type Side } from "../../src/games/slopserve/rally";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("HOST_SECRET", "secret");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function start(names: string[]) {
  const t = setup();
  const host = await t.action(api.rooms.create, {
    gameType: "SLOPSERVE",
    hostSecret: "secret",
    hostName: "Host",
  });
  const seats = [host.capability];
  for (const name of names) {
    const seat = await t.action(api.rooms.join, { roomCode: host.roomCode, name });
    seats.push(seat.capability);
  }
  await heartbeat(t, seats);
  await t.mutation(api.engine.start, { capability: host.capability });
  async function read() {
    const { mode, room, players } = await view(t, host.capability);
    if (mode.kind !== "SLOPSERVE") throw new Error("Wrong mode");
    return { match: mode.match, room, players };
  }
  async function swing(index: number, aim: Side, generation?: number) {
    const phaseGeneration = generation ?? (await read()).room.phaseGeneration;
    return t.mutation(api.slopserve.play.swing, {
      gameId: (await read()).room.id,
      capability: seats[index],
      phaseGeneration,
      aim,
    });
  }
  async function expire() {
    const { room } = await read();
    vi.setSystemTime(room.phaseDeadline! + 1);
    await t.mutation(internal.engine.tick, {
      gameId: room.id,
      phaseGeneration: room.phaseGeneration,
    });
  }
  return { t, host, seats, read, swing, expire };
}

test("only the assigned partner can hit and a stale shot cannot steal the next return", async () => {
  const { read, swing, expire } = await start(["Alex", "Bo", "Cam"]);
  const { players, room } = await read();
  await swing(0, 1);
  expect((await read()).room.phase).toBe("SERVE");
  vi.setSystemTime((await read()).room.phaseStartedAt + OPENING_MS + 100);
  await swing(0, 1);
  const first = await read();
  expect(receiver(first.match)).toBe(players[3].id);
  await expect(swing(1, 0)).rejects.toThrow("Wait for your shot");
  vi.setSystemTime(Date.now() + first.match.flightMs);
  await swing(3, 0);
  await swing(0, 1, room.phaseGeneration);
  const second = await read();
  expect(second.match.shot).toBe("perfect");
  expect(receiver(second.match)).toBe(players[0].id);
  await swing(0, 1);
  expect((await read()).match.miss).toBe("early");
  expect((await read()).players.map((p) => p.score)).toEqual([0, 1, 0, 1]);
  await expire();
  expect(receiver((await read()).match)).toBe(players[1].id);
});

test("only the off-ball partner can predict, privately and once, before a return", async () => {
  const { t, host, seats, read, swing } = await start(["Alex", "Bo", "Cam"]);
  vi.setSystemTime((await read()).room.phaseStartedAt + OPENING_MS + 100);
  await swing(0, 1);
  const { room, match } = await read();
  const predict = (seat: number, aim: Side) =>
    t.mutation(api.slopserve.play.read, {
      capability: seats[seat],
      gameId: room.id,
      phaseGeneration: room.phaseGeneration,
      aim,
    });
  await predict(0, 1);
  await predict(3, 1);
  await predict(2, 0);
  await predict(2, 1);
  expect((await view(t, seats[2])).mode).toMatchObject({ prediction: 0 });
  expect((await view(t, seats[3])).mode).toMatchObject({ prediction: null });
  expect((await t.query(api.views.watch, { roomCode: host.roomCode })).mode).toMatchObject({
    prediction: null,
  });
  vi.setSystemTime(room.phaseStartedAt + match.flightMs);
  await swing(3, 0);
  const next = await read();
  expect(next.match.read).toBe(true);
  expect((await view(t, seats[2])).mode).toMatchObject({ prediction: null });
  vi.setSystemTime(next.room.phaseStartedAt + next.match.flightMs);
  await swing(0, 0);
  expect((await read()).match.teams[0].heat).toBe(3);
});

test.each([
  { guests: ["Alex", "Bo", "Cam"], hitter: 3, bonus: true },
  { guests: ["Alex", "Bo"], hitter: 2, bonus: false },
])(
  "a locked read only counts if its defender stays on defense ($guests)",
  async ({ guests, hitter, bonus }) => {
    const { t, host, seats, read, swing } = await start(guests);
    vi.setSystemTime((await read()).room.phaseStartedAt + OPENING_MS);
    await swing(0, 1);
    const { players, room, match } = await read();
    await t.mutation(api.slopserve.play.read, {
      capability: seats[2],
      gameId: room.id,
      phaseGeneration: room.phaseGeneration,
      aim: 0,
    });
    // Losing Alex leaves Bo defending in doubles but moves Bo across the net in 2v1.
    await t.mutation(api.rooms.kick, { capability: host.capability, playerId: players[1].id });
    vi.setSystemTime(room.phaseStartedAt + match.flightMs);
    await swing(hitter, 0);
    expect((await read()).match.read).toBe(bonus);
  },
);

test("the host can replay an interrupted rally only once per point", async () => {
  const { t, host, read, expire } = await start(["Alex"]);
  const replay = async () =>
    t.mutation(api.engine.advanceByHost, {
      capability: host.capability,
      expectedPhaseGeneration: (await read()).room.phaseGeneration,
    });
  await expire();
  await replay();
  expect((await read()).room.phase).toBe("SERVE");
  await expire();
  await expect(replay()).rejects.toThrow("already replayed");
  await expire();
  await expire();
  expect((await read()).match.replayed).toBe(false);
});

test("losing the solo player in 2v1 keeps both sides playable", async () => {
  const { t, host, read, swing } = await start(["Alex", "Bo"]);
  const { players } = await read();
  vi.setSystemTime((await read()).room.phaseStartedAt + OPENING_MS + 100);
  await swing(0, 0);
  await t.mutation(api.rooms.kick, { capability: host.capability, playerId: players[1].id });
  const { match } = await read();
  expect(receiver(match)).toBe(players[2].id);
  expect(match.teams.map((team) => team.players.length)).toEqual([1, 1]);
});

test("timeouts finish a match, patching scores once, and replay starts with a fresh court", async () => {
  const { t, host, seats, read, expire } = await start(["Alex"]);
  for (let i = 0; i < 9; i++) {
    await expire();
    expect((await read()).room.phase).toBe("RALLY");
    await expire();
    expect((await read()).match.miss).toBe("late");
    await expire();
  }
  const { room, players } = await read();
  expect(room.status).toBe("FINISHED");
  expect(players.map((p) => p.score)).toEqual([5, 4]);
  await heartbeat(t, seats);
  await t.mutation(api.rooms.playAgain, { gameId: room.id, capability: host.capability });
  await t.mutation(api.engine.start, { capability: host.capability });
  vi.setSystemTime(Date.now() + OPENING_MS + 100);
  await t.mutation(api.slopserve.play.swing, {
    gameId: room.id,
    capability: host.capability,
    phaseGeneration: 1,
    aim: 1,
  });
  const fresh = await read();
  expect(fresh.room.phase).toBe("SERVE");
  expect(fresh.match.teams.map((team) => team.points)).toEqual([0, 0]);
});
