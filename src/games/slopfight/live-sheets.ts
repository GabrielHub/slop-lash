import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import type { RoomView } from "@/room/context";

export type LiveSheets = FunctionReturnType<typeof api.slopfight.stage.sheets>;

/**
 * A live SlopFight view with its champion sheets (stage.sheets) put back on
 * the fighters, so screens read one view as the recap and the fixtures give
 * it. Null while the sheets of a view with fighters are still loading. Other
 * games' views, and a lobby without fighters, come back as they are.
 */
export function withSheets(view: RoomView, sheets: LiveSheets | undefined): RoomView | null {
  const { mode } = view;
  if (mode.kind !== "SLOPFIGHT" || mode.fighters.length === 0) return view;
  if (!sheets) return null;
  const byId = new Map(sheets.map(({ id, champion, previous }) => [id, { champion, previous }]));
  return {
    ...view,
    mode: {
      ...mode,
      fighters: mode.fighters.map((fighter) => ({ ...fighter, ...byId.get(fighter.id) })),
    },
  };
}
