import { countBy, sum } from "lodash-es";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Yacht (https://en.wikipedia.org/wiki/Yacht_(dice_game)), two to six
// players: five dice rolled up to three times a turn, any of them kept
// between, then marked in one of twelve places on the player's card, each
// used once, for nothing where they don't fit. Twelve rounds; the most
// points win. Ones to Sixes coming to 63 give 35 more, as at later games of
// five dice, which the reference hasn't; the straights are four in a row for
// 15 and five for 30, where it has 1 to 5 and 2 to 6 for 30 each.
//
// The state, the same in every page (Table: `turn`, `winner`, `winners`,
// `score`, each card's total, its bonus in it):
// - dice: the five, the last player's till the first roll of a turn
// - keep: which of them stay at the next roll
// - rolls: how many this turn
// - cards: each seat's marks by PLACES, null not used yet
// - last: { n, kind: "new" | "roll" | "keep" | "mark" | "close" | "join", seat, place,
//   points, rolls }
export const ROLLS = 3;
const DICE = 5;

const face = (n) => (dice) => n * dice.filter((d) => d === n).length;
const counts = (dice) => Object.values(countBy(dice)).sort((a, b) => b - a);
// `long` numbers in a row, wherever they start
const run = (long, points) => (dice) =>
  [1, 2, 3].some((from) =>
    Array.from({ length: long }, (_, i) => from + i).every((n) =>
      dice.includes(n),
    ),
  )
    ? points
    : 0;
const four = (dice) => {
  const n = [1, 2, 3, 4, 5, 6].find((f) => face(f)(dice) >= 4 * f);
  return n ? 4 * n : 0;
};
export const PLACES = [
  ["Ones", face(1)],
  ["Twos", face(2)],
  ["Threes", face(3)],
  ["Fours", face(4)],
  ["Fives", face(5)],
  ["Sixes", face(6)],
  ["Full house", (d) => (String(counts(d)) === "3,2" ? sum(d) : 0)],
  ["Four of a kind", four],
  ["Little straight", run(4, 15)],
  ["Big straight", run(5, 30)],
  ["Choice", sum],
  ["Yacht", (d) => (counts(d)[0] === DICE ? 50 : 0)],
];
export const worth = (place, dice) => PLACES[place][1](dice);

// Ones to Sixes on a card so far, and what they give once they're enough
export const GOAL = 63;
export const BONUS = 35;
export const upper = (card) => sum(card.slice(0, 6));
// all six filled, and not enough
export const missed = (card) =>
  !card.slice(0, 6).includes(null) && upper(card) < GOAL;
const total = (card) => sum(card) + (upper(card) >= GOAL ? BONUS : 0);

export const newGame = (prev, ids, mode, rolled) => ({
  players: ids,
  dice: [1, 2, 3, 4, 5],
  keep: Array(DICE).fill(false),
  rolls: 0,
  cards: ids.map((id) => (id ? PLACES.map(() => null) : null)),
  score: ids.map(() => 0),
  turn: rolled?.starter ?? ids.findIndex(Boolean),
  winner: null,
  last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
});

const d6 = () => 1 + Math.floor(Math.random() * 6);

export const canRoll = ({ rolls, keep }) =>
  rolls < ROLLS && keep.includes(false);

export function roll(state, seat, die = d6) {
  if (state.turn !== seat || !canRoll(state)) return;
  return {
    ...state,
    dice: state.dice.map((d, i) => (state.keep[i] ? d : die())),
    rolls: state.rolls + 1,
    last: { n: state.last.n + 1, kind: "roll", seat },
  };
}

// the dice to stay at the next roll, all five said at once
export function hold(state, seat, keep) {
  if (state.turn !== seat || !state.rolls || state.rolls === ROLLS) return;
  return {
    ...state,
    keep,
    last: { n: state.last.n + 1, kind: "keep", seat },
  };
}

// the next turn, of those with a place left after `seat`, or the game over
function onward(state, seat) {
  const { cards, score } = state;
  const next = {
    ...state,
    keep: state.keep.map(() => false),
    rolls: 0,
  };
  const left = cards.flatMap((c, s) => (c?.includes(null) ? [s] : []));
  if (left.length)
    return { ...next, turn: left.find((s) => s > seat) ?? left[0] };
  const top = Math.max(...score.filter((_, s) => cards[s]));
  const winners = score.flatMap((v, s) => (cards[s] && v === top ? [s] : []));
  return {
    ...next,
    turn: null,
    winners,
    winner: winners.length === 1 ? { seat: winners[0] } : null,
  };
}

export function mark(state, seat, place) {
  const card = state.cards[seat];
  if (state.turn !== seat || !state.rolls || card[place] !== null) return;
  const points = worth(place, state.dice);
  const cards = state.cards.with(seat, card.with(place, points));
  const last = {
    n: state.last.n + 1,
    kind: "mark",
    ...{ seat, place, points, rolls: state.rolls },
  };
  const score = cards.map((c) => (c ? total(c) : 0));
  return onward({ ...state, cards, score, last }, seat);
}

// a seat closed: its card gone, the last to play perhaps
export function closeSeat(state, seat) {
  const next = {
    ...seatOut(state, seat),
    cards: state.cards.with(seat, null),
    score: state.score.with(seat, 0),
  };
  return state.turn === seat ? onward(next, seat) : next;
}

// one more in it, their card a copy of whoever's last; none once that one's
// full
export function joinSeat(state, seat, id) {
  const { cards, score } = state;
  const last = lastOf(state);
  if (!cards[last].includes(null)) return;
  return {
    ...seatIn(state, seat, id),
    cards: cards.with(seat, cards[last]),
    score: score.with(seat, score[last]),
  };
}
