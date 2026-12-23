import { sampleSize, shuffle } from "lodash-es";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Memory (https://en.wikipedia.org/wiki/Concentration_(card_game)), two to
// six players, eighteen pairs of pictures face down: two turned over in a
// turn, for everyone to see; a pair is their finder's, who goes again,
// others are turned back and the turn passes. The most pairs win.
//
// The state, the same in every page (Table: `turn`, `winner`, `winners`,
// `score`, each seat's pairs):
// - cards: each card's picture
// - taken: whose each is, or null
// - up: the first card of this turn, turned over, or null
// - missed: { n, at: [two cards] }, the last two that weren't a pair,
//   which every page shows a moment longer (Board.jsx)
// - seen: the cards turned so far, the latest last, for the bot's memory
//   and the titles
// - last: { n, kind: "turn" | "pair" | "miss" | "new" | "close" | "join", at: [cards] }

export const SIDE = 6;
export const CARDS = SIDE * SIDE;
// told apart at a glance, on every system
export const PICTURES = [
  ..."🍎🍋🍇🥕🍄🍉🌵🌻🍀🐢🦁🐙🐧🦋🐝🐳🦊🐸🌙🔥🌈⛄⚽🎸🚀🚲⏰🔑🎈🎩🚂⛵🎁🥁💎🧩",
];

export function newGame(prev, ids, mode, rolled) {
  const pictures = sampleSize(PICTURES, CARDS / 2);
  return {
    players: ids,
    cards: shuffle([...pictures, ...pictures]),
    taken: Array(CARDS).fill(null),
    up: null,
    missed: null,
    seen: [],
    score: ids.map(() => 0),
    turn: rolled?.starter ?? ids.findIndex(Boolean),
    winner: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

export const twinOf = ({ cards }, at) =>
  cards.findIndex((c, i) => c === cards[at] && i !== at);

const see = (seen, at) => [...seen.filter((i) => i !== at), at];

export function turn(state, seat, at) {
  const { cards, taken, up, players } = state;
  if (state.turn !== seat || taken[at] !== null || up === at) return;
  const n = state.last.n + 1;
  if (up === null)
    return { ...state, up: at, last: { n, kind: "turn", at: [at] } };
  const both = [up, at];
  const next = { ...state, up: null, seen: see(see(state.seen, up), at) };
  if (cards[up] !== cards[at]) {
    const inIt = players.flatMap((id, s) => (id ? [s] : []));
    return {
      ...next,
      turn: inIt.find((s) => s > seat) ?? inIt[0],
      missed: { n, at: both },
      last: { n, kind: "miss", at: both },
    };
  }
  const now = taken.map((s, i) => (both.includes(i) ? seat : s));
  const score = state.score.with(seat, state.score[seat] + 1);
  const paired = {
    ...next,
    taken: now,
    score,
    last: { n, kind: "pair", at: both },
  };
  if (now.includes(null)) return paired;
  const top = Math.max(...score);
  const winners = score.flatMap((v, s) => (v === top ? [s] : []));
  return {
    ...paired,
    turn: null,
    winners,
    winner: winners.length === 1 ? { seat: winners[0] } : null,
  };
}

// a seat closed: the pairs they found stay found and count for nobody, a
// card they turned is turned back
export function closeSeat(state, seat) {
  return {
    ...seatOut(state, seat),
    score: state.score.with(seat, 0),
    ...(state.turn === seat && { up: null }),
  };
}

// one more in it, with as many pairs as whoever's last
export const joinSeat = (state, seat, id) => ({
  ...seatIn(state, seat, id),
  score: state.score.with(seat, state.score[lastOf(state)]),
});
