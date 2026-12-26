import { t } from "../../i18n";
import { seatColors, useBig } from "../Okey/constants";
import { tint } from "./Face";
import { arcOf, ringOf } from "./arc";
import "./around.css";
import "./around.float.css";
import "./arc.css";
import "./arc.float.css";
import "./big.css";
import "./big.float.css";
import "./ring.css";
import "./ring.float.css";
import "./stage.css";

// the seats of a table for two to six
export const SIX = Array.from({ length: 6 }, (_, i) => `Player ${i + 1}`);

// who plays seat `s`, a bot by its name
export const nameAt = (table, s) =>
  table.seats[s]?.bot ? table.seats[s].name : table.names[s];

// whose turn it is, or who won, in a few words
export function saysOf(table) {
  const { shown: game, mine } = table;
  if (!game) return null;
  const { winners, turn } = game;
  if (winners)
    return t(
      `${winners.map((s) => nameAt(table, s)).join(" & ")} ${winners.length > 1 ? "win" : "wins"}!`,
    );
  return mine.includes(turn)
    ? t("Your turn")
    : t(`Waiting for ${nameAt(table, turn)}`);
}

// whether a table whose board says who's who and their scores (`bare`) has
// to list the players too: before a game, and in one while there's a seat to
// take, an empty one or a bot's
export const listed = ({ game, seats, seated }) =>
  !game || seats.some((u, s) => game.players[s] && (!u || (u.bot && !seated)));

// a plate's `info` (Table) at a table that `counts`: how many a seat holds,
// `title` what of, or a round over, what it brought them (`points`)
export const held = (n, title) => ({
  value: (
    <span className="tb-counts">
      <i className="tb-held" /> {n}
    </span>
  ),
  title,
});
export const brought = (points) => ({
  value: (
    <span className="tb-counts">
      {points < 0 ? `−${-points}` : `+${points}`}
    </span>
  ),
  title: t("This round"),
});

// A table of two to six round a board (around.css), in Table's box: the
// players' plates (`plate`), in a game those in it (its `players`) and
// whoever's come for the next; `children`, the board (.tb-middle) and
// what's beside it (.tb-side). `playing`: this page has a hand in it.
// `colours`: whose what is on the board is told by their colour. `bare`: the
// players' plates only when `listed`. `counts`: hands are hidden, and how many
// each holds is on their plate (`held`). `arc(seat)`: the players round a
// half-moon table instead (arc.js), and what's on it before each.
// `ring(seat)`: on a big screen (useBig) round a whole one, what's before each
// on it, the next to play on your right, or your left where it goes round
// `clockwise`; `acts`: there are buttons under your hand. `railed`: there,
// the board a table of its own, the players beside it.
export default function Around({
  table,
  plate,
  playing,
  colours,
  counts,
  bare,
  arc,
  ring,
  clockwise,
  acts,
  railed,
  children,
}) {
  const big = useBig();
  const { game, seats, mine } = table;
  const shown = seats.flatMap((u, s) =>
    !game || u || game.players[s] ? [s] : [],
  );
  // yours, or the one you watch, nearest
  const near = mine[0] ?? table.watch.seat;
  const places = arc && arcOf(shown, near);
  const round = big && ring && ringOf(shown, near, clockwise);
  const kind = [
    playing && "playing",
    colours && "colours",
    counts && "counts",
    arc && "arc",
    round && "ring",
    round && acts && "acts",
    big && (arc || ring) && "big",
    big && railed && "railed",
  ];
  return (
    <div
      className={["tb-around", ...kind].filter(Boolean).join(" ")}
      data-felt=""
    >
      {(!bare || listed(table)) && (
        <div className="tb-seats" data-felt="">
          {shown.map((s) => {
            const at = round && round.get(s);
            return (
              <div
                key={s}
                className="tb-seat"
                style={{
                  "--seat": seatColors[tint(s)],
                  ...places?.get(s),
                  ...(at && { "--x": at.x, "--y": at.y }),
                }}
              >
                {arc?.(s)}
                {at && <div className={`tb-before ${at.side}`}>{ring(s)}</div>}
                {plate(s)}
              </div>
            );
          })}
        </div>
      )}
      {children}
    </div>
  );
}
