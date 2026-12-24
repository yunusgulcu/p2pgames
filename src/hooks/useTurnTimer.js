import { useEffect, useRef, useState } from "react";

// The turn timer: how long whoever the table waits for has, then their turn
// plays itself (`move`, called till the turn has passed). Only their own
// page counts it, while it's in the room: gone, asleep or offline,
// the time stops, and goes on from what was left. It says how it stands in
// its presence (`turn`: { key, left, runs }), once as it starts, stops or
// goes on, and every page draws the same ring from that, on its own clock.
const TICK = 1000;
// how much of a gap between two ticks counts: more, and the page slept
const GAP = 5000;
// between the moves it makes, ms
const PACE = 700;
// this device's own count, for a reload to go on from
const KEPT = "turn-time";
// turns in a row out of time after which nobody's there (`idle`)
const IDLE = 2;
const kept = (key) => {
  try {
    const was = JSON.parse(localStorage.getItem(KEPT));
    return was?.key === key ? was.left : null;
  } catch {
    return null;
  }
};

// `total`: a turn's seconds, 0 for no timer; `key`: this turn, null while
// nobody's waited for (or a bot is); `page`: the waited-for player's page,
// its key in the room's presence (`states`), `mine` when it's this one;
// `alone`: this page sees no one of the others, so it's offline.
// `idle`: called once a player's turns run out one after another.
// Returns null with no timer, else { key, total, left, runs }: how the time
// shows, from `left` seconds, running down or standing still, till `key`
// changes
export function useTurnTimer({
  awareness,
  states,
  total,
  key,
  page,
  mine,
  alone,
  paused,
  move,
  idle,
}) {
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
  const now = useRef(null);
  now.current = { move, idle };
  // the turns run out in a row, till one's played
  const missed = useRef([]);
  useEffect(() => {
    if (!over) return;
    if (!missed.current.includes(key)) missed.current.push(key);
    if (missed.current.length >= IDLE && now.current.idle) {
      missed.current = [];
      return now.current.idle();
    }
    const timer = setInterval(() => now.current.move(), PACE);
    return () => clearInterval(timer);
  }, [over, key]);
  useEffect(() => {
    if (!mine) return;
    return () => {
      if (!missed.current.includes(key)) missed.current = [];
    };
  }, [mine, key]);

  // what the waited-for page last said of this turn, and when this one
  // heard it; standing still once that page is gone
  const said = states.get(page)?.turn;
  const heard = useRef({});
  const shown = useRef(null);
  if (said?.key === key && said !== heard.current.said) {
    heard.current = { said, at: performance.now() };
  }
  if (!key) return null;
  const known = heard.current.said?.key === key ? heard.current : null;
  const gone = !states.has(page);
  const since =
    known?.said.runs && gone && !known.stopped
      ? (known.stopped = performance.now())
      : (known?.stopped ?? performance.now());
  const stood = known
    ? known.said.left - (known.said.runs ? (since - known.at) / 1000 : 0)
    : total;
  const ticking = !!known?.said.runs && !gone;
  const how = `${key}-${ticking}-${total}`;
  // the same object till something but the time changes
  if (shown.current?.key !== how) {
    const at = Math.max(0, Math.min(stood, total));
    shown.current = { key: how, total, left: at, runs: ticking };
  }
  return shown.current;
}
