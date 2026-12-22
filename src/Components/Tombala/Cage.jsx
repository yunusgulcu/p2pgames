import { useEffect, useRef } from "react";
import { ALL } from "./rules";

// The cage the numbers come out of, as Cage3D's seen along its axle: a ball
// of wire, its rings through the axle spokes from here, on a red post and a
// black board, a crank on its axle, the balls left piled at its bottom,
// fewer as they go (`left`), tossed about inside while it turns
// (tombala.css) with its `crank` (crank.js). Drawn in a 100 × 100 box round its
// axle (AXLE), marked for the hand that turns it (`data-axle`).
const AXLE = [50, 44];
const R = 32;
// not turned for this long, its balls lie still again
const STILL_MS = 250;
const WIRE = "#d32f2f";
const STEEL = "#c4cacf";
// the rings through the axle, end on: a diameter each
const SPOKES = Array.from({ length: 12 }, (_, k) => {
  const a = (k * Math.PI) / 12;
  const [dx, dy] = [R * Math.cos(a), R * Math.sin(a)];
  return `M${AXLE[0] - dx} ${AXLE[1] - dy}L${AXLE[0] + dx} ${AXLE[1] + dy}`;
}).join("");
// the pile as balls come to rest in the round of the cage, the lowest
// first (worked out once: settled under gravity, each touching)
const REST = [
  [47.2, 71.3],
  [54.8, 71],
  [39.8, 69.4],
  [62, 68.6],
  [33.2, 65.7],
  [50.8, 64.5],
  [68.3, 64.4],
  [43.4, 62.7],
  [58, 62.2],
  [27.9, 60.2],
  [36.8, 59],
  [73.2, 58.6],
  [48.6, 57.2],
  [55.9, 54.9],
];
// three places in the cage each ball's tossed to, as offsets from where it
// lies, and how far out of step with the rest
const BALLS = REST.map(([x, y], i) => {
  const style = { "--d": `${-((i * 0.17) % 0.6)}s` };
  for (const k of [1, 2, 3]) {
    const a = (((i * 137.5 + k * 97) % 360) * Math.PI) / 180;
    const r = 4 + ((i * 7 + k * 11) % 20);
    style[`--x${k}`] = `${AXLE[0] + r * Math.cos(a) - x}px`;
    style[`--y${k}`] = `${AXLE[1] + r * Math.sin(a) - y}px`;
  }
  return { x, y, style };
});

export default function Cage({ left, crank }) {
  const ref = useRef(null);
  useEffect(() => {
    const cage = ref.current;
    let timer;
    const turn = () => {
      cage.querySelector(".tm-drum").style.rotate = `${crank.angle}deg`;
    };
    const move = () => {
      turn();
      cage.classList.add("tumble");
      clearTimeout(timer);
      timer = setTimeout(() => cage.classList.remove("tumble"), STILL_MS);
    };
    turn();
    crank.on.add(move);
    return () => {
      crank.on.delete(move);
      clearTimeout(timer);
    };
  }, [crank]);
  const shown = BALLS.slice(0, Math.ceil((left / ALL) * BALLS.length));
  return (
    <svg
      ref={ref}
      className="tm-cage"
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-axle={`${AXLE[0] / 100} ${AXLE[1] / 100}`}
    >
      <rect
        x={AXLE[0] - 4}
        y={AXLE[1]}
        width="8"
        height={93 - AXLE[1]}
        fill="#a3302a"
      />
      <rect x="14" y="93" width="72" height="6" rx="1.5" fill="#262626" />
      <g className="tm-balls">
        {shown.map((b, i) => (
          <circle
            key={i}
            cx={b.x}
            cy={b.y}
            r="3.8"
            fill="#fdf6e3"
            stroke="#c62828"
            strokeWidth="1"
            style={b.style}
          />
        ))}
      </g>
      <g className="tm-drum">
        <circle
          cx={AXLE[0]}
          cy={AXLE[1]}
          r={R}
          fill="rgba(255, 255, 255, 0.05)"
          stroke={WIRE}
          strokeWidth="1.6"
        />
        <path d={SPOKES} stroke={WIRE} strokeWidth="0.5" opacity="0.7" />
        <circle
          cx={AXLE[0]}
          cy={AXLE[1]}
          r={R * 0.83}
          fill="none"
          stroke={WIRE}
          strokeWidth="0.6"
          opacity="0.7"
        />
        {/* the crank, reaching past the cage, its handle to hold */}
        <path
          d={`M${AXLE.join(" ")}h40`}
          stroke={STEEL}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx={AXLE[0] + 40} cy={AXLE[1]} r="5.5" fill="#a3302a" />
      </g>
      <circle cx={AXLE[0]} cy={AXLE[1]} r="3.5" fill="#d4b04c" />
    </svg>
  );
}
