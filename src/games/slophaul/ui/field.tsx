import { memo, useEffect, useRef, useState } from "react";
import { useRoom, usePlayers } from "@/room/context";
import { playSound } from "@/lib/sounds";
import { buzz, useReducedAfterMount, useStageFx } from "@/room/moment";
import { HAUL_MS, MIN_PLAYERS, SETTLE_MS } from "../constants";
import { advanceRig, cables, course, type Point, type Rig } from "../rig";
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
  const bendY = Math.min(556, (y + rig.y) / 2 + lift);
  const path = `M${x} ${y} Q${(x + rig.x) / 2} ${bendY} ${rig.x} ${rig.y}`;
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
  compact,
  mine,
  modeled,
}: Point & {
  index: number;
  name: string;
  away: boolean;
  power: number;
  compact: boolean;
  mine: boolean;
  modeled: boolean;
}) {
  const color = colors[index];
  const label = shortName(name);
  const side = Math.sign(x);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        transform={modeled ? "translate(0 -30) scale(1 .83)" : compact ? "scale(1.22)" : undefined}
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
        <g transform={`translate(${side * 58} ${y > 300 ? -74 : 74})`}>
          <rect
            x="-73"
            y="-21"
            width="146"
            height="42"
            rx="11"
            fill={ink}
            stroke={color}
            strokeWidth="3"
          />
          <text
            y="8"
            fontSize={Math.min(23, 132 / Array.from(label).length)}
            fontWeight="850"
            fill="#fffdf4"
          >
            {label}
          </text>
          {(away || power !== 0) && (
            <g transform={`translate(0 ${y > 300 ? -34 : 34})`}>
              <rect
                x="-45"
                y="-15"
                width="90"
                height="30"
                rx="6"
                fill={away ? "#ffd554" : color}
                stroke={ink}
                strokeWidth="3"
              />
              <text y="7" fontSize="18" fontWeight="950" fill={ink}>
                {away ? "AWAY" : power > 0 ? "PULL" : "EASE"}
              </text>
            </g>
          )}
        </g>
      )}
    </g>
  );
});

const Goods = memo(Cargo);

/** Start afresh at every authoritative checkpoint. Only the private copy
 * advances between messages, so both the TV and each phone keep coasting. */
function usePlayback(snapshot: Rig, phone: boolean) {
  const {
    view: { room },
    clockOffsetMs,
    live,
  } = useRoom();
  const [frame, setFrame] = useState(snapshot);
  const lastBump = useRef(snapshot.bumps);
  const reduced = useReducedAfterMount();
  const fx = useStageFx();
  const { phaseStartedAt, round, phase } = room;
  useEffect(() => {
    if (phase !== "HAUL") return;
    const rig = { ...snapshot, power: [...snapshot.power], expires: [...snapshot.expires] };
    let handle = 0;
    function update() {
      const elapsed = Date.now() + clockOffsetMs - phaseStartedAt;
      const { x, y, settled, at } = rig;
      const hadPower = rig.power.some(Boolean);
      advanceRig(rig, round, elapsed);
      if (
        !handle ||
        (at !== rig.at && (hadPower || x !== rig.x || y !== rig.y || settled !== rig.settled))
      ) {
        setFrame({ ...rig, power: [...rig.power] });
      }
      if (live && lastBump.current < rig.bumps && rig.at - rig.lastBump < 250) {
        if (phone) buzz([25, 35, 50]);
        else {
          playSound("stamp-slam", { gain: 0.8, pan: rig.x / 500 - 1 });
          if (!reduced) fx.shake("soft");
        }
      }
      lastBump.current = Math.max(lastBump.current, rig.bumps);
      const moving = hadPower || rig.vx || rig.vy || rig.settled;
      if (!rig.delivered && rig.at < HAUL_MS && (moving || at === rig.at)) {
        handle = requestAnimationFrame(update);
      }
    }
    update();
    return () => cancelAnimationFrame(handle);
  }, [snapshot, clockOffsetMs, live, phone, fx, phaseStartedAt, phase, round, reduced]);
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
}: {
  snapshot: Rig;
  seat?: number;
  ids: readonly string[];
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
  const rig = usePlayback(snapshot, compact);
  const { radius, target } = course(round);
  const close = Math.hypot(target.x - rig.x, target.y - rig.y) <= radius;
  const anchors = mounts(ids.length);
  const { canvas, loaded } = useHarbor(rig, round, ids.length, seat);
  const bump = rig.at - rig.lastBump;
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
            index={i}
            {...anchor}
            name={crew[i]?.name ?? "Away"}
            away={!crew[i]?.online}
            power={rig.power[i] ?? 0}
            compact={compact}
            mine={seat === i}
          />
        ))}
        {close && (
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
        {!compact && (
          <g transform="translate(500 625)">
            <rect
              x="-219"
              y="-25"
              width="438"
              height="50"
              rx="12"
              fill={ink}
              stroke={close ? "#c9ff80" : "#458499"}
              strokeWidth="3"
            />
            <text y="9" fill={close ? "#c9ff80" : "#fff8d7"} fontSize="25" fontWeight="850">
              {rig.delivered
                ? "Delivered!"
                : close
                  ? "Release to brake!"
                  : bump < 850
                    ? "Bump! Watch the edges"
                    : canRemoveAway
                      ? "Host can remove away players"
                      : "Land inside the green ring"}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
