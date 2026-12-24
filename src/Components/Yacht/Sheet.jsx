import { useState } from "react";
import { t } from "../../i18n";
import { tell, useChangedAt } from "../Table";
import { nameAt } from "../Table/Around";
import { Face } from "../Table/Face";
import Spot from "../Table/Spot";
import { PIPS } from "../Table/dice";
import { BONUS, GOAL, PLACES, mark, missed, upper, worth } from "./rules";

// each place's sign: Ones to Sixes a die's face, the rest drawn in squares,
// five by five, each one path so no gap shows between two side by side: a
// house, four of one, four in a line, five in a line, any, a boat
const drawn = (...rows) =>
  rows
    .flatMap((row, y) =>
      [...row].map((c, x) => (c === "#" ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
const FACES = Object.values(PIPS);
const SIGNS = [
  drawn("..#..", ".###.", "#####", "##.##", "##.##"),
  drawn("##.##", "##.##", ".....", "##.##", "##.##"),
  drawn("#....", ".#...", "..#..", "...#.", "....."),
  drawn("#....", ".#...", "..#..", "...#.", "....#"),
  drawn("#...#", ".#.#.", "..#..", ".#.#.", "#...#"),
  drawn("..#..", "..##.", "..#..", "#####", ".###."),
];
const Sign = ({ place }) =>
  place < 6 ? (
    <span className="yt-sign face" aria-hidden="true">
      {FACES[place].map((at) => (
        <i key={at} style={{ gridArea: at }} />
      ))}
    </span>
  ) : (
    <svg className="yt-sign" viewBox="0 0 5 5" aria-hidden="true">
      <path d={SIGNS[place - 6]} />
    </svg>
  );
const HALVES = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11],
];

// The score sheet: a line a place, a column a player, theirs whose turn it
// is lit, with what the dice would give them where they've nothing yet. A
// tap on a line marks it. In one piece, or where that's too tall in two
// halves side by side (yacht.css). Under Ones to Sixes, what they come to
// and the bonus. `plate`: the players' own, at the head of
// their columns, where no list has them.
export default function Sheet({ state, table, plate }) {
  const { game, mine, live, act } = table;
  const { cards, dice, rolls, turn, last, score } = state;
  const yours = game && mine.includes(turn);
  const seats = cards.flatMap((card, s) => (card ? [s] : []));
  const rolled = useChangedAt(last.n, live) && last.kind === "roll";
  const [zero, setZero] = useState(null); // a place asked about, and when
  // for nothing is easily a slip: that takes a second tap
  const take = (place) => {
    const asked = `${last.n}-${place}`;
    if (worth(place, dice) || zero === asked)
      return act(mark(game, turn, place));
    setZero(asked);
    tell("Tap again to take 0 there");
  };
  const used = seats.map((s) => cards[s].filter((v) => v !== null).length);
  const round = Math.min(PLACES.length, 1 + Math.min(...used));
  const up = (s) => (s === turn ? " up" : "");

  const line = (place) => {
    const could = yours && rolls > 0 && cards[turn][place] === null;
    const gives = worth(place, dice);
    const name = t(PLACES[place][0]);
    return (
      <Spot
        key={place}
        id={`place-${place}`}
        className={`yt-place${could ? " open" : ""}`}
        disabled={!could}
        data-at={place}
        aria-label={could ? `${name}: ${gives}` : undefined}
        onClick={() => could && take(place)}
      >
        <span className="yt-name">
          <Sign place={place} />
          {name}
        </span>
        {seats.map((s) => {
          const had = cards[s][place];
          const would = had === null && s === turn && rolls > 0;
          const just =
            last.kind === "mark" && last.place === place && last.seat === s;
          return (
            <b
              // a new throw's shows once the dice have stopped
              key={would && rolled ? `${s}-${last.n}` : s}
              className={`yt-mark${up(s)}${just ? " just" : ""}${would ? " would" : ""}${would && !gives ? " none" : ""}${would && rolled ? " rolled" : ""}`}
              title={nameAt(table, s)}
            >
              {would ? gives : had}
            </b>
          );
        })}
      </Spot>
    );
  };

  return (
    <div className="yt-sheet" style={{ "--n": seats.length }}>
      {HALVES.map((places, i) => (
        <div key={i} className="yt-half">
          <div className="yt-line yt-heads">
            <span className="yt-round">
              {round}/{PLACES.length}
            </span>
            {seats.map((s) => (
              <span
                key={s}
                className={`yt-head${up(s)}`}
                title={nameAt(table, s)}
              >
                {plate && !i ? (
                  plate(s)
                ) : (
                  <Face seat={s} name={nameAt(table, s)} />
                )}
              </span>
            ))}
          </div>
          {places.map(line)}
          {i === 0 ? (
            <>
              <div className="yt-line yt-sub">
                <span className="yt-name">
                  {t("Subtotal")}
                  <small>
                    {GOAL} → +{BONUS}
                  </small>
                </span>
                {seats.map((s) => {
                  const sum = upper(cards[s]);
                  return (
                    <span
                      key={s}
                      className={`yt-mark${sum >= GOAL ? " got" : ""}${missed(cards[s]) ? " missed" : ""}`}
                    >
                      {sum}
                      <small>/{GOAL}</small>
                    </span>
                  );
                })}
              </div>
              <div className="yt-line yt-sub yt-bonus">
                <span className="yt-name">{t(`+${BONUS} Bonus`)}</span>
                {seats.map((s) => {
                  const got = upper(cards[s]) >= GOAL;
                  return (
                    <b key={s} className={`yt-mark${got ? " got" : ""}`}>
                      {got && `+${BONUS}`}
                      {missed(cards[s]) && <s>+{BONUS}</s>}
                    </b>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="yt-line yt-total">
              <span className="yt-name">{t("Total")}</span>
              {seats.map((s) => (
                <b key={s} className={`yt-mark${up(s)}`}>
                  {score[s]}
                </b>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
