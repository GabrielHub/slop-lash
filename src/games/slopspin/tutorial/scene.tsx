"use client";

import { useTime } from "@/tutorial/clock";
import { Flash, Gesture, Headline, moveSounds, useLesson } from "@/tutorial/arcade-art";
import { ease, progress } from "@/tutorial/timeline";
import type { PreviewSpot } from "@/tutorial/preview";
import type { TutorialScene } from "@/tutorial/spec";

const ice = "#61f5ff";
const fire = "#ff6455";
const labels: Record<string, string[]> = {
  tops: ["BUILD", "YOUR TOP"],
  launch: ["SWIPE", "FAR"],
  basic: ["TAP TO", "ATTACK"],
  counter: ["TIME YOUR", "SKILL"],
  ult: ["UNLEASH", "YOUR ULT"],
  ghost: ["GHOST", "PULSE"],
  rim: ["RING", "OUT!"],
  win: ["MOST", "SPIN"],
};

function Top({
  x,
  y,
  color,
  angle,
  scale = 1,
  tilt = 0,
}: {
  x: number;
  y: number;
  color: string;
  angle: number;
  scale?: number;
  tilt?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      <ellipse cy="109" rx="136" ry="49" fill="#04051d" opacity=".6" />
      <path
        d="M-143 16L-100 82L-16 105L-5 134H5L16 105L100 82L143 16Z"
        fill="#24306b"
        stroke="#070e27"
        strokeWidth="10"
      />
      <ellipse cy="50" rx="129" ry="57" fill={color} />
      <ellipse cy="25" rx="165" ry="100" fill="#0a1032" stroke={color} strokeWidth="7" />
      <g transform={`scale(1 .65) rotate(${angle})`}>
        <circle r="166" fill={color} stroke="#020522" strokeWidth="7" />
        {Array.from({ length: 6 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 60})`}>
            <path
              d="M-40 -104L-83 -150L-20 -182L74 -168L120 -128L54 -137L15 -93Z"
              fill="#6675b6"
              stroke="#070e27"
              strokeWidth="9"
              strokeLinejoin="round"
            />
            <path d="M-73 -151L-17 -175L63 -161L-21 -154L3 -117Z" fill="#f7ffff" />
            <path d="M-57 -62L-6 -97L66 -131L45 -64L0 -43Z" fill={color} />
          </g>
        ))}
        <circle r="89" fill="#0f1942" stroke="#060e28" strokeWidth="8" />
        <circle r="70" fill={color} stroke="#fff" strokeWidth="9" />
        <path d="M11 -61L-43 9H-5L-14 60L42 -10H6Z" fill="#061431" />
        <circle
          r="195"
          stroke={color}
          strokeDasharray="175 103 155 180"
          strokeWidth="6"
          fill="none"
        />
      </g>
    </g>
  );
}

function Arena({ t, id = "spot", elapsed = t }: { t: number; id?: string; elapsed?: number }) {
  const poster = id === "spot";
  const time = elapsed % 2.5;
  const impact = time - 1.25;
  const meet = 1 - progress(time, 0.85, 0.4, ease.in) + progress(time, 1.25, 0.58, ease.out);
  const out = id === "rim" ? progress(time, 1.25, 0.48, ease.out) : 0;
  const hero = poster || id === "tops";
  const ghost = id === "ghost";
  const counter = id === "counter";
  const launch = id === "launch";
  const ultimate = id === "ult";
  const line = id === "rim" ? fire : "#7662ff";
  return (
    <svg viewBox="0 0 1920 1080" className="absolute inset-0 size-full" aria-hidden="true">
      <rect width="1920" height="1080" fill="#090922" />
      <path d="M185 1080L924 0H1920V1080Z" fill="#21194c" />
      <path d="M735 1080L1474 0H1920V1080Z" fill="#2c2364" />
      <g transform={`translate(1410 531) scale(1 .77) rotate(${t * 72})`} fill="none">
        <circle r="534" fill="#080c2b" stroke="#12143d" strokeWidth="45" />
        <circle r="500" stroke={line} strokeWidth="19" />
        <circle r="533" stroke={line} strokeWidth="10" strokeDasharray="62 22" />
        <circle r="413" stroke="#3c3581" strokeWidth="77" strokeDasharray="6 37.25" />
        <circle r="340" stroke="#2d2455" strokeWidth="7" />
        <circle r="211" stroke="#2d2455" strokeWidth="4" />
        <circle r="100" fill="#20184f" stroke="#403382" strokeWidth="9" />
      </g>
      {hero ? (
        <>
          <Top
            x={1540 + 95 * meet}
            y={319 - 64 * meet}
            angle={-t * 360}
            color={fire}
            scale={1.46}
            tilt={18}
          />
          <Top
            x={1260 - 108 * meet}
            y={650 + 47 * meet}
            angle={t * 720}
            color={ice}
            scale={1.83}
            tilt={-17}
          />
          <Flash x={1400} y={454} time={impact} />
        </>
      ) : (
        <>
          <Top
            x={1525 + meet * (counter ? 218 : 112) + out * 480}
            y={443 - meet * (counter ? 130 : 78) - out * 230}
            angle={-t * 432}
            color={fire}
            scale={0.78}
            tilt={out * 65}
          />
          <Top
            x={counter ? 1295 : 1295 - meet * (ultimate ? 310 : 95)}
            y={counter ? 609 : 609 + meet * (ultimate ? -91 : 112)}
            angle={t * 720}
            color={ice}
            scale={0.78}
          />
          {counter && time > 1 && time < 1.52 && (
            <ellipse
              cx="1295"
              cy="610"
              rx="196"
              ry="153"
              fill="#61f5ff44"
              stroke={ice}
              strokeWidth="12"
            />
          )}
          <Flash x={1410} y={520} time={impact} />
          {ghost && (
            <circle
              cx="1410"
              cy="520"
              r={time < 1.25 ? 186 : 186 + (time - 1.25) * 220}
              fill="#b969ff30"
              stroke="#d4a2ff"
              strokeDasharray="26 14"
              strokeWidth="14"
            />
          )}
          {ultimate && <path d="M885 850L1370 516L1100 760L1320 595Z" fill="#fff299" />}
          {(launch || ghost || id === "basic") && (
            <Gesture time={time} kind={launch ? "swipe" : "aim"} />
          )}
          {id === "win" &&
            [ice, fire].map((color, i) => (
              <g key={color}>
                <rect x="1150" y={750 + i * 56} width="520" height="34" rx="15" fill="#06091d" />
                <rect
                  x="1150"
                  y={750 + i * 56}
                  width={i ? 154 : 422}
                  height="34"
                  rx="15"
                  fill={color}
                />
              </g>
            ))}
        </>
      )}
      <Headline
        lines={poster ? ["SLOP", "SPIN"] : labels[id]}
        poster={poster}
        elapsed={poster ? 1 : elapsed}
        accent={ice}
      />
    </svg>
  );
}

function Preview() {
  const t = useTime();
  if (t < 2.5 || t >= 7.5) return <Arena t={t} />;
  if (t < 5) return <Arena t={t} id="launch" elapsed={t - 2.5} />;
  return <Arena t={t} id="rim" elapsed={t - 5} />;
}
function Lesson() {
  return <Arena {...useLesson()} />;
}

export const spot: PreviewSpot = { Scene: Preview, duration: 10, poster: 1.36 };
export const scene: TutorialScene = {
  Scene: Lesson,
  sounds: (cues) => moveSounds(cues, ["launch", "basic", "counter", "ult", "ghost", "rim"]),
};
