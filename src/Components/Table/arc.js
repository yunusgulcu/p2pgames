// Seats round a half-moon table, its dealer across from them (Around.jsx's
// `arc`): where each of `shown` sits, in turn order from the right as at a
// real one, `me` in the middle. `x` across and `up` the curve, side by side
// on a wide screen, and `ux`, `uup` on one held upright, up its two sides;
// x -1 to 1 from the middle, up 0 to 1.
export function arcOf(shown, me) {
  const n = shown.length;
  const middle = Math.floor(n / 2);
  const mine = shown.indexOf(me);
  const from = mine < 0 ? 0 : mine - middle + n;
  const round = (v) => Math.round(v * 1000) / 1000;
  const wide = (Math.min(85, 35 * (n - 1)) * Math.PI) / 180;
  return new Map(
    shown.map((_, i) => {
      const x = 1 - (2 * i + 1) / n;
      const turn = n > 1 ? ((x * n) / (n - 1)) * wide : 0;
      return [
        shown[(from + i) % n],
        {
          "--x": round(x),
          "--up": round(1 - Math.sqrt(1 - x * x)),
          "--ux": round(Math.sign(turn) * Math.abs(Math.sin(turn)) ** 0.8),
          "--uup": round(1 - Math.cos(turn)),
        },
      ];
    }),
  );
}

// The same round a whole table (Around.jsx's `ring`): `me` nearest, the rest
// as far apart round it, whoever's after you on your right, or on your left
// where the game goes round `clockwise`. `x` and `y` -1 to 1 from its middle,
// `side` the side of it they're on.
export function ringOf(shown, me, clockwise) {
  const n = shown.length;
  const from = Math.max(shown.indexOf(me), 0);
  const round = (v) => Math.round(v * 1000) / 1000 + 0;
  return new Map(
    shown.map((_, i) => {
      const a = ((90 + ((clockwise ? 360 : -360) * i) / n) * Math.PI) / 180;
      const [x, y] = [round(Math.cos(a)), round(Math.sin(a))];
      const side = !i ? "me" : y < -0.6 ? "top" : x < 0 ? "left" : "right";
      return [shown[(from + i) % n], { side, x, y }];
    }),
  );
}
