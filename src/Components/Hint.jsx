import { useState } from "react";
import { computer, made, useHints } from "../hooks/useStore";
import { t } from "../i18n";
import "./hint.css";
import "./hint.float.css";

// First-game hints, at every table: the moves you'd never find on your own,
// gestures with nothing on screen to say they're there, never how to play
// (HowToPlay.jsx). One short line at a time, gone once you've made its move
// (`made`, called where the move is) or closed it with its ×, on this device
// for good; one closed, the next waits for the next round. ⋯ → Settings turns
// them off, and on again from the first.
const HINTS = {
  several: "Draw a box round tiles to pick up several",
  turn: computer
    ? "Right-click your tile to turn it over"
    : "Hold your tile, then let go, to turn it over",
  pile: "Tap a pile of discards to look through it",
  best: "Tap a checker twice to have it moved",
  ahead: "Tap a card early to play it on your turn",
  crank: "Turn the crank right round to draw a number",
  peek: "Drag a disc aside to see the number under it",
  talk: "Tap your name to say something",
  knock: "Tap the bare table twice to knock",
};
// off in the e2e, their screenshots without it, unless a test asks
const ON = import.meta.env.MODE !== "e2e" || !!sessionStorage.hints;

// `tips`: the table's hints in the order they show
export default function Hint({ tips }) {
  const { on, done } = useHints();
  const [closed, setClosed] = useState(false);
  const tip = tips.find((id) => !done.includes(id));
  if (!ON || !on || !tip || closed) return null;
  return (
    <div className="first-hint">
      <span>{t(HINTS[tip])}</span>
      <button
        aria-label={t("Close")}
        onClick={() => {
          made(tip);
          setClosed(true);
        }}
      >
        ✕
      </button>
    </div>
  );
}
