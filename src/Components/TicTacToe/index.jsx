import { Table, useHeard, useTable } from "../Table";
import Sheet, { Glyph } from "./Sheet";
import bot from "./bot";
import { usePen } from "./ink";
import { newGame } from "./rules";

// Everyone hears a mark drawn as it's drawn (Sheet.jsx), then the big one
// over a board it takes (Super), then a win's line. A new level is heard
// as an O.
function useMarks(game) {
  const scratch = usePen();
  useHeard(
    game?.last,
    ({ kind, cell, took }) => {
      if (kind !== "mark") return;
      const mark = game.cells[cell] ? "o" : "x";
      scratch(mark);
      if (took) setTimeout(() => scratch(mark), 380);
      if (game.winner) setTimeout(() => scratch("line"), took ? 800 : 380);
    },
    () => scratch("o"),
  );
}

export default function TicTacToe() {
  const table = useTable("tictactoe", newGame, ["X", "O"], "classic", bot);
  useMarks(table.game);
  // the sheet before a game: empty, the game chosen, no one's turn
  const blank = { ...newGame(null, [], table.mode), turn: null };
  return (
    <Table
      table={table}
      draws={{ area: ".tt-sheet" }}
      mark={(seat) => <Glyph seat={seat} />}
    >
      <Sheet state={table.game ?? blank} table={table} />
    </Table>
  );
}
