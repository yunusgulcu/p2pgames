import { useChangedAt } from ".";
import { useWake } from "../../hooks/useWake";

// A move shown a square at a time: how many ms since the last one (`last`)
// was seen made, drawn again every `step` of them till `total`; `moving`
// till then. A game a page opens on has made its.
export function useSteps(last, live, step, total) {
  const at = useChangedAt(last.n, live);
  const ms = Date.now() - at;
  const moving = ms < total;
  useWake(moving ? at + (Math.floor(ms / step) + 1) * step : 0);
  return { ms, moving };
}
