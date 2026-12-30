import { assert, test } from "vitest";
import { diceOf, isRoll, order, standing } from "./useRoll";

// each seat's throws, by its place in `dice`
const thrown = (dice, ranked) => ({
  seats: dice.map((_, i) => i),
  dice: { ...dice },
  ranked,
});

test("everyone's up at once, and the highest starts", () => {
  assert.deepEqual(standing(thrown([[], [], []])), {
    up: [0, 1, 2],
    starter: null,
  });
  // in any order
  assert.deepEqual(standing(thrown([[], [6], []])).up, [0, 2]);
  const over = thrown([[2], [6], [5]]);
  assert.deepEqual(standing(over), { up: [], starter: 1 });
  assert.deepEqual(order(over), [1, 2, 0]);
});

test("a tie at the top is thrown again by those in it alone, at once", () => {
  // not before everyone's thrown
  assert.deepEqual(standing(thrown([[6], [3], [6], []])).up, [3]);
  assert.deepEqual(standing(thrown([[6], [3], [6], [1]])), {
    up: [0, 2],
    starter: null,
  });
  assert.deepEqual(standing(thrown([[6], [3], [6, 2], [1]])).up, [0]);
  assert.deepEqual(standing(thrown([[6, 2], [3], [6, 2], [1]])).up, [0, 2]);
  const over = thrown([[6, 2, 1], [3], [6, 2, 4], [1]]);
  assert.deepEqual(standing(over), { up: [], starter: 2 });
});

test("ranked, everyone's place is thrown for: any tie again, by those in it", () => {
  const ranked = (...dice) => thrown(dice, true);
  assert.deepEqual(standing(ranked([], [], [], [])).up, [0, 1, 2, 3]);
  // 3 and 5, twice each: both ties at once
  assert.sameMembers(standing(ranked([3], [5], [3], [5])).up, [0, 1, 2, 3]);
  // one tie waits for no other
  assert.sameMembers(
    standing(ranked([3], [5, 4], [3], [5, 4])).up,
    [0, 1, 2, 3],
  );
  assert.deepEqual(standing(ranked([3], [5, 1], [3, 2], [5, 6])).up, [0]);
  const over = ranked([3, 2], [5, 1], [3, 4], [5, 6]);
  assert.deepEqual(standing(over), { up: [], starter: 3 });
  assert.deepEqual(order(over), [3, 1, 2, 0]);
  // so far: those still to throw as they sit
  assert.deepEqual(order(ranked([2], [4], [], [])), [1, 0, 2, 3]);
});

test("the order is from the highest so far, clockwise", () => {
  assert.deepEqual(order(thrown([[], [], []])), [0, 1, 2]);
  assert.deepEqual(order(thrown([[2], [2], []])), [0, 1, 2]);
  assert.deepEqual(order(thrown([[2], [4], []])), [1, 2, 0]);
  // a tie thrown again: one ahead of the other from their second throw
  assert.deepEqual(order(thrown([[5, 2], [1], [5, 3]])), [2, 0, 1]);
});

test("a roll of anyone but those at the table is none, nor a throw that's no die's", () => {
  assert.isTrue(isRoll({ seats: [0, 2, 1] }, [0, 1, 2]));
  for (const seats of [[], [0], [0, 1], [0, 0, 1], [0, 1, 9], 5, undefined])
    assert.isFalse(isRoll({ seats }, [0, 1, 2]), `${seats}`);
  assert.isFalse(isRoll({ seats: [] }, []));
  assert.deepEqual(diceOf({ dice: [6, 1] }), [6, 1]);
  for (const dice of [[null], [0], [7], ["6"], 5, undefined])
    assert.deepEqual(diceOf({ dice }), []);
});
