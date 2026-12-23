import { givenTo } from "../Table/match";

// Dots and boxes (https://en.wikipedia.org/wiki/Dots_and_boxes), five
// boxes by five (our size: a finger's on a phone, and no draws): a line
// drawn between two dots in turn; whoever draws a box's fourth closes it,
// theirs, and draws again. The most boxes win. The two take turns to start
// a game, as at every table here.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - lines: who drew each, or null: the ones across, row by row, then the
//   ones down
// - boxes: who closed each, row by row, or null
// - start: who began this game
// - back: { seat, was }, the last line and what was before it, its
//   drawer's to take back till the other draws
// - last: { n, kind: "line", at, took: [boxes] }, what happened last

export const N = 5;
const ACROSS = N * (N + 1);
export const LINES = 2 * ACROSS;

// the line `i`: its first dot's column and row, and whether it goes down
export function placeOf(i) {
  if (i < ACROSS) return { x: i % N, y: Math.floor(i / N), down: false };
  const k = i - ACROSS;
  return { x: k % (N + 1), y: Math.floor(k / (N + 1)), down: true };
}

// a box's four lines, and a line's one or two boxes
export const sidesOf = (box) => {
  const [x, y] = [box % N, Math.floor(box / N)];
  const left = ACROSS + y * (N + 1) + x;
  return [box, box + N, left, left + 1];
};
const BOXES = Array.from({ length: N * N }, (_, box) => box);
const boxesOf = Array.from({ length: LINES }, (_, i) =>
  BOXES.filter((box) => sidesOf(box).includes(i)),
);
export const boxesBy = (line) => boxesOf[line];

export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  // dealt again before anyone drew: the same one starts
  const start = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.start
      : 1 - prev.start;
  const n = (prev?.last?.n ?? 0) + 1;
  return {
    lines: Array(LINES).fill(null),
    boxes: Array(N * N).fill(null),
    players: ids,
    score: same ? prev.score : [0, 0],
    start,
    turn: start,
    back: null,
    winner: null,
    last: { n, kind: "new" },
    sheet: n,
  };
}

// the boxes a line there would close
export const closes = (lines, at) =>
  boxesOf[at].filter((box) =>
    sidesOf(box).every((i) => i === at || lines[i] !== null),
  );

export const boxesWon = ({ boxes }, seat) =>
  boxes.filter((b) => b === seat).length;

export function draw(state, seat, at) {
  if (state.turn !== seat || state.lines[at] !== null) return;
  const took = closes(state.lines, at);
  const lines = state.lines.with(at, seat);
  const boxes = state.boxes.map((b, i) => (took.includes(i) ? seat : b));
  const over = lines.every((l) => l !== null);
  const won = !over ? null : boxesWon({ boxes }, 0) > (N * N) / 2 ? 0 : 1;
  return {
    ...state,
    lines,
    boxes,
    turn: over ? null : took.length ? seat : 1 - seat,
    winner: over ? { seat: won } : null,
    score: over ? state.score.with(won, state.score[won] + 1) : state.score,
    back: over
      ? null
      : { seat, was: { lines: state.lines, boxes: state.boxes } },
    last: { n: state.last.n + 1, kind: "line", at, took },
  };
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

// the seat that can't win any more, more than half the boxes the other's,
// or null; and the game called by them
export function beaten(state) {
  if (state.turn === null) return null;
  return [0, 1].find((s) => boxesWon(state, 1 - s) > (N * N) / 2) ?? null;
}
export function concede(state, seat) {
  if (beaten(state) !== seat) return;
  return givenTo(state, 1 - seat, "concede");
}
