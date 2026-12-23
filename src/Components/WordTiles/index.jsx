import { useRef } from "react";
import { Table, useHeard, useTable, useTok } from "../Table";
import { Face } from "../Table/Face";
import Play, { nameAt } from "./Play";
import bot from "./bot";
import { shown } from "./letters";
import { newGame } from "./rules";
import "./wordtiles.css";
import "./wordtiles.float.css";

// The room's Word tiles table (Table: its own Yjs map, the seats, ⋯), the
// rules' state in rules.js: two to six players, from a player's Start. The
// tiles you put down are your page's alone till you play them; everyone's
// hand is in the room's state, shown only to its player, as at the Okey
// table.
const SIDES = Array.from({ length: 6 }, (_, i) => `Player ${i + 1}`);

// The score sheet: a row a round, each seat's word (the one along the tiles
// laid) and all it scored, and at the end the tiles left in hand
function sheetOf({ hands, moves, ends, score, mode }) {
  const seats = hands.flatMap((h, s) => (h ? [s] : []));
  const own = seats.map((s) => moves.filter((m) => m.seat === s));
  const cell = (m) => {
    if (!m) return "";
    if (!m.words) return "⇄";
    if (!m.words.length) return "–";
    return (
      <>
        {shown(m.words[0], mode)} <b>{m.points}</b>
      </>
    );
  };
  const rows = Array.from(
    { length: Math.max(...own.map((m) => m.length)) },
    (_, i) => ({ key: i, label: i + 1, cells: own.map((m) => cell(m[i])) }),
  );
  if (ends)
    rows.push({ key: "ends", label: "±", cells: seats.map((s) => ends[s]) });
  const totals = seats.map((s) => score[s]);
  const lead = totals.some((v) => v !== totals[0]) && Math.max(...totals);
  return { seats, rows, lead };
}

export default function WordTiles() {
  // the move that ends a turn out of time (Play)
  const late = useRef(null);
  const table = useTable("wordtiles", newGame, SIDES, "tr", bot, {
    lobby: true,
    min: 2,
    timeOut: (game, seat) => late.current(game, seat),
    holds: (game, seat) => !!game.hands[seat],
  });
  const { game, seats } = table;
  // everyone hears a word laid, someone else's a tile at a time as it comes
  // down (wordtiles.css); a new sound level is heard as a tile
  const tok = useTok();
  useHeard(
    game?.last,
    ({ put = [] }) => {
      const own = table.mine.includes(game.moves.at(-1)?.seat);
      (own ? put.slice(0, 1) : put).forEach((_, i) => setTimeout(tok, i * 90));
    },
    tok,
  );
  const yours = game && table.mine.includes(game.turn);
  const playing = game && table.mine.some((s) => game.hands[s]);
  const on = playing && game.turn !== null;
  return (
    <Table
      table={table}
      draws={{ area: ".wt-board" }}
      tips={!on ? [] : yours ? ["square", "rack"] : ["early", "rack"]}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
      sheet={game && sheetOf(game)}
    >
      {(plate) => (
        <div className={`wt-table${playing ? " playing" : ""}`} data-felt="">
          <div className="wt-seats" data-felt="">
            {/* in a game, those in it, and whoever's come for the next */}
            {seats.map(
              (u, s) =>
                (!game || u || game.hands[s]) && (
                  <div key={s} className="wt-seat">
                    {plate(s)}
                  </div>
                ),
            )}
          </div>
          <Play table={table} late={late} />
        </div>
      )}
    </Table>
  );
}
