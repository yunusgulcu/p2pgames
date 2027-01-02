import { assert, test } from "vitest";
import bot from "./bot";
import {
  bet,
  betNext,
  canSplit,
  closeSeat,
  countOf,
  double,
  hit,
  joinSeat,
  newGame,
  split,
  stand,
} from "./rules";

// spades: 0 the two … 8 the ten, 11 the king, 12 the ace
const ids = ["a", "b", null, null, null, null];
const dealt = (hand, dealer, shoe, more) => ({
  ...newGame(null, ids),
  phase: "play",
  hands: [[{ cards: hand, bet: 100 }], null, null, null, null, null],
  score: [900, 1000, 0, 0, 0, 0],
  dealer,
  shoe,
  turn: 0,
  ...more,
});

test("an ace is 11 till that's too many", () => {
  assert.deepEqual(countOf([12, 11]), { total: 21, soft: true });
  assert.deepEqual(countOf([12, 12, 11]), { total: 12, soft: false });
});

test("everyone bets, then the cards are dealt; no more than you have", () => {
  let state = newGame(null, ids);
  assert.isUndefined(bet(state, 0, 2000));
  assert.isUndefined(bet(state, 1, 10));
  state = bet(state, 0, 50);
  assert.equal(state.phase, "bet");
  state = bet(state, 1, 50);
  assert.notEqual(state.phase, "bet");
  assert.equal(state.hands[1][0].cards.length, 2);
});

test("a win pays the bet, over 21 loses it, level gives it back", () => {
  // 20 against 19, 20 and a dealer who goes over
  assert.equal(stand(dealt([11, 8], [11, 7], []), 0).score[0], 1100);
  assert.equal(stand(dealt([11, 8], [11, 21], []), 0).score[0], 1000);
  assert.equal(stand(dealt([11, 8], [11, 4], [24]), 0).score[0], 1100);
  const over = hit(dealt([11, 8], [11, 7], [4]), 0);
  assert.equal(over.phase, "over");
  assert.equal(over.score[0], 900);
});

test("a double is one card at twice the bet; a split two hands", () => {
  const twice = double(dealt([4, 3], [11, 7], [8]), 0);
  assert.equal(twice.score[0], 1200);
  const pair = dealt([6, 19], [11, 7], [1, 2, 11, 10]);
  assert.isTrue(canSplit(pair, 0));
  const two = split(pair, 0);
  assert.equal(two.hands[0].length, 2);
  assert.equal(two.score[0], 800);
  assert.equal(stand(two, 0).at, 1);
  assert.equal(stand(stand(two, 0), 0).phase, "over");
});

test("a seat closed while it's to bet: those who bet all they have are dealt in", () => {
  let state = newGame(null, ["a", "b", "c", null, null, null]);
  state = bet(bet(state, 0, 1000), 1, 1000);
  state = closeSeat(state, 2);
  assert.equal(state.hands[0][0].bet, 1000);
  assert.equal(state.hands[1][0].bet, 1000);
});

test("the last one with chips closed between rounds: the game's over", () => {
  const state = closeSeat(
    {
      ...newGame(null, ["a", "b", "c", null, null, null]),
      phase: "over",
      score: [5, 1000, 0, 0, 0, 0],
      turn: 1,
    },
    1,
  );
  assert.isNull(state.turn);
  assert.deepEqual(state.winners, [0]);
});

test("bots play the rounds out; seats close and join in between", () => {
  for (let game = 0; game < 20; game++) {
    let state = newGame(null, ["a", "b", "c", null, null, null], "10");
    for (let i = 0; state.turn !== null; i++) {
      if (i === 9) state = closeSeat(state, 1);
      if (i === 15 && state.turn !== null) state = joinSeat(state, 1, "e");
      if (state.turn !== null) state = bot.play(state, state.turn);
      assert.isBelow(i, 2000);
    }
    assert.isAtMost(state.rows.length, 10);
    assert.isUndefined(betNext(state));
  }
});
