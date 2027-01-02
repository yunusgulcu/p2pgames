import { useEffect, useRef } from "react";
import { opened } from "../../hooks/useKey";
import { useCursor } from "../../hooks/useCursor";
import { made } from "../../hooks/useStore";
import { t } from "../../i18n";
import { useTable } from "../Table";
import { SIX, nameAt } from "../Table/Around";
import Pointers from "../Table/Pointers";
import Spot, { useBoardKeys } from "../Table/Spot";
import Together, { Level } from "../Table/Together";
import { TOGETHER, useDoes } from "../Table/does";
import { SIZES, boardOf, newGame, sizeOf } from "./rules";
import "./minesweeper.css";

// a finger held this long on a square puts its flag up
const HOLD_MS = 350;
const cursorAt = (s) => (s.on && s.at?.match(/^spot-sq(\d+)$/)?.[1]) || null;

function Board({ table, board, does }) {
  const { game, mode } = table;
  const { open, add } = does;
  const size = board?.size ?? sizeOf(mode);
  const over = !!game && game.turn === null;
  const mines = new Set(over ? game.mines : []);
  useBoardKeys(open, `sq${game?.from ?? 0}`);
  // the flag a finger held put up, so its letting go doesn't open the square
  const held = useRef(null);
  const flag = (at) => {
    if (board.open.has(at)) return;
    made("flag");
    add({ at, flag: true, up: !board.flags.has(at) });
  };
  const press = (at) => {
    if (held.current?.done) return (held.current = null);
    if (!board.flags.has(at)) add({ at });
  };
  const down = (e, at) => {
    clearTimeout(held.current?.timer);
    held.current = null;
    if (e.pointerType !== "touch") return;
    const hold = { x: e.clientX, y: e.clientY, done: false };
    hold.timer = setTimeout(() => {
      hold.done = true;
      navigator.vibrate?.(15);
      flag(at);
    }, HOLD_MS);
    held.current = hold;
  };
  const off = () => clearTimeout(held.current?.timer);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (opened() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest?.("input, textarea, select")) return;
      const at = cursorAt(useCursor.getState());
      if (e.key.toLowerCase() === "f" && at !== null) flag(Number(at));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const all = Array.from({ length: size.wide * size.high }, (_, i) => i);
  const square = (i) => {
    const flagged = board?.flags.has(i);
    if (board?.hit?.at === i) return ["hit", "💣"];
    if (board?.open.has(i)) {
      const n = board.count(i);
      return [`open n${n}`, n || ""];
    }
    if (over && flagged && !mines.has(i)) return ["wrong", "🚩"];
    if (mines.has(i) && !flagged)
      return ["", game.winners.length ? "🚩" : "💣"];
    return ["", flagged ? "🚩" : ""];
  };
  return (
    <div className="pz" data-felt="">
      <div
        className="ms-frame"
        style={{ "--wide": size.wide, "--high": size.high }}
      >
        <div
          className="ms-grid pz-board"
          onContextMenu={(e) => e.preventDefault()}
        >
          {all.map((i) => {
            const [name, what] = square(i);
            const dark =
              (i + Math.floor(i / size.wide) * (1 - (size.wide % 2))) % 2;
            return (
              <Spot
                key={i}
                id={`sq${i}`}
                className={`ms-square ${name}${dark ? " dark" : ""}`}
                disabled={!open}
                onClick={() => press(i)}
                onPointerDown={(e) => open && down(e, i)}
                onPointerUp={off}
                onPointerCancel={off}
                onContextMenu={() => open && !held.current && flag(i)}
              >
                {what}
              </Spot>
            );
          })}
          <Pointers table={table} />
        </div>
      </div>
    </div>
  );
}

// The room's Minesweeper, one board for everyone at the table at once
export default function Minesweeper() {
  const table = useTable("minesweeper", newGame, SIX, "small", null, TOGETHER);
  const { game } = table;
  const does = useDoes(table);
  const board = game && boardOf(game, does.moves);
  const left = game ? game.mines.length - board.flags.size : 0;
  return (
    <Together
      table={table}
      does={does}
      board={board ?? { did: [] }}
      lost={board?.hit && t(`${nameAt(table, board.hit.by)} opened a mine!`)}
      tips={game && game.turn !== null ? ["flag"] : []}
      beside={
        game &&
        game.turn !== null && (
          <p title={t("Mines left")}>
            <b>💣 {left}</b>
          </p>
        )
      }
      draws={{ area: ".ms-frame" }}
      everyone={
        <Level
          table={table}
          label="Size"
          levels={Object.fromEntries(
            Object.entries(SIZES).map(([k, { wide, high, mines }]) => [
              k,
              `${wide}×${high}, 💣 ${mines}`,
            ]),
          )}
        />
      }
    >
      <Board key={game?.id} table={table} board={board} does={does} />
    </Together>
  );
}
