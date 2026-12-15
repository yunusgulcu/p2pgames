// Hitches on players' devices, which Sentry's tracing doesn't see (it
// records page loads and how fast a tap is answered, never frames during
// play). Only while something moves at a table (a tile flying, one
// dragged: `watch`), never all the time, as a frame loop always running
// costs a battery, each frame is timed. One over 50 ms is a hitch, sent to
// Sentry as it happens: the game's own work if the browser's long animation
// frames (Chrome's) cover it, the GPU or the browser if they don't. And
// every so many frames timed, healthy or not, a summary: the frame rate
// while things moved and the screen's own (a browser's limiter shows as a
// screen of 30), tagged so Sentry breaks them down by phone model.

// a frame this long is a hitch, and a page sends this many at most: a
// device that struggles all game sends its first ones
const HITCH = 50;
const MOST = 20;
// a summary every this many frames timed (a few seconds of moves at 60 or
// 120 a second), and this many a page at most
const SUMMARY = 600;
const SUMMARIES = 5;

// what's moving, by name, and how to tell it still is
const watching = new Map();
// the frames' times since a watch began
const frames = [];
let last = null;
let looping = false;
let sent = 0;
// every frame timed since the last summary, and what moved in them
const timed = [];
const moved = new Set();
let summaries = 0;
// a hidden page draws no frames: the gap across it is no hitch
let hiddenAt = -Infinity;
// the long animation frames lately, where the browser has them
const LOAF =
  typeof PerformanceObserver !== "undefined" &&
  PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame");
let long = [];
let observing = false;

// What held up the frames between start and end: the page's work when a
// long animation frame covers them (and the script that took longest in
// it), the GPU or the browser when none does; unknown without them.
export function causeOf(start, end, entries, supported = true) {
  if (!supported) return { cause: "unknown" };
  const frame = entries.find(
    (f) => f.startTime < end && f.startTime + f.duration > start,
  );
  if (!frame) return { cause: "gpu or browser" };
  const script = [...(frame.scripts ?? [])].sort(
    (a, b) => b.duration - a.duration,
  )[0];
  return {
    cause: "main thread",
    ...(script && {
      script: {
        ms: Math.round(script.duration),
        invoker: script.invoker,
        source: script.sourceURL,
        function: script.sourceFunctionName,
        // the function's place in the minified file: the build's source
        // maps (uploaded to Sentry) say which it is, as its name can't
        position: script.sourceCharPosition,
      },
    }),
  };
}

// a frame time as a rate, to the nearest ten a second (60, 90, 120, 140)
const rate = (ms) => Math.round(1000 / ms / 10) * 10;

// The frames' times (ms) summed up: the screen's rate from the fastest
// (a twentieth of them are faster: noise), the rate most frames made, and
// the share that missed one, longer than one and a half of the fastest.
export function summarize(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (p) => sorted[Math.floor(p * (sorted.length - 1))];
  const fastest = at(0.05);
  const tenth = (p) => Math.round(at(p) * 10) / 10;
  const missed = sorted.filter((t) => t > 1.5 * fastest).length;
  return {
    frames: sorted.length,
    seconds: Math.round(sorted.reduce((a, b) => a + b, 0) / 1000),
    refresh: rate(fastest),
    fps: rate(at(0.5)),
    missedPct: Math.round((100 * missed) / sorted.length),
    ms: {
      fastest: tenth(0.05),
      p50: tenth(0.5),
      p95: tenth(0.95),
      p99: tenth(0.99),
    },
  };
}

function send(message, captureContext) {
  if (import.meta.env.DEV) (window.hitches ??= []).push(captureContext);
  window.Sentry?.captureMessage(message, {
    level: "warning",
    ...captureContext,
  });
}

function hitch(start, end, around) {
  if (sent >= MOST) return;
  sent++;
  const moving = [...watching.keys()].join(" ");
  // a long animation frame is reported after it: wait for its entry
  setTimeout(() => {
    const ms = Math.round(end - start);
    const { cause, script } = causeOf(start, end, long, LOAF);
    // the site's own scripts by name: another's (an extension's) could tell
    // what a player has installed
    if (script?.source && !script.source.startsWith(location.origin)) {
      script.source = "elsewhere";
    }
    send(`Hitch: ${ms} ms, ${cause}`, {
      fingerprint: ["hitch", cause],
      tags: { hitch: cause, moving },
      contexts: { hitch: { ms, frames: around.map(Math.round), script } },
    });
  }, 300);
}

function tick(now) {
  for (const [what, still] of watching) if (!still()) watching.delete(what);
  if (last !== null && last > hiddenAt && !document.hidden) {
    const gap = now - last;
    // a long drag's last few seconds
    if (frames.push(gap) > 300) frames.shift();
    if (gap > HITCH) hitch(last, now, frames.slice(-12));
    timed.push(gap);
    for (const what of watching.keys()) moved.add(what);
    if (timed.length >= SUMMARY) summary();
  }
  last = now;
  if (watching.size) {
    requestAnimationFrame(tick);
    return;
  }
  frames.length = 0;
  last = null;
  looping = false;
}

function summary() {
  if (summaries++ < SUMMARIES) {
    const s = summarize(timed);
    send("Frame rate while moving", {
      level: "info",
      fingerprint: ["frame rate"],
      tags: {
        fps: s.fps,
        refresh: s.refresh,
        // to the nearest ten percent
        missed: Math.round(s.missedPct / 10) * 10,
        moving: [...moved].join(" "),
      },
      contexts: { frames: s },
    });
  }
  timed.length = 0;
  moved.clear();
}

// Times the frames while `still()` says `what` is moving (checked each
// frame); several things can move at once.
export function watch(what, still) {
  if (typeof requestAnimationFrame === "undefined") return;
  watching.set(what, still);
  if (looping) return;
  looping = true;
  // from the first watch on: the last few seconds' kept
  if (LOAF && !observing) {
    observing = true;
    new PerformanceObserver((list) => {
      const since = performance.now() - 5000;
      long = [...long, ...list.getEntries()].filter((f) => f.startTime > since);
    }).observe({ type: "long-animation-frame" });
  }
  requestAnimationFrame(tick);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = performance.now();
  });
}
