import { useEffect, useRef, useState } from "react";

// How long the clock that began at `from` has stood, a pause still on at `now`
// included: `was`, the last it said
export function stood(was, from, hold, now) {
  const { ms, since } = was?.from === from ? was : { ms: 0, since: null };
  const start = since ?? (hold ? now : null);
  return {
    from,
    ms: hold || start === null ? ms : ms + now - start,
    since: hold ? start : null,
    all: ms + (start === null ? 0 : now - start),
  };
}

// The seconds left till `ms` after `from` (on this device's clock, as it saw
// something happen: no two devices' agree), counted down while `on`, and
// standing still while `hold` (a ready check open)
export function useClock(on, from, ms, hold) {
  const [, tick] = useState(0);
  const still = useRef(null);
  const now = Date.now();
  still.current = stood(still.current, from, hold, now);
  useEffect(() => {
    if (!on || !from) return;
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [on, from]);
  if (!on || !from) return null;
  return Math.ceil(Math.max(0, from + ms + still.current.all - now) / 1000);
}
