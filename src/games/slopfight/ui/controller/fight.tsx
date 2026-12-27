"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { api } from "../../../../../convex/_generated/api";
import { ErrorBanner } from "@/components/error-banner";
import { formatDelta, formatPoints } from "@/lib/format";
import { press, SPRING } from "@/lib/animations";
import { usePlayers, useRoom, useRoomAction } from "@/room/context";
import { Avatar } from "@/room/avatar";
import { Stamp, buzz } from "@/room/moment";
import { betsWaiting, fightSchedule, HYPE_FEEDBACK_MS } from "./logic";
import { healthAt } from "../../health";
import { HYPE_POINTS, HYPE_READY_MS, HYPE_WINDOW_MS } from "../../hype";
import { betPoints } from "../../scoring";
import {
  Kicker,
  Screen,
  championName,
  currentFight,
  ambientBuzz,
  fighterById,
  ownerName,
  sideOf,
  useLastSecondsTicks,
  useMine,
  useSfx,
  type FightView,
  type FighterView,
  type Side,
} from "./shared";
import { PLATE } from "./champion-card";
import { ChampionSilhouette } from "./silhouette";

// FACE_OFF (one tap to bet), FIGHT (two live health bars and Hype) and
// RESULT (who won, how, and what it paid this phone).

const METHOD_LABEL = { KO: "KO", RINGOUT: "Ring out", DECISION: "Decision", SUDDEN_DEATH: "Sudden death" } as const;

function fightTitle(fight: FightView, total: number) {
  if (fight.isFinal) return "The Final";
  if (fight.isThirdPlace) return "Third place";
  return `Round ${fight.round} · Fight ${fight.step + 1} of ${total}`;
}

/** Both fighters of a fight, and which one (if any) belongs to this phone. */
function useFight() {
  const { mode, fighter } = useMine();
  const fight = currentFight(mode);
  if (!fight) return null;
  const a = fighterById(mode, fight.a);
  const b = fighterById(mode, fight.b);
  const roundFights = mode.fights.filter((entry) => entry.round === fight.round).length;
  return { mode, fight, a, b, mySide: sideOf(fight, fighter?.id), roundFights };
}

function NoFight() {
  return (
    <Screen center>
      <p className="text-center font-display text-2xl font-bold text-ink">Eyes on the TV</p>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// FACE_OFF
// ---------------------------------------------------------------------------

function Bettors({ ids }: { ids: readonly string[] }) {
  const { byId } = usePlayers();
  if (ids.length === 0) return null;
  return (
    <span className="flex -space-x-1.5">
      {ids.slice(0, 5).map((id) => {
        const player = byId(id);
        return player ? (
          <Avatar key={id} name={player.name} modelId={player.modelId} size="26px" className="ring-2 ring-surface" />
        ) : null;
      })}
    </span>
  );
}

function FighterButton({
  fighter,
  side,
  picked,
  mine,
  bettors,
  onPick,
}: {
  fighter: FighterView | null;
  side: Side;
  picked: boolean;
  mine: boolean;
  bettors: readonly string[];
  onPick: () => void;
}) {
  const { players } = usePlayers();
  const champion = fighter?.champion ?? null;
  return (
    <motion.button
      type="button"
      onClick={onPick}
      aria-pressed={picked}
      aria-label={`Bet on ${championName(champion)}`}
      className={`relative flex min-h-[8rem] w-full cursor-pointer items-center gap-3 rounded-3xl border-[3px] p-3 text-left transition-colors ${
        picked ? "border-punch bg-punch/12" : "border-edge bg-surface"
      }`}
      {...press}
    >
      <span
        className="grid size-24 shrink-0 place-items-center rounded-2xl"
        style={{ background: PLATE, boxShadow: `inset 0 -8px 0 0 var(${side === "A" ? "--teal" : "--gold"})` }}
      >
        {champion && <ChampionSilhouette champion={champion} className="size-20" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-display text-2xl font-bold leading-tight break-words text-ink">{championName(champion)}</span>
        <span className="text-sm font-semibold text-ink-dim">
          {mine ? "Your fighter" : ownerName(players, fighter)}
        </span>
        <span className="mt-1 flex min-h-[26px] items-center gap-2">
          <Bettors ids={bettors} />
        </span>
      </span>
      <AnimatePresence>
        {picked && (
          <motion.span
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: -6 }}
            exit={{ scale: 0 }}
            transition={SPRING.pop}
            className="absolute -top-3 right-3 rounded-full bg-punch px-3 py-1 font-display text-sm font-extrabold uppercase tracking-wider text-accent-ink shadow"
          >
            Your pick
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function FaceOffScreen() {
  const state = useFight();
  const { act, error } = useRoomAction();
  const { players } = usePlayers();
  const play = useSfx();
  const [optimistic, setOptimistic] = useState<Side | null>(null);
  useLastSecondsTicks(state !== null && state.fight.mine === null && optimistic === null);
  if (!state) return <NoFight />;
  const { fight, a, b, mySide, roundFights } = state;
  const picked = optimistic ?? fight.mine;
  const pick = (side: Side) => {
    if (side === picked) return;
    setOptimistic(side);
    play("betPlaced");
    buzz(15);
    void act(api.slopfight.play.placeBet, { fightId: fight.id, side }).then((ok) => {
      if (!ok) setOptimistic(null);
    });
  };
  return (
    <Screen center>
      <div className="flex flex-col items-center gap-1 text-center">
        <Kicker tone={fight.isFinal ? "gold" : "punch"}>{fightTitle(fight, roundFights)}</Kicker>
        <h2 className="font-display text-3xl font-bold text-ink">Who wins?</h2>
        <p className="text-base text-ink-dim">
          {picked ? "Change your pick until the bell" : `Pick the winner for +${betPoints(fight.isFinal)} points`}
        </p>
      </div>
      <ErrorBanner error={error} className="" />
      <div className="flex flex-col gap-2">
        <FighterButton fighter={a} side="A" picked={picked === "A"} mine={mySide === "A"} bettors={fight.bets.A} onPick={() => pick("A")} />
        <div className="text-center font-display text-xl font-black italic text-ink-dim" aria-hidden="true">
          VS
        </div>
        <FighterButton fighter={b} side="B" picked={picked === "B"} mine={mySide === "B"} bettors={fight.bets.B} onPick={() => pick("B")} />
      </div>
      <p className="text-center text-base text-ink-dim" aria-live="polite">
        {betsWaiting(players, fight.bets)}
      </p>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// FIGHT
// ---------------------------------------------------------------------------

/** A single one-shot timer. On resume or clock correction, skip every stale
 * hit and read the current health and Hype window directly from server time. */
function useSimClock(fight: FightView | null) {
  const { clockOffsetMs } = useRoom();
  const [ms, setMs] = useState<number | null>(null);
  const startsAt = fight?.startsAt;
  const schedule = useMemo(() => {
    if (!fight?.outcome || fight.decidedBySeed) return null;
    return fightSchedule(fight.outcome.healthTimeline, fight.hypeBeats, fight.outcome.endMs);
  }, [fight]);
  useLayoutEffect(() => {
    if (startsAt == null || !schedule) return;
    const localStart = startsAt - clockOffsetMs;
    const { times } = schedule;
    let timer: number | undefined;
    function resync() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now() - localStart;
      setMs(now);
      const next = times.find((t) => t > now);
      if (next !== undefined) timer = window.setTimeout(resync, Math.ceil(next - now));
    }
    resync();
    document.addEventListener("visibilitychange", resync);
    return () => {
      document.removeEventListener("visibilitychange", resync);
      window.clearTimeout(timer);
    };
  }, [schedule, startsAt, clockOffsetMs]);
  return { ms, over: !!schedule && ms !== null && ms >= schedule.verdictAt };
}

function HealthBar({
  name,
  health,
  max,
  side,
  mine,
}: {
  name: string;
  health: number;
  max: number;
  side: Side;
  mine: boolean;
}) {
  const pct = Math.max(0, Math.min(1, health / max)) * 100;
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const previous = useRef(health);
  const play = useSfx();
  useEffect(() => {
    const dropped = previous.current - health;
    previous.current = health;
    // A chunk off the bar: a jolt you can feel.
    if (dropped >= max * 0.06 && scope.current) {
      void animate(scope.current, { x: [0, -7, 6, -3, 0] }, { duration: 0.3 });
      if (mine) ambientBuzz(25);
      else play("tap", 0.2);
    }
  }, [health, max, mine, animate, scope, play]);
  const low = pct <= 25;
  return (
    <div ref={scope} className={`rounded-2xl p-3 ${mine ? "bg-punch/12 ring-[3px] ring-punch" : "bg-surface"}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-xl font-bold text-ink">{name}</span>
        <span className="shrink-0 font-mono text-base font-bold tabular-nums text-ink-dim">{Math.ceil(health)}</span>
      </div>
      <div className="relative h-7 overflow-hidden rounded-full bg-raised">
        {/* The ghost lags behind the bar, so a hit reads as a chunk crunching off. */}
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-ink/80 transition-[width] delay-200 duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${low ? "bg-fail" : side === "A" ? "bg-teal" : "bg-gold"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

type Cheer = "HIT" | "MISS" | "EARLY" | "LATE" | "PENDING" | "FAILED";
const FEEDBACK: Record<Cheer, string> = {
  HIT: `+${HYPE_POINTS} Hype!`,
  MISS: "Other side!",
  EARLY: "Too soon!",
  LATE: "Just missed!",
  PENDING: "…",
  FAILED: "Tap lost",
};

/** Both thumbs stay put. A short buzz and a flash mark the attacking side. */
function Hype({ fight, ms, a, b }: {
  fight: FightView;
  ms: number;
  a: FighterView | null;
  b: FighterView | null;
}) {
  const { run, clockOffsetMs } = useRoom();
  const play = useSfx();
  const [reply, setReply] = useState<{ beat: number; result: Cheer } | null>(null);
  const beat = fight.hypeBeats.findIndex(({ t }) => ms >= t - HYPE_READY_MS && ms < t + HYPE_WINDOW_MS + HYPE_FEEDBACK_MS);
  const cue = fight.hypeBeats[beat];
  const delta = cue ? ms - cue.t : 0;
  const answered = reply?.beat === beat ? reply.result : null;
  const ready = cue && delta < 0 && !answered;
  const lit = cue && delta >= 0 && delta < HYPE_WINDOW_MS && !answered ? cue.side : null;
  const feedback = answered ?? (cue && delta >= HYPE_WINDOW_MS ? "LATE" : null);
  const last = fight.hypeBeats.at(-1);
  const done = !last || (!cue && last.t + HYPE_WINDOW_MS <= ms);
  useEffect(() => {
    if (!lit) return;
    ambientBuzz(40);
    play("hype", 0.65);
  }, [lit, play]);

  // The progress stripe drains on the compositor between the two clock events.
  const stripe = useRef<HTMLSpanElement>(null);
  const opensAt = cue && fight.startsAt != null ? fight.startsAt + cue.t - clockOffsetMs : null;
  useLayoutEffect(() => {
    if (!lit || !stripe.current || opensAt === null) return;
    const animation = stripe.current.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: HYPE_WINDOW_MS, delay: opensAt - Date.now(), fill: "both" },
    );
    return () => animation.cancel();
  }, [lit, opensAt]);

  const tap = async (side: Side) => {
    if (!cue || (!ready && !lit) || opensAt === null || Date.now() >= opensAt + HYPE_WINDOW_MS) return;
    buzz(10);
    setReply({ beat, result: "PENDING" });
    try {
      const result = await run(api.slopfight.play.hype, { fightId: fight.id, beat, side });
      setReply((current) => current?.beat === beat ? { beat, result: result ?? "LATE" } : current);
      if (result === "HIT" && Date.now() < opensAt + HYPE_WINDOW_MS + HYPE_FEEDBACK_MS) {
        play("confirm");
        ambientBuzz([15, 40, 15]);
      }
    } catch {
      setReply((current) => current?.beat === beat ? { beat, result: "FAILED" } : current);
    }
  };

  if (done) {
    return <p className="my-auto text-center font-display text-2xl font-bold text-ink">Eyes on the fight!</p>;
  }
  const title = feedback ? FEEDBACK[feedback] : lit ? "Hype!" : ready ? "Get ready…" : "Tap the lit fighter";
  return (
    <div className="flex flex-1 flex-col justify-center gap-5 pb-5">
      <div className="text-center">
        <Kicker tone={lit === "B" ? "gold" : lit ? "teal" : "punch"}>
          <span className="block truncate">{lit ? championName((lit === "A" ? a : b)?.champion) : `Hype · +${HYPE_POINTS} per hit`}</span>
        </Kicker>
        <p
          aria-live="polite"
          className={`mt-1 font-display text-3xl font-black leading-tight ${answered === "HIT" ? "text-win" : "text-ink"}`}
        >
          {title}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["A", "B"] as const).map((side) => {
          const champion = (side === "A" ? a : b)?.champion;
          const active = lit === side;
          const tone = side === "A" ? "var(--teal)" : "var(--gold)";
          return (
            <motion.button
              key={side}
              type="button"
              aria-label={`Hype ${championName(champion)}${active ? " now" : ""}`}
              aria-disabled={!lit && !ready}
              onPointerDown={(event) => {
                if (event.button === 0 && event.isPrimary) void tap(side);
              }}
              onClick={(event) => {
                if (event.detail === 0) void tap(side);
              }}
              className="relative flex h-[clamp(10rem,30svh,16rem)] touch-manipulation select-none flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-[3px] font-display font-black"
              style={{
                borderColor: tone,
                background: active ? tone : "var(--surface)",
                boxShadow: active ? `0 0 32px color-mix(in srgb, ${tone} 60%, transparent)` : `0 6px 0 ${tone}`,
                color: active ? "var(--accent-ink)" : tone,
              }}
              animate={{ scale: active ? 1.045 : lit ? 0.93 : 1 }}
              transition={SPRING.press}
            >
              {champion && (
                <span className="grid size-[clamp(5rem,14svh,8rem)] place-items-center rounded-full" style={{ background: PLATE }}>
                  <ChampionSilhouette champion={champion} className="size-[88%]" />
                </span>
              )}
              <span className="line-clamp-2 w-full px-2 text-lg leading-tight break-words max-[350px]:text-base">{active ? "TAP!" : championName(champion)}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-2 origin-left bg-accent-ink"
                  ref={stripe}
                />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function Conferring({ coin }: { coin: boolean }) {
  return (
    <output className="flex flex-col items-center gap-3 py-6 text-center">
      <motion.span
        aria-hidden="true"
        className="grid size-20 place-items-center rounded-full bg-gold font-display text-3xl font-black text-accent-ink"
        animate={coin ? { rotateY: [0, 180, 360] } : { scale: [1, 1.08, 1] }}
        transition={{ duration: coin ? 0.9 : 1.2, repeat: Infinity, ease: "easeInOut" }}
      >
        {coin ? "?" : "…"}
      </motion.span>
      <p className="font-display text-2xl font-bold text-ink">
        {coin ? "The judges are flipping a coin" : "The judges are conferring"}
      </p>
    </output>
  );
}

export function FightScreen() {
  const state = useFight();
  const { ms, over } = useSimClock(state?.fight ?? null);
  if (!state) return <NoFight />;
  const { fight, a, b, mySide } = state;
  const outcome = fight.outcome;
  const nameA = championName(a?.champion);
  const nameB = championName(b?.champion);

  if (!outcome || fight.decidedBySeed) {
    return (
      <Screen center>
        <div className="text-center">
          <Kicker>{nameA} vs {nameB}</Kicker>
        </div>
        <Conferring coin={fight.decidedBySeed} />
      </Screen>
    );
  }

  // Mount health bars at the correct sample so a late join never simulates
  // a big hit from full health to the current level.
  if (ms === null) return <NoFight />;
  const health = healthAt(outcome.healthTimeline, ms, outcome.maxHealth);
  const winner = outcome.winner === "A" ? nameA : nameB;

  return (
    <Screen fill>
      <div className="flex flex-col gap-2 pt-1">
        <HealthBar name={nameA} health={health.A} max={outcome.maxHealth.A} side="A" mine={mySide === "A"} />
        <HealthBar name={nameB} health={health.B} max={outcome.maxHealth.B} side="B" mine={mySide === "B"} />
      </div>
      {over ? (
        <motion.div className="my-auto flex flex-col items-center gap-3 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Stamp tone={outcome.method === "DECISION" ? "gold" : "punch"} size="xl">
            {METHOD_LABEL[outcome.method]}
          </Stamp>
          <p className="font-display text-2xl font-bold text-ink">{winner} wins</p>
        </motion.div>
      ) : (
        <Hype key={fight.id} fight={fight} ms={ms} a={a} b={b} />
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// RESULT
// ---------------------------------------------------------------------------

const AWARD_LABEL = { WIN: "Your champion won", FINISH: "Finish bonus", BET: "Called it", HYPE: "Hype" } as const;

export function ResultScreen() {
  const state = useFight();
  const { view } = useRoom();
  const { players } = usePlayers();
  const play = useSfx();
  const meId = view.me?.playerId ?? null;
  const awards = (state?.fight.awards ?? []).filter((award) => award.playerId === meId);
  const earned = awards.reduce((sum, award) => sum + award.points, 0);
  const won = state?.fight.outcome && state.mySide === state.fight.outcome.winner;
  const cued = useRef(false);
  useEffect(() => {
    if (cued.current || !state?.fight.outcome) return;
    cued.current = true;
    if (earned > 0) {
      play("confirm");
      ambientBuzz(won ? [20, 60, 30] : 20);
    }
  }, [state?.fight.outcome, earned, won, play]);
  if (!state) return <NoFight />;
  const { fight, a, b, mySide } = state;
  const outcome = fight.outcome;
  if (!outcome) return <NoFight />;
  const winner = outcome.winner === "A" ? a : b;
  const score = players.find((player) => player.id === meId)?.score ?? 0;
  const lost = mySide !== null && !won;
  const bet = fight.mine;
  return (
    <Screen center>
      <div className="flex flex-col items-center gap-3 text-center">
        <Kicker tone={fight.isFinal ? "gold" : "punch"}>{won ? "You won the fight" : lost ? "Your champion lost" : "Result"}</Kicker>
        {winner?.champion && (
          <span className="grid size-28 place-items-center rounded-full" style={{ background: PLATE }}>
            <ChampionSilhouette champion={winner.champion} className="size-24" />
          </span>
        )}
        <h2 className="font-display text-3xl font-bold leading-tight text-ink">{championName(winner?.champion)} wins</h2>
        <Stamp tone={fight.decidedBySeed ? "gold" : outcome.method === "DECISION" ? "teal" : "punch"} size="lg">
          {fight.decidedBySeed ? "Coin flip" : METHOD_LABEL[outcome.method]}
        </Stamp>
      </div>
      <div className="rounded-3xl border-2 border-edge bg-surface p-4">
        {awards.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {awards.map((award) => (
              <li key={award.reason} className="flex items-center justify-between text-base font-semibold text-ink">
                <span>{AWARD_LABEL[award.reason]}</span>
                <span className="font-mono font-bold text-win">{formatDelta(award.points)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-center text-base font-semibold text-ink-dim">
            {bet && bet !== outcome.winner ? `You backed ${championName((bet === "A" ? a : b)?.champion)}. No points this time.` : "No points this fight."}
          </p>
        )}
        <div className="mt-3 flex items-baseline justify-between border-t border-edge pt-3">
          <span className="text-sm font-bold uppercase tracking-wider text-ink-dim">Your score</span>
          <span className="font-display text-3xl font-bold tabular-nums text-ink">{formatPoints(score)}</span>
        </div>
      </div>
    </Screen>
  );
}
