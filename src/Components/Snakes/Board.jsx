import { Pawn, PawnShape } from "../Table/Pawn";
import { useSteps } from "../Table/useSteps";
import { END, LADDERS, SNAKES } from "./rules";
import { SIDE, STEP_MS, showMs, shownAt, spotOf } from "./show";

// a ladder between two squares: its rails either side, its rungs across
function Ladder({ from, to }) {
  const [[x1, y1], [x2, y2]] = [spotOf(from), spotOf(to)];
  const long = Math.hypot(x2 - x1, y2 - y1);
  const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const rungs = Math.round(long / 0.45);
  const across = Array.from(
    { length: rungs - 1 },
    (_, i) => `M${(((i + 1) * long) / rungs).toFixed(2)} -0.18v0.36`,
  );
  const d = `M0 -0.18H${long}M0 0.18H${long}${across.join("")}`;
  return (
    <g transform={`translate(${x1} ${y1}) rotate(${turn})`}>
      <path className="sn-ladder under" d={d} />
      <path className="sn-ladder" d={d} />
    </g>
  );
}

// a snake from its head to its tail, winding either side of the way there
const SKINS = ["#2e7d32", "#c62828", "#6a1b9a", "#ef6c00"];
function Snake({ from, to, skin }) {
  const [[x1, y1], [x2, y2]] = [spotOf(from), spotOf(to)];
  const long = Math.hypot(x2 - x1, y2 - y1);
  const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const bends = Math.max(2, Math.round(long / 1.3));
  const one = long / bends;
  const d = Array.from({ length: bends }, (_, i) => {
    const side = i % 2 ? 0.55 : -0.55;
    return `Q${((i + 0.5) * one).toFixed(2)} ${side} ${((i + 1) * one).toFixed(2)} 0`;
  }).join("");
  return (
    <g
      transform={`translate(${x1} ${y1}) rotate(${turn})`}
      style={{ "--skin": skin }}
    >
      <path className="sn-snake under" d={`M0 0${d}`} />
      <path className="sn-snake" d={`M0 0${d}`} />
      <path className="sn-snake back" d={`M0 0${d}`} />
      <path
        className="sn-tongue"
        d="M-0.2 0h-0.16m0 0l-0.08 -0.06m0.08 0.06l-0.08 0.06"
      />
      <ellipse className="sn-head" rx="0.26" ry="0.19" />
      {[-0.09, 0.09].map((y) => (
        <g key={y}>
          <circle fill="#fff" cx="-0.08" cy={y} r="0.06" />
          <circle fill="#000" cx="-0.1" cy={y} r="0.03" />
        </g>
      ))}
    </g>
  );
}

const SQUARES = Array.from({ length: END }, (_, i) => i + 1);
// up to six on one square, three and three; one alone in its middle
const beside = (seat) => [((seat % 3) - 1) * 0.27, seat < 3 ? -0.14 : 0.2];

export default function Board({ state, table }) {
  const { ms } = useSteps(state.last, table.live, STEP_MS, showMs(state.last));
  const seen = shownAt(state, ms);
  return (
    <svg className="sn-board" viewBox={`-0.1 -0.1 ${SIDE + 0.2} ${SIDE + 0.2}`}>
      {SQUARES.map((n) => {
        const [x, y] = spotOf(n);
        return (
          <g key={n}>
            <rect
              className={n % 2 ? "sn-square" : "sn-square other"}
              x={x - 0.5}
              y={y - 0.5}
              width="1"
              height="1"
            />
          </g>
        );
      })}
      <text
        className="sn-end"
        fontSize="0.6"
        x={spotOf(END)[0]}
        y={spotOf(END)[1] + 0.25}
      >
        🏁
      </text>
      {Object.entries(LADDERS).map(([from, to]) => (
        <Ladder key={from} from={Number(from)} to={to} />
      ))}
      {Object.entries(SNAKES).map(([from, to], i) => (
        <Snake
          key={from}
          from={Number(from)}
          to={to}
          skin={SKINS[i % SKINS.length]}
        />
      ))}
      {SQUARES.map((n) => {
        const [x, y] = spotOf(n);
        return (
          <text
            key={n}
            className="sn-number"
            fontSize="0.24"
            x={x - 0.44}
            y={y - 0.22}
          >
            {n}
          </text>
        );
      })}
      {seen.map((square, seat) => {
        if (!square) return null;
        const [x, y] = spotOf(square);
        const alone = seen.filter((n) => n === square).length === 1;
        const [dx, dy] = alone ? [0, 0.05] : beside(seat);
        return (
          <Pawn
            key={seat}
            seat={seat}
            x={x + dx}
            y={y + dy}
            data-piece={seat}
            data-square={square}
          >
            <g transform="scale(0.72)">
              <PawnShape />
            </g>
          </Pawn>
        );
      })}
    </svg>
  );
}
