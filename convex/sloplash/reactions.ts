import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { requireViewer } from "../capabilities";
import { findGameByCode, loadPlayers } from "../roster";
import { MAX_PLAYERS, REACTION_STRIP } from "../../src/games/sloplash/game-constants";

/** Each player can send each emoji once per answer. */
export async function loadResponseReactions(ctx: QueryCtx, responseIds: Id<"responses">[]) {
  const batches = await Promise.all(
    responseIds.map((responseId) =>
      ctx.db
        .query("reactions")
        .withIndex("by_responseId_and_playerId_and_emoji", (index) =>
          index.eq("responseId", responseId),
        )
        .take(MAX_PLAYERS * REACTION_STRIP.length),
    ),
  );
  return batches.flat().toSorted((left, right) => left._creationTime - right._creationTime);
}

const feedArgs = {
  roomCode: v.string(),
  phaseGeneration: v.number(),
  promptId: v.id("prompts"),
};

/**
 * The answers players can react to right now; none once the room has moved on.
 * Future matchups have no human reactions: the write path only accepts the
 * matchup on screen. Already revealed matchups are excluded here.
 */
async function openResponses(
  ctx: QueryCtx,
  game: Doc<"games"> | null,
  args: { roomCode: string; phaseGeneration: number; promptId: Id<"prompts"> },
) {
  if (
    !game ||
    game.roomCode !== args.roomCode ||
    game.gameType !== "SLOPLASH" ||
    game.status !== "PLAYING" ||
    game.phase !== "VOTING" ||
    game.phaseGeneration !== args.phaseGeneration
  )
    return [];
  const prompt = await ctx.db.get("prompts", args.promptId);
  if (!prompt || prompt.gameId !== game._id || prompt.scoredAt !== undefined) return [];
  const round = await ctx.db.get("rounds", prompt.roundId);
  if (!round || round.roundNumber !== game.round) return [];
  return ctx.db
    .query("responses")
    .withIndex("by_promptId_and_playerId", (index) => index.eq("promptId", prompt._id))
    .take(2);
}

/** Anonymous human effects for the stage; this small feed is independent of the full room view. */
export const live = query({
  args: feedArgs,
  returns: v.array(v.object({ id: v.id("reactions"), emoji: v.string() })),
  handler: async (ctx, args) => {
    const game = await findGameByCode(ctx, args.roomCode);
    const responses = await openResponses(ctx, game, args);
    if (!game || responses.length === 0) return [];
    const players = await loadPlayers(ctx, game._id);
    const humanIds = new Set(
      players.filter((player) => player.type === "HUMAN").map((player) => player._id),
    );
    const reactions = await loadResponseReactions(
      ctx,
      responses.map((response) => response._id),
    );
    return reactions
      .filter((reaction) => humanIds.has(reaction.playerId))
      .map((reaction) => ({ id: reaction._id, emoji: reaction.emoji }));
  },
});

/** The emojis this player already sent, so their phone skips everyone else's. */
export const mine = query({
  args: { capability: v.string(), ...feedArgs },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const { game, player } = await requireViewer(ctx, args.capability);
    if (!player) return [];
    const responses = await openResponses(ctx, game, args);
    const batches = await Promise.all(
      responses.map((response) =>
        ctx.db
          .query("reactions")
          .withIndex("by_responseId_and_playerId_and_emoji", (index) =>
            index.eq("responseId", response._id).eq("playerId", player._id),
          )
          .take(REACTION_STRIP.length),
      ),
    );
    return batches.flat().map((reaction) => reaction.emoji);
  },
});
