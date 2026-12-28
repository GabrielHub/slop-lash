import { memo, useEffect, useRef, useState } from "react";
import { useRoom, usePlayers } from "@/room/context";
import { haulAudio } from "@/games/core/arcade-audio";
import { buzz, useReducedAfterMount, useStageFx } from "@/room/moment";
import { HAUL_MS, MIN_PLAYERS, SETTLE_MS } from "../constants";
import { guide, shouldBrake } from "../guide";
import { advanceRig, cables, CENTER_RATIO, CLEARANCE, course, type Point, type Rig } from "../rig";
import { Cargo } from "./cargo";
import { Dock } from "./dock";
import css from "./haul.module.css";

export const colors = ["#ff8055", "#47d7ff", "#ec8fff", "#b6f44f"];
const ink = "#11263d";

function Cable({
  anchor,
  rig,
  index,
  compact,
  mine,
}: {
  anchor: Point;
  rig: Rig;
  index: number;
  compact: boolean;
  mine: boolean;
}) {
  const { x, y } = anchor;
  const power = rig.power[index] ?? 0;
  const lift = power > 0 ? 0 : power < 0 ? 94 : 28;
  const endY = rig.y - rig.height * 0.7;
  const bendY = Math.min(556, (y + endY) / 2 + lift);
  const path = `M${x} ${y} Q${(x + rig.x) / 2} ${bendY} ${rig.x} ${endY}`;
  const width = power || mine ? 11 : 8;
  return (
    <g opacity={compact && !mine ? 0.48 : 1}>
      <path
        d={path}
        stroke="#4b3342"
        strokeWidth={width + 2}
        fill="none"
        transform="translate(8 12)"
        opacity=".28"
      />
      <path d={path} stroke={ink} strokeWidth={width + 4} fill="none" />
      <path d={path} stroke={colors[index]} strokeWidth={width} fill="none" />
      <path
        d={path}
        stroke={ink}
        strokeWidth={width}
        fill="none"
        strokeDasharray={power ? "6 24" : "4 12"}
        opacity={power ? 0.75 : 0.4}
        className={power > 0 ? css.pull : power < 0 ? css.ease : undefined}
      />
      <path
        d={path}
        fill="none"
        stroke="#fff6df"
        strokeWidth="2"
        opacity=".66"
        transform="translate(0 -2)"
      />
    </g>
  );
}

function shortName(name: string) {
  const letters = Array.from(name);
  return letters.length <= 8 ? name : letters.slice(0, 7).join("") + "…";
}

const Winch = memo(function Winch({
  index,
  x,
  y,
  name,
  away,
  power,
  direction,
  compact,
  mine,
  modeled,
  requested,
}: Point & {
  index: number;
  name: string;
  away: boolean;
  power: number;
  direction: Point;
  compact: boolean;
  mine: boolean;
  modeled: boolean;
  requested?: number;
}) {
  const color = colors[index];
  const label = shortName(name);
  const side = Math.sign(x - 500);
  const angle = (Math.atan2(direction.y, direction.x) * 180) / Math.PI + (power < 0 ? 180 : 0);
  const action = away ? "AWAY" : power > 0 ? "PULLING" : power < 0 ? "EASING" : "BRAKED";
  return (
    <>
      <g
        data-spool={modeled ? index : undefined}
        transform={modeled ? undefined : `translate(${x} ${y}) scale(${compact ? 1.22 : 1})`}
      >
        {!modeled && (
          <>
            <rect x="-39" y="-28" width="86" height="82" rx="13" fill="#0a2c40" opacity=".5" />
            <rect
              x="-44"
              y="-37"
              width="88"
              height="82"
              rx="12"
              fill="#345669"
              stroke={ink}
              strokeWidth="5"
            />
            <rect
              x="-44"
              y="-44"
              width="88"
              height="82"
              rx="12"
              fill="#9cb9bd"
              stroke={ink}
              strokeWidth="5"
            />
            <path d="M-32-34H32M-32 28H32" stroke={color} strokeWidth="8" strokeLinecap="round" />
            <circle cy="-3" r="36" fill={ink} />
          </>
        )}
        {modeled && <circle r="32" fill={color} stroke={ink} strokeWidth="3" />}
        <g className={power > 0 ? css.wind : power < 0 ? css.unwind : undefined}>
          <circle r="36" stroke={color} strokeWidth="6" fill="none" strokeDasharray="9.425" />
        </g>
        {!modeled && (
          <>
            <circle r="30" fill={color} stroke={ink} strokeWidth="4" />
            <path
              d="M-24-9Q-11-32 14-20"
              stroke="#fff"
              opacity=".68"
              strokeLinecap="round"
              strokeWidth="4"
              fill="none"
            />
          </>
        )}
        {(power !== 0 || mine) && (
          <circle r="39" fill="none" stroke="#fff9d4" strokeWidth={power ? 6 : 3} />
        )}
        <text y="12" fontSize={modeled ? 43 : 36} fontWeight="1000" fill={ink}>
          {index + 1}
        </text>
      </g>
      {!compact && (
        <g
          transform={`translate(${500 + side * (y > 280 ? 520 : 586)} ${!modeled ? (y > 280 ? 456 : y + 100) : y === 280 ? 75 : y < 280 ? 65 : 605})`}
        >
          <rect
            x="-76"
            y="-30"
            width="152"
            height="61"
            rx="12"
            fill={ink}
            stroke={color}
            strokeWidth={requested ? 5 : 2}
          />
          <text
            y="-4"
            fontSize={Math.min(24, 137 / Array.from(label).length)}
            fontWeight="900"
            fill="#fffdf4"
          >
            {label}
          </text>
          {!!power && (
            <path
              d="M-11-3H1V-10L12 0 1 10V3H-11Z"
              transform={`translate(-58 13) rotate(${angle})`}
              fill={color}
            />
          )}
          <text
            x={power ? 12 : 0}
            y="21"
            fontSize="20"
            fontWeight="950"
            fill={away ? "#ffd554" : color}
          >
            {index + 1} · {action}
          </text>
        </g>
      )}
    </>
  );
});

const Goods = memo(Cargo);

/** Start afresh at every authoritative checkpoint. Only the private copy
 * advances between messages, so both the TV and each phone keep coasting. */
function usePlayback(snapshot: Rig, seat?: number) {
  const phone = seat !== undefined;
  const {
    view: { room },
    clockOffsetMs,
    live,
  } = useRoom();
  const [frame, setFrame] = useState(snapshot);
  const lastBump = useRef(snapshot.bumps);
  const lifted = useRef(false);
  const touching = useRef(false);
  const braking = useRef(false);
  const reduced = useReducedAfterMount();
  const fx = useStageFx();
  const { phaseStartedAt, round, phase } = room;
  // A hold sends many server checkpoints. Start the motor only when the
  // first cable engages and fade it as soon as everyone releases.
  const powered = live && !phone && phase === "HAUL" && frame.power.some(Boolean);
  useEffect(() => {
    if (!powered) return;
    const motor = haulAudio.loop("winch", { fadeIn: 0.09, gain: 0.55 });
    return () => motor.stop(0.12);
  }, [powered]);
  useEffect(() => {
    if (phase !== "HAUL") return;
    const rig = { ...snapshot, power: [...snapshot.power], expires: [...snapshot.expires] };
    let handle = 0;
    function update() {
      const elapsed = Date.now() + clockOffsetMs - phaseStartedAt;
      const { x, y, settled, at, height } = rig;
      const hadPower = rig.power.some(Boolean);
      advanceRig(rig, round, elapsed);
      if (
        !handle ||
        (at !== rig.at &&
          (hadPower ||
            x !== rig.x ||
            y !== rig.y ||
            height !== rig.height ||
            settled !== rig.settled))
      ) {
        setFrame({ ...rig, power: [...rig.power] });
      }
      if (live && lastBump.current < rig.bumps && rig.at - rig.lastBump < 250) {
        if (phone) buzz([25, 35, 50]);
        else {
          haulAudio.play("bumper", { gain: 0.9, pan: rig.x / 500 - 1, jitter: 1 });
          if (!reduced) fx.shake("soft");
        }
      }
      const above = rig.height >= CLEARANCE;
      if (phone && live) {
        const release = shouldBrake(rig, round) && !!rig.power[seat];
        if (release && !braking.current) buzz(95);
        braking.current = release;
      }
      if (live && above && !lifted.current) {
        if (phone) buzz([18, 36, 18]);
        else haulAudio.play("slack", { gain: 0.65, pan: rig.x / 500 - 1, jitter: 1.2 });
      }
      if (live && rig.settled && !touching.current) {
        if (phone) buzz(65);
        else haulAudio.play("landing", { gain: 0.9, pan: rig.x / 500 - 1 });
      }
      lifted.current = above;
      touching.current = rig.settled > 0;
      lastBump.current = Math.max(lastBump.current, rig.bumps);
      const moving = hadPower || rig.height || rig.vx || rig.vy || rig.settled;
      if (!rig.delivered && rig.at < HAUL_MS && (moving || at === rig.at)) {
        handle = requestAnimationFrame(update);
      }
    }
    update();
    return () => cancelAnimationFrame(handle);
  }, [snapshot, clockOffsetMs, live, phone, seat, fx, phaseStartedAt, phase, round, reduced]);
  return phase === "HAUL" ? frame : snapshot;
}

function mounts(count: number) {
  return cables(count).map(({ x, y }) => ({
    x: x < 0 ? -27 : 1027,
    y: y === 0 ? 280 : y < 0 ? 0 : 560,
  }));
}

function useHarbor(rig: Rig, round: number, count: number, seat?: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(rig);
  const reduced = useReducedAfterMount();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    current.current = rig;
  }, [rig]);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const cancel = new AbortController();
    let handle = 0;
    const fallback = () => {
      cancel.abort();
      cancelAnimationFrame(handle);
      setLoaded(false);
    };
    node.addEventListener("webglcontextlost", fallback);
    void import("./harbor")
      .then(async ({ harbor }) => {
        if (cancel.signal.aborted) return;
        const draw = await harbor(node, round, mounts(count), colors, seat, cancel.signal);
        if (!draw || cancel.signal.aborted) return;
        let last = -Infinity;
        const render = (t: number) => {
          if (t - last >= (seat === undefined ? 16 : 32)) {
            draw(current.current, reduced ? 0 : t / 1000);
            last = t;
          }
          handle = requestAnimationFrame(render);
        };
        render(performance.now());
        setLoaded(true);
      })
      .catch(() => {
        if (!cancel.signal.aborted) fallback();
      });
    return () => {
      cancel.abort();
      cancelAnimationFrame(handle);
      node.removeEventListener("webglcontextlost", fallback);
    };
  }, [round, count, seat, reduced]);
  return { canvas, loaded };
}

export function Field({
  snapshot,
  seat,
  ids,
  remaining = HAUL_MS / 1000,
}: {
  snapshot: Rig;
  seat?: number;
  ids: readonly string[];
  remaining?: number;
}) {
  const {
    view: { room },
  } = useRoom();
  const { byId } = usePlayers();
  const { round } = room;
  const compact = seat !== undefined;
  const crew = ids.map((id) => byId(id));
  const canRemoveAway =
    !compact &&
    crew.length > MIN_PLAYERS &&
    crew.some((player) => player && !player.online && player.id !== room.hostPlayerId);
  const rig = usePlayback(snapshot, seat);
  const { radius, target } = course(round);
  const close = Math.hypot(target.x - rig.x, target.y - rig.y) <= radius;
  const anchors = mounts(ids.length);
  const { canvas, loaded } = useHarbor(rig, round, ids.length, seat);
  const bump = Math.max(rig.at, HAUL_MS - remaining * 1000) - rig.lastBump;
  const stalled = remaining <= HAUL_MS / 1000 - 8 && Math.hypot(rig.vx, rig.vy) < 45;
  const help = round === 1 || remaining <= 5 || stalled || (rig.bumps && bump < 2200);
  const calls =
    compact || !help
      ? []
      : guide(
          rig,
          round,
          crew.map((p) => !!p?.online),
        );
  const hoisted = rig.height >= CLEARANCE;
  const slack = rig.power.filter(Boolean).length < 2;
  const brake = shouldBrake(rig, round);
  const active = rig.power.flatMap((p, i) => (p ? [i + 1] : []));
  // Keep landing timing visible while the crew works out its own route.
  // On the practice load, reversing both opposite lines is equivalent.
  const options =
    round === 1 &&
    calls.length === 2 &&
    ids.length === 4 &&
    calls[0].seat % 2 !== calls[1].seat % 2 &&
    !rig.power.some(Boolean) &&
    crew.every((p) => p?.online);
  const prompts = options
    ? [...calls, ...calls.map(({ seat, power }) => ({ seat: (seat + 2) % 4, power: -power }))]
    : calls;
  const centered = !calls.length || options;
  const status = rig.delivered
    ? "Delivered!"
    : rig.settled
      ? "Touchdown"
      : brake
        ? active.length
          ? `Release  ${active.join(" + ")}!`
          : "All clear · Landing"
        : bump < 640
          ? "Bump!"
          : canRemoveAway
            ? "Crew away"
            : hoisted
              ? slack
                ? "Dropping!"
                : "Lifted"
              : !slack
                ? "Lifting…"
                : !calls.length
                  ? "Two winches lift over bumpers"
                  : round === 1 || calls.length === 1
                    ? "To the ring"
                    : "Hold two to lift";
  return (
    <div className={css.harbor}>
      <canvas ref={canvas} hidden={!loaded} aria-hidden="true" />
      <svg
        viewBox={compact ? "-86 -62 1172 684" : "-180 -105 1360 765"}
        className={css.field}
        textAnchor="middle"
        role="img"
        aria-label={`${course(round).name} and its green landing zone`}
      >
        {!loaded && (
          <>
            <Dock round={round} compact={compact} />
            {rig.bumps > 0 && (
              <circle
                cx={target.x}
                cy={target.y}
                r={radius * CENTER_RATIO}
                fill="none"
                stroke="#ffda42"
                strokeWidth="8"
              />
            )}
            {anchors.map((anchor, i) => (
              <Cable
                key={i}
                anchor={anchor}
                rig={rig}
                index={i}
                compact={compact}
                mine={seat === i}
              />
            ))}
          </>
        )}
        {anchors.map((anchor, i) => (
          <Winch
            key={i}
            modeled={loaded}
            requested={prompts.find((c) => c.seat === i)?.power}
            index={i}
            {...anchor}
            name={crew[i]?.name ?? "Away"}
            away={!crew[i]?.online}
            power={rig.power[i] ?? 0}
            direction={cables(ids.length)[i]}
            compact={compact}
            mine={seat === i}
          />
        ))}
        {close && !loaded && (
          <g transform={`translate(${target.x} ${target.y})`}>
            <circle
              r={radius}
              fill="none"
              stroke="#fffacf"
              strokeWidth="13"
              pathLength="1"
              transform="rotate(-90)"
              strokeDasharray={`${Math.min(1, rig.settled / SETTLE_MS)} 1`}
            />
          </g>
        )}
        {!loaded && (
          <g transform={`translate(${rig.x} ${rig.y})`}>
            <ellipse cx="12" cy="23" rx="45" ry="32" fill="#322236" opacity=".3" />
            <g transform={`translate(0 ${-rig.height * 0.7})`}>
              <circle cy="5" r="43" stroke={ink} strokeWidth="4" fill="#345169" />
              <circle r="43" stroke={ink} strokeWidth="4" fill="#eef1dd" />
              <circle
                r="42"
                stroke="#687f88"
                opacity=".54"
                fill="none"
                strokeWidth="3"
                strokeDasharray="7 9"
              />
              <g transform={`translate(0 -7) rotate(${rig.vx * 0.045})`}>
                <Goods round={round} />
              </g>
            </g>
            {bump >= 0 && bump < 300 && (
              <circle
                r={50 + bump / 7}
                stroke="#ff3d28"
                strokeWidth="9"
                fill="none"
                opacity={1 - bump / 300}
              />
            )}
          </g>
        )}
        {!compact && rig.bumps > 0 && (
          <g transform="translate(507 -63)">
            <rect
              x="-107"
              y="-23"
              width="214"
              height="46"
              rx="12"
              fill={ink}
              stroke="#ffda42"
              strokeWidth="3"
            />
            <circle cx="-78" r="12" stroke="#ffda42" fill="none" strokeWidth="4" />
            <circle cx="-78" r="4" fill="#ffda42" />
            <text x="17" y="9" fill="#ffda42" fontSize="26" fontWeight="950">
              Center +50
            </text>
          </g>
        )}
        {!compact && (
          <g transform="translate(500 617)">
            <rect
              x={options ? -335 : -279}
              y="-32"
              width={options ? 670 : 558}
              height="64"
              rx="15"
              fill={ink}
              stroke={brake || hoisted ? "#c9ff80" : "#65a0b8"}
              strokeWidth="3"
            />
            <text
              x={centered ? 0 : -151}
              y="9"
              fill={brake || hoisted ? "#c9ff80" : "#fff8d7"}
              fontSize={brake ? 34 : 27}
              fontWeight="950"
            >
              {options ? "or" : status}
            </text>
            {!brake &&
              prompts.map(({ seat: i, power }, j) => {
                const working = rig.power[i] === power;
                const x = options
                  ? [-250, -95, 95, 250][j]
                  : 115 + (j - (calls.length - 1) / 2) * 157;
                return (
                  <g key={i} transform={`translate(${x} 0)`}>
                    <rect
                      x="-73"
                      y="-22"
                      rx="9"
                      width="146"
                      height="44"
                      stroke={colors[i]}
                      strokeWidth="3"
                      fill={working ? colors[i] : ink}
                    />
                    <text y="9" fontSize="25" fill={working ? ink : colors[i]} fontWeight="950">
                      {i + 1} {power > 0 ? "PULL" : "EASE"}
                    </text>
                  </g>
                );
              })}
          </g>
        )}
      </svg>
      {compact && brake && (
        <strong className={css.release}>
          {rig.power[seat] ? "Let go!" : active.length ? "Stay off" : "Landing…"}
        </strong>
      )}
    </div>
  );
}
