import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { startRig } from "../../src/games/slophaul/rig";
import { crew, snapshot } from "./mode";

export async function slophaulView(ctx: QueryCtx, game: Doc<"games">) {
  const team = game.status === "LOBBY" ? null : await crew(ctx, game._id);
  const seats = team?.seats ?? [];
  return {
    kind: "SLOPHAUL" as const,
    seats,
    points: team?.points ?? 0,
    deliveries: team?.deliveries ?? 0,
    rig:
      team && game.phase !== "HAUL"
        ? (await snapshot(ctx, game._id)).rig
        : startRig(seats.length, game.round),
  };
}
