"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { useModeView, usePlayers, useRoom, useRoomAction } from "@/room/context";
import { buzz } from "@/room/moment/buzz";
import { FULL_HEAT, OPENING_MS, PRESSURE_STEP } from "../constants";
import {
  champion,
  defender,
  opposite,
  perfectOnly,
  receiver,
  teamNames,
  type Side,
} from "../rally";
import { useContact } from "./use-contact";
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

function feelLane(lane: Side) {
  buzz(lane ? [14, 30, 14] : 16);
}

function ReadPad() {
  const { room } = useRoom().view;
  const { prediction, match } = useModeView("SLOPSERVE");
  const { byId } = usePlayers();
  const team = match.teams[opposite(match.turn)];
  const { act, pending, error } = useRoomAction();
  function read(lane: Side) {
    if (prediction !== null || pending) return;
    feelLane(lane);
    void act(api.slopserve.play.read, {
      gameId: room.id,
      phaseGeneration: room.phaseGeneration,
      aim: lane,
    });
  }
  return (
    <div className={s.read}>
      <strong>{prediction === null ? "Where will it land?" : "Lane covered"}</strong>
      <div role="group" aria-label="Read the return">
        {([0, 1] as const).map((lane) => (
          <button
            key={lane}
            type="button"
            disabled={prediction !== null || pending}
            onPointerDown={(event) => {
              if (event.isPrimary && event.button === 0) read(lane);
            }}
            onClick={(event) => {
              if (event.detail === 0) read(lane);
            }}
            aria-pressed={prediction === lane}
          >
            <span aria-hidden="true">{lane === 0 ? "↙" : "↘"}</span>
            {lane === 0 ? "Guess left" : "Guess right"}
            {team.players.length > 1 && <small>{byId(team.players[lane])?.name}</small>}
          </button>
        ))}
      </div>
      <p role="status">
        {error ??
          (prediction === null
            ? room.step >= PRESSURE_STEP - 1
              ? "A good read buys extra time"
              : "Read it right for time + Heat"
            : "Locked · Watch the TV")}
      </p>
    </div>
  );
}

// Give a held direction a wider margin so a small thumb wobble cannot flip the lane.
function direction(dx: number, previous: Side | null): Side | null {
  const lane = dx < 0 ? 0 : 1;
  return Math.abs(dx) >= (previous === lane ? 14 : 32) ? lane : null;
}

function SwingPad({
  mine,
  aim,
  onSteer,
  onSwing,
}: {
  mine: boolean;
  aim: Side;
  onSteer: (lane: Side | null) => void;
  onSwing: (lane?: Side) => void;
}) {
  const {
    view: { room, me },
    clockOffsetMs,
  } = useRoom();
  const { match } = useModeView("SLOPSERVE");
  const { phase, phaseStartedAt } = room;
  const serving = phase === "SERVE";
  const flying = phase === "RALLY";
  const { ready, at } = useContact(mine, true);
  const [hold, setHold] = useState<{ id: number; x: number; lane: Side | null } | null>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const hot = match.teams[match.turn].heat === FULL_HEAT;
  const shot = serving ? "Serve" : hot ? "Smash" : "Swing";
  const teamRead = match.read && match.teams[match.turn].players.some((id) => id === me?.playerId);

  function releaseHold(event: React.PointerEvent<HTMLButtonElement>) {
    if (hold?.id !== event.pointerId) return;
    setHold(null);
    onSteer(null);
  }

  useLayoutEffect(() => {
    if (!mine || !flying) return;
    const elapsed = Date.now() + clockOffsetMs - phaseStartedAt;
    const animation = ring.current?.animate(
      [{ transform: "scale(1.46)" }, { transform: "scale(1)" }],
      {
        duration: at,
        delay: -elapsed,
        fill: "both",
      },
    );
    return () => animation?.cancel();
  }, [clockOffsetMs, phaseStartedAt, at, flying, mine]);

  return (
    <button
      type="button"
      className={s.pad}
      data-ready={ready}
      data-power={flying && (hot || perfectOnly(room.step, match))}
      data-lane={hold ? aim : undefined}
      disabled={!mine || (serving && !ready)}
      aria-label={mine ? shot : "Waiting for the ball"}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        if (ready) {
          onSwing();
          return;
        }
        // Start a backswing before the window. A regular tap or flick at
        // contact still fires instantly. Steering lasts for one shot only.
        event.currentTarget.setPointerCapture(event.pointerId);
        setHold({ id: event.pointerId, x: event.clientX, lane: null });
        feelLane(aim);
      }}
      onPointerMove={(event) => {
        if (hold?.id !== event.pointerId) return;
        const lane = direction(event.clientX - hold.x, hold.lane);
        if (lane === hold.lane) return;
        if (!ready) {
          if (lane === null) buzz(7);
          else feelLane(lane);
        }
        setHold({ ...hold, lane });
        onSteer(lane);
      }}
      onPointerUp={(event) => {
        if (hold?.id !== event.pointerId) return;
        releaseHold(event);
        onSwing(direction(event.clientX - hold.x, hold.lane) ?? aim);
      }}
      onPointerCancel={releaseHold}
      onLostPointerCapture={releaseHold}
      onClick={(event) => {
        if (event.detail === 0) onSwing();
      }}
    >
      <span className={s.target}>
        {mine && flying && <span aria-hidden="true" className={s.ring} ref={ring} />}
        <span className={s.seam} />
        <strong>
          {hold
            ? ready
              ? "Release"
              : "Hold"
            : ready
              ? shot
              : mine
                ? "Ready"
                : phase === "POINT"
                  ? "Point"
                  : "Wait"}
        </strong>
        {mine && (
          <span>
            {hold
              ? aim === 0
                ? "↖ Left"
                : "Right ↗"
              : ready
                ? "Now!"
                : flying
                  ? "Hold to steer"
                  : "Get set"}
          </span>
        )}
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
  const [steer, setSteer] = useState<{ generation: number; lane: Side } | null>(null);
  const [lockedLane, setLockedLane] = useState<Side | null>(null);
  const side: Side = match.teams[0].players.some((id) => id === me?.playerId) ? 0 : 1;
  const team = match.teams[side];
  const opponent = match.teams[opposite(side)];
  // Auto targets the open lane, involving both partners in doubles. A deliberate
  // choice stays put until the player taps that same lane to release it.
  const aim =
    steer?.generation === room.phaseGeneration
      ? steer.lane
      : (lockedLane ?? opposite(opponent.lane));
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
          : team.heat === FULL_HEAT
            ? "Smash ready"
            : "Your return"
      : reading
        ? "Read the return"
        : `${byId(player)?.name ?? "Rival"} ${room.phase === "SERVE" ? "serves" : "returns"}`;

  function swing(lane = aim) {
    if (!mine || pending) return;
    if (
      room.phase === "SERVE" &&
      team.points + opponent.points === 0 &&
      Date.now() + clockOffsetMs < room.phaseStartedAt + OPENING_MS
    )
      return;
    buzz(team.heat === FULL_HEAT ? [18, 23, 35] : 16);
    void act(api.slopserve.play.swing, {
      gameId: room.id,
      aim: lane,
      phaseGeneration: room.phaseGeneration,
    });
  }

  useEffect(() => {
    if (point) buzz(side === match.turn ? 55 : [15, 35, 25]);
    else if (reading) buzz([14, 65, 14]);
  }, [side, point, match.turn, reading]);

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
          {reading ? (
            <ReadPad />
          ) : (
            <SwingPad
              key={room.phaseGeneration}
              mine={mine}
              aim={aim}
              onSwing={swing}
              onSteer={(lane) =>
                setSteer(lane === null ? null : { generation: room.phaseGeneration, lane })
              }
            />
          )}
          {!reading && (
            <>
              <p className="text-center text-sm" role="status">
                {error ??
                  (mine && room.phase === "RALLY"
                    ? perfectOnly(room.step, match)
                      ? "Perfect only · Hit on green"
                      : "Drag to aim · Release on green"
                    : lockedLane === null
                      ? "Auto aim · Tap a lane to lock"
                      : "Aim locked · Tap again for auto")}
              </p>
              <div className={s.aim} role="group" aria-label="Aim your shot">
                {([0, 1] as const).map((lane) => (
                  <button
                    type="button"
                    key={lane}
                    aria-pressed={aim === lane}
                    onClick={() => {
                      feelLane(lane);
                      setLockedLane(lockedLane === lane ? null : lane);
                    }}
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
            </>
          )}
          <MotionSwitch onSwing={swing} />
        </>
      )}
    </main>
  );
}
