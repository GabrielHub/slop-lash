import { ConvexError, v } from "convex/values";
import { mutation } from "../_generated/server";
import { requirePlayer } from "../capabilities";
import { settle } from "../engine";
import { OPENING_MS } from "../../src/games/slopserve/constants";
import { receiver } from "../../src/games/slopserve/rally";
import { court } from "./mode";
import { lane } from "./tables";

export const swing = mutation({
  args: { gameId: v.id("games"), capability: v.string(), phaseGeneration: v.number(), aim: lane },
  handler: async (ctx, args) => {
    const { game, player } = await requirePlayer(ctx, args.capability);
    if (game.gameType !== "SLOPSERVE") throw new ConvexError("This isn't SlopServe.");
    if (
      args.gameId !== game._id ||
      game.status !== "PLAYING" ||
      game.phaseGeneration !== args.phaseGeneration ||
      (game.phase !== "SERVE" && game.phase !== "RALLY")
    )
      return;
    const now = Date.now();
    if (game.phaseDeadline === undefined || now >= game.phaseDeadline) return;
    const row = await court(ctx, game._id);
    if (row.swing) return;
    if (receiver(row.match) !== player._id) throw new ConvexError("Wait for your shot.");
    if (
      game.phase === "SERVE" &&
      row.match.teams.every((team) => team.points === 0) &&
      now < game.phaseStartedAt + OPENING_MS
    )
      return;
    await ctx.db.patch("slopServeMatches", row._id, { swing: { aim: args.aim, at: now } });
    await settle(ctx, game._id);
  },
});
