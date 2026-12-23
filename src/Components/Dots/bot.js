import { sample } from "lodash-es";
import { boxesBy, closes, draw, sidesOf } from "./rules";

// A bot (Table's): it closes any box it can, else draws where the other
// closes none, else gives away the fewest.
// shortcut: it never leaves the last two of a long row of boxes to keep the
// turn, as strong players do; add that if it's too easy to beat
const open = (lines) => lines.flatMap((l, i) => (l === null ? [i] : []));
const third = (lines, at) =>
  boxesBy(at).some(
    (box) =>
      sidesOf(box).filter((i) => i !== at && lines[i] !== null).length === 2,
  );

// how many boxes the other closes one after another once `at` is drawn
function gives(lines, at) {
  let now = lines.with(at, 0);
  let n = 0;
  for (;;) {
    const next = open(now).find((i) => closes(now, i).length);
    if (next === undefined) return n;
    n += closes(now, next).length;
    now = now.with(next, 0);
  }
}

function play(state, seat) {
  const { lines } = state;
  const all = open(lines);
  const closing = all.filter((i) => closes(lines, i).length);
  const safe = all.filter((i) => !third(lines, i));
  if (closing.length) return draw(state, seat, sample(closing));
  if (safe.length) return draw(state, seat, sample(safe));
  const given = all.map((i) => [i, gives(lines, i)]);
  const least = Math.min(...given.map(([, n]) => n));
  const [at] = sample(given.filter(([, n]) => n === least));
  return draw(state, seat, at);
}

export default { play };
