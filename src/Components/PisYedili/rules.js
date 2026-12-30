import { shuffle } from "lodash-es";
import * as cards from "../Cards/cards";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Pis yedili, two to six players, each on their own: be rid of your cards,
// each played on the one before it by its suit or its number. Seven cards
// each, one deck, two from five players up. A game is so many rounds
// (ROUNDS, the table's mode), the seats starting them in turn; the least
// points left in hand win it.
// - The first card is a club, its starter drawing till there's one; it has
//   no power, whatever it is.
// - In your turn play a card, or draw one, then play or pass; a card drawn
//   with nothing to play passes by itself.
// - 7: the next draws three and loses the turn, or plays a 7 on it, three
//   more for the one after. 8: the next is skipped. 10: the turn goes the
//   other way round. J: on anything but a J (or a 7 to be answered), its
//   player naming the suit to follow. A: everyone else draws one, and its
//   player goes again, so no one goes out on an ace.
// - The deck out, the cards played are shuffled into a new one, but the last.
// - Someone out of cards, the others count theirs: A 11, J 25, Q and K 10,
//   the rest their number. A 7 left draws three more first, an A one, and
//   those count too. Going out on a 7 makes it all three times as much, on a
//   J twice.
//
// The reference, house rules differing from table to table: Turkish
// Wikipedia's Pis Yedili, https://tr.wikipedia.org/wiki/Pis_Yedili (read
// 2026-12). Where it says nothing, or leaves it to the table, this one's own
// choice, changed only for a source or as a setting:
// - only the first card of a round is a club, not everyone's first;
// - who draws for a 7 loses the turn (it doesn't say), and a J doesn't
//   answer one (as phone versions play it, and a game of four rounds, the
//   lowest winning);
// - an 8 skips (it: not in Tuzla's rules); aces are played one at a time;
// - no one says "tek" with a card left: how many each holds is on their
//   plate;
// - no jokers, no partners.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - a card is a number (Cards/cards.js), the second deck's 52 on (`faceOf`)
// - rounds: how many; round: the one being played, from 1; starter: who
//   started it; rows: each one played, { points, by }, `by` who went out
// - hands: each seat's cards, null for one not in it; deck: those to draw,
//   the next one last; pile: those played, the last on top
// - suit: the one to follow, by the top card or as its J named; owed: how
//   many cards the 7s on it cost; dir: 1 or -1, the way round; drew: the
//   turn's player has drawn, and may pass
// - phase: "play" or "over", then `turn` starts the next round (dealNext),
//   or is null once the game's won
// - last: { n, kind: "new" | "play" | "draw" | "pass" | "close" | "join",
//   seat, card, count, drawn: how many each seat drew by it }
export const ROUNDS = [1, 4, 6, 8, 12];
const roundsOf = (mode) => (ROUNDS.includes(Number(mode)) ? Number(mode) : 4);
const EACH = 7;
export const CLUBS = cards.SUITS.indexOf("♣");
export const [JACK, ACE] = [11, 14];

export const faceOf = (card) => card % 52;
export const suitOf = (card) => cards.suitOf(faceOf(card));
export const rankOf = (card) => cards.rankOf(faceOf(card));
const sorted = (hand) =>
  [...hand].sort(
    (a, b) => suitOf(a) - suitOf(b) || rankOf(b) - rankOf(a) || a - b,
  );

const worth = (card) => {
  const rank = rankOf(card);
  if (rank === ACE) return 11;
  if (rank === JACK) return 25;
  return Math.min(rank, 10);
};

export function newGame(prev, ids, mode = "4", rolled) {
  const starter = rolled?.starter ?? ids.findIndex(Boolean);
  return dealt(
    {
      mode,
      players: ids,
      rounds: roundsOf(mode),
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
  const inIt = state.players.filter(Boolean).length;
  const size = inIt > 4 ? 104 : 52;
  const deck = shuffle(Array.from({ length: size }, (_, i) => i));
  return {
    ...state,
    round: state.round + 1,
    starter,
    phase: "play",
    hands: state.players.map((id) => id && sorted(deck.splice(-EACH))),
    deck,
    pile: [],
    suit: CLUBS,
    owed: 0,
    dir: 1,
    drew: false,
    turn: starter,
    last: { n: state.last.n + 1, kind: "new" },
  };
}

// the next in the game from `seat`, `dir` round the table
export function after({ players }, seat, dir) {
  const n = players.length;
  let to = seat;
  // once round at most: from another page there may be no one (fair.js)
  for (let i = 0; i < n; i++) {
    to = (to + dir + n) % n;
    if (players[to]) break;
  }
  return to;
}

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// `count` cards from the deck to a seat, a new deck shuffled of the ones
// played when it's out; fewer when there are none left anywhere
function give(state, seat, count) {
  let { deck, pile } = state;
  const got = [];
  while (got.length < count) {
    if (!deck.length) {
      if (pile.length < 2) break;
      deck = shuffle(pile.slice(0, -1));
      pile = pile.slice(-1);
    }
    got.push(deck.at(-1));
    deck = deck.slice(0, -1);
  }
  const hands = state.hands.with(seat, sorted([...state.hands[seat], ...got]));
  return [{ ...state, deck, pile, hands }, got];
}

// why a card can't be played now, or nothing
export function whyNot(state, card) {
  const { pile, suit, owed } = state;
  if (!pile.length)
    return suitOf(card) === CLUBS ? null : "The first card is a club";
  const top = rankOf(pile.at(-1));
  const rank = rankOf(card);
  if (owed) return rank === 7 ? null : "Play a 7, or draw the cards";
  if (rank === JACK) return top === JACK ? "No jack on a jack" : null;
  if (suitOf(card) === suit || (rank === top && top !== JACK)) return null;
  return "Play the same suit or number";
}

export const legal = (state, seat) =>
  (state.hands[seat] ?? []).filter((c) => !whyNot(state, c));

// whether a card played now has its suit to name
export const names = (state, card) =>
  rankOf(card) === JACK && state.pile.length > 0;

const plays = (state, seat) => state.phase === "play" && state.turn === seat;

export function play(state, seat, card, suit = suitOf(card)) {
  if (!plays(state, seat) || !state.hands[seat].includes(card)) return;
  if (whyNot(state, card) || !(suit >= 0 && suit < 4)) return;
  const first = !state.pile.length;
  const rank = first ? null : rankOf(card);
  const hand = state.hands[seat].filter((c) => c !== card);
  const dir = rank === 10 ? -state.dir : state.dir;
  let next = {
    ...state,
    hands: state.hands.with(seat, hand),
    pile: [...state.pile, card],
    suit: rank === JACK ? suit : suitOf(card),
    owed: rank === 7 ? state.owed + 3 : 0,
    dir,
    drew: false,
    last: { n: state.last.n + 1, kind: "play", seat, card },
  };
  if (rank === ACE) {
    const drawn = state.players.map(() => 0);
    for (
      let s = after(state, seat, dir);
      s !== seat;
      s = after(state, s, dir)
    ) {
      const [given, got] = give(next, s, 1);
      next = given;
      drawn[s] = got.length;
    }
    return { ...next, last: { ...next.last, drawn } };
  }
  if (!hand.length) return over(next, seat, { 7: 3, [JACK]: 2 }[rank] ?? 1);
  const to = after(state, seat, dir);
  return { ...next, turn: rank === 8 ? after(state, to, dir) : to };
}

// The deck tapped in a turn: the cards a 7 costs, the turn with them; one
// card, or once it's drawn a pass
export function draw(state, seat) {
  if (!plays(state, seat)) return;
  const pass = { drew: false, turn: after(state, seat, state.dir) };
  const last = { n: state.last.n + 1, kind: "draw", seat };
  if (state.owed) {
    const [next, got] = give(state, seat, state.owed);
    return { ...next, ...pass, owed: 0, last: { ...last, count: got.length } };
  }
  // the first card is waited for: no passing it
  if (!state.pile.length && legal(state, seat).length) return;
  if (state.drew && state.pile.length)
    return { ...state, ...pass, last: { ...last, kind: "pass" } };
  const [next, got] = give(state, seat, 1);
  const stuck = state.pile.length > 0 && !legal(next, seat).length;
  return {
    ...next,
    ...(stuck ? pass : { drew: true }),
    last: { ...last, count: got.length },
  };
}

// the round `by` went out of: what each of the others is left with, drawing
// for the 7s and aces they hold, and for those drawn
function over(state, by, times) {
  let next = state;
  const points = state.players.map((id, s) => {
    if (!id) return null;
    if (s === by) return 0;
    let count = next.hands[s];
    while (count.length) {
      const more = count.reduce(
        (n, c) => n + ({ 7: 3, [ACE]: 1 }[rankOf(c)] ?? 0),
        0,
      );
      [next, count] = give(next, s, more);
    }
    return next.hands[s].reduce((sum, c) => sum + worth(c), 0) * times;
  });
  const score = state.score.map((v, s) => v + (points[s] ?? 0));
  const done = state.round >= state.rounds;
  const inIt = score.filter((_, s) => state.players[s]);
  const least = Math.min(...inIt);
  return {
    ...next,
    phase: "over",
    owed: 0,
    rows: [...state.rows, { points, by }],
    score,
    turn: done ? null : after(state, state.starter, 1),
    winners: done
      ? score.flatMap((v, s) => (state.players[s] && v === least ? [s] : []))
      : null,
  };
}

// a seat closed: its cards go under the deck, and a turn it had begun is
// the next one's
export function closeSeat(state, seat) {
  const next = seatOut(state, seat);
  return {
    ...next,
    hands: state.hands.with(seat, null),
    deck: [...(state.hands[seat] ?? []), ...state.deck],
    score: state.score.with(seat, 0),
    ...(state.turn === seat && {
      drew: false,
      turn: after(next, seat, state.phase === "over" ? 1 : state.dir),
    }),
  };
}

// one more in it, seven cards from the deck and as many points as whoever
// has the most; not while there aren't that many cards
export function joinSeat(state, seat, id) {
  if (state.deck.length + state.pile.length < EACH + 1) return;
  const most = lastOf(state, (s) => -state.score[s]);
  const next = {
    ...seatIn(state, seat, id),
    score: state.score.with(seat, state.score[most]),
    hands: state.hands.with(seat, []),
  };
  return state.phase === "over" ? next : give(next, seat, EACH)[0];
}
