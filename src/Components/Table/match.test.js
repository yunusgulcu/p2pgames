import { expect, test } from "vitest";
import { inMatch, matchOver, toWin } from "./match";

const deal = (prev, how) =>
  inMatch({ score: how.same && prev ? prev.score : [0, 0] }, prev, how);
const five = { length: 5, points: false, same: true };

test("best of five is won at three games, first to five at five points", () => {
  expect(toWin(5, false)).toBe(3);
  expect(toWin(5, true)).toBe(5);
  const g = deal(null, five);
  expect(g).toMatchObject({ match: 5, to: 3, score: [0, 0] });
  expect(matchOver({ ...g, score: [2, 2] })).toBe(false);
  expect(matchOver({ ...g, score: [3, 2] })).toBe(true);
  // a mars past the last point
  expect(matchOver({ to: 5, score: [6, 1] })).toBe(true);
});

test("a match's length holds till it's over, and the next starts from nothing", () => {
  const on = { ...deal(null, five), score: [2, 1] };
  expect(deal(on, { ...five, length: 9 })).toMatchObject({
    match: 5,
    score: [2, 1],
  });
  const over = { ...on, score: [3, 1] };
  expect(deal(over, { ...five, length: 9 })).toMatchObject({
    match: 9,
    to: 5,
    score: [0, 0],
  });
  const none = deal(over, { ...five, length: 0 });
  expect(none).toEqual({ score: [0, 0] });
});

test("with no match the score just carries on", () => {
  const g = { score: [12, 7] };
  expect(deal(g, { ...five, length: 0 })).toEqual(g);
  expect(matchOver(g)).toBe(false);
  // one picked now starts from nothing
  expect(deal(g, five)).toMatchObject({ match: 5, score: [0, 0] });
});
