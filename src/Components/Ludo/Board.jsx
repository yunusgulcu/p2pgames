import { useRef } from "react";
import Spot, { useBoardKeys } from "../Table/Spot";
import { tint } from "../Table/Face";
import { Pawn, PawnShape } from "../Table/Pawn";
import { useSteps } from "../Table/useSteps";
import { seatColors } from "../Okey/constants";
import { HOME, TRACK, YARD, movable, move } from "./rules";
import { SIZE, STEP_MS, showMs, shownAt, spotOf, yardOf } from "./show";

const colorOf = (seat) => (seat < 0 ? "#8a8a8a" : seatColors[tint(seat)]);
const FOUR = [0, 1, 2, 3];
const range = (from, to) =>
  Array.from({ length: to - from }, (_, i) => from + i);
// a finger's reach round a piece, in px either way
const REACH = 30;

// The board, each quarter in its player's colour: a yard in the corner, its
// start, and its way home up the middle. The pieces that can move pulse; a
// tap goes to the one nearest it, so a small board needs no aiming.
export default function Board({ state, table }) {
  const { live, mine, act } = table;
  const { quarter, turn } = state;
  const { ms, moving } = useSteps(
    state.last,
    live,
    STEP_MS,
    showMs(state.last),
  );
  const pieces = shownAt(state, ms);
  const yours = turn !== null && mine.includes(turn);
  const can = yours && !moving ? movable(state) : [];
  const go = (piece) => act(move(state, turn, piece));
  const els = useRef({});
  useBoardKeys(can.length > 1, `${turn}-${can[0]}`);
  const nearest = (e) => {
    const far = can.map((p) => {
      const r = els.current[`${turn}-${p}`].getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return [
        Math.hypot(e.clientX - x, e.clientY - y),
        p,
        Math.max(REACH, r.width),
      ];
    });
    const [best] = far.sort((a, b) => a[0] - b[0]);
    if (best && best[0] <= best[2]) go(best[1]);
  };
  return (
    <svg
      className={`ld-board${can.length ? " open" : ""}`}
      viewBox={`-0.6 -0.6 ${SIZE + 0.2} ${SIZE + 0.2}`}
      onClick={nearest}
    >
      {FOUR.map((q) => {
        const color = colorOf(quarter.indexOf(q));
        const [x, y] = yardOf(q);
        return (
          <g key={q} style={{ "--seat": color }}>
            <rect
              className="ld-yard"
              x={x - 1.7}
              y={y - 1.7}
              width="3.4"
              height="3.4"
              rx="0.6"
            />
            {FOUR.map((p) => {
              const [cx, cy] = spotOf(q, YARD, p);
              return (
                <circle key={p} className="ld-square" cx={cx} cy={cy} r="0.5" />
              );
            })}
            {range(0, TRACK / 4).map((far) => {
              const [cx, cy] = spotOf(q, far, 0);
              return (
                <circle
                  key={far}
                  className={far ? "ld-square" : "ld-square own"}
                  cx={cx}
                  cy={cy}
                  r="0.44"
                />
              );
            })}
            {range(TRACK, HOME).map((far) => {
              const [cx, cy] = spotOf(q, far, 0);
              return (
                <circle
                  key={far}
                  className="ld-square own"
                  cx={cx}
                  cy={cy}
                  r="0.36"
                />
              );
            })}
          </g>
        );
      })}
      {pieces.map((own, seat) =>
        own?.map((far, p) => {
          const [x, y] = spotOf(quarter[seat], far, p);
          const open = seat === turn && can.includes(p);
          const id = `${seat}-${p}`;
          const Tag = open ? Spot : "g";
          const more = open
            ? {
                id,
                as: "g",
                role: "button",
                "aria-label": `${p + 1}`,
                onClick: (e) => {
                  e?.stopPropagation();
                  go(p);
                },
              }
            : {};
          return (
            <Pawn
              key={id}
              ref={(el) => void (els.current[id] = el)}
              seat={seat}
              x={x}
              y={y}
              data-piece={id}
              data-far={far}
            >
              <Tag className={`ld-piece${open ? " can" : ""}`} {...more}>
                <PawnShape />
              </Tag>
            </Pawn>
          );
        }),
      )}
    </svg>
  );
}
