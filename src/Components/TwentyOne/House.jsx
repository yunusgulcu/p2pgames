import { t } from "../../i18n";
import "./house.css";

// What's on a big 21 table on the dealer's side (Table/arc.css): the chips in
// their tray, the shoe the cards come from, and what's printed on the felt,
// as at a real one. Drawn over the table's width, 1000 across.
const TRAY = ["#6a1b9a", "#1c1c1c", "#c62828", "#1565c0", "#2e7d32"];
const EACH = 11;

// a row of chips on edge, seen from over them
const Rack = ({ x, colour }) => (
  <g transform={`translate(${x} 9)`}>
    <rect width="50" height="38" rx="5" fill="#0d0a08" />
    {Array.from({ length: EACH }, (_, i) => (
      <g key={i} transform={`translate(${3 + i * 4} 4)`}>
        <rect width="3.6" height="30" rx="1.4" fill={colour} />
        <path d="M0 8h3.6M0 15h3.6M0 22h3.6" stroke="#fffdf8" strokeWidth="3" />
      </g>
    ))}
  </g>
);

const Printed = ({ id, y, children }) => (
  <>
    <path id={id} d={`M160 ${y} Q500 ${y + 150} 840 ${y}`} fill="none" />
    <text>
      <textPath href={`#${id}`} startOffset="50%">
        {children}
      </textPath>
    </text>
  </>
);

export default function House() {
  return (
    <svg className="to-house" viewBox="0 0 1000 420" aria-hidden="true">
      <rect
        x="358"
        y="2"
        width="284"
        height="52"
        rx="9"
        fill="#3a2212"
        stroke="#c79a4b"
        strokeWidth="1.5"
      />
      {TRAY.map((colour, i) => (
        <Rack key={colour} x={363 + i * 56} colour={colour} />
      ))}
      <g transform="translate(792 14) rotate(8)">
        <rect
          width="104"
          height="64"
          rx="9"
          fill="#1a1412"
          stroke="#4a413c"
          strokeWidth="2"
        />
        <rect x="10" y="9" width="62" height="46" rx="4" fill="#fffdf8" />
        <rect x="13" y="12" width="56" height="40" rx="3" fill="#a92c3b" />
        <path
          d="M20 52 60 12M30 52 69 13M13 48 49 12M13 37 38 12M42 52 69 25"
          stroke="#8e1f2c"
          strokeWidth="3"
        />
        <path d="M80 6v52" stroke="#4a413c" strokeWidth="3" />
      </g>
      <g className="to-print">
        <Printed id="to-pays" y={225}>
          {t("Blackjack pays 3 to 2")}
        </Printed>
        <g className="small">
          <Printed id="to-stands" y={262}>
            {t("The dealer draws to 16 and stands on 17")}
          </Printed>
        </g>
      </g>
    </svg>
  );
}
