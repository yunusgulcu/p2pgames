import { useKey } from "../../hooks/useKey";
import { t } from "../../i18n";
import { seatColors } from "../Okey/constants";
import { useChangedAt } from ".";
import { tint } from "./Face";
import { PIPS } from "./dice";
import "./die.css";
import "./die.float.css";

// A game's one die beside its board, showing the last throw (`thrown`:
// { seat, n }, `at` its `last.n`), edged in its thrower's colour. A tap or
// Space does `press`, null when there's nothing for this page to do: `say`,
// "Roll" (it glows) or what else it does.
export default function Die({ thrown, at, live, press, say = "Roll" }) {
  useKey(" ", press);
  const seen = useChangedAt(at, live);
  return (
    <button
      className={`tb-die${press && say === "Roll" ? " yours" : ""}`}
      disabled={!press}
      aria-label={t(say)}
      data-n={thrown?.n}
      style={{ "--seat": thrown && seatColors[tint(thrown.seat)] }}
      onClick={press}
    >
      <span key={at} className={seen ? "tb-pips thrown" : "tb-pips"}>
        {PIPS[thrown?.n ?? 6].map((spot) => (
          <i key={spot} style={{ gridArea: spot }} />
        ))}
      </span>
      {press && <kbd aria-hidden="true">{t("Space")}</kbd>}
    </button>
  );
}
