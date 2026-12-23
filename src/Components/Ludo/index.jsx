import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import { useRattle } from "../Table/dice";
import Board from "./Board";
import Die from "./Die";
import bot from "./bot";
import { newGame } from "./rules";
import { STEP_MS, showMs } from "./show";
import "./ludo.css";
import "./ludo.float.css";

// The room's Kızma birader table: two to four players, from a player's Start
const FOUR = SIX.slice(0, 4);
// the board before a game: everyone's four in their yards
const EMPTY = { ...newGame(null, FOUR), turn: null };

export default function Ludo() {
  const table = useTable("ludo", newGame, FOUR, null, bot, {
    lobby: true,
    min: 2,
  });
  const { game, seats, mine } = table;
  const state = game ?? EMPTY;
  const tok = useTok();
  const rattle = useRattle();
  useHeard(
    game?.last,
    (last) => {
      if (last.kind === "roll") return rattle();
      for (let ms = 0; ms < showMs(last); ms += STEP_MS) setTimeout(tok, ms);
      if (last.sent) setTimeout(tok, showMs(last) + 120);
    },
    tok,
  );
  const next = game && game.turn === null && table.deal;
  useKey("n", next);
  return (
    <Table
      table={table}
      draws={{ area: ".ld-board" }}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
    >
      {(plate) => (
        <Around
          table={table}
          plate={plate}
          colours
          playing={!!game && mine.some((s) => game.players[s])}
        >
          <div className="tb-middle" data-hint="" data-felt="">
            <Board state={state} table={table} />
            {!game && (
              <div className="tb-lobby">
                <Start table={table} />
              </div>
            )}
          </div>
          <div className="tb-side tb-says ld-side" data-felt="">
            <p>
              <b>{saysOf(table)}</b>
            </p>
            {game && game.turn !== null && <Die state={game} table={table} />}
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
