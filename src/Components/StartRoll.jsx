import { t } from "../i18n";
import { useKey } from "../hooks/useKey";
import Layer from "./Layer";
import "./ReadyCheck.css";
import "./ReadyPlate.css";
import "./ReadyCheck.float.css";
import "./StartRoll.css";

// The roll for who starts (useRoll, hooks/useRoll.js), on the ready check's
// kind of plate: whose throw it is, Roll for them alone, and everyone in
// the order they'd play as it stands, with their dice. `name(key)`.
export default function StartRoll({ roll, name }) {
  useKey(" ", roll?.press);
  if (!roll) return null;
  const { seats, dice, up, starter, press } = roll;
  const says = press
    ? "The highest starts"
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
              <b>{dice[key]?.join(" ") ?? "–"}</b>
            </li>
          ))}
        </ol>
      </div>
    </Layer>
  );
}
