import { assert, test } from "vitest";
import {
  END,
  LADDERS,
  SNAKES,
  closeSeat,
  joinSeat,
  newGame,
  roll,
} from "./rules";
import { LEAD_MS, SIDE, showMs, shownAt, spotOf } from "./show";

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
  assert.equal(shownAt(s, 0)[0], s.last.from, "the die still thrown");
  assert.equal(shownAt(s, LEAD_MS)[0], 26);
  assert.equal(shownAt(s, LEAD_MS + 400)[0], 27);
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

test("a seat closed is off the board, its turn the next one's", () => {
  const s = newGame(null, ["a", "b", "c"]);
  const left = closeSeat({ ...s, turn: 1 }, 1);
  assert.deepEqual([left.score, left.turn], [[1, null, 1], 2]);
  assert.equal(roll(left, 2, 2).turn, 0);
  assert.equal(closeSeat(s, 1).turn, 0);
});

test("one who joins starts on the square of whoever's last", () => {
  const s = joinSeat(start([40, null, 12]), 1, "c");
  assert.deepEqual([s.score, s.turn], [[40, 12, 12], 0]);
  assert.equal(roll(s, 0, 1).turn, 1);
});
