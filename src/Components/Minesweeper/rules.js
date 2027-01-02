import { shuffle } from "lodash-es";
import { newPuzzle } from "../Table/does";

// Minesweeper (https://en.wikipedia.org/wiki/Minesweeper_(video_game)),
// played by everyone at the table on one board at once (Table/does.js):
// a square opened says how many of the eight round it have a mine, one with
// none opens those round it too; every square without a mine opened, it's
// won, a mine opened, lost for all. Our own choices: a first patch is open
// from the start, so nobody's first tap is a mine, and the boards are the
// usual three (SIZES, the table's mode).
//
// The state beside does.js's: `mines`, the squares with one; `from`, the
// square opened at the start. A move: { at, flag: true, up } a flag put up or
// taken down, { at } opened, or on a number with all its flags up, the rest
// round it opened.

export const SIZES = {
  small: { wide: 9, high: 9, mines: 10 },
  medium: { wide: 16, high: 16, mines: 40 },
  big: { wide: 30, high: 16, mines: 99 },
};
export const sizeOf = (mode) => SIZES[mode] ?? SIZES.small;

export function near({ wide, high }, at) {
  const [x, y] = [at % wide, Math.floor(at / wide)];
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const [a, b] = [x + dx, y + dy];
      if ((dx || dy) && a >= 0 && b >= 0 && a < wide && b < high)
        out.push(b * wide + a);
    }
  return out;
}

export function newGame(prev, players, mode = "small") {
  const size = sizeOf(mode);
  const all = Array.from({ length: size.wide * size.high }, (_, i) => i);
  const [from] = shuffle(all);
  const clear = new Set([from, ...near(size, from)]);
  const mines = shuffle(all.filter((i) => !clear.has(i))).slice(0, size.mines);
  return newPuzzle(prev, players, mode, { mines, from });
}

// The board as the moves left it: `open`, who opened each square (-1 at the
// start), `count(at)` the mines round it, `flags` who put each up, the mine
// that was hit (`hit`, by seat `by`), whether it's `done`, and how many
// squares each seat opened (`did`)
export function boardOf({ mode, mines, from, players }, moves) {
  const size = sizeOf(mode);
  const mined = new Set(mines);
  const open = new Map();
  const flags = new Map();
  const did = players.map(() => 0);
  const count = (at) => near(size, at).filter((i) => mined.has(i)).length;
  let hit = null;
  const reveal = (first, seat) => {
    const to = [first];
    while (to.length) {
      const at = to.pop();
      if (open.has(at) || flags.has(at)) continue;
      if (mined.has(at)) {
        hit ??= { at, by: seat };
        return;
      }
      open.set(at, seat);
      if (seat >= 0) did[seat]++;
      if (!count(at)) to.push(...near(size, at));
    }
  };
  reveal(from, -1);
  for (const { at, flag, up = !flags.has(at), seat } of moves) {
    if (hit) break;
    if (flag) {
      // `up`: put up or taken down, so that two at once do the same thing
      if (!up) flags.delete(at);
      else if (!open.has(at) && !flags.has(at)) flags.set(at, seat);
    } else if (!open.has(at)) reveal(at, seat);
    else {
      const round = near(size, at);
      if (round.filter((i) => flags.has(i)).length === count(at))
        for (const i of round) if (!hit) reveal(i, seat);
    }
  }
  const done = !hit && open.size === size.wide * size.high - mines.length;
  return { size, open, flags, count, hit, did, done };
}
