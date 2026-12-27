import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { newMatch } from "../../src/games/slopserve/rally";
import { court } from "./mode";

export async function slopserveView(
  ctx: QueryCtx,
  game: Doc<"games">,
  _viewerId: Id<"players"> | null,
  players: Promise<Doc<"players">[]>,
) {
  const match =
    game.status === "LOBBY"
      ? newMatch((await players).filter((p) => p.kickedAt === undefined).map((p) => p._id))
      : (await court(ctx, game._id)).match;
  return { kind: "SLOPSERVE" as const, match };
}
