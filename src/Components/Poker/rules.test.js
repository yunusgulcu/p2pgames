import { assert, test } from "vitest";
import { sum } from "lodash-es";
import bot from "./bot";
import { HANDS, kindOf, valueOf } from "./hands";
import {
  call,
  closeSeat,
  fold,
  joinSeat,
  newGame,
  raise,
  raiseOf,
} from "./rules";

// "Ah" → its number
const card = (s) =>
  "shcd".indexOf(s.at(-1)) * 13 + "23456789TJQKA".indexOf(s[0]);
const cards = (s) => s.split(" ").map(card);
const kind = (s) => HANDS[kindOf(valueOf(cards(s)))];
const beats = (a, b) =>
  assert.isAbove(valueOf(cards(a)), valueOf(cards(b)), `${a} > ${b}`);

test("every hand is told, the best five of seven", () => {
  assert.equal(kind("Ah Kh Qh Jh Th 2c 3d"), "Straight flush");
  assert.equal(kind("Ah 2h 3h 4h 5h Kc Kd"), "Straight flush");
  assert.equal(kind("9h 9c 9d 9s 5h Kc Kd"), "Four of a kind");
  assert.equal(kind("9h 9c 9d 5s 5h 5c Kd"), "Full house");
  assert.equal(kind("Ah 9h 3h 4h 5h Kc Kd"), "Flush");
  assert.equal(kind("Ah 2c 3h 4d 5h Kc Kd"), "Straight");
  assert.equal(kind("9h 9c 9d 2s 5h Jc Kd"), "Three of a kind");
  assert.equal(kind("9h 9c 5d 5s 2h Kc Kd"), "Two pairs");
  assert.equal(kind("9h 9c 5d 4s 2h Kc Ad"), "A pair");
  assert.equal(kind("9h 7c 5d 4s 2h Kc Ad"), "High card");
});

test("level hands go by their cards, then are level", () => {
  beats("6h 5c 4h 3d 2h", "5h 4c 3h 2d Ah");
  beats("Ah Ac Kd 4s 2h", "As Ad Qd Js Th");
  beats("9h 9c 9d 5s 5h", "8h 8c 8d As Ah");
  beats("Kh Kc 5d 5s Ah", "Kh Kc 5d 5s Qh");
  assert.equal(
    valueOf(cards("Ah Kc Qd Js 9h 3c 2d")),
    valueOf(cards("Ac Ks Qh Jd 9c 4c 2s")),
  );
});

const three = () => newGame(null, ["a", "b", "c", null, null, null]);

test("blinds, then round the table; two alone have the dealer bet first", () => {
  const state = three();
  assert.deepEqual(state.bets.slice(0, 3), [0, 10, 20]);
  assert.equal(state.turn, 0);
  const two = newGame(null, ["a", "b", null, null, null, null]);
  assert.deepEqual(two.bets.slice(0, 2), [10, 20]);
  assert.equal(two.turn, 0);
  // the big blind may still raise
  const called = call(two, 0);
  assert.equal(called.turn, 1);
  assert.equal(call(called, 1).board.length, 3);
  assert.equal(call(called, 1).turn, 1);
});

test("a raise is at least the last one; folding leaves the pot", () => {
  let state = three();
  assert.isUndefined(raise(state, 0, 30));
  state = raise(state, 0, 60);
  assert.deepEqual(raiseOf(state, 1), [100, 1000]);
  state = fold(fold(state, 1), 2);
  assert.equal(state.phase, "over");
  assert.deepEqual(state.score.slice(0, 3), [1030, 990, 980]);
  assert.deepEqual(state.result.shown, []);
});

test("all in wins only as much from each as they put in", () => {
  const state = {
    ...three(),
    hands: [cards("As Ah"), cards("Ks Kh"), cards("2s 7h"), null, null, null],
    deck: cards("3c 9d Jc 4d 8s"),
    bets: [0, 0, 0, 0, 0, 0],
    put: [0, 0, 0, 0, 0, 0],
    score: [100, 500, 500, 0, 0, 0],
    turn: 0,
  };
  let s = raise(state, 0, 100);
  s = raise(s, 1, 500);
  s = call(s, 2);
  assert.equal(s.board.length, 5);
  // the aces take 300, the kings the 800 beside it
  assert.deepEqual(s.score.slice(0, 3), [300, 800, 0]);
  assert.equal(s.phase, "over");
});

test("bots play to one winner, no chip lost; seats close and join", () => {
  for (let game = 0; game < 4; game++) {
    let state = three();
    let i = 0;
    for (; state.turn !== null && i < 6000; i++) {
      state = bot.play(state, state.turn);
      const pot = state.phase === "play" ? sum(state.put) : 0;
      assert.equal(sum(state.score) + pot, 3000);
    }
    assert.equal(state.winners.length, 1);
  }
  let state = joinSeat(closeSeat(three(), 0), 3, "d");
  assert.isTrue(state.folded[3]);
  while (state.phase === "play") state = bot.play(state, state.turn);
  state = bot.play(state, state.turn);
  assert.equal(state.hands[3]?.length, 2);
});
