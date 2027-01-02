import { shuffle, sum } from "lodash-es";
import { ACE, JACK, deck52, rankOf } from "../Cards/cards";
import { after, seatOut } from "../Table/midgame";

// Pişti (https://www.pagat.com/fishing/pishti.html), two to four players:
// four cards on the table, the last face up, and four each. A turn plays a
// card on the pile: the same number as the one on top, or a jack, takes it
// all. Four more each once those are played, till the deck's out; what's left
// on the table is the last taker's.
// - A single card taken by its own number is a pişti: 10 points, a jack by a
//   jack 20; not with the deal's very last card.
// - Each jack and ace is a point, the two of clubs 2, the ten of diamonds 3,
//   and the most cards 3, nobody's when level.
// - Four play as partners, across from each other: a setting, as many play
//   on their own; two or three always do. The first to 151 points at a
//   deal's end wins, the most if more than one is there (GOALS, a setting).
// - The card under the deck is seen by all, and neither it nor the one face
//   up on the table is a jack.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - goal; pairs: whether partners play; both by the table's mode, "151" or
//   "151p"
// - dealer; hands: each seat's cards, null for one not in it; deck: those to
//   deal, the next last
// - pile: the cards on the table, the last on top; hidden: how many of the
//   deal's first are still face down in it; under: { seat, cards }, who took
//   those, seen by them alone
// - won: each seat's cards taken; bonus: its piştis' points
// - taker: who took last; swept: { cards, seat }, the pile last taken
// - rows: each deal, { points, bonus }; phase: "play" or "over", then `turn`
//   deals the next (dealNext), or is null once the game's won
// - last: { n, kind: "new" | "play", seat, card, took, bonus, dealt }
export const GOALS = [51, 101, 151];
export const modeOf = (mode) => {
  const goal = Number.parseInt(mode);
  return {
    goal: GOALS.includes(goal) ? goal : 151,
    pairs: String(mode).endsWith("p"),
  };
};
const EACH = 4;
const TWO_CLUBS = 26;
const TEN_DIAMONDS = 47;

export const worth = (card) =>
  card === TWO_CLUBS
    ? 2
    : card === TEN_DIAMONDS
      ? 3
      : Number([JACK, ACE].includes(rankOf(card)));

const isJack = (card) => rankOf(card) === JACK;
const sorted = (hand) =>
  hand.toSorted((a, b) => rankOf(a) - rankOf(b) || a - b);

export function newGame(prev, ids, mode = "151p", rolled) {
  const { goal, pairs } = modeOf(mode);
  const starter = rolled?.starter ?? ids.findIndex(Boolean);
  return dealt(
    {
      mode,
      goal,
      pairs: pairs && ids.filter(Boolean).length === 4,
      players: ids,
      rows: [],
      score: ids.map(() => 0),
      winners: null,
      last: { n: prev?.last?.n ?? 0 },
    },
    starter,
  );
}

function dealt(state, starter) {
  const cards = shuffle(deck52());
  // no jack under the deck, nor on top of the four
  const plain = (from) => cards.findIndex((c, i) => i >= from && !isJack(c));
  const swap = (a, b) => ([cards[a], cards[b]] = [cards[b], cards[a]]);
  swap(0, plain(0));
  swap(1, plain(1));
  const [bottom, top, ...rest] = cards;
  const pile = [...rest.splice(0, 3), top];
  return give({
    ...state,
    starter,
    phase: "play",
    hands: state.players.map((id) => id && []),
    deck: [bottom, ...rest],
    pile,
    hidden: 3,
    under: null,
    won: state.players.map((id) => id && []),
    bonus: state.players.map(() => 0),
    taker: null,
    swept: null,
    turn: starter,
    last: { n: state.last.n + 1, kind: "new" },
  });
}

// four each off the deck
function give(state) {
  const deck = [...state.deck];
  const hands = state.players.map((id) => id && sorted(deck.splice(-EACH)));
  return { ...state, deck, hands };
}

// whose points go together with a seat's
export const sideOf = ({ pairs, players }, seat) =>
  players.flatMap((id, s) =>
    id && (s === seat || (pairs && s % 2 === seat % 2)) ? [s] : [],
  );

// what each seat's side has made in this deal so far, but the most cards'
export const madeBy = (state, seat) =>
  sum(
    sideOf(state, seat).map(
      (s) => state.bonus[s] + sum((state.won[s] ?? []).map(worth)),
    ),
  );
const cardsOf = (state, seat) =>
  sum(sideOf(state, seat).map((s) => state.won[s]?.length ?? 0));

export function play(state, seat, card) {
  const { phase, turn, hands, pile } = state;
  if (phase !== "play" || turn !== seat || !hands[seat].includes(card)) return;
  const top = pile.at(-1);
  const same = top !== undefined && rankOf(top) === rankOf(card);
  const took = pile.length > 0 && (same || isJack(card));
  const left = hands.with(
    seat,
    hands[seat].filter((c) => c !== card),
  );
  const out = left.every((h) => !h?.length);
  const end = out && !state.deck.length;
  const bonus =
    took && same && pile.length === 1 && !end ? (isJack(card) ? 20 : 10) : 0;
  const all = [...pile, card];
  const next = {
    ...state,
    hands: left,
    turn: after(state.players, seat),
    pile: took ? [] : all,
    ...(took && {
      hidden: 0,
      ...(state.hidden && {
        under: { seat, cards: pile.slice(0, state.hidden) },
      }),
      won: state.won.with(seat, [...state.won[seat], ...all]),
      bonus: state.bonus.with(seat, state.bonus[seat] + bonus),
      taker: seat,
      swept: { cards: all, seat },
    }),
    last: {
      n: state.last.n + 1,
      kind: "play",
      seat,
      card,
      took: took ? all.length : 0,
      bonus,
      dealt: out && !end,
    },
  };
  if (end) return over(next);
  return out ? give(next) : next;
}

function over(state) {
  const { taker, pile } = state;
  const next =
    taker === null
      ? state
      : {
          ...state,
          pile: [],
          won: state.won.with(taker, [...state.won[taker], ...pile]),
        };
  const cards = state.players.map((id, s) => (id ? cardsOf(next, s) : -1));
  const most = Math.max(...cards);
  // level: the players with the most aren't all on one side
  const [first] = cards.flatMap((n, s) => (n === most ? [s] : []));
  const level = cards.some(
    (n, s) => n === most && !sideOf(state, first).includes(s),
  );
  const points = state.players.map(
    (id, s) => id && madeBy(next, s) + (cards[s] === most && !level ? 3 : 0),
  );
  const score = state.score.map((v, s) => v + (points[s] ?? 0));
  const top = Math.max(...score.filter((_, s) => state.players[s]));
  const done = top >= state.goal;
  return {
    ...next,
    phase: "over",
    rows: [...state.rows, { points, bonus: next.bonus }],
    score,
    turn: done ? null : after(state.players, state.starter),
    winners: done
      ? score.flatMap((v, s) => (state.players[s] && v === top ? [s] : []))
      : null,
  };
}

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// a seat closed: its cards go under the deck's others, dealt round to those
// left as far as they go, and what it had taken counts for nobody
export function closeSeat(state, seat) {
  const next = {
    ...seatOut(state, seat),
    pairs: false,
    hands: state.hands.with(seat, null),
    won: state.won.with(seat, null),
    bonus: state.bonus.with(seat, 0),
    score: state.score.with(seat, 0),
    taker: state.taker === seat ? null : state.taker,
  };
  if (state.phase === "over") return next;
  const each = EACH * next.players.filter(Boolean).length;
  const deck = [...state.deck];
  // every deal gives four each: what doesn't go round is out of the game
  deck.splice(0, deck.length % each);
  if (next.hands.some((h) => h?.length)) return { ...next, deck };
  return deck.length ? give({ ...next, deck }) : over({ ...next, deck });
}
