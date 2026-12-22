import { useState } from "react";
import { sortBy } from "lodash";
import { Dialog } from "../Saves";
import { t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { TITLES, numberOf, winners } from "./history";
import "./awards.css";

// the titles a few to a tab, so each fits a screen, and what each counts
const TABS = [
  [
    "Discards",
    {
      took: "Discards taken",
      fed: "Discards others took",
      claimed: "Claimed out of turn",
      caught: "Tiles caught",
      dropped: "Own tiles caught",
      wrong: "Wrong calls",
    },
  ],
  [
    "Melds",
    {
      first: "Rounds opened first",
      big: "Most tiles in an opening",
      built: "Added to others' melds",
      finished: "Rounds finished",
      late: "Rounds never opened",
      missed: "Finishes missed",
    },
  ],
  [
    "Luck and pace",
    {
      quick: "Time a turn",
      slow: "Time a turn",
      okeys: "Okeys drawn",
      hoarded: "Okeys left in hand",
      heavy: "Most points in a round",
      climbed: "Places climbed",
    },
  ],
  [
    "The table",
    {
      knocks: "Knocks on the table",
      pours: "Drinks poured",
      spins: "Fake okeys spun",
      moved: "Tiles moved on the rack",
      away: "Minutes away",
    },
  ],
];
const TIMES = ["quick", "slow"];

// The game's every title in full, opened from one won (AmericanoTable.jsx):
// a row each, a column a player (`all`, its summary's), whoever has the
// most of it marked, the row of the one tapped (`title`) highlighted. A
// title nobody has any of is left out.
export function Awards({ all, title, onClose }) {
  const players = sortBy(
    all.filter((p) => p.result),
    "seat",
  );
  const tabs = TABS.map(([name, what]) => [
    name,
    Object.entries(what).filter(([k]) => winners(players, k).length),
  ]).filter(([, rows]) => rows.length);
  const [tab, setTab] = useState(() =>
    Math.max(
      0,
      tabs.findIndex(([, rows]) => rows.some(([k]) => k === title)),
    ),
  );
  const shown = (p, k) => {
    const n = numberOf(p, k);
    if (n === null) return "";
    return TIMES.includes(k) ? t(`${Math.round(n / 1000)} s`) : n;
  };
  return (
    <Dialog title={t("Titles")} className="awards" onClose={onClose}>
      <div className="award-tabs" role="tablist">
        {tabs.map(([name], i) => (
          <button
            key={name}
            role="tab"
            aria-selected={i === tab}
            onClick={() => setTab(i)}
          >
            {t(name)}
          </button>
        ))}
      </div>
      <table role="tabpanel">
        <thead>
          <tr>
            <td />
            {players.map((p) => (
              <th key={p.id} style={{ "--c": seatColors[p.seat] }} scope="col">
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabs[tab]?.[1].map(([k, what]) => {
            const best = winners(players, k);
            return (
              <tr key={k} className={k === title ? "tapped" : undefined}>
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
            );
          })}
        </tbody>
      </table>
    </Dialog>
  );
}
