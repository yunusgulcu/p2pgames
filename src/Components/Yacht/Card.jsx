import { useState } from "react";
import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { tell, useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import { tint } from "../Table/Face";
import { PIPS } from "../Table/dice";
import { seatColors } from "../Okey/constants";
import "../Table/die.css";
import { PLACES, ROLLS, hold, mark, worth } from "./rules";

// one of the five: a tap, or its number's key, keeps it from the next roll
function YachtDie({ n, i, kept, rolled, onKeep }) {
  useKey(String(i + 1), onKeep);
  return (
    <Spot
      id={`die-${i}`}
      className={`yt-die${kept ? " kept" : ""}`}
      disabled={!onKeep}
      aria-pressed={kept}
      aria-label={t(`Die ${n}`)}
      data-die={n}
      onClick={() => onKeep?.()}
    >
      <span key={rolled} className={rolled ? "tb-pips thrown" : "tb-pips"}>
        {PIPS[n].map((spot) => (
          <i key={spot} style={{ gridArea: spot }} />
        ))}
      </span>
    </Spot>
  );
}

// The dice, and under them a player's card: theirs whose turn it is, for
// everyone to follow, your own marks small in its corners; once the game's
// over, yours, or the winner's
export default function Card({ state, table }) {
  const { game, mine, live, act } = table;
  const { dice, keep, rolls, turn, last } = state;
  const yours = game && mine.includes(turn);
  const me = mine.find((s) => state.cards[s]);
  const whose = turn ?? me ?? state.winners?.[0];
  const own = yours || whose === me ? null : state.cards[me];
  const card = state.cards[whose] ?? PLACES.map(() => null);
  const thrown = useChangedAt(last.n, live) && last.kind === "roll";
  const [zero, setZero] = useState(null); // a place asked about, and when
  useBoardKeys(!!yours, "die-0");
  const keeps = yours && rolls > 0 && rolls < ROLLS;
  // for nothing is easily a slip: that takes a second tap
  const take = (place) => {
    const asked = `${last.n}-${place}`;
    if (worth(place, dice) || zero === asked)
      return act(mark(game, turn, place));
    setZero(asked);
    tell("Tap again to take 0 there");
  };
  return (
    <div className={`yt-board${rolls || state.winners ? "" : " before"}`}>
      <div className="yt-dice">
        {dice.map((n, i) => (
          <YachtDie
            key={i}
            {...{ n, i }}
            kept={keep[i]}
            rolled={thrown && !keep[i] ? last.n : 0}
            onKeep={
              keeps ? () => act(hold(game, turn, keep.with(i, !keep[i]))) : null
            }
          />
        ))}
      </div>
      <div className="yt-card">
        {PLACES.map(([name], place) => {
          const had = card[place];
          const could = yours && rolls > 0 && had === null;
          const just =
            last.kind === "mark" && last.place === place && last.seat === whose;
          return (
            <Spot
              key={name}
              id={`place-${place}`}
              className={`yt-place${had !== null ? " had" : ""}${could ? " open" : ""}${could && !worth(place, dice) ? " none" : ""}${just ? " just" : ""}`}
              disabled={!could}
              data-place={place}
              onClick={() => could && take(place)}
            >
              <span>{t(name)}</span>
              <b>
                {had ??
                  (rolls > 0 && turn !== null ? worth(place, dice) : "\u00a0")}
              </b>
              {own && own[place] !== null && (
                <small
                  className="yt-own"
                  title={t("Yours")}
                  style={{ "--seat": seatColors[tint(me)] }}
                >
                  {own[place]}
                </small>
              )}
            </Spot>
          );
        })}
      </div>
    </div>
  );
}
