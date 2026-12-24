import { sortBy } from "lodash-es";
import { useEscape } from "../../hooks/useKey";
import { t } from "../../i18n";
import Board from "../Checkers/Board";
import { Table, useHeard, useTable, useTok } from "../Table";
import bot from "./bot";
import Piece from "./Piece";
import * as rules from "./rules";
import "./chess.css";
import "./chess.float.css";

// Chess at the table, on the checkers' board (Checkers/Board.jsx), by its
// own rules (rules.js)

const NAMES = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" };
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const worth = (kinds) => kinds.reduce((sum, k) => sum + WORTH[k], 0);

// what a pawn on the last row becomes: its player's pick, or a tap beside
// it to leave the pawn where it was
function Becomes({ seat, over, pick, close }) {
  useEscape(close);
  // the arrows go from one to the next, as over the board
  const step = (e) => {
    const way = { ArrowLeft: "previous", ArrowRight: "next" }[e.key];
    if (way) e.target[`${way}ElementSibling`]?.focus();
  };
  return (
    <div
      className="cs-becomes"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        className={over ? "over" : undefined}
        role="dialog"
        aria-label={t("The pawn becomes")}
        onKeyDown={step}
      >
        {rules.BECOMES.map((kind) => (
          <button
            key={kind}
            autoFocus={kind === "q"}
            aria-label={t(NAMES[kind])}
            title={t(NAMES[kind])}
            onClick={() => pick(kind)}
          >
            <Piece seat={seat} kind={kind} />
          </button>
        ))}
      </div>
    </div>
  );
}

// what `seat` has taken, the pawns first, and how much more it's worth
function Taken({ taken, seat }) {
  const theirs = taken[1 - seat];
  const more = worth(theirs) - worth(taken[seat]);
  if (!theirs.length) return null;
  return (
    <div className="cs-taken">
      {sortBy(theirs, (k) => WORTH[k]).map((kind, i) => (
        <Piece key={i} seat={1 - seat} kind={kind} />
      ))}
      {more > 0 && <b>+{more}</b>}
    </div>
  );
}

export default function Chess() {
  const table = useTable(
    "chess",
    rules.newGame,
    ["White", "Black"],
    "chess",
    bot,
    { swaps: () => true },
  );
  const { game, mine, near, across } = table;
  // the board before a game: set up, no one's turn
  const state = game ?? { ...rules.newGame(null, []), turn: null };
  const tok = useTok();
  useHeard(
    game?.last,
    ({ kind, took }) => {
      if (kind !== "hop") return;
      setTimeout(tok, 300);
      if (took) setTimeout(tok, 400);
    },
    tok,
  );
  const { last } = state;
  // whose king is in check, its square
  const checked = state.cells.findIndex(
    (p) => p?.kind === "k" && p.seat === state.check,
  );
  const lit = (i) =>
    [
      state.cells[i] && " full",
      (i === last.from || i === last.to) && " last",
      i === checked && " check",
    ]
      .filter(Boolean)
      .join("");
  const draw = ({ seat, kind }) => ({
    // face to face, each side's stand up for its own player
    className: `cs-piece${across && seat !== near ? " over" : ""}`,
    children: <Piece seat={seat} kind={kind} />,
  });
  const playing = mine.length > 0 && game && game.turn !== null;
  return (
    <Table
      table={table}
      end={
        playing &&
        (() =>
          table.act(
            rules.resign(game, mine.includes(game.turn) ? game.turn : mine[0]),
          ))
      }
      ending="Resign"
      tips={playing && !mine.includes(game.turn) ? ["plan"] : []}
      draws={{
        area: ".ck-board",
        sent: { by: near },
        turn: (spot) => (spot.by === near ? spot : { x: -spot.x, y: -spot.y }),
      }}
      mark={(seat) => <Piece className="cs-mark" seat={seat} kind="k" />}
    >
      <Board
        state={state}
        table={table}
        rules={rules}
        draw={draw}
        lit={lit}
        beside={(seat) => <Taken taken={state.taken} seat={seat} />}
        Asks={Becomes}
      />
    </Table>
  );
}
