import { useKey } from "../../hooks/useKey";
import { Undo } from "../Table";
import NextTap from "../Table/NextTap";
import "./tictactoe.css";
import "./paper.float.css";

// A sheet of squared paper on the table, `children` drawn on it (an SVG's,
// in hundredths of its width, W by H), a margin above and below what's
// drawn: a word (`status`) to each side of the table and Undo at whoever's
// it is (`onUndo`, `back` their seat); once the game's over, a tap on it
// starts the next (`next`). `sheet`: the game's own, a fresh sheet each.
export const W = 100;
export const H = 124;

export default function Paper({
  table,
  className = "",
  sheet,
  fresh,
  status,
  back,
  onUndo,
  next,
  children,
  below,
}) {
  const { across, near } = table;
  const away = across && back !== near;
  useKey("n", next);
  return (
    <div
      className={`tt-sheet${className}${fresh ? " fresh" : ""}${next ? " ready" : ""}`}
    >
      <svg key={sheet} viewBox={`0 0 ${W} ${H}`}>
        {children}
      </svg>
      {/* face to face: a copy turned to each, in their margins */}
      {status && across && (
        <div className="tt-margin over">
          <p>{status}</p>
        </div>
      )}
      <div className="tt-margin">{status && <p>{status}</p>}</div>
      {below}
      {onUndo && (
        <Undo className={`tt-undo${away ? " over" : ""}`} onClick={onUndo} />
      )}
      {next && (
        <NextTap
          className="tb-next-board tt-next"
          table={table}
          onClick={next}
        />
      )}
    </div>
  );
}
