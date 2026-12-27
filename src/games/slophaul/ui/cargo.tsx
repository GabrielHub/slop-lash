import { useId } from "react";

// Cargo is drawn around the centre of its 38-unit physics circle. This same
// little piece of art rides the crane, appears on the phone and signs the receipt.
const ink = "#17243a";

function Eyes({ x, y, gap = 12 }: { x: number; y: number; gap?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="none">
      {[-gap, gap].map((offset) => (
        <g key={offset} transform={`translate(${offset})`}>
          <ellipse rx="3.8" ry="5.5" fill={ink} />
          <circle cx="-1.2" cy="-2.1" r="1.35" fill="#fffef5" />
        </g>
      ))}
    </g>
  );
}

function Duck() {
  const id = useId();
  return (
    <>
      <defs>
        <radialGradient id={id} cx=".34" cy=".23" r=".76">
          <stop stopColor="#fff692" />
          <stop offset=".49" stopColor="#ffde32" />
          <stop offset=".86" stopColor="#ffb21a" />
          <stop offset="1" stopColor="#ee741c" />
        </radialGradient>
      </defs>
      <path fill={`url(#${id})`} d="M-10-9Q-28-3-35-14C-47-9-37 27-16 32S23 35 29 20Q36 2 19-7Z" />
      <path
        fill={`url(#${id})`}
        d="M-15 6C-17-5-33 1-28 10S-12 24-2 17Q9 8-3 6"
        strokeWidth="2.3"
      />
      <path fill={`url(#${id})`} d="M-16-9C-17-25-9-34 8-34S35-22 33-8Q30 10 10 11Q-13 11-16-9Z" />
      <path fill="#fc6f32" d="M10-3Q13-6 22-4L35-3Q44 0 36 5Q22 14 10 5Q5 0 10-3Z" />
      <path fill="#ffb145" strokeWidth="1.65" d="M10-3Q15-9 22-6L37-4Q46 1 29 2Q7 3 10-3Z" />
      <ellipse cx="-4" cy="-3" rx="5" ry="2.7" fill="#ff8940" stroke="none" />
      <Eyes x={15} y={-13} gap={11} />
      <path d="M-18-21Q-22-41 4-43Q23-45 27-28L35-25Q34-21 29-21Q3-29-18-18Z" fill="#ff752e" />
      <path d="M-13-30Q-5-40 7-39" fill="none" strokeWidth="3.8" stroke="#ffbd6a" />
      <path d="M-15-23Q7-31 23-26M8-43Q17-40 17-29" fill="none" strokeWidth="2.3" />
      <path d="M-25 3L-21 5" stroke="#fffdc7" strokeWidth="3" />
    </>
  );
}

function Cake() {
  const id = useId();
  return (
    <>
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#ff8396" />
          <stop offset=".34" stopColor="#ffd0b8" />
          <stop offset=".88" stopColor="#f4447a" />
          <stop offset="1" stopColor="#ab225b" />
        </linearGradient>
      </defs>
      <ellipse cy="21" rx="41" ry="15" fill="#85dbef" />
      <path d="M-34-7V18C-34 34 34 34 34 18V-7Z" fill={`url(#${id})`} />
      <path d="M-34 9C-33 23 33 23 34 9" stroke="#ffefc6" fill="none" strokeWidth="5" />
      <path
        d="M-35-8C-32-24 33-24 35-8V4Q31 9 28 2Q24-1 22 9T11 8Q9 3 3 5Q-4 6-5 10Q-9 17-13 8T-21 6Q-28 11-29 4Q-30 1-35 2Z"
        fill="#fffcde"
      />
      <path d="M-22-23V-10C-22 1 22 1 22-10V-23Z" fill={`url(#${id})`} />
      <ellipse cy="-23" rx="22" ry="7.5" fill="#fffde1" />
      <path d="M-4-24V-39H4V-24Z" fill="#6bdeff" strokeWidth="2" />
      <path d="M-4-34L4-30" stroke="#fff" strokeWidth="2" />
      <path d="M0-39Q-10-42 1-54Q11-41 0-39Z" fill="#ffb026" strokeWidth="2" />
      {[-15, 15, -28, 28, 0].map((x) => (
        <g
          key={x}
          transform={`translate(${x} ${Math.abs(x) === 15 ? -26 : Math.abs(x) === 28 ? -10 : -5})`}
        >
          <circle r="5.6" strokeWidth="2" fill="#ff3048" />
          <circle r="1.6" cx="-2" cy="-2" fill="#ffc6b2" stroke="none" />
        </g>
      ))}
    </>
  );
}

function Saucer() {
  const id = useId();
  return (
    <>
      <defs>
        <radialGradient id={id} cx=".34" cy=".2" r=".76">
          <stop stopColor="#fbfff7" />
          <stop offset=".25" stopColor="#70feff" />
          <stop offset="1" stopColor="#3943a5" />
        </radialGradient>
      </defs>
      <path d="M-33 9Q-31 31 0 32Q31 31 33 9Z" fill="#5854aa" />
      <ellipse cy="12" rx="42" ry="14" fill="#75ffff" />
      <path d="M-42 9C-42-18 42-18 42 9C42 26-42 26-42 9Z" fill={`url(#${id})`} />
      <path d="M-26 0C-29-51 29-51 26 0C23 12-23 12-26 0Z" fill={`url(#${id})`} />
      <path d="M-15 5Q-28-22 0-23Q28-22 15 5Q0 10-15 5Z" fill="#b6ff70" strokeWidth="2.5" />
      <Eyes x={0} y={-10} gap={8} />
      <path d="M-3-1Q0 2 3-1" fill="none" strokeWidth="2" />
      <path d="M-18-18Q-15-26-10-26" fill="none" stroke="#fff" strokeWidth="4" />
      {[-34, -17, 0, 17, 34].map((x) => (
        <circle key={x} cx={x} cy={14 - x * x * 0.005} r="3.6" fill="#ffee4f" strokeWidth="2" />
      ))}
    </>
  );
}

export function Cargo({ round }: { round: number }) {
  return (
    <g stroke={ink} strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
      {round === 1 ? <Duck /> : round === 2 ? <Cake /> : <Saucer />}
    </g>
  );
}
