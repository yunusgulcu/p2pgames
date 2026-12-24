import { useRef, useState } from "react";
import { tell, useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import Stage from "../Table/Stage";
import { useDrag } from "../../hooks/useDrag";
import { t } from "../../i18n";
import { POINTS, movesFrom, play, takable, take, undo, whyNot } from "./rules";
import "./morris.css";

// The three squares and their lines, a point two units from the next; the
// board this far from the middle to its edge
const U = 2;
const EDGE = 7.2;
const at = (i) => POINTS[i].map((v) => v * U);
const COLOR = ["white", "black"];
// how long a mill just closed is lit
const LIT_MS = 1500;

const Man = ({ seat, className = "", ...props }) => (
  <g className={`mo-man ${COLOR[seat]} ${className}`} {...props}>
    <circle r="0.82" cy="0.12" className="mo-under" />
    <circle r="0.82" />
    <circle r="0.52" className="mo-rim" />
  </g>
);

// A tap on an empty point puts a piece down; later on, a piece, then where it
// goes, or drags it there; a mill closed, the piece of the other's to take
export default function Board({ state, table }) {
  const { live, mine, near, across, act } = table;
  const { cells, hand, taking, last, turn } = state;
  const me = mine.includes(turn) ? turn : null;
  const away = across && me !== near;
  const [held, setHeld] = useState(null);
  const from =
    held?.n === last.n && me !== null && cells[held.at] === me && !taking
      ? held.at
      : null;
  const lit = useChangedAt(last.n, live) > Date.now() - LIT_MS && last.mill;
  useBoardKeys(me !== null, 0);
  const puts = me !== null && !taking && hand[me] > 0;
  const moves = from === null ? [] : movesFrom(state, me, from);
  const goes = (to, piece = from) => {
    if (me === null) return;
    if (taking) {
      const why = whyNot(state, me, to);
      return why ? tell(why, away) : act(take(state, me, to));
    }
    if (puts) {
      const why = whyNot(state, me, to);
      return why ? tell(why, away) : act(play(state, me, to));
    }
    if (cells[to] === me)
      return setHeld(to === from ? null : { at: to, n: last.n });
    if (piece === null || cells[to] !== null) return;
    const next = play(state, me, to, piece);
    if (next) act(next);
    else tell("A piece steps along a line, to the next point", away);
  };
  const scene = useRef(null);
  const { drag, down, dragged } = useDrag({
    scene,
    at: "point",
    lift: (i) => setHeld({ at: i, n: last.n }),
    drop: (i, to) => to !== null && to !== i && goes(to, i),
  });
  const wide = scene.current?.clientWidth;
  const free = taking ? takable(state, me ?? turn) : [];
  // the pieces still to put down, in a row either side of the board
  const rest = (seat, y) =>
    Array.from({ length: hand[seat] }, (_, i) => (
      <g key={i} transform={`translate(${(i - 4) * 1.15} ${y}) scale(0.56)`}>
        <Man seat={seat} />
      </g>
    ));
  return (
    <Stage
      table={table}
      state={state}
      undo={(seat) => undo(state, seat)}
      says={
        taking
          ? t("Take one of the other's pieces")
          : puts
            ? t("Put a piece down")
            : me !== null && t("Your turn")
      }
      ratio={14.4 / 16.8}
      className="tb-wood"
    >
      <svg
        ref={scene}
        className="mo-board"
        viewBox={`${-EDGE} ${-EDGE - 1.2} ${EDGE * 2} ${EDGE * 2 + 2.4}`}
      >
        {[3, 2, 1].map((r) => (
          <rect
            key={r}
            className="mo-line"
            x={-r * U}
            y={-r * U}
            width={r * U * 2}
            height={r * U * 2}
          />
        ))}
        <path className="mo-line" d="M0 -6V-2M0 6V2M-6 0H-2M6 0H2" />
        {lit && (
          <path
            className="mo-mill"
            d={`M${at(lit[0]).join(" ")}L${at(lit[2]).join(" ")}`}
          />
        )}
        {rest(1 - near, -EDGE - 0.35)}
        {rest(near, EDGE + 0.35)}
        {POINTS.map((_, i) => (
          <circle
            key={i}
            className="mo-point"
            cx={at(i)[0]}
            cy={at(i)[1]}
            r="0.24"
          />
        ))}
        {cells.map((seat, i) => {
          if (seat === null) return null;
          const [x, y] =
            drag?.pos === i && wide
              ? [
                  (drag.x / wide - 0.5) * EDGE * 2,
                  (drag.y / wide) * EDGE * 2 - EDGE - 1.2,
                ]
              : at(i);
          return (
            <Man
              key={i}
              seat={seat}
              transform={`translate(${x} ${y})`}
              className={[
                i === from && "held",
                me !== null && free.includes(i) && "take",
                last.at === i && last.kind !== "take" && "last",
              ]
                .filter(Boolean)
                .join(" ")}
            />
          );
        })}
        {POINTS.map((_, i) => {
          const [x, y] = at(i);
          const open =
            me !== null &&
            (puts || moves.includes(i) || free.includes(i) || cells[i] === me);
          return (
            <Spot
              key={i}
              id={i}
              as="rect"
              x={x - 1}
              y={y - 1}
              width="2"
              height="2"
              rx="1"
              className={`mo-tap${open ? " open" : ""}${moves.includes(i) ? " to" : ""}${puts && cells[i] === null ? ` puts ${COLOR[me]}` : ""}`}
              data-point={i}
              onPointerDown={(e) =>
                me !== null && !puts && !taking && cells[i] === me && down(e, i)
              }
              onClick={() => !dragged.current && goes(i)}
            />
          );
        })}
      </svg>
    </Stage>
  );
}
