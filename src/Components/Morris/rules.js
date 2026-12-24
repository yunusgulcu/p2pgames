import { givenTo } from "../Table/match";

// Nine men's morris (https://en.wikipedia.org/wiki/Nine_men%27s_morris):
// nine pieces each, put one by one on the 24 points of three squares one in
// the other, then moved along the lines; three in a row, a mill, takes a
// piece of the other's. Down to two, or with no move left, you've lost.
// - A piece in a mill is taken only when the other has none out of one. Two
//   mills closed at once take one piece.
// - Down to three, a player's pieces fly to any empty point: a setting
//   ("fly", the table's mode, or "walk"), as house rules split on it.
// - Our own choice: the same position a third time is a draw, and so are 50
//   moves in a row with nothing taken.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - cells: each point's seat, or null: eight round each square from its top
//   left corner, the outer square's first
// - hand: each seat's pieces still to put down
// - taking: the turn's player has closed a mill, and has a piece to take
// - seen: the positions since the last piece put down or taken
// - start: who began this game; draw: true once drawn
// - back: { seat, was }, the last play, its player's to take back till the
//   other's
// - last: { n, kind: "put" | "move" | "take", at, from, mill }

export const EACH = 9;
const QUIET = 50;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const ROUND = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];
// where each point is, from the middle, the outer square 3 away
export const POINTS = [3, 2, 1].flatMap((r) =>
  ROUND.map(([x, y]) => [x * r, y * r]),
);
const at = (ring, k) => ring * 8 + (k % 8);
// the lines three can stand in: four a square, and four across the three
export const MILLS = [
  ...range(3).flatMap((r) =>
    [0, 2, 4, 6].map((k) => [at(r, k), at(r, k + 1), at(r, k + 2)]),
  ),
  ...[1, 3, 5, 7].map((k) => range(3).map((r) => at(r, k))),
];
// the points a step away
export const NEXT = POINTS.map((_, i) =>
  MILLS.flatMap((m) => {
    const k = m.indexOf(i);
    return k < 0 ? [] : [m[k - 1], m[k + 1]].filter((p) => p !== undefined);
  }),
);

export function newGame(prev, ids, mode = "fly", rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const start = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.start
      : 1 - prev.start;
  return {
    mode,
    cells: Array(24).fill(null),
    hand: [EACH, EACH],
    taking: false,
    seen: [],
    players: ids,
    score: same ? prev.score : [0, 0],
    start,
    turn: start,
    back: null,
    winner: null,
    draw: false,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

const own = (cells, seat) => cells.flatMap((c, i) => (c === seat ? [i] : []));
export const left = ({ cells, hand }, seat) =>
  own(cells, seat).length + hand[seat];
export const millAt = (cells, i) =>
  cells[i] !== null &&
  MILLS.find((m) => m.includes(i) && m.every((p) => cells[p] === cells[i]));

// where the piece at `from` can go
export function movesFrom({ cells, mode }, seat, from) {
  const flies = mode !== "walk" && own(cells, seat).length === 3;
  return (flies ? range(24) : NEXT[from]).filter((p) => cells[p] === null);
}
// the other's pieces that may be taken
export function takable({ cells }, seat) {
  const theirs = own(cells, 1 - seat);
  const loose = theirs.filter((p) => !millAt(cells, p));
  return loose.length ? loose : theirs;
}

const stuck = (state, seat) =>
  !state.hand[seat] &&
  own(state.cells, seat).every((p) => !movesFrom(state, seat, p).length);

// the turn over: the other's, or the game, or a draw
function pass(state, seat) {
  const other = 1 - seat;
  const next = { ...state, taking: false, turn: other };
  if (left(next, other) < 3 || stuck(next, other))
    return {
      ...next,
      turn: null,
      back: null,
      winner: { seat },
      score: state.score.with(seat, state.score[seat] + 1),
    };
  const now = next.cells.join() + other;
  const seen = [...next.seen, now];
  const draw =
    seen.filter((s) => s === now).length > 2 || seen.length > QUIET * 2;
  return { ...next, seen, ...(draw && { turn: null, back: null, draw }) };
}

const was = ({ cells, hand, taking, seen }) => ({ cells, hand, taking, seen });

// one put down from the hand, or moved there from `from`
export function play(state, seat, to, from = null) {
  if (state.turn !== seat || state.taking || state.cells[to] !== null) return;
  const { hand } = state;
  const puts = hand[seat] > 0;
  if (puts !== (from === null)) return;
  if (!puts && state.cells[from] !== seat) return;
  if (!puts && !movesFrom(state, seat, from).includes(to)) return;
  const cells = (puts ? state.cells : state.cells.with(from, null)).with(
    to,
    seat,
  );
  const mill = millAt(cells, to) || null;
  const next = {
    ...state,
    cells,
    hand: puts ? hand.with(seat, hand[seat] - 1) : hand,
    seen: puts ? [] : state.seen,
    back: { seat, was: was(state) },
    last: {
      n: state.last.n + 1,
      kind: puts ? "put" : "move",
      at: to,
      from,
      mill,
    },
  };
  return mill ? { ...next, taking: true } : pass(next, seat);
}

export function take(state, seat, at) {
  if (state.turn !== seat || !state.taking) return;
  if (!takable(state, seat).includes(at)) return;
  return pass(
    {
      ...state,
      cells: state.cells.with(at, null),
      seen: [],
      back: { seat, was: was(state) },
      last: { n: state.last.n + 1, kind: "take", at },
    },
    seat,
  );
}

// why a tap there does nothing
export function whyNot(state, seat, at) {
  if (state.taking) {
    if (state.cells[at] !== 1 - seat) return "Take one of the other's pieces";
    return takable(state, seat).includes(at)
      ? null
      : "That one's in a mill: take another";
  }
  if (state.hand[seat])
    return state.cells[at] === null ? null : "That point is taken";
}

export function undo(state, seat) {
  if (state.back?.seat !== seat) return;
  return {
    ...state,
    ...state.back.was,
    turn: seat,
    back: null,
    last: { n: state.last.n + 1, kind: "undo" },
  };
}

export function resign(state, seat) {
  if (state.turn === null) return;
  return givenTo(state, 1 - seat, "resign");
}
