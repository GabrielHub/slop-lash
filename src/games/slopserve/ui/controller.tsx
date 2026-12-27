"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { useModeView, usePlayers, useRoom, useRoomAction } from "@/room/context";
import { buzz } from "@/room/moment/buzz";
import { FULL_HEAT, OPENING_MS } from "../constants";
import {
  champion,
  contactWindow,
  defender,
  opposite,
  receiver,
  teamNames,
  type Side,
} from "../rally";
import { MotionSwitch } from "./motion";
import s from "./serve.module.css";

export function ControllerLobby() {
  const { me } = useRoom().view;
  const { match } = useModeView("SLOPSERVE");
  const [practice, setPractice] = useState(0);
  const side = match.teams.findIndex((team) => team.players.some((id) => id === me?.playerId));
  return (
    <div className="text-center">
      <p className="mb-4 font-display text-xl font-extrabold">
        {practice ? `Swing detected ×${practice}` : `Team ${teamNames[side]}`}
      </p>
      <MotionSwitch
        onSwing={() => {
          setPractice((n) => n + 1);
          buzz(20);
        }}
      />
    </div>
  );
}

function ReadPad() {
  const { room } = useRoom().view;
  const { prediction } = useModeView("SLOPSERVE");
  const { act, pending, error } = useRoomAction();
  return (
    <div className={s.read}>
      <strong>Where will it land?</strong>
      <div role="group" aria-label="Read the return">
        {([0, 1] as const).map((lane) => (
          <button
            key={lane}
            type="button"
            disabled={prediction !== null || pending}
            onClick={() => {
              buzz(12);
              void act(api.slopserve.play.read, {
                gameId: room.id,
                phaseGeneration: room.phaseGeneration,
                aim: lane,
              });
            }}
            aria-pressed={prediction === lane}
          >
            <span aria-hidden="true">{lane === 0 ? "↙" : "↘"}</span>
            {lane === 0 ? "Guess left" : "Guess right"}
          </button>
        ))}
      </div>
      <p role="status">
        {error ?? (prediction === null ? "Correct guess = more time + Heat" : "Prediction locked")}
      </p>
    </div>
  );
}

function SwingPad({ mine, onSwing }: { mine: boolean; onSwing: () => void }) {
  const {
    view: { room, me },
    clockOffsetMs,
    live,
  } = useRoom();
  const { match } = useModeView("SLOPSERVE");
  const { phase, phaseGeneration, phaseStartedAt, step } = room;
  const serving = phase === "SERVE";
  const flying = phase === "RALLY";
  const [readyFor, setReadyFor] = useState(-1);
  const ring = useRef<HTMLSpanElement>(null);
  const opening = serving && match.teams.every((team) => team.points === 0);
  const ready = mine && (readyFor === phaseGeneration || (serving && !opening));
  const hot = match.teams[match.turn].heat === FULL_HEAT;
  const shot = serving ? "Serve" : hot ? "Smash" : "Swing";
  const early = contactWindow(step, match).early;
  const teamRead = match.read && match.teams[match.turn].players.some((id) => id === me?.playerId);

  useLayoutEffect(() => {
    if (!mine) return;
    const elapsed = Date.now() + clockOffsetMs - phaseStartedAt;
    const delay = (serving ? (opening ? OPENING_MS : 0) : match.flightMs - early) - elapsed;
    const pulse = window.setTimeout(
      () => {
        setReadyFor(phaseGeneration);
        if (live && flying && delay > 0) buzz(24);
      },
      Math.max(0, delay),
    );
    const animation = flying
      ? ring.current?.animate([{ transform: "scale(1.46)" }, { transform: "scale(1)" }], {
          duration: match.flightMs,
          delay: -elapsed,
          fill: "both",
        })
      : null;
    return () => {
      window.clearTimeout(pulse);
      animation?.cancel();
    };
  }, [
    clockOffsetMs,
    phaseStartedAt,
    phaseGeneration,
    early,
    match.flightMs,
    flying,
    serving,
    opening,
    live,
    mine,
  ]);

  return (
    <button
      type="button"
      className={s.pad}
      data-ready={ready}
      data-power={hot && flying}
      disabled={!mine || (opening && !ready)}
      aria-label={mine ? shot : "Waiting for the ball"}
      onPointerDown={(event) => {
        if (event.button === 0 && event.isPrimary) onSwing();
      }}
      onClick={(event) => {
        if (event.detail === 0) onSwing();
      }}
    >
      <span className={s.target}>
        {mine && flying && <span aria-hidden="true" className={s.ring} ref={ring} />}
        <span className={s.seam} />
        <strong>{ready ? shot : mine ? "Ready" : phase === "POINT" ? "Point" : "Wait"}</strong>
        {mine && <span>{ready ? "Now!" : flying ? "Match the rings" : "Get set"}</span>}
        {!mine && phase === "RALLY" && <span>{teamRead ? "Good read!" : "Pick your aim"}</span>}
      </span>
    </button>
  );
}

export function Controller() {
  const {
    view: { room, me },
    clockOffsetMs,
  } = useRoom();
  const { match } = useModeView("SLOPSERVE");
  const { byId } = usePlayers();
  const { act, error, pending } = useRoomAction();
  const [lockedLane, setLockedLane] = useState<Side | null>(null);
  const side: Side = match.teams[0].players.some((id) => id === me?.playerId) ? 0 : 1;
  const team = match.teams[side];
  const opponent = match.teams[opposite(side)];
  // Auto targets the open lane, involving both partners in doubles. A deliberate
  // choice stays put until the player taps that same lane to release it.
  const aim = lockedLane ?? opposite(opponent.lane);
  const player = receiver(match);
  const mine = (room.phase === "RALLY" || room.phase === "SERVE") && player === me?.playerId;
  const reading = room.phase === "RALLY" && defender(match) === me?.playerId;
  const point = room.phase === "POINT";
  const final = room.status === "FINISHED";
  const wins = champion(match);
  const winner = wins < 0 ? "Match ended" : wins === side ? "You win!" : teamNames[wins] + " wins";
  const notice = point
    ? match.turn !== side
      ? "Your point!"
      : match.miss === "early"
        ? "Too early"
        : "Too late"
    : mine
      ? room.phase === "SERVE"
        ? "Your serve"
        : match.read
          ? "Good read!"
          : "Your return"
      : reading
        ? "Read the return"
        : `${byId(player)?.name ?? "Rival"} ${room.phase === "SERVE" ? "serves" : "returns"}`;

  function swing() {
    if (!mine || pending) return;
    if (
      room.phase === "SERVE" &&
      team.points + opponent.points === 0 &&
      Date.now() + clockOffsetMs < room.phaseStartedAt + OPENING_MS
    )
      return;
    buzz(15);
    void act(api.slopserve.play.swing, {
      gameId: room.id,
      aim,
      phaseGeneration: room.phaseGeneration,
    });
  }

  useEffect(() => {
    if (point) buzz(side === match.turn ? 55 : [15, 35, 25]);
  }, [side, point, match.turn]);

  return (
    <main className={s.phone} data-side={side}>
      <div className={s.phoneHeader}>
        <strong>
          {teamNames[side]} · {team.points} – {opponent.points}
        </strong>
        <span aria-label={`Heat ${team.heat} of ${FULL_HEAT}`}>
          {team.heat === FULL_HEAT ? "Smash" : "Heat"}
          {Array.from({ length: FULL_HEAT }, (_, i) => (
            <i key={i} data-lit={i < team.heat} />
          ))}
        </span>
      </div>
      {final ? (
        <div className="my-auto text-center">
          <h1 className={s.notice}>{winner}</h1>
          <p className="mt-2">Longest rally · {match.longest} shots</p>
        </div>
      ) : (
        <>
          <h1 className={s.notice} role="status">
            {notice}
          </h1>
          {reading ? <ReadPad /> : <SwingPad mine={mine} onSwing={swing} />}
          <p className="text-center text-sm" role="status">
            {error ??
              (lockedLane === null
                ? "Auto aim · Tap a lane to lock"
                : "Aim locked · Tap again for auto")}
          </p>
          <div className={s.aim} role="group" aria-label="Aim your shot">
            {([0, 1] as const).map((lane) => (
              <button
                type="button"
                key={lane}
                aria-pressed={aim === lane}
                onClick={() => setLockedLane(lockedLane === lane ? null : lane)}
              >
                {lane === 0 ? "↖ Left" : "Right ↗"}
                <small>
                  {opponent.players.length > 1
                    ? byId(opponent.players[lane])?.name
                    : opponent.lane === lane
                      ? "Down the line"
                      : "Stretch"}
                </small>
              </button>
            ))}
          </div>
          <MotionSwitch onSwing={swing} />
        </>
      )}
    </main>
  );
}
