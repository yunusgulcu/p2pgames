import { useEffect, useRef } from "react";
import { inPublic } from "../publicRooms";
import { firstAt } from "../version";

// long enough for a reload, or a phone's screen gone off a moment
export const GONE_MS = import.meta.env.MODE === "e2e" ? 2000 : 20000;

// In a public room no one's waited for: the seats `gone` (their player's page
// closed, or stood up from in the middle of a game) go to `replace(seats)`
// after a while, on one page, the room's first; a player back takes a bot's
// seat, their own if it's still one's (each table's useAutoSit).
export function useGone({ provider, states, localID, gone, replace }) {
  const first = localID === firstAt(states);
  const key = inPublic() && first ? gone.join() : "";
  const go = useRef();
  useEffect(() => {
    go.current = replace;
  });
  useEffect(() => {
    if (!key) return;
    const timer = setInterval(() => {
      // else it may be this page that's gone
      if (navigator.onLine && provider.signalingConns.some((c) => c.connected))
        go.current(key.split(",").map(Number));
    }, GONE_MS);
    return () => clearInterval(timer);
  }, [key, provider]);
}
