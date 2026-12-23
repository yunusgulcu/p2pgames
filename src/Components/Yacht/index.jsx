import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, listed, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import Sheet from "./Sheet";
import Tray from "./Tray";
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

// a line drawn goes with the place it's on: the sheet's in one or in halves
const PINS = [[".yt-place", "data-at"]];

// The room's Yacht table: two to six players, from a player's Start; the
// dice are rolled in a tray beside the score sheet
export default function Yacht() {
  const table = useTable("yacht", newGame, SIX, null, bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
  });
  const { game, seats, mine, act } = table;
  const tok = useTok();
  useHeard(game?.last, ({ kind }) => kind !== "roll" && tok(), tok);
  const yours = !!game && mine.includes(game.turn);
  const rolls =
    yours && canRoll(game) ? () => act(roll(game, game.turn)) : null;
  const next = game && game.turn === null && table.deal;
  useKey("n", next);
  useKey("Enter", rolls);
  const state = game ?? EMPTY;
  const { last } = state;
  return (
    <Table
      table={table}
      bare
      draws={{ area: ".yt-sheet", pins: PINS }}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
    >
      {(plate) => (
        <Around
          table={table}
          plate={plate}
          colours
          bare
          playing={!!game && mine.some((s) => game.players[s])}
        >
          <div className="tb-middle" data-hint="" data-felt="">
            <Sheet
              state={state}
              table={table}
              plate={listed(table) ? null : plate}
            />
            {!game && (
              <div className="tb-lobby">
                <Start table={table} />
              </div>
            )}
          </div>
          <div className="tb-side tb-says" data-felt="">
            <Tray state={state} table={table} />
            <div className="yt-foot">
              <div className="yt-said">
                <p>
                  <b>{saysOf(table)}</b>
                </p>
                {/* what was marked last, as its player's turn ends */}
                {last.kind === "mark" && (
                  <p>
                    {nameAt(table, last.seat)}: {t(PLACES[last.place][0])},{" "}
                    {last.points}
                  </p>
                )}
              </div>
              {yours && (
                <button className="yt-roll" disabled={!rolls} onClick={rolls}>
                  {t("Roll")} <small>{ROLLS - game.rolls}</small>
                  <kbd aria-hidden="true">↵</kbd>
                </button>
              )}
              {next && (
                <NextTap
                  className="tb-next-alone"
                  table={table}
                  onClick={next}
                />
              )}
            </div>
          </div>
        </Around>
      )}
    </Table>
  );
}
