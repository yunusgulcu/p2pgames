import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import Die from "../Table/Die";
import { THROW_MS } from "../Table/toss";
import Board from "./Board";
import bot from "./bot";
import { closeSeat, joinSeat, movable, move, newGame, roll } from "./rules";
import { STEP_MS, showMs } from "./show";
import "./ludo.css";

// The room's Kızma birader table: two to four players, from a player's Start
const FOUR = SIX.slice(0, 4);
// the board before a game: everyone's four in their yards
const EMPTY = { ...newGame(null, FOUR), turn: null };

export default function Ludo() {
  const table = useTable("ludo", newGame, FOUR, null, bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
    shows: (last) => (last.kind === "roll" ? THROW_MS : showMs(last)),
  });
  const { game, seats, mine } = table;
  const state = game ?? EMPTY;
  const tok = useTok();
  useHeard(
    game?.last,
    (last) => {
      for (let ms = 0; ms < showMs(last); ms += STEP_MS) setTimeout(tok, ms);
      if (last.sent) setTimeout(tok, showMs(last) + 120);
    },
    tok,
  );
  // yours to throw; thrown, with one piece it can move, a tap moves that
  const yours = game && !table.showing && mine.includes(game.turn);
  const can = yours ? movable(game) : null;
  const press = !can
    ? null
    : game.die === null
      ? () => table.act(roll(game, game.turn))
      : can.length === 1
        ? () => table.act(move(game, game.turn, can[0]))
        : null;
  const next = game && !table.showing && game.turn === null && table.deal;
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
          <div className="tb-side tb-says" data-felt="">
            <p>
              <b>{saysOf(table)}</b>
            </p>
            {game && (
              <Die
                thrown={game.thrown}
                at={game.thrown?.at ?? 0}
                live={table.live}
                press={press}
                say={game.die === null ? "Roll" : "Move"}
              />
            )}
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
