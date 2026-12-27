"use client";

import { useLayoutEffect, useRef } from "react";
import { useModeView, usePlayers, useRoom } from "@/room/context";
import { useReducedAfterMount } from "@/room/moment/use-reduced";
import { FULL_HEAT, GAME_POINT } from "../constants";
import { champion, contactWindow, opposite, receiver, teamNames, type Side } from "../rally";
import { Stadium } from "./stadium";
import s from "./serve.module.css";

const colors = ["#ff8778", "#5dfff1"];
const scale = [1.16, 0.86];
const ground = [574, 242];
const baseline = (side: number, lane: number) => 640 + (lane === 1 ? 1 : -1) * (side ? 157 : 295);

/** Palm-sized characters with a mirrored racket hand, sun visors and high tops. */
function Athlete({
  side,
  lane,
  name,
  active,
  strike,
}: {
  side: number;
  lane: number;
  name: string;
  active: boolean;
  strike: boolean;
}) {
  return (
    <g
      className={s.runner}
      style={{ transform: `translate(${baseline(side, lane)}px, ${ground[side]}px)` }}
    >
      <g transform={`scale(${scale[side]})`} color={colors[side]}>
        <ellipse rx="53" ry="11" fill="#071931" opacity=".45" />
        {active && <ellipse rx="58" ry="15" fill="none" stroke="#e3ff68" strokeWidth="4" />}
        <g
          transform={lane ? "scale(-1 1)" : undefined}
          stroke="#0e1931"
          strokeWidth="4"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M-11-30 -24-21 -21-6H-9L-6-15 8-24 16-9 30-9 24-24 9-37Z" fill="#e49765" />
          <path d="M-25-12 -34-8 -34-1H-8V-13ZM14-12 16-1H39L37-9 29-14Z" fill="#fff9db" />
          <path d="M-21-45 -24-24H-5L-2-29 6-22H27L16-44Z" fill="#353372" />
          <path d="M-19-62 -36-47 -37-35Q-34-28-26-34L-23-42 -13-45" fill="#ffc293" />
          <path d="M-10-70 -30-58 -22-43 -17-47 -18-37H20L16-56 -1-72Z" fill="currentColor" />
          <path d="M-15-47 11-55" stroke="#ffffe7" strokeWidth="5" />
          <g className={strike ? s.swipe : undefined}>
            <path d="M18-58 32-43 46-50" fill="none" strokeWidth="16" />
            <path d="M18-58 32-43 46-50" stroke="#ffc293" strokeWidth="9" fill="none" />
            <path d="M43-45 60-72" strokeWidth="8" />
            <ellipse
              transform="rotate(26 67 -82)"
              cx="67"
              cy="-82"
              rx="15"
              ry="21"
              fill="#274b63"
            />
            <path
              d="M59-92 77-81M55-84 73-73M57-74 69-99M65-67 78-93"
              stroke="#cffeff"
              strokeWidth="1.8"
            />
            <ellipse
              transform="rotate(26 67 -82)"
              cx="67"
              cy="-82"
              rx="15"
              ry="21"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
            />
          </g>
          <rect x="-21" y="-98" width="45" height="37" rx="16" fill="#ffbf89" />
          {side === 1 ? (
            <path d="M-19-85 21-85 19-74H6L3-81 1-74H-14Z" fill="#224778" />
          ) : (
            <path d="M-23-88H23L18-69 7-65 -17-67 -24-76Z" fill="#462849" />
          )}
          <path d="M-26-88Q-25-113-4-112 18-114 25-93L36-92 38-86Z" fill="currentColor" />
          <path d="M-18-96H18" stroke="#fff9db" strokeWidth="5" />
        </g>
        <g transform="translate(0 34)">
          <rect
            x="-83"
            y="-16"
            width="166"
            height="32"
            rx="8"
            fill={active ? "#e3ff68" : "#11203f"}
          />
          <text y="7" fontSize="21" fontWeight="800" fill={active ? "#11203f" : "#fff"}>
            {Array.from(name).length > 8 ? Array.from(name).slice(0, 7).join("") + "…" : name}
          </text>
        </g>
      </g>
    </g>
  );
}

/** Project one server-timed shot over the net and bounce once before contact. */
function Ball() {
  const { match } = useModeView("SLOPSERVE");
  const {
    view: { room },
    clockOffsetMs,
  } = useRoom();
  const { flightMs, turn, teams, shot } = match;
  const group = useRef<SVGGElement>(null);
  const reduced = useReducedAfterMount();
  const smash = shot === "smash";
  const flying = room.phase === "RALLY";
  const nearLane = teams[0].lane;
  const farLane = teams[1].lane;

  useLayoutEffect(() => {
    if (!group.current) return;
    const [shadow, target, ...trail] = Array.from(group.current.children);
    const from = opposite(turn);
    const x = (side: Side) => {
      const lane = side === 0 ? nearLane : farLane;
      return baseline(side, lane) + (lane ? -1 : 1) * scale[side] * 68;
    };
    const end = x(turn);
    const hand = (side: Side) => ground[side] - scale[side] * 81;
    const opensAt = flying ? 1 - contactWindow(room.step).early / flightMs : 1;
    let frame: number;
    const point = (progress: number) => {
      // Finish the bounce before a legal return can launch the next shot.
      // Ease into the strings over the last quarter of travel, leaving a
      // little motion until the timing ring closes on perfect contact.
      const travel = Math.min(1, progress / opensAt);
      const approach = Math.max(0, (travel - 0.75) * 4);
      const eased = travel + 0.25 * approach ** 2 * (1 - approach);
      const p = 0.95 * eased + 0.05 * progress;
      // Perspective compresses the far service box. Half a flight reaches the net.
      const depth = p / (p + (1 - p) * (turn === 0 ? 1.86 : 1 / 1.86));
      const cx = x(from) + (end - x(from)) * depth;
      const y = ground[from] + (ground[turn] - ground[from]) * depth;
      const height =
        p < 0.75
          ? (1 - p / 0.75) * (ground[from] - hand(from)) +
            Math.sin((Math.PI * p) / 0.75) * (smash ? 77 : 115)
          : (ground[turn] - hand(turn)) * Math.sin((p - 0.75) * Math.PI * 2);
      return { cx, cy: y - height, y };
    };
    const draw = () => {
      const time = Date.now() + clockOffsetMs - room.phaseStartedAt;
      const progress = flying ? Math.max(0, Math.min(1, time / flightMs)) : 1;
      const { cx, y } = point(progress);
      shadow.setAttribute("transform", `translate(${cx} ${y})`);
      target.setAttribute(
        "transform",
        `translate(${end} ${hand(turn)}) scale(${1 + (1 - progress) * 1.8})`,
      );
      trail.forEach((circle, index) => {
        const p = point(Math.max(0, progress - (trail.length - index - 1) * 0.016));
        circle.setAttribute("transform", `translate(${p.cx} ${p.cy})`);
      });
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [
    turn,
    flying,
    flightMs,
    room.phaseStartedAt,
    room.step,
    clockOffsetMs,
    nearLane,
    farLane,
    smash,
    reduced,
  ]);

  return (
    <g ref={group}>
      <ellipse rx="14" ry="5" fill="#071931" opacity=".55" />
      <circle r="22" stroke="#efff9b" strokeWidth="3" fill="none" />
      {flying &&
        !reduced &&
        Array.from({ length: 11 }, (_, i) => (
          <circle
            key={i}
            r={(5 + i) * (smash ? 1.45 : 1)}
            opacity={i / 12}
            fill={smash ? "#ff6438" : "#dfff52"}
          />
        ))}
      <g className={s.ball} color={smash ? "#ff7a23" : "#defd35"}>
        <circle r="15" stroke="#fffed9" strokeWidth="3" fill="currentColor" />
        <path d="M-14-5Q-2-3-6 13M14 4Q3 2 6-13" fill="none" stroke="#fff" strokeWidth="3" />
      </g>
    </g>
  );
}

export function Stage() {
  const { room } = useRoom().view;
  const { match } = useModeView("SLOPSERVE");
  const { byId } = usePlayers();
  const final = room.status === "FINISHED";
  const point = room.phase === "POINT";
  const serving = room.phase === "SERVE";
  const winner = final ? champion(match) : opposite(match.turn);
  const player = receiver(match);
  const name = byId(player)?.name ?? "";
  const hot = match.shot === "smash";
  const label = serving
    ? "Serve"
    : hot
      ? "Smash!"
      : match.shot === "perfect"
        ? "Perfect!"
        : "Rally";
  return (
    <main className={s.stage}>
      <svg
        viewBox="0 0 1280 720"
        textAnchor="middle"
        role="img"
        aria-label={`Coral ${match.teams[0].points}, Aqua ${match.teams[1].points}. ${
          final || point
            ? winner < 0
              ? "Match ended"
              : teamNames[winner] + (final ? " wins" : " scores")
            : name + "'s turn"
        }`}
      >
        <Stadium />
        {[1, 0].map((side) => {
          const team = match.teams[side];
          return team.players.map((id, i) => (
            <Athlete
              key={id}
              side={side}
              lane={team.players.length === 1 ? team.lane : i}
              name={byId(id)?.name ?? ""}
              active={!final && !point && player === id}
              strike={
                room.phase === "RALLY" &&
                side !== match.turn &&
                (team.players.length === 1 || team.lane === i)
              }
            />
          ));
        })}
        {!final && !point && <Ball />}
        {hot && room.phase === "RALLY" && (
          <g className={s.flare} key={room.phaseGeneration}>
            <path
              fill="#ff9748"
              d="M0 174 330 253 0 209ZM0 245 151 284 0 265ZM0 570 275 462 0 526ZM0 416 188 387 0 396ZM1280 174 950 253 1280 209ZM1280 245 1129 284 1280 265ZM1280 570 1005 462 1280 526ZM1280 416 1092 387 1280 396Z"
            />
          </g>
        )}
        {match.teams.map((team, side) => (
          <g key={side} transform={`translate(${side ? 917 : 363} 37)`} color={colors[side]}>
            <path
              d="M-133 0H153L126 75H-155Z"
              fill="#101f42"
              stroke="currentColor"
              strokeWidth="4"
            />
            <text
              x="-36"
              y="38"
              fontSize="33"
              fontWeight="900"
              fontStyle="italic"
              fill="currentColor"
            >
              {teamNames[side].toUpperCase()}
            </text>
            <text x="82" y="57" fontSize="60" fontWeight="900" fill="#fff">
              {team.points}
            </text>
            {Array.from({ length: FULL_HEAT }, (_, i) => (
              <path
                key={i}
                d="M0 0H30L26 10H-4Z"
                transform={`translate(${i * 36 - 102} 50)`}
                fill={
                  i < team.heat ? (team.heat === FULL_HEAT ? "#ffda56" : "currentColor") : "#3a4761"
                }
              />
            ))}
          </g>
        ))}
        <g transform="translate(640 84)">
          <text fill="#fff" fontSize="29" fontStyle="italic" fontWeight="900">
            FIRST TO {GAME_POINT}
          </text>
        </g>
        {final || point ? (
          <g transform="translate(640 358)">
            <g className={s.result}>
              <path
                d="M-334-62H365L329 66H-378Z"
                fill="#0c1937"
                stroke={colors[winner] ?? "#fff"}
                strokeWidth="5"
              />
              <text
                y="10"
                fontWeight="900"
                fontStyle="italic"
                fontSize="65"
                fill={colors[winner] ?? "#fff"}
              >
                {winner < 0
                  ? "MATCH ENDED"
                  : `${teamNames[winner].toUpperCase()} ${final ? "WINS!" : "POINT"}`}
              </text>
              <text fill="#fff" y="45" fontWeight="700" fontSize="24">
                {final ? `Longest rally · ${match.longest} shots` : `${name} · Too ${match.miss}`}
              </text>
            </g>
          </g>
        ) : (
          <g transform="translate(640 669)">
            <text
              fill={hot ? "#ffad56" : "#e3ff68"}
              fontSize="32"
              fontWeight="900"
              fontStyle="italic"
            >
              {label.toUpperCase()} {serving ? "" : `×${room.step}`}
            </text>
            <text y="33" fill="#fff" fontWeight="700" fontSize="26">
              {name} {serving ? "to serve" : "to return"}
            </text>
          </g>
        )}
      </svg>
    </main>
  );
}
