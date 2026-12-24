import { useEffect, useState } from "react";

// The seconds left till `ms` after `from` (on this device's clock, as it saw
// something happen: no two devices' agree), counted down while `on`, and
// `done` called once it's out
export function useClock(on, from, ms, done) {
  const [, tick] = useState(0);
  const left = on && from ? Math.max(0, from + ms - Date.now()) : null;
  const out = left === 0;
  useEffect(() => {
    if (!on || !from) return;
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [on, from]);
  useEffect(() => {
    if (out) done?.();
  }, [out]); // eslint-disable-line react-hooks/exhaustive-deps
  return left === null ? null : Math.ceil(left / 1000);
}
