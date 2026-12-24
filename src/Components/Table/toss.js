// How a throw goes, every one its own way (Cube.jsx, cube.css).

// the longest one, in ms
export const TOSS_MS = 1530;
// a die's by itself, at a table that goes on once it's stopped
export const THROW_MS = 1020;

// A die's throw, from the thrower's side (`from`: 1 the viewer's, -1 the
// other's): it flies in from a height, bounces on the felt as it tumbles
// and comes to rest turned `yaw`, within `most` ms. `lands`: when it first
// hits the felt, `over`: when it's stopped, in ms.
export function toss(yaw, from, most = TOSS_MS) {
  const r = (a, b) => a + Math.random() * (b - a);
  // where it comes from, relative to where it stops: the thrower's side
  const fx = r(-2.4, 2.4);
  const fy = from * r(2.8, 5.2);
  // It tumbles the way it goes, over its leading edge: about the axis
  // across its path, (-fy, fx) turned a quarter, by one to three turns
  // (rotate3d, cube.css), twisting a little as it goes
  const go = Math.hypot(fx, fy);
  const dur = r(750, most - 180);
  const delay = r(0, 180);
  return {
    // the first fall takes 45% of it (cube-hop)
    lands: delay + 0.45 * dur,
    over: delay + dur,
    style: {
      "--ax": fy / go,
      "--ay": -fx / go,
      "--roll0": `${-360 * r(1, 3)}deg`,
      "--rz0": `${yaw + r(-40, 40)}deg`,
      "--fx": fx,
      "--fy": fy,
      "--h0": r(4, 7),
      "--b1": r(0.8, 2),
      // under 0.5 it hardly leaves the felt again: one bounce, not two
      "--b2": r(0.4, 0.9),
      "--ease": r(0.05, 0.3),
      "--dur": `${Math.round(dur)}ms`,
      "--delay": `${Math.round(delay)}ms`,
    },
  };
}
