import { shuffle } from "lodash-es";
import { lastOf, seatIn, seatOut } from "../Table/midgame";
import { JOKER, allTiles, lettersOf, shown } from "./letters";

// Word tiles, a crossword game: letter tiles laid in turn on a board, each
// word crossing or touching those there, scored by letter and square, by the
// rules such games are played by: seven tiles a hand, filled up from the bag
// after each word; the first word over the middle; a turn
// is one word laid in one line, joined to the board, every word it makes
// scored, a bonus square counting only for the tile laid on it, and 50 for
// all seven; or tiles swapped while the bag has seven, or a pass. It ends
// when a player's out of tiles with the bag empty, each of the others
// losing what they hold and that player gaining it, or after two turns each
// in a row with no word.
// The table's own choices:
// - the board, thirteen squares a side for two or three, so a phone's are
//   bigger, and fifteen for four to six, with more tiles; its bonus squares,
//   and what the tiles are worth (letters.js)
// - a word is checked as it's laid, in the lists words.js has: one that
//   isn't in them is refused, at no cost, where the reference has the others
//   challenge it
// - the highest score wins, a tie shared; a die each says who starts
//   (hooks/useRoll.js) where the reference draws a tile
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - board: its squares row by row, each null, a letter, or a letter and "?",
//   a joker standing for it
// - bag: the tiles left, the next drawn last; hands: each seat's tiles, null
//   for a seat empty at the deal
// - score: each seat's points in this game
// - moves: { seat, points, words } for each turn, in order, `words` empty
//   for a pass and null for a swap; ends: what each gained or lost at the
//   end
// - still: how many turns in a row had no word
// - winners: the seats that won, `winner` { seat } when it's one alone
// - last: { n, kind, cells, put }, what happened last: a word on `cells`,
//   the tiles laid for it on `put`, a swap, a pass, a seat closed
//   or joined
// - level: the points each who joined in the middle came in with

const SMALL = 13;
const BIG = 15;
const BIG_FROM = 4;
const RACK = 7;
const ALL_SEVEN = 50;
export const sizeOf = (board) => Math.sqrt(board.length);
export const middleOf = (board) => (board.length - 1) / 2;

// a quarter of each board, its last row and column the middle ones: a letter
// counted twice or three times (2L, 3L), or the word (2W, 3W)
const quarter = (rows) => rows.map((row) => row.trim().split(/\s+/));
const SMALL_QUARTER = quarter([
  ".  .  3W .  .  2L . ",
  ".  2W .  .  3L .  . ",
  "3W .  .  2L .  .  2W",
  ".  .  2L .  .  3L . ",
  ".  3L .  .  2W .  . ",
  "2L .  .  3L .  .  2L",
  ".  .  2W .  .  2L 2W",
]);
const BIG_QUARTER = quarter([
  ".  .  3W .  .  2L .  . ",
  ".  2W .  .  3L .  .  2L",
  "3W .  .  2L .  .  2W . ",
  ".  .  2L .  .  3L .  . ",
  ".  3L .  .  2W .  .  2L",
  "2L .  .  3L .  .  2L . ",
  ".  .  2W .  .  2L .  . ",
  ".  2L .  .  2L .  .  2W",
]);
const whole = (quarter, size) =>
  Array.from({ length: size * size }, (_, i) => {
    const near = (k) => Math.min(k, size - 1 - k);
    const b = quarter[near(Math.floor(i / size))][near(i % size)];
    return b === "." ? null : b;
  });
const BONUS = {
  [SMALL]: whole(SMALL_QUARTER, SMALL),
  [BIG]: whole(BIG_QUARTER, BIG),
};
export const bonusOf = (board) => BONUS[sizeOf(board)];
export const EMPTY = Array(SMALL * SMALL).fill(null);

export const worth = (tile, mode) => lettersOf(mode)[tile]?.worth ?? 0;

// `ids`: who's in each seat, null for nobody: they're not dealt in
export function newGame(prev, ids, mode, rolled) {
  const big = ids.filter(Boolean).length >= BIG_FROM;
  const bag = shuffle(allTiles(mode, big));
  const hands = ids.map((id) => (id ? bag.splice(-RACK) : null));
  return {
    mode,
    players: ids,
    board: big ? Array(BIG * BIG).fill(null) : EMPTY,
    bag,
    hands,
    score: ids.map(() => 0),
    moves: [],
    still: 0,
    turn: rolled?.starter ?? hands.findIndex(Boolean),
    winner: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// the squares in a row, `step` apart, with tiles on them through `at`
function run(board, at, step) {
  const size = sizeOf(board);
  const next = (i, by) => {
    const to = i + by;
    const off =
      to < 0 ||
      to >= board.length ||
      (step === 1 && Math.floor(to / size) !== Math.floor(i / size));
    return off || board[to] === null ? null : to;
  };
  let from = at;
  for (let i = at; i !== null; i = next(i, -step)) from = i;
  const out = [];
  for (let i = from; i !== null; i = next(i, step)) out.push(i);
  return out;
}

// What tiles put down make, `placed` ({ at, l, joker }, `l` the letter it
// stands for): the words, each one's squares in `lines`, the one along the
// tiles first, and the points; or why they can't lie there.
export function laid({ board, mode }, placed) {
  const size = sizeOf(board);
  const bonuses = bonusOf(board);
  const all = [...board];
  for (const p of placed) all[p.at] = p.joker ? p.l + JOKER : p.l;
  const same = (of) => placed.every((p) => of(p.at) === of(placed[0].at));
  const across = same((i) => Math.floor(i / size));
  if (!across && !same((i) => i % size))
    return { why: "Lay your tiles in one line" };
  const [step, other] = across ? [1, size] : [size, 1];
  const main = run(all, placed[0].at, step);
  if (!placed.every((p) => main.includes(p.at)))
    return { why: "Leave no gap between your tiles" };
  const lines = [main, ...placed.map((p) => run(all, p.at, other))].filter(
    (line) => line.length > 1,
  );
  if (all[middleOf(board)] === null)
    return { why: "The first word goes over the middle" };
  const first = board.every((s) => s === null);
  if (!first && !lines.flat().some((i) => board[i] !== null))
    return { why: "Join it to a word on the board" };
  if (!lines.length) return { why: "A word has two letters or more" };
  const points = (line) => {
    let times = 1;
    let sum = 0;
    for (const i of line) {
      const bonus = board[i] === null ? bonuses[i] : null;
      const by = Number(bonus?.[0] ?? 1);
      const word = bonus?.[1] === "W";
      if (word) times *= by;
      sum += worth(all[i], mode) * (word ? 1 : by);
    }
    return sum * times;
  };
  return {
    words: lines.map((line) => line.map((i) => all[i][0]).join("")),
    lines,
    points:
      lines.reduce((sum, line) => sum + points(line), 0) +
      (placed.length === RACK ? ALL_SEVEN : 0),
  };
}

// A game as a public table's pages take it (publicRooms.js), whatever
// another's sent: a tile in a row the word list hasn't (`has`), or that's no
// tile, is a joker's blank face, and so is a word a move says it made. No
// row of letters there is anyone's own words.
export function checked(state, has) {
  const { board, mode } = state;
  const size = sizeOf(board);
  const tile = (s) =>
    typeof s === "string" &&
    !!lettersOf(mode)[s[0]] &&
    (s.length === 1 || s === s[0] + JOKER);
  const off = new Set(
    board.flatMap((s, i) => (s === null || tile(s) ? [] : i)),
  );
  const all = board.map((s, i) => (off.has(i) ? JOKER : s));
  for (const step of [1, size])
    for (const i of all.keys()) {
      if (all[i] === null) continue;
      const line = run(all, i, step);
      // each row once, from its first square
      if (line[0] !== i || line.length < 2) continue;
      if (!has(line.map((at) => all[at][0]).join("")))
        line.forEach((at) => off.add(at));
    }
  const word = (w) => (typeof w === "string" && has(w) ? w : JOKER);
  return {
    ...state,
    board: board.map((s, i) => (off.has(i) ? JOKER : s)),
    moves: state.moves.map((m) =>
      Array.isArray(m.words) ? { ...m, words: m.words.map(word) } : m,
    ),
  };
}

// `hand` without `tiles`, or null when it hasn't them
function without(hand, tiles) {
  const left = [...hand];
  for (const tile of tiles) {
    const i = left.indexOf(tile);
    if (i < 0) return null;
    left.splice(i, 1);
  }
  return left;
}

const tilesOf = (placed) => placed.map((p) => (p.joker ? JOKER : p.l));

// why tiles can't be laid, said to the one whose turn it is; `has`: whether
// a word counts (words.js)
export function whyNot(state, placed, has) {
  const { why, words } = laid(state, placed);
  if (why) return why;
  const wrong = words.find((w) => !has(w));
  if (wrong) return `${shown(wrong, state.mode)} isn't in the word list`;
}

// the turn passed on, or the game over, once `seat` has moved
function onward(state, seat) {
  const { hands, bag, score, still } = state;
  const inIt = hands.flatMap((h, s) => (h ? [s] : []));
  const out = !hands[seat].length && !bag.length;
  if (!out && still < inIt.length * 2) {
    const turn = inIt.find((s) => s > seat) ?? inIt[0];
    return { ...state, turn };
  }
  const held = hands.map((h) =>
    (h ?? []).reduce((sum, tile) => sum + worth(tile, state.mode), 0),
  );
  const all = held.reduce((a, b) => a + b, 0);
  const ends = held.map((v, s) => (out && s === seat ? all : 0 - v));
  const totals = score.map((v, s) => v + ends[s]);
  const top = Math.max(...inIt.map((s) => totals[s]));
  const winners = inIt.filter((s) => totals[s] === top);
  return {
    ...state,
    ends,
    score: totals,
    turn: null,
    winners,
    winner: winners.length === 1 ? { seat: winners[0] } : null,
  };
}

export function play(state, seat, placed, has) {
  if (state.turn !== seat || !placed.length) return;
  const left = without(state.hands[seat], tilesOf(placed));
  const taken = placed.some((p) => state.board[p.at] !== null);
  if (!left || taken || whyNot(state, placed, has)) return;
  const { words, lines, points } = laid(state, placed);
  const board = [...state.board];
  for (const p of placed) board[p.at] = p.joker ? p.l + JOKER : p.l;
  const bag = [...state.bag];
  // all that's left, once the bag's short
  const drawn = bag.splice(-placed.length);
  return onward(
    {
      ...state,
      board,
      bag,
      hands: state.hands.with(seat, [...left, ...drawn]),
      score: state.score.with(seat, state.score[seat] + points),
      moves: [...state.moves, { seat, points, words }],
      still: 0,
      last: {
        n: state.last.n + 1,
        kind: "word",
        cells: lines[0],
        put: placed.map((p) => p.at),
      },
    },
    seat,
  );
}

export function whyNotSwap(state) {
  if (state.bag.length < RACK) return "The bag has too few tiles to swap";
}

// `tiles` of the seat's put back for as many others; none, a pass
export function swap(state, seat, tiles) {
  if (state.turn !== seat || (tiles.length && whyNotSwap(state))) return;
  const left = without(state.hands[seat], tiles);
  if (!left) return;
  const bag = [...state.bag];
  // the new ones drawn before the old go back in
  const drawn = tiles.length ? bag.splice(-tiles.length) : [];
  return onward(
    {
      ...state,
      bag: tiles.length ? shuffle([...bag, ...tiles]) : bag,
      hands: state.hands.with(seat, [...left, ...drawn]),
      moves: [
        ...state.moves,
        { seat, points: 0, words: tiles.length ? null : [] },
      ],
      still: state.still + 1,
      last: { n: state.last.n + 1, kind: tiles.length ? "swap" : "pass" },
    },
    seat,
  );
}

// a seat closed: its tiles back in the bag, its words left on the board
export const closeSeat = (state, seat) => ({
  ...seatOut(state, seat),
  bag: shuffle([...state.bag, ...state.hands[seat]]),
  hands: state.hands.with(seat, null),
  score: state.score.with(seat, 0),
});

// one more in it, dealt a hand, with the points of whoever's last (`level`);
// none once the bag hasn't a hand
export function joinSeat(state, seat, id) {
  const { bag, hands, score, level } = state;
  if (bag.length < RACK) return;
  const points = score[lastOf(state)];
  return {
    ...seatIn(state, seat, id),
    bag: bag.slice(0, -RACK),
    hands: hands.with(seat, bag.slice(-RACK)),
    score: score.with(seat, points),
    level: { ...level, [seat]: points },
  };
}
