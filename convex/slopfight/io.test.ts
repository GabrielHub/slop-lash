/// <reference types="vite/client" />
// @vitest-environment edge-runtime

import { expect, test } from "vite-plus/test";
import { FACE_OFF_MIN_SECONDS } from "../../src/games/slopfight/constants";
import { api, internal } from "../_generated/api";
import { runFor, setup } from "../test.harness";
import {
  betAll,
  describeAll,
  fightRoom,
  fighters,
  fights,
  hostNext,
  kit,
  phase,
  pump,
  scores,
  sf,
  start,
  throughBuild,
} from "./backend.test-harness";

test.each(["result", "early end"])("hype preserves room documents and freezes totals on %s", async (endMode) => {
  const room = await fightRoom(setup(), 4);
  await throughBuild(room);
  await pump(room);
  expect(await room.t.query(api.slopfight.stage.hype, { roomCode: room.code })).toBeNull();
  await hostNext(room);
  await betAll(room, "B");
  await pump(room, FACE_OFF_MIN_SECONDS * 1_000 + 1_000);
  expect((await phase(room)).phase).toBe("FIGHT");

  const beforeFights = await fights(room);
  const beforeFighters = await fighters(room);
  const beforeView = await sf(room);
  const fight = beforeFights.find((entry) => entry._id === beforeView.currentFightId)!;
  const spectatorIndex = beforeFighters.findIndex(
    (fighter) => fighter._id !== fight.a && fighter._id !== fight.b,
  );
  const ownerIndex = beforeFighters.findIndex((fighter) => fighter._id === fight.a);
  const capability = room.caps[spectatorIndex]!;

  const cheer = (cap: string, side: "A" | "B", beat = 0, fightId = fight._id) =>
    room.t.mutation(api.slopfight.play.hype, { capability: cap, fightId, beat, side });
  const owner = room.caps[ownerIndex]!;
  const others = room.caps.filter((cap) => cap !== owner && cap !== capability);
  expect(beforeView.fights[0]!.hypeBeats).toEqual([{ t: 1_000, side: "A" }]);
  await expect(cheer("invalid", "A")).rejects.toThrow();
  // A future cue can't be guessed before the ready signal.
  expect(await cheer(owner, "A")).toBeNull();
  await pump(room, fight.startsAt! + 600 - Date.now());
  expect(await cheer(others[0]!, "A")).toBe("EARLY");
  await pump(room, 700);
  expect(await cheer(owner, "A", 0, beforeFights[1]!._id)).toBeNull();
  expect(await cheer(owner, "A", 0.5)).toBeNull();
  expect(await cheer(owner, "A", 1)).toBeNull();
  expect(await cheer(others[0]!, "A")).toBe("EARLY");
  expect(await cheer(others[1]!, "B")).toBe("MISS");
  expect(await cheer(others[1]!, "A")).toBe("MISS");
  expect(await cheer(owner, "A")).toBe("HIT");
  expect(await cheer(capability, "A")).toBe("HIT");
  expect(await cheer(capability, "A")).toBe("HIT");
  const crowd = await room.t.query(api.slopfight.stage.hype, { roomCode: room.code });
  expect(crowd).toEqual({ fightId: fight._id, hype: { A: 2, B: 0 } });
  expect(await fights(room)).toEqual(beforeFights);
  expect(await fighters(room)).toEqual(beforeFighters);
  expect(await sf(room)).toEqual(beforeView);

  if (endMode === "result") {
    await pump(room, 18_000);
    expect((await phase(room)).phase).toBe("RESULT");
  } else {
    await room.t.mutation(api.engine.end, { capability: room.host });
    expect((await phase(room)).phase).toBe("FINAL");
    expect((await fights(room)).find((entry) => entry._id === fight._id)?.scoredAt).toBeUndefined();
    expect(await fighters(room)).toEqual(beforeFighters);
  }
  expect((await sf(room)).fights.find((entry) => entry.id === fight._id)?.hype).toEqual({ A: 2, B: 0 });
  expect(await room.t.query(api.slopfight.stage.hype, { roomCode: room.code })).toBeNull();
  if (endMode === "result") {
    expect(await cheer(capability, "A")).toBeNull();
    expect(await scores(room)).toEqual({ Host: 325, Ana: 0, Bo: 25, Cy: 0 });
  } else {
    expect(await scores(room)).toEqual({ Host: 0, Ana: 0, Bo: 0, Cy: 0 });
  }
  expect((await sf(room)).fights.find((entry) => entry.id === fight._id)?.hype).toEqual({ A: 2, B: 0 });

  // The new per-game rows participate in the same bounded cleanup as the replay.
  await room.t.mutation(internal.cleanup.deleteGame, { gameId: room.gameId });
  await runFor(room.t, 2_000);
  expect(await room.t.run((ctx) => ctx.db.query("slopFightHype").collect())).toEqual([]);
});

test("a replaced or ended forge cannot revive its isolated stream", async () => {
  const room = await fightRoom(setup(), 4);
  await start(room);
  await describeAll(room, [room.host]);
  const first = (await fighters(room))[0]!;
  const parts = kit.sampleChampion().parts;
  const patch = (forgeToken: string, count: number, restart = false) =>
    room.t.mutation(internal.slopfight.forgeData.patchPartial, {
      fighterId: first._id,
      forgeToken,
      parts: parts.slice(0, count),
      bodyPlan: "HOPPER",
      restart,
    });
  const progress = () => room.t.query(api.slopfight.play.myForgeProgress, {
    capability: room.host,
    fighterId: first._id,
  });
  await patch(first.forgeToken, 3);
  expect(await progress()).toEqual({ streamed: 3, target: 4 });

  await room.t.mutation(api.slopfight.play.submitChampion, {
    capability: room.host,
    kind: "DESCRIBE",
    text: "A different champion with a giant sock for a hat",
  });
  const second = (await fighters(room))[0]!;
  expect(second.forgeToken).not.toBe(first.forgeToken);
  await patch(first.forgeToken, 4);
  expect(await progress()).toEqual({ streamed: 0, target: 8 });
  await patch(second.forgeToken, 4);
  await patch(second.forgeToken, 1);
  expect(await progress()).toEqual({ streamed: 4, target: 5 });
  await patch(second.forgeToken, 1, true);
  expect(await progress()).toEqual({ streamed: 1, target: 4 });
  const forges = await room.t.query(api.slopfight.stage.forges, { roomCode: room.code });
  expect(forges.find((entry) => entry.fighterId === first._id)?.parts).toEqual(parts.slice(0, 1));
  expect((await fighters(room))[0]).toEqual(second);

  await room.t.mutation(api.engine.end, { capability: room.host });
  await patch(second.forgeToken, 4);
  expect(await progress()).toBeNull();
  expect(await room.t.run((ctx) => ctx.db.query("slopFightForgeStreams").collect())).toEqual([]);
});

test("a blank drawing that supersedes a description forge clears its stream", async () => {
  const room = await fightRoom(setup(), 4);
  await start(room);
  await describeAll(room, [room.host]);
  const fighter = (await fighters(room))[0]!;
  await room.t.mutation(api.slopfight.play.submitChampion, {
    capability: room.host,
    kind: "DRAW",
  });
  expect((await fighters(room))[0]!.status).toBe("REJECTED");
  await room.t.mutation(internal.slopfight.forgeData.patchPartial, {
    fighterId: fighter._id,
    forgeToken: fighter.forgeToken,
    parts: kit.sampleChampion().parts,
  });
  await room.t.mutation(internal.slopfight.forgeData.applyForge, {
    fighterId: fighter._id,
    forgeToken: fighter.forgeToken,
    outcome: { kind: "FORGE", champion: kit.sampleChampion() },
    calls: [],
  });
  expect((await fighters(room))[0]!.status).toBe("REJECTED");
  expect(await room.t.query(api.slopfight.play.myForgeProgress, {
    capability: room.host,
    fighterId: fighter._id,
  })).toBeNull();
  expect(await room.t.run((ctx) => ctx.db.query("slopFightForgeStreams").collect())).toEqual([]);
});
