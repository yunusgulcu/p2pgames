// The balls in tombala's cage (Cage3D.jsx), moved by position-based
// dynamics: each small step carries a ball on as it was going, under
// gravity, then pushes apart any two that overlap and puts each back inside
// the cage, a ball of wire turning on its axle (the z axis), clear of the
// holder that turns with it, and reads its
// speed back from how far it went, the wires it touches dragging it round
// as the cage turns, and two touching slowed as their rubbing would. In
// the cage's own units: its radius CAGE.
export const CAGE = 1;
export const RADIUS = 0.12;
// the holder (Cage3D.jsx), a cup in the wires at the top of the cage as it
// hangs: how far out its middle is, how wide the cup, a ball in it or not,
// that the others go round, and the ring it swings in
export const HOLDER = { at: 0.996, wide: 0.15, ring: 0.21 };
export const holderAt = (angle) => [
  -Math.sin(angle) * HOLDER.at,
  Math.cos(angle) * HOLDER.at,
];
const GRAVITY = 65; // a cage some 30 cm across
const GRIP = 0.2; // of a ball's slide along the wires, they take each substep
const RUB = 0.04; // of a ball's speed, lost each substep while it touches another
// the cage stopped this long, in seconds, the balls keep only this much of
// their speed each substep: one caught between the holder and the wires
// would shake on
const SETTLED = 1;
const KEPT = 0.2;
const SUBSTEPS = 4;
const ITERATIONS = 3;
const ROOM = CAGE - RADIUS;
const D2 = 4 * RADIUS * RADIUS;
const TOUCH = 1e-3;
// the balls moved in steps of the same length, however long a frame
// takes (an uneven step sets them shaking), as many as a frame needs up
// to MOST
// a touch faster than this, in units a second, is a hit: a ball lying on
// another is let down on it again and again, far slower
const HIT = 1;
const STEP = 1 / 60;
const MOST = 3;

// `n` balls, all in the cage (`on`), at rest at its bottom; `hits`, how fast
// each hit since it was last emptied, on another ball, the wires or the
// holder; `still`, how long the cage has stood, in seconds
export function balls(n) {
  const b = {
    n,
    p: new Float64Array(3 * n),
    q: new Float64Array(3 * n),
    on: new Uint8Array(n).fill(1),
    hits: [],
    still: 0,
  };
  fill(b);
  return b;
}

// the balls in the cage put at its bottom again, in rows
export function fill(b) {
  const d = 2.04 * RADIUS;
  const spots = [];
  for (let y = -ROOM, row = 0; y <= ROOM; y += d * 0.87, row++)
    for (let x = -ROOM + (row % 2) * (d / 2); x <= ROOM; x += d)
      for (let z = -ROOM; z <= ROOM; z += d)
        if (x * x + y * y + z * z <= ROOM * ROOM) spots.push([x, y, z]);
  let k = 0;
  for (let i = 0; i < b.n; i++) {
    if (!b.on[i]) continue;
    const [x, y, z] = spots[k++ % spots.length];
    b.p.set([x, y, z], 3 * i);
    b.q.set([x, y, z], 3 * i);
  }
}

// Ball `i` taken out as the one nearest the holder, the cage at `angle`,
// wherever it was: the two change places, so the pile goes on as it lay; the
// nearest one's index
export function takeNear(b, i, angle) {
  const [x, y] = holderAt(angle);
  const far = (j) =>
    Math.hypot(b.p[3 * j] - x, b.p[3 * j + 1] - y, b.p[3 * j + 2]);
  let near = i;
  for (let j = 0; j < b.n; j++) if (b.on[j] && far(j) < far(near)) near = j;
  for (const v of [b.p, b.q])
    for (let c = 0; c < 3; c++)
      [v[3 * i + c], v[3 * near + c]] = [v[3 * near + c], v[3 * i + c]];
  b.on[i] = 0;
  return near;
}

// A frame `dt` seconds after the last, the cage now at angle `to`: the steps
// due by now, turning it on from where the last step left it (`clock`: { due,
// at, fast }), so a frame too short for a step, as on a screen faster than
// STEP, leaves its turn for the next. The fastest ball's speed at the last.
export function frame(b, clock, to, dt) {
  clock.due += Math.min(dt, MOST * STEP);
  const steps = Math.floor(clock.due / STEP + 1e-6);
  clock.due -= steps * STEP;
  const by = (to - clock.at) / steps;
  for (let k = 0; k < steps; k++, clock.at += by)
    clock.fast = step(b, clock.at, clock.at + by, STEP);
  return clock.fast;
}

// `dt` seconds on, the cage turning from angle `from` to `to` (radians, about
// z); the fastest ball's speed, in units a second
export function step(b, from, to, dt) {
  const { n, p, q, on, hits } = b;
  const h = dt / SUBSTEPS;
  const turn = (to - from) / SUBSTEPS;
  const fall = GRAVITY * h * h;
  const touching = new Uint8Array(n);
  b.still = Math.abs(turn) > 1e-4 ? 0 : b.still + dt;
  const calm = b.still > SETTLED ? KEPT : 1;
  let fastest = 0;
  for (let s = 1; s <= SUBSTEPS; s++) {
    const [hx, hy] = holderAt(from + turn * s);
    for (let i = 0; i < n; i++) {
      if (!on[i]) continue;
      for (let c = 3 * i; c < 3 * i + 3; c++) {
        const v = p[c] - q[c];
        q[c] = p[c];
        p[c] += v * 0.999;
      }
      p[3 * i + 1] -= fall;
    }
    touching.fill(0);
    for (let it = 0; it < ITERATIONS; it++) {
      for (let i = 0; i < n; i++) {
        if (!on[i]) continue;
        const a = 3 * i;
        for (let j = i + 1; j < n; j++) {
          if (!on[j]) continue;
          const c = 3 * j;
          const dx = p[c] - p[a];
          const dy = p[c + 1] - p[a + 1];
          const dz = p[c + 2] - p[a + 2];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= D2 || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const push = (2 * RADIUS - d) / (2 * d);
          touching[i] = touching[j] = 1;
          if (!it) {
            const v =
              ((p[a] - q[a] - p[c] + q[c]) * dx +
                (p[a + 1] - q[a + 1] - p[c + 1] + q[c + 1]) * dy +
                (p[a + 2] - q[a + 2] - p[c + 2] + q[c + 2]) * dz) /
              (d * h);
            if (v > HIT) hits.push(v);
          }
          p[a] -= dx * push;
          p[a + 1] -= dy * push;
          p[a + 2] -= dz * push;
          p[c] += dx * push;
          p[c + 1] += dy * push;
          p[c + 2] += dz * push;
        }
      }
      for (let i = 0; i < n; i++) {
        if (!on[i]) continue;
        const a = 3 * i;
        // out of the holder's way
        const [ox, oy, oz] = [p[a] - hx, p[a + 1] - hy, p[a + 2]];
        const o = Math.hypot(ox, oy, oz);
        if (o < HOLDER.wide + RADIUS && o > 0) {
          if (!it) {
            const v =
              ((q[a] - p[a] - turn * hy) * ox +
                (q[a + 1] - p[a + 1] + turn * hx) * oy +
                (q[a + 2] - p[a + 2]) * oz) /
              (o * h);
            if (v > HIT) hits.push(v);
          }
          // half way each time: at once, it would throw one caught by the wires
          const push = 1 + ((HOLDER.wide + RADIUS) / o - 1) / 2;
          p[a] = hx + ox * push;
          p[a + 1] = hy + oy * push;
          p[a + 2] = oz * push;
        }
        const d = Math.hypot(p[a], p[a + 1], p[a + 2]);
        if (d > ROOM) {
          if (!it) {
            const v =
              ((p[a] - q[a]) * p[a] +
                (p[a + 1] - q[a + 1]) * p[a + 1] +
                (p[a + 2] - q[a + 2]) * p[a + 2]) /
              (d * h);
            if (v > HIT) hits.push(v);
          }
          const k = ROOM / d;
          p[a] *= k;
          p[a + 1] *= k;
          p[a + 2] *= k;
        }
      }
    }
    // the wires touched: the ball's slide along them taken up in part by
    // the cage's own turn there; no step longer than a ball's radius
    for (let i = 0; i < n; i++) {
      if (!on[i]) continue;
      const a = 3 * i;
      let vx = p[a] - q[a];
      let vy = p[a + 1] - q[a + 1];
      let vz = p[a + 2] - q[a + 2];
      const d = Math.hypot(p[a], p[a + 1], p[a + 2]);
      if (d > ROOM - TOUCH) {
        const [mx, my, mz] = [p[a] / d, p[a + 1] / d, p[a + 2] / d];
        const wx = -turn * p[a + 1];
        const wy = turn * p[a];
        const rx = vx - wx;
        const ry = vy - wy;
        const rz = vz;
        const rn = rx * mx + ry * my + rz * mz;
        const keep = Math.min(rn, 0);
        vx = wx + (rx - rn * mx) * (1 - GRIP) + keep * mx;
        vy = wy + (ry - rn * my) * (1 - GRIP) + keep * my;
        vz = (rz - rn * mz) * (1 - GRIP) + keep * mz;
      }
      if (touching[i]) {
        vx *= 1 - RUB;
        vy *= 1 - RUB;
        vz *= 1 - RUB;
      }
      const len = Math.hypot(vx, vy, vz);
      const cut = len > RADIUS ? RADIUS / len : calm;
      q[a] = p[a] - vx * cut;
      q[a + 1] = p[a + 1] - vy * cut;
      q[a + 2] = p[a + 2] - vz * cut;
      fastest = Math.max(fastest, (len * cut) / h);
    }
  }
  return fastest;
}
