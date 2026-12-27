import { memo } from "react";

const stars = Array.from({ length: 58 }, (_, i) => (
  <circle key={i} cx={(i * 191) % 1280} cy={(i * i * 7) % 127} r={i % 8 ? 1 : 2} />
));

/** The static layer stays mounted through every bounce, serve and change of ends. */
export const Stadium = memo(function Stadium() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#17205b" />
          <stop offset=".48" stopColor="#804188" />
          <stop offset=".85" stopColor="#fc7973" />
          <stop offset="1" stopColor="#ffd198" />
        </linearGradient>
        <linearGradient id="hardcourt" x2="0" y2="1">
          <stop stopColor="#25afba" />
          <stop offset=".36" stopColor="#138a9a" />
          <stop offset="1" stopColor="#044f73" />
        </linearGradient>
        <linearGradient id="apron" x2="0" y2="1">
          <stop stopColor="#155b78" />
          <stop offset="1" stopColor="#0a1834" />
        </linearGradient>
        <radialGradient id="lamp">
          <stop stopColor="#fff" />
          <stop offset=".18" stopColor="#b5eeff" stopOpacity=".8" />
          <stop offset="1" stopColor="#74bfff" stopOpacity="0" />
        </radialGradient>
        <pattern id="mesh" width="9" height="9" patternUnits="userSpaceOnUse">
          <path d="M0 9V0H9" fill="none" stroke="#0a2136" strokeWidth="3.5" />
        </pattern>
        <pattern id="fans" width="42" height="17" patternUnits="userSpaceOnUse">
          <path d="M0 6h42M0 14h42" stroke="#462e6e" strokeWidth="3" />
          <path d="M3 3h4M24 4h6M16 12h4M32 11h7" stroke="#e57a92" strokeWidth="4" />
          <path d="M13 5h6M39 6h1M4 13h5M24 13h4" stroke="#48c1db" strokeWidth="3" />
        </pattern>
        <pattern
          id="stripe"
          width="26"
          height="30"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-32)"
        >
          <rect width="11" height="30" fill="currentColor" />
        </pattern>
        <g id="bank">
          <path d="M0 66 308 140 366 176H0Z" fill="#201e4d" />
          <path d="M0 78 308 147 355 176H0Z" fill="url(#fans)" />
          <path d="M0 69 308 143" stroke="#ffafcd" strokeWidth="4" />
          <path d="M76 123 99 44 126 131" fill="none" stroke="#252255" strokeWidth="6" />
          <g transform="rotate(12 98 52)">
            <rect x="33" y="32" width="130" height="46" rx="6" fill="#172453" />
            <ellipse cx="98" cy="55" rx="183" ry="95" fill="url(#lamp)" />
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
          <path
            d="M216 164 Q226 119 204 87 Q177 83 164 101 Q165 80 188 78 Q162 73 151 77 Q171 58 197 72 Q184 49 173 47 Q199 43 207 74 Q222 47 243 59 Q224 62 217 76 Q240 63 258 86 Q232 75 216 84 Q238 89 237 111 Q217 90 211 91 Q236 123 229 164Z"
            fill="#251d51"
          />
        </g>
      </defs>
      <path d="M0 0H1280V194H0Z" fill="url(#sky)" />
      <g fill="#fffdcd" opacity=".65">
        {stars}
      </g>
      <path
        d="M0 164 300 132 434 155 620 113 735 154 910 127 1100 162 1280 121V184H0Z"
        fill="#92417e"
      />
      <path d="M0 150 184 139 440 164 701 142 806 160 1205 124 1280 169V200H0Z" fill="#503971" />
      <use href="#bank" />
      <use href="#bank" transform="translate(1280 0) scale(-1 1)" />
      <path d="M0 171H1280V217H0Z" fill="#121f47" />
      <path d="M0 171H1280M0 216H1280" stroke="#55edec" strokeWidth="4" />
      {[0, 1].map((side) => (
        <g key={side} transform={side ? "translate(1280 0) scale(-1 1)" : undefined}>
          <path
            d="M0 181H104V207H0ZM276 181H353V207H276Z"
            color={side ? "#64ffeb" : "#ff7c7c"}
            fill="url(#stripe)"
          />
        </g>
      ))}
      {[190, 1090].map((x) => (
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
      <path fill="url(#apron)" d="M0 218H1280V720H0Z" />
      <path
        fill="#46edca"
        opacity=".13"
        d="M0 248 322 218 119 629 0 713ZM1280 248 958 218 1161 629 1280 713Z"
      />
      <path fill="url(#hardcourt)" d="M363 239H917L1170 580H110Z" />
      <path fill="#0b4473" opacity=".5" d="M363 239H430L235 580H110ZM917 239H850L1045 580H1170Z" />
      <path fill="#8dffe6" opacity=".12" d="M413 268H867L985 473H295Z" />
      <g stroke="#e6fff4" strokeLinejoin="round" fill="none">
        <path strokeWidth="5" d="M363 239H917L1170 580H110Z" />
        <path
          strokeWidth="4"
          d="M430 239 235 580M850 239 1045 580M413 268H867M295 473H985M640 268V473M640 239V249M640 580V562"
        />
      </g>
      <path fill="#0a1e36" opacity=".35" d="M230 361H1050L1090 379H236Z" />
      <path fill="url(#mesh)" d="M234 310Q640 321 1046 310V360H234Z" />
      <path d="M234 310Q640 321 1046 310" fill="none" stroke="#fffbdc" strokeWidth="6" />
      {[233, 1047].map((x) => (
        <g key={x}>
          <rect x={x - 8} y="301" width="16" height="65" rx="4" fill="#152748" />
          <rect x={x - 8} y="301" width="16" height="11" rx="3" fill="#ffeead" />
        </g>
      ))}
    </g>
  );
});
