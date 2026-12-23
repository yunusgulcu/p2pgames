import { useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import { tint } from "../Table/Face";
import { seatColors } from "../Okey/constants";
import { useWake } from "../../hooks/useWake";
import { t } from "../../i18n";
import { CARDS, SIDE, turn } from "./rules";

// how long two that weren't a pair stay up
const MISS_MS = 2000;
const ALL = Array.from({ length: CARDS }, (_, i) => i);

// The cards, six by six, face down: a tap turns one over on every page. A
// pair found stays up, flat on the felt in its finder's colour, so it's
// seen who found what.
export default function Board({ table }) {
  const { game, mine, live, act } = table;
  const { cards, taken, up, missed } = game ?? { taken: [] };
  const seat = game && mine.includes(game.turn) ? game.turn : null;
  const missedAt = useChangedAt(missed?.n, live);
  const until = missed && missedAt ? missedAt + MISS_MS : 0;
  useWake(until);
  const still = Date.now() < until ? missed.at : [];
  const playing = game && game.turn !== null && mine.length > 0;
  useBoardKeys(playing, SIDE * 2 + 2);
  return (
    <div className="mm-board">
      {ALL.map((i) => {
        const by = taken[i] ?? null;
        const shown = by !== null || up === i || still.includes(i);
        const open = seat !== null && by === null && up !== i;
        return (
          <Spot
            key={i}
            id={i}
            data-card={i}
            className={[
              "mm-card",
              shown && "up",
              by !== null && "taken",
              open && "open",
            ]
              .filter(Boolean)
              .join(" ")}
            style={by === null ? undefined : { "--seat": seatColors[tint(by)] }}
            aria-label={shown ? cards[i] : t("Card face down")}
            onClick={() => open && act(turn(game, seat, i))}
          >
            <span className="mm-turn" aria-hidden="true">
              <i className="mm-back" />
              {/* what's under one face down isn't in the page to be read */}
              <b className="mm-face">{shown && cards[i]}</b>
            </span>
          </Spot>
        );
      })}
    </div>
  );
}
