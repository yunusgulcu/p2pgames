import { useKey } from "../../hooks/useKey";
import { t } from "../../i18n";
import { useChangedAt } from "../Table";
import { tint } from "../Table/Face";
import { PIPS } from "../Table/dice";
import { seatColors } from "../Okey/constants";
import { movable, move, roll } from "./rules";

// The die, edged in the colour of who threw it last: yours to throw on your
// turn, a tap or Space; thrown, with one piece it can move, a tap moves that.
export default function Die({ state, table }) {
  const { turn, die, thrown, last } = state;
  const yours = turn !== null && table.mine.includes(turn);
  const can = yours ? movable(state) : [];
  const press = !yours
    ? null
    : die === null
      ? () => table.act(roll(state, turn))
      : can.length === 1
        ? () => table.act(move(state, turn, can[0]))
        : null;
  useKey(" ", press);
  const seen = useChangedAt(last.kind === "roll" ? last.n : null, table.live);
  const n = thrown?.n ?? 6;
  return (
    <button
      className={`ld-die${press && die === null ? " yours" : ""}`}
      disabled={!press}
      aria-label={die === null ? t("Roll") : t("Move")}
      data-n={thrown?.n}
      style={{ "--seat": thrown && seatColors[tint(thrown.seat)] }}
      onClick={press}
    >
      <span
        key={last.kind === "roll" ? last.n : 0}
        className={seen && last.kind === "roll" ? "ld-face thrown" : "ld-face"}
      >
        {PIPS[n].map((at) => (
          <i key={at} style={{ gridArea: at }} />
        ))}
      </span>
      {press && <kbd aria-hidden="true">{t("Space")}</kbd>}
    </button>
  );
}
