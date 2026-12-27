import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { resolveModifiers } from "../../src/games/slopfight/modifiers";
import { PARTS_MAX } from "../../src/games/slopfight/constants";
import { hypeBeats } from "../../src/games/slopfight/hype";
import type { Champion } from "../../src/games/slopfight/sheet";
import type { BodyPlan } from "../../src/games/slopfight/vocab";
import { podium, seedOrder } from "../../src/games/slopfight/tournament";
import {
  championOf,
  FIGHT_PHASES,
  findReplay,
  isUpgradeKind,
  loadFighters,
  loadFights,
  loadGameStrokeRows,
  loadReplays,
  loadState,
  type Fight,
  type Fighter,
  type Replay,
} from "./data";
import type { FightResult, StoredOutcome } from "./tables";

// What one viewer sees of a SlopFight game. Kept small: no strokes, streamed
// parts or typing while the game runs (stage.ts serves those to the stage
// only), no champion sheets (stage.sheets serves those to every screen), and
// no fight replay but the one in play: a live view reads that fight's event
// log and nothing else's. The recap reads every sheet, replay and doodle. The
// seed and the outcome of a fight reach clients only once its FIGHT starts,
// after bets close. A rejection reaches only its owner.

/**
 * Who a view is for. "phone" is a seat's controller screen, which draws no
 * stage: what only the stage shows goes out empty. "recap" is the results
 * page, which carries what live rooms leave out.
 */
export type ViewScope = "stage" | "phone" | "recap";

const MAX_BETS = 128;

/** Phases where the old sheet sits beside the upgrade on the next pedestal. */
const UPGRADE_PHASES = new Set(["UPGRADE", "FOUNDRY"]);

/** Parts a forged champion of each body plan typically has (medians of real forges). */
export const TYPICAL_PARTS: Readonly<Record<BodyPlan, number>> = {
  BIPED: 8,
  QUADRUPED: 9,
  MULTIPED: 11,
  HOPPER: 4,
  SLITHER: 6,
  FLIER: 6,
};
/** Before the body plan has streamed. */
const DEFAULT_PART_TARGET = 8;
/** Parts an upgrade typically adds to the sheet it rebuilds. */
const UPGRADE_EXTRA_PARTS = 2;

/**
 * The phone's soft target for a forge's part count: the old sheet plus a
 * little for an upgrade, else typical for the streamed body plan. Always past
 * what has arrived, so progress keeps moving until the champion is READY.
 */
export function forgePartTarget(
  streamed: number,
  plan: BodyPlan | null,
  previousParts: number | null,
): number {
  const base = previousParts !== null
    ? previousParts + UPGRADE_EXTRA_PARTS
    : plan
      ? TYPICAL_PARTS[plan]
      : DEFAULT_PART_TARGET;
  return Math.min(PARTS_MAX, Math.max(base, streamed + 1));
}

/** Initial progress only; the owner's narrow query reads the live stream. */
function forgeParts(fighter: Fighter) {
  const previous = isUpgradeKind(fighter.forge?.kind) ? championOf(fighter) : null;
  return { streamed: 0, target: forgePartTarget(0, null, previous?.parts.length ?? null) };
}

/** A sheet as phones get it: what the stage's Voice speaks and the sim's brain reads stay empty. */
function phoneSheet(champion: Champion): Champion {
  return {
    ...champion,
    temperament: { aggression: 0, caution: 0, showboating: 0 },
    narration: { walkOn: [], landHit: [], takeHit: [], win: [], lose: [], ringOut: [] },
  };
}

/** A fighter's sheets as clients see them. */
export function fighterSheets(fighter: Fighter, game: Doc<"games">, scope: ViewScope) {
  const showPrevious = game.round > 1 && UPGRADE_PHASES.has(game.phase);
  const sheet = (champion: Champion | null) =>
    champion && scope === "phone" ? phoneSheet(champion) : champion;
  return {
    /** The current sheet; during an upgrade forge it is still the old one. */
    champion: sheet(championOf(fighter)),
    previous: showPrevious ? sheet(fighter.previous ?? null) : null,
  };
}

/** Live views carry no sheets, a third of their bytes: the client merges stage.sheets in here. */
const NO_SHEETS: ReturnType<typeof fighterSheets> = { champion: null, previous: null };

function fighterView(
  fighter: Fighter,
  game: Doc<"games">,
  viewerId: Id<"players"> | null,
  scope: ViewScope,
) {
  const mine = viewerId !== null && fighter.ownerId === viewerId;
  return {
    id: fighter._id,
    slot: fighter.slot,
    /** Null for a house champion. */
    ownerId: fighter.ownerId,
    status: fighter.status,
    inputKind: fighter.inputKind,
    ...(scope === "recap" ? fighterSheets(fighter, game, scope) : NO_SHEETS),
    /** The latest forge: what it is for, the version it makes, when it started. */
    forge: fighter.forge ?? null,
    /** Why the last forge failed on both models; the stage says so honestly. */
    failure: fighter.status === "FAILED" ? (fighter.failure ?? "failed") : null,
    /**
     * Initial progress for the owner; play.myForgeProgress reads live counts
     * separately, so stream writes never invalidate this room query.
     */
    forgeParts: mine && fighter.status === "FORGING" ? forgeParts(fighter) : null,
    rejection: mine && fighter.status === "REJECTED" ? (fighter.rejection ?? null) : null,
    addition: mine ? (fighter.addition ?? null) : null,
    /** 0 at Build, the round number after an upgrade. */
    version: fighter.version,
    record: fighter.record,
  };
}

/** Each fighter's champion, for the modifiers on the face-off cards. */
function sheetsById(fighters: readonly Fighter[]) {
  return new Map(fighters.map((fighter) => [fighter._id, championOf(fighter)]));
}

/** The notes as they actually apply (capped), for the face-off cards. */
function appliedNotes(
  fight: Fight,
  replay: Replay | null,
  sheets: Map<Id<"slopFightFighters">, Champion | null>,
) {
  const a = replay?.sheets?.A ?? sheets.get(fight.a);
  const b = replay?.sheets?.B ?? sheets.get(fight.b);
  if (!a || !b || !fight.notes || fight.notes.length === 0) return [];
  return resolveModifiers(a, b, fight.arena, fight.notes).notes.map((applied) => ({
    side: applied.note.side,
    modifies: applied.note.modifies,
    reason: applied.note.reason,
    value: applied.value,
    favors: applied.favors,
    capped: applied.capped,
    dropped: applied.dropped,
  }));
}

/** The fight in play, if a fight phase is on. */
function isCurrent(fight: Fight, game: Doc<"games">) {
  return (
    game.status === "PLAYING" &&
    FIGHT_PHASES.includes(game.phase) &&
    game.round === fight.round &&
    game.step === fight.step
  );
}

/** Bets close when FIGHT starts; only then (or once scored) do the seed and outcome go out. */
function isRevealed(fight: Fight, game: Doc<"games">) {
  return (
    game.status === "FINISHED" ||
    fight.scoredAt !== undefined ||
    (isCurrent(fight, game) && (game.phase === "FIGHT" || game.phase === "RESULT"))
  );
}

/**
 * The outcome as clients read it: the log comes from the replay, when this
 * view read it. A phone draws the health bars but never the events.
 */
function outcomeOf(result: FightResult, replay: Replay | null, scope: ViewScope): StoredOutcome {
  return {
    ...result,
    events: scope === "phone" ? [] : (replay?.events ?? []),
    healthTimeline: replay?.healthTimeline ?? [],
  };
}

/**
 * One fight for this viewer. `replay` is read only for the fight in play and
 * in the recap: other fights go out with an empty log and no applied notes,
 * which nothing shows for them.
 */
function fightView(
  fight: Fight,
  game: Doc<"games">,
  bets: readonly Doc<"slopFightBets">[],
  sheets: Map<Id<"slopFightFighters">, Champion | null>,
  viewerId: Id<"players"> | null,
  replay: Replay | null,
  scope: ViewScope,
) {
  const recap = scope === "recap";
  const phone = scope === "phone";
  const current = isCurrent(fight, game);
  const revealed = isRevealed(fight, game);
  const outcome = revealed && fight.outcome ? outcomeOf(fight.outcome, replay, scope) : null;
  return {
    id: fight._id,
    round: fight.round,
    step: fight.step,
    a: fight.a,
    b: fight.b,
    arena: fight.arena,
    limitMs: fight.limitMs,
    isFinal: fight.isFinal,
    isThirdPlace: fight.isThirdPlace,
    /** PENDING while the matchup call runs; FAILED means no notes. */
    matchup: fight.matchup,
    notes: phone ? [] : (fight.notes ?? []),
    applied: !phone && (current || recap) ? appliedNotes(fight, replay, sheets) : [],
    walkOn: phone ? null : (fight.walkOn ?? null),
    /** Final snapshot; live crowd pulses come from stage.hype without invalidating this view. */
    hype: fight.hype,
    /** Only the three phone cues travel to a player, never a live counter. */
    hypeBeats: viewerId && current && game.phase === "FIGHT" ? hypeBeats(replay?.events ?? []) : [],
    /** Bets are public: who backed which side (avatars fly to their pick). */
    bets: {
      A: bets.filter((bet) => bet.side === "A").map((bet) => bet.playerId),
      B: bets.filter((bet) => bet.side === "B").map((bet) => bet.playerId),
    },
    /** This viewer's bet. */
    mine: bets.find((bet) => bet.playerId === viewerId)?.side ?? null,
    revealed,
    seed: revealed && !phone ? fight.seed : null,
    /** Server time of the sim's t = 0, from FIGHT on. */
    startsAt: revealed ? (fight.startsAt ?? null) : null,
    outcome,
    /** The sim failed twice and the seed picked the winner. */
    decidedBySeed: outcome?.decidedBySeed === true,
    awards: revealed ? (fight.awards ?? null) : null,
    /**
     * Both champions as this fight's sim ran them, for the recap's re-sim
     * (with seed, arena, notes and limitMs). Only in the recap: while the game
     * runs, the fighters' current sheets are the ones in play.
     */
    sheets: recap ? (replay?.sheets ?? null) : null,
    recapLine: revealed && !phone ? (fight.recapLine ?? null) : null,
  };
}

async function loadDoodles(ctx: QueryCtx, fighters: readonly Fighter[]) {
  const rows = await loadGameStrokeRows(ctx, fighters);
  return rows.map((row) => ({
    fighterId: row.fighterId,
    layer: row.layer,
    seq: row.seq,
    strokes: row.strokes,
  }));
}

/**
 * The fight replays this view reads: every one for the recap, else only the
 * fight in play once it is revealed (its playback and health bars).
 */
async function loadViewReplays(
  ctx: QueryCtx,
  game: Doc<"games">,
  fights: readonly Fight[],
  recap: boolean,
): Promise<Replay[]> {
  if (recap) return loadReplays(ctx, game._id);
  const playing = fights.find((fight) => isCurrent(fight, game));
  if (!playing?.outcome || !isRevealed(playing, game)) return [];
  const replay = await findReplay(ctx, playing);
  return replay ? [replay] : [];
}

/**
 * The recap's view of a finished game has every sheet, replay and doodle. Live
 * rooms (finished ones included) never read those; the stage reads strokes
 * from stage.strokes.
 */
export async function slopfightView(
  ctx: QueryCtx,
  game: Doc<"games">,
  viewerId: Id<"players"> | null,
  scope: ViewScope = "stage",
) {
  const recap = scope === "recap";
  const [state, fighters, fights, bets] = await Promise.all([
    loadState(ctx, game._id),
    loadFighters(ctx, game._id),
    loadFights(ctx, game._id),
    ctx.db
      .query("slopFightBets")
      .withIndex("by_gameId", (index) => index.eq("gameId", game._id))
      .take(MAX_BETS),
  ]);
  const [replays, doodles] = await Promise.all([
    loadViewReplays(ctx, game, fights, recap),
    recap ? loadDoodles(ctx, fighters) : Promise.resolve(null),
  ]);
  const sheets = sheetsById(fighters);
  const fightViews = fights.map((fight) =>
    fightView(
      fight,
      game,
      bets.filter((bet) => bet.fightId === fight._id),
      sheets,
      viewerId,
      replays.find((replay) => replay.fightId === fight._id) ?? null,
      scope,
    ),
  );
  const current = fightViews.find(
    (fight) =>
      game.status === "PLAYING" &&
      FIGHT_PHASES.includes(game.phase) &&
      fight.round === game.round &&
      fight.step === game.step,
  );
  // The stage's scoreboard; phones rank players by points themselves.
  const standings = state && scope !== "phone"
    ? seedOrder(
        fighters.map((fighter) => ({
          id: fighter._id,
          slot: fighter.slot,
          record: fighter.record,
        })),
        state.seed,
      ).map((entry, index) => ({ fighterId: entry.id, rank: index + 1, record: entry.record }))
    : [];
  const third = fights.find((fight) => fight.isThirdPlace);
  const final = fights.find((fight) => fight.isFinal);
  const placed =
    third?.scoredAt !== undefined && final?.scoredAt !== undefined
      ? podium(
          { a: third.a, b: third.b, winner: third.outcome?.winner ?? null },
          { a: final.a, b: final.b, winner: final.outcome?.winner ?? null },
        )
      : null;

  return {
    kind: "SLOPFIGHT" as const,
    /** Tonight's arenas in play order; the Final round is the third. Empty in the lobby. */
    arenas: state?.arenas ?? [],
    round: game.round,
    myFighterId:
      fighters.find((fighter) => viewerId !== null && fighter.ownerId === viewerId)?._id ?? null,
    fighters: fighters.map((fighter) => fighterView(fighter, game, viewerId, scope)),
    /** Every fight created so far (a round's fights appear at the standings before it). */
    fights: fightViews,
    currentFightId: current?.id ?? null,
    /** Fighters best first by record (wins, then health left), as the Final is seeded. */
    standings,
    /** Final winner, runner-up, third, fourth, once round 3 is fought. */
    podium: placed,
    /** A forge failed on both models and the Foundry waits for the host's retry. */
    foundryParked:
      game.status === "PLAYING" && game.phase === "FOUNDRY" && game.phaseDeadline === undefined,
    /** Every stroke batch, for the recap only (null in live rooms). */
    doodles,
  };
}
