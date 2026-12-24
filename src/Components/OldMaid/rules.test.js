import { assert, test } from "vitest";
import { rankOf } from "../Cards/cards";
import bot from "./bot";
import { closeSeat, dealNext, isKing, newGame, take } from "./rules";

const three = (mode) => newGame(null, ["a", "b", "c", null, null, null], mode);

test("one king is dealt, and no one holds a pair", () => {
  const { hands, pairs, from, turn } = three();
  const all = hands.flatMap((h) => h ?? []);
  assert.equal(all.filter(isKing).length, 1);
  assert.equal(all.length + pairs * 2, 49);
  for (const h of hands)
    if (h) assert.equal(new Set(h.map(rankOf)).size, h.length);
  assert.notEqual(from, turn);
});

test("a card taken lays its pair, and the taker holds out theirs next", () => {
  const state = {
    ...three(),
    hands: [[0, 1], [13, 11], [1 + 13], null, null, null],
    from: 0,
    turn: 1,
  };
  const next = take(state, 1, 0);
  assert.deepEqual(next.hands[0], [1]);
  assert.deepEqual(next.hands[1], [11]);
  assert.deepEqual(next.laid, { seat: 1, cards: [13, 0] });
  assert.equal(next.from, 1);
  assert.equal(next.turn, 2);
  assert.isUndefined(take(state, 2, 0));
});

test("the last with a card has the king and a point; the fewest win", () => {
  const state = {
    ...three("1"),
    hands: [[11, 0], [13], [], null, null, null],
    from: 0,
    turn: 1,
  };
  const over = take(state, 1, 1);
  assert.deepEqual(over.score, [1, 0, 0, 0, 0, 0]);
  assert.deepEqual(over.winners, [1, 2]);
  assert.isNull(over.turn);
});

test("a closed seat's cards go to the next one, no pair left in them", () => {
  const next = closeSeat(three(), 0);
  assert.isNull(next.hands[0]);
  const all = next.hands.flatMap((h) => h ?? []);
  assert.equal(all.filter(isKing).length, 1);
  assert.equal(all.length + next.pairs * 2, 49);
});

test("bots play whole games", () => {
  let state = newGame(null, ["a", "b", "c", "d", null, null], "3");
  for (let i = 0; i < 9000 && state.turn !== null; i++)
    state = bot.play(state, state.turn);
  assert.isNull(state.turn);
  assert.equal(Math.max(...state.score), 3);
  assert.isUndefined(dealNext(state));
});
