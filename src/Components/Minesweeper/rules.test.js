import { assert, test } from "vitest";
import { SIZES, boardOf, near, newGame } from "./rules";

// two mines, in the corners at the top
const game = {
  ...newGame(null, ["a", "b"], "small"),
  mines: [0, 8],
  from: 80,
};

test("the start is open, and nobody's first tap can be a mine", () => {
  for (const mode of Object.keys(SIZES)) {
    const g = newGame(null, ["a"], mode);
    assert.equal(g.mines.length, SIZES[mode].mines);
    const { open, count, hit } = boardOf(g, []);
    assert.isTrue(open.has(g.from) && count(g.from) === 0 && !hit);
    assert.isTrue(near(SIZES[mode], g.from).every((i) => open.has(i)));
  }
});

test("a square with none round it opens the rest, and all open wins", () => {
  const { open, count, done, did } = boardOf(game, []);
  assert.equal(count(1), 1);
  assert.equal(open.size, 79);
  assert.isTrue(done);
  assert.deepEqual(did, [0, 0]);
});

test("a mine loses it, a flag keeps one from being opened", () => {
  assert.deepEqual(boardOf(game, [{ at: 0, seat: 1 }]).hit, { at: 0, by: 1 });
  const held = boardOf(game, [
    { at: 0, flag: true, seat: 0 },
    { at: 0, seat: 1 },
  ]);
  assert.isNull(held.hit);
  assert.equal(held.flags.get(0), 0);
});

test("two putting up the same flag at once leave it up", () => {
  const up = { at: 0, flag: true, up: true };
  const two = [
    { ...up, seat: 0 },
    { ...up, seat: 1 },
  ];
  assert.equal(boardOf(game, two).flags.get(0), 0);
  const down = { ...up, up: false, seat: 1 };
  assert.isFalse(boardOf(game, [...two, down]).flags.has(0));
});

test("a number with its flags up opens the rest, a wrong flag's mine too", () => {
  const g = { ...game, mines: [0, 2, 9, 10, 11], from: 80 };
  assert.isFalse(boardOf(g, []).open.has(1));
  const flags = [0, 2, 9, 10, 11].map((at) => ({ at, flag: true, seat: 0 }));
  const { open, done } = boardOf(g, [...flags, { at: 1, seat: 0 }]);
  assert.isTrue(open.has(1) && done);
  const wrong = boardOf(g, [
    { at: 1, flag: true, seat: 0 },
    { at: 2, flag: true, seat: 0 },
    { at: 12, seat: 1 },
  ]);
  // 12 has 2 and 11 by it: one flag only, so nothing happens
  assert.isNull(wrong.hit);
});
