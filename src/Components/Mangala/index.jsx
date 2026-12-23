import { Table, useHeard, useTable, useTok } from "../Table";
import Board, { COLOR } from "./Board";
import bot from "./bot";
import { STEP_MS, beaten, concede, newGame } from "./rules";

// Mangala at the table (rules.js). Everyone hears each stone put down, and
// what's taken gone to the store.
export default function Mangala() {
  const table = useTable("mangala", newGame, ["Red", "Blue"], null, bot);
  const { game, seats, mine, seated } = table;
  // the board before a game: set up, no one's turn
  const state = game ?? { ...newGame(null, []), turn: null };
  const tok = useTok();
  useHeard(
    game?.last,
    ({ kind, stones, took }) => {
      if (kind !== "sow") return;
      stones.forEach((_, i) => setTimeout(tok, (i + 1) * STEP_MS));
      const down = stones.length * STEP_MS + 400;
      took.slice(0, 3).forEach((_, i) => setTimeout(tok, down + i * 70));
    },
    tok,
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
      draws={{
        area: ".mg-board",
        sent: { by: table.near },
        turn: (spot) =>
          spot.by === table.near ? spot : { x: -spot.x, y: -spot.y },
      }}
      mark={(seat) => <i className={`mg-dot ${COLOR[seat]}`} />}
    >
      <Board state={state} table={table} />
    </Table>
  );
}
