import { useMemo, useRef, useState } from "react";
import { t } from "../../i18n";
import { inPublic } from "../../publicRooms";
import { seatColors } from "../Okey/constants";
import { holdTouch, letGo } from "../holdTouch";
import { useTable } from "../Table";
import { SIX } from "../Table/Around";
import { tint } from "../Table/Face";
import Pointers from "../Table/Pointers";
import Spot, { useBoardKeys } from "../Table/Spot";
import Together, { Level } from "../Table/Together";
import { TOGETHER, useDoes } from "../Table/does";
import { shown } from "../WordTiles/letters";
import { SIDE, boardOf, hidden, line, newGame, wordAt } from "./rules";
import "./wordsearch.css";
import "./wordsearch.float.css";

const mid = (i) => [(i % SIDE) + 0.5, Math.floor(i / SIDE) + 0.5];
const Ring = ({ from, to, stroke, opacity }) => {
  const [[x1, y1], [x2, y2]] = [mid(from), mid(to)];
  return <line {...{ x1, y1, x2, y2, stroke, opacity }} />;
};
// the square of the line from `from` nearest to where the pointer is
function toward(from, x, y) {
  const [fx, fy] = mid(from);
  const turn = Math.round(Math.atan2(y - fy, x - fx) / (Math.PI / 4));
  const [dx, dy] = [
    Math.round(Math.cos((turn * Math.PI) / 4)),
    Math.round(Math.sin((turn * Math.PI) / 4)),
  ];
  let n = Math.round(Math.max(Math.abs(x - fx), Math.abs(y - fy)));
  const [col, row] = [from % SIDE, Math.floor(from / SIDE)];
  const inside = (k) =>
    [col + dx * k, row + dy * k].every((v) => v >= 0 && v < SIDE);
  while (n && !inside(n)) n--;
  return from + n * (dy * SIDE + dx);
}

function Board({ table, board, does }) {
  const { game } = table;
  const { open, add, me } = does;
  const grid = useRef(null);
  // the line being drawn, from its first letter, by a drag or a tap at each end
  const [mark, setMark] = useState(null);
  useBoardKeys(open, "l60");
  const claim = ({ from, to }) => {
    const word = wordAt(game, { from, to });
    if (word && !board.found.has(word)) add({ from, to });
    setMark(null);
  };
  const down = (e, from) => {
    if (e.button > 0) return;
    const at = (ev) => {
      const r = grid.current.getBoundingClientRect();
      const [x, y] = [
        ((ev.clientX - r.left) / r.width) * SIDE,
        ((ev.clientY - r.top) / r.height) * SIDE,
      ];
      return toward(from, x, y);
    };
    let to = from;
    const move = (ev) => {
      to = at(ev);
      if (to !== from) setMark({ from, to, drag: true });
    };
    const up = (ev) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      if (ev.type === "pointercancel") setMark(null);
      else if (to !== from) claim({ from, to });
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    holdTouch();
  };
  const press = (i) => {
    if (!mark || mark.drag || !line(mark.from, i).length)
      setMark(mark?.from === i ? null : { from: i, to: i });
    else claim({ from: mark.from, to: i });
  };
  const letters = game?.grid ?? Array(SIDE * SIDE).fill("");
  return (
    <div className="pz" data-felt="">
      <div className="pz-paper ws-sheet">
        <div className="ws-grid pz-board" ref={grid}>
          <svg viewBox={`0 0 ${SIDE} ${SIDE}`} aria-hidden="true">
            {game &&
              [...board.found].map(([word, { from, to, seat }]) => (
                <Ring
                  key={word}
                  from={from}
                  to={to}
                  stroke={seatColors[tint(seat)]}
                  opacity="0.38"
                />
              ))}
            {mark && (
              <Ring
                from={mark.from}
                to={mark.to}
                stroke={seatColors[tint(me ?? 0)]}
                opacity="0.25"
              />
            )}
          </svg>
          {letters.map((l, i) => (
            <Spot
              key={i}
              id={`l${i}`}
              className="ws-letter"
              disabled={!open}
              onPointerDown={(e) => open && down(e, i)}
              onClick={() => press(i)}
            >
              {l && shown(l, game.mode)}
            </Spot>
          ))}
          <Pointers table={table} />
        </div>
      </div>
      {game && (
        <ul className="ws-words">
          {game.words.map((w) => {
            const by = board.found.get(w)?.seat;
            return (
              <li
                key={w}
                className={by === undefined ? "" : "found"}
                style={
                  by === undefined
                    ? undefined
                    : { background: seatColors[tint(by)] }
                }
              >
                {shown(w, game.mode)}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// The room's word search, its words found by everyone at the table at once
export default function WordSearch() {
  const table = useTable("wordsearch", newGame, SIX, "tr", null, TOGETHER);
  const dealt = table.game;
  const game = useMemo(
    () => (dealt && inPublic() ? hidden(dealt) : dealt),
    [dealt],
  );
  const does = useDoes(table);
  const board = game ? boardOf(game, does.moves) : { did: [] };
  return (
    <Together
      table={table}
      does={does}
      board={board}
      draws={{ area: ".ws-grid" }}
      everyone={
        <Level
          table={table}
          label="Language"
          levels={{ tr: t("Turkish"), en: t("English") }}
        />
      }
    >
      <Board
        key={game?.id}
        table={{ ...table, game }}
        board={board}
        does={does}
      />
    </Together>
  );
}
