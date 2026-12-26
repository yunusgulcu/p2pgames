import { sample, shuffle } from "lodash-es";
import { COMMON } from "../commonWords";
import { lettersOf } from "../Hangman/rules";
import { seeded } from "../Tombala/rules";
import { newPuzzle } from "../Table/does";

// Word search (https://en.wikipedia.org/wiki/Word_search): words hidden in a
// square of letters, in a line any way, found by everyone at the table at
// once (Table/does.js); whoever marks one first has found it. Our own
// choices: ten words of the ones everyone knows (commonWords.js), in the
// table's mode's language, on eleven by eleven.
//
// The state beside does.js's: `grid`, the letters row by row; `words`,
// those hidden. A move: { from, to }, the squares at a line's two ends.

export const SIDE = 11;
export const WORDS = 10;
const ALL = Array.from({ length: SIDE * SIDE }, (_, i) => i);
const TO = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y]));
const WAYS = TO.filter(([x, y]) => x || y);

// the squares from one to another, in a line, or none
export function line(from, to) {
  const [x, y] = [from % SIDE, Math.floor(from / SIDE)];
  const [dx, dy] = [(to % SIDE) - x, Math.floor(to / SIDE) - y];
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  if (!n || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return [];
  return Array.from(
    { length: n + 1 },
    (_, i) => (y + (dy / n) * i) * SIDE + x + (dx / n) * i,
  );
}

// a word into the grid, where it fits, over the same letters; null: nowhere
function put(grid, word) {
  const letters = [...word];
  const n = letters.length - 1;
  const fits = Array.from({ length: SIDE * SIDE }, (_, i) => i).flatMap(
    (from) =>
      WAYS.flatMap(([dx, dy]) => {
        const x = (from % SIDE) + dx * n;
        const y = Math.floor(from / SIDE) + dy * n;
        if (x < 0 || y < 0 || x >= SIDE || y >= SIDE) return [];
        const at = line(from, y * SIDE + x);
        return at.every((i, k) => !grid[i] || grid[i] === letters[k])
          ? [at]
          : [];
      }),
  );
  if (!fits.length) return null;
  const at = sample(fits);
  return grid.map((l, i) => (at.includes(i) ? letters[at.indexOf(i)] : l));
}

// what the letters between the words never spell, read any way
const RUDE =
  "fuck shit cunt bitch nigg whore slut dick cock rape fag sik amk piç göt yarrak orospu kahpe ibne".split(
    " ",
  );
// whether a grid has one of them, but inside a word hidden in it
export function rude(grid, words = []) {
  const last = SIDE - 1;
  // every line from one edge to another, each way
  const edges = grid
    .map((_, i) => i)
    .filter((i) => {
      const [x, y] = [i % SIDE, Math.floor(i / SIDE)];
      return !x || !y || x === last || y === last;
    });
  const read = edges.flatMap((from) =>
    edges.map((to) =>
      line(from, to)
        .map((i) => grid[i])
        .join(""),
    ),
  );
  return RUDE.filter((r) => !words.some((w) => w.includes(r))).some((r) =>
    read.some((l) => l.includes(r)),
  );
}

// the words laid, the rest of the grid still empty
function lay(mode) {
  let grid = Array(SIDE * SIDE).fill("");
  const words = [];
  for (const word of shuffle(COMMON[mode] ?? COMMON.tr)) {
    if (words.length === WORDS) break;
    // none inside another: marking one would be the other too
    if (
      [...word].length > 9 ||
      words.some((w) => w.includes(word) || word.includes(w))
    )
      continue;
    const next = put(grid, word);
    if (!next) continue;
    grid = next;
    words.push(word);
  }
  return { grid, words };
}

export function newGame(prev, players, mode = "tr") {
  const own = lettersOf(mode);
  let laid = lay(mode);
  // two words crossing can spell one between them, whatever fills the rest
  while (
    rude(
      laid.grid.map((l) => l || " "),
      laid.words,
    )
  )
    laid = lay(mode);
  const { grid, words } = laid;
  const fill = () => grid.map((l) => l || sample(own));
  let full = fill();
  while (rude(full, words)) full = fill();
  return newPuzzle(prev, players, mode, { grid: full, words });
}

// The puzzle as a public room reads it (publicRooms.js), whoever's page
// wrote it: the words of ours that are in its grid, and the letters between
// them made again from the game's id, the same on every page
export function hidden(game) {
  const lines = ALL.flatMap((from) =>
    ALL.map((to) => line(from, to)).filter((at) => at.length > 1),
  );
  const ours = new Set(COMMON[game.mode] ?? COMMON.tr);
  const grid = Array(SIDE * SIDE).fill("");
  const words = [...new Set(game.words)].slice(0, WORDS).filter((w) => {
    const at =
      ours.has(w) &&
      lines.find((l) => l.map((i) => game.grid?.[i]).join("") === w);
    if (at) at.forEach((i) => (grid[i] = game.grid[i]));
    return at;
  });
  const own = lettersOf(game.mode);
  const random = seeded(String(game.id));
  const fill = () =>
    grid.map((l) => l || own[Math.floor(random() * own.length)]);
  let full = fill();
  // (two words crossing can spell one whatever fills the rest)
  for (let i = 0; i < 20 && rude(full, words); i++) full = fill();
  return { ...game, grid: full, words };
}

// The word marked by a move, either way, or undefined
export function wordAt({ grid, words }, { from, to }) {
  const read = line(from, to).map((i) => grid[i]);
  const text = read.join("");
  const back = read.toReversed().join("");
  return words.find((w) => w === text || w === back);
}

// `found`: Map of each word found, { from, to, seat }; `did`: how many each
export function boardOf(game, moves) {
  const found = new Map();
  const did = game.players.map(() => 0);
  for (const move of moves) {
    const word = wordAt(game, move);
    if (!word || found.has(word)) continue;
    found.set(word, move);
    did[move.seat]++;
  }
  return { found, did, done: found.size === game.words.length };
}
