import { t } from "../../i18n";
import { Table, useHeard, useTable } from "../Table";
import { usePen } from "../TicTacToe/ink";
import Sheet from "./Sheet";
import bot from "./bot";
import { newGame, resign } from "./rules";
import "./hangman.float.css";

// Hangman at the table, on Tic-tac-toe's paper with its pen
export default function Hangman() {
  const table = useTable("hangman", newGame, ["Blue", "Red"], "tr", bot);
  const { game, mine } = table;
  const state = game ?? {
    ...newGame(null, [], table.mode),
    turn: null,
  };
  const scratch = usePen();
  useHeard(
    game?.last,
    ({ kind, hit }) => kind === "letter" && scratch(hit ? "x" : "o"),
    () => scratch("o"),
  );
  return (
    <Table
      table={table}
      secret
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
          <path d="M6 21V4H15V8M12 11.5A2.6 2.6 0 1 0 18 11.5 2.6 2.6 0 1 0 12 11.5M15 14V19" />
        </svg>
      )}
      everyone={
        table.setMode && (
          <label>
            <span>{t("Language")}</span>
            <select
              value={table.mode}
              onChange={(e) => table.setMode(e.target.value)}
            >
              <option value="tr">{t("Turkish")}</option>
              <option value="en">{t("English")}</option>
            </select>
          </label>
        )
      }
    >
      <Sheet state={state} table={table} />
    </Table>
  );
}
