import { defineTable } from "convex/server";
import { v } from "convex/values";

export const vector = v.object({ x: v.number(), y: v.number() });
export const move = v.union(vector, v.literal("basic"), v.literal("skill"), v.literal("ult"));
export const loadout = v.object({
  basic: v.union(v.literal("rush"), v.literal("hook")),
  skill: v.union(v.literal("counter"), v.literal("burst")),
  ult: v.union(v.literal("comet"), v.literal("vortex")),
});

export const slopspinTables = {
  // Both rows are reused across rounds. The seat order is stable even after a kick.
  slopSpinRounds: defineTable({
    gameId: v.id("games"),
    seats: v.array(v.id("players")),
    loadouts: v.array(v.union(v.null(), loadout)),
    launches: v.array(v.union(v.null(), vector)),
    spin: v.array(v.number()),
    winners: v.array(v.number()),
  }).index("by_gameId", ["gameId"]),

  // The per-round log is bounded by the ability and ghost cooldowns.
  slopSpinInputs: defineTable({
    gameId: v.id("games"),
    events: v.array(
      v.object({
        seat: v.number(),
        at: v.number(),
        move: v.union(v.null(), move),
      }),
    ),
  }).index("by_gameId", ["gameId"]),
};
