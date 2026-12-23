import { assert, test } from "vitest";
import { END, LADDERS, SNAKES, newGame, roll } from "./rules";
import { SIDE, showMs, shownAt, spotOf } from "./show";

const start = (score) => ({
  ...newGame(null, ["a", null, "b"]),
  ...(score && { score }),
});

test("the die, up a ladder, down a snake, and a six again", () => {
  let s = roll(start(), 0, 3); // on 4, a ladder
  assert.deepEqual([s.score, s.turn], [[25, null, 1], 2]);
  assert.isUndefined(roll(s, 0, 3), "out of turn");
  s = roll(s, 2, 6);
  assert.deepEqual([s.score[2], s.turn], [7, 2]);
  s = roll({ ...s, turn: 0 }, 0, 2); // on 27, a snake
  assert.deepEqual([s.score[0], s.turn], [5, 2]);
  assert.equal(shownAt(s, 0)[0], 26);
  assert.equal(shownAt(s, 400)[0], 27);
  assert.equal(shownAt(s, showMs(s.last))[0], 5);
});

test("the last square wins, a number past it getting there too", () => {
  const s = roll(start([98, null, 1]), 0, 6);
  assert.deepEqual([s.score[0], s.turn, s.winners], [END, null, [0]]);
});

test("the squares go back and forth, a ladder up and a snake down", () => {
  const spots = Array.from({ length: END }, (_, i) => spotOf(i + 1));
  assert.equal(new Set(spots.map(String)).size, SIDE * SIDE);
  spots.slice(1).forEach(([x, y], i) => {
    const [a, b] = spots[i];
    assert.equal(Math.abs(x - a) + Math.abs(y - b), 1);
  });
  const ends = [...Object.entries(LADDERS), ...Object.entries(SNAKES)].flat();
  assert.equal(new Set(ends.map(Number)).size, ends.length, "one a square");
  for (const [a, b] of Object.entries(LADDERS)) assert.isBelow(Number(a), b);
  for (const [a, b] of Object.entries(SNAKES)) assert.isAbove(Number(a), b);
});
