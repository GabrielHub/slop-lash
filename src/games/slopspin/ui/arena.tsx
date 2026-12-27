"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { playSound } from "@/lib/sounds";
import { canSubscribe, useModeView, useRoom, useRoomAction, useServerNow } from "@/room/context";
import { buzz, useReducedAfterMount, useStageFx } from "@/room/moment";
import { advanceBattle, startBattle, type Input, type Vector } from "../battle";
import { DASH_MS, OPEN_RIM_MS } from "../constants";
import { bowl, COLORS, drawBattle, EXTENT } from "./draw";
import css from "./spin.module.css";

function useBowl(phone: boolean, events: Input[], seat: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const floor = useRef<HTMLCanvasElement | null>(null);
  const aimRef = useRef<Vector | null>(null);
  const {
    live,
    view: { room, players },
    clockOffsetMs,
  } = useRoom();
  const { round, phaseStartedAt, phase } = room;
  const { launches, ready, seats } = useModeView("SLOPSPIN");
  const fx = useStageFx();
  const reduced = useReducedAfterMount();
  const lastSound = useRef(-1);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const resize = new ResizeObserver(() => {
      const width = Math.min(1800, Math.round(node.clientWidth * window.devicePixelRatio));
      if (!width || (width === node.width && floor.current)) return;
      node.width = node.height = width;
      floor.current = bowl(width);
    });
    resize.observe(node);
    return () => resize.disconnect();
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const state = startBattle(launches, round);
    const staging =
      phase === "LAUNCH"
        ? seats.map((id, i) => (players.some((player) => player.id === id) ? ready[i] : null))
        : null;
    let frame = 0;
    function render() {
      frame = requestAnimationFrame(render);
      if (!floor.current || !ctx) return;
      const elapsed = Math.max(0, Date.now() + clockOffsetMs - phaseStartedAt);
      if (phase === "BATTLE") advanceBattle(state, events, elapsed);
      drawBattle(
        ctx,
        floor.current,
        state,
        elapsed,
        staging,
        seat,
        aimRef.current ?? (staging ? launches[seat] : null),
        reduced,
      );
      if (!live || phone || phase !== "BATTLE") return;
      const hit = state.impacts.findLast((e) => e.kind === "hit" || e.kind === "out");
      if (hit && hit.at > lastSound.current && elapsed - hit.at < 170) {
        lastSound.current = hit.at;
        const out = hit.kind === "out";
        playSound("stamp-slam", {
          gain: out ? 0.85 : 0.42,
          semitones: out ? -4 : 6,
          pan: hit.x / EXTENT,
        });
        if (out && !reduced) fx.shake("soft");
      }
    }
    render();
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
    ready,
    phase,
    phaseStartedAt,
    round,
  ]);
  return { canvas, aimRef };
}

function directionalAim(x: number, y: number, power = 1): Vector {
  const distance = Math.hypot(x, y);
  if (distance < 0.001) return { x: 0, y: -power };
  return { x: (x / distance) * power, y: (y / distance) * power };
}

function Field({
  phone,
  events,
  liveFeed = false,
  syncing = false,
}: {
  phone: boolean;
  events: Input[];
  liveFeed?: boolean;
  syncing?: boolean;
}) {
  const {
    view: { room, players, me },
    clockOffsetMs,
  } = useRoom();
  const { seats, launches, ready } = useModeView("SLOPSPIN");
  const { act, pending, error } = useRoomAction();
  const mine = phone && me?.playerId ? seats.indexOf(me.playerId) : -1;
  const { canvas, aimRef } = useBowl(phone, events, mine);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [power, setPower] = useState(0);
  const launching = room.phase === "LAUNCH";
  // A live input can arrive a fraction of a second before the shared HUD
  // clock catches up. Apply it immediately so a second dash can't sneak in.
  const at = Math.max(
    0,
    useServerNow() - room.phaseStartedAt,
    liveFeed ? (events.at(-1)?.at ?? 0) : 0,
  );
  const simulate = (ms: number) =>
    advanceBattle(startBattle(launches, room.round), events, launching ? 0 : ms);
  const state = simulate(at);
  const top = state.tops[mine];
  const open = !launching && at >= OPEN_RIM_MS;
  const locked = launching && ready[mine];
  const waiting = !launching && (syncing || !top?.spin || state.over || at < top.nextDash);
  const active = phone && !pending && !locked && !waiting;
  const done = !launching && state.over;
  const knockedOut = done && state.tops.filter((t) => t.spin > 0).length < 2;
  const out = !launching && !top?.spin;

  function send(vector: Vector) {
    if (!active) return;
    buzz(18);
    void act(api.slopspin.play.steer, {
      gameId: room.id,
      generation: room.phaseGeneration,
      aim: vector,
    });
  }

  function drag(e: PointerEvent<HTMLButtonElement>, release: boolean) {
    const start = origin.current;
    if (!start || start.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const distance = Math.hypot(dx, dy);
    let vector: Vector | null = null;
    if (distance > 10) {
      const strength = Math.max(0.15, Math.min(1, distance / (0.32 * rect.width)));
      vector = directionalAim(dx, dy, strength);
    } else if (release) {
      // A tap targets a point in the bowl from the top's current position.
      const current = simulate(Date.now() + clockOffsetMs - room.phaseStartedAt).tops[mine];
      const x = ((2 * (e.clientX - rect.left)) / rect.width - 1) * EXTENT;
      const y = ((2 * (e.clientY - rect.top)) / rect.height - 1) * EXTENT;
      vector = directionalAim(x - current.x, y - current.y, 0.75);
    }
    if (release) {
      resetDrag();
      if (vector) send(vector);
    } else {
      aimRef.current = vector;
      if (launching) setPower(vector ? Math.round(Math.hypot(vector.x, vector.y) * 100) : 0);
    }
  }

  function resetDrag() {
    aimRef.current = null;
    origin.current = null;
    setPower(0);
  }

  const field = <canvas className={css.canvas} ref={canvas} aria-hidden="true" />;
  if (!phone) {
    return (
      <section className={css.stage}>
        <h2 className={css.call} data-danger={open}>
          {launching
            ? "Swipe to launch"
            : done
              ? knockedOut
                ? "Knockout"
                : "Time!"
              : open
                ? "Ring-out zone"
                : "Dash into a rival"}
        </h2>
        <div className={css.track}>
          <div className={css.stageBowl}>{field}</div>
          {players.map((player, slot) => {
            const i = seats.indexOf(player.id);
            const spin = state.tops[i].spin;
            return (
              <div
                key={player.id}
                className={css.racer}
                style={{ color: COLORS[i] }}
                data-seat={slot}
                data-count={players.length}
              >
                <div className={css.label}>
                  P{i + 1} · {player.score} {player.score === 1 ? "win" : "wins"}
                </div>
                <strong className={css.name}>{player.name}</strong>
                <div className={css.bar}>
                  <div style={{ width: (launching ? (ready[i] ? 100 : 0) : spin) + "%" }} />
                </div>
                <b>
                  {launching ? (ready[i] ? "Locked in" : "Aiming") : spin ? spin + "% spin" : "Out"}
                </b>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const title = launching
    ? locked
      ? "Locked in"
      : power
        ? power + "% power"
        : "Swipe to launch"
    : out
      ? "You're out"
      : done
        ? knockedOut
          ? "Last spinning!"
          : "Time!"
        : waiting
          ? "Charging…"
          : "Swipe to dash";
  const hint = launching
    ? locked
      ? "Waiting for the other tops"
      : "Swipe far for more spin, or tap a target."
    : done
      ? "Round over."
      : out
        ? room.round === room.totalRounds
          ? "Watch the final clash."
          : "Back in the next round."
        : open
          ? "Hit a rival over the red rim!"
          : "Tap a rival or swipe in any direction.";
  return (
    <section className={css.phone} style={{ color: COLORS[mine] }}>
      <div className={css.label}>
        P{mine + 1} · {launching ? "Your top" : top.spin + "% spin"}
      </div>
      <h2 className={css.call} aria-live="polite">
        {title}
      </h2>
      <button
        type="button"
        className={css.pad}
        aria-label={launching ? "Launch toward the center" : "Dash toward the center"}
        disabled={!active}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerMove={(e) => drag(e, false)}
        onPointerUp={(e) => drag(e, true)}
        onLostPointerCapture={resetDrag}
        onPointerCancel={resetDrag}
        onClick={(e) => {
          if (e.detail === 0) send(directionalAim(-top.x, -top.y));
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {field}
      </button>
      {!launching && !out && !done && (
        <div className={css.cooldown}>
          <div style={{ width: Math.min(100, 100 * (1 - (top.nextDash - at) / DASH_MS)) + "%" }} />
        </div>
      )}
      <p data-danger={open && !out} className={css.hint}>
        {error || hint}
      </p>
    </section>
  );
}

function LiveArena({ phone }: { phone: boolean }) {
  const {
    view: { room },
  } = useRoom();
  const events = useQuery(api.slopspin.play.events, {
    gameId: room.id,
    generation: room.phaseGeneration,
    roomCode: room.code,
  });
  return <Field phone={phone} events={events ?? []} liveFeed syncing={events === undefined} />;
}

export function Arena({ phone }: { phone: boolean }) {
  const room = useRoom();
  const { events } = useModeView("SLOPSPIN");
  return room.view.room.phase === "BATTLE" && canSubscribe(room) ? (
    <LiveArena phone={phone} />
  ) : (
    <Field phone={phone} events={events} />
  );
}
