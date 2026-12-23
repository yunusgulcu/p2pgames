import { t } from "../../i18n";
import { Table, useHeard, useTable } from "../Table";
import { usePen } from "../TicTacToe/ink";
import Sheet from "./Sheet";
import bot from "./bot";
import { beaten, boxesWon, concede, newGame } from "./rules";

// Dots and boxes at the table, on Tic-tac-toe's paper with its pen
export default function Dots() {
  const table = useTable("dots", newGame, ["Blue", "Red"], null, bot);
  const { game, seats, mine, seated } = table;
  const state = game ?? { ...newGame(null, []), turn: null };
  const scratch = usePen();
  useHeard(
    game?.last,
    ({ kind, took }) => {
      if (kind !== "line") return;
      scratch("x");
      if (took.length) setTimeout(() => scratch("line"), 250);
    },
    () => scratch("x"),
  );
  // too far behind to win, they can call it a game; a bot's is said for it
  const behind = game ? beaten(game) : null;
  const calls =
    behind !== null &&
    (mine.includes(behind) || (seated && seats[behind]?.bot));
  return (
    <Table
      table={table}
      end={calls && (() => table.act(concede(game, behind)))}
      ending={`It's a game: ${table.names[1 - behind]} wins`}
      draws={{ area: ".tt-sheet" }}
      mark={(seat) => (
        <svg className={`tt-glyph ${seat ? "o" : "x"}`} viewBox="0 0 24 24">
          <path d="M7 7h10v10H7z" />
        </svg>
      )}
      info={(seat) => ({ value: boxesWon(state, seat), title: t("Boxes") })}
    >
      <Sheet state={state} table={table} />
    </Table>
  );
}
