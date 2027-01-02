import { assert, test } from "vitest";
import bot from "./bot";
import { build, closeSeat, newGame, step, steps, undo, whyNot } from "./rules";

const two = () => newGame(null, ["a", "b", null, null]);

test("two start across from each other, ten walls each; four have five", () => {
  assert.deepEqual(two().pawns, [[4, 8], [4, 0], null, null]);
  assert.deepEqual(two().left, [10, 10, 0, 0]);
  assert.deepEqual(newGame(null, ["a", "b", "c", "d"]).left, [5, 5, 5, 5]);
});

test("a step to the next square, not through a wall", () => {
  const state = { ...two(), walls: [{ x: 4, y: 7, on: "h" }] };
  assert.sameDeepMembers(steps(state, 0), [
    [3, 8],
    [5, 8],
  ]);
  assert.isUndefined(step(state, 0, [4, 7]));
  assert.equal(step(state, 0, [3, 8]).turn, 1);
});

test("a piece in the way is jumped, or with a wall behind it gone round", () => {
  const met = { ...two(), pawns: [[4, 5], [4, 4], null, null] };
  assert.deepInclude(steps(met, 0), [4, 3]);
  assert.notDeepInclude(steps(met, 0), [4, 4]);
  const shut = { ...met, walls: [{ x: 4, y: 3, on: "h" }] };
  assert.deepInclude(steps(shut, 0), [3, 4]);
  assert.deepInclude(steps(shut, 0), [5, 4]);
});

test("one shut in by pieces is passed by, but with a wall to put up", () => {
  // in the corner, a corridor two long its only way, a piece on each square
  const walls = [
    { x: 0, y: 7, on: "v" },
    { x: 0, y: 5, on: "v" },
  ];
  const four = { ...newGame(null, ["a", "b", "c", "d"]), walls, turn: 3 };
  const pawns = [
    [0, 8],
    [0, 7],
    [0, 6],
    [8, 4],
  ];
  const shut = { ...four, pawns, left: [0, 5, 5, 5] };
  assert.deepEqual(steps(shut, 0), []);
  assert.equal(step(shut, 3, [7, 4]).turn, 1);
  // and so too when whoever's turn it is goes
  assert.equal(closeSeat(shut, 3).turn, 1);
  const walled = step({ ...shut, left: [5, 5, 5, 5] }, 3, [7, 4]);
  assert.equal(walled.turn, 0);
  assert.equal(bot.play(walled, 0).last.kind, "wall");
});

test("walls don't cross or overlap, and leave everyone a way", () => {
  const state = build(two(), 0, { x: 3, y: 3, on: "h" });
  assert.equal(
    whyNot(state, 1, { x: 3, y: 3, on: "v" }),
    "There's a wall in the way",
  );
  assert.equal(
    whyNot(state, 1, { x: 4, y: 3, on: "h" }),
    "There's a wall in the way",
  );
  assert.isUndefined(whyNot(state, 1, { x: 5, y: 3, on: "h" }));
  // a box round the piece at the top, but for its last side
  const box = {
    ...two(),
    walls: [
      { x: 3, y: 0, on: "v" },
      { x: 5, y: 0, on: "v" },
    ],
  };
  assert.equal(
    whyNot(box, 0, { x: 4, y: 1, on: "h" }),
    "Everyone has to be left a way across",
  );
});

test("the far side wins; a turn can be taken back; a closed seat's piece goes", () => {
  const near = { ...two(), pawns: [[2, 1], [4, 4], null, null] };
  const won = step(near, 0, [2, 0]);
  assert.deepEqual(won.winners, [0]);
  assert.deepEqual(won.score, [1, 0, 0, 0]);
  assert.deepEqual(undo(step(two(), 0, [4, 7]), 0).pawns[0], [4, 8]);
  const three = newGame(null, ["a", "b", "c", null]);
  assert.equal(closeSeat(three, 0).turn, 1);
  assert.isNull(closeSeat(three, 0).pawns[0]);
});

test("bots race to an end", () => {
  let state = newGame(null, ["a", "b", "c", "d"]);
  for (let i = 0; i < 300 && state.turn !== null; i++)
    state = bot.play(state, state.turn);
  assert.isNull(state.turn);
});
