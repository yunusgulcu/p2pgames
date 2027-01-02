import { useState } from "react";
import { sortBy } from "lodash-es";
import { Dialog } from "../Saves";
import { locale, t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { useAuthStore } from "../../hooks/useStore";
import { useSharedSummary } from "./store";
import { TITLES, numberOf, titlesOf, winners } from "./history";
import { tint } from "../Table/Face";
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
  open: "Blocks missed",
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
  doubles: "Doubles rolled",
  hits: "Checkers sent to the bar",
  entered: "Back in from the bar at the first roll",
  spared: "Hits passed up",
  stayed: "Turns a checker could have been borne off",
  taken: "Taken from the other side",
  kings: "Kings made",
  checks: "Checks given",
  promoted: "Pawns promoted",
  extra: "Turns won again",
  boxes: "Boxes closed",
  sos: "SOS made",
  tricks: "Tricks taken",
  high: "Highest bid taken",
  made: "Bids made",
  broke: "Bids missed",
  none: "Deals without a trick",
  cuts: "Tricks taken with a trump",
  passes: "Bids passed",
  best: "Most points in a turn",
  long: "Letters in the longest word",
  words: "Words made",
  crossed: "Most words in a turn",
  sevens: "All seven tiles at once",
  jokers: "Stars laid",
  idle: "Turns without a word",
  sent: "Pieces sent back",
  returned: "Own pieces sent back",
  sixes: "Sixes rolled",
  yachts: "Yachts rolled",
  straights: "Straights rolled",
  zeros: "Places taken for 0",
  firsts: "Marked at the first roll",
  topmark: "Most points in one place",
  stung: "Cards drawn for their 7s",
  eaten: "Cards drawn for others' 7s",
  aces: "Aces played",
  jacks: "Suits named",
  skips: "Players skipped",
  handful: "Most cards held at once",
  twins: "Doubles laid",
  drawn: "Tiles drawn from the yard",
  blocked: "Turns others had to pass",
  jackpot: "Most points in a round won",
  struck: "Shots that hit",
  splash: "Shots in the water",
  volley: "Most hits in a row",
  climbs: "Ladders climbed",
  slides: "Snakes slid down",
  fall: "Squares lost to one snake",
  stuck: "Rolls that moved nothing",
  pairs: "Pairs found",
  run: "Most pairs in a turn",
  recalled: "Pairs remembered",
  luck: "Pairs found by luck",
  forgot: "Pairs seen and not found",
  lows: "Rounds at the bottom",
  pistis: "Pişti made",
  swept: "Cards taken",
  folds: "Hands folded",
  raises: "Raises",
  allins: "Times all in",
  asked: "Cards asked for",
  dared: "Bets doubled",
  misfits: "Cards taken with no pair",
  visits: "Times they drew the king",
  widowed: "Rounds left with the king",
  walls: "Walls put up",
  steps: "Steps taken",
  claims: "Tiles claimed",
  potted: "Pieces potted",
  fouls: "Fouls",
  caroms: "Points made",
  rails: "Cushions touched",
  almost: "Both balls, too few cushions",
  mills: "Mills made",
};
const TIMES = ["quick", "slow"];
// only Okey's turns have a wait in them, and rounds to finish
const NOT_OKEY = { quick: "Time a turn", missed: "Wins missed" };
const whatOf = (k, game) => (game !== "okey" && NOT_OKEY[k]) || WHAT[k];

const toMiddle = (row) => row?.scrollIntoView({ block: "center" });

// The game's every title in full, opened from one won (useTitles):
// a row each, a column a player (`all`, its summary's), whoever has the
// most of it marked, the row of the one tapped (`title`) highlighted and
// scrolled to where they don't all fit. A title nobody has any of is left out.
function Awards({ all, title, game, onClose }) {
  const players = sortBy(
    all.filter((p) => p.result),
    "seat",
  );
  const shown = (p, k) => {
    const n = numberOf(p, k);
    if (n === null) return "";
    if (!TIMES.includes(k)) return n;
    const digits = { maximumFractionDigits: k === "quick" ? 1 : 0 };
    return t(`${(n / 1000).toLocaleString(locale(), digits)} s`);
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
                  style={{
                    "--c": seatColors[game === "okey" ? p.seat : tint(p.seat)],
                  }}
                  scope="col"
                >
                  {/* (a bot's sign takes the room of its name) */}
                  {p.name?.replace("🤖 ", "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {titlesOf(game).map((k) => {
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
                      <b>{t(TITLES[k].name)}</b>{" "}
                      <small>{t(whatOf(k, game))}</small>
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

// The titles of a finished game `id` (null: none finished) of `game`
// (gameOf), at every table that gives them: `of(seat)`, the tap that opens
// them all from the one whoever has the seat at the end won, null for none
// (`narrow`, a trophy for its name); `any`, the same with nobody's named;
// and the `dialog` it opens
export function useTitles(id, game) {
  const me = useAuthStore((s) => s.currentUser?.id);
  const all = useSharedSummary(id, me, game);
  const [award, setAward] = useState(null);
  const button = (title, says, shows) => (
    <button
      key={title}
      className="title"
      aria-label={t(says)}
      onClick={() => setAward(title)}
    >
      {shows}
    </button>
  );
  const of = (seat, narrow) => {
    // one who left before the end has no result
    const won = all?.find((x) => x.seat === seat && x.result)?.title;
    if (!won) return null;
    const { name } = TITLES[won];
    return button(won, name, narrow ? "🏆" : t(name));
  };
  return {
    of,
    any: all?.some((p) => p.title) ? button("all", "Titles", "🏆") : null,
    dialog: award && all && (
      <Awards
        all={all}
        title={award}
        game={game}
        onClose={() => setAward(null)}
      />
    ),
  };
}
