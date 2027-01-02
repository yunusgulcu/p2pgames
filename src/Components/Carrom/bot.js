import { lines, shaken } from "../Table/discs";
import {
  ENDS,
  FAST,
  QUEEN,
  TABLE,
  colorFor,
  colorOf,
  leftOf,
  next,
  place,
  shoot,
} from "./rules";

// A bot (Table's): from a few places on its line it lines its pieces up with
// the pockets, tries the likeliest on the board as it lies, and plays the
// best of them, its hand not quite steady
const SHAKE = 0.012;
const PLACES = 7;
const TRIES = 12;

const worth = (state, next, seat) => {
  if (next.winner || next.phase === "over")
    return (next.winner?.seat ?? next.took.seat) === seat ? 100 : -100;
  const more = leftOf(state, seat) - leftOf(next, seat);
  const theirs = leftOf(state, 1 - seat) - leftOf(next, 1 - seat);
  const has = ({ queen }) => (queen?.by === seat ? (queen.covered ? 4 : 2) : 0);
  const queen = has(next) - has(state);
  return more * 3 - theirs * 2 + queen + (next.turn === seat ? 2 : 0);
};

export function best(state, seat) {
  const mine = colorFor(state, seat);
  const queen = leftOf(state, seat) < 9 && !state.queen;
  const own = state.discs.flatMap((d, n) =>
    d && (colorOf(n) === mine || (n === QUEEN && queen)) ? [n] : [],
  );
  const from = Array.from({ length: PLACES }, (_, i) =>
    place(state, seat, ENDS[0] + ((ENDS[1] - ENDS[0]) * i) / (PLACES - 1)),
  ).filter(Boolean);
  const tries = (from.length ? from : [state])
    .flatMap((put) =>
      lines(TABLE, put.discs, 0, own, FAST).map((l) => ({ ...l, put })),
    )
    .sort((a, b) => b.worth - a.worth)
    .slice(0, TRIES);
  // hard at the pack, where nothing's lined up
  const { x, y } = state.discs[0];
  const [dx, dy] = [TABLE.wide / 2 - x, TABLE.high / 2 - y];
  const far = Math.hypot(dx, dy) / FAST;
  tries.push({ vx: dx / far, vy: dy / far, put: state });
  let top = null;
  const look = ({ put, vx, vy }) => {
    const w = worth(state, shoot(put, seat, vx, vy), seat);
    if (!top || w > top.w) top = { put, vx, vy, w };
    return w >= 5;
  };
  if (tries.some(look) || top.w > 0) return top;
  // nor that: off a cushion, any way at all, the last that's no worse
  for (let i = 0; i < TRIES * 2; i++) {
    const put = from[Math.floor(Math.random() * from.length)] ?? state;
    const a = Math.random() * 2 * Math.PI;
    const v = FAST * (0.5 + Math.random() / 2);
    const any = { put, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
    const w = worth(state, shoot(put, seat, any.vx, any.vy), seat);
    if (w >= top.w) top = { ...any, w };
    if (w > 0) break;
  }
  return top;
}

export default {
  play(state, seat) {
    if (state.phase === "over") return next(state);
    const { put, vx, vy } = best(state, seat);
    return shoot(put, seat, ...shaken([vx, vy], SHAKE));
  },
  // once the shot before it has stopped, a board over looked at a while
  wait: ({ last, phase }) => (last.ms ?? 0) + (phase === "over" ? 6000 : 1000),
};
