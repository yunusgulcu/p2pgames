import { THROW_MS } from "../Table/toss";

// How the board is drawn, ten squares by ten, and a move shown on it.
export const SIDE = 10;
// a square's middle: the first at the bottom left, back and forth from there
export function spotOf(square) {
  const row = Math.floor((square - 1) / SIDE);
  const along = (square - 1) % SIDE;
  return [(row % 2 ? SIDE - 1 - along : along) + 0.5, SIDE - 1 - row + 0.5];
}

// a move goes a square at a time once the die has stopped (whole steps, as
// it's drawn again), then waits a moment at the snake's head or the
// ladder's foot
export const STEP_MS = 170;
export const LEAD_MS = Math.ceil(THROW_MS / STEP_MS) * STEP_MS;
const steps = ({ kind, from, hit }) => (kind === "move" ? hit - from : 0);
const jumps = ({ kind, hit, to }) => kind === "move" && hit !== to;
export const showMs = (last) =>
  last.kind === "move"
    ? LEAD_MS + (steps(last) + (jumps(last) ? 2 : 0)) * STEP_MS
    : 0;

// each seat's square as it's seen `ms` after the last move
export function shownAt({ score, last }, ms) {
  if (ms >= showMs(last)) return score;
  if (ms < LEAD_MS) return score.with(last.seat, last.from);
  const gone = Math.min(
    last.from + Math.floor((ms - LEAD_MS) / STEP_MS) + 1,
    last.hit,
  );
  return score.with(last.seat, gone);
}
