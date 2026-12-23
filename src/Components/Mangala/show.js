import { HAUL_MS, STEP_MS } from "./rules";

// The board `ms` into its last sowing (rules.js's `last`): the stones in
// each pit, and those still in the hand and the pit it's over, null once
// it's empty. A stone goes down every STEP_MS, then what's taken goes to
// the store, then what's swept up at the end.
export function shown({ pits, last }, ms = Infinity) {
  if (last.kind !== "sow" || ms >= last.ms) return { pits, hand: null };
  const { stones, to, from, took, swept } = last;
  const sown = Math.floor(ms / STEP_MS);
  const hauled = (ms - stones.length * STEP_MS) / HAUL_MS;
  // not gone to the store yet
  const waiting = [
    ...(hauled < 1 ? took : []),
    ...(hauled < (took.length ? 2 : 1) ? swept : []),
  ];
  const held = new Set(stones.slice(sown));
  const back = new Set(waiting.map(([stone]) => stone));
  const now = pits.map((pit, i) =>
    [
      ...pit.filter((stone) => !back.has(stone)),
      ...waiting.flatMap(([stone, at]) => (at === i ? [stone] : [])),
    ].filter((stone) => !held.has(stone)),
  );
  const over = sown ? to[Math.min(sown, stones.length) - 1] : from;
  return {
    pits: now,
    hand: held.size ? { at: over, stones: [...held] } : null,
  };
}

// how far into it the board next changes
export function nextMs({ stones, ms: all }, ms) {
  const sown = stones.length * STEP_MS;
  const next = (from, step) =>
    from + (Math.floor((ms - from) / step) + 1) * step;
  return ms < sown ? next(0, STEP_MS) : Math.min(all, next(sown, HAUL_MS));
}
