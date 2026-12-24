import { shuffle } from "lodash-es";
import { newPuzzle } from "../Table/does";

// Sudoku (https://en.wikipedia.org/wiki/Sudoku), solved by everyone at the
// table at once (Table/does.js): the digits 1 to 9, each once in every
// row, column and box of nine, only one way to fill it in. How many are
// given is our own choice, by the table's mode (GIVEN); a digit that's twice
// in a row, column or box is shown red, a wrong one that isn't stays the
// players' to find.
//
// The state beside does.js's: `given`, the 81 squares, 0 for an empty
// one; `solved`, all of them filled in. A move: { at: the square, v: the
// digit, 0 to rub it out } or { at, note: a digit pencilled in, or out }.

export const GIVEN = { easy: 40, medium: 32, hard: 26 };
export const LEVELS = Object.keys(GIVEN);
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const ALL = Array.from({ length: 81 }, (_, i) => i);
export const rowOf = (i) => Math.floor(i / 9);
export const colOf = (i) => i % 9;
export const boxOf = (i) =>
  Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
// the 20 squares that can't have the same digit as each
export const PEERS = ALL.map((a) =>
  ALL.filter(
    (b) =>
      a !== b &&
      (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b)),
  ),
);

const can = (grid, i) =>
  DIGITS.filter((d) => !PEERS[i].some((p) => grid[p] === d));

// how many ways there are to fill `grid` in, no more than `most` counted;
// the last found left in it if `keep`
function fill(grid, most, keep) {
  let at = -1;
  let best = null;
  for (const i of ALL) {
    if (grid[i]) continue;
    const digits = can(grid, i);
    if (best && digits.length >= best.length) continue;
    [at, best] = [i, digits];
    if (digits.length < 2) break;
  }
  if (!best) return 1;
  let found = 0;
  for (const d of keep ? shuffle(best) : best) {
    grid[at] = d;
    found += fill(grid, most - found, keep);
    if (found >= most) {
      if (!keep) grid[at] = 0;
      return found;
    }
  }
  grid[at] = 0;
  return found;
}
export const ways = (grid, most = 2) => fill([...grid], most, false);

// a full one, digits taken out of it while there's one way back
export function make(givens) {
  const solved = Array(81).fill(0);
  fill(solved, 1, true);
  const given = [...solved];
  let left = 81;
  for (const i of shuffle(ALL)) {
    if (left <= givens) break;
    given[i] = 0;
    if (ways(given) > 1) given[i] = solved[i];
    else left--;
  }
  return { given, solved };
}

export const newGame = (prev, players, mode = "easy") =>
  newPuzzle(prev, players, mode, make(GIVEN[mode] ?? GIVEN.easy));

// The squares as the moves left them, [{ v, by: who wrote it, null for one
// given, notes }], which have their digit twice (`twice`), whether it's
// `done`, and how many right ones each seat wrote (`did`)
export function boardOf({ given, solved, players }, moves) {
  const squares = given.map((v) => ({ v, by: null, notes: [] }));
  for (const { at, v, note, seat } of moves) {
    if (given[at]) continue;
    const { notes } = squares[at];
    if (note)
      squares[at] = {
        v: 0,
        by: null,
        notes: notes.includes(note)
          ? notes.filter((d) => d !== note)
          : [...notes, note].sort(),
      };
    else squares[at] = { v, by: v ? seat : null, notes: [] };
  }
  const twice = new Set(
    ALL.filter(
      (i) =>
        squares[i].v && PEERS[i].some((p) => squares[p].v === squares[i].v),
    ),
  );
  const did = players.map(
    (_, s) =>
      ALL.filter((i) => squares[i].by === s && squares[i].v === solved[i])
        .length,
  );
  return {
    squares,
    twice,
    did,
    done: squares.every(({ v }, i) => v === solved[i]),
  };
}
