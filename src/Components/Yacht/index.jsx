import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import { useRattle } from "../Table/dice";
import Card from "./Card";
import bot from "./bot";
import {
  PLACES,
  ROLLS,
  canRoll,
  closeSeat,
  joinSeat,
  newGame,
  roll,
} from "./rules";
import "./yacht.css";
import "./yacht.float.css";

const EMPTY = {
  ...newGame(null, SIX),
  turn: null,
  last: { n: 0, kind: "new" },
};

// The room's Yacht table: two to six players, from a player's Start; the
// dice are rolled beside the card
export default function Yacht() {
  const table = useTable("yacht", newGame, SIX, null, bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
  });
  const { game, seats, mine, act } = table;
  const rattle = useRattle();
  const tok = useTok();
  useHeard(game?.last, ({ kind }) => (kind === "roll" ? rattle() : tok()), tok);
  const yours = !!game && mine.includes(game.turn);
  const rolls =
    yours && canRoll(game) ? () => act(roll(game, game.turn)) : null;
  const next = game && game.turn === null && table.deal;
  useKey("n", next);
  useKey("Enter", rolls);
  const { last } = game ?? EMPTY;
  return (
    <Table
      table={table}
      draws={{ area: ".yt-board" }}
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
            <Card state={game ?? EMPTY} table={table} />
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
            {game && last.kind === "mark" && (
              <p>
                {nameAt(table, last.seat)}: {t(PLACES[last.place][0])},{" "}
                {last.points}
              </p>
            )}
            {yours && (
              <button className="yt-roll" disabled={!rolls} onClick={rolls}>
                {t("Roll")} <small>{ROLLS - game.rolls}</small>
                <kbd aria-hidden="true">↵</kbd>
              </button>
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
