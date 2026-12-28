import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { useModeView, useRoom } from "@/room/context";
import { buzz } from "@/room/moment";
import { usePhaseCountdown } from "@/room/timer";
import { HOLD_REFRESH_MS } from "../constants";
import { cables, type Power, type Rig } from "../rig";
import { colors, Field } from "./field";
import css from "./haul.module.css";

function arrowLabel(angle: number) {
  if (angle === 0) return "right";
  if (Math.abs(angle) === 180) return "left";
  return (angle < 0 ? "up " : "down ") + (Math.abs(angle) < 90 ? "right" : "left");
}

function useWinch(enabled: boolean) {
  const {
    view: { room },
    capability,
  } = useRoom();
  const { seats } = useModeView("SLOPHAUL");
  const [power, setPower] = useState<Power>(0);
  const [failed, setFailed] = useState(false);
  const held = useRef<Power>(0);
  const pointerRef = useRef<number | null>(null);
  const repeat = useRef(0);
  const winch = useMutation(api.slophaul.play.winch);
  const gameId = room.id;
  const generation = room.phaseGeneration;
  const send = useCallback(
    (power: Power) => {
      if (!capability || capability === "fixture") return;
      void winch({ gameId, generation, capability, power }).catch(() => setFailed(true));
    },
    [winch, gameId, generation, capability],
  );

  // Releasing is never blocked by an outstanding pull. Losing focus, capture
  // or the seat releases too, even if the browser swallows pointerup.
  const release = useCallback(() => {
    pointerRef.current = null;
    if (!held.current) return;
    held.current = 0;
    window.clearInterval(repeat.current);
    send(0);
    setPower(0);
  }, [send]);
  // The previous button loses focus *after* pointerdown on its neighbour.
  // A late blur or capture event must never brake the new command.
  const releasePad = (value: Power) => {
    if (held.current === value) release();
  };
  const press = useCallback(
    (next: Power) => {
      if (!enabled || held.current === next) return;
      window.clearInterval(repeat.current);
      held.current = next;
      setPower(next);
      setFailed(false);
      send(next);
      buzz(next === 1 ? 25 : next === -1 ? [12, 24, 12] : 9);
      if (next) repeat.current = window.setInterval(() => send(next), HOLD_REFRESH_MS);
    },
    [send, enabled],
  );
  useEffect(() => {
    const hide = () => {
      if (document.hidden) release();
    };
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
      document.removeEventListener("visibilitychange", hide);
      release();
    };
  }, [release, enabled, seats.length]);
  return { power, press, releasePad, release, pointerRef, failed };
}

function Arrow({ angle }: { angle: number }) {
  return (
    <svg viewBox="-32 -32 64 64" className={css.arrow} aria-hidden="true">
      <path
        transform={`rotate(${angle})`}
        d="M-25-8H4L-4-17L6-26L29 0L6 26L-4 17L4 8H-25Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Controls({ snapshot, syncing }: { snapshot: Rig; syncing: boolean }) {
  const {
    view: { me, room },
  } = useRoom();
  const { seats } = useModeView("SLOPHAUL");
  const seat = me?.playerId ? seats.indexOf(me.playerId) : -1;
  const unit = cables(seats.length)[seat];
  const { remaining, expired } = usePhaseCountdown();
  const enabled = !!unit && !syncing && !expired && !snapshot.delivered;
  const { power, press, releasePad, release, pointerRef, failed } = useWinch(enabled);
  const direction = unit ? (Math.atan2(unit.y, unit.x) * 180) / Math.PI : 0;
  const label = arrowLabel(direction);
  const opposite = arrowLabel(direction > 0 ? direction - 180 : direction + 180);
  const steer = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== event.pointerId) return;
    // Slide through neutral in either direction. Hysteresis keeps an
    // unsteady thumb from chattering the winch at the edge of the brake.
    const pads = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - pads.left - pads.width / 2;
    if (Math.abs(x) <= 16) press(0);
    else if (Math.abs(x) > (event.type === "pointerdown" ? 18 : 22)) press(x < 0 ? 1 : -1);
  };
  const stopPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current === event.pointerId) release();
  };
  return (
    <section className={css.phone} style={{ "--cable": colors[seat] } as CSSProperties}>
      <header className={css.console}>
        <span className={css.index}>{seat + 1}</span>
        <div>
          <small>
            Cable {seat + 1} · {room.round}/{room.totalRounds}
          </small>
          <strong>{me?.name}</strong>
        </div>
        <span className={css.time} data-urgent={remaining <= 5}>
          {remaining}s
        </span>
      </header>
      <div className={css.preview}>
        <Field snapshot={snapshot} ids={seats} seat={seat} />
      </div>
      <div className={css.indicator} aria-live="polite">
        <span data-active={power !== 0} />
        {failed
          ? "Signal lost · try again"
          : syncing
            ? "Connecting…"
            : expired
              ? "Time!"
              : power === 1
                ? "Pulling"
                : power === -1
                  ? "Easing out"
                  : "Brakes on"}
      </div>
      <div
        className={css.pads}
        data-braked={power === 0}
        onPointerDown={(event) => {
          if (!enabled || !event.isPrimary || event.button !== 0 || pointerRef.current !== null)
            return;
          pointerRef.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          steer(event);
        }}
        onPointerMove={steer}
        onPointerUp={stopPointer}
        onPointerCancel={stopPointer}
        onLostPointerCapture={stopPointer}
        onContextMenu={(event) => event.preventDefault()}
      >
        {([1, -1] as const).map((value) => {
          const pull = value === 1;
          const text = pull ? "Pull" : "Ease out";
          const stop = () => releasePad(value);
          return (
            <button
              key={value}
              type="button"
              disabled={!enabled}
              className={css.pad}
              aria-label={`${text} · ${pull ? label : opposite}`}
              aria-pressed={power === value}
              onKeyDown={(event) => {
                if (event.key === " " || event.key === "Enter") {
                  event.preventDefault();
                  if (!event.repeat) press(value);
                }
              }}
              onKeyUp={(event) => {
                if (event.key === " " || event.key === "Enter") {
                  event.preventDefault();
                  stop();
                }
              }}
              onBlur={stop}
              onClick={(event) => {
                if (event.detail === 0 && !power) {
                  press(value);
                  window.setTimeout(stop, 250);
                }
              }}
            >
              <Arrow angle={direction + (pull ? 0 : 180)} />
              <b>{text}</b>
            </button>
          );
        })}
      </div>
      <p className={css.hint}>
        {power ? "Slide to switch · Center to brake" : "Hold to move · Let go to land"}
      </p>
    </section>
  );
}
