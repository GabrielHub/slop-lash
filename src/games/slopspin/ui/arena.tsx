"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type RefObject,
} from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { usePhaseCountdown } from "@/room/timer";
import { spinAudio } from "@/games/core/arcade-audio";
import { canSubscribe, useModeView, useRoom, useRoomAction } from "@/room/context";
import { counterWindow, nextReady, pressTime } from "../controls";
import { buzz, useReducedAfterMount, useStageFx } from "@/room/moment";
import { abilities, slots, type Slot } from "../abilities";
import {
  advanceBattle,
  startBattle,
  canMove,
  nearest,
  RIM,
  type Battle,
  type Impact,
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
import css from "./spin.module.css";

const empty: Input[] = [];
const durations = { basic: BASIC_MS, skill: SKILL_MS, ult: ULT_READY_MS };

function soundImpact({ kind, x }: Impact) {
  const pan = x / EXTENT;
  switch (kind) {
    case "rush":
    case "hook":
      spinAudio.play("surge", { pan, gain: 0.5, semitones: kind === "hook" ? -3 : 1 });
      break;
    case "comet":
    case "vortex":
      spinAudio.play("charge", { pan });
      break;
    case "out":
    case "burst":
      spinAudio.play("blast", { pan, gain: 0.77, semitones: kind === "out" ? -4 : 4 });
      break;
    case "ghost":
    case "shove":
      spinAudio.play("ghost", { pan, gain: 0.7, semitones: kind === "ghost" ? 4 : -3 });
      break;
    case "counter":
      spinAudio.play("parry", { pan });
      break;
    case "hit":
      spinAudio.play("clash", { pan, gain: 0.77, jitter: 2 });
      break;
    case "rail":
      break;
  }
}

export function Bowl({
  victor,
  events,
  seat,
  aim,
}: {
  victor?: number;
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
  const lastRelease = useRef(-1);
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
    // Phones first load the 3D chunk during the timed launch. Keep the pad
    // playable while it downloads, with the same coordinates and active aim.
    if (phone || !window.WebGL2RenderingContext) fallback();
    if (window.WebGL2RenderingContext) {
      void import("./scene")
        .then(({ createArena }) => {
          if (disposed) return;
          const canvas = document.createElement("canvas");
          parent.replaceChildren(canvas);
          renderer.current?.dispose();
          renderer.current = createArena(canvas, phone, victor);
          canvas.addEventListener("webglcontextlost", fallback, { once: true });
        })
        .catch(fallback);
    }
    return () => {
      disposed = true;
      renderer.current?.dispose();
      renderer.current = null;
      parent.replaceChildren();
    };
  }, [phone, victor]);

  useEffect(() => {
    lastSound.current = -1;
    lastRelease.current = -1;
  }, [phaseStartedAt]);

  useEffect(() => {
    const state = startBattle(launches, round, loadouts);
    if (victor !== undefined) {
      const hero = state.tops[victor];
      hero.x = hero.y = 0;
    }
    const staging =
      phase === "BATTLE"
        ? null
        : seats.map((id, i) =>
            victor !== undefined
              ? i === victor
                ? true
                : null
              : players.some((p) => p.id === id)
                ? ready[i]
                : null,
          );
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
      // A cast can be interrupted. Wait for the simulation to reach release
      // before playing its hit, even when the initiating packet arrived late.
      let big = false;
      if (!phone) {
        for (const top of state.tops) {
          const at = top.ultAt + ULT_DELAY_MS;
          if (
            !top.spin ||
            !top.ultAt ||
            at <= lastRelease.current ||
            state.at < at ||
            elapsed - at >= 160
          )
            continue;
          lastRelease.current = at;
          spinAudio.play("blast", { pan: top.x / EXTENT });
          big = true;
        }
      }
      // A single frame can contain a counter, a knockout and a collision.
      // Collect the whole beat and issue only one pulse per handset.
      const since = lastSound.current;
      let tapped = false;
      for (let i = state.impacts.length - 1; i >= 0; i--) {
        const hit = state.impacts[i];
        if (hit.at <= since || elapsed - hit.at >= 220) break;
        if (hit.kind === "rail") continue;
        if (
          phone &&
          (hit.kind === "rush" ||
            hit.kind === "hook" ||
            (hit.seat !== seat && state.tops[seat]?.struckAt !== hit.at))
        )
          continue;
        lastSound.current = Math.max(lastSound.current, hit.at);
        big ||=
          hit.kind === "counter" ||
          hit.kind === "out" ||
          (phone && (hit.kind === "comet" || hit.kind === "vortex" || hit.kind === "shove"));
        if (phone) tapped = true;
        else soundImpact(hit);
      }
      if (tapped) buzz(big ? [24, 25, 45] : 15);
      if (!phone && big && !reduced) fx.shake("soft");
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
    victor,
    aim,
  ]);
  return <div ref={host} className={css.canvas} aria-hidden="true" />;
}

function directionalAim(x: number, y: number, power = 1) {
  const distance = Math.hypot(x, y);
  if (distance < 0.001) return { x: 0, y: -power };
  return { x: (x / distance) * power, y: (y / distance) * power };
}

/** Match the order and symbols on the three phone pads, even for seats
 * on the right. A lit pad is usable now, including after a guard or cast. */
function ChargeLights({
  top,
  at,
  defend,
}: {
  top: Battle["tops"][number];
  at: number;
  defend: boolean;
}) {
  return (
    <div className={css.lights}>
      {slots.map((slot) => {
        const ready = canMove(top, at, slot);
        const spent = slot === "ult" && (!!top.ultAt || at + ULT_DELAY_MS > BATTLE_MS);
        const progress = 1 - (nextReady(top, slot) - at) / durations[slot];
        const action = top.loadout[slot];
        return (
          <span
            key={slot}
            data-slot={slot}
            data-ready={ready}
            data-spent={spent}
            data-defend={slot === "skill" && defend}
            aria-label={abilities[action].name + (ready ? " ready" : " unavailable")}
          >
            <i style={{ width: (spent ? 0 : Math.min(1, Math.max(0, progress))) * 100 + "%" }} />
            {spent ? <b>×</b> : <AbilityIcon name={action} />}
          </span>
        );
      })}
    </div>
  );
}

function Stage({ events, state, at }: { events: Input[]; state: Battle; at: number }) {
  const {
    view: { room, players, me },
  } = useRoom();
  const { seats, ready, launches } = useModeView("SLOPSPIN");
  const aim = useRef<Vector | null>(null);
  const building = room.phase === "BUILD";
  const staging = room.phase !== "BATTLE";
  const open = !staging && at >= OPEN_RIM_MS;
  const { remaining, untimed } = usePhaseCountdown();
  // Keep simultaneous casts in seat order. Each fuse belongs to its own
  // player and disappears immediately if the cast is interrupted.
  const casts = state.over
    ? []
    : state.tops.flatMap((top, seat) =>
        top.spin && top.ultAt && at - top.ultAt < ULT_DELAY_MS + 490 ? [seat] : [],
      );
  const cue = state.impacts.findLast(
    (e) =>
      (e.kind === "out" && at - e.at < 950) ||
      (e.kind === "counter" && at - e.at < 700) ||
      (e.kind === "shove" && at - e.at < 750),
  );
  const caster = cue && players.find((p) => p.id === seats[cue.seat]);
  const call = building
    ? "Choose on your phone"
    : staging
      ? "Launch now"
      : state.over
        ? at >= BATTLE_MS
          ? "Time!"
          : "Knockout!"
        : cue?.kind === "out"
          ? "Knocked out!"
          : cue?.kind === "shove"
            ? "Ghost hit!"
            : cue
              ? "Counter!"
              : at < 800
                ? "Go!"
                : at >= ULT_READY_MS && at < ULT_READY_MS + 850
                  ? "Ults ready"
                  : open
                    ? "Rim open!"
                    : at >= OPEN_RIM_MS - 3000
                      ? "Rim opens in " + Math.ceil((OPEN_RIM_MS - at) / 1000)
                      : "";
  return (
    <section className={css.stage} data-film={casts.length > 0}>
      <Bowl events={events} seat={-1} aim={aim} />
      <div className={css.clock} data-host={!!me?.isHost}>
        <span>{building ? "Build" : `Round ${room.round}/${room.totalRounds}`}</span>
        {!untimed && <strong data-urgent={remaining <= 5}>{remaining}</strong>}
      </div>
      {casts.length > 0 ? (
        <div className={css.headline} data-multiple={casts.length > 1}>
          {casts.map((seat) => {
            const { ultAt, loadout } = state.tops[seat];
            const progress = Math.min(1, (at - ultAt) / ULT_DELAY_MS);
            return (
              <div key={seat} style={{ color: COLORS[seat] }}>
                <span className={css.label}>{players.find((p) => p.id === seats[seat])?.name}</span>
                <h2 className={css.call}>{abilities[loadout.ult].name}</h2>
                <div className={css.fuse}>
                  <i style={{ width: progress * 100 + "%" }} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        call && (
          <div className={css.headline} style={{ color: cue ? COLORS[cue.seat] : undefined }}>
            {caster && !state.over && <span className={css.label}>{caster.name}</span>}
            <h2 className={css.call} data-danger={open && !cue}>
              {call}
            </h2>
          </div>
        )
      )}
      <div className={css.track}>
        {players.map((p, idx) => {
          const i = seats.indexOf(p.id);
          const top = state.tops[i];
          if (!top) return null;
          const out = !staging && !top.spin;
          const defend = !staging && counterWindow(state, i, at);
          return (
            <div
              className={css.racer}
              key={p.id}
              data-seat={idx}
              data-out={out}
              data-defend={defend}
              style={{ "--team": COLORS[i] } as React.CSSProperties}
            >
              <div className={css.id}>
                <b>{i + 1}</b>
                <strong className={css.name}>{p.name}</strong>
                <span aria-label={p.score + " wins"}>★ {p.score}</span>
              </div>
              {staging || out ? (
                <b className={css.status}>
                  {staging
                    ? ready[i]
                      ? "Locked in"
                      : building
                        ? "Choosing"
                        : "Aiming"
                    : !launches[i]
                      ? "Missed launch"
                      : state.over || at + GHOST_DELAY_MS > BATTLE_MS
                        ? "Out"
                        : top.ghost
                          ? "Pulse armed"
                          : canMove(top, at, { x: 0, y: 0 })
                            ? "Ghost ready"
                            : "Ghost in " + Math.ceil((top.nextGhost - at) / 1000)}
                </b>
              ) : (
                <>
                  <div className={css.spin}>
                    <div className={css.bar}>
                      <div style={{ width: top.spin + "%" }} />
                    </div>
                    <b>{top.spin}%</b>
                  </div>
                  <ChargeLights top={top} at={at} defend={defend} />
                  {defend && <b className={css.guard}>Counter now</b>}
                </>
              )}
            </div>
          );
        })}
      </div>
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
    clockOffsetMs,
  } = useRoom();
  const { ready, launches } = useModeView("SLOPSPIN");
  const { act, pending, error } = useRoomAction();
  const aim = useRef<Vector | null>(null);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [power, setPower] = useState(0);
  const top = state.tops[mine];
  const defend = counterWindow(state, mine, at);
  const lastDefend = useRef(false);
  useEffect(() => {
    if (defend && !lastDefend.current && !document.hidden) buzz([38, 24, 38]);
    lastDefend.current = defend;
  }, [defend]);
  const [queued, setQueued] = useState<{ slot: Slot; due: number; phase: number } | null>(null);
  const releaseQueue = useEffectEvent(() => {
    if (!queued) return;
    setQueued(null);
    const now = Date.now() + clockOffsetMs - room.phaseStartedAt;
    if (
      queued.phase === room.phaseGeneration &&
      !document.hidden &&
      room.phase === "BATTLE" &&
      top &&
      now >= queued.due &&
      now - queued.due < 140
    )
      send(queued.slot, now);
  });
  useEffect(() => {
    if (!queued) return;
    const delay = queued.due + room.phaseStartedAt - clockOffsetMs - Date.now();
    const timer = window.setTimeout(releaseQueue, Math.max(0, delay + 4));
    const cancel = () => {
      window.clearTimeout(timer);
      setQueued(null);
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [queued, room.phaseStartedAt, clockOffsetMs]);
  // Distinct recharge pulses let players stay on the TV. Don't buzz for
  // the opening unlock, reconnects or a clock jump across old events.
  const previous = useRef(at);
  useEffect(() => {
    const last = previous.current;
    previous.current = at;
    if (!top || defend || queued || state.over || at - last > 500 || at <= last || document.hidden)
      return;
    if (!top.spin) {
      if (last < top.nextGhost && at >= top.nextGhost && canMove(top, at, { x: 0, y: 0 })) buzz(24);
    } else if (last < ULT_READY_MS && at >= ULT_READY_MS && canMove(top, at, "ult"))
      buzz([55, 45, 55]);
    else if (
      top.nextSkill >= SKILL_MS &&
      last < top.nextSkill &&
      at >= top.nextSkill &&
      canMove(top, at, "skill")
    )
      buzz([15, 40, 15]);
  }, [at, state.over, top, defend, queued]);
  if (!top) return null;
  const launch = room.phase === "LAUNCH";
  const locked = launch && ready[mine];
  const done = !launch && state.over;
  const out = !launch && !top.spin;
  const ghost = out && !!launches[mine] && !done;
  const available = !syncing && !pending && !done;
  const canAim = available && (launch ? !locked : ghost && canMove(top, at, { x: 0, y: 0 }));
  function send(move: Move, when = at) {
    if (!available || (!launch && !canMove(top, when, move))) return;
    buzz(move === "ult" ? 42 : move === "skill" ? 26 : 15);
    void act(api.slopspin.play.steer, {
      gameId: room.id,
      generation: room.phaseGeneration,
      aim: move,
    });
  }
  function tap(slot: Slot) {
    if (!available || queued) return;
    const due = pressTime(top, slot, at);
    if (due === null) return;
    if (due === at) send(slot);
    else {
      buzz(8);
      setQueued({ slot, due, phase: room.phaseGeneration });
    }
  }
  function reset() {
    origin.current = null;
    aim.current = null;
    setPower(0);
  }
  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    if (origin.current?.id === event.pointerId) reset();
  }
  function drag(e: PointerEvent<HTMLButtonElement>, release: boolean) {
    const start = origin.current;
    if (!start || start.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (((e.clientX - rect.left) * 2) / rect.width - 1) * EXTENT;
    const y = (((e.clientY - rect.top) * 2) / rect.height - 1) * EXTENT;
    if (ghost) {
      const scale = Math.min(1, (RIM - 1) / (Math.hypot(x, y) || 1));
      const target = { x: x * scale, y: y * scale };
      aim.current = target;
      if (release) {
        reset();
        send(target);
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
      const charge = vector ? Math.round(Math.hypot(vector.x, vector.y) * 100) : 0;
      if (charge === 100 && power !== 100) buzz(28);
      setPower(charge);
    }
  }
  const casting = top.ultAt > 0 && at < top.ultAt + ULT_DELAY_MS;
  const shoves = ghost
    ? state.impacts.filter((e) => e.seat === mine && e.kind === "shove" && at - e.at < 1050).length
    : 0;
  const target = !launch && !out && !done ? nearest(state, top) : null;
  const title = launch
    ? locked
      ? "Locked in"
      : power
        ? power + "% power"
        : "Swipe to launch"
    : done
      ? "Round over"
      : defend
        ? "Counter now!"
        : queued
          ? abilities[top.loadout[queued.slot]].name + " queued"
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
                    : at >= ULT_READY_MS && canMove(top, at, "ult")
                      ? "Ult ready!"
                      : target
                        ? "Target P" + (state.tops.indexOf(target) + 1)
                        : "Ready";
  const hint = launch
    ? locked
      ? "Waiting for the other tops"
      : power === 100
        ? "Full power · Release to launch"
        : "Swipe farther for full power"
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
              ? "Drag to aim · Release to shove"
              : at + GHOST_DELAY_MS > BATTLE_MS
                ? "Final clash"
                : "Pulse in " + Math.max(1, Math.ceil((top.nextGhost - at) / 1000)) + "s"
        : out
          ? "Back next round"
          : casting
            ? "Ultimate charging"
            : defend
              ? "Middle pad to reflect the hit"
              : at >= OPEN_RIM_MS
                ? "Knock rivals over the red rim"
                : "Tap when your TV lights turn on";
  function ability(slot: Slot) {
    const id = top.loadout[slot];
    const spent = slot === "ult" && !!top.ultAt;
    const wait = nextReady(top, slot) - at;
    const enabled = canMove(top, at, slot);
    return (
      <button
        key={slot}
        type="button"
        aria-label={slot + " · " + abilities[id].name}
        data-slot={slot}
        data-ready={enabled}
        data-defend={slot === "skill" && defend}
        data-queued={queued?.slot === slot}
        disabled={!available || !!queued || pressTime(top, slot, at) === null}
        onPointerDown={(e) => {
          if (e.button === 0 && e.isPrimary) tap(slot);
        }}
        onClick={(e) => {
          if (e.detail === 0) tap(slot);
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
          {queued?.slot === slot
            ? "Queued"
            : spent
              ? casting
                ? "Active"
                : "Used"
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
      <div className={css.identity}>
        <b>P{mine + 1}</b>
        <strong>{launch ? "Your top" : ghost ? "Knocked out" : top.spin + "% spin"}</strong>
      </div>
      <h2 className={css.call} aria-live={title.startsWith("Target") ? "off" : "polite"}>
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
          if (ghost) drag(e, false);
        }}
        onPointerMove={(e) => drag(e, false)}
        onPointerUp={(e) => drag(e, true)}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
        onClick={(e) => {
          if (e.detail === 0) send(launch ? directionalAim(-top.x, -top.y) : { x: 0, y: 0 });
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {bowl}
      </button>
      {((launch && !locked) || ghost) && (
        <button
          type="button"
          className={css.quick}
          disabled={!canAim}
          onClick={() => send(ghost ? { x: 0, y: 0 } : directionalAim(-top.x, -top.y, 0.75))}
        >
          <b>{ghost ? "Pulse center" : "Quick launch"}</b>
          <span>{!ghost ? "Center · 75% power" : canAim ? "Ready" : "Recharging"}</span>
        </button>
      )}
      {!launch && !out && <div className={css.skills}>{slots.map(ability)}</div>}
      <p className={css.hint} role="status">
        {error || (syncing ? "Syncing…" : hint)}
      </p>
    </section>
  );
}

// The shared room countdown paints at 250 ms, nearly half a counter window.
// Only redraw the battle HUD on a faster cadence. The bowl uses its own RAF.
function watchBattle(notify: () => void) {
  const timer = window.setInterval(notify, 50);
  return () => window.clearInterval(timer);
}
function idle() {
  return () => {};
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
  const now = useSyncExternalStore(
    room.phase === "BATTLE" ? watchBattle : idle,
    () =>
      room.phase === "BATTLE" ? Math.floor((Date.now() + context.clockOffsetMs) / 50) * 50 : 0,
    () => context.hydrationNow ?? room.phaseStartedAt,
  );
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
