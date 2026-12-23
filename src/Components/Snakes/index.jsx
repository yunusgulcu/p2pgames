import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import Die from "../Table/Die";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Start from "../Table/Start";
import { useRattle } from "../Table/dice";
import { useCardSounds } from "../Cards/sounds";
import Board from "./Board";
import { closeSeat, joinSeat, newGame, roll } from "./rules";
import { STEP_MS, showMs } from "./show";
import "./snakes.css";

// The room's Snakes and ladders table: two to six players, from a player's
// Start; all there is to do is throw the die
const bot = {
  play: (state, seat) => roll(state, seat),
  wait: (state) => showMs(state.last) + 700,
};
const EMPTY = {
  score: Array(SIX.length).fill(null),
  last: { n: 0, kind: "new" },
};

export default function Snakes() {
  const table = useTable("snakes", newGame, SIX, null, bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
  });
  const { game, seats, mine } = table;
  const tok = useTok();
  const rattle = useRattle();
  const { slide } = useCardSounds();
  useHeard(
    game?.last,
    ({ kind, from, hit, to }) => {
      if (kind !== "move") return;
      rattle();
      for (let i = 0; i < hit - from; i++) setTimeout(tok, i * STEP_MS);
      if (hit !== to) setTimeout(slide, (hit - from + 1) * STEP_MS);
    },
    tok,
  );
  const yours = game && mine.includes(game.turn);
  const next = game && game.turn === null && table.deal;
  useKey("n", next);
  return (
    <Table
      table={table}
      draws={{ area: ".sn-board" }}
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
            <Board state={game ?? EMPTY} table={table} />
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
            {game && game.turn !== null && (
              <Die
                thrown={game.thrown}
                at={game.thrown?.at ?? 0}
                live={table.live}
                press={yours ? () => table.act(roll(game, game.turn)) : null}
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
