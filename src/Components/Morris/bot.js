import { shuffle } from "lodash-es";
import { MILLS, left, movesFrom, play, takable, take } from "./rules";

// A bot (Table's): the best of its plays, a few turns ahead, by the pieces
// each has left, the mills open to close and the room to move
const DEPTH = 3;

const pieces = ({ cells }, seat) =>
  cells.flatMap((c, i) => (c === seat ? [i] : []));

function worth(state, seat) {
  if (state.winner) return state.winner.seat === seat ? 1e4 : -1e4;
  if (state.draw) return 0;
  const of = (s) => {
    const open = MILLS.filter(
      (m) =>
        m.filter((p) => state.cells[p] === s).length === 2 &&
        m.some((p) => state.cells[p] === null),
    ).length;
    const room = state.hand[s]
      ? 0
      : pieces(state, s).reduce((n, p) => n + movesFrom(state, s, p).length, 0);
    return 20 * left(state, s) + 4 * open + room;
  };
  return of(seat) - of(1 - seat);
}

// a turn's every way: a play, and with a mill the piece it takes
export function turns(state, seat) {
  if (state.taking)
    return takable(state, seat).map((p) => take(state, seat, p));
  const to = state.cells.flatMap((c, i) => (c === null ? [i] : []));
  return state.hand[seat]
    ? to.map((p) => play(state, seat, p))
    : pieces(state, seat).flatMap((from) =>
        movesFrom(state, seat, from).map((p) => play(state, seat, p, from)),
      );
}

function best(state, seat, depth, low, high) {
  if (!depth || state.turn === null) return worth(state, seat);
  const mine = state.turn === seat;
  let top = mine ? -Infinity : Infinity;
  for (const next of turns(state, state.turn)) {
    // a mill's taking is part of the turn
    const v = best(next, seat, next.taking ? depth : depth - 1, low, high);
    if (mine) low = Math.max(low, (top = Math.max(top, v)));
    else high = Math.min(high, (top = Math.min(top, v)));
    if (low >= high) break;
  }
  return top;
}

function act(state, seat) {
  let [top, pick] = [-Infinity, null];
  for (const next of shuffle(turns(state, seat))) {
    const v = best(next, seat, DEPTH - 1, top, Infinity);
    if (v > top || !pick) [top, pick] = [v, next];
  }
  return pick;
}

export default { play: act };
