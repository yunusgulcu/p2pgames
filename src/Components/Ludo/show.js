import { TRACK, YARD } from "./rules";

// How the board is drawn, eleven squares by eleven, and a move shown on it.
export const SIZE = 11;
// a quarter of the track from its start: in, up the arm, across its end
const ARM = [
  ...[0, 1, 2, 3, 4].map((x) => [x, 4]),
  ...[3, 2, 1, 0].map((y) => [4, y]),
  [5, 0],
];
const HOME = [1, 2, 3, 4].map((x) => [x, 5]);
const YARDS = [
  [0.75, 0.75],
  [2.25, 0.75],
  [0.75, 2.25],
  [2.25, 2.25],
];
const turned = ([x, y], quarter) =>
  quarter ? turned([SIZE - 1 - y, x], quarter - 1) : [x, y];

// where a piece is that's gone `far`, the `piece`th of the quarter's
export function spotOf(quarter, far, piece) {
  if (far === YARD) return turned(YARDS[piece], quarter);
  if (far >= TRACK) return turned(HOME[far - TRACK], quarter);
  const arm = Math.floor(far / ARM.length);
  return turned(ARM[far % ARM.length], (quarter + arm) % 4);
}
export const yardOf = (quarter) => turned([1.5, 1.5], quarter);

// a move goes a square at a time, this long each, on every page
export const STEP_MS = 170;
const steps = ({ kind, from, to }) =>
  kind !== "move" ? 0 : from === YARD ? 1 : to - from;
export const showMs = (last) => steps(last) * STEP_MS;

// The pieces as they're seen `ms` after the last move: its piece on its
// way, the one it sends home still there till it comes
export function shownAt({ pieces, last }, ms) {
  const { kind, seat, piece, from, sent } = last;
  if (kind !== "move" || ms >= showMs(last)) return pieces;
  const gone = from === YARD ? YARD : from + Math.floor(ms / STEP_MS) + 1;
  const now = pieces.with(seat, pieces[seat].with(piece, gone));
  if (!sent) return now;
  return now.with(sent.seat, now[sent.seat].with(sent.piece, sent.from));
}
