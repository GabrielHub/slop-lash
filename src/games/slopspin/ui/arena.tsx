"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { playSound } from "@/lib/sounds";
import { canSubscribe, useModeView, useRoom, useRoomAction, useServerClock } from "@/room/context";
import { buzz, useReducedAfterMount, useStageFx } from "@/room/moment";
import { abilities, slots, type Slot } from "../abilities";
import {
  advanceBattle,
  startBattle,
  canMove,
  RIM,
  type Battle,
  type Input,
  type Move,
  type Vector,
} from "../battle";
import {
  BASIC_MS,
  BATTLE_MS,
  GHOST_DELAY_MS,
  OPEN_RIM_MS,
  SKILL_MS,
  ULT_DELAY_MS,
  ULT_READY_MS,
} from "../constants";
import { COLORS, EXTENT, flatArena } from "./draw";
import { AbilityIcon, Build } from "./loadout";
import { TopIcon } from "./top-icon";
import css from "./spin.module.css";

const empty: Input[] = [];
const durations = { basic: BASIC_MS, skill: SKILL_MS, ult: ULT_READY_MS };

function Bowl({
  events,
  seat,
  aim,
}: {
  events: Input[];
  seat: number;
  aim: RefObject<Vector | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof flatArena> | null>(null);
  const {
    live,
    view: { room, players },
    clockOffsetMs,
  } = useRoom();
  const { round, phaseStartedAt, phase } = room;
  const { launches, ready, seats, loadouts } = useModeView("SLOPSPIN");
  const fx = useStageFx();
  const reduced = useReducedAfterMount();
  const lastSound = useRef(-1);
  const phone = seat >= 0;

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    let disposed = false;
    function fallback() {
      if (disposed || !parent) return;
      renderer.current?.dispose();
      const canvas = document.createElement("canvas");
      canvas.className = css.flat;
      parent.replaceChildren(canvas);
      renderer.current = flatArena(canvas);
    }
    void import("./scene")
      .then(({ createArena }) => {
        if (disposed) return;
        const canvas = document.createElement("canvas");
        parent.replaceChildren(canvas);
        renderer.current = createArena(canvas, phone);
        canvas.addEventListener("webglcontextlost", fallback, { once: true });
      })
      .catch(fallback);
    return () => {
      disposed = true;
      renderer.current?.dispose();
      renderer.current = null;
      parent.replaceChildren();
    };
  }, [phone]);

  useEffect(() => {
    lastSound.current = -1;
  }, [phaseStartedAt]);

  useEffect(() => {
    const state = startBattle(launches, round, loadouts);
    const staging =
      phase === "BATTLE"
        ? null
        : seats.map((id, i) => (players.some((p) => p.id === id) ? ready[i] : null));
    let frame = 0,
      lastDraw = -Infinity;
    function render(now: number) {
      frame = requestAnimationFrame(render);
      if (!renderer.current || now - lastDraw < 16) return;
      lastDraw = now;
      const elapsed = Math.max(0, Date.now() + clockOffsetMs - phaseStartedAt);
      if (!staging) advanceBattle(state, events, elapsed);
      renderer.current.draw(
        state,
        elapsed,
        staging,
        seat,
        aim.current ?? (staging ? launches[seat] : null),
        reduced,
      );
      if (!live || staging) return;
      const hit = state.impacts.findLast(
        (e) =>
          e.kind !== "rail" &&
          e.kind !== "rush" &&
          e.kind !== "hook" &&
          (!phone || e.seat === seat || state.tops[seat]?.struckAt === e.at),
      );
      if (!hit || hit.at <= lastSound.current || elapsed - hit.at >= 220) return;
      lastSound.current = hit.at;
      const ult = hit.kind === "comet" || hit.kind === "vortex";
      const big = ult || hit.kind === "counter" || hit.kind === "out";
      if (phone) {
        buzz(big || hit.kind === "shove" ? [24, 25, 45] : 15);
        return;
      }
      const pan = hit.x / EXTENT;
      if (ult) playSound("all-in", { gain: 0.8, pan });
      playSound("stamp-slam", {
        gain: big ? 0.85 : 0.4,
        semitones: big ? -5 : 6,
        pan,
        delay: ult ? ULT_DELAY_MS / 1000 : 0,
      });
      if (big && !reduced) fx.shake("soft");
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [
    players,
    seats,
    events,
    seat,
    clockOffsetMs,
    live,
    reduced,
    fx,
    phone,
    launches,
    loadouts,
    ready,
    phase,
    phaseStartedAt,
    round,
    aim,
  ]);
  return <div ref={host} className={css.canvas} aria-hidden="true" />;
}

function directionalAim(x: number, y: number, power = 1) {
  const distance = Math.hypot(x, y);
  if (distance < 0.001) return { x: 0, y: -power };
  return { x: (x / distance) * power, y: (y / distance) * power };
}

function Stage({ events, state, at }: { events: Input[]; state: Battle; at: number }) {
  const {
    view: { room, players },
  } = useRoom();
  const { seats, ready, launches } = useModeView("SLOPSPIN");
  const aim = useRef<Vector | null>(null);
  const building = room.phase === "BUILD";
  const staging = room.phase !== "BATTLE";
  const open = !staging && at >= OPEN_RIM_MS;
  const cast = state.impacts.findLast(
    (e) =>
      (e.kind === "vortex" || e.kind === "comet") &&
      state.tops[e.seat].spin > 0 &&
      at - e.at < ULT_DELAY_MS + 490,
  );
  const ghost = state.impacts.findLast(
    (e) => e.kind === "ghost" && at - e.at < GHOST_DELAY_MS + 300,
  );
  const counter = state.impacts.findLast((e) => e.kind === "counter" && at - e.at < 600);
  const feature = cast ?? ghost ?? counter;
  const caster = feature && players.find((p) => p.id === seats[feature.seat]);
  const call = building
    ? "Build your top"
    : staging
      ? "Swipe to launch"
      : state.over
        ? at >= BATTLE_MS
          ? "Time!"
          : "Knockout"
        : cast
          ? cast.kind
          : ghost
            ? "Ghost pulse"
            : counter
              ? "Counter!"
              : open
                ? "Ring out!"
                : "Battle";
  return (
    <section className={css.stage} data-film={!!cast && !state.over}>
      <Bowl events={events} seat={-1} aim={aim} />
      <div className={css.headline} style={{ color: feature ? COLORS[feature.seat] : undefined }}>
        {caster && !state.over && <span className={css.label}>{caster.name}</span>}
        <h2 className={css.call} data-danger={open && !feature}>
          {call}
        </h2>
      </div>
      <div className={css.track}>
        {players.map((p, idx) => {
          const i = seats.indexOf(p.id);
          const top = state.tops[i];
          if (!top) return null;
          const status = staging
            ? ready[i]
              ? "Locked in"
              : building
                ? "Choosing"
                : "Aiming"
            : !top.spin
              ? launches[i]
                ? "Ghost"
                : "Missed launch"
              : top.spin + "% spin";
          return (
            <div
              className={css.racer}
              key={p.id}
              data-seat={idx}
              data-count={players.length}
              data-out={!staging && !top.spin}
              style={{ color: COLORS[i] }}
            >
              <TopIcon seat={i} />
              <div className={css.label}>
                P{i + 1} · {p.score} {p.score === 1 ? "win" : "wins"}
              </div>
              <strong className={css.name}>{p.name}</strong>
              <div className={css.bar}>
                <div style={{ width: (staging ? (ready[i] ? 100 : 0) : top.spin) + "%" }} />
              </div>
              <b>{status}</b>
              {!staging && top.spin > 0 && (
                <div className={css.ultBadge} data-ready={at >= ULT_READY_MS && !top.ultAt}>
                  {abilities[top.loadout.ult].name} ·{" "}
                  {top.ultAt
                    ? "Used"
                    : at >= ULT_READY_MS
                      ? "Ready"
                      : Math.ceil((ULT_READY_MS - at) / 1000) + "s"}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {staging && (
        <p className={css.instructions}>
          {building ? "Pick a Basic, Skill and Ult on your phone" : "Longer swipe, more spin"}
        </p>
      )}
    </section>
  );
}

function Pad({
  mine,
  state,
  at,
  events,
  syncing,
}: {
  mine: number;
  state: Battle;
  at: number;
  events: Input[];
  syncing: boolean;
}) {
  const {
    view: { room },
  } = useRoom();
  const { ready, launches } = useModeView("SLOPSPIN");
  const { act, pending, error } = useRoomAction();
  const aim = useRef<Vector | null>(null);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [power, setPower] = useState(0);
  const top = state.tops[mine];
  if (!top) return null;
  const launch = room.phase === "LAUNCH";
  const locked = launch && ready[mine];
  const done = !launch && state.over;
  const out = !launch && !top.spin;
  const ghost = out && !!launches[mine] && !done;
  const available = !syncing && !pending && !done;
  const canAim = available && (launch ? !locked : ghost && canMove(top, at, { x: 0, y: 0 }));
  function send(move: Move) {
    if (!available || (!launch && !canMove(top, at, move))) return;
    buzz(18);
    void act(api.slopspin.play.steer, {
      gameId: room.id,
      generation: room.phaseGeneration,
      aim: move,
    });
  }
  function reset() {
    origin.current = null;
    aim.current = null;
    setPower(0);
  }
  function drag(e: PointerEvent<HTMLButtonElement>, release: boolean) {
    const start = origin.current;
    if (!start || start.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (((e.clientX - rect.left) * 2) / rect.width - 1) * EXTENT;
    const y = (((e.clientY - rect.top) * 2) / rect.height - 1) * EXTENT;
    if (ghost) {
      if (release) {
        const scale = Math.min(1, (RIM - 1) / (Math.hypot(x, y) || 1));
        reset();
        send({ x: x * scale, y: y * scale });
      }
      return;
    }
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    const distance = Math.hypot(dx, dy);
    const vector =
      distance > 10
        ? directionalAim(dx, dy, Math.min(1, Math.max(0.15, distance / (0.32 * rect.width))))
        : null;
    if (release) {
      reset();
      send(vector ?? directionalAim(x - top.x, y - top.y, 0.75));
    } else {
      aim.current = vector;
      setPower(vector ? Math.round(Math.hypot(vector.x, vector.y) * 100) : 0);
    }
  }
  const casting = top.ultAt > 0 && at < top.ultAt + ULT_DELAY_MS;
  const shoves = ghost
    ? state.impacts.filter((e) => e.seat === mine && e.kind === "shove" && at - e.at < 1050).length
    : 0;
  const title = launch
    ? locked
      ? "Locked in"
      : power
        ? power + "% power"
        : "Swipe to launch"
    : done
      ? "Round over"
      : ghost
        ? "Ghost pulse"
        : out
          ? "Missed launch"
          : casting
            ? abilities[top.loadout.ult].name
            : top.guardUntil > at
              ? "Counter up"
              : at >= OPEN_RIM_MS
                ? "Rim open"
                : "Time your hits";
  const hint = launch
    ? locked
      ? "Waiting for the other tops"
      : "Swipe farther for more spin"
    : done
      ? "Results incoming"
      : ghost
        ? shoves
          ? shoves === 1
            ? "You shoved a top!"
            : `You shoved ${shoves} tops!`
          : top.ghost
            ? "Pulse armed"
            : canAim
              ? "Tap the ring to shove nearby tops"
              : at + GHOST_DELAY_MS > BATTLE_MS
                ? "Final clash"
                : "Pulse in " + Math.max(1, Math.ceil((top.nextGhost - at) / 1000)) + "s"
        : out
          ? "Back next round"
          : casting
            ? "Ultimate charging"
            : at >= OPEN_RIM_MS
              ? "Knock rivals over the red rim"
              : "Your top targets the nearest rival";
  const readyTimes = { basic: top.nextBasic, skill: top.nextSkill, ult: ULT_READY_MS };
  function ability(slot: Slot) {
    const id = top.loadout[slot];
    const spent = slot === "ult" && !!top.ultAt;
    const wait = readyTimes[slot] - at;
    const enabled = canMove(top, at, slot);
    return (
      <button
        key={slot}
        type="button"
        aria-label={slot + " · " + abilities[id].name}
        data-slot={slot}
        data-ready={enabled}
        disabled={!available || !enabled}
        onPointerDown={(e) => {
          if (e.button === 0 && e.isPrimary) send(slot);
        }}
        onClick={(e) => {
          if (e.detail === 0) send(slot);
        }}
      >
        <i
          style={{
            height: (spent ? 0 : 100 * Math.max(0, Math.min(1, 1 - wait / durations[slot]))) + "%",
          }}
        />
        <span>{slot}</span>
        <AbilityIcon name={id} />
        <b>{abilities[id].name}</b>
        <small>
          {spent
            ? "Used"
            : wait > 0
              ? (Math.ceil(wait / 100) / 10).toFixed(1) + "s"
              : enabled
                ? "Ready"
                : slot === "ult" && at + ULT_DELAY_MS > BATTLE_MS
                  ? "Too late"
                  : "Wait"}
        </small>
      </button>
    );
  }
  const bowl = <Bowl seat={mine} events={events} aim={aim} />;
  return (
    <section className={css.phone} data-launch={launch || out} style={{ color: COLORS[mine] }}>
      <div className={css.label}>
        P{mine + 1} · {launch ? "Your top" : ghost ? "Knocked out" : top.spin + "% spin"}
      </div>
      <h2 className={css.call} aria-live="polite">
        {title}
      </h2>
      <button
        type="button"
        className={css.pad}
        aria-label={
          launch ? "Launch toward the center" : ghost ? "Place ghost pulse" : "Battle arena"
        }
        disabled={!canAim}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerMove={(e) => drag(e, false)}
        onPointerUp={(e) => drag(e, true)}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
        onClick={(e) => {
          if (e.detail === 0) send(launch ? directionalAim(-top.x, -top.y) : { x: 0, y: 0 });
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {bowl}
      </button>
      {!launch && !out && <div className={css.skills}>{slots.map(ability)}</div>}
      <p className={css.hint} role="status">
        {error || (syncing ? "Syncing…" : hint)}
      </p>
    </section>
  );
}

export function Arena({ phone }: { phone: boolean }) {
  const context = useRoom();
  const { room, me } = context.view;
  const { seats, events: fixture, launches, loadouts } = useModeView("SLOPSPIN");
  const live = room.phase === "BATTLE" && canSubscribe(context);
  const feed = useQuery(
    api.slopspin.play.events,
    live ? { gameId: room.id, generation: room.phaseGeneration, roomCode: room.code } : "skip",
  );
  const events = live ? (feed ?? empty) : fixture;
  const mine = me?.playerId ? seats.indexOf(me.playerId) : -1;
  const now = useServerClock((t) => (room.phase === "BATTLE" ? t : 0));
  if (room.phase === "BUILD" && phone) return <Build seat={mine} />;
  const at =
    room.phase !== "BATTLE"
      ? 0
      : Math.max(0, now - room.phaseStartedAt, live ? (events.at(-1)?.at ?? 0) : 0);
  const state = advanceBattle(startBattle(launches, room.round, loadouts), events, at);
  return phone ? (
    <Pad mine={mine} state={state} at={at} events={events} syncing={live && !feed} />
  ) : (
    <Stage state={state} events={events} at={at} />
  );
}
