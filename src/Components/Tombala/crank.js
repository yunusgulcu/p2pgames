// The cage's crank, as every page has it (index.jsx turns it, Cage3D.jsx and
// Cage.jsx turn by it), its holder at the top at each whole turn: `angle`,
// in degrees, clockwise; `from`, where it was when the last ball came out;
// `pick`, the number whose ball is in the holder, or null; `near`, whether
// it's turned on this page, so followed as it goes, or comes over the
// network, a few times a second. Kept out of React, moving every frame:
// `on`, called at each move.
export const newCrank = () => ({
  angle: 0,
  from: 0,
  pick: null,
  near: true,
  on: new Set(),
});
export const moved = (crank) => crank.on.forEach((f) => f());

// turned this far since the last ball, one can drop in
const MIX = 360;

// Turned by hand `deg` on, either way: once the balls are mixed one drops in
// the holder as it goes through them, at the bottom (`choose()`, its number,
// or null for none), and comes out as the holder's brought to the top: that
// number, or null
export function turnBy(crank, deg, choose) {
  let out = null;
  const parts = Math.ceil(Math.abs(deg) / 90);
  for (let k = 0; k < parts; k++) {
    const before = crank.angle;
    crank.angle += deg / parts;
    const passed = (at) =>
      Math.floor((before - at) / 360) !== Math.floor((crank.angle - at) / 360);
    if (crank.pick === null) {
      const mixed = Math.abs(crank.angle - crank.from) >= MIX;
      if (mixed && passed(180)) crank.pick = choose();
    } else if (passed(0)) {
      out = crank.pick;
      crank.pick = null;
      crank.from = crank.angle;
    }
  }
  return out;
}

// Two numbers come out `gap` apart or more, one of GAPS, in seconds (⋯ →
// Settings, everyone here): one asked for sooner has the
// drum turn itself longer, SPIN_MS at least, `since` the last came out, in
// ms; by hand none drops in till then
export const GAPS = [5, 8, 10, 15, 20, 30];
export const GAP = 10;
const SPIN_MS = 5000;
export const spinFor = (since, gap = GAP) =>
  Math.max(SPIN_MS, gap * 1000 - since);

// where the drum turning itself `turns` round, clockwise, stops: the holder
// at the top
export const stopAt = (angle, turns) => 360 * Math.round(angle / 360 + turns);

// how far on the holder's next at the top, turned `way` (1 clockwise, or -1),
// and just past it
export const toTop = (angle, way) => {
  const on = (((way * angle) % 360) + 360) % 360;
  return 360 - on + 0.01;
};

// another page's `angle` as this one's goes on, however many times round
// each has been
export const nearest = (angle, mine) =>
  angle + 360 * Math.round((mine - angle) / 360);

// A hand on the crank: `at`, where it is, `angle`, how far round, `middle`,
// what it goes round, taken with the crank at `crank`, within HANDLE of its
// handle or anywhere else.
// Places as [x, y] in the crank's own length, its circle's angle 0 along y,
// a quarter turn along x. Nobody draws the very circle the handle makes, so
// its middle isn't fixed: it goes along after the hand, a crank's length
// from it, GIVE of the way for each length the hand goes; and the crank
// turns at most FASTEST times as far as the hand went, so passing near the
// middle never throws it round.
const GIVE = 0.2;
const FASTEST = 1.5;
const RAD = Math.PI / 180;
const HANDLE = 1;
export function takeHold(at, crank) {
  const spot = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  const [x, y] = spot(crank);
  // off its handle, turned from there round the crank's own middle
  const held = Math.hypot(at[0] - x, at[1] - y) < HANDLE;
  const angle = held ? crank : Math.atan2(at[0], at[1]) / RAD;
  const [dx, dy] = spot(angle);
  return { at, middle: [at[0] - dx, at[1] - dy], angle };
}

// the hand gone on to `at`: how far the crank turns, in degrees
export function follow(hand, at) {
  const far = Math.hypot(at[0] - hand.at[0], at[1] - hand.at[1]);
  hand.at = at;
  const [x, y] = [at[0] - hand.middle[0], at[1] - hand.middle[1]];
  const long = Math.hypot(x, y) || 1e-6;
  const give = Math.min(GIVE * far, 1) * (1 - 1 / long);
  hand.middle = [hand.middle[0] + x * give, hand.middle[1] + y * give];
  const to = Math.atan2(at[0] - hand.middle[0], at[1] - hand.middle[1]) / RAD;
  const most = (FASTEST * far) / RAD;
  const by = Math.max(-most, Math.min(nearest(to - hand.angle, 0), most));
  hand.angle += by;
  return by;
}
