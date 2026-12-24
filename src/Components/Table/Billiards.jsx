import { CM } from "./Shot";
import { LAID, capOf, markAt } from "./ball";
import "./billiards.css";

// What Pool and Three-cushion share: their balls, turning as they roll
// (ball.js), the table under a lamp, and the cue

// how far over its middle a striped ball's white begins
const BAND = 0.52;
// a mark's flat, a little under the ball's skin
const DEEP = 0.9;

const minus = (v) => v.map((n) => -n);

// where each mark of a ball lies as it's turned: `marks` of them, two (a
// number, on its front and its back) or six (a dot on every side)
function marksOf([right, down, front], r) {
  const six = [
    [right, down, front],
    [minus(right), down, minus(front)],
    [front, down, minus(right)],
    [minus(front), down, right],
    [right, front, minus(down)],
    [right, minus(front), down],
  ];
  return six.map((m) => markAt(...m, r * DEEP));
}
const capsOf = ([, down], r) =>
  capOf(down, r, BAND) + capOf(minus(down), r, BAND);

// a ball turned anew, as it rolls (Shot.jsx, `paint`)
export function paint(el, face, r) {
  const marks = marksOf(face, r);
  el.querySelectorAll(".bl-mark").forEach((m, i) =>
    m.setAttribute("transform", marks[i]),
  );
  el.querySelector(".bl-caps")?.setAttribute("d", capsOf(face, r));
}

// A ball of `r` (in centimetres) round 0, 0. `color`; `caps`: its two ends'
// colour, if striped; `marks`: what's drawn at each of `count` places on it
export function Ball({ r, color, caps, count, children, face = LAID }) {
  const marks = marksOf(face, r);
  return (
    <>
      <ellipse
        className="bl-shade"
        cx={r * 0.42}
        cy={r * 0.5}
        rx={r * 1.25}
        ry={r * 1.2}
      />
      <circle r={r} fill={color} />
      {caps && <path className="bl-caps" d={capsOf(face, r)} fill={caps} />}
      {Array.from({ length: count }, (_, i) => (
        <g key={i} className="bl-mark" transform={marks[i]}>
          {children}
        </g>
      ))}
      {/* the lamp over the table in it, the cloth's colour round its foot */}
      <circle r={r} fill="url(#bl-round)" />
      <ellipse
        className="bl-shine"
        cx={r * -0.3}
        cy={r * -0.42}
        rx={r * 0.3}
        ry={r * 0.17}
        transform={`rotate(-32 ${r * -0.3} ${r * -0.42})`}
      />
    </>
  );
}

// the cue, drawn back as far as it's to hit, and to the side it's to
export const cue = (r, power, [side]) => (
  <g transform={`translate(${-r * 1.7 - power * 26} ${side * r})`}>
    <path className="bl-under" d="M0 1.600L-146 3.400V6.200L0 3z" />
    <path d="M0 -0.650L-146 -1.650V1.650L0 0.650z" fill="url(#bl-shaft)" />
    <path d="M-84 -1.225L-146 -1.650V1.650L-84 1.225z" fill="url(#bl-butt)" />
    {/* the splice, four points of light wood into the dark */}
    <path
      d="M-84 -1.225L-104 -0.500L-84 -0.200zM-84 1.225L-104 0.500L-84 0.200z"
      fill="#e8c48a"
    />
    <path
      d="M-110 -1.400V1.400H-112V-1.400zM-140 -1.610V1.610H-141.500V-1.610z"
      fill="#d9b65c"
    />
    <path d="M0 -0.650H-3V0.650H0z" fill="#f7f2e6" />
    <path d="M0 -0.650H-1V0.650H0z" fill="#3f7fbf" />
  </g>
);

// The table: `wide` by `high` centimetres of cloth in a frame of `edge`, its
// sights let into the wood, eight along and four across; `cloth`: its light
// and its dark; `children`: what's on the cloth
export function Bed({ wide, high, edge, cloth, wood, children }) {
  const rail = 5;
  const mid = (edge + rail) / 2;
  const sight = (x, y, k) => (
    <path
      key={k}
      className="bl-sight"
      d={`M${x - 1.5} ${y}L${x} ${y - 0.9}L${x + 1.5} ${y}L${x} ${y + 0.9}z`}
      transform={y > 0 && y < high ? `rotate(90 ${x} ${y})` : undefined}
    />
  );
  return (
    <>
      <defs>
        <radialGradient id="bl-round" cx="0.38" cy="0.34" r="0.72">
          <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.62" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id="bl-cast">
          <stop offset="0.45" stopColor="#000" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bl-cloth" cx="0.5" cy="0.45" r="0.68">
          <stop offset="0" stopColor={cloth[0]} />
          <stop offset="0.55" stopColor={cloth[1]} />
          <stop offset="1" stopColor={cloth[2]} />
        </radialGradient>
        <linearGradient id="bl-wood" x2="0" y2="1">
          <stop offset="0" stopColor={wood[0]} />
          <stop offset="0.07" stopColor={wood[1]} />
          <stop offset="0.93" stopColor={wood[2]} />
          <stop offset="1" stopColor={wood[3]} />
        </linearGradient>
        <linearGradient id="bl-shaft" x2="0" y2="1">
          <stop offset="0" stopColor="#f0d6a4" />
          <stop offset="1" stopColor="#b98546" />
        </linearGradient>
        <linearGradient id="bl-butt" x2="0" y2="1">
          <stop offset="0" stopColor="#6b2a1c" />
          <stop offset="0.4" stopColor="#3a140d" />
          <stop offset="1" stopColor="#1a0805" />
        </linearGradient>
        <pattern
          id="bl-grain"
          width="70"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 1.200Q18 0.200 35 1.400T70 1.200M0 3.600Q20 4.600 40 3.400T70 3.600M0 5.800Q14 5.200 30 6T70 5.800" />
        </pattern>
        {/* the rails' shade over the cloth's edge */}
        <filter id="bl-soft" x="-5%" y="-10%" width="110%" height="120%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <rect
        className="bl-frame"
        x={-edge}
        y={-edge}
        width={wide + edge * 2}
        height={high + edge * 2}
        rx="8"
      />
      <rect
        className="bl-veins"
        x={-edge}
        y={-edge}
        width={wide + edge * 2}
        height={high + edge * 2}
        rx="8"
      />
      <rect
        className="bl-lip"
        x={-edge + 1}
        y={-edge + 1}
        width={wide + edge * 2 - 2}
        height={high + edge * 2 - 2}
        rx="7"
      />
      <rect
        className="bl-rail"
        x={-rail}
        y={-rail}
        width={wide + rail * 2}
        height={high + rail * 2}
        fill={cloth[1]}
      />
      {/* the four cushions, each lit as it leans, mitred at the corners */}
      {[
        [`M${-rail} ${-rail}H${wide + rail}L${wide} 0H0z`, "bl-top"],
        [
          `M${-rail} ${high + rail}H${wide + rail}L${wide} ${high}H0z`,
          "bl-foot",
        ],
        [`M${-rail} ${-rail}V${high + rail}L0 ${high}V0z`, "bl-left"],
        [
          `M${wide + rail} ${-rail}V${high + rail}L${wide} ${high}V0z`,
          "bl-right",
        ],
      ].map(([d, name]) => (
        <path key={name} className={name} d={d} />
      ))}
      <rect width={wide} height={high} fill="url(#bl-cloth)" />
      <path
        className="bl-edge"
        d={`M0 0H${wide}V${high}H0zM1.500 3.500V${high - 0.8}H${wide - 1.5}V3.500z`}
      />
      <rect className="bl-nose" width={wide} height={high} />
      {[1, 2, 3, 4, 5, 6, 7].flatMap((i) =>
        [-mid, high + mid].map((y) => sight((wide / 8) * i, y, `${i}/${y}`)),
      )}
      {[1, 2, 3].flatMap((i) =>
        [-mid, wide + mid].map((x) => sight(x, (high / 4) * i, `${x}/${i}`)),
      )}
      {children}
    </>
  );
}

// a spot on the cloth
export const Spot = ({ x, y }) => (
  <circle className="bl-spot" cx={x * CM} cy={y * CM} r="0.8" />
);
