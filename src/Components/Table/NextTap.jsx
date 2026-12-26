import { t } from "../../i18n";
import { nextOf } from "./match";
import "./next.css";
import "./next.float.css";

// The next game's tap, for whoever may deal it (`onClick`): "Next game",
// white and pulsing till it's pressed, as a ready check's Ready is
// (ReadyCheck.css, its pulse too), its key on it; pressed, green with a
// tick; filling up where it comes by itself (`rest`). While the room waits
// for everyone, under it how many have pressed, and once you have, that it
// waits for the others. With no `className` the
// whole board it's in is the tap, the sign along its bottom edge.
// `children`: what else a tap on does it (Batak's deck).
export default function NextTap({
  table,
  onClick,
  className = "tb-next-board",
  children,
}) {
  const { waits, pressed, rest } = table;
  const word = nextOf(table.game);
  return (
    <button
      className={`tb-next-tap ${className}`}
      aria-label={word}
      aria-pressed={waits ? pressed : undefined}
      title={word}
      onClick={onClick}
    >
      {children}
      <span className="tb-next" aria-hidden="true">
        <b
          key={rest}
          className={waits && pressed ? "pressed" : undefined}
          style={rest ? { "--rest": `${rest}ms` } : undefined}
        >
          {rest && <span className="tb-rest" />}
          {waits && pressed && "✓ "}
          {word}
          <kbd>N</kbd>
        </b>
        {waits && (
          <i>
            {pressed && t("Waiting for the others")} {table.ready.length}/
            {table.of}
          </i>
        )}
      </span>
    </button>
  );
}
