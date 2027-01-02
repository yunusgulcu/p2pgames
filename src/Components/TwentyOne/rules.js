import { shuffle, sum } from "lodash-es";
import { ACE, deck52, rankOf } from "../Cards/cards";
import { after, lastOf, seatIn, seatOut } from "../Table/midgame";

// 21, one to six players against the dealer, for chips
// (https://www.pagat.com/banking/blackjack.html): come closer to 21 than the
// dealer without going over. Everyone bets, then has two cards; the dealer
// one up and one down. K, Q and J are 10, an ace 1 or 11.
// - In your turn take a card, stand, double the bet for one card more, on
//   your first two, or split two alike into two hands, once.
// - The dealer, whom the table plays, draws to 16 and stands on 17. Theirs
//   an ace and a ten, a blackjack, the round's over at once.
// - A win pays the bet, a blackjack half as much again; level, it's back.
// The house rules that vary, as they mostly are: six decks, the dealer
// standing on a soft 17, blackjack 3 to 2, doubling on any two and after a
// split. No insurance, our own choice.
// - Everyone starts with 1000 chips; a game is so many rounds (ROUNDS, the
//   table's mode), and the most chips win. With none left for the least bet,
//   you're out till the next game.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`, each
// seat's chips, those bet off them):
// - rounds; round, from 1; shoe: the cards to deal, the next last (the
//   second deck's 52 on, `faceOf`)
// - bets: each seat's, null for one who hasn't, or isn't in the round; last
//   round's in `was`
// - hands: each seat's, [{ cards, bet, pays }], `pays` what came back once
//   the round's over; at: which of theirs the turn's player is at
// - dealer: the dealer's cards, the second face down till `phase` is "over"
// - phase: "bet", "play", or "over", then `turn` starts the next round
//   (betNext), or is null once the game's over
// - rows: what each round brought, { points }
// - last: { n, kind: "new" | "bet" | "deal" | "hit" | "stand" | "double" |
//   "split" | "join" | "close", seat }
export const ROUNDS = [5, 10, 20];
export const CHIPS = 1000;
export const LEAST = 10;
const DECKS = 6;
export const faceOf = (card) => card % 52;
const worth = (card) => {
  const rank = rankOf(faceOf(card));
  return rank === ACE ? 11 : Math.min(rank, 10);
};

// what a hand counts, and whether an ace in it is 11
export function countOf(cards) {
  let total = sum(cards.map(worth));
  let aces = cards.filter((c) => worth(c) === 11).length;
  while (total > 21 && aces) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}
export const isBlackjack = ({ cards, split }) =>
  !split && cards.length === 2 && countOf(cards).total === 21;

const roundsOf = (mode) => (ROUNDS.includes(Number(mode)) ? Number(mode) : 10);
const plays = (state) => (id, s) => !!id && state.score[s] >= LEAST;
// who has the most chips; everyone broke, the dealer's
function best({ players, score }) {
  const top = Math.max(...score.filter((_, s) => players[s]));
  return score.flatMap((v, s) =>
    players[s] && v === top && top > 0 ? [s] : [],
  );
}

export function newGame(prev, ids, mode = "10", rolled) {
  const seat = rolled?.starter ?? ids.findIndex(Boolean);
  const state = {
    mode,
    rounds: roundsOf(mode),
    round: 1,
    players: ids,
    score: ids.map((id) => (id ? CHIPS : 0)),
    shoe: [],
    rows: [],
    was: ids.map(() => null),
    winners: null,
  };
  return bets(state, seat, { n: (prev?.last?.n ?? 0) + 1, kind: "new" });
}

const bets = (state, seat, last) => ({
  ...state,
  phase: "bet",
  bets: state.players.map(() => null),
  hands: state.players.map(() => null),
  at: 0,
  dealer: [],
  starter: seat,
  turn: seat,
  last,
});

export const betNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? bets({ ...state, round: state.round + 1 }, state.turn, {
        n: state.last.n + 1,
        kind: "new",
      })
    : undefined;

export function bet(state, seat, amount) {
  if (state.phase !== "bet" || state.turn !== seat) return;
  if (!(amount >= LEAST && amount <= state.score[seat])) return;
  if (!Number.isInteger(amount)) return;
  const next = {
    ...state,
    bets: state.bets.with(seat, amount),
    score: state.score.with(seat, state.score[seat] - amount),
    was: state.was.with(seat, amount),
    last: { n: state.last.n + 1, kind: "bet", seat },
  };
  return bettingOn(next, seat);
}

// the next to bet after `seat`, or everyone's: the cards dealt
function bettingOn(state, seat) {
  const to = after(
    state.players,
    seat,
    (id, s) => plays(state)(id, s) && state.bets[s] === null,
  );
  return to === undefined ? deal(state) : { ...state, turn: to };
}

function deal(state) {
  // a new shoe with the last quarter of the old one left
  const shoe =
    state.shoe.length < (DECKS * 52) / 4
      ? shuffle(
          Array.from({ length: DECKS }, (_, d) =>
            deck52().map((c) => c + d * 52),
          ).flat(),
        )
      : [...state.shoe];
  const two = () => [shoe.pop(), shoe.pop()];
  const hands = state.bets.map((b) => b && [{ cards: two(), bet: b }]);
  const next = {
    ...state,
    phase: "play",
    shoe,
    hands,
    dealer: two(),
    at: 0,
    last: { ...state.last, kind: "deal" },
  };
  if (isBlackjack({ cards: next.dealer })) return settle(next);
  return go(next);
}

// on to the next hand with a choice to make, the seats going round from the
// starter's, after `seat`'s (null: from the first), or the dealer's
function go(state, seat = null) {
  const n = state.hands.length;
  const far = (s) => (s - state.starter + n) % n;
  const [to] = state.hands
    .flatMap((h, s) => (h && !isBlackjack(h[0]) ? [s] : []))
    .filter((s) => seat === null || far(s) > far(seat))
    .sort((a, b) => far(a) - far(b));
  return to === undefined ? settle(state) : { ...state, turn: to, at: 0 };
}

function settle(state) {
  const { hands, bets } = state;
  const all = hands.flatMap((h) => h ?? []);
  const shoe = [...state.shoe];
  const dealer = [...state.dealer];
  const alive = all.some(
    (h) => countOf(h.cards).total <= 21 && !isBlackjack(h),
  );
  if (alive && !isBlackjack({ cards: dealer }))
    while (countOf(dealer).total < 17) dealer.push(shoe.pop());
  const theirs = countOf(dealer).total;
  const house = isBlackjack({ cards: dealer });
  const pays = (h) => {
    const { total } = countOf(h.cards);
    if (total > 21) return 0;
    if (isBlackjack(h)) return house ? h.bet : Math.floor(h.bet * 2.5);
    if (house) return 0;
    if (theirs > 21 || total > theirs) return h.bet * 2;
    return total === theirs ? h.bet : 0;
  };
  const paid = hands.map(
    (of) => of && of.map((h) => ({ ...h, pays: pays(h) })),
  );
  const back = paid.map((of) => sum((of ?? []).map((h) => h.pays)));
  const points = paid.map(
    (of, s) => state.players[s] && back[s] - sum((of ?? []).map((h) => h.bet)),
  );
  const next = {
    ...state,
    phase: "over",
    shoe,
    dealer,
    hands: paid,
    bets,
    score: state.score.map((v, s) => v + back[s]),
    rows: [...state.rows, { points }],
  };
  const to = after(next.players, state.starter, plays(next));
  const done = state.round >= state.rounds || to === undefined;
  return {
    ...next,
    turn: done ? null : to,
    winners: done ? best(next) : null,
  };
}

const now = (state, seat) =>
  state.phase === "play" && state.turn === seat
    ? state.hands[seat][state.at]
    : undefined;
// the hand played now, changed; over or at 21, it's done
function put(state, seat, hand, kind, extra) {
  const hands = state.hands.with(seat, state.hands[seat].with(state.at, hand));
  const last = { n: state.last.n + 1, kind, seat };
  return { ...state, ...extra, hands, last };
}
const done = (state, seat) =>
  state.at + 1 < state.hands[seat].length
    ? settled({ ...state, at: state.at + 1 }, seat)
    : go(state, seat);
// a hand already at 21 (a split's ace and ten) has no choice left
const settled = (state, seat) =>
  countOf(state.hands[seat][state.at].cards).total >= 21
    ? done(state, seat)
    : state;

export function hit(state, seat) {
  const hand = now(state, seat);
  if (!hand) return;
  const cards = [...hand.cards, state.shoe.at(-1)];
  const shoe = state.shoe.slice(0, -1);
  return settled(put(state, seat, { ...hand, cards }, "hit", { shoe }), seat);
}

export function stand(state, seat) {
  const hand = now(state, seat);
  return hand && done(put(state, seat, hand, "stand"), seat);
}

export const canDouble = (state, seat) => {
  const hand = now(state, seat);
  return hand?.cards.length === 2 && state.score[seat] >= hand.bet;
};
export function double(state, seat) {
  if (!canDouble(state, seat)) return;
  const hand = now(state, seat);
  const cards = [...hand.cards, state.shoe.at(-1)];
  return done(
    put(state, seat, { ...hand, cards, bet: hand.bet * 2 }, "double", {
      shoe: state.shoe.slice(0, -1),
      score: state.score.with(seat, state.score[seat] - hand.bet),
    }),
    seat,
  );
}

export const canSplit = (state, seat) =>
  canDouble(state, seat) &&
  state.hands[seat].length === 1 &&
  worth(now(state, seat).cards[0]) === worth(now(state, seat).cards[1]);
export function split(state, seat) {
  if (!canSplit(state, seat)) return;
  const { cards, bet } = now(state, seat);
  const shoe = [...state.shoe];
  const two = cards.map((c) => ({ cards: [c, shoe.pop()], bet, split: true }));
  return settled(
    {
      ...state,
      shoe,
      hands: state.hands.with(seat, two),
      score: state.score.with(seat, state.score[seat] - bet),
      last: { n: state.last.n + 1, kind: "split", seat },
    },
    seat,
  );
}

// a seat closed: its bet and its chips go with it
export function closeSeat(state, seat) {
  const next = {
    ...seatOut(state, seat),
    turn: state.turn,
    bets: state.bets.with(seat, null),
    hands: state.hands.with(seat, null),
    score: state.score.with(seat, 0),
  };
  if (state.turn !== seat) return next;
  if (state.phase === "play") return go(next, seat);
  if (state.phase === "bet") {
    // those who've bet all they have are still in the round
    const inIt = (id, s) => next.bets[s] !== null || plays(next)(id, s);
    const to = after(next.players, seat, inIt);
    return to === undefined
      ? { ...next, turn: null, winners: best(next) }
      : bettingOn(
          { ...next, starter: state.starter === seat ? to : state.starter },
          seat,
        );
  }
  const to = after(next.players, seat, plays(next));
  return to === undefined
    ? { ...next, turn: null, winners: best(next) }
    : { ...next, turn: to };
}

// one more in it, with as many chips as whoever has the fewest: into this
// round's betting, or once it's dealt, the next's
export const joinSeat = (state, seat, id) => ({
  ...seatIn(state, seat, id),
  score: state.score.with(seat, Math.max(state.score[lastOf(state)], LEAST)),
});
