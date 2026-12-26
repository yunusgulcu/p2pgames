import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computer, made, useHints } from "../hooks/useStore";
import { t } from "../i18n";
import { minute } from "./hintTime";
import "./hint.css";
import "./hint.float.css";

// Hints, at every table: now and then, a move you've never made here though
// it's been there to make for a while (hintTime.js), one you'd not find on
// your own, a gesture with nothing on screen to say it's there; never how to
// play (HowToPlay.jsx). One short line, gone by itself, or for good once
// you've made its move (`made`, called where the move is) or closed it with
// its ×. ⋯ → Settings turns them off.
const HINTS = {
  several: "Draw a box round tiles to pick up several",
  turn: computer
    ? "Right-click your tile to turn it over"
    : "Hold your tile, then let go, to turn it over",
  unthrow: "Drag a tile you've just thrown back within a second to keep it",
  pile: "Tap a pile of discards to look through it",
  best: "Tap a checker twice to have it moved",
  ahead: "Tap a card early to play it on your turn",
  flag: "Hold a square to put a flag on it",
  look: computer
    ? "Scroll to look closer, and drag the bare table to look round"
    : "Pinch to look closer, and drag the bare table to look round",
  plan: "Pick your next move while the other thinks",
  crank:
    "Turn the crank till a ball drops in the small cup, then bring it to the top",
  square: "Tap a square to write from it, again to write down",
  rack: "Drag your tiles along the rack to arrange them",
  early: "Try your word on the board while the others play",
  peek: "Drag a disc aside to see the number under it",
  ball: "Tap the ball for every number drawn",
  tv: "Open this room on a TV to show the numbers drawn",
  join: "Join the game in play from ⋯",
  talk: "Tap your name to say something",
  alone: "Tap another player's name to message them alone",
  voice: "Hold the microphone in the message box to send your voice",
  said: "Missed a message? They're all in the box you write yours in",
  knock: "Tap the bare table twice to knock",
};
// off in the e2e, their screenshots without it, unless a test asks, with how
// long a minute is to it, in ms
const FAST = Number(globalThis.sessionStorage?.hints);
const ON = import.meta.env.MODE !== "e2e" || !!FAST;
const MINUTE = FAST || 60000;
const SHOWN_MS = 20000;

// `tips`: the moves there to make at this table now; `room`: whether one can
// show on it, the minutes counted all the same
export default function Hint({ tips, room = true }) {
  const { on, done } = useHints();
  const [tip, setTip] = useState(null);
  const now = useRef();
  now.current = { tips, room, tip };
  useEffect(() => {
    if (!ON || !on) return;
    const timer = setInterval(() => {
      const { tips, room, tip } = now.current;
      const state = useHints.getState();
      if (document.hidden || (tip && !state.done.includes(tip))) return;
      const { tip: next, ...kept } = minute(state, tips, room, Math.random);
      useHints.setState(kept);
      setTip(next);
    }, MINUTE);
    return () => clearInterval(timer);
  }, [on]);
  useEffect(() => {
    if (!tip) return;
    const timer = setTimeout(() => setTip(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [tip]);
  if (!on || !tip || !room || done.includes(tip) || !tips.includes(tip))
    return null;
  const plate = (
    <div className="table-hint">
      <span>{t(HINTS[tip])}</span>
      <button aria-label={t("Close")} onClick={() => made(tip)}>
        ✕
      </button>
    </div>
  );
  // along the foot of what the table marks for it, where your tiles and
  // buttons reach the foot of the screen
  const spot = document.querySelector("[data-hint]");
  return spot ? createPortal(plate, spot) : plate;
}
