// Where a loose piece can lie on this screen: anywhere on the table's bare
// felt. In pieces, as rules.js counts: `box`, all the table shows of itself,
// [x, y, width, height], and `taken`, what's on it already (the players'
// names, the buttons, what's said).

const clear = ([x, y], [a, b, w, h]) =>
  x + 1 <= a || x >= a + w || y + 1 <= b || y >= b + h;

export const inside = ([a, b, w, h], [x, y]) => [
  Math.max(Math.min(x, a + w - 1), a),
  Math.max(Math.min(y, b + h - 1), b),
];

// the place nearest to `at` with nothing there, on the table whole
export function fit({ box, taken }, at) {
  const to = inside(box, at);
  if (taken.every((t) => clear(to, t))) return to;
  const beside = (from, k) =>
    [from, ...taken.flatMap((t) => [t[k] - 1, t[k] + t[k + 2]])].filter(
      (v) => v >= box[k] && v <= box[k] + box[k + 2] - 1,
    );
  const far = ([x, y]) => Math.hypot(x - to[0], y - to[1]);
  const ys = beside(to[1], 1);
  return (
    beside(to[0], 0)
      .flatMap((x) => ys.map((y) => [x, y]))
      .filter((p) => taken.every((t) => clear(p, t)))
      .reduce((best, p) => (!best || far(p) < far(best) ? p : best), null) ?? to
  );
}

// as it is on the page now, the drawing `scene` showing all of `least`, its
// viewBox: `scale` px a piece then, `off` its edges' px left over in its box,
// `size`
export function roomRound(scene, least) {
  const table = scene.closest(".tb-around");
  const at = scene.getBoundingClientRect();
  const [x, y, wide, high] = least;
  const scale = Math.min(at.width / wide, at.height / high);
  if (!table || !scale) return null;
  const size = [at.width, at.height];
  const off = [(size[0] - wide * scale) / 2, (size[1] - high * scale) / 2];
  const rect = (r) => [
    (r.x - at.x - off[0]) / scale + x,
    (r.y - at.y - off[1]) / scale + y,
    r.width / scale,
    r.height / scale,
  ];
  // what's written, not the line it's on
  const words = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect();
  };
  const taken = [
    ...[
      ...table.querySelectorAll(".tb-seat"),
      ...document.querySelectorAll(".top-row button"),
    ].map((el) => el.getBoundingClientRect()),
    ...[...table.querySelectorAll(".tb-says > *")].map(words),
  ];
  return {
    box: rect(table.getBoundingClientRect()),
    taken: taken.filter((r) => r.width && r.height).map(rect),
    scale,
    off,
    size,
  };
}
