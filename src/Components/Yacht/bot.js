import { countBy, isEqual, maxBy, sumBy } from "lodash-es";
import { PLACES, canRoll, hold, mark, roll, worth } from "./rules";

// A bot (Table's): it keeps the dice whose next roll is worth the most on
// average, a place worth what it gives over what it usually does (`PAR`),
// so a poor roll goes where little's lost.
const PAR = [2, 5, 8, 11, 14, 17, 11, 9, 8, 8, 22, 4];
const KEEPS = Array.from({ length: 32 }, (_, k) =>
  [0, 1, 2, 3, 4].map((i) => !!(k & (1 << i))),
);

// what a hand's dice give in every place, over the usual: each hand worked
// out once
const gains = new Map();
const gainsOf = (dice) => {
  const key = [...dice].sort().join("");
  if (!gains.has(key))
    gains.set(
      key,
      PLACES.map((_, place) => worth(place, dice) - PAR[place]),
    );
  return gains.get(key);
};

// every roll of so many dice, the same dice in another order counted
// together: [the dice, how many ways they come]
const rollsOf = (n) =>
  n === 0
    ? [[]]
    : rollsOf(n - 1).flatMap((r) => [1, 2, 3, 4, 5, 6].map((d) => [...r, d]));
const ROLLED = [0, 1, 2, 3, 4, 5].map((n) =>
  Object.entries(countBy(rollsOf(n), (r) => [...r].sort().join(""))).map(
    ([key, ways]) => [[...key].map(Number), ways],
  ),
);

export default {
  play(state, seat) {
    const { dice, keep, rolls } = state;
    if (!rolls) return roll(state, seat);
    const open = PLACES.flatMap((_, p) =>
      state.cards[seat][p] === null ? [p] : [],
    );
    const best = (d) => {
      const g = gainsOf(d);
      return Math.max(...open.map((p) => g[p]));
    };
    const seen = new Map();
    // the same dice kept from other places come to the same
    const hope = (k) => {
      const kept = dice.filter((_, i) => k[i]).sort();
      const key = kept.join("");
      if (!seen.has(key))
        seen.set(
          key,
          sumBy(
            ROLLED[dice.length - kept.length],
            ([r, ways]) => ways * best([...kept, ...r]),
          ) /
            6 ** (dice.length - kept.length),
        );
      return seen.get(key);
    };
    const want = canRoll({ rolls, keep: [false] }) ? maxBy(KEEPS, hope) : null;
    if (!want || want.every(Boolean) || hope(want) <= best(dice))
      return mark(
        state,
        seat,
        maxBy(open, (p) => gainsOf(dice)[p]),
      );
    return isEqual(want, keep) ? roll(state, seat) : hold(state, seat, want);
  },
  // the dice stop first
  wait: ({ last }) => (last.kind === "keep" ? 1000 : 1700),
};
