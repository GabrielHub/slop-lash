import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { requirePlayer } from "../capabilities";
import { settle } from "../engine";
import { advanceBattle, canMove, startBattle, STEP_MS } from "../../src/games/slopspin/battle";
import { BATTLE_MS } from "../../src/games/slopspin/constants";
import { appendInput, eventTime, inputRow, roundRow } from "./mode";
import { move } from "./tables";

const phaseArgs = { gameId: v.id("games"), generation: v.number() };

export const steer = mutation({
  args: { ...phaseArgs, capability: v.string(), aim: move },
  returns: v.null(),
  handler: async (ctx, { gameId, generation, capability, aim }) => {
    const { game, player } = await requirePlayer(ctx, capability);
    if (game.gameType !== "SLOPSPIN" || game._id !== gameId) {
      throw new ConvexError("That move has expired");
    }
    if (aim !== "guard") {
      const magnitude = aim.x ** 2 + aim.y ** 2;
      if (!(magnitude >= 0.01 && magnitude <= 1.00001)) {
        throw new ConvexError("Swipe a little farther");
      }
    }
    // A legal gesture can arrive just after a rival's knockout, another
    // tap or the bell. Ignore it quietly and keep the authoritative replay.
    if (
      game.status !== "PLAYING" ||
      game.phaseGeneration !== generation ||
      (game.phase !== "LAUNCH" && game.phase !== "BATTLE") ||
      !game.phaseDeadline ||
      Date.now() >= game.phaseDeadline
    )
      return null;
    const round = await roundRow(ctx, gameId);
    const seat = round?.seats.indexOf(player._id) ?? -1;
    if (!round || seat < 0) throw new ConvexError("No top in this arena");
    if (game.phase === "LAUNCH") {
      if (round.launches[seat] || aim === "guard") return null;
      await ctx.db.patch("slopSpinRounds", round._id, { launches: round.launches.with(seat, aim) });
      await settle(ctx, gameId);
      return null;
    }

    const inputs = await inputRow(ctx, gameId);
    if (!inputs) throw new ConvexError("Arena closed");
    const at = eventTime(game);
    const battle = advanceBattle(
      startBattle(round.launches, game.round),
      inputs.events,
      at - STEP_MS,
    );
    const top = battle.tops[seat];
    if (battle.over || at > BATTLE_MS || !canMove(top, at, aim)) return null;
    if (inputs.events.some((e) => e.seat === seat && e.at === at)) {
      return null;
    }
    await appendInput(ctx, game, battle, inputs, { seat, at, dash: aim });
    return null;
  },
});

export const events = query({
  args: { ...phaseArgs, roomCode: v.string() },
  handler: async (ctx, { gameId, roomCode, generation }) => {
    const game = await ctx.db.get("games", gameId);
    if (
      !game ||
      game.roomCode !== roomCode ||
      game.phaseGeneration !== generation ||
      game.gameType !== "SLOPSPIN" ||
      game.phase !== "BATTLE"
    )
      return [];
    return (await inputRow(ctx, gameId))?.events ?? [];
  },
});

export const knockout = internalMutation({
  args: { ...phaseArgs, count: v.number() },
  returns: v.null(),
  handler: async (ctx, { gameId, generation, count }) => {
    const game = await ctx.db.get("games", gameId);
    if (
      game?.phase === "BATTLE" &&
      game.phaseGeneration === generation &&
      (await inputRow(ctx, gameId))?.events.length === count
    ) {
      await ctx.runMutation(internal.engine.runAdvance, {
        gameId,
        phaseGeneration: generation,
        reason: "complete",
      });
    }
    return null;
  },
});
