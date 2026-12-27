"use client";

import { useTime } from "@/tutorial/clock";
import { Flash, Headline, moveSounds, useLesson } from "@/tutorial/arcade-art";
import type { PreviewSpot } from "@/tutorial/preview";
import type { TutorialScene } from "@/tutorial/spec";
import { ease, progress } from "@/tutorial/timeline";
import { Cargo } from "../ui/cargo";

const labels: Record<string, string[]> = {
  crew: ["ONE", "CRANE"],
  pull: ["PULL OR", "EASE OUT"],
  team: ["PULL", "TOGETHER"],
  brake: ["LET GO", "TO BRAKE"],
  clean: ["CLEAN", "RUN!"],
};
const ink = "#092339";
const gold = "#ffdf56";

function Dock({ id, elapsed, t }: { id?: string; elapsed: number; t: number }) {
  const poster = !id;
  const land = id === "brake" || id === "clean";
  const slide = progress(elapsed, 0.45, 2, ease.inOut);
  const lift =
    id === "team" ? slide : id === "pull" ? slide - progress(elapsed, 2.7, 1.7, ease.inOut) : 0;
  const x = land
    ? 1120 + 325 * slide
    : id === "pull"
      ? 1490 - 300 * lift
      : 1410 + Math.sin(t * 2) * 60;
  const y = land
    ? 325 + 285 * slide
    : id === "team"
      ? 720 - 370 * lift
      : 575 - 260 * lift + 35 * Math.cos(t * 3);
  const round = id === "clean" ? 3 : id === "team" ? 2 : 1;
  return (
    <svg viewBox="0 0 1920 1080" className="absolute inset-0 size-full">
      <rect width="1920" height="1080" fill="#067985" />
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          d={`M${960 + ((i * 351) % 890) + Math.sin(t + i) * 20} ${40 + i * 66} h${65 + (i % 4) * 18}`}
          stroke="#83ede2"
          opacity=".38"
          strokeWidth="14"
          strokeLinecap="round"
        />
      ))}
      <path d="M0 0H1180L776 1080H0Z" fill={ink} />
      <path d="M0 0H945L541 1080H0Z" fill="#113952" />
      <path d="M1055 -30L620 1120" stroke="#2f6375" strokeWidth="58" strokeDasharray="75 38" />
      {land && (
        <g transform="translate(1445 610)" fill="none" stroke="#bdff73">
          <circle r="230" strokeWidth="20" strokeDasharray="100 24" />
          <circle
            r="264"
            pathLength="1"
            strokeWidth="24"
            strokeDasharray={`${progress(elapsed, 2.45, 0.8)} 1`}
            transform="rotate(-90)"
          />
        </g>
      )}
      <ellipse cx={x + 30} cy={y + 185} rx="181" ry="50" fill={ink} opacity=".44" />
      {[1050, 1820].map((sx, i) => (
        <g key={sx}>
          <path d={`M${sx} -30L${x} ${y}`} stroke={ink} strokeWidth="42" />
          <path
            d={`M${sx} -30L${x} ${y}`}
            stroke={i ? "#68eeff" : "#ff9157"}
            strokeWidth="22"
            strokeDasharray="51 12"
            strokeDashoffset={lift * 430}
          />
        </g>
      ))}
      <g
        transform={`translate(${x} ${y}) rotate(${(1 - (land ? slide : 0)) * Math.sin(t * 3) * 10}) scale(${poster ? 6.8 : 4.3})`}
      >
        <Cargo round={round} />
      </g>
      {id === "pull" && (
        <g
          transform="translate(1270 740) rotate(-7)"
          fontWeight="900"
          fontSize="56"
          textAnchor="middle"
        >
          <rect
            x="-170"
            y="-148"
            width="340"
            height="306"
            rx="44"
            stroke="#f6ffed"
            strokeWidth="9"
            fill={ink}
          />
          {["↖ Pull", "Ease out ↘"].map((label, i) => (
            <g key={label} transform={`translate(0 ${i ? 68 : -65})`}>
              <rect
                x="-146"
                y="-55"
                rx="28"
                width="292"
                height="111"
                fill={i === Number(elapsed > 2.6) ? gold : "#b2dae9"}
              />
              <text y="17" fill={ink}>
                {label}
              </text>
            </g>
          ))}
        </g>
      )}
      {land && <Flash x={1445} y={600} time={elapsed - 3.25} />}
      <Headline
        lines={id ? labels[id] : ["SLOP", "HAUL"]}
        poster={poster}
        elapsed={poster ? 1 : elapsed}
        accent={gold}
      />
    </svg>
  );
}

function Preview() {
  const t = useTime();
  if (t < 2.5 || t >= 9) return <Dock elapsed={t} t={t} />;
  return t < 5.5 ? (
    <Dock id="team" elapsed={t - 2.5} t={t} />
  ) : (
    <Dock id="brake" elapsed={t - 5.5} t={t} />
  );
}

function Lesson() {
  return <Dock {...useLesson()} />;
}

export const spot: PreviewSpot = { Scene: Preview, duration: 10, poster: 1 };
export const scene: TutorialScene = {
  Scene: Lesson,
  sounds: (cues) => moveSounds(cues, ["pull", "team", "brake", "clean"]),
};
