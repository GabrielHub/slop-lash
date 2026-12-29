import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { GameMode } from "../engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../src/games/slopserve/constants";
import {
  champion,
  contactWindow,
  defender,
  newMatch,
  nextServe,
  opposite,
  playShot,
} from "../../src/games/slopserve/rally";

export async function court(ctx: QueryCtx, gameId: Id<"games">) {
  const row = await ctx.db
    .query("slopServeMatches")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .unique();
  if (!row) throw new ConvexError("This match isn't on the court.");
  return row;
}

export const slopserveMode: GameMode = {
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,

  async start(ctx, game, players) {
    await ctx.db.insert("slopServeMatches", {
      gameId: game._id,
      match: newMatch(players.map((p) => p._id)),
    });
    return { phase: "SERVE", seconds: 9 };
  },

  async isComplete(ctx, game) {
    return game.phase !== "POINT" && !!(await court(ctx, game._id)).swing;
  },

  async next(ctx, game, reason) {
    const { _id, match, swing, prediction } = await court(ctx, game._id);
    if (champion(match) >= 0) return "FINISH";
    const replay = game.phase === "RALLY" && reason === "host";
    if (replay && match.replayed) throw new ConvexError("This point was already replayed.");
    if (game.phase === "POINT" || replay) {
      await ctx.db.patch("slopServeMatches", _id, {
        match: nextServe(match, replay),
        swing: undefined,
        prediction: undefined,
      });
      return { phase: "SERVE", seconds: 3.5 };
    }
    // If the server is away, auto-serve down the line. An unanswered return is a miss.
    const offset = swing
      ? swing.at - game.phaseStartedAt - match.flightMs
      : contactWindow(game.step, match).late;
    const next = playShot(
      match,
      game.step,
      swing?.aim ?? match.teams[match.turn].lane,
      offset,
      prediction?.lane,
    );
    await ctx.db.patch("slopServeMatches", _id, {
      match: next,
      swing: undefined,
      prediction: undefined,
    });
    if (next.miss) {
      const winners = next.teams[opposite(match.turn)];
      for (const id of winners.players)
        await ctx.db.patch("players", id, { score: winners.points });
      return { phase: "POINT", seconds: 1.8, step: game.step };
    }
    const step = game.step + 1;
    return {
      phase: "RALLY",
      seconds: (next.flightMs + contactWindow(step, next).late) / 1_000,
      step,
    };
  },

  async onPlayerRemoved(ctx, game, player) {
    if (game.status !== "PLAYING") return;
    const { _id, match, prediction } = await court(ctx, game._id);
    const side = match.teams.find((team) => team.players.includes(player._id));
    if (!side) return;
    side.players = side.players.filter((id) => id !== player._id);
    // The room forbids dropping below two seats. If a solo seat is removed
    // in 2v1, the remaining pair split the court and inherit the side scores.
    if (side.players.length === 0) {
      const moved = match.teams.find((team) => team !== side)!.players.pop()!;
      side.players.push(moved);
      await ctx.db.patch("players", moved, { score: side.points });
    }
    await ctx.db.patch("slopServeMatches", _id, {
      match,
      prediction: prediction?.player === defender(match) ? prediction : undefined,
    });
  },
};
