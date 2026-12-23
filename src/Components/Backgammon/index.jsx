import { useLeftHome } from "../../hooks/useStore";
import { Table, useHeard, useTable, useTok } from "../Table";
import { t } from "../../i18n";
import Board from "./Board";
import bot from "./bot";
import { beaten, concede, newGame, pips } from "./rules";
import "./backgammon.css";
import "./roll.css";
import Checkers from "../Checkers/Board";
import checkersBot from "../Checkers/bot";
import { newGame as newCheckers } from "../Checkers/rules";

// The room's game at its table (Table: its own Yjs map, the seats, ⋯),
// the rules' state in rules.js; or, its other modes (the site's menu),
// checkers on the back of the case (Checkers/): "checkers" or "dama", a
// game's `mode` saying which (none: backgammon, "tavla")
const newGameOf = (prev, ids, mode, rolled) =>
  mode === "tavla"
    ? newGame(prev, ids, rolled?.dice)
    : newCheckers(prev, ids, mode);
const botOf = {
  play: (s, seat) => (s.mode ? checkersBot : bot).play(s, seat),
  wait: (s) => (s.mode ? 900 : bot.wait(s)),
};
// checkers before a game: set up, no one's turn
const blank = (mode) => ({ ...newCheckers(null, [], mode), turn: null });

const NO_SEATS = [null, null];

// the board before a game: set up, no dice, no one's turn, no roll yet
// (the first game's opening dice are tossed, Board.jsx)
const SET_UP = {
  ...newGame(null, NO_SEATS, [2, 1]),
  turn: -1,
  by: -1,
  dice: [],
  left: [],
  opening: null,
  rolled: 0,
};

// Everyone hears a piece put down: a checker's toks are the board's
// (Board.jsx, by the stops it shows), a checkers piece's hop one here. A
// new level toks at itself, to be heard as it's set.
function useTableSounds(last) {
  const tak = useTok();
  useHeard(last, ({ kind }) => kind === "hop" && setTimeout(tak, 300), tak);
}

export default function Backgammon() {
  const table = useTable(
    "backgammon",
    newGameOf,
    ["White", "Black"],
    "tavla",
    botOf,
    {
      points: (mode) => mode === "tavla",
      swaps: (mode) => mode !== "tavla",
    },
  );
  const { game } = table;
  // the game's own kind, or before one, the one picked
  const mode = game ? (game.mode ?? "tavla") : table.mode;
  const tavla = mode === "tavla";
  const state = game ?? (tavla ? SET_UP : blank(mode));
  useTableSounds(game?.last);
  const { left, setLeft } = useLeftHome();
  // where a line drawn is on the board as this page sees it:
  // the backgammon board's halves change sides (your home's always at the
  // bottom, on the right or the left as each likes), the checkers board
  // turns round (Checkers/Board.jsx)
  const on = {
    area: tavla ? ".bg-board" : ".ck-board",
    sent: { by: table.near, left },
    turn: (spot) => {
      const theirs = spot.by !== table.near;
      if (!tavla) return theirs ? { x: -spot.x, y: -spot.y } : spot;
      return {
        x: spot.left === left ? spot.x : -spot.x,
        y: theirs ? -spot.y : spot.y,
      };
    },
  };
  // too far behind to win, they can call it a game; a bot's is said for it
  const behind = tavla && game ? beaten(game) : null;
  const calls =
    behind !== null &&
    (table.mine.includes(behind) || (table.seated && table.seats[behind]?.bot));
  return (
    <Table
      table={table}
      end={calls && (() => table.act(concede(game, behind)))}
      ending={`It's a game: ${table.names[1 - behind]} wins`}
      draws={on}
      tips={tavla ? ["best"] : []}
      mark={(s) => <i className={`bg-dot ${s ? "black" : "white"}`} />}
      info={
        tavla
          ? (s) => ({ value: pips(state.checkers[s]), title: t("Pips to go") })
          : null
      }
      device={
        tavla && (
          <label>
            <span>{t("Home on the left")}</span>
            <input
              type="checkbox"
              checked={left}
              onChange={(e) => setLeft(e.target.checked)}
            />
          </label>
        )
      }
    >
      {tavla ? (
        <Board
          state={state}
          live={table.live}
          mine={table.mine}
          viewer={table.near}
          across={table.across}
          left={left}
          names={table.names}
          note={table.note}
          table={table}
        />
      ) : (
        <Checkers state={state} table={table} />
      )}
    </Table>
  );
}
