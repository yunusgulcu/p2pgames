import { t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { tint } from "./Face";
import "./around.css";
import "./around.float.css";

// the seats of a table for two to six
export const SIX = Array.from({ length: 6 }, (_, i) => `Player ${i + 1}`);

// who plays seat `s`, a bot by its name
export const nameAt = (table, s) =>
  table.seats[s]?.bot ? table.seats[s].name : table.names[s];

// whose turn it is, or who won, in a few words
export function saysOf(table) {
  const { game, mine } = table;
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

// A table of two to six round a board (around.css), in Table's box: the
// players' plates (`plate`), in a game those in it (its `players`) and
// whoever's come for the next; `children`, the board (.tb-middle) and
// what's beside it (.tb-side). `playing`: this page has a hand in it.
// `colours`: whose what is on the board is told by their colour.
export default function Around({ table, plate, playing, colours, children }) {
  const { game, seats } = table;
  return (
    <div
      className={`tb-around${playing ? " playing" : ""}${colours ? " colours" : ""}`}
      data-felt=""
    >
      <div className="tb-seats" data-felt="">
        {seats.map(
          (u, s) =>
            (!game || u || game.players[s]) && (
              <div
                key={s}
                className="tb-seat"
                style={{ "--seat": seatColors[tint(s)] }}
              >
                {plate(s)}
              </div>
            ),
        )}
      </div>
      {children}
    </div>
  );
}
