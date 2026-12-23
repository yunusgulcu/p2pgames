import { useEffect, useState } from "react";

// Draws again once it's `at` (in ms, as Date.now() counts; none when null
// or 0), never before: Firefox's timers can end a moment early, and drawn
// then, nothing would have changed yet and nothing would draw it after.
export function useWake(at) {
  const [, woke] = useState(0);
  useEffect(() => {
    if (!at) return;
    let timer;
    const wait = () => {
      const left = at - Date.now();
      if (left > 0) timer = setTimeout(wait, left);
      else woke(at);
    };
    wait();
    return () => clearTimeout(timer);
  }, [at]);
}
