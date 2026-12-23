import { sortBy } from "lodash";
import { Dialog } from "../Saves";
import { t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { TITLES, numberOf, winners } from "./history";
import "./awards.css";
import "./awards.float.css";

// the titles, like by like, and what each counts
const WHAT = {
  took: "Discards taken",
  fed: "Discards others took",
  claimed: "Claimed out of turn",
  caught: "Tiles caught",
  dropped: "Own tiles caught",
  wrong: "Wrong calls",
  crowned: "Threw the tile that finished it",
  burned: "Okeys thrown away",
  first: "Rounds opened first",
  big: "Most tiles in an opening",
  built: "Added to others' melds",
  finished: "Rounds finished",
  late: "Rounds never opened",
  flourish: "Finished with an okey",
  missed: "Finishes missed",
  close: "Lost with a tile or two left",
  held: "Turns an opening was held back",
  quick: "Time a turn, past the wait",
  slow: "Longest turn",
  okeys: "Okeys drawn",
  again: "Drew what they'd just thrown",
  hoarded: "Okeys left in hand",
  heavy: "Most points in a round",
  climbed: "Places climbed",
  knocks: "Knocks on the table",
  pours: "Drinks poured",
  spins: "Fake okeys spun",
  moved: "Tiles moved on the rack",
  away: "Minutes away",
};
const TIMES = ["quick", "slow"];

const toMiddle = (row) => row?.scrollIntoView({ block: "center" });

// The game's every title in full, opened from one won (AmericanoTable.jsx):
// a row each, a column a player (`all`, its summary's), whoever has the
// most of it marked, the row of the one tapped (`title`) highlighted and
// scrolled to where they don't all fit. A title nobody has any of is left out.
export function Awards({ all, title, onClose }) {
  const players = sortBy(
    all.filter((p) => p.result),
    "seat",
  );
  const shown = (p, k) => {
    const n = numberOf(p, k);
    if (n === null) return "";
    if (!TIMES.includes(k)) return n;
    const digits = { maximumFractionDigits: k === "quick" ? 1 : 0 };
    return t(`${(n / 1000).toLocaleString(undefined, digits)} s`);
  };
  return (
    <Dialog title={t("Titles")} className="awards" onClose={onClose}>
      <div className="award-list">
        <table>
          <thead>
            <tr>
              <td />
              {players.map((p) => (
                <th
                  key={p.id}
                  style={{ "--c": seatColors[p.seat] }}
                  scope="col"
                >
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(WHAT).map(([k, what]) => {
              const best = winners(players, k);
              const tapped = k === title;
              return (
                best.length > 0 && (
                  <tr
                    key={k}
                    className={tapped ? "tapped" : undefined}
                    ref={tapped ? toMiddle : undefined}
                  >
                    <th scope="row">
                      <b>{t(TITLES[k].name)}</b> <small>{t(what)}</small>
                    </th>
                    {players.map((p) => (
                      <td
                        key={p.id}
                        className={best.includes(p) ? "best" : undefined}
                      >
                        {shown(p, k)}
                      </td>
                    ))}
                  </tr>
                )
              );
            })}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
