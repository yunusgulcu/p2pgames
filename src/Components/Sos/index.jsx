import { Table, useHeard, useTable } from "../Table";
import { usePen } from "../TicTacToe/ink";
import Sheet from "./Sheet";
import bot from "./bot";
import { madeBy, newGame, resign } from "./rules";

// SOS at the table, on Tic-tac-toe's paper with its pen
export default function Sos() {
  const table = useTable("sos", newGame, ["Blue", "Red"], null, bot);
  const { game, mine } = table;
  const state = game ?? { ...newGame(null, []), turn: null };
  const scratch = usePen();
  useHeard(
    game?.last,
    ({ kind, at, made }) => {
      if (kind !== "write") return;
      scratch(game.cells[at] === "O" ? "o" : "x");
      if (made) setTimeout(() => scratch("line"), 350);
    },
    () => scratch("o"),
  );
  return (
    <Table
      table={table}
      end={
        mine.length > 0 &&
        game &&
        game.turn !== null &&
        (() =>
          table.act(
            resign(game, mine.includes(game.turn) ? game.turn : mine[0]),
          ))
      }
      ending="Resign"
      draws={{ area: ".tt-sheet" }}
      mark={(seat) => (
        <svg className={`tt-glyph ${seat ? "o" : "x"}`} viewBox="0 0 24 24">
          <path d="M16 8.5C14.5 5.5 8 6 8.5 9.5 9 12.5 15.5 11.5 15.5 15 15.5 18.5 9 18.5 7.5 15.5" />
        </svg>
      )}
      info={(seat) => ({ value: madeBy(state, seat), title: "SOS" })}
    >
      <Sheet state={state} table={table} />
    </Table>
  );
}
