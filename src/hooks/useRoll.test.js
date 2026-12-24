import { assert, test } from "vitest";
import { cast, order, standing } from "./useRoll";

const thrown = (seats, ...dice) =>
  dice.reduce((r, n) => cast(r, n), { who: "", seats, dice: {} });

test("everyone throws in turn, and the highest starts", () => {
  assert.deepEqual(standing(thrown([1, 2, 3])), { up: 1, starter: null });
  assert.equal(standing(thrown([1, 2, 3], 2)).up, 2);
  const over = thrown([1, 2, 3], 2, 6, 5);
  assert.deepEqual(standing(over), { up: null, starter: 2 });
  assert.deepEqual(order(over), [2, 3, 1]);
  // settled: nothing more to throw
  assert.equal(cast(over, 6), over);
});

test("a tie at the top is thrown again by those in it alone", () => {
  const tied = thrown([1, 2, 3, 4], 6, 3, 6, 1);
  assert.deepEqual(standing(tied), { up: 1, starter: null });
  assert.equal(standing(cast(tied, 2)).up, 3);
  const again = cast(cast(tied, 2), 2);
  assert.equal(standing(again).up, 1);
  assert.equal(standing(cast(cast(again, 1), 4)).starter, 3);
});

test("ranked, everyone's place is thrown for: any tie again, by those in it", () => {
  const ranked = (...dice) =>
    dice.reduce((r, n) => cast(r, n), {
      who: "",
      seats: [0, 1, 2, 3],
      dice: {},
      ranked: true,
    });
  assert.deepEqual(standing(ranked()), { up: 0, starter: null });
  // 3 and 5, twice each: the fives throw first, then the threes
  const tied = ranked(3, 5, 3, 5);
  assert.deepEqual(standing(tied), { up: 1, starter: null });
  assert.equal(standing(cast(cast(tied, 1), 6)).up, 0);
  const over = ranked(3, 5, 3, 5, 1, 6, 2, 4);
  assert.deepEqual(standing(over), { up: null, starter: 3 });
  assert.deepEqual(order(over), [3, 1, 2, 0]);
  // so far: those still to throw as they sit
  assert.deepEqual(order(ranked(2, 4)), [1, 0, 2, 3]);
});

test("the order is from the highest so far, clockwise", () => {
  assert.deepEqual(order(thrown([1, 2, 3])), [1, 2, 3]);
  assert.deepEqual(order(thrown([1, 2, 3], 2, 2)), [1, 2, 3]);
  assert.deepEqual(order(thrown([1, 2, 3], 2, 4)), [2, 3, 1]);
  // a tie thrown again: one ahead of the other from their second throw
  assert.deepEqual(order(thrown([1, 2, 3], 5, 1, 5, 2, 3)), [3, 1, 2]);
});
