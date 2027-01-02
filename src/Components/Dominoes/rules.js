import { shuffle, sum } from "lodash-es";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Dominoes, the draw game, two to four players, each on their own: the 28
// tiles of a double-six set laid end to end, number to number. Seven tiles
// each, the rest the yard; a game is played to so many points (TO, the
// table's mode).
// - Whoever starts lays any tile, then each in turn one at either end of the
//   line. With none that fits, they draw from the yard till one does; not
//   with one in hand. The yard empty too, the turn passes by itself.
// - Someone out of tiles wins the round, or with no one able to play, whoever
//   holds the fewest pips: they score every pip left in the hands, and start
//   the next. As few each: nobody scores, and the same one starts again.
//
// The reference: pagat.com's Draw Dominoes,
// https://www.pagat.com/domino/line/draw.html (read 2026-12), its Puerto
// Rican way: seven tiles each, no drawing with a tile to play, every hand's
// pips to the winner, who starts the next. Four hold all 28, and there's
// nothing to draw. This table's own choice where it leaves it open: the first
// round's starter is rolled for, as at every table here, and lays any tile
// (it: draws for lead, or the highest double); a game is to 100 points, for
// three or four too (it: 61).
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - a tile is its place in TILES
// - round: from 1; rows: each one played, { points, by }, `by` null for a tie
// - hands: each seat's tiles, null for one not in it; yard: those to draw
// - line: those laid, in the order they were, { tile, end }, `end` 0 left or
//   1 right, null the first (Line.jsx lays them out); ends: the numbers to
//   match, [left, right], null before one's laid
// - phase: "play" or "over", then `turn` starts the next round (dealNext),
//   or is null once the game's won
// - last: { n, kind: "new" | "play" | "draw" | "close" | "join", seat, tile,
//   passed: the seats that couldn't play after it }
export const TILES = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, i) => [a, a + i]),
).flat();
export const TO = [50, 100, 150, 200];
const toOf = (mode) => (TO.includes(Number(mode)) ? Number(mode) : 100);
const EACH = 7;

export const pips = (tile) => sum(TILES[tile]);
export const left = (hand) => sum(hand.map(pips));

export function newGame(prev, ids, mode = "100", rolled) {
  const starter = rolled?.starter ?? ids.findIndex(Boolean);
  return dealt(
    {
      mode,
      players: ids,
      to: toOf(mode),
      round: 0,
      rows: [],
      score: ids.map(() => 0),
      winners: null,
      last: { n: prev?.last?.n ?? 0 },
    },
    starter,
  );
}

function dealt(state, starter) {
  const yard = shuffle(TILES.map((_, i) => i));
  return {
    ...state,
    round: state.round + 1,
    phase: "play",
    hands: state.players.map((id) => id && yard.splice(-EACH)),
    yard,
    line: [],
    ends: null,
    starter,
    turn: starter,
    last: { n: state.last.n + 1, kind: "new" },
  };
}

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// the ends a tile goes at: none, one or both; the first goes anywhere
export const fits = ({ ends }, tile) =>
  ends ? [0, 1].filter((e) => TILES[tile].includes(ends[e])) : [1];

const canPlay = (state, seat) =>
  state.hands[seat].some((tile) => fits(state, tile).length);

const plays = (state, seat) => state.phase === "play" && state.turn === seat;

// why there's no drawing now, or nothing
export const whyNoDraw = (state, seat) =>
  canPlay(state, seat) ? "You have a tile to play" : null;

export function play(state, seat, tile, end) {
  if (!plays(state, seat) || !state.hands[seat].includes(tile)) return;
  if (!fits(state, tile).includes(end)) return;
  const [a, b] = TILES[tile];
  const { ends, line } = state;
  const next = {
    ...state,
    hands: state.hands.with(
      seat,
      state.hands[seat].filter((x) => x !== tile),
    ),
    line: [...line, { tile, end: ends ? end : null }],
    ends: ends ? ends.with(end, ends[end] === a ? b : a) : [a, b],
    last: { n: state.last.n + 1, kind: "play", seat, tile },
  };
  return next.hands[seat].length ? on(next, seat) : over(next, seat);
}

// one tile from the yard, the turn still theirs while there's one to play or
// to draw
export function draw(state, seat) {
  if (!plays(state, seat) || !state.yard.length) return;
  if (whyNoDraw(state, seat)) return;
  const tile = state.yard.at(-1);
  const next = {
    ...state,
    yard: state.yard.slice(0, -1),
    hands: state.hands.with(seat, [...state.hands[seat], tile]),
    last: { n: state.last.n + 1, kind: "draw", seat },
  };
  return next.yard.length || canPlay(next, seat) ? next : on(next, seat, true);
}

// the turn to the next who can play or draw, `seat`'s done, or stuck itself
function on(state, seat, stuck) {
  const { players, hands, yard } = state;
  const passed = stuck ? [seat] : [];
  for (let i = 1; i <= players.length; i++) {
    const s = (seat + i) % players.length;
    if (!hands[s]) continue;
    if (yard.length || canPlay(state, s))
      return { ...state, turn: s, last: { ...state.last, passed } };
    if (!passed.includes(s)) passed.push(s);
  }
  // no one can: the fewest pips, theirs alone, win it
  const counts = hands.map((h) => (h ? left(h) : Infinity));
  const least = Math.min(...counts);
  const by = counts.filter((v) => v === least).length > 1;
  return over(
    { ...state, last: { ...state.last, passed } },
    by ? null : counts.indexOf(least),
  );
}

function over(state, by) {
  const total = sum(state.hands.map((h) => (h ? left(h) : 0)));
  const points = state.players.map((id, s) =>
    id ? (s === by ? total : 0) : null,
  );
  const score = state.score.map((v, s) => v + (points[s] ?? 0));
  const won = by !== null && score[by] >= state.to;
  return {
    ...state,
    phase: "over",
    rows: [...state.rows, { points, by }],
    score,
    turn: won ? null : (by ?? state.starter),
    winners: won ? [by] : null,
  };
}

// a seat closed: its tiles go to the yard, for the rest to draw
export function closeSeat(state, seat) {
  const next = {
    ...seatOut(state, seat),
    hands: state.hands.with(seat, null),
    yard: shuffle([...state.yard, ...(state.hands[seat] ?? [])]),
    score: state.score.with(seat, 0),
  };
  return {
    ...next,
    starter: next.players[state.starter] ? state.starter : next.turn,
  };
}

// one more in it, seven tiles from the yard and as many points as whoever's
// last; not in a round without that many to draw
export function joinSeat(state, seat, id) {
  const deals = state.phase === "play";
  if (deals && state.yard.length < EACH) return;
  const next = {
    ...seatIn(state, seat, id),
    score: state.score.with(seat, state.score[lastOf(state)]),
    hands: state.hands.with(seat, deals ? state.yard.slice(-EACH) : []),
    yard: deals ? state.yard.slice(0, -EACH) : state.yard,
  };
  // the yard's last tiles gone with them: whoever had to draw passes
  const stuck = deals && !next.yard.length && !canPlay(next, next.turn);
  return stuck ? on(next, next.turn, true) : next;
}
