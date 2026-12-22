import { CAGE, HOLDER, RADIUS } from "./drum";

// The ball drawn on its way out of the cage (Cage3D.jsx), seen along the
// axle, as [up, front] from the axle in the cage's units: out of the holder
// straight through its ring, then over the front, clear of the wires however
// big it's grown, and down into the cup on the stand.
export const BIG = 2.4;
export const CUP = [-1.136, 0.95];
// how far from the wires it passes, once it's out
const CLEAR = 0.08;
// the part of the way that's the lifting out
export const LIFT = 0.3;
const smooth = (t) => t * t * (3 - 2 * t);

// `t` of the way, from the holder at `angle` round from the top to the front
export function wayOut(angle, t) {
  const size = 1 + (BIG - 1) * t;
  const lift = smooth(Math.min(t / LIFT, 1));
  const on = Math.max((t - LIFT / 2) / (1 - LIFT / 2), 0) ** 1.7;
  const over = CAGE + CLEAR + RADIUS * BIG;
  const end = Math.hypot(...CUP);
  const out = HOLDER.at + (over + (end - over) * on - HOLDER.at) * lift;
  const at = angle + (Math.atan2(CUP[1], CUP[0]) - angle) * on;
  return { up: out * Math.cos(at), front: out * Math.sin(at), size };
}
