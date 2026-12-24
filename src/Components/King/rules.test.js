import { assert, test } from "vitest";
import { sum } from "lodash-es";
import bot from "./bot";
import {
  PENALTIES,
  isTrumps,
  leftOf,
  name,
  newGame,
  play,
  whyNot,
} from "./rules";

const ids = ["a", "b", "c", "d"];
// cards by suit: spades 0, hearts 13, clubs 26, diamonds 39; 0 the two
const at = (call, hands, trick = [], more) => ({
  ...newGame(null, ids),
  phase: "play",
  call,
  hands,
  trick,
  turn: trick.length ? (trick.at(-1).seat + 1) % 4 : 0,
  ...more,
});

test("each names trumps twice and three penalties, no penalty over twice", () => {
  const state = newGame(null, ids);
  const calls = [
    { seat: 0, call: 1 },
    { seat: 0, call: 2 },
    { seat: 1, call: "men" },
    { seat: 2, call: "men" },
  ];
  assert.equal(leftOf({ calls }, 0, 3), 0);
  assert.equal(leftOf({ calls }, 1, 3), 2);
  assert.equal(leftOf({ calls }, 0, "men"), 0);
  assert.equal(leftOf({ calls }, 0, "last"), 2);
  assert.equal(name(state, 0, "queens").phase, "play");
  assert.isUndefined(name(state, 1, "queens"));
});

test("suit is followed; without it a trump, or in a penalty its cards", () => {
  const led = [{ seat: 3, card: 5 }];
  assert.equal(
    whyNot(at(2, [[1, 30], [], [], []], led), 0, 30),
    "Follow the suit led",
  );
  assert.equal(
    whyNot(at(2, [[15, 30], [], [], []], led), 0, 15),
    "Play a trump",
  );
  assert.equal(
    whyNot(at("queens", [[23, 30], [], [], []], led), 0, 30),
    "Throw a penalty card",
  );
  // the queen of spades under the king that's there
  const king = [{ seat: 3, card: 11 }];
  assert.isDefined(whyNot(at("queens", [[10, 2], [], [], []], king), 0, 2));
  assert.isUndefined(whyNot(at("queens", [[10, 2], [], [], []], king), 0, 10));
  assert.isUndefined(whyNot(at("queens", [[10, 2], [], [], []], led), 0, 2));
});

test("no heart is led before one's thrown, but by a hand of hearts", () => {
  assert.isDefined(whyNot(at("hearts", [[14, 2], [], [], []]), 0, 14));
  assert.isUndefined(whyNot(at("hearts", [[14, 15], [], [], []]), 0, 14));
  assert.isUndefined(
    whyNot(at("hearts", [[14, 2], [], [], []], [], { broken: true }), 0, 14),
  );
  assert.isUndefined(whyNot(at("men", [[14, 2], [], [], []]), 0, 14));
});

test("the king of hearts taken ends rifki, 320 off its taker", () => {
  const state = at(
    "rifki",
    [[2], [24], [3], [4]].map((h) => [...h, 40]),
    [],
    {
      broken: true,
    },
  );
  let s = play(state, 0, 2);
  s = play(s, 1, 24);
  s = play(s, 2, 3);
  s = play(s, 3, 4);
  assert.equal(s.phase, "over");
  assert.deepEqual(s.score, [0, 0, 0, -320]);
  assert.equal(s.turn, 1);
});

test("bots play the twenty hands, which add up to nothing", () => {
  let state = newGame(null, ids);
  while (state.turn !== null) {
    const next = bot.play(state, state.turn);
    assert.isOk(next, JSON.stringify(state.last));
    state = next;
  }
  assert.equal(state.rows.length, 20);
  assert.equal(sum(state.score), 0);
  assert.equal(state.calls.filter((c) => isTrumps(c.call)).length, 8);
  for (const p of PENALTIES)
    assert.equal(state.calls.filter((c) => c.call === p).length, 2);
});
