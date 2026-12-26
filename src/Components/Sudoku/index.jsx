import { useEffect, useState } from "react";
import { opened } from "../../hooks/useKey";
import { useCursor } from "../../hooks/useCursor";
import { t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { useTable } from "../Table";
import { SIX } from "../Table/Around";
import { tint } from "../Table/Face";
import Pointers from "../Table/Pointers";
import Spot, { useBoardKeys } from "../Table/Spot";
import Together, { Level } from "../Table/Together";
import { TOGETHER, useDoes } from "../Table/does";
import { ALL, PEERS, boardOf, newGame } from "./rules";
import "./sudoku.css";
import "./sudoku.float.css";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const EMPTY = {
  squares: ALL.map(() => ({ v: 0, by: null, notes: [] })),
  twice: new Set(),
  did: [],
};
// the square the keys' cursor is on
const cursorAt = (s) => (s.on && s.at?.match(/^spot-sq(\d+)$/)?.[1]) || null;

function Board({ table, board, does }) {
  const { game } = table;
  const { open, add } = does;
  const [picked, setPicked] = useState(null);
  const [pencil, setPencil] = useState(false);
  const cursor = useCursor(cursorAt);
  const at = open ? (cursor === null ? picked : Number(cursor)) : null;
  const { squares, twice } = board;
  const digit = at === null ? 0 : squares[at].v;
  useBoardKeys(open, `sq${picked ?? 40}`);
  const write = (d) => {
    if (at === null || game.given[at]) return;
    if (pencil && d) add({ at, note: d });
    else if (squares[at].v !== d || squares[at].notes.length)
      add({ at, v: squares[at].v === d ? 0 : d });
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (opened() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest?.("input, textarea, select")) return;
      if (/^[1-9]$/.test(e.key)) write(Number(e.key));
      else if (["0", "Backspace", "Delete"].includes(e.key)) write(0);
      else if (e.key.toLowerCase() === "p") setPencil(!pencil);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const left = (d) => 9 - squares.filter(({ v }) => v === d).length;
  return (
    <div className="pz sd" data-felt="">
      <div className="pz-paper sd-grid pz-board">
        {squares.map(({ v, by, notes }, i) => (
          <Spot
            key={i}
            id={`sq${i}`}
            className={[
              "sd-square",
              game?.given[i] && "given",
              i === at && "at",
              at !== null && PEERS[at].includes(i) && "near",
              digit > 0 && v === digit && "same",
              twice.has(i) && "twice",
            ]
              .filter(Boolean)
              .join(" ")}
            style={by === null ? undefined : { color: seatColors[tint(by)] }}
            disabled={!open}
            onClick={() => setPicked(i)}
          >
            {v ||
              (notes.length > 0 && (
                <span className="sd-notes">
                  {DIGITS.map((d) => (
                    <i key={d}>{notes.includes(d) && d}</i>
                  ))}
                </span>
              ))}
          </Spot>
        ))}
        <Pointers table={table} />
      </div>
      {open && (
        <div className="sd-pad">
          {DIGITS.map((d) => (
            <button key={d} disabled={left(d) <= 0} onClick={() => write(d)}>
              {d}
            </button>
          ))}
          <button
            className="pencil"
            aria-label={t("Pencil")}
            title={t("Pencil")}
            aria-pressed={pencil}
            onClick={() => setPencil(!pencil)}
          >
            ✎<kbd>P</kbd>
          </button>
          <button
            className="rub"
            aria-label={t("Rub out")}
            title={t("Rub out")}
            onClick={() => write(0)}
          >
            ⌫
          </button>
        </div>
      )}
    </div>
  );
}

// The room's Sudoku, solved by everyone at the table at once
export default function Sudoku() {
  const table = useTable("sudoku", newGame, SIX, "easy", null, TOGETHER);
  const { game } = table;
  const does = useDoes(table);
  const board = game ? boardOf(game, does.moves) : EMPTY;
  return (
    <Together
      table={table}
      does={does}
      board={board}
      draws={{ area: ".sd-grid" }}
      everyone={
        <Level
          table={table}
          label="How hard"
          levels={{ easy: t("Easy"), medium: t("Medium"), hard: t("Hard") }}
        />
      }
    >
      <Board key={game?.id} table={table} board={board} does={does} />
    </Together>
  );
}
