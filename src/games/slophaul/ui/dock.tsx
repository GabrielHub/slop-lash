import { memo, useId } from "react";
import { course, type Point } from "../rig";
import css from "./haul.module.css";

const ink = "#11293b";

function Tugboat() {
  return (
    <g
      transform="translate(1112 251) rotate(11)"
      stroke={ink}
      strokeWidth="4"
      strokeLinejoin="round"
    >
      <path
        d="M-50 3L-87 174M50-16L89 150M-69 56L-84 132M64 21L86 93M-30 119L-48 169M32 125L39 159"
        stroke="#bcffed"
        opacity=".55"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M-59-17Q-58-96 0-116Q58-96 59-17L49 88Q0 109-49 88Z"
        fill="#072f43"
        strokeWidth="9"
      />
      <path d="M-54-21Q-55-95 0-110Q55-95 54-21L44 81Q0 100-44 81Z" fill="#fa7251" />
      <path d="M-43-21Q-43-84 0-96Q43-84 43-21L34 72Q0 85-34 72Z" fill="#416079" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {[-27, 21, 67].map((y) => (
            <ellipse
              key={y}
              cx={y > 40 ? 47 : 52}
              cy={y}
              rx="6"
              ry="13"
              fill="#46637a"
              strokeWidth="7"
            />
          ))}
        </g>
      ))}
      <circle cy="-70" r="12" fill="none" stroke="#f5553f" strokeWidth="8" />
      <circle cy="-70" r="12" fill="none" stroke="#fffada" strokeDasharray="9.42" strokeWidth="8" />
      <rect x="-36" y="-45" width="72" height="71" rx="9" fill="#1f324a" />
      <rect x="-33" y="-43" width="66" height="61" rx="7" fill="#fff1be" />
      <path d="M-25-35H-5V-23H-25ZM5-35H25V-23H5Z" fill="#5ad4d5" />
      <rect x="-15" y="-15" width="30" height="27" rx="4" fill="#ffc35b" />
      <circle cy="-5" r="6" fill="#fff8ba" />
      <circle cy="47" r="17" fill="#ffac36" />
      <circle cy="47" r="9" fill={ink} />
    </g>
  );
}

function Pier() {
  return (
    <g stroke={ink} strokeWidth="4">
      <path d="M-210 83H-87V435H-210" fill="#496579" />
      <path d="M-210 73H-87V421H-210" fill="#b29d89" />
      {["#eb7249", "#3098bc", "#df9555"].map((color, i) => (
        <g key={color} transform={`translate(-165 ${98 + i * 104}) rotate(-90 28 46)`}>
          <rect x="-9" y="-9" width="86" height="124" fill="#22495f" opacity=".65" />
          <rect x="0" y="0" width="68" height="127" rx="6" fill={color} />
          <path d="M8 8V116" stroke="#ffe7ae" opacity=".66" />
          <path
            d="M16 11H56M16 24H56M16 37H56M16 50H56M16 63H56M16 76H56M16 89H56M16 102H56M16 115H56"
            opacity=".41"
            strokeWidth="6"
          />
          <path d="M4 122H63" opacity=".55" />
        </g>
      ))}
    </g>
  );
}

function Sea() {
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" x2=".5" y1="0" y2="1">
          <stop stopColor="#1593a0" />
          <stop offset=".45" stopColor="#0b687c" />
          <stop offset="1" stopColor="#0a4058" />
        </linearGradient>
        <pattern id={id + "wave"} width="186" height="123" patternUnits="userSpaceOnUse">
          <path
            fill="#92fce6"
            opacity=".12"
            d="M34 56L65 43L117 49L94 52L72 49ZM130 4L160 9L173 4L160 17ZM88 77L144 73L116 84ZM-23 108L32 87L86 95L28 96ZM156 109L181 106L195 113L177 111Z"
          />
          <path
            stroke="#7cf2ea"
            opacity=".47"
            d="M87 7H113M53 10H61M156 63H166M27 92H57M67 88H74"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </pattern>
      </defs>
      <rect x="-220" y="-150" width="1450" height="858" fill={`url(#${id})`} />
      <rect
        x="-220"
        y="-150"
        width="1450"
        height="858"
        fill={`url(#${id}wave)`}
        className={css.ripples}
      />
      <Pier />
      <g className={css.rock}>
        <Tugboat />
      </g>
      <path d="M-32 0H1067V626H-32Z" fill="#022f46" opacity=".65" />
      <path
        d="M87 635H223M724 631H993M60 640H108M274 630H294M814 640H904"
        stroke="#5bc9cd"
        opacity=".46"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </g>
  );
}

function Platform({ compact }: { compact: boolean }) {
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={id} x1=".3" y1="0" x2=".75" y2="1">
          <stop stopColor="#fff0b8" />
          <stop offset=".58" stopColor="#e8cf99" />
          <stop offset="1" stopColor="#c59375" />
        </linearGradient>
        <pattern id={id + "tile"} patternUnits="userSpaceOnUse" width="200" height="140">
          <path d="M1 140V1H200" fill="none" stroke="#61483f" strokeWidth="2.3" opacity=".45" />
          <path d="M4 140V4H200" fill="none" stroke="#ffefc6" strokeWidth="2.5" opacity=".54" />
          <path
            d="M12 9H59L47 14H12M146 120L184 84V94L161 119M84 68L132 25L126 35Z"
            fill="#fff8da"
            opacity=".22"
          />
          <path
            d="M42 118H61M107 70H118M182 19H189M143 43H145"
            stroke="#a5735e"
            opacity=".28"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {[10, 190].map((x) => (
            <g key={x} fill="#a98769">
              <circle cx={x} cy="10" r="2.7" />
              <circle cx={x} cy="130" r="2.7" />
            </g>
          ))}
        </pattern>
        <pattern
          id={id + "stripe"}
          width="44"
          height="44"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(33)"
        >
          <rect width="44" height="44" fill="#182c3d" />
          <rect width="21" height="44" fill="#ffb937" />
        </pattern>
      </defs>
      <rect
        x="-31"
        y="0"
        width="1062"
        height="612"
        rx="20"
        fill="#233950"
        stroke={ink}
        strokeWidth="6"
      />
      {!compact &&
        Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`translate(${63 + i * 125} 596)`}>
            <rect
              x="-20"
              y="-10"
              width="40"
              height="29"
              rx="6"
              fill="#436176"
              stroke={ink}
              strokeWidth="4"
            />
            <rect x="-12" y="0" width="24" height="7" rx="3" fill="#ff9f45" />
          </g>
        ))}
      <rect
        x="-32"
        y="-32"
        width="1064"
        height="624"
        rx="22"
        fill="#628295"
        stroke={ink}
        strokeWidth="6"
      />
      <rect
        x="-27"
        y="-27"
        width="1054"
        height="614"
        rx="18"
        fill={`url(#${id}stripe)`}
        stroke="#b4d2d1"
        strokeWidth="3"
      />
      <rect
        x="-8"
        y="-8"
        width="1016"
        height="576"
        rx="9"
        fill="#e8c282"
        stroke={ink}
        strokeWidth="6"
      />
      <rect width="1000" height="560" fill={`url(#${id})`} />
      <rect width="1000" height="560" fill={`url(#${id}tile)`} />
      <path d="M0 0H1000V13H14V560H0Z" fill="#4e4041" opacity=".23" />
      <path
        d="M80 28H920Q972 28 972 80V480Q972 532 920 532H80Q28 532 28 480V80Q28 28 80 28Z"
        fill="none"
        stroke="#fff8dc"
        opacity=".85"
        strokeWidth="4"
        strokeDasharray="46 15"
      />
      <g fill="#3b3542" opacity=".12">
        <path d="M0 0H94L0 394ZM124 0H150L20 560H0ZM287 0H317L176 560H150ZM895 560L1000 166V261L918 560ZM935 560L1000 299V560Z" />
        <path d="M32 36L277 86L266 112L35 60ZM124 227L237 254L230 281L118 255ZM82 385L193 412L185 441L75 413Z" />
      </g>
    </g>
  );
}

function Bumper({ x, y, r }: Point & { r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 40})`}>
      <ellipse cx="10" cy="15" rx="43" ry="39" fill="#342434" opacity=".36" />
      <circle cy="6" r="40" fill="#821e38" stroke={ink} strokeWidth="4" />
      <circle r="40" fill="#fa563a" stroke={ink} strokeWidth="4" />
      <circle r="34" fill="none" stroke="#ffdfac" strokeWidth="8" strokeDasharray="8.9" />
      <circle r="25" fill="#bc2435" stroke="#712833" strokeWidth="3" />
      <path d="M-10-10L10 10M10-10L-10 10" stroke="#fff7df" strokeWidth="8" strokeLinecap="round" />
    </g>
  );
}

export const Dock = memo(function Dock({ round, compact }: { round: number; compact: boolean }) {
  const { target, radius, bumpers } = course(round);
  return (
    <>
      {!compact && <Sea />}
      <Platform compact={compact} />
      <g transform={`translate(${target.x} ${target.y})`}>
        <circle r={radius + 5} fill="#103e40" stroke="#162d3c" strokeWidth="5" />
        <circle r={radius} fill="#138268" stroke="#8fff67" strokeWidth="7" />
        <circle
          r={radius - 9}
          fill="none"
          stroke="#a8ff8a"
          strokeWidth="3"
          strokeDasharray="14 8"
        />
        <circle r={radius * 0.44} fill="#60e67a" opacity=".46" className={css.ring} />
        {[0, 90, 180, 270].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle}) translate(0 ${-radius - 19})`}
            d="M-14-8L0 0L14-8V2L0 10L-14 2Z"
            fill="#adff72"
            stroke="#1e4e43"
            strokeWidth="3"
          />
        ))}
        <path
          d="M-21 0L-6 14L21-15"
          stroke="#fff7c0"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
      {bumpers.map((bumper, index) => (
        <Bumper key={index} {...bumper} />
      ))}
    </>
  );
});
