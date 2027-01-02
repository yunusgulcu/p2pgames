// how much later than set a timer may come: more, and the page slept
const GAP = 5000;

// `go` in `ms`, or once more as long on a page that slept meanwhile: what the
// others did in that time comes first. Once alone: a page out of sight has
// its timers late for good. Returns how to call it off
export function inTime(ms, go) {
  const until = Date.now() + ms + GAP;
  let timer = setTimeout(() => {
    if (Date.now() < until) return go();
    timer = setTimeout(go, ms);
  }, ms);
  return () => clearTimeout(timer);
}
