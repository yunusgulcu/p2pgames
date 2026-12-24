import { useRef } from "react";
import { sum } from "lodash-es";
import { t } from "../i18n";
import { useChangedAt } from "../hooks/useChangedAt";
import { useKey } from "../hooks/useKey";
import { useWake } from "../hooks/useWake";
import Layer from "./Layer";
import { Thrown } from "./Table/Cube";
import { useRattle } from "./Table/dice";
import { THROW_MS } from "./Table/toss";
import "./ReadyCheck.css";
import "./ReadyPlate.css";
import "./ReadyCheck.float.css";
import "./StartRoll.css";

// The roll for who starts (useRoll, hooks/useRoll.js), on the ready check's
// kind of plate: whose throw it is, Roll for them alone, and everyone in
// the order they'd play as it stands, with their dice. `name(key)`.
export default function StartRoll({ roll, name }) {
  useKey(" ", roll?.press);
  const rattle = useRattle();
  const count = sum(Object.values(roll?.dice ?? {}).map((d) => d.length));
  const at = useChangedAt(count, !!roll);
  // what a throw comes to shows once it's stopped
  const flying = Date.now() - at < THROW_MS;
  useWake(flying ? at + THROW_MS : null);
  const shown = useRef(null);
  if (!flying || !shown.current) shown.current = roll;
  if (!roll) return null;
  const { dice, press, ranked } = roll;
  const { seats, up, starter } = shown.current;
  const says = press
    ? ranked
      ? "The highest to the lowest play in turn"
      : "The highest starts"
    : starter !== null
      ? `${name(starter)} starts`
      : `${name(up)}'s turn`;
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
              className={key === (starter ?? up) ? "roll-seat up" : "roll-seat"}
            >
              <span>{name(key)}</span>
              <b role="img" aria-label={dice[key]?.join(" ") ?? "–"}>
                {dice[key]?.map((n, i) => (
                  <Thrown
                    key={i}
                    n={n}
                    fresh={!!at}
                    most={THROW_MS}
                    onLand={rattle}
                  />
                )) ?? "–"}
              </b>
            </li>
          ))}
        </ol>
      </div>
    </Layer>
  );
}
