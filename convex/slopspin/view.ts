import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { Input } from "../../src/games/slopspin/battle";
import { DEFAULT_LOADOUT } from "../../src/games/slopspin/abilities";
import { roundRow } from "./mode";

export async function slopspinView(
  ctx: QueryCtx,
  game: Doc<"games">,
  viewerId: Id<"players"> | null,
) {
  const round = game.status === "LOBBY" ? null : await roundRow(ctx, game._id);
  const building = game.phase === "BUILD";
  return {
    kind: "SLOPSPIN" as const,
    seats: round?.seats ?? [],
    ready: round ? (building ? round.loadouts : round.launches).map(Boolean) : [],
    loadouts:
      round?.loadouts.map((kit, i) =>
        building && round.seats[i] !== viewerId ? DEFAULT_LOADOUT : (kit ?? DEFAULT_LOADOUT),
      ) ?? [],
    // Each aim stays private until everyone has locked in.
    launches:
      round?.launches.map((launch, i) =>
        game.phase === "LAUNCH" && round.seats[i] !== viewerId ? null : launch,
      ) ?? [],
    spin: round?.spin ?? [],
    winners: round?.winners ?? [],
    // The live feed has its own subscription. Fixtures carry the inputs here.
    events: [] as Input[],
  };
}
