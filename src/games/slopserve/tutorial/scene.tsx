"use client";

import { useId } from "react";
import { useTime } from "@/tutorial/clock";
import { Flash, Gesture, Headline, moveSounds, useLesson } from "@/tutorial/arcade-art";
import type { PreviewSpot } from "@/tutorial/preview";
import type { TutorialScene } from "@/tutorial/spec";
import { GAME_POINT, FULL_HEAT } from "../constants";

const lime = "#d6ff58";
const labels: Record<string, string[]> = {
  teams: ["FIRST", "TO " + GAME_POINT],
  aim: ["PICK A", "SIDE"],
  swing: ["TAP OR", "FLICK"],
  timing: ["TIME", "IT!"],
  lanes: ["YOUR", "LANE"],
  read: ["READ THE", "RETURN"],
  heat: ["HEAT", "UP!"],
};

function Ball({ x, y, r, t }: { x: number; y: number; r: number; t: number }) {
  const id = useId();
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 100})`}>
      <radialGradient id={id} cx=".3" cy=".23" r=".82">
        <stop stopColor="#fffda2" />
        <stop offset=".6" stopColor="#cefa24" />
        <stop offset=".92" stopColor="#8fbd18" />
        <stop offset="1" stopColor="#e9ff81" />
      </radialGradient>
      <circle r="100" fill={`url(#${id})`} stroke="#f4ffbf" strokeWidth="2" />
      <g transform={`rotate(${t * 270})`}>
        <path
          d="M-76 -64 Q76 -20 -76 64 M76 -64 Q-24 -17 76 64"
          stroke="#77a412"
          strokeWidth="10"
          fill="none"
        />
        <path
          d="M-76 -64 Q76 -20 -76 64 M76 -64 Q-24 -17 76 64"
          stroke="#fff"
          strokeWidth="7"
          fill="none"
        />
      </g>
    </g>
  );
}

function Racket({ time }: { time: number }) {
  const id = useId();
  return (
    <g transform={`translate(1470 470) rotate(${34 + Math.sin(time * Math.PI) * 5})`}>
      <pattern id={id} width="33" height="33" patternUnits="userSpaceOnUse">
        <path d="M0 33V0H33" fill="none" stroke="#a5f9ea" strokeWidth="6" />
      </pattern>
      <path
        d="M-187 197Q-30 380 -26 495H26Q30 380 187 197"
        stroke="#ff5739"
        strokeWidth="25"
        fill="none"
      />
      <path d="M0 473V755" stroke="#f1fff9" strokeWidth="76" />
      <path d="M0 473V751" stroke="#9ad3d4" strokeDasharray="5 26" strokeWidth="76" />
      <ellipse rx="247" ry="321" fill={`url(#${id})`} stroke="#8d1e26" strokeWidth="58" />
      <ellipse cx="-9" cy="-10" rx="247" ry="321" stroke="#ff6037" strokeWidth="42" fill="none" />
      <path d="M-256 -10 A247 321 0 0 1 75 -310" stroke="#ffb273" strokeWidth="13" fill="none" />
    </g>
  );
}

function Court({ t, id = "spot", elapsed = t }: { t: number; id?: string; elapsed?: number }) {
  const poster = id === "spot";
  const hero = poster || id === "teams" || id === "swing";
  const time = elapsed % 2.5;
  const contact = time - 1.25;
  const distance = Math.abs(contact) / 1.25;
  const right = elapsed < 2.5;
  const aim = id === "aim" || id === "lanes" || id === "read";
  const target = aim ? (right ? 1710 : 1210) : 1460;
  const x = 1460 + (target - 1460) * (1 - distance);
  const y = 690 - distance * 435 - Math.sin(distance * Math.PI) * 95;
  return (
    <svg viewBox="0 0 1920 1080" className="absolute inset-0 size-full" aria-hidden="true">
      <rect width="1920" height="1080" fill="#042136" />
      <path d="M380 1080L1220 0H1920V1080Z" fill="#0e887f" />
      <path d="M0 860L1050 0H1180L290 1080H0Z" fill="#094353" />
      <path d="M1250 158H1670L1990 992H930Z" fill="#10ada3" stroke="#a8f5dc" strokeWidth="12" />
      <path
        d="M1460 158V992M1150 420H1770M1045 690H1875"
        fill="none"
        stroke="#a8f5dc"
        strokeWidth="10"
      />
      <path d="M1074 485H1846V529H1074Z" fill="#052033" opacity=".74" />
      <path d="M1074 485H1846" stroke="#fff" strokeWidth="14" />
      {hero ? (
        <>
          <Racket time={t} />
          <g
            transform={`translate(${1310 + 74 * Math.sin(t * Math.PI)} ${535 + Math.cos(t * Math.PI) * 89}) rotate(-28)`}
          >
            {[-1, 0, 1].map((i) => (
              <path
                key={i}
                transform={`translate(0 ${i * 77})`}
                d={`M0 -40L${-560 + Math.abs(i) * 100} 0L0 40Z`}
                fill={lime}
              />
            ))}
            <Ball x={0} y={0} r={175} t={t} />
          </g>
          {id === "swing" && <Gesture time={time} kind={elapsed < 2.5 ? "tap" : "flick"} />}
        </>
      ) : (
        <>
          {aim && (
            <path
              d={right ? "M1460 530H1812L1910 790H1460Z" : "M1460 530H1108L1010 790H1460Z"}
              fill="#d6ff5888"
            />
          )}
          <circle cx={target} cy="690" r="77" stroke="#fff" strokeWidth="12" fill="#092843" />
          <circle
            cx={target}
            cy="690"
            r={77 + distance * 164}
            stroke={lime}
            strokeWidth="13"
            fill="none"
            opacity={1 - distance}
          />
          <Flash x={target} y={690} time={contact} />
          <Ball x={x} y={y} r={58 - distance * 26} t={t} />
          {id === "heat" &&
            Array.from({ length: FULL_HEAT }, (_, i) => (
              <rect
                key={i}
                x={1130 + i * 170}
                y="140"
                width="151"
                height="65"
                rx="10"
                fill={elapsed * 1.1 > i ? lime : "#061932"}
              />
            ))}
        </>
      )}
      <Headline
        lines={poster ? ["SLOP", "SERVE"] : labels[id]}
        poster={poster}
        elapsed={poster ? 1 : elapsed}
        accent={lime}
      />
    </svg>
  );
}

function Preview() {
  const t = useTime();
  if (t < 3 || t >= 8) return <Court t={t} />;
  if (t < 5.5) return <Court t={t} id="swing" elapsed={t - 0.5} />;
  return <Court t={t} id="heat" elapsed={t - 3} />;
}
function Lesson() {
  return <Court {...useLesson()} />;
}

export const spot: PreviewSpot = { Scene: Preview, duration: 12, poster: 0.25 };
export const scene: TutorialScene = {
  Scene: Lesson,
  sounds: (cues) => moveSounds(cues, ["swing", "timing", "lanes", "read", "heat"]),
};
