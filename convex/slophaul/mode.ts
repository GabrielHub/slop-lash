import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { GameMode } from "../engine";
import {
  HAUL_MS,
  HOLD_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  RESULT_SECONDS,
  TOTAL_ROUNDS,
} from "../../src/games/slophaul/constants";
import { advanceRig, deliveryPoints, startRig } from "../../src/games/slophaul/rig";

export async function crew(ctx: QueryCtx, gameId: Id<"games">) {
  const row = await ctx.db
    .query("slopHaulCrews")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .unique();
  if (!row) throw new Error("Missing crane crew");
  return row;
}

export async function snapshot(ctx: QueryCtx, gameId: Id<"games">) {
  const row = await ctx.db
    .query("slopHaulRigs")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .unique();
  if (!row) throw new Error("Missing crane rig");
  return row;
}

export async function saveRig(ctx: MutationCtx, game: Doc<"games">, row: Doc<"slopHaulRigs">) {
  const { rig } = row;
  await ctx.db.patch("slopHaulRigs", row._id, { rig });
  // After the safety cutoff, a coasting load brakes to rest within a few seconds.
  // Only schedule a wake-up if the current trajectory actually makes a delivery.
  const projected = advanceRig(
    { ...rig, power: [...rig.power], expires: [...rig.expires] },
    game.round,
    rig.at + HOLD_MS + 3_000,
  );
  if (projected.delivered) {
    await ctx.scheduler.runAt(game.phaseStartedAt + projected.at, internal.slophaul.play.land, {
      gameId: game._id,
      generation: game.phaseGeneration,
    });
  }
}

const haul = { phase: "HAUL", seconds: HAUL_MS / 1000 };

export const slophaulMode: GameMode = {
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,

  async start(ctx, game, players) {
    const seats = players.map((p) => p._id);
    await ctx.db.insert("slopHaulCrews", { gameId: game._id, seats, points: 0, deliveries: 0 });
    await ctx.db.insert("slopHaulRigs", { gameId: game._id, rig: startRig(seats.length, 1) });
    return haul;
  },

  async isComplete() {
    // land rechecks the active trajectory without subscribing the whole room to the rig.
    return false;
  },

  async onPlayerRemoved(ctx, game, player) {
    if (game.status !== "PLAYING") return;
    const team = await crew(ctx, game._id);
    const seats = team.seats.filter((id) => id !== player._id);
    if (seats.length === team.seats.length) return;
    await ctx.db.patch("slopHaulCrews", team._id, { seats });
    if (game.phase !== "HAUL") return;
    const row = await snapshot(ctx, game._id);
    advanceRig(row.rig, game.round, Date.now() - game.phaseStartedAt);
    // Re-rig after a kick. Two opposite lines on a four-person crane would strand the crew.
    row.rig.power = seats.map(() => 0);
    row.rig.expires = seats.map(() => 0);
    await saveRig(ctx, game, row);
  },

  async next(ctx, game, reason) {
    if (game.phase === "RESULT" && game.round >= TOTAL_ROUNDS) return "FINISH";
    const [team, row] = await Promise.all([crew(ctx, game._id), snapshot(ctx, game._id)]);
    if (game.phase === "RESULT") {
      const round = game.round + 1;
      await ctx.db.patch("slopHaulCrews", team._id, { points: 0 });
      await ctx.db.patch("slopHaulRigs", row._id, { rig: startRig(team.seats.length, round) });
      return { ...haul, round };
    }
    const elapsed = reason === "deadline" ? HAUL_MS : Date.now() - game.phaseStartedAt;
    const rig = advanceRig(row.rig, game.round, elapsed);
    const points = deliveryPoints(rig, game.round);
    await ctx.db.patch("slopHaulRigs", row._id, { rig });
    if (points) {
      await ctx.db.patch("slopHaulCrews", team._id, { points, deliveries: team.deliveries + 1 });
      for (const id of team.seats) {
        const player = await ctx.db.get("players", id);
        if (player) await ctx.db.patch("players", id, { score: player.score + points });
      }
    }
    return { phase: "RESULT", seconds: RESULT_SECONDS };
  },
};
