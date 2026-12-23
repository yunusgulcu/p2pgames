import { givenTo } from "../Table/match";

// SOS (https://en.wikipedia.org/wiki/SOS_(game)), on six squares by six
// (our size: a finger's on a phone): an S or an O written on any empty
// square in turn, either by either player; whoever makes S-O-S in a line,
// across, down or diagonally, has each one it makes, and writes again. A
// full sheet ends it: the most win, as many each a draw. The two take turns
// to start a game, as at every table here.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - cells: the squares row by row, "S", "O" or null; by: who wrote each
// - made: each S-O-S, { seat, line: its three squares }
// - start: who began this game; draw: true once drawn
// - back: { seat, was }, the last letter and what was before it, its
//   writer's to take back till the other writes
// - last: { n, kind: "write", at, made: how many }, what happened last

export const N = 6;
const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  // dealt again before anyone wrote: the same one starts
  const start = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.start
      : 1 - prev.start;
  const n = (prev?.last?.n ?? 0) + 1;
  return {
    cells: Array(N * N).fill(null),
    by: Array(N * N).fill(null),
    made: [],
    players: ids,
    score: same ? prev.score : [0, 0],
    start,
    turn: start,
    back: null,
    winner: null,
    draw: false,
    last: { n, kind: "new" },
    sheet: n,
  };
}

const square = (x, y) =>
  x >= 0 && y >= 0 && x < N && y < N ? y * N + x : undefined;

// the lines of S-O-S `letter` makes on the empty square `at`
export function makes(cells, at, letter) {
  const [x, y] = [at % N, Math.floor(at / N)];
  const on = (k, [dx, dy]) => square(x + k * dx, y + k * dy);
  if (letter === "O")
    return DIRS.map((d) => [on(-1, d), at, on(1, d)]).filter(
      ([a, , b]) => cells[a] === "S" && cells[b] === "S",
    );
  return DIRS.flatMap(([dx, dy]) => [
    [dx, dy],
    [-dx, -dy],
  ])
    .map((d) => [at, on(1, d), on(2, d)])
    .filter(([, o, s]) => cells[o] === "O" && cells[s] === "S");
}

export const madeBy = ({ made }, seat) =>
  made.filter((m) => m.seat === seat).length;

export function write(state, seat, at, letter) {
  if (state.turn !== seat || state.cells[at] !== null) return;
  if (letter !== "S" && letter !== "O") return;
  const lines = makes(state.cells, at, letter);
  const cells = state.cells.with(at, letter);
  const made = [...state.made, ...lines.map((line) => ({ seat, line }))];
  const over = cells.every((c) => c !== null);
  const [a, b] = [0, 1].map((s) => madeBy({ made }, s));
  const won = !over || a === b ? null : a > b ? 0 : 1;
  const was = { cells: state.cells, by: state.by, made: state.made };
  return {
    ...state,
    cells,
    by: state.by.with(at, seat),
    made,
    turn: over ? null : lines.length ? seat : 1 - seat,
    winner: won === null ? null : { seat: won },
    draw: over && won === null,
    score:
      won === null ? state.score : state.score.with(won, state.score[won] + 1),
    back: over ? null : { seat, was },
    last: { n: state.last.n + 1, kind: "write", at, made: lines.length },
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

// given up, the other's the game
export function resign(state, seat) {
  if (state.turn === null) return;
  return givenTo(state, 1 - seat, "resign");
}
