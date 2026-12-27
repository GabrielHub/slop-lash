import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { GameMode } from "../engine";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  LAUNCH_SECONDS,
  BATTLE_MS,
  RESULT_SECONDS,
} from "../../src/games/slopspin/constants";
import {
  advanceBattle,
  outcome,
  startBattle,
  STEP_MS,
  type Battle,
  type Input,
} from "../../src/games/slopspin/battle";

export function roundRow(ctx: QueryCtx, gameId: Id<"games">) {
  return ctx.db
    .query("slopSpinRounds")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .unique();
}

export function inputRow(ctx: QueryCtx, gameId: Id<"games">) {
  return ctx.db
    .query("slopSpinInputs")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .unique();
}

async function current(ctx: QueryCtx, game: Doc<"games">) {
  const [round, inputs] = await Promise.all([roundRow(ctx, game._id), inputRow(ctx, game._id)]);
  if (!round || !inputs) throw new Error("Missing SlopSpin arena");
  return { round, inputs };
}

export function eventTime(game: Doc<"games">) {
  return Math.max(1, Math.ceil((Date.now() - game.phaseStartedAt) / STEP_MS)) * STEP_MS;
}

// End a knockout promptly without a server simulation loop. Each move can
// change the prediction. The scheduled check guards the exact event count.
async function predictKnockout(
  ctx: MutationCtx,
  game: Doc<"games">,
  battle: Battle,
  events: Input[],
) {
  // Resume from the exact frame that validated this input.
  advanceBattle(battle, events, BATTLE_MS);
  if (battle.at + 700 < BATTLE_MS) {
    await ctx.scheduler.runAt(
      game.phaseStartedAt + battle.at + 700,
      internal.slopspin.play.knockout,
      {
        gameId: game._id,
        generation: game.phaseGeneration,
        count: events.length,
      },
    );
  }
}

export async function appendInput(
  ctx: MutationCtx,
  game: Doc<"games">,
  battle: Battle,
  inputs: Doc<"slopSpinInputs">,
  event: Input,
) {
  const events = [...inputs.events, event];
  await ctx.db.patch("slopSpinInputs", inputs._id, { events });
  await predictKnockout(ctx, game, battle, events);
}

function reset(count: number) {
  return { launches: Array.from({ length: count }, () => null), winners: [], spin: [] };
}

export const slopspinMode: GameMode = {
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,

  async start(ctx, game, players) {
    const seats = players.map((player) => player._id);
    await ctx.db.insert("slopSpinRounds", { gameId: game._id, seats, ...reset(seats.length) });
    await ctx.db.insert("slopSpinInputs", { gameId: game._id, events: [] });
    return { phase: "LAUNCH", seconds: LAUNCH_SECONDS };
  },

  async isComplete(ctx, game, connected) {
    if (game.phase !== "LAUNCH" || connected.length < MIN_PLAYERS) return false;
    const round = await roundRow(ctx, game._id);
    return !!round && connected.every((player) => round.launches[round.seats.indexOf(player._id)]);
  },

  async onPlayerRemoved(ctx, game, player) {
    if (game.status !== "PLAYING" || game.phase === "RESULT") return;
    const { round, inputs } = await current(ctx, game);
    const seat = round.seats.indexOf(player._id);
    if (seat < 0) return;
    if (game.phase === "LAUNCH") {
      await ctx.db.patch("slopSpinRounds", round._id, {
        launches: round.launches.with(seat, null),
      });
    } else {
      // Retire at the kick, preserving every collision that already happened.
      await appendInput(ctx, game, startBattle(round.launches, game.round), inputs, {
        seat,
        at: eventTime(game),
        dash: null,
      });
    }
  },

  async onEnter(ctx, game) {
    if (game.phase !== "BATTLE") return;
    const round = await roundRow(ctx, game._id);
    if (round) await predictKnockout(ctx, game, startBattle(round.launches, game.round), []);
  },

  async next(ctx, game, reason) {
    const { round, inputs } = await current(ctx, game);
    if (game.phase === "RESULT") {
      if (game.round >= game.totalRounds) return "FINISH";
      await ctx.db.patch("slopSpinRounds", round._id, reset(round.seats.length));
      await ctx.db.patch("slopSpinInputs", inputs._id, { events: [] });
      return { phase: "LAUNCH", round: game.round + 1, seconds: LAUNCH_SECONDS };
    }
    // A host cannot claim a win by launching, then closing the other
    // players' input window. Only the real deadline can award a walkover.
    if (reason === "host" && game.phase === "LAUNCH" && round.launches.some((aim) => !aim)) {
      await ctx.db.patch("slopSpinRounds", round._id, {
        spin: round.seats.map(() => 0),
        winners: [],
      });
      return { phase: "RESULT", seconds: RESULT_SECONDS };
    }
    const battle = startBattle(round.launches, game.round);
    if (game.phase === "LAUNCH" && !battle.over) {
      return { phase: "BATTLE", seconds: BATTLE_MS / 1000 };
    }
    // Missing a launch forfeits the round. A lone entrant wins immediately.
    const result = outcome(advanceBattle(battle, inputs.events, BATTLE_MS));
    await ctx.db.patch("slopSpinRounds", round._id, result);
    for (const seat of result.winners) {
      const player = await ctx.db.get("players", round.seats[seat]);
      if (player && player.kickedAt === undefined) {
        await ctx.db.patch("players", player._id, { score: player.score + 1 });
      }
    }
    return { phase: "RESULT", seconds: RESULT_SECONDS };
  },
};
