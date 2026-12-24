import { shuffle } from "lodash-es";
import { SIZE, build, farOf, step, steps, whyNot } from "./rules";

// A bot (Table's): whichever leaves it furthest ahead of whoever's nearest
// to winning, a step or a wall; ahead, a wall only where it costs them more
// than the step it gives up, and behind, where it costs them as much
const range = (n) => Array.from({ length: n }, (_, i) => i);
const PLACES = range(SIZE - 1).flatMap((x) =>
  range(SIZE - 1).flatMap((y) => ["h", "v"].map((on) => ({ x, y, on }))),
);

function lead(state, seat) {
  if (state.winners) return Infinity;
  const far = state.pawns.map((p, s) => p && farOf(state, state.walls, s));
  const others = far.filter((n, s) => n !== null && s !== seat);
  return Math.min(...others) - far[seat] + 0.1 * state.left[seat];
}

// what it leads by with nothing but steps, the other's next
const race = (state, seat) =>
  Math.max(
    ...steps(state, seat).map((to) => {
      const next = step(state, seat, to);
      return lead(next, seat) - 0.1 * next.left[seat];
    }),
  );
const BEHIND = 0.5;

function play(state, seat) {
  const near = Math.min(
    ...state.pawns.flatMap((p, s) =>
      p && s !== seat ? [farOf(state, state.walls, s)] : [],
    ),
  );
  const ways = [
    ...steps(state, seat).map((to) => step(state, seat, to)),
    // walls once someone's on the way
    ...(near < 7
      ? PLACES.filter((w) => !whyNot(state, seat, w)).map((w) =>
          build(state, seat, w),
        )
      : []),
  ];
  const behind = race(state, seat) <= 0 ? BEHIND : 0;
  // nowhere to go and no wall to put up: shut in by pieces, it can't happen
  let best = null;
  let top = -Infinity;
  for (const way of shuffle(ways)) {
    const v = lead(way, seat) + (way.last.kind === "wall" ? behind : 0);
    if (v > top || !best) [best, top] = [way, v];
  }
  return best;
}

export default { play };
