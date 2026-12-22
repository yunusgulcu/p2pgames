import { computer, useHints } from "../hooks/useStore";
import { t } from "../i18n";
import "./hint.css";
import "./hint.float.css";

// First-game hints, at every table: the moves you'd never find on your own,
// gestures with nothing on screen to say they're there, never how to play
// (HowToPlay.jsx). One short line at a time, gone once you've made its move
// (`made`, called where the move is), on this device for good; ⋯ → Settings
// turns them off, and on again from the first.
const HINTS = {
  several: "Draw a box round tiles to pick up several",
  turn: computer
    ? "Right-click your tile to turn it over"
    : "Hold your tile, then let go, to turn it over",
  pile: "Tap a pile of discards to look through it",
  best: "Tap a checker twice to have it moved",
  ahead: "Tap a card early to play it on your turn",
  crank: "Turn the crank right round to draw a number",
  knock: "Tap the bare table twice to knock",
};
// off in the e2e, their screenshots without it, unless a test asks
const ON = import.meta.env.MODE !== "e2e" || !!sessionStorage.hints;

// `tips`: the table's hints in the order they show
export default function Hint({ tips }) {
  const { on, done, set } = useHints();
  const tip = tips.find((id) => !done.includes(id));
  if (!ON || !on || !tip) return null;
  return (
    <div className="first-hint">
      <span>{t(HINTS[tip])}</span>
      {!done.length && (
        <button onClick={() => set(false)}>{t("Don't show hints")}</button>
      )}
    </div>
  );
}
