import { hit, lasts, play } from "../Table/discs";
import { givenTo } from "../Table/match";

// Three-cushion billiards, for two (the USBA's rules,
// https://www.3cushionbilliards.com/component/content/article/106-official-us-billiard-association-rules-of-play):
// no pockets, three balls, and each plays one of their own, the white or the
// yellow. A point: your ball meets both others, and a cushion three times or
// more before it first meets the second of them, any cushion, the same one
// too, before or after the first ball.
// - The opening shot: the red on the foot spot, the other's ball on the head
//   spot and yours beside it; the red's to be met first.
// - A cushion your ball lies against doesn't count for a shot straight into
//   it (there a foul).
// - Whoever comes to the points first wins: no last turn for the other.
// Whoever scores plays on (https://en.wikipedia.org/wiki/Carom_billiards).
// Our own choices: a game's to 5 points; its opening shot changes sides each
// game; balls left touching are played as they lie.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - balls: the white (seat 0's), the yellow (seat 1's), the red
// - points: each seat's in this game; run: those made in a row now
// - opening: whether the opening shot's still to play
// - last: { n, kind: "new" | "shot", k: the ball played, from: the balls
//   before it, vx, vy, spin (discs.js), met: how many balls it met, rails: the
//   cushions counted, made: whether a point, ms: how long it rolls }

export const TABLE = {
  wide: 2.84,
  high: 1.42,
  slide: 1.96,
  slow: 0.22,
  bounce: 0.88,
  grip: 0.2,
  nose: 0.2,
  dull: 0.35,
  knock: 0.96,
  pockets: [],
};
export const R = 0.03075;
export const FAST = 7;
export const TO = 5;
export const RED = 2;
const MID = TABLE.high / 2;
export const HEAD = { x: TABLE.wide / 4, y: MID };
export const FOOT = { x: (TABLE.wide * 3) / 4, y: MID };
const BESIDE = 0.1825;
const ball = (x, y) => ({ x, y, r: R, m: 1 });

const laid = (starter) => {
  const balls = [null, null, ball(FOOT.x, FOOT.y)];
  balls[starter] = ball(HEAD.x, HEAD.y + BESIDE);
  balls[1 - starter] = ball(HEAD.x, HEAD.y);
  return balls;
};

export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const starter = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.starter
      : 1 - prev.starter;
  return {
    players: ids,
    score: same ? prev.score : [0, 0],
    starter,
    turn: starter,
    winner: null,
    balls: laid(starter),
    points: [0, 0],
    run: 0,
    opening: true,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// a hair off a cushion is against it
const AGAINST = 0.0005;
// how many cushions it's sent straight into, lying against them
export const against = ({ x, y }, vx, vy) =>
  [
    vx < 0 && x < R + AGAINST,
    vx > 0 && x > TABLE.wide - R - AGAINST,
    vy < 0 && y < R + AGAINST,
    vy > 0 && y > TABLE.high - R - AGAINST,
  ].filter(Boolean).length;

// What a ball's way (discs.js, `path`) came to: the cushions that count,
// those before the second ball, all of them where there's none; and whether
// that's a point
export function counted(path, free = 0) {
  const first = path.find(({ at }) => at >= 0)?.at;
  const second = path.findIndex(({ at }) => at >= 0 && at !== first);
  const till = second < 0 ? path : path.slice(0, second);
  const rails = till.filter(({ at }) => at < 0).length - free;
  const met = Number(first !== undefined) + Number(second >= 0);
  return { first, met, rails, made: met === 2 && rails >= 3 };
}

// Your ball sent off at (vx, vy), hit at `spin`, and what came of it
export function shoot(state, seat, vx, vy, spin = [0, 0]) {
  if (state.turn !== seat || state.winner) return;
  const v = Math.sqrt(vx * vx + vy * vy);
  if (!(v > 0)) return;
  if (v > FAST) [vx, vy] = [(vx / v) * FAST, (vy / v) * FAST];
  spin = hit(spin);
  const { balls } = state;
  const shot = play(TABLE, balls, seat, vx, vy, spin);
  const { first, met, rails, made } = counted(
    shot.path,
    against(balls[seat], vx, vy),
  );
  const good = made && (!state.opening || first === RED);
  const points = state.points.with(seat, state.points[seat] + Number(good));
  const next = {
    ...state,
    balls: shot.end,
    points,
    run: good ? state.run + 1 : 0,
    opening: false,
    turn: good ? seat : 1 - seat,
    last: {
      n: state.last.n + 1,
      kind: "shot",
      seat,
      k: seat,
      from: balls,
      vx,
      vy,
      spin,
      met,
      rails,
      made: good,
      ms: lasts(shot),
    },
  };
  if (points[seat] < TO) return next;
  return { ...givenTo(next, seat), last: next.last };
}

export const resign = (state, seat) =>
  state.turn === null ? undefined : givenTo(state, 1 - seat, "resign");
