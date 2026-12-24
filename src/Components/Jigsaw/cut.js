// How a jigsaw's cut (rules.js): each line between two pieces bulges one way
// or the other, as `seed` says, the same on every page. A piece's outline,
// an SVG path in pieces, its corner at 0, 0.

// 0 to 1, always the same for the same two
function chance(seed, n) {
  let t = (seed + n * 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// a tab along a side one long, [along, out], as curves' points
const TAB = [
  [0.2, 0.02, 0.42, 0.05, 0.4, 0],
  [0.38, -0.06, 0.32, -0.1, 0.33, -0.16],
  [0.35, -0.27, 0.65, -0.27, 0.67, -0.16],
  [0.68, -0.1, 0.62, -0.06, 0.6, 0],
  [0.58, 0.05, 0.8, 0.02, 1, 0],
];
// the same curves from the other end
const BACK = TAB.toReversed().map(([ax, ay, bx, by], i, all) => {
  const to = i === all.length - 1 ? [0, 0] : all[i + 1].slice(4);
  return [bx, by, ax, ay, ...to];
});

export const TAB_OUT = 0.27;

export function outline({ wide, high }, seed, p) {
  const [col, row] = [p % wide, Math.floor(p / wide)];
  // which way the line under, or to the right of, a piece bulges
  const under = (c, r) => (chance(seed, (r * wide + c) * 2) < 0.5 ? 1 : -1);
  const right = (c, r) => (chance(seed, (r * wide + c) * 2 + 1) < 0.5 ? 1 : -1);
  const n = (v) => Math.round(v * 1000) / 1000;
  // to a side's end, `at` turning along and out into a place, straight at
  // the frame
  const side = (way, curves, at) => {
    const to = (along, out) =>
      at(along, out * way)
        .map(n)
        .join(" ");
    if (!way) return `L${to(curves.at(-1)[4], 0)}`;
    return curves
      .map(([a, b, c, d, e, f]) => `C${to(a, b)} ${to(c, d)} ${to(e, f)}`)
      .join("");
  };
  const top = row ? under(col, row - 1) : 0;
  const bottom = row < high - 1 ? under(col, row) : 0;
  const left = col ? right(col - 1, row) : 0;
  const end = col < wide - 1 ? right(col, row) : 0;
  return [
    "M0 0",
    side(top, TAB, (a, o) => [a, o]),
    side(end, TAB, (a, o) => [1 + o, a]),
    side(bottom, BACK, (a, o) => [a, 1 + o]),
    side(left, BACK, (a, o) => [o, a]),
    "Z",
  ].join("");
}
