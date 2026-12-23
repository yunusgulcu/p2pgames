import { assert, test } from "vitest";
import { newGame, roll } from "./rules";
import bot, { value } from "./bot";
import { cocked } from "./cocked";

const IDS = ["a", "bot"];

test("it rolls, then plays the dice through the rules", () => {
  let s = newGame(null, IDS, [3, 1]);
  // white opens 3-1: the 8 and 6 points to 5
  s = bot.play(bot.play(s, 0), 0);
  assert.equal(s.checkers[0][5], 2, "the five point made");
  assert.equal(s.turn, 1);
  assert.equal(bot.play(s, 1).last.kind, "roll");
});

test("a blot in reach is worth less than one out of it", () => {
  const near = newGame(null, IDS).checkers.map((c) => [...c]);
  const far = near.map((c) => [...c]);
  // white's 6 to 18 (in reach of black's back checkers), or to 23
  near[0][6]--;
  near[0][18]++;
  far[0][6]--;
  far[0][23]++;
  assert.isBelow(value(near, 0) - 5, value(far, 0) + 1);
});

test("past each other, it bears off all it can", () => {
  const seat = (points) => Array.from({ length: 26 }, (_, n) => points[n] ?? 0);
  let s = {
    ...newGame(null, IDS),
    checkers: [
      seat({ 0: 2, 1: 4, 2: 3, 3: 3, 4: 1, 6: 2 }),
      seat({ 0: 2, 1: 13 }),
    ],
    ...{ turn: 0, by: 1, dice: [], left: [], undo: [] },
  };
  s = roll(s, 0, [2, 1]);
  while (s.turn === 0) s = bot.play(s, 0);
  assert.equal(s.checkers[0][0], 4);
});

test("two bots play a game to its end", () => {
  let s = newGame(null, IDS);
  for (let i = 0; i < 3000 && !s.winner; i++) s = bot.play(s, s.turn);
  assert.isNotNull(s.winner);
  assert.isUndefined(roll(s, s.turn), "over");
});

test("dice are cocked about once in 250 throws, the same for everyone", () => {
  const throws = Array.from({ length: 50000 }, (_, i) => ({
    id: `g${i % 500}`,
    rolled: 1 + i,
    opening: null,
  }));
  const fell = throws.filter(cocked);
  assert.isAbove(fell.length, 120);
  assert.isBelow(fell.length, 300);
  for (const s of fell) {
    assert.deepEqual(cocked(s), cocked({ ...s }));
    assert.isTrue(cocked(s).every((d) => d >= 1 && d <= 6));
  }
  // never the first game's opening dice, which two threw
  assert.isNull(cocked({ ...fell[0], opening: [3, 1] }));
});
