"use client";

import { useLayoutEffect, useRef } from "react";
import { useModeView, usePlayers, useRoom } from "@/room/context";
import { useReducedAfterMount } from "@/room/moment/use-reduced";
import { FULL_HEAT, GAME_POINT } from "../constants";
import { champion, contactWindow, opposite, receiver, teamNames, type Side } from "../rally";
import { Stadium } from "./stadium";
import roster from "./players.webp";
import s from "./serve.module.css";

const colors = ["#ff8778", "#5dfff1"];
const scale = [1.2, 0.84];
const ground = [574, 242];
const baseline = (side: number, lane: number) => 640 + (lane === 1 ? 1 : -1) * (side ? 157 : 295);

/** Each modeled player occupies two rows. The second row is a complete
 * forehand from the contact frame back to the neutral stance. */
function Athlete({
  side,
  lane,
  slot,
  name,
  active,
  strike,
  result,
  rally,
}: {
  side: number;
  lane: number;
  slot: number;
  name: string;
  active: boolean;
  strike: boolean;
  result: "won" | "lost" | null;
  rally: boolean;
}) {
  const lastLane = useRef(lane);
  const sprite = useRef<SVGGElement>(null);
  const reduced = useReducedAfterMount();
  useLayoutEffect(() => {
    const running = lane !== lastLane.current;
    lastLane.current = lane;
    if (!sprite.current || reduced || (!running && !strike)) return;
    const frame = (index: number) => ({ transform: "translateX(" + -256 * index + "px)" });
    const poses = strike ? [0, 1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 2, 3, 4, 5, 0];
    const animation = sprite.current.animate(poses.map(frame), {
      duration: strike ? 435 : 388,
      easing: "steps(" + (poses.length - 1) + ",end)",
    });
    return () => animation.cancel();
  }, [strike, lane, reduced]);

  const row = (side * 2 + slot) * 2 + Number(strike);
  const pose = result === "won" ? 6 : result === "lost" ? 7 : 0;
  const short = Array.from(name);
  return (
    <g
      className={s.runner}
      style={{ transform: `translate(${baseline(side, lane)}px, ${ground[side]}px)` }}
    >
      <g transform={`scale(${scale[side]})`} color={colors[side]}>
        <ellipse rx="79" ry="20" fill="url(#footing)" />
        <path d="M-44 0L-62 24 -47 25 -32 12 22 16 37 6 30 0Z" fill="#04233b" opacity=".23" />
        {active && <ellipse rx="60" ry="13" fill="none" stroke="#dcff54" strokeWidth="3" />}
        <g transform={lane ? "scale(-1 1)" : undefined}>
          <g
            className={
              strike
                ? s.strike
                : result === "won"
                  ? s.victory
                  : active && rally
                    ? s.anticipate
                    : undefined
            }
          >
            <g transform="translate(-128 -212)">
              <g clipPath="url(#player-frame)">
                <g transform={`translate(${-256 * pose} ${-256 * row})`}>
                  <g ref={sprite}>
                    <use href="#roster" />
                  </g>
                </g>
              </g>
            </g>
          </g>
          {strike && (
            <path className={s.slash} d="M99-63Q93-157-51-136Q82-142 99-63Z" fill="#fff6bc" />
          )}
        </g>
        <g transform="translate(0 34)">
          <path d="M-83-16H89L80 16H-91Z" fill={active ? "#dcff54" : "#06152d"} />
          <path d="M-83-16H-76L-85 16H-92Z" fill="currentColor" />
          <text y="7" fontSize="21" fontWeight="800" fill={active ? "#081b2e" : "#fff"}>
            {short.length > 8 ? short.slice(0, 7).join("") + "…" : name}
          </text>
        </g>
      </g>
    </g>
  );
}

/** Bake a short trajectory once per shot. All trail particles share its keyframes,
 * offset in time. No per-frame DOM writes or simulation during playback. */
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
  const from = opposite(turn);
  const x = (side: Side) => {
    const lane = teams[side].lane;
    return baseline(side, lane) + (lane ? -1 : 1) * scale[side] * 62;
  };
  const start = x(from);
  const end = x(turn);
  const hand = (side: Side) => ground[side] - scale[side] * 83;
  const early = contactWindow(room.step, match).early;

  useLayoutEffect(() => {
    if (!group.current) return;
    const [shadow, target, ...trail] = Array.from(group.current.children);
    const opensAt = flying ? 1 - early / flightMs : 1;
    const shift = (x: number, y: number) => `translate(${x}px,${y}px)`;
    const ballFrames: Keyframe[] = [];
    const shadowFrames: Keyframe[] = [];
    const ringFrames: Keyframe[] = [];
    for (let i = 0; i <= 64; i++) {
      const progress = flying ? i / 64 : 1;
      // Finish the bounce before the first legal reply. The shrinking timing
      // ring continues to match the phone clock until perfect contact.
      const travel = Math.min(1, progress / opensAt);
      const approach = Math.max(0, (travel - 0.75) * 4);
      const eased = travel + 0.25 * approach ** 2 * (1 - approach);
      const p = 0.95 * eased + 0.05 * progress;
      const depth = p / (p + (1 - p) * (turn === 0 ? 1.86 : 1 / 1.86));
      const cx = start + (end - start) * depth;
      const y = ground[from] + (ground[turn] - ground[from]) * depth;
      const height =
        p < 0.75
          ? (1 - p / 0.75) * scale[from] * 83 + Math.sin((Math.PI * p) / 0.75) * (smash ? 77 : 115)
          : scale[turn] * 83 * Math.sin((p - 0.75) * Math.PI * 2);
      ballFrames.push({ transform: shift(cx, y - height) });
      shadowFrames.push({ transform: shift(cx, y), opacity: 0.64 - height * 0.002 });
      ringFrames.push({
        transform:
          shift(end, ground[turn] - scale[turn] * 83) + ` scale(${1 + (1 - progress) * 1.8})`,
      });
      if (!flying) break;
    }
    const elapsed = Date.now() + clockOffsetMs - room.phaseStartedAt;
    const timing: KeyframeAnimationOptions = { duration: flightMs, delay: -elapsed, fill: "both" };
    const animations = [
      shadow.animate(shadowFrames, timing),
      target.animate(ringFrames, timing),
      ...trail.map((particle, index) =>
        particle.animate(ballFrames, {
          ...timing,
          delay: (trail.length - 1 - index) * 10 - elapsed,
        }),
      ),
    ];
    return () => animations.forEach((animation) => animation.cancel());
  }, [
    turn,
    flying,
    flightMs,
    room.phaseStartedAt,
    early,
    clockOffsetMs,
    start,
    end,
    from,
    smash,
    reduced,
  ]);

  const tail = smash ? 21 : 13;
  return (
    <>
      {flying && !reduced && (
        <g key={room.phaseGeneration} transform={`translate(${start} ${hand(from)})`}>
          <g className={s.impact} color={smash ? "#ffb644" : "#efff94"}>
            <circle r="31" stroke="currentColor" strokeWidth="3" fill="none" />
            {Array.from({ length: 11 }, (_, i) => (
              <path
                key={i}
                d="M32 0L73-3 45 4Z"
                transform={`rotate(${(i * 360) / 11}) scale(${i % 2 ? 1 : 0.73})`}
                fill="currentColor"
              />
            ))}
          </g>
        </g>
      )}
      <g ref={group}>
        <ellipse rx="16" ry="5" fill="#05142f" />
        <circle r="23" stroke="#efff9b" strokeWidth="3" fill="none" />
        {flying &&
          !reduced &&
          Array.from({ length: tail }, (_, i) => (
            <circle
              key={i}
              r={(i + 1) * (smash ? 1.04 : 1.22)}
              opacity={((i + 1) / tail) * 0.75}
              fill={smash ? (i < 14 ? "#ff6132" : "#ffc13a") : "#dfff52"}
            />
          ))}
        <g>
          <circle r={smash ? 49 : 32} fill={smash ? "url(#fire)" : "url(#tennis-glow)"} />
          <g className={flying ? s.spin : undefined} key={room.phaseGeneration}>
            <circle
              r="15"
              stroke="#fffed9"
              strokeWidth="2"
              fill={smash ? "#fff5b2" : "url(#felt)"}
            />
            <path
              d="M-14-5Q-2-3-6 13M14 4Q3 2 6-13"
              fill="none"
              stroke={smash ? "#ff8e31" : "#fff"}
              strokeWidth="3"
            />
          </g>
        </g>
      </g>
    </>
  );
}

export function Stage() {
  const { room } = useRoom().view;
  const { match } = useModeView("SLOPSERVE");
  const { byId } = usePlayers();
  const final = room.status === "FINISHED";
  const point = room.phase === "POINT";
  const serving = room.phase === "SERVE";
  const matchPoint = !point && !final && match.teams.some((team) => team.points === GAME_POINT - 1);
  const winner = final ? champion(match) : opposite(match.turn);
  const player = receiver(match);
  const name = byId(player)?.name ?? "";
  const hot = match.shot === "smash";
  const label =
    match.read && !serving
      ? "Good read!"
      : serving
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
        <defs>
          <clipPath id="player-frame">
            <rect width="256" height="256" />
          </clipPath>
          <image id="roster" href={roster.src} width="2048" height="2048" />
          <radialGradient id="footing">
            <stop stopColor="#031531" stopOpacity=".8" />
            <stop offset="1" stopColor="#031531" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="fire">
            <stop stopColor="#fff9a1" />
            <stop offset=".48" stopColor="#ff632c" stopOpacity=".73" />
            <stop offset="1" stopColor="#ff2d10" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="tennis-glow">
            <stop stopColor="#ecff79" />
            <stop offset="1" stopColor="#dfff4b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="felt" cx=".3" cy=".2" r=".92">
            <stop stopColor="#ffffba" />
            <stop offset=".5" stopColor="#e0fc37" />
            <stop offset="1" stopColor="#90c607" />
          </radialGradient>
        </defs>
        {[1, 0].map((side) => {
          const team = match.teams[side];
          return team.players.map((id, i) => (
            <Athlete
              key={id}
              side={side}
              slot={i}
              rally={room.phase === "RALLY"}
              result={(final || point) && winner >= 0 ? (side === winner ? "won" : "lost") : null}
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
          <g key={side} transform={`translate(${side ? 980 : 300} 27)`} color={colors[side]}>
            <path
              d="M-133 0H153L126 75H-155Z"
              fill="url(#score-panel)"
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
        <g transform="translate(640 87)">
          <text
            fill="#fff"
            stroke="#081832"
            strokeWidth="5"
            paintOrder="stroke"
            fontSize="29"
            fontStyle="italic"
            fontWeight="900"
          >
            {matchPoint ? "MATCH POINT" : `FIRST TO ${GAME_POINT}`}
          </text>
        </g>
        {final || point ? (
          <g transform="translate(640 337) scale(.74)">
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
