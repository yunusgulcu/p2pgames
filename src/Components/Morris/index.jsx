import { t } from "../../i18n";
import { Table, useHeard, useTable, useTok } from "../Table";
import Board from "./Board";
import bot from "./bot";
import { left, newGame, resign } from "./rules";

// Nine men's morris at the table (rules.js)
export default function Morris() {
  const table = useTable("morris", newGame, ["White", "Black"], "fly", bot);
  const { game, mine } = table;
  const state = game ?? { ...newGame(null, []), turn: null };
  const tok = useTok();
  useHeard(game?.last, ({ kind }) => kind !== "new" && tok(), tok);
  return (
    <Table
      table={table}
      draws={{ area: ".mo-board" }}
      mark={(seat) => <i className={`mo-dot${seat ? " black" : ""}`} />}
      info={(seat) => ({ value: left(state, seat), title: t("Pieces left") })}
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
      everyone={
        table.setMode && (
          <label>
            <span>{t("Three pieces left fly")}</span>
            <input
              type="checkbox"
              checked={table.mode === "fly"}
              onChange={(e) => table.setMode(e.target.checked ? "fly" : "walk")}
            />
          </label>
        )
      }
    >
      <Board state={state} table={table} />
    </Table>
  );
}
