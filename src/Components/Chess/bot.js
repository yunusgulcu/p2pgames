import { memoize } from "lodash-es";
import {
  after,
  colOf,
  hop,
  inCheck,
  moves,
  promotes,
  reach,
  rowOf,
} from "./rules";

// A bot (Table's): it looks a move further each time round till its time is
// up (iterative deepening), its own best against the other's best
// (alpha-beta), and on through the captures at the end of each line, so it
// doesn't stop in the middle of an exchange; a little at random between
// moves about as good.
const TIME = 350; // ms: all a page is held up for, on any device
const DEEPEST = 6;
const MATE = 100000;
const WORTH = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// 0 at the edge to 3 in the middle
const centre = (i) =>
  Math.floor(
    3.5 - Math.max(Math.abs(rowOf(i) - 3.5), Math.abs(colOf(i) - 3.5)),
  );

// how good the position is for the seat to move: the pieces, a little more
// for the ones in the middle, a pawn for how far on it is, and the king, in
// a corner till the big pieces are off
function value({ cells, turn }) {
  let v = 0;
  let big = 0;
  const kings = [];
  cells.forEach((p, i) => {
    if (!p) return;
    const mine = p.seat === turn ? 1 : -1;
    if (p.kind === "k") return kings.push([i, mine]);
    if (p.kind !== "p") big += WORTH[p.kind];
    const on = p.seat === 0 ? 6 - rowOf(i) : rowOf(i) - 1;
    const place = { p: on * on * 2 + centre(i) * 6, n: centre(i) * 14 };
    v += mine * (WORTH[p.kind] + (place[p.kind] ?? centre(i) * 4));
  });
  const late = big < 2600;
  // well ahead late on: its king comes to the other's, to mate it
  if (late && Math.abs(v) > 350) {
    const [a, b] = kings.map(([i]) => i);
    const apart = Math.max(
      Math.abs(rowOf(a) - rowOf(b)),
      Math.abs(colOf(a) - colOf(b)),
    );
    v += Math.sign(v) * (7 - apart) * 10;
  }
  for (const [i, mine] of kings) v += mine * centre(i) * (late ? 20 : -22);
  return v;
}

const worthOf = (pos, m) =>
  m.over === undefined ? 0 : WORTH[pos.cells[m.over].kind];
// the likeliest first, so the rest are cut short: the most taken by the least
const order = (pos, list) =>
  list
    .map((m) => [m, 10 * worthOf(pos, m) - WORTH[pos.cells[m.from].kind] / 10])
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m);

const LATE = Symbol("time's up");

function search(pos, depth, alpha, beta, till, ply) {
  if (performance.now() > till) throw LATE;
  const calm = depth <= 0;
  // in the captures' tail it may always stop taking
  let best = calm ? value(pos) : -Infinity;
  if (calm && best >= beta) return best;
  alpha = Math.max(alpha, best);
  for (const m of order(pos, reach(pos, calm))) {
    if (m.over !== undefined && pos.cells[m.over].kind === "k") return MATE;
    const v = -search(after(pos, m), depth - 1, -beta, -alpha, till, ply + 1);
    best = Math.max(best, v);
    alpha = Math.max(alpha, v);
    if (alpha >= beta) break;
  }
  // every move loses the king: mated, sooner worse, or stuck
  if (!calm && best <= -MATE)
    return inCheck(pos, pos.turn) ? ply - MATE + 1 : 0;
  return best;
}

function play(state, seat, time = TIME) {
  const till = performance.now() + time;
  // a move into a draw by the rules, or back to a position there's been,
  // on the way to one: the search sees neither coming
  const draws = memoize((m) => {
    const { draw, seen } = hop(state, seat, m.from, m.to);
    return !!draw || seen.indexOf(seen.at(-1)) < seen.length - 1;
  });
  let list = order(state, moves(state)).map((m) => ({ m, v: 0 }));
  try {
    for (let depth = 0; depth < DEEPEST; depth++) {
      const seen = [];
      let top = -Infinity;
      for (const { m } of list) {
        const s = after(state, m);
        const v = draws(m)
          ? 0
          : -search(s, depth, -Infinity, 20 - top, till, 1);
        seen.push({ m, v });
        top = Math.max(top, v);
      }
      // the best first, for the next time round to cut the rest short
      list = seen.sort((a, b) => b.v - a.v);
    }
  } catch (e) {
    if (e !== LATE) throw e;
  }
  // nothing left to chance once nothing much has happened for a while: it
  // would undo a slow win
  const loose = state.quiet > 8 ? 0 : 12;
  const near = list.filter((x) => x.v >= list[0].v - loose && x.v > 20 - MATE);
  const pick = near[Math.floor(Math.random() * near.length)] ?? list[0];
  if (!pick) return;
  // (a mate, or the best by far, isn't left to chance)
  const { from, to } = list[0].v > MATE / 2 ? list[0].m : pick.m;
  return hop(
    state,
    seat,
    from,
    to,
    promotes(state, from, to) ? "q" : undefined,
  );
}

export default { play };
