import { useEffect, useRef, useState } from "react";
import { awaited } from "./okey";
import * as bots from "./bot";

// The turn timer (the ruleset's `turnSeconds`, 0: none): how long whoever
// the table waits for has, then their turn plays itself (bots.timeOut). Only
// their own page counts it, while it's in the room: gone, asleep or offline,
// the time stops, and goes on from what was left. It says how it stands in
// its presence (`turn`: { key, left, runs }), once as it starts, stops or
// goes on, and every page draws the same ring from that, on its own clock.
const TICK = 1000;
// how much of a gap between two ticks counts: more, and the page slept
const GAP = 5000;
// between the moves it makes, ms
const PACE = 700;
// this device's own count, for a reload to go on from
const KEPT = "okey-turn";
const kept = (key) => {
  try {
    const was = JSON.parse(localStorage.getItem(KEPT));
    return was?.key === key ? was.left : null;
  } catch {
    return null;
  }
};

const waitedFor = (s) => {
  const id = s.gameState === "play" ? awaited(s) : null;
  return s.players.find((p) => p.id === id);
};

// null with no timer, else { key, total, left, runs }: how the ring shows,
// from `left` seconds, running down or standing still, till `key` changes
export function useTurnTimer({
  awareness,
  states,
  okeyState,
  me,
  paused,
  setOkeyState,
}) {
  const total = okeyState.rules?.turnSeconds ?? 0;
  const seat = waitedFor(okeyState);
  const key =
    total && seat && !seat.user?.bot
      ? `${okeyState.deal}.${okeyState.discards ?? 0}.${seat.id}`
      : null;
  const mine = !!key && seat.id === me;
  // offline, this page sees no one of the others
  const alone =
    states.size <= 1 &&
    okeyState.players.some((p) => p.user && !p.user.bot && p.id !== me);
  const runs = mine && !paused && !alone;

  const left = useRef({ key: null, ms: 0 });
  if (mine && left.current.key !== key) {
    left.current = { key, ms: kept(key) ?? total * 1000 };
  }
  const [out, setOut] = useState(null); // the turn that's run out
  useEffect(() => {
    if (!mine) return;
    left.current.ms = Math.min(left.current.ms, total * 1000);
    awareness.setLocalStateField("turn", {
      key,
      left: left.current.ms / 1000,
      runs,
    });
    if (!runs) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      left.current.ms -= Math.min(now - last, GAP);
      last = now;
      try {
        const count = { key, left: left.current.ms };
        localStorage.setItem(KEPT, JSON.stringify(count));
      } catch {
        // blocked: a reload starts the turn's time again
      }
      if (left.current.ms <= 0) setOut(key);
    }, TICK);
    return () => clearInterval(timer);
  }, [awareness, key, mine, runs, total]);

  // run out: a move at a time, till the turn has passed
  const over = runs && out === key;
  useEffect(() => {
    if (!over) return;
    const timer = setInterval(() => {
      const next = bots.timeOut(okeyState, me);
      if (next) setOkeyState(next);
    }, PACE);
    return () => clearInterval(timer);
  }, [over, okeyState, me, setOkeyState]);

  // what the waited-for page last said of this turn, and when this one
  // heard it; standing still once that page is gone
  const said = seat && states.get(seat.userKey)?.turn;
  const heard = useRef({});
  const shown = useRef(null);
  if (said?.key === key && said !== heard.current.said) {
    heard.current = { said, at: performance.now() };
  }
  if (!key) return null;
  const known = heard.current.said?.key === key ? heard.current : null;
  const gone = !states.has(seat.userKey);
  const since =
    known?.said.runs && gone && !known.stopped
      ? (known.stopped = performance.now())
      : (known?.stopped ?? performance.now());
  const stood = known
    ? known.said.left - (known.said.runs ? (since - known.at) / 1000 : 0)
    : total;
  const ticking = !!known?.said.runs && !gone;
  const now = `${key}-${ticking}-${total}`;
  // the same object till something but the time changes
  if (shown.current?.key !== now) {
    const at = Math.max(0, Math.min(stood, total));
    shown.current = { key: now, total, left: at, runs: ticking };
  }
  return shown.current;
}
