import { useRef } from "react";
import { sum } from "lodash-es";
import { t } from "../i18n";
import { useChangedAt } from "../hooks/useChangedAt";
import { useKey } from "../hooks/useKey";
import { useWake } from "../hooks/useWake";
import Layer from "./Layer";
import { Thrown } from "./Table/Cube";
import TurnTime from "./Table/TurnTime";
import { useRattle } from "./Table/dice";
import { THROW_MS } from "./Table/toss";
import "./ReadyCheck.css";
import "./ReadyCheck.float.css";
import "./StartRoll.css";
import "./StartRoll.float.css";

// The roll for who starts (useRoll, hooks/useRoll.js), on the ready check's
// kind of plate: Roll for whoever hasn't yet, and the time they have, and
// everyone in the order they'd play as it stands, with their dice.
// `name(key)`.
export default function StartRoll({ roll, name }) {
  const rattle = useRattle();
  const count = sum(Object.values(roll?.dice ?? {}).map((d) => d.length));
  const at = useChangedAt(count, !!roll);
  // what a throw comes to shows once it's stopped
  const flying = Date.now() - at < THROW_MS;
  useWake(flying ? at + THROW_MS : null);
  const shown = useRef(null);
  if (!flying || !shown.current || !roll) shown.current = roll;
  const { seats, up, starter, dice: lie } = shown.current ?? {};
  // a tie's to throw again once the dice that made it have stopped
  const known =
    roll?.press &&
    up.includes(roll.next) &&
    lie[roll.next].length === roll.dice[roll.next].length;
  const press = known ? roll.press : null;
  useKey(" ", press);
  if (!roll) return null;
  const { dice, ranked, time } = roll;
  // thrown since, its die still on its way
  const since = (key) => dice[key].length > lie[key].length;
  const says =
    starter !== null
      ? `${name(starter)} starts`
      : ranked
        ? "The highest to the lowest play in turn"
        : "The highest starts";
  return (
    <Layer>
      <div className="ready-plate roll-plate">
        <p className="ready-says">{t(says)}</p>
        {press && (
          <button onClick={press}>
            {t("Roll")}
            <kbd aria-hidden="true">{t("Space")}</kbd>
          </button>
        )}
        <ol className="roll-seats">
          {seats.map((key) => (
            <li
              key={key}
              className={
                key === starter || (up.includes(key) && !since(key))
                  ? "roll-seat up"
                  : "roll-seat"
              }
            >
              <span>{name(key)}</span>
              <b role="img" aria-label={dice[key].join(" ") || "–"}>
                {dice[key].map((n, i) => (
                  <Thrown
                    key={i}
                    n={n}
                    fresh={!!at}
                    most={THROW_MS}
                    onLand={rattle}
                  />
                ))}
                {!dice[key].length && "–"}
              </b>
            </li>
          ))}
        </ol>
        <TurnTime time={time} />
      </div>
    </Layer>
  );
}
