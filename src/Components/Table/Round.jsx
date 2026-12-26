import { useKey } from "../../hooks/useKey";
import { Table } from ".";
import Around, { nameAt, saysOf } from "./Around";
import { Face } from "./Face";
import NextTap from "./NextTap";
import Start from "./Start";

// A game for two to six as most are laid out (Around): the board,
// `children`, or before a game Start over it, and beside it what's said
// (`says`, whose turn it is when not given), `beside` it (a die, a button)
// and the next game's, or round's (one's over: `rest`), tap. `playing`: this page's player is in
// the game; the rest is Table's and Around's.
export default function Round({
  table,
  says,
  beside,
  colours,
  counts,
  bare,
  arc,
  ring,
  clockwise,
  acts,
  rest = table.game?.phase === "over",
  children,
  ...props
}) {
  const { game, seats, mine, showing } = table;
  const over = !!game && !showing && (game.turn === null || rest);
  const next = over && table.deal;
  useKey("n", next);
  return (
    <Table
      table={table}
      bare={bare}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
      {...props}
    >
      {(plate) => (
        <Around
          table={table}
          plate={plate}
          colours={colours}
          counts={counts}
          bare={bare}
          arc={arc}
          ring={ring}
          clockwise={clockwise}
          acts={acts}
          playing={!!game && mine.some((s) => game.players[s])}
        >
          <div className="tb-middle" data-hint="" data-felt="">
            {children}
            {!game && (
              <div className="tb-lobby">
                <Start table={table} />
              </div>
            )}
          </div>
          <div className="tb-side tb-says" data-felt="">
            <p>
              <b>{says ?? saysOf(table)}</b>
            </p>
            {beside}
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
