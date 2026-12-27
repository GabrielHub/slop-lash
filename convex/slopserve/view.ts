import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { newMatch } from "../../src/games/slopserve/rally";
import { court } from "./mode";

export async function slopserveView(
  ctx: QueryCtx,
  game: Doc<"games">,
  viewerId: Id<"players"> | null,
  players: Promise<Doc<"players">[]>,
) {
  const row = game.status === "LOBBY" ? null : await court(ctx, game._id);
  const match =
    row?.match ??
    newMatch((await players).filter((p) => p.kickedAt === undefined).map((p) => p._id));
  // The next hitter and the TV cannot see the defender's choice.
  const prediction = row?.prediction?.player === viewerId ? row.prediction.lane : null;
  return { kind: "SLOPSERVE" as const, match, prediction };
}
