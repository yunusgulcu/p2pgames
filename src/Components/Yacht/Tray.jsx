import { useRef, useState } from "react";
import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { useChangedAt } from "../Table";
import { Thrown } from "../Table/Cube";
import Spot, { useBoardKeys } from "../Table/Spot";
import { useRattle } from "../Table/dice";
import { ROLLS, hold } from "./rules";

// One of the five, in its own column of the tray, so none lies on another:
// where it fell on the felt, or kept, up in its slot. A tap, or its number's
// key, keeps it from the next roll.
function TrayDie({ n, i, kept, fresh, onKeep, onLand }) {
  useKey(String(i + 1), onKeep);
  const [[aside, down]] = useState(() => [
    Math.random() * 2 - 1,
    Math.random(),
  ]);
  return (
    <Spot
      id={`die-${i}`}
      className={`yt-die${kept ? " kept" : ""}`}
      style={{ "--col": i + 1, "--aside": aside, "--down": down }}
      disabled={!onKeep}
      aria-pressed={kept}
      aria-label={t(`Die ${n}`)}
      data-die={n}
      onClick={() => onKeep?.()}
    >
      <Thrown n={n} fresh={fresh} onLand={onLand} square={kept} />
    </Spot>
  );
}

// The dice tray: five slots along its top for the dice kept, and the felt
// the rest are thrown on
export default function Tray({ state, table }) {
  const { game, mine, live, act } = table;
  const { dice, keep, rolls, turn, last } = state;
  const yours = game && mine.includes(turn);
  const rattle = useRattle();
  useBoardKeys(!!yours, "die-0");
  // the throw each die was last in, of those seen here: 0, none
  const throws = useRef(dice.map(() => 0));
  if (useChangedAt(last.n, live) && last.kind === "roll")
    throws.current = throws.current.map((n, i) => (keep[i] ? n : last.n));
  const keeps = yours && rolls > 0 && rolls < ROLLS;
  const loose = keep.indexOf(false);
  return (
    <div className="yt-tray">
      <div className={`yt-box${rolls || state.winners ? "" : " before"}`}>
        <div className="yt-felt" />
        {dice.map((_, i) => (
          <span key={i} className="yt-slot" style={{ "--col": i + 1 }} />
        ))}
        {dice.map((n, i) => (
          <TrayDie
            key={`${i}-${throws.current[i]}`}
            {...{ n, i }}
            kept={keep[i]}
            fresh={throws.current[i] > 0}
            // one throw, heard once
            onLand={i === loose ? rattle : null}
            onKeep={
              keeps ? () => act(hold(game, turn, keep.with(i, !keep[i]))) : null
            }
          />
        ))}
      </div>
    </div>
  );
}
