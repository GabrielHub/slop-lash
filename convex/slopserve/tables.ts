import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

export const lane = v.union(v.literal(0), v.literal(1));

const team = v.object({
  players: v.array(v.id("players")),
  points: v.number(),
  heat: v.number(),
  lane,
});

const match = v.object({
  teams: v.array(team),
  turn: lane,
  shot: v.union(v.literal("serve"), v.literal("drive"), v.literal("perfect"), v.literal("smash")),
  flightMs: v.number(),
  read: v.boolean(),
  replayed: v.boolean(),
  miss: v.union(v.null(), v.literal("early"), v.literal("late")),
  longest: v.number(),
});
export type Match = Infer<typeof match>;

export const slopserveTables = {
  slopServeMatches: defineTable({
    gameId: v.id("games"),
    match,
    swing: v.optional(v.object({ aim: lane, at: v.number() })),
    prediction: v.optional(v.object({ player: v.id("players"), lane })),
  }).index("by_gameId", ["gameId"]),
};
