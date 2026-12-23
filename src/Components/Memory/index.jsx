import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import { useCardSounds } from "../Cards/sounds";
import Board from "./Board";
import bot from "./bot";
import { closeSeat, joinSeat, newGame } from "./rules";
import "./memory.css";

// The room's Memory table: two to six players, from a player's Start
export default function Memory() {
  const table = useTable("memory", newGame, SIX, null, bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
  });
  const { game, seats, mine } = table;
  const sound = useCardSounds();
  useHeard(
    game?.last,
    ({ kind }) => {
      if (kind === "new") return sound.shuffle();
      sound.put();
      if (kind === "pair") setTimeout(sound.slide, 350);
    },
    sound.put,
  );
  const over = !!game && game.turn === null;
  const next = over && table.deal;
  useKey("n", next);
  return (
    <Table
      table={table}
      draws={{ area: ".mm-board" }}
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
            <Board table={table} />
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
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
