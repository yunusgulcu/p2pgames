import { sample, shuffle } from "lodash-es";
import { countsOf, outcome, pitsOf, sow, storeOf } from "./rules";

// A bot (Table's): each sowing looked at a turn further each time round
// till its time is up, its own best against the other's best (alpha-beta),
// by the stones in the stores; at random between ones as good
const TIME = 150; // ms: all a page is held up for, on any device
const DEEPEST = 14;
const LATE = Symbol("time's up");

const plays = (counts, seat) => pitsOf(seat).filter((i) => counts[i]);

// how far `seat`, to play, comes out ahead
function search(counts, seat, depth, alpha, beta, till) {
  if (performance.now() > till) throw LATE;
  if (!depth) return counts[storeOf(seat)] - counts[storeOf(1 - seat)];
  let best = -Infinity;
  // the nearest the store first: they play again the most
  for (const from of plays(counts, seat).reverse()) {
    const v = after(counts, seat, from, depth - 1, alpha, beta, till);
    best = Math.max(best, v);
    alpha = Math.max(alpha, v);
    if (alpha >= beta) break;
  }
  return best;
}

function after(before, seat, from, depth, alpha, beta, till) {
  const { counts, again, sweeps } = outcome(before, seat, from);
  if (sweeps !== null) {
    const ahead = counts[storeOf(seat)] - counts[storeOf(1 - seat)];
    // a game won, however narrowly, over stones in the store
    return ahead + 100 * Math.sign(ahead);
  }
  return again
    ? search(counts, seat, depth, alpha, beta, till)
    : -search(counts, 1 - seat, depth, -beta, -alpha, till);
}

function play(state, seat, time = TIME) {
  const till = performance.now() + time;
  const counts = countsOf(state);
  // early on, one a stone worse will do too: always the best, it would play
  // the same game over and over
  const loose = counts[storeOf(0)] + counts[storeOf(1)] < 14 ? 1 : 0;
  let all = shuffle(plays(counts, seat)).map((from) => ({ from, v: 0 }));
  try {
    for (let depth = 0; depth < DEEPEST; depth++) {
      let top = -Infinity;
      const seen = all.map(({ from }) => {
        const least = top - loose - 1;
        const v = after(counts, seat, from, depth, least, Infinity, till);
        top = Math.max(top, v);
        return { from, v };
      });
      // the best first, for the next time round to cut the rest short
      all = seen.sort((a, b) => b.v - a.v);
    }
  } catch (e) {
    if (e !== LATE) throw e;
  }
  return sow(
    state,
    seat,
    sample(all.filter((x) => x.v >= all[0].v - loose)).from,
  );
}

// once the last sowing's been seen
const wait = ({ last }) => (last.ms ?? 0) + 700;

export default { play, wait };
