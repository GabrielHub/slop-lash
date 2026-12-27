import { memo } from "react";

// A fixed sunset skyline and court. All motion plays in front of this layer.
const court = "M363 239H917L1170 580H110Z";

export const Stadium = memo(function Stadium() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="score-panel" x2="0" y2="1">
          <stop stopColor="#344879" />
          <stop offset=".45" stopColor="#162755" />
          <stop offset=".46" stopColor="#0b193b" />
          <stop offset="1" stopColor="#090d29" />
        </linearGradient>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#120d47" />
          <stop offset=".41" stopColor="#7a3b91" />
          <stop offset=".76" stopColor="#ed467b" />
          <stop offset="1" stopColor="#ffc585" />
        </linearGradient>
        <radialGradient id="horizon">
          <stop stopColor="#fffac1" />
          <stop offset=".34" stopColor="#ff854d" stopOpacity=".85" />
          <stop offset="1" stopColor="#ff7943" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hardcourt" cy=".32" r=".79">
          <stop stopColor="#19cbd1" />
          <stop offset=".39" stopColor="#0e9faf" />
          <stop offset=".86" stopColor="#065180" />
          <stop offset="1" stopColor="#093f69" />
        </radialGradient>
        <linearGradient id="apron" x2="0" y2="1">
          <stop stopColor="#17697e" />
          <stop offset=".56" stopColor="#132c61" />
          <stop offset="1" stopColor="#050d29" />
        </linearGradient>
        <linearGradient id="gate" x2="0" y2="1">
          <stop stopColor="#18356a" />
          <stop offset=".13" stopColor="#091a42" />
          <stop offset=".99" stopColor="#191a42" />
          <stop offset="1" stopColor="#ff7b7b" />
        </linearGradient>
        <linearGradient id="beam" x1=".35" y1="0" x2=".6" y2="1">
          <stop stopColor="#e7faff" stopOpacity=".26" />
          <stop offset=".67" stopColor="#6fa6ff" stopOpacity=".08" />
          <stop offset="1" stopColor="#6fa6ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="net" x2="0" y2="1">
          <stop stopColor="#010e29" stopOpacity=".65" />
          <stop offset="1" stopColor="#073755" stopOpacity=".24" />
        </linearGradient>
        <radialGradient id="lamp">
          <stop stopColor="#fff" />
          <stop offset=".24" stopColor="#bee8ff" stopOpacity=".8" />
          <stop offset="1" stopColor="#658dff" stopOpacity="0" />
        </radialGradient>
        <pattern id="mesh" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 8V0H8" fill="none" stroke="#051a37" strokeWidth="2.4" />
        </pattern>
        <pattern id="grain" width="57" height="47" patternUnits="userSpaceOnUse">
          <path
            d="M0 1h3m2 2h4l5 3h7m0 9h7m22 4h6M32 9h4M8 34h12m-5-8h3m22-1h11m-22 9h3m6 7h14M3 44h8"
            stroke="#fff"
            opacity=".1"
          />
        </pattern>
        <pattern id="windows" width="21" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 3h6m5 0h3M4 9h6m5 0h3M8 16h7M0 22h2m4 0h5" stroke="#ff927c" strokeWidth="2" />
          <path d="M12 4h3M0 16h4M14 21h6" stroke="#87e9ff" strokeWidth="2" />
        </pattern>
        <pattern id="fans" width="79" height="34" patternUnits="userSpaceOnUse">
          <rect width="79" height="34" fill="#0a1440" />
          {[0, 1, 2, 3].map((row) => (
            <g key={row} transform={`translate(0 ${row * 8.5})`}>
              <path d="M0 8H79" stroke="#323769" strokeWidth="1.2" />
              {Array.from({ length: 9 }, (_, i) => (
                <path
                  key={i}
                  d={`M${2 + i * 9 + (row % 2) * 3} ${2 + ((i * 5 + row) % 3)}v2`}
                  stroke={
                    ["#e9547a", "#fcb67c", "#2f59a4", "#5bffe8", "#7564b4", "#ffebce", "#364478"][
                      (i * (row + 1) + row) % 7
                    ]
                  }
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              ))}
            </g>
          ))}
        </pattern>
        <g id="palm" fill="#191845">
          <path d="M0 2Q10-61-9-83Q-29-90-54-66Q-47-94-24-94Q-45-104-65-96Q-43-114-18-100Q-34-124-50-126Q-22-132-7-101Q-3-124 21-128Q5-117 1-100Q26-119 46-94Q20-103 2-89Q26-90 32-61Q18-80 0-81Q20-42 13 2Z" />
        </g>
        <g id="stands">
          <path d="M0 73 342 176H0Z" fill="url(#fans)" />
          <path d="M0 65 343 171M0 120 341 176" stroke="#122342" strokeWidth="12" />
          <path d="M0 64 342 170M0 118 342 174" stroke="#f5cfff" strokeWidth="2.5" />
          <path d="M0 220H308L0 550Z" fill="#0a183b" />
          <path d="M0 220H280L0 466Z" fill="url(#fans)" />
          <path d="M0 441 266 220M0 333 243 220M0 274 209 220" stroke="#112046" strokeWidth="8" />
          <path d="M0 441 266 220M0 333 243 220" stroke="#8e82fe" strokeWidth="2.5" />
          <path d="M0 462 303 215H341L0 578Z" fill="#183660" />
          <path d="M0 477 320 216H348L0 565Z" fill="#081635" />
          <path d="M0 464 304 217M0 569 347 219" stroke="currentColor" strokeWidth="5" />
          <path
            d="M4 503 294 245M4 516 254 287"
            stroke="currentColor"
            opacity=".62"
            strokeWidth="4"
            strokeDasharray="18 7"
          />
          <path d="M0 584 357 226 0 637" fill="currentColor" opacity=".14" />
          <path d="M81 155 98 44 115 165" stroke="#252255" strokeWidth="8" fill="none" />
          <g transform="rotate(14 98 52)">
            <rect x="33" y="32" width="130" height="46" rx="6" fill="#172453" />
            <ellipse cx="98" cy="55" rx="213" ry="112" fill="url(#lamp)" />
            {Array.from({ length: 14 }, (_, i) => (
              <rect
                key={i}
                x={40 + (i % 7) * 17}
                y={39 + Math.floor(i / 7) * 17}
                width="14"
                height="14"
                rx="3"
                fill="#fff"
              />
            ))}
          </g>
          <path d="M55 45 131 59 654 328 148 351Z" fill="url(#beam)" />
          <path
            d="M0 188H88M272 188H350"
            stroke="currentColor"
            strokeWidth="14"
            strokeDasharray="7 5"
            transform="skewX(-18) translate(60 5)"
          />
        </g>
        <g id="can">
          <path d="M-12-53H12V6H-12Z" fill="#0c1836" />
          <path d="M-8-53H-3V6H-8Z" fill="#354c79" />
          <path d="M-12-48H12M-12-4H12" stroke="#ffe9af" strokeWidth="4" />
        </g>
      </defs>
      <path d="M0 0H1280V190H0Z" fill="url(#sky)" />
      <ellipse cx="640" cy="161" rx="395" ry="116" fill="url(#horizon)" />
      <circle cx="640" cy="163" r="46" fill="#ffeba1" />
      <path d="M591 151H687M589 163H689M591 173H687" stroke="#fc915d" strokeWidth="4" />
      <g fill="#fff2d2" opacity=".7">
        {Array.from({ length: 38 }, (_, i) => (
          <circle key={i} cx={(i * 191) % 1280} cy={(i * i * 7) % 116} r={i % 8 ? 1 : 2} />
        ))}
      </g>
      <path
        d="M0 164 300 132 434 155 515 130 656 176 735 154 910 127 1100 162 1280 121V184H0Z"
        fill="#844080"
      />
      {Array.from({ length: 24 }, (_, i) => {
        const h = 11 + ((i * 37) % 48);
        if (i > 9 && i < 14) return null;
        return (
          <g key={i} transform={`translate(${232 + i * 34} ${175 - h})`}>
            <rect x="6" y="-5" width="24" height={h} fill="#393271" />
            <rect width="32" height={h} fill="#1d2257" />
            <rect x="3" y="2" width="27" height={h} fill="url(#windows)" opacity=".74" />
          </g>
        );
      })}
      <use href="#palm" transform="translate(210 177) scale(.79)" />
      <use href="#palm" transform="translate(279 173) scale(.44)" />
      <use href="#palm" transform="translate(1050 173) scale(-.58 .58)" />
      <use href="#palm" transform="translate(1110 173) scale(-.82 .82)" />
      <path d="M0 171H1280V218H0Z" fill="url(#gate)" />
      <path d="M0 218H1280V720H0Z" fill="url(#apron)" />
      <path d={court} fill="url(#hardcourt)" />
      <path d="M363 239H430L235 580H110ZM917 239H850L1045 580H1170Z" fill="#14376b" opacity=".72" />
      <path d="M413 268H867L985 473H295Z" fill="#8dffe6" opacity=".12" />
      <path d="M0 218H1280V720H0Z" fill="url(#grain)" />
      <use href="#stands" color="#ff618e" />
      <use href="#stands" color="#4cfaff" transform="translate(1280 0) scale(-1 1)" />
      <path d="M0 172H1280M0 216H1280" stroke="#65edec" strokeWidth="3" />
      <path d="M0 213H1280" stroke="#a6f6ff" opacity=".26" strokeWidth="9" />
      <path
        d="M241 218 735 610 398 560 191 218ZM1056 218 608 557 877 540 1114 218Z"
        fill="url(#beam)"
        opacity=".44"
      />
      {[178, 1102].map((x) => (
        <text
          key={x}
          x={x}
          y="202"
          fontStyle="italic"
          fontWeight="900"
          fontSize="24"
          fill="#e2eeff"
        >
          SlopServe
        </text>
      ))}
      <g fill="none" stroke="#defffa" strokeLinejoin="round">
        <path d={court} stroke="#c8ffeb" strokeWidth="10" opacity=".15" />
        <path d={court} strokeWidth="4.8" />
        <path
          d="M430 239 235 580M850 239 1045 580M413 268H867M295 473H985M640 268V473M640 239V249M640 580V562"
          strokeWidth="3.7"
        />
      </g>
      <path d="M230 361H1050L1090 382H236Z" fill="#081e42" opacity=".33" />
      <path d="M234 310Q640 328 1046 310V360H234Z" fill="url(#net)" />
      <path d="M234 310Q640 328 1046 310V360H234Z" fill="url(#mesh)" />
      <path
        d="M234 310Q640 328 1046 310M640 320V360"
        fill="none"
        stroke="#fffbdc"
        strokeWidth="5"
      />
      {[233, 1047].map((x) => (
        <use key={x} href="#can" transform={`translate(${x} 353)`} />
      ))}
      <path
        d="M0 720V518Q84 640 386 720ZM1280 720V518Q1196 640 894 720Z"
        fill="#050c23"
        opacity=".56"
      />
    </g>
  );
});
