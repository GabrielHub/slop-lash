import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { requirePlayer } from "../capabilities";
import { HOLD_REFRESH_MS } from "../../src/games/slophaul/constants";
import { advanceRig, setPower } from "../../src/games/slophaul/rig";
import { crew, saveRig, snapshot } from "./mode";
import { power } from "./tables";

const phaseArgs = { gameId: v.id("games"), generation: v.number() };

export const winch = mutation({
  args: { ...phaseArgs, capability: v.string(), power },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { game, player } = await requirePlayer(ctx, args.capability);
    if (
      game.gameType !== "SLOPHAUL" ||
      game._id !== args.gameId ||
      game.phase !== "HAUL" ||
      game.phaseGeneration !== args.generation ||
      !game.phaseDeadline ||
      Date.now() >= game.phaseDeadline
    )
      return null;
    const [team, row] = await Promise.all([crew(ctx, game._id), snapshot(ctx, game._id)]);
    const seat = team.seats.indexOf(player._id);
    if (seat < 0) return null;
    const rig = advanceRig(row.rig, game.round, Date.now() - game.phaseStartedAt);
    if (rig.delivered) return null;
    // Ignore duplicate presses until the last refresh interval. Never block braking.
    if (
      rig.power[seat] === args.power &&
      (!args.power || rig.expires[seat] - rig.at > HOLD_REFRESH_MS)
    )
      return null;
    setPower(rig, seat, args.power);
    await saveRig(ctx, game, row);
    return null;
  },
});

export const rig = query({
  args: { ...phaseArgs, roomCode: v.string() },
  handler: async (ctx, { gameId, generation, roomCode }) => {
    const game = await ctx.db.get("games", gameId);
    if (
      game?.gameType !== "SLOPHAUL" ||
      game.phase !== "HAUL" ||
      game.roomCode !== roomCode ||
      game.phaseGeneration !== generation
    )
      return null;
    return (await snapshot(ctx, gameId)).rig;
  },
});

export const land = internalMutation({
  args: phaseArgs,
  returns: v.null(),
  handler: async (ctx, { gameId, generation }) => {
    const game = await ctx.db.get("games", gameId);
    if (
      game?.gameType !== "SLOPHAUL" ||
      game.phase !== "HAUL" ||
      game.phaseGeneration !== generation
    )
      return null;
    // Another pull can change the landing after this wake-up was scheduled.
    const { rig } = await snapshot(ctx, gameId);
    if (advanceRig(rig, game.round, Date.now() - game.phaseStartedAt).delivered) {
      await ctx.runMutation(internal.engine.runAdvance, {
        gameId,
        phaseGeneration: generation,
        reason: "complete",
      });
    }
    return null;
  },
});
