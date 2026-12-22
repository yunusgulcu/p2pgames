import { t } from "../../i18n";
import { nextOf } from "./match";
import "./next.css";
import "./next.float.css";

// The next game's tap is the whole board, which shows nothing: this is its
// sign, inside that button, along the board's bottom edge. "Next game",
// white and pulsing till it's pressed, as a ready check's Ready is
// (ReadyCheck.css, its pulse too), its key on it; pressed, green with a
// tick. While the room waits for everyone, under it how many have pressed,
// and once you have, that it waits for the others.
export default function NextSign({ table }) {
  const { waits, pressed } = table;
  return (
    <span className="tb-next" aria-hidden="true">
      <b className={waits && pressed ? "pressed" : undefined}>
        {waits && pressed && "✓ "}
        {nextOf(table.game)}
        <kbd>N</kbd>
      </b>
      {waits && (
        <i>
          {pressed && t("Waiting for the others")} {table.ready.length}/
          {table.of}
        </i>
      )}
    </span>
  );
}
