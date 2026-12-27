import { defineTable } from "convex/server";
import { v } from "convex/values";

export const vector = v.object({ x: v.number(), y: v.number() });

export const slopspinTables = {
  // Both rows are reused across rounds. The seat order is stable even after a kick.
  slopSpinRounds: defineTable({
    gameId: v.id("games"),
    seats: v.array(v.id("players")),
    launches: v.array(v.union(v.null(), vector)),
    spin: v.array(v.number()),
    winners: v.array(v.number()),
  }).index("by_gameId", ["gameId"]),

  // Only the narrow arena feed subscribes to dashes. At most eight per seat
  // in a twelve-second battle, plus one retirement per removed player.
  slopSpinInputs: defineTable({
    gameId: v.id("games"),
    events: v.array(
      v.object({
        seat: v.number(),
        at: v.number(),
        dash: v.union(v.null(), vector),
      }),
    ),
  }).index("by_gameId", ["gameId"]),
};
