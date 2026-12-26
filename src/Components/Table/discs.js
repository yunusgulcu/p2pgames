// Balls or pieces sliding on a table (Pool, Three-cushion, Carrom), seen from
// above: the same shot rolls the same on every page, as only + − × ÷ and
// Math.sqrt are used, which every browser rounds alike (discs.test.js holds a
// few to the last bit). So a shot is sent as where it started, how hard and
// with what spin, played out by each page for itself, and where all stopped
// is written by whoever played it.
//
// A table: { wide, high, pockets: [{ x, y, r }], slow: speed lost a second,
// bounce: speed kept off a cushion, knock: off each other }, in metres and
// seconds. A disc: { x, y, r, m } (m its weight), or null, off the table.
// Balls, not pieces, where it has a `slide`: speed lost a second till one
// rolls as fast as it goes; then `grip`: the cushion's friction, `nose`: how
// far over a ball's middle it's met, in its radius, `dull`: side spin lost a
// second.

const STEP = 1 / 480;
// a page draws one of so many steps, 60 a second
const EVERY = 8;
// no shot goes on longer
const LONG = 20;
// a ball's surface gains so much more by a push than its middle does (a
// solid ball's 5/2)
const TURNS = 2.5;

// how far off its middle a ball can be hit, in its radius: further, and the
// cue slips off
export const OFF = 0.5;
export const hit = ([side, top]) => {
  const far = Math.sqrt(side * side + top * top);
  return far > OFF ? [(side / far) * OFF, (top / far) * OFF] : [side, top];
};

// how much of its speed a ball keeps hit off its middle, the rest of the
// cue's gone into its spin and lost at the tip
// (https://drdavepoolinfo.com/technical_proofs/new/TP_A-30.pdf, equation 19;
// a 6 oz ball, a 19 oz cue, a leather tip)
const CUE = 6 / 19;
const TIP = 0.87;
const sent = (off) => {
  const turn = 1 + TURNS * off;
  return (1 + Math.sqrt(TIP - ((1 - TIP) * turn) / CUE)) / (CUE + turn);
};
export const keeps = ([side, top]) => sent(side * side + top * top) / sent(0);

// a ball's own turning, and what the cloth makes of it: slower or faster till
// it rolls, then slower till it stops. (ux, uy): how fast it would go rolling
// as it turns; w: how fast its side goes round
function roll(c, { slide, slow, dull }) {
  const [sx, sy] = [c.vx - c.ux, c.vy - c.uy];
  const slips = Math.sqrt(sx * sx + sy * sy);
  const less = slide * STEP;
  if (slips > less * (1 + TURNS)) {
    const by = less / slips;
    c.vx -= sx * by;
    c.vy -= sy * by;
    c.ux += sx * by * TURNS;
    c.uy += sy * by * TURNS;
  } else {
    c.vx = (c.vx * TURNS + c.ux) / (1 + TURNS);
    c.vy = (c.vy * TURNS + c.uy) / (1 + TURNS);
    slower(c, slow);
    c.ux = c.vx;
    c.uy = c.vy;
  }
  const w = dull * STEP;
  c.w = c.w > w ? c.w - w : c.w < -w ? c.w + w : 0;
}

function slower(c, slow) {
  const v = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
  const left = v - slow * STEP;
  const by = left > 0 ? left / v : 0;
  c.vx *= by;
  c.vy *= by;
}

// off the cushion out along (nx, ny), by its speed and its side spin
function rebound(c, nx, ny, { bounce, grip = 0, nose = 0 }) {
  const push = (1 + bounce) * (c.vx * nx + c.vy * ny);
  const slips = c.vy * nx - c.vx * ny + c.w;
  const most = grip * push;
  const along = Math.min(Math.max(-slips / (1 + TURNS), -most), most);
  c.vx -= push * nx + along * ny;
  c.vy -= push * ny - along * nx;
  c.w += TURNS * along;
  c.ux -= TURNS * nose * push * nx;
  c.uy -= TURNS * nose * push * ny;
}

// The shot played: disc `k` set off at (vx, vy), a ball's speed were it hit in
// its middle (`keeps`), hit `side` of it (right of it, as it goes) and `top`
// over it (`hit`). `frames`: each a flat
// list, x, y of every disc, null for one gone; `turns`, of balls: as flat,
// each one's ux, uy and w; `end`: the discs as they stopped; `first`: the
// disc `k` met first, or null; `path`: all it touched, { at: the disc, or -1
// a cushion, x, y: where it was, f: the frame }; `potted`: [disc, pocket], in
// order; `rails`: how many cushions were touched after `k` met one, and
// `railed` those that touched any; `knocks`: the frames two met in.
export function play(table, discs, k, vx, vy, [side, top] = [0, 0]) {
  const { wide, high, pockets, slide, slow, knock } = table;
  const d = discs.map((c) => c && { ...c, vx: 0, vy: 0, ux: 0, uy: 0, w: 0 });
  if (slide) {
    const kept = keeps([side, top]);
    vx *= kept;
    vy *= kept;
    d[k].ux = TURNS * top * vx;
    d[k].uy = TURNS * top * vy;
    d[k].w = -TURNS * side * Math.sqrt(vx * vx + vy * vy);
  }
  Object.assign(d[k], { vx, vy });
  const out = {
    frames: [],
    turns: [],
    first: null,
    path: [],
    potted: [],
    rails: 0,
    railed: [],
    knocks: [],
  };
  const frame = () => {
    out.frames.push(d.flatMap((c) => (c ? [c.x, c.y] : [null, null])));
    if (slide)
      out.turns.push(d.flatMap((c) => (c ? [c.ux, c.uy, c.w] : [0, 0, 0])));
  };
  const met = (at) =>
    out.path.push({ at, x: d[k].x, y: d[k].y, f: out.frames.length });
  frame();
  for (let i = 1; i <= LONG / STEP; i++) {
    let moving = false;
    for (const c of d) {
      if (!c || (!c.vx && !c.vy && !c.ux && !c.uy)) continue;
      if (slide) roll(c, table);
      else slower(c, slow);
      if (!c.vx && !c.vy && !c.ux && !c.uy) {
        c.w = 0;
        continue;
      }
      moving = true;
      c.x += c.vx * STEP;
      c.y += c.vy * STEP;
    }
    if (!moving) break;
    for (let a = 0; a < d.length; a++) {
      const p = d[a];
      if (!p) continue;
      for (let b = a + 1; b < d.length; b++) {
        const q = d[b];
        if (!q) continue;
        let [dx, dy] = [q.x - p.x, q.y - p.y];
        const r = p.r + q.r;
        let far = dx * dx + dy * dy;
        if (far >= r * r || far === 0) continue;
        // back to where they met within the step
        const [gx, gy] = [p.vx - q.vx, p.vy - q.vy];
        const [vv, dv] = [gx * gx + gy * gy, dx * gx + dy * gy];
        const back =
          dv > 0 ? (Math.sqrt(dv * dv + vv * (r * r - far)) - dv) / vv : STEP;
        if (back < STEP) {
          p.x -= p.vx * back;
          p.y -= p.vy * back;
          q.x -= q.vx * back;
          q.y -= q.vy * back;
          [dx, dy] = [q.x - p.x, q.y - p.y];
          far = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(far);
        const [nx, ny] = [dx / dist, dy / dist];
        // apart again, the lighter further
        const over = Math.max(r - dist, 0) / (p.m + q.m);
        p.x -= nx * over * q.m;
        p.y -= ny * over * q.m;
        q.x += nx * over * p.m;
        q.y += ny * over * p.m;
        const near = gx * nx + gy * ny;
        if (near <= 0) continue;
        if (out.knocks.at(-1) !== out.frames.length)
          out.knocks.push(out.frames.length);
        const push = ((1 + knock) * near) / (p.m + q.m);
        p.vx -= push * q.m * nx;
        p.vy -= push * q.m * ny;
        q.vx += push * p.m * nx;
        q.vy += push * p.m * ny;
        if (a === k || b === k) {
          const at = a === k ? b : a;
          out.first ??= at;
          met(at);
        }
      }
    }
    for (let a = 0; a < d.length; a++) {
      const c = d[a];
      if (!c) continue;
      const hole = pockets.findIndex(({ x, y, r }) => {
        const [dx, dy] = [c.x - x, c.y - y];
        return dx * dx + dy * dy < r * r;
      });
      if (hole >= 0) {
        d[a] = null;
        out.potted.push([a, hole]);
        continue;
      }
      const touch = (nx, ny) => {
        rebound(c, nx, ny, table);
        if (a === k) met(-1);
        if (out.first !== null) out.rails++;
        if (!out.railed.includes(a)) out.railed.push(a);
      };
      if (c.x < c.r && c.vx < 0) {
        c.x = c.r;
        touch(-1, 0);
      } else if (c.x > wide - c.r && c.vx > 0) {
        c.x = wide - c.r;
        touch(1, 0);
      }
      if (c.y < c.r && c.vy < 0) {
        c.y = c.r;
        touch(0, -1);
      } else if (c.y > high - c.r && c.vy > 0) {
        c.y = high - c.r;
        touch(0, 1);
      }
    }
    if (i % EVERY === 0) frame();
  }
  frame();
  out.end = d.map((c) => c && { x: c.x, y: c.y, r: c.r, m: c.m });
  return out;
}

// whether a disc of `r` can lie at x, y: on the table, on no other
export const free = ({ wide, high }, discs, x, y, r, but) =>
  x >= r &&
  y >= r &&
  x <= wide - r &&
  y <= high - r &&
  discs.every((c, i) => {
    if (!c || i === but) return true;
    const [dx, dy, far] = [c.x - x, c.y - y, c.r + r];
    return dx * dx + dy * dy >= far * far;
  });

// Where disc `k` sent along (dx, dy), one long, stops first, for the line
// drawn as it's aimed: { x, y, at: the disc met or null, nx, ny: the way
// that one goes }
export function sight({ wide, high }, discs, k, dx, dy) {
  const c = discs[k];
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (wide - c.r - c.x) / dx);
  if (dx < 0) t = Math.min(t, (c.r - c.x) / dx);
  if (dy > 0) t = Math.min(t, (high - c.r - c.y) / dy);
  if (dy < 0) t = Math.min(t, (c.r - c.y) / dy);
  let at = null;
  discs.forEach((q, i) => {
    if (!q || i === k) return;
    const [ex, ey, r] = [q.x - c.x, q.y - c.y, q.r + c.r];
    const along = ex * dx + ey * dy;
    const off = ex * ex + ey * ey - along * along;
    if (along <= 0 || off >= r * r) return;
    const near = along - Math.sqrt(r * r - off);
    if (near < t) [t, at] = [Math.max(near, 0), i];
  });
  const [x, y] = [c.x + dx * t, c.y + dy * t];
  if (at === null) return { x, y, at };
  const q = discs[at];
  const r = q.r + c.r;
  return { x, y, at, nx: (q.x - x) / r, ny: (q.y - y) / r };
}

// where disc `k`'s aim starts: at the nearest of `own` (their numbers) with
// nothing before it, or the nearest when there's none
export function nearest(table, discs, k, own) {
  const c = discs[k];
  const far = (n) => Math.hypot(discs[n].x - c.x, discs[n].y - c.y);
  const near = own.toSorted((a, b) => far(a) - far(b));
  const free = near.find((n) => {
    const { x, y } = discs[n];
    const d = far(n);
    return sight(table, discs, k, (x - c.x) / d, (y - c.y) / d).at === n;
  });
  return discs[free ?? near[0]];
}

// how long a shot goes on on the page, in ms
export const lasts = ({ frames }) => Math.round((frames.length / 60) * 1000);

// how fast one's lost altogether, hit in its middle: a ball sliding first,
// then rolling
const loses = ({ slide, slow }) =>
  slide ? 49 / (24 / slide + 25 / slow) : slow;

// how fast the weakest shot worth playing sets off: a quarter of the table
// with nothing in the way, about as far as the nearest disc mostly lies
export const softest = (table) =>
  Math.sqrt(2 * loses(table) * (table.wide / 4));

// The shots a bot tries: disc `k` sent at each of `targets` so it goes in at
// each pocket, the likeliest first: [{ vx, vy, worth }], `worth` over 2 with
// nothing in the way
export function lines(table, discs, k, targets, fast) {
  const { wide, high, pockets, knock } = table;
  const slow = loses(table);
  const c = discs[k];
  return targets
    .flatMap((n) =>
      pockets.map((p) => {
        const b = discs[n];
        // a little inside the mouth, so it goes in off neither jaw
        const px = Math.min(Math.max(p.x, 0.015), wide - 0.015);
        const py = Math.min(Math.max(p.y, 0.015), high - 0.015);
        const far = Math.hypot(px - b.x, py - b.y);
        const [ux, uy] = [(px - b.x) / far, (py - b.y) / far];
        // where the one sent has to be as they meet
        const gx = b.x - ux * (b.r + c.r);
        const gy = b.y - uy * (b.r + c.r);
        const run = Math.hypot(gx - c.x, gy - c.y);
        const [dx, dy] = [(gx - c.x) / run, (gy - c.y) / run];
        const cut = dx * ux + dy * uy;
        if (!(cut > 0.2)) return null;
        const clear =
          sight(table, discs, k, dx, dy).at === n &&
          sight(table, discs, n, ux, uy).at === null;
        const given = (((1 + knock) * c.m) / (c.m + b.m)) * cut;
        const need = Math.sqrt(2 * slow * (far + wide * 0.15)) / given;
        const speed = Math.min(fast, Math.sqrt(need * need + 2 * slow * run));
        return {
          vx: dx * speed,
          vy: dy * speed,
          worth: (clear ? 2 : 0) + cut - (far * 0.6 + run * 0.4) / wide,
        };
      }),
    )
    .filter(Boolean)
    .sort((a, b) => b.worth - a.worth);
}

// a shot a little off, as a hand's never quite steady
export const shaken = ([vx, vy], shake) => {
  const a = (Math.random() + Math.random() - 1) * shake * 2;
  return [vx - vy * a, vy + vx * a];
};

// a bot's rest between a few of the shots it tries, the page drawn in it; a
// page out of sight has none to draw, and its timers wait too long
export const rest = () =>
  globalThis.document?.hidden
    ? undefined
    : new Promise((go) => {
        setTimeout(go);
      });
