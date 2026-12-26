import { useMemo, useRef } from "react";
import { Table, useHeard, useTable, useTok } from "../Table";
import { Face } from "../Table/Face";
import Around, { SIX, nameAt } from "../Table/Around";
import Play from "./Play";
import bot from "./bot";
import { shown } from "./letters";
import { checked, closeSeat, joinSeat, newGame } from "./rules";
import { useWords } from "./words";
import "./wordtiles.css";
import "./wordtiles.float.css";

// The room's Word tiles table (Table: its own Yjs map, the seats, ⋯), the
// rules' state in rules.js: two to six players, from a player's Start. The
// tiles you put down are your page's alone till you play them; everyone's
// hand is in the room's state, shown only to its player, as at the Okey
// table.
// The score sheet: a row a round, each seat's word (the one along the tiles
// laid) and all it scored, over them what one who joined in the middle came
// in with, and at the end the tiles left in hand
function sheetOf({ hands, moves, level, ends, score, mode }) {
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
  if (level)
    rows.unshift({
      key: "level",
      label: "+",
      cells: seats.map((s) => level[s] ?? ""),
    });
  if (ends)
    rows.push({ key: "ends", label: "±", cells: seats.map((s) => ends[s]) });
  const totals = seats.map((s) => score[s]);
  const lead = totals.some((v) => v !== totals[0]) && Math.max(...totals);
  return { seats, rows, lead };
}

export default function WordTiles() {
  // the move that ends a turn out of time (Play)
  const late = useRef(null);
  const room = useTable("wordtiles", newGame, SIX, "tr", bot, {
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
    timeOut: (game, seat) => late.current(game, seat),
    holds: (game, seat) => !!game.hands[seat],
  });
  // at a public table the board has only the word list's words on it,
  // whatever another page wrote there (rules.js): none till the list's come,
  // and no move from here till then, which would write that board back
  const open = room.open && !!room.game;
  const list = useWords(open ? room.game.mode : null);
  const game = useMemo(
    () => (open ? checked(room.game, list?.has ?? (() => false)) : room.game),
    [open, room.game, list],
  );
  const table = { ...room, game, act: open && !list ? () => {} : room.act };
  const { seats } = table;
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
        <Around table={table} plate={plate} playing={playing}>
          <Play table={table} late={late} />
        </Around>
      )}
    </Table>
  );
}
