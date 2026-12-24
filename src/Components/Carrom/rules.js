import { free, lasts, play } from "../Table/discs";
import { givenTo } from "../Table/match";

// Carrom (https://en.wikipedia.org/wiki/Carrom, and the laws of the
// International Carrom Federation it links to), for two: from your own line
// the striker sends your nine pieces into the pockets; all of them in wins
// the board, a point for each of the other's still out, and 3 for the queen
// if she's yours. First to 25, or ahead after eight boards, wins the game.
// - Whoever pots one of their own strikes again; white breaks, and the
//   colours change hands each board.
// - The queen can be potted once one of your own is in, and is yours only
//   covered: one of your own potted in the same strike or the next. If not,
//   she's back in the middle. She's worth nothing from 22 points on.
// - The striker potted is a foul: what you potted with it comes back out,
//   and one more of yours, and the turn's over.
// Our own choices, the laws being longer: the last of anyone's pieces
// doesn't go before the queen's covered, it comes back out; one of the
// other's potted stays in; and level after eight boards, one more's played.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - discs: the striker, white's nine, black's nine, the queen (QUEEN),
//   { x, y, r, m } or null for one potted; the striker lies on the line of
//   whoever's turn it is
// - white: the seat with the white ones; queen: { by, covered } or null
// - board: which; phase: "play", "over" between two boards
// - last: { n, kind: "new" | "shot" | "place", from, vx, vy, foul, potted }

const S = 0.74;
const HOLE = 0.0223;
export const TABLE = {
  wide: S,
  high: S,
  slow: 0.9,
  bounce: 0.72,
  knock: 0.85,
  pockets: [HOLE, S - HOLE].flatMap((x) =>
    [HOLE, S - HOLE].map((y) => ({ x, y, r: HOLE })),
  ),
};
export const STRIKER = { r: 0.0206, m: 15 };
export const PIECE = { r: 0.0159, m: 5.5 };
export const FAST = 3.6;
export const QUEEN = 19;
export const TO = 25;
export const BOARDS = 8;
// each seat's line, and how far along it the striker goes
export const LINE = [S - 0.1175, 0.1175];
export const ENDS = [0.151, S - 0.151];
const MID = S / 2;

const piece = (x, y) => ({ x, y, ...PIECE });
export const colorOf = (n) =>
  n === QUEEN ? "queen" : n > 9 ? "black" : n > 0 ? "white" : null;
export const colorFor = ({ white }, seat) =>
  seat === white ? "white" : "black";
export const leftOf = (state, seat) =>
  state.discs.filter((d, n) => d && colorOf(n) === colorFor(state, seat))
    .length;

// the queen, six round her, twelve round those, the colours in turn
function laid() {
  const discs = Array(20).fill(null);
  discs[QUEEN] = piece(MID, MID);
  // a hair apart
  const r = PIECE.r * 2.01;
  const ring = (count, far, from) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 2 * Math.PI - Math.PI / 2;
      const d = far(i);
      discs[from[i % 2]++] = piece(
        MID + Math.cos(a) * d,
        MID + Math.sin(a) * d,
      );
    }
  };
  const from = [1, 10];
  ring(6, () => r, from);
  ring(12, (i) => r * (i % 2 ? Math.sqrt(3) : 2), from);
  return discs;
}

// the striker on `seat`'s line, as near as it can lie to x
function lined(discs, seat, x = MID) {
  const y = LINE[seat];
  for (let i = 0; i < 90; i++)
    for (const at of [x + i * 0.005, x - i * 0.005])
      if (
        at >= ENDS[0] &&
        at <= ENDS[1] &&
        free(TABLE, discs, at, y, STRIKER.r, 0)
      )
        return discs.with(0, { x: at, y, ...STRIKER });
  return discs.with(0, { x, y, ...STRIKER });
}

const board = (white) => ({
  discs: lined(laid(), white),
  white,
  turn: white,
  queen: null,
  phase: "play",
});

export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const starter = same ? 1 - prev.starter : (rolled?.starter ?? 0);
  return {
    players: ids,
    score: [0, 0],
    starter,
    winner: null,
    board: 1,
    ...board(starter),
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// the next board, the colours the other way round
export const next = (state) => ({
  ...state,
  ...board(1 - state.white),
  board: state.board + 1,
  last: { n: state.last.n + 1, kind: "new" },
});

export function place(state, seat, x) {
  if (state.turn !== seat || state.phase === "over") return;
  if (x < ENDS[0] || x > ENDS[1]) return;
  if (!free(TABLE, state.discs, x, LINE[seat], STRIKER.r, 0)) return;
  return {
    ...state,
    discs: state.discs.with(0, { x, y: LINE[seat], ...STRIKER }),
    last: { n: state.last.n + 1, kind: "place", seat },
  };
}

// piece n back out, by the middle
function out(discs, n) {
  for (let i = 0; i < 400; i++) {
    const [a, d] = [i * 2.4, Math.sqrt(i) * 0.008];
    const [x, y] = [MID + Math.cos(a) * d, MID + Math.sin(a) * d];
    if (free(TABLE, discs, x, y, PIECE.r, n)) return discs.with(n, piece(x, y));
  }
  return discs;
}

// The striker sent off at (vx, vy), and what came of it
export function shoot(state, seat, vx, vy) {
  if (state.turn !== seat || state.phase === "over") return;
  const v = Math.sqrt(vx * vx + vy * vy);
  if (!(v > 0)) return;
  if (v > FAST) [vx, vy] = [(vx / v) * FAST, (vy / v) * FAST];
  const shot = play(TABLE, state.discs, 0, vx, vy);
  const potted = shot.potted.map(([n]) => n);
  const foul = potted.includes(0);
  const mine = colorFor(state, seat);
  const own = potted.filter((n) => colorOf(n) === mine);
  let discs = shot.end.with(0, null);
  let { queen } = state;
  let again = false;
  const back = (n) => {
    discs = out(discs, n);
  };
  const inOf = (seat) =>
    [...discs.keys()].filter(
      (n) => n && !discs[n] && colorOf(n) === colorFor(state, seat),
    );
  if (foul) {
    own.forEach(back);
    const more = inOf(seat).at(-1);
    if (more) back(more);
    if (!queen?.covered && !discs[QUEEN]) {
      queen = null;
      back(QUEEN);
    }
  } else {
    again = own.length > 0;
    if (queen && !queen.covered) {
      // the strike that was to cover her
      queen = own.length ? { by: seat, covered: true } : null;
      if (!queen) back(QUEEN);
    } else if (potted.includes(QUEEN)) {
      if (own.length) queen = { by: seat, covered: true };
      else if (inOf(seat).length) {
        queen = { by: seat, covered: false };
        again = true;
      } else back(QUEEN);
    }
  }
  // no one's last goes in before the queen's covered
  if (!queen?.covered)
    for (const s of [0, 1])
      if (inOf(s).length === 9) {
        back(inOf(s).at(-1));
        if (s === seat) {
          again = false;
          if (queen) back(QUEEN);
          queen = null;
        }
      }
  const last = {
    n: state.last.n + 1,
    kind: "shot",
    seat,
    from: state.discs,
    vx,
    vy,
    foul,
    potted,
    ms: lasts(shot),
  };
  const won = [seat, 1 - seat].find((s) => inOf(s).length === 9);
  const now = { ...state, discs, queen, last };
  if (won === undefined) {
    const turn = again ? seat : 1 - seat;
    return { ...now, turn, discs: lined(discs, turn) };
  }
  const had = state.score[won];
  const points =
    leftOf(now, 1 - won) + (queen.by === won && had < TO - 3 ? 3 : 0);
  const score = state.score.with(won, had + points);
  const [a, b] = score;
  const done = Math.max(a, b) >= TO || (state.board >= BOARDS && a !== b);
  return {
    ...now,
    score,
    took: { seat: won, points },
    ...(done
      ? { turn: null, winner: { seat: a > b ? 0 : 1 } }
      : { phase: "over" }),
  };
}

export const resign = (state, seat) =>
  state.turn === null
    ? undefined
    : { ...givenTo(state, 1 - seat, "resign"), score: state.score };
