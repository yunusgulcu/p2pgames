// How a ball looks as it's turned, for Billiards.jsx: a turn is three
// directions fixed to the ball, [right, down, front], each [x, y, z], z up
// out of the table; as it's first laid, its front faces up. Only drawn, never
// played by, so here sines are fine.
export const LAID = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// turned on for `s` seconds, as discs.js has it: rolling at (ux, uy), its
// side going round at w, `r` its radius
export function turned(face, ux, uy, w, r, s) {
  const far = Math.hypot(ux, uy, w);
  if (!far) return face;
  const [x, y, z] = [-uy / far, ux / far, w / far];
  const a = (far * s) / r;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return face.map(([i, j, k]) => {
    const on = (x * i + y * j + z * k) * (1 - cos);
    return [
      i * cos + (y * k - z * j) * sin + x * on,
      j * cos + (z * i - x * k) * sin + y * on,
      k * cos + (x * j - y * i) * sin + z * on,
    ];
  });
}

const f = (n) => n.toFixed(3);

// a mark on the ball where `out` points, `right` and `down` its own ways, as
// an SVG transform; one on the far side shrunk to nothing. `deep`: how far
// out its flat lies
export const markAt = (right, down, out, deep) =>
  out[2] > 0
    ? `matrix(${[right[0], right[1], down[0], down[1], out[0] * deep, out[1] * deep].map(f).join(" ")})`
    : "scale(0)";

// the part seen of the cap of a ball of `r` round the way `a` points, from
// `h` of its radius out, as an SVG path
export function capOf([x, y, z], r, h) {
  const l = Math.hypot(x, y);
  const s = Math.sqrt(1 - h * h) * r;
  const lean = (Math.atan2(y, x) * 180) / Math.PI;
  const flat = `${f(s * Math.abs(z))} ${f(s)} ${f(lean)}`;
  if (l <= h) {
    if (z < 0) return "";
    const [cx, cy] = [x * h * r, y * h * r];
    // across its long way
    const [ex, ey] = l ? [(-y / l) * s, (x / l) * s] : [0, s];
    const [p, q] = [
      `${f(cx + ex)} ${f(cy + ey)}`,
      `${f(cx - ex)} ${f(cy - ey)}`,
    ];
    return `M${p}A${flat} 0 1 ${q}A${flat} 0 1 ${p}z`;
  }
  // it runs over the ball's edge, from one point of it to another
  const [at, by] = [Math.atan2(y, x), Math.acos(h / l)];
  const edge = (a) => `${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;
  const near = z > 0 ? "1 1" : "0 0";
  return `M${edge(at - by)}A${f(r)} ${f(r)} 0 0 1 ${edge(at + by)}A${flat} ${near} ${edge(at - by)}z`;
}
