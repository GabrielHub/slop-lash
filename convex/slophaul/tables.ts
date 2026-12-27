import { defineTable } from "convex/server";
import { v } from "convex/values";

export const power = v.union(v.literal(-1), v.literal(0), v.literal(1));

export const slophaulTables = {
  slopHaulCrews: defineTable({
    gameId: v.id("games"),
    seats: v.array(v.id("players")),
    deliveries: v.number(),
    points: v.number(),
  }).index("by_gameId", ["gameId"]),

  // Only this small snapshot changes on a winch input. No position stream or growing input log.
  slopHaulRigs: defineTable({
    gameId: v.id("games"),
    rig: v.object({
      at: v.number(),
      x: v.number(),
      y: v.number(),
      vx: v.number(),
      vy: v.number(),
      height: v.number(),
      rise: v.number(),
      power: v.array(v.number()),
      expires: v.array(v.number()),
      bumps: v.number(),
      lastBump: v.number(),
      settled: v.number(),
      delivered: v.boolean(),
    }),
  }).index("by_gameId", ["gameId"]),
};
