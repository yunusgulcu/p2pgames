import { shuffle } from "lodash-es";
import { free, hit, lasts, play } from "../Table/discs";
import { givenTo } from "../Table/match";

// Pool, eight-ball (https://wpapool.com/rules/, its section on eight-ball),
// for two: one has the balls 1 to 7, the other 9 to 15; all of yours in, the
// 8 wins. Whoever pots one of theirs plays on.
// - The table's open till someone pots a ball after the break: that one's
//   kind is theirs. On an open table any ball but the 8 can be hit first.
// - A foul: the white potted, no ball met, one not yours met first (the 8
//   before it's yours to pot), or after that nothing potted and no cushion
//   touched. The other has the white in hand, anywhere on the table.
// - The 8 potted before yours are all in, or with a foul, loses the game; on
//   the break it's put back on its spot.
// - A house rule, with no reference of its own ("across", the table's mode;
//   "any" at first): the 8 goes in the pocket across the middle of the table
//   from the last of yours, whoever potted that; in another it loses, as one
//   not called does in the reference.
// Our own choices: a shot isn't called, any of yours in counts; the winner
// of a game breaks the next in turn, the break changing sides each game; and
// a break is good whatever it does, but for the white's foul.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - balls: the sixteen by number, { x, y, r, m } or null for one potted
// - kinds: each seat's, "solid" | "stripe", or null while the table's open
// - mode: "any" | "across"; into: the pocket the last of each kind went in,
//   { solid, stripe }, each none till one has
// - broken: whether the break's been played; hand: the white's to be placed
// - last: { n, kind: "new" | "shot" | "place", from: the balls before it,
//   vx, vy, spin (discs.js), foul, potted, ms: how long it rolls }

export const TABLE = {
  wide: 2.54,
  high: 1.27,
  slide: 1.96,
  slow: 0.3,
  bounce: 0.8,
  grip: 0.18,
  nose: 0.25,
  dull: 0.4,
  knock: 0.96,
  pockets: [
    { x: -0.012, y: -0.012, r: 0.082 },
    { x: 1.27, y: -0.034, r: 0.074 },
    { x: 2.552, y: -0.012, r: 0.082 },
    { x: -0.012, y: 1.282, r: 0.082 },
    { x: 1.27, y: 1.304, r: 0.074 },
    { x: 2.552, y: 1.282, r: 0.082 },
  ],
};
export const R = 0.0286;
export const FAST = 7.5;
export const HEAD = { x: 0.635, y: 0.635 };
export const FOOT = { x: 1.905, y: 0.635 };
const ball = ({ x, y }) => ({ x, y, r: R, m: 1 });
export const kindOf = (n) =>
  n > 0 && n < 8 ? "solid" : n > 8 ? "stripe" : null;

// the fifteen in their triangle, the 8 in its middle, one of each kind at
// the two corners
export function rack() {
  const rest = shuffle([2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15]);
  const corners = shuffle([1, 9]);
  const order = [...Array(15)].map((_, i) =>
    i === 4 ? 8 : i === 10 ? corners[0] : i === 14 ? corners[1] : rest.pop(),
  );
  const balls = Array(16).fill(null);
  balls[0] = ball(HEAD);
  let i = 0;
  for (let row = 0; row < 5; row++)
    for (let k = 0; k <= row; k++) {
      // a hair apart, so they lie still
      const gap = R * 2.004;
      balls[order[i++]] = ball({
        x: FOOT.x + row * gap * 0.8661,
        y: FOOT.y + (k - row / 2) * gap,
      });
    }
  return balls;
}

export function newGame(prev, ids, mode = "any", rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const starter = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.starter
      : 1 - prev.starter;
  return {
    players: ids,
    mode,
    into: {},
    score: same ? prev.score : [0, 0],
    starter,
    turn: starter,
    winner: null,
    balls: rack(),
    kinds: null,
    broken: false,
    hand: false,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

export const leftOf = ({ balls, kinds }, seat) =>
  kinds ? balls.filter((b, n) => b && kindOf(n) === kinds[seat]).length : 7;

// the only pocket the 8 may go in for `seat`, on it now, or null
export function eightTo(state, seat) {
  const { mode, kinds, into } = state;
  if (mode !== "across" || !kinds || leftOf(state, seat)) return null;
  // the pockets are listed so each is as far from the end as the one across
  // from it is from the start
  return TABLE.pockets.length - 1 - into[kinds[seat]];
}

// the white put down, where there's room for it
export function place(state, seat, x, y) {
  if (!state.hand || state.turn !== seat || state.winner) return;
  if (!free(TABLE, state.balls, x, y, R, 0)) return;
  return {
    ...state,
    balls: state.balls.with(0, ball({ x, y })),
    last: { n: state.last.n + 1, kind: "place", seat },
  };
}

// The white sent off at (vx, vy), hit at `spin`, and what came of it
export function shoot(state, seat, vx, vy, spin = [0, 0]) {
  if (state.turn !== seat || state.winner || !state.balls[0]) return;
  const v = Math.sqrt(vx * vx + vy * vy);
  if (!(v > 0)) return;
  if (v > FAST) [vx, vy] = [(vx / v) * FAST, (vy / v) * FAST];
  spin = hit(spin);
  const shot = play(TABLE, state.balls, 0, vx, vy, spin);
  const { end, first, potted, rails } = shot;
  const inn = potted.map(([n]) => n);
  const { kinds, broken } = state;
  const own = kinds?.[seat];
  // the 8 is theirs to pot
  const last = !!kinds && leftOf(state, seat) === 0;
  const wrong =
    first === null ||
    (broken &&
      (first === 8 ? !last : !!own && (last || kindOf(first) !== own)));
  const foul = inn.includes(0) || wrong || (broken && !potted.length && !rails);
  let balls = end;
  let winner = null;
  if (inn.includes(8)) {
    if (!broken) balls = balls.with(8, spot(balls));
    else {
      const to = eightTo(state, seat);
      const there = to === null || potted.some(([n, p]) => n === 8 && p === to);
      winner = last && !foul && there ? seat : 1 - seat;
    }
  }
  const kept = inn.filter((n) => n && n !== 8);
  const into = { ...state.into };
  for (const [n, p] of potted) if (kindOf(n)) into[kindOf(n)] = p;
  const picked = broken && !kinds && !foul && kept.length > 0;
  const mine = picked ? kindOf(kept[0]) : own;
  const now = picked
    ? [0, 1].map((s) =>
        s === seat ? mine : mine === "solid" ? "stripe" : "solid",
      )
    : kinds;
  const on =
    !foul && (mine ? kept.some((n) => kindOf(n) === mine) : kept.length > 0);
  if (!balls[0]) balls = balls.with(0, ball(room(balls, HEAD)));
  const next = {
    ...state,
    balls,
    into,
    kinds: now,
    broken: true,
    hand: foul && winner === null,
    turn: winner !== null ? null : on ? seat : 1 - seat,
    last: {
      n: state.last.n + 1,
      kind: "shot",
      seat,
      from: state.balls,
      vx,
      vy,
      spin,
      foul,
      potted: inn,
      ms: lasts(shot),
    },
  };
  if (winner === null) return next;
  return { ...givenTo(next, winner), last: next.last };
}

// the nearest free place to `to`, further along the table
function room(balls, to) {
  let x = to.x;
  while (!free(TABLE, balls, x, to.y, R, 0) && x > R) x -= R / 2;
  return { x, y: to.y };
}
const spot = (balls) => {
  let x = FOOT.x;
  while (!free(TABLE, balls, x, FOOT.y, R, 8) && x < TABLE.wide - R) x += R / 2;
  return ball({ x, y: FOOT.y });
};

export const resign = (state, seat) =>
  state.turn === null ? undefined : givenTo(state, 1 - seat, "resign");
