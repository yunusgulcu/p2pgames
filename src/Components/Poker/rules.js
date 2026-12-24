import { shuffle, sum } from "lodash-es";
import { deck52 } from "../Cards/cards";
import { after, seatIn, seatOut } from "../Table/midgame";
import { valueOf } from "./hands";

// Texas hold'em with no limit (https://www.pagat.com/poker/variants/texasholdem.html),
// two to six players, for chips: two cards each, seen by no one else, and
// five on the table for everyone, three, then one, then one, a round of
// betting before each and after the last. The best five cards of a player's
// seven win the pot, or whoever's left once the rest have folded.
// - The two after the dealer put in the small and the big blind; with two
//   players the dealer has the small one, and bets first before the table's
//   first cards.
// - A raise is at least as much as the last one, but for someone's last
//   chips, which don't let those who've already played raise again.
// - Someone all in can win from each of the others as much as they put in.
// - Everyone starts with 1000 chips; the blinds, 10 and 20, go up every 8
//   hands (BLINDS), as at a tournament, so a game ends: with one player left
//   with chips, who wins it.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`, each
// seat's chips, those in the pot off them):
// - hand, from 1; dealer; blinds: [small, big]
// - hands: each seat's two cards, null for one not in this hand; deck;
//   board: the cards on the table
// - bets: each seat's in this round of betting; put: in the whole hand;
//   folded, played: whether each has folded, and has played this round
// - more: the least a raise adds
// - phase: "play", or "over", then `turn` deals the next (dealNext), or is
//   null once the game's won; result: { won: what each got, back, shown:
//   the seats that showed their cards }
// - rows: each hand's, { points }: what each won or lost
// - last: { n, kind: "new" | "fold" | "check" | "call" | "raise" | "join" |
//   "close", seat, allin, street: cards came on the table after it }
export const CHIPS = 1000;
const LEVEL = 8;
export const BLINDS = [
  ...[10, 15, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000],
];
const blindsAt = (hand) => {
  const small =
    BLINDS[Math.min(Math.floor((hand - 1) / LEVEL), BLINDS.length - 1)];
  return [small, small * 2];
};

export const newGame = (prev, ids, mode, rolled) =>
  dealt(
    {
      players: ids,
      score: ids.map((id) => (id ? CHIPS : 0)),
      rows: [],
      winners: null,
      last: { n: prev?.last?.n ?? 0 },
    },
    rolled?.starter ?? ids.findIndex(Boolean),
  );

function dealt(state, dealer) {
  const deck = shuffle(deck52());
  const none = (v) => state.players.map(() => v);
  const inIt = state.players.map((id, s) => !!id && state.score[s] > 0);
  const hands = inIt.map((on) => (on ? deck.splice(-2) : null));
  const hand = state.rows.length + 1;
  const blinds = blindsAt(hand);
  const two = inIt.filter(Boolean).length === 2;
  const small = two ? dealer : after(hands, dealer);
  const big = after(hands, small);
  let next = {
    ...state,
    hand,
    dealer,
    blinds,
    hands,
    deck,
    board: [],
    bets: none(0),
    put: none(0),
    folded: none(false),
    played: none(false),
    more: blinds[1],
    phase: "play",
    result: null,
    last: { n: state.last.n + 1, kind: "new" },
  };
  next = pay(pay(next, small, blinds[0]), big, blinds[1]);
  return on(next, big);
}

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// `n` chips of a seat's into the pot, or as many as it has
function pay(state, seat, n) {
  const chips = Math.min(n, state.score[seat]);
  const add = (of, by) => of.with(seat, of[seat] + by);
  return {
    ...state,
    score: add(state.score, -chips),
    bets: add(state.bets, chips),
    put: add(state.put, chips),
  };
}

const live = ({ hands, folded }) =>
  hands.flatMap((h, s) => (h && !folded[s] ? [s] : []));
export const toCall = ({ bets }, seat) => Math.max(...bets) - bets[seat];
export const potOf = ({ put }) => sum(put);
// the least a seat can raise to, and the most: null where it can't
export function raiseOf(state, seat) {
  const top = Math.max(...state.bets);
  const all = state.bets[seat] + state.score[seat];
  const others = live(state).some((s) => s !== seat && state.score[s] > 0);
  if (state.played[seat] || all <= top || !others) return null;
  return [Math.min(top + state.more, all), all];
}

// the turn to the next who has something to say after `seat`, or the next
// cards on the table, or the hand's end
function on(state, seat) {
  const left = live(state);
  if (left.length === 1) return over(state, []);
  const top = Math.max(...state.bets);
  const waits = (s) =>
    left.includes(s) &&
    state.score[s] > 0 &&
    (state.bets[s] < top ||
      // the betting goes on while anyone else still can
      (!state.played[s] && left.some((o) => o !== s && state.score[o] > 0)));
  const to = after(state.hands, seat, (_, s) => waits(s));
  if (to !== undefined) return { ...state, turn: to };
  if (state.board.length === 5) return over(state, left);
  const count = state.board.length ? 1 : 3;
  const deck = [...state.deck];
  const next = {
    ...state,
    board: [...state.board, ...deck.splice(-count)],
    deck,
    bets: state.bets.map(() => 0),
    played: state.played.map(() => false),
    more: state.blinds[1],
    last: { ...state.last, street: true },
  };
  return on(next, state.dealer);
}

export function fold(state, seat) {
  if (state.phase !== "play" || state.turn !== seat) return;
  return on(
    {
      ...state,
      folded: state.folded.with(seat, true),
      last: { n: state.last.n + 1, kind: "fold", seat },
    },
    seat,
  );
}

// a check, with nothing to call
export function call(state, seat) {
  if (state.phase !== "play" || state.turn !== seat) return;
  const due = toCall(state, seat);
  const next = pay(state, seat, due);
  return on(
    {
      ...next,
      played: state.played.with(seat, true),
      last: {
        n: state.last.n + 1,
        kind: due ? "call" : "check",
        seat,
        allin: next.score[seat] === 0,
      },
    },
    seat,
  );
}

export function raise(state, seat, to) {
  if (state.phase !== "play" || state.turn !== seat) return;
  const [least, most] = raiseOf(state, seat) ?? [Infinity, 0];
  if (!Number.isInteger(to) || to < least || to > most) return;
  const by = to - Math.max(...state.bets);
  const full = by >= state.more;
  const next = pay(state, seat, to - state.bets[seat]);
  return on(
    {
      ...next,
      more: full ? by : state.more,
      played: (full ? state.played.map(() => false) : state.played).with(
        seat,
        true,
      ),
      last: {
        n: state.last.n + 1,
        kind: "raise",
        seat,
        allin: next.score[seat] === 0,
      },
    },
    seat,
  );
}

// The pots given out: each one is what the players put in up to the next
// one all in, for the best hand of those who put in that much; `shown` those
// still in at the end, whose cards are seen
function over(state, shown) {
  const { put, players } = state;
  const left = live(state);
  const won = players.map(() => 0);
  let from = 0;
  for (const to of [...new Set(put.filter(Boolean))].sort((a, b) => a - b)) {
    const pot = sum(put.map((p) => Math.max(0, Math.min(p, to) - from)));
    const able = left.filter((s) => put[s] >= to);
    from = to;
    // more than anyone still in put: the last one in's
    const of = able.length ? able : left;
    const values = of.map((s) =>
      of.length > 1 ? valueOf([...state.hands[s], ...state.board]) : 0,
    );
    const best = of.filter((_, i) => values[i] === Math.max(...values));
    best.forEach((s, i) => {
      // what doesn't divide goes to the first of them
      won[s] += Math.floor(pot / best.length) + (i < pot % best.length);
    });
  }
  const score = state.score.map((v, s) => v + won[s]);
  const inIt = (_, s) => !!players[s] && score[s] > 0;
  const rich = score.flatMap((v, s) => (inIt(v, s) ? [s] : []));
  const done = rich.length < 2;
  return {
    ...state,
    phase: "over",
    bets: players.map(() => 0),
    score,
    result: { won, shown },
    rows: [
      ...state.rows,
      { points: players.map((id, s) => id && won[s] - put[s]) },
    ],
    turn: done ? null : after(players, state.dealer, inIt),
    winners: done ? rich : null,
  };
}

// a seat closed: its hand folded, its chips gone with it but for those in
// the pot
export function closeSeat(state, seat) {
  const next = {
    ...seatOut(state, seat),
    turn: state.turn,
    score: state.score.with(seat, 0),
  };
  if (state.phase === "over") {
    const rich = next.score.flatMap((v, s) => (v > 0 ? [s] : []));
    if (rich.length < 2) return { ...next, turn: null, winners: rich };
    return state.turn === seat
      ? { ...next, turn: after(next.score, seat) }
      : next;
  }
  if (!state.hands[seat] || state.folded[seat]) return next;
  const out = { ...next, folded: state.folded.with(seat, true) };
  if (live(out).length > 1 && state.turn !== seat) return out;
  return on(out, seat);
}

// one more in it, dealt in from the next hand, with as many chips as whoever
// has the fewest
export const joinSeat = (state, seat, id) => {
  const chips = state.score.map(
    (v, s) => v + (state.phase === "play" ? state.put[s] : 0),
  );
  const least = Math.min(...chips.filter((v, s) => state.players[s] && v > 0));
  return {
    ...seatIn(state, seat, id),
    score: state.score.with(seat, least),
    ...(state.phase === "play" && { folded: state.folded.with(seat, true) }),
  };
};
