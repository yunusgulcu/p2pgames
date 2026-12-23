import { maxBy, shuffle } from "lodash-es";
import { TRACK, YARD, goes, movable, move, roll, squareOf } from "./rules";
import { THROW_MS } from "../Table/toss";
import { showMs } from "./show";

// A bot (Table's): it sends another home if it can, brings one home, gets
// one out from under those behind it, or moves the one furthest on
const behind = (state, seat, far) => {
  const at = squareOf(state, seat, far);
  if (at === null || far === 0) return 0;
  return state.pieces.reduce(
    (sum, all, s) =>
      sum +
      (!all || s === seat
        ? 0
        : all.filter((f) => {
            const it = squareOf(state, s, f);
            const gap = it === null ? 0 : (at - it + TRACK) % TRACK;
            return gap > 0 && gap <= 6 && f + gap < TRACK;
          }).length),
    0,
  );
};

function worth(state, seat, piece) {
  const from = state.pieces[seat][piece];
  const to = goes(state, seat, piece, state.die);
  const { sent } = move(state, seat, piece).last;
  return (
    (sent ? 40 + sent.from : 0) +
    (to >= TRACK && from < TRACK ? 30 : 0) +
    12 * (behind(state, seat, from) - behind(state, seat, to)) +
    (from === YARD ? 0 : to / 4)
  );
}

function play(state, seat) {
  if (state.die === null) return roll(state, seat);
  const ways = shuffle(movable(state));
  return move(
    state,
    seat,
    maxBy(ways, (p) => worth(state, seat, p)),
  );
}

export default {
  play,
  wait: ({ last }) => (last.kind === "roll" ? THROW_MS : showMs(last)) + 700,
};
