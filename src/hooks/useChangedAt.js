import { useRef } from "react";

// When `value` last changed in a live game this page was already showing:
// 0 when it came with the game. Pieces move and sound only for a play seen
// happen, not when the game arrives, the board turns to the viewer's side
// as they sit, or the screen resizes.
export function useChangedAt(value, live) {
  const seen = useRef(null);
  const s = seen.current;
  if (!live) seen.current = null;
  else if (!s) seen.current = { value, at: 0 };
  else if (s.value !== value) seen.current = { value, at: Date.now() };
  return seen.current?.at ?? 0;
}
