import { sum } from "lodash-es";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Kızma birader (https://tr.wikipedia.org/wiki/K%C4%B1zma_birader), by the
// board and rules of the game it comes from
// (https://en.wikipedia.org/wiki/Mensch_%C3%A4rgere_Dich_nicht), for two to
// four: a six brings a piece out onto its start, and rolls again; a piece
// landed on goes back to its yard, but not from its own start; on its start
// it has to move on while others wait in the yard; with none on the track,
// three tries at a six; home by the exact number, passing none there. The
// first with all four home wins. Our choice: two players sit across.
//
// The state, the same in every page (Table: `turn`, `winner`, `winners`,
// `score`, each seat's pieces home):
// - quarter: which quarter of the board each seat has, clockwise, or null
// - pieces: each seat's four, how far each has gone: YARD, 0 (its start) to
//   39 round the track, 40 to 43 home; null for nobody
// - die: thrown and not moved yet, or null; thrown: the last one, { seat, n, at },
//   `at` its last.n
// - tries: throws without a six so far, with none on the track
// - last: { n, kind: "roll" | "move" | "new" | "close" | "join", seat, die, piece,
//   from, to, sent: { seat, piece, from } | null }
export const YARD = -1;
export const TRACK = 40;
export const HOME = TRACK + 4;
const QUARTER = TRACK / 4;
const TRIES = 3;

export function newGame(prev, ids, mode, rolled) {
  const inIt = ids.flatMap((id, s) => (id ? [s] : []));
  const across = inIt.length === 2;
  return {
    players: ids,
    quarter: ids.map((id, s) =>
      id ? (across ? inIt.indexOf(s) * 2 : s) : null,
    ),
    pieces: ids.map((id) => (id ? Array(4).fill(YARD) : null)),
    score: ids.map(() => 0),
    die: null,
    thrown: null,
    tries: 0,
    turn: rolled?.starter ?? inIt[0],
    winner: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// the track's square under a piece `far` along its own way
export const squareOf = ({ quarter }, seat, far) =>
  far < 0 || far >= TRACK ? null : (quarter[seat] * QUARTER + far) % TRACK;

// who's on a square of the track, or null
function on(state, square) {
  for (const [seat, all] of state.pieces.entries()) {
    const piece =
      all?.findIndex((far) => squareOf(state, seat, far) === square) ?? -1;
    if (piece >= 0) return { seat, piece, from: all[piece] };
  }
  return null;
}

// where a piece goes by `n`, or null where it can't
export function goes(state, seat, piece, n) {
  const own = state.pieces[seat];
  const far = own[piece];
  if (far === YARD && n !== 6) return null;
  const to = far === YARD ? 0 : far + n;
  if (to >= HOME || own.includes(to)) return null;
  const passes = (f) => f >= TRACK && f > far && f < to;
  if (own.some(passes)) return null;
  if (to < TRACK && on(state, squareOf(state, seat, to))?.from === 0)
    return null;
  return to;
}

// the pieces the one to move can move by the die: with some in the yard,
// a six brings one out, and the one on the start has to make way
export function movable(state) {
  const { turn: seat, die, pieces } = state;
  if (die === null || seat === null) return [];
  const all = [0, 1, 2, 3].filter((p) => goes(state, seat, p, die) !== null);
  const own = pieces[seat];
  if (!own.includes(YARD)) return all;
  const first = all.filter((p) => own[p] === YARD);
  if (first.length) return first;
  const start = all.filter((p) => own[p] === 0);
  return start.length ? start : all;
}

const after = ({ players }, seat) => {
  const inIt = players.flatMap((id, s) => (id ? [s] : []));
  return inIt.find((s) => s > seat) ?? inIt[0];
};

const d6 = () => 1 + Math.floor(Math.random() * 6);

export function roll(state, seat, n = d6()) {
  if (state.turn !== seat || state.die !== null) return;
  const next = {
    ...state,
    die: n,
    thrown: { seat, n, at: state.last.n + 1 },
    last: { n: state.last.n + 1, kind: "roll", seat, die: n },
  };
  if (movable(next).length) return next;
  // nothing to move: another throw after a six, or a try at one
  const tries = state.tries + 1;
  const waiting = !state.pieces[seat].some((far) => far >= 0 && far < TRACK);
  const again = n === 6 || (waiting && tries < TRIES);
  return {
    ...next,
    die: null,
    tries: again && n !== 6 ? tries : 0,
    turn: again ? seat : after(state, seat),
  };
}

export function move(state, seat, piece) {
  if (state.turn !== seat || !movable(state).includes(piece)) return;
  const { die } = state;
  const from = state.pieces[seat][piece];
  const to = goes(state, seat, piece, die);
  const sent = to < TRACK ? on(state, squareOf(state, seat, to)) : null;
  let pieces = state.pieces.with(seat, state.pieces[seat].with(piece, to));
  if (sent)
    pieces = pieces.with(sent.seat, pieces[sent.seat].with(sent.piece, YARD));
  const home = pieces[seat].filter((far) => far >= TRACK).length;
  const won = home === 4;
  return {
    ...state,
    pieces,
    die: null,
    tries: 0,
    score: state.score.with(seat, home),
    turn: won ? null : die === 6 ? seat : after(state, seat),
    ...(won && { winners: [seat], winner: { seat } }),
    last: {
      n: state.last.n + 1,
      kind: "move",
      ...{ seat, die, piece, from, to, sent },
    },
  };
}

// a seat closed: its pieces off the board, and a throw of theirs undone
export function closeSeat(state, seat) {
  return {
    ...seatOut(state, seat),
    quarter: state.quarter.with(seat, null),
    pieces: state.pieces.with(seat, null),
    score: state.score.with(seat, 0),
    ...(state.turn === seat && { die: null, tries: 0 }),
  };
}

// one more in it, in a quarter nobody has, as far as whoever's last: a piece
// that would be on someone's waits in the yard, and so does one on its start,
// where nobody lands: a die already thrown might have no move left
export function joinSeat(state, seat, id) {
  const { quarter, pieces, score } = state;
  const free = [seat, 0, 1, 2, 3].find((q) => !quarter.includes(q));
  const last = lastOf(state, (s) => sum(pieces[s]));
  const next = {
    ...seatIn(state, seat, id),
    quarter: quarter.with(seat, free),
    score: score.with(seat, score[last]),
  };
  const own = pieces[last].map((far) =>
    far === 0 ||
    (far > 0 && far < TRACK && on(state, squareOf(next, seat, far)))
      ? YARD
      : far,
  );
  return { ...next, pieces: pieces.with(seat, own) };
}
