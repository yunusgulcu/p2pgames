import { TILES } from "./rules";

// The line laid out on the board, in halves of a tile: from the first in the
// middle, one arm on to the right, down at the edge and back under itself,
// the other the same way to the left and up, half a turn round. A double
// lies across the line. The board (`size` halves a side) is the smallest of
// SIZES that takes it, so the tiles stay put but for the few times it grows.
const SIZES = [12, 16, 20, 24, 30, 40];

// An arm's tiles, { tile, end }… from the middle on, `from` how far the first
// tile reaches and `start` the number it shows; each one's middle, the way it
// runs (degrees, its near half first) and its halves' numbers
function arm(tiles, from, start, edge) {
  let [x, y, dx, near] = [from, 0, 1, start];
  // the last tile's a double across the line, reaching a half further down
  let tall = from < 1;
  return tiles.map((tile) => {
    const [a, b] = TILES[tile];
    const far = a === near ? b : a;
    const halves = [near, far];
    near = far;
    const double = a === b;
    // a double never turns the corner: it goes a half past the edge
    if (dx * x + (double ? 1 : 2) > edge && !double) {
      const top = y + (tall ? 1 : 0.5);
      const at = { x: x - dx * 0.5, y: top + 1, turn: 90, upright: true };
      y = top + 1.5;
      dx = -dx;
      x = at.x + dx * 0.5;
      tall = false;
      return { tile, halves, ...at };
    }
    const long = double ? 1 : 2;
    const at = { x: x + (dx * long) / 2, y, upright: double };
    x += dx * long;
    tall = double;
    const way = dx > 0 ? 0 : 180;
    return { tile, halves, ...at, turn: double ? 90 : way };
  });
}

function laid(line, size) {
  if (!line.length) return [];
  const [{ tile }, ...rest] = line;
  const [a, b] = TILES[tile];
  const from = a === b ? 0.5 : 1;
  const edge = size / 2 - 1;
  const of = (end) => rest.filter((p) => p.end === end).map((p) => p.tile);
  const right = arm(of(1), from, b, edge);
  const left = arm(of(0), from, a, edge).map((p) => ({
    ...p,
    x: -p.x,
    y: -p.y,
    turn: p.turn + 180,
  }));
  const first = { x: 0, y: 0, upright: a === b, turn: a === b ? 90 : 0 };
  return [{ tile, halves: [a, b], ...first }, ...left, ...right];
}

const within = (tiles, size) =>
  tiles.every(
    ({ x, y, upright }) =>
      Math.abs(x) + (upright ? 0.5 : 1) <= size / 2 &&
      Math.abs(y) + (upright ? 1 : 0.5) <= size / 2,
  );

export function place(line) {
  for (const size of SIZES) {
    const tiles = laid(line, size);
    if (within(tiles, size) || size === SIZES.at(-1)) return { size, tiles };
  }
}
