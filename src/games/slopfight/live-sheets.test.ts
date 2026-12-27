import { describe, expect, test } from "vite-plus/test";
import { FIXTURES } from "@/dev/fixtures";
import type { RoomView } from "@/room/context";
import { withSheets, type LiveSheets } from "./live-sheets";

/** A fixture split as the backend sends it: a live view without sheets, and the sheets. */
function split(id: string): { full: RoomView; live: RoomView; sheets: LiveSheets } {
  const full = FIXTURES.SLOPFIGHT.find((fixture) => fixture.id === id)!.view;
  if (full.mode.kind !== "SLOPFIGHT") throw new Error("wrong fixture");
  const { fighters } = full.mode;
  return {
    full,
    live: {
      ...full,
      mode: {
        ...full.mode,
        fighters: fighters.map((fighter) => ({ ...fighter, champion: null, previous: null })),
      },
    },
    sheets: fighters.map(({ id: fighterId, champion, previous }) => ({
      id: fighterId,
      champion,
      previous,
    })),
  };
}

describe("champion sheets in a live view", () => {
  test("go back on their fighters, whatever order they come in", () => {
    const { full, live, sheets } = split("slopfight-roster");
    expect(sheets.every((entry) => entry.champion !== null)).toBe(true);
    expect(withSheets(live, sheets)).toEqual(full);
    expect(withSheets(live, sheets.toReversed())).toEqual(full);
  });

  test("a view with fighters is not complete without them, so no champion ever looks missing", () => {
    expect(withSheets(split("slopfight-roster").live, undefined)).toBeNull();
  });

  test("a lobby has no fighters to wait for, and other games have no sheets", () => {
    const lobby = FIXTURES.SLOPFIGHT.find((fixture) => fixture.id === "slopfight-lobby")!.view;
    expect(withSheets(lobby, undefined)).toBe(lobby);
    const { view } = FIXTURES.SLOPLASH[0]!;
    expect(withSheets(view, undefined)).toBe(view);
  });
});
