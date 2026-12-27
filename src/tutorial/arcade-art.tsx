"use client";

import { useTime, useTutorial } from "./clock";
import { progress, ease, type Cues } from "./timeline";
import { playSound } from "@/lib/sounds";

/** The TV shows one move and the phone gesture for it on the same clock. */
export function useLesson() {
  const t = useTime();
  const { cues, timing } = useTutorial();
  const line = cues.lineAt(t) ?? timing.lines[0];
  return { id: line.id, elapsed: Math.max(0, t - line.start), t };
}

export function moveSounds(cues: Cues, moves: string[]) {
  return moves.map((id) => ({
    at: cues.at(id, 1.25),
    play: () => playSound(id === "rim" || id === "heat" ? "stamp-slam" : "vote-cast"),
  }));
}

export function Headline({
  lines,
  accent,
  elapsed,
  poster = false,
}: {
  lines: string[];
  accent: string;
  elapsed: number;
  poster?: boolean;
}) {
  return (
    <g
      transform={`translate(100 515) skewX(-12) rotate(-5) scale(${poster ? 1.12 : 1})`}
      fontWeight={950}
      className="font-display"
      letterSpacing="-9"
      stroke="#070f2a"
      strokeWidth="16"
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {lines.map((line, i) => {
        const enter = progress(elapsed, i * 0.06, 0.26, ease.out);
        return (
          <g
            key={i}
            transform={`translate(${(1 - enter) * -780} ${i * 191})`}
            fontSize={Math.min(250, 1390 / line.length)}
            opacity={enter}
          >
            <text y="18" fill="#060e28">
              {line}
            </text>
            <text fill={i ? accent : "#fff"}>{line}</text>
          </g>
        );
      })}
    </g>
  );
}

export function Flash({ x, y, time }: { x: number; y: number; time: number }) {
  if (time < 0 || time > 0.45) return null;
  const k = time / 0.45;
  return (
    <g transform={`translate(${x} ${y}) scale(${0.3 + Math.sqrt(k)})`} opacity={1 - k}>
      <circle r="125" stroke="#fff" strokeWidth="9" fill="none" />
      {Array.from({ length: 14 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${(i * 360) / 14})`}
          d={`M-15 -80 L0 ${-220 - (i % 3) * 80} L15 -80Z`}
          fill={i % 2 ? "#fff" : "#ffdc53"}
        />
      ))}
    </g>
  );
}

/** Compact demonstration of a swipe, a tap, or the motion alternative. */
export function Gesture({ time, kind }: { time: number; kind: "tap" | "flick" | "swipe" | "aim" }) {
  const press = progress(time, 0.62, 0.25, ease.out) * (1 - progress(time, 1.25, 0.32));
  const move = progress(time, 0.95, 0.3, ease.inOut);
  const swipe = kind === "swipe";
  const tilt = kind === "flick" ? -30 + move * 50 : -8;
  return (
    <g transform={`translate(1000 676) rotate(${tilt})`}>
      <rect
        x="-113"
        y="-189"
        width="226"
        height="378"
        rx="38"
        fill="#030b20"
        stroke="#f4f7ff"
        strokeWidth="9"
      />
      <rect x="-40" y="-169" width="80" height="12" rx="6" fill="#a6b7ce" />
      {swipe ? (
        <path
          d="M-43 83L47 -96M-10 -78L47 -96L62 -40"
          fill="none"
          strokeWidth="15"
          strokeLinecap="round"
          stroke="#69ecff"
        />
      ) : kind === "aim" ? (
        <>
          <circle r="95" fill="none" stroke="#69ecff" strokeWidth="6" />
          <circle cx="16" cy="28" r="28" fill="#69ecff" />
        </>
      ) : (
        <>
          <circle r="86" fill="#d9ff4e" />
          <text
            textAnchor="middle"
            y="15"
            fill="#061333"
            className="font-display"
            fontSize="44"
            fontWeight="900"
          >
            Swing
          </text>
        </>
      )}
      {kind !== "flick" && (
        <g transform={`translate(${swipe ? -43 + 90 * move : 16} ${swipe ? 83 - 179 * move : 28})`}>
          <circle r={43 - 11 * press} fill="#fff" opacity="0.77" stroke="#061333" strokeWidth="5" />
          <circle r={45 + 37 * press} strokeWidth="6" stroke="#fff" fill="none" opacity={press} />
        </g>
      )}
    </g>
  );
}
