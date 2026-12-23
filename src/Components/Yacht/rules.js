import { countBy, sum } from "lodash-es";

// Yacht (https://en.wikipedia.org/wiki/Yacht_(dice_game)), two to six
// players: five dice rolled up to three times a turn, any of them kept
// between, then marked in one of twelve places on the player's card, each
// used once, for nothing where they don't fit. Twelve rounds; the most
// points win.
//
// The state, the same in every page (Table: `turn`, `winner`, `winners`,
// `score`, each card's total):
// - dice: the five, the last player's till the first roll of a turn
// - keep: which of them stay at the next roll
// - rolls: how many this turn
// - cards: each seat's marks by PLACES, null not used yet
// - last: { n, kind: "new" | "roll" | "keep" | "mark", seat, place, points,
//   rolls }
export const ROLLS = 3;
const DICE = 5;

const face = (n) => (dice) => n * dice.filter((d) => d === n).length;
const counts = (dice) => Object.values(countBy(dice)).sort((a, b) => b - a);
const run = (from) => (dice) =>
  [0, 1, 2, 3, 4].every((i) => dice.includes(from + i)) ? 30 : 0;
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
  ["Little straight", run(1)],
  ["Big straight", run(2)],
  ["Choice", sum],
  ["Yacht", (d) => (counts(d)[0] === DICE ? 50 : 0)],
];
export const worth = (place, dice) => PLACES[place][1](dice);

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

export function mark(state, seat, place) {
  const card = state.cards[seat];
  if (state.turn !== seat || !state.rolls || card[place] !== null) return;
  const points = worth(place, state.dice);
  const cards = state.cards.with(seat, card.with(place, points));
  const score = cards.map((c) => sum(c ?? []));
  const next = {
    ...state,
    cards,
    score,
    keep: state.keep.map(() => false),
    rolls: 0,
    last: {
      n: state.last.n + 1,
      kind: "mark",
      ...{ seat, place, points, rolls: state.rolls },
    },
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
